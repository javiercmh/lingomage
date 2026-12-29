// Vocabulary warm-up (PED-006): while a chapter is written, the waiting card shows the saved language plan's words
// as flip cards, one at a time with the meaning hidden until the learner taps (grammar focuses are not shown, learner
// decision 2026-12-05). It reads the checkpoint and never changes it and makes no request. Nothing is scored, and
// revealing or listening is not a lookup (PED-006).
import { localize, t } from '../core/i18n.js';
import { japaneseSegments, withRussianStress } from '../reader/reader-text.js';
import { renderHighlightedText } from '../reader/help-context.js';
import { speakSelection } from '../reader/reader-speech.js';
import { speech } from '../bridge.js';
import { baseLanguage, languageKey, resolveLocale } from '../core/locales.js';
import { progressSteps } from './generation-progress.js';
import { plannedWordKey } from './prompts.js';

const KINDS = new Set(['create', 'continue', 'rewrite']);

// The plan's words in plan order; grammar focuses are left out. Malformed entries are skipped (the plan validator
// already rejects them; older checkpoints are read defensively).
export function warmupCards(plan, used = null) {
  const text = value => typeof value === 'string' ? value.trim() : '';
  return (Array.isArray(plan?.vocabulary) ? plan.vocabulary : [])
    .filter(item => text(item?.word) && text(item?.meaning) && (!used || used.includes(item.word)))
    .map(item => ({ front: text(item.word), back: text(item.meaning), reading: text(item.reading), ...(Array.isArray(item.stress) ? { stress: item.stress } : {}) }));
}

// A draft-first story (op.method) is written before its words are placed: only the planned words its language edit used
// (op.usedWords) are cards, so it shows none before that edit.
// Words planned for earlier chapters (op.plannedBefore) are never cards again, even when the planner repeats one.
function operationCards(op) {
  const before = new Set((Array.isArray(op.plannedBefore) ? op.plannedBefore : []).map(plannedWordKey));
  return warmupCards(op.plan, op.method ? op.usedWords || [] : null).filter(card => !before.has(plannedWordKey(card.front)));
}
// Shown from the saved plan until the chapter can be read (an early-opened chapter or the final result), and
// never for a run being cancelled. Examples and notes rebuilds have no plan.
// A held run (its chapter became readable while the warm-up was on screen) keeps the warm-up until the learner opens it,
// also in the moment between its last step and keep(): hiding it there would shorten the page and move the reader.
export function warmupVisible(op, held = false) {
  return Boolean(op && KINDS.has(op.kind) && (!op.earlyApplied || held) && (!op.discardRequested || held)
    && (held || !['ready', 'applied'].includes(op.stage)) && operationCards(op).length);
}

// The line under a ready card's progress bar: which note parts are still being written.
function notesLine(op) {
  if (op.discardRequested) return t('Cancelling…');
  const parts = Object.entries(op.parallel || {}).filter(([name]) => name === 'notes' || name.startsWith('notes-'));
  return parts.length > 1 ? t('Adding notes · {n} of {m} parts', { n: parts.filter(([, part]) => part.done).length, m: parts.length }) : t('Adding notes…');
}

function headwordReading(word, reading, language) {
  if (baseLanguage(language) === 'ja' && reading?.length <= 600
      && /\p{Script=Han}/u.test(word) && /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(reading)) return reading;
  return '';
}

// Japanese headwords with a usable reading get ruby over their kanji only (okurigana stays plain); a reading that
// cannot be split this way stays over the whole headword, as the reader does for unaligned readings.
export function headwordSegments(word, reading, language) {
  const kana = headwordReading(word, reading, language);
  return kana ? japaneseSegments(word, [{ text: word, reading: kana }]) : [{ text: word }];
}

export function createVocabWarmup({ SPEECH_LANGUAGES, onReveal, state, toast }) {
  // The reveal hint is shown until the learner has revealed one card in this session (learner decision, 2026-12-05).
  let revealedOnce = false;
  // Runs whose warm-up was on screen; runs held open after their chapter became readable (storyId by op id), with
  // their offer (message, Read action) and their view. In memory only: a reload shows the reader as before.
  const shown = new Set(), held = new Map(), offers = new Map(), views = new Map();
  // Profile's revisit cards (PED-009) reuse this view with their own heading and a Close button.
  function createView({ label = t('Vocabulary warm-up'), heading = t('Warm up with this story’s words'), onClose, onAnswer, onUndo, helpFor, onDone } = {}) {
    const root = document.createElement('section'); root.className = 'vocab-warmup'; root.hidden = true;
    root.setAttribute('aria-label', label);
    // Once the chapter can be read, the view repeats the waiting card's layout with its own heading, bar and notes line,
    // and Read where Cancel was (learner decision, 2026-12-29). The surrounding card hides its own parts (css), so the
    // same view looks the same in the progress card and in the host it moves to when the run ends.
    const ready = document.createElement('div'); ready.className = 'warmup-ready'; ready.hidden = true;
    const spark = document.createElement('div'); spark.className = 'warmup-ready-spark'; spark.setAttribute('aria-hidden', 'true'); spark.textContent = '✦';
    const status = document.createElement('div'); status.setAttribute('role', 'status');
    const readyText = document.createElement('h2'); readyText.className = 'warmup-ready-text'; status.append(readyText);
    const readyTitle = document.createElement('p'); readyTitle.className = 'warmup-ready-title';
    const bar = document.createElement('div'); bar.className = 'gen-bar'; bar.setAttribute('aria-hidden', 'true');
    const notes = document.createElement('div'); notes.className = 'warmup-notes';
    const notesText = document.createElement('span');
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'small-btn small-btn-quiet warmup-cancel'; cancel.textContent = t('Cancel'); cancel.setAttribute('aria-label', t('Cancel vocabulary notes'));
    cancel.addEventListener('click', () => offers.get(root.warmup.opId)?.onCancel?.());
    notes.append(notesText, cancel);
    const read = document.createElement('button'); read.type = 'button'; read.className = 'primary-btn warmup-read'; read.hidden = true;
    const close = document.createElement('button'); close.type = 'button'; close.className = 'icon-btn warmup-close'; close.setAttribute('aria-label', t('Close warm-up')); close.title = t('Close');
    close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    ready.append(spark, status, readyTitle, bar, notes, close);
    read.addEventListener('click', () => { const opId = root.warmup.opId, offer = offers.get(opId); release(held.get(opId)); offer?.onRead?.(); });
    close.addEventListener('click', () => release(held.get(root.warmup.opId)));
    const head = document.createElement('div'); head.className = 'warmup-head';
    const title = document.createElement('h3'); title.textContent = heading;
    const count = document.createElement('span'); count.className = 'warmup-count sr-only'; // the dots show position visually
    if (heading) head.append(title); else head.classList.add('is-bare');
    head.append(count);
    if (onClose) {
      const done = document.createElement('button'); done.type = 'button'; done.className = 'small-btn small-btn-quiet warmup-done'; done.textContent = t('Close');
      done.addEventListener('click', onClose); head.append(done);
    }
    // A native scroll-snap carousel (learner decision, 2026-12-05): the phone's own scrolling, with the next card
    // peeking in slightly; each card is a button that reveals its meaning.
    const track = document.createElement('div'); track.className = 'warmup-track';
    const live = document.createElement('span'); live.className = 'sr-only'; live.setAttribute('aria-live', 'polite');
    const nav = document.createElement('div'); nav.className = 'warmup-nav';
    // Icons match the reader: chapter chevrons for paging; each card has the shared speaker in its corner.
    const previous = document.createElement('button'); previous.type = 'button'; previous.className = 'small-btn warmup-step'; previous.setAttribute('aria-label', t('Previous card'));
    previous.innerHTML = '<svg class="reader-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>';
    const dots = document.createElement('span'); dots.className = 'warmup-dots'; dots.setAttribute('aria-hidden', 'true');
    const next = document.createElement('button'); next.type = 'button'; next.className = 'small-btn warmup-step';
    next.innerHTML = '<svg class="reader-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
    nav.append(previous, dots, next);
    root.append(ready, head, track, live, nav);
    // Revisit cards only: once a meaning is shown, the learner says whether they remembered it (learner decision,
    // 2026-12-23). The row keeps its space while hidden so nothing below moves.
    let answers = null;
    if (onAnswer) {
      answers = document.createElement('div'); answers.className = 'warmup-answers is-waiting';
      for (const [knew, text] of [[false, t('Didn’t know')], [true, t('Knew it')]]) {
        const button = document.createElement('button'); button.type = 'button'; button.className = 'small-btn warmup-answer'; button.textContent = text;
        button.addEventListener('click', () => answer(root, knew, onAnswer));
        answers.append(button);
      }
      root.append(answers);
    }
    root.append(read);
    // A card not remembered can stay open with help under it (PED-009); Next then moves on.
    let help = null;
    if (helpFor) {
      help = document.createElement('div'); help.className = 'warmup-help';
      root.append(help);
    }
    Object.assign(root, { warmup: { cards: [], index: 0, revealed: false, opId: null, language: '', helping: null, answered: new Map() }, parts: { nav, help, helpFor, onUndo, onDone, ready, readyText, readyTitle, bar, notesText, cancel, read, close, count, track, live, previous, dots, next, answers } });
    // Buttons and arrow keys scroll to the neighbouring card (the last wraps to the first); revealing is never needed.
    const step = delta => {
      const view = root.warmup, index = view.index + delta;
      if (!view.cards.length || index < 0) return false;
      goTo(root, index % view.cards.length);
      return true;
    };
    next.addEventListener('click', () => step(1));
    previous.addEventListener('click', () => step(-1));
    root.addEventListener('keydown', event => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      if (step(event.key === 'ArrowRight' ? 1 : -1)) event.preventDefault();
    });
    // The current card follows the scroll position; leaving a card hides its meaning again.
    let frame = 0;
    track.addEventListener('scroll', () => {
      if (frame) return;
      const settle = () => { frame = 0; const index = scrolledIndex(track, root.warmup.cards.length); if (index !== null && index !== root.warmup.index) select(root, index); };
      if (typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(settle); else settle();
    }, { passive: true });
    return root;
  }

  // The card nearest the track's scroll position (the last one once scrolled to the end); null without layout.
  function scrolledIndex(track, count) {
    const first = track.children[0], width = first?.offsetWidth;
    if (!width || !count) return null;
    const gap = count > 1 ? track.children[1].offsetLeft - first.offsetLeft - width : 0;
    if (track.scrollLeft >= track.scrollWidth - track.clientWidth - 2) return count - 1;
    return Math.max(0, Math.min(count - 1, Math.round(track.scrollLeft / (width + gap))));
  }
  function goTo(root, index, instant = false) {
    const { track } = root.parts, card = track.children[index];
    select(root, index);
    if (!card) return;
    const reduce = instant || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    track.scrollTo?.({ left: card.offsetLeft - track.children[0].offsetLeft, behavior: reduce ? 'auto' : 'smooth' });
  }
  function select(root, index) {
    const view = root.warmup;
    if (view.index === index) return;
    view.index = index; closeHelp(root);
    // Coming back to a card not remembered shows its meaning and help again, not the answer it already has.
    view.revealed = Boolean(root.parts.helpFor) && view.answered.get(index) === false;
    if (view.revealed) openHelp(root, index);
    update(root);
  }
  function flip(root, index) {
    const view = root.warmup;
    if (index !== view.index) { goTo(root, index); return; } // tapping the peeking card brings it in
    if (view.helping !== null) return; // the meaning stays while its help is open
    view.revealed = !view.revealed;
    if (view.revealed) {
      revealedOnce = true;
      onReveal?.({ language: languageKey(view.language), word: view.cards[index].front });
    }
    update(root);
  }

  // Called on every progress repaint; it rebuilds only when the run, the card, the reveal or furigana changes.
  function paint(root, op) {
    if (!root?.warmup) return;
    if (root.kept) return; // kept after its run ended: no longer painted by the progress card
    const visible = warmupVisible(op, held.has(op?.id));
    root.hidden = !visible;
    if (!visible) return;
    shown.add(op.id); views.set(op.id, root);
    const view = root.warmup;
    if (view.opId !== op.id) Object.assign(view, { opId: op.id, cards: operationCards(op), index: 0, revealed: false, language: op.language || '' });
    view.steps = progressSteps(op).map(step => step.state);
    view.notes = notesLine(op); view.notesRunning = !op.discardRequested;
    build(root);
    update(root);
  }

  // Records the answer and brings in the next unanswered card; `done` follows the last one.
  function answer(root, knew, onAnswer) {
    const view = root.warmup, index = view.index;
    if (!view.revealed) return;
    view.answered.set(index, knew);
    const next = unanswered(view, index);
    if (!knew && root.parts.helpFor) {
      onAnswer({ card: view.cards[index], knew, done: false });
      const first = openHelp(root, index);
      update(root);
      // The answer button is hidden now; keyboard focus moves to the first tab.
      first.focus?.({ preventScroll: true });
      return;
    }
    onAnswer({ card: view.cards[index], knew, done: next === undefined });
    if (next !== undefined) showCard(root, next);
  }
  // Takes the current card's answer back: its meaning stays, with both answers to choose again.
  function undo(root, index) {
    const view = root.warmup;
    if (index !== view.index || !view.answered.delete(index)) return;
    root.parts.onUndo({ card: view.cards[index] });
    closeHelp(root); view.revealed = true; update(root);
    root.parts.answers.children[0].focus?.({ preventScroll: true });
  }
  const unanswered = (view, index) => view.cards.map((_, step) => (index + 1 + step) % view.cards.length).find(item => !view.answered.has(item));
  function showCard(root, index) {
    goTo(root, index);
    root.parts.track.children[index]?.children[0].focus?.({ preventScroll: true });
  }
  function advance(root, index) {
    const next = unanswered(root.warmup, index);
    closeHelp(root); update(root);
    if (next === undefined) root.parts.onDone?.(); else showCard(root, next);
  }
  // The help under a missed card, with the button that moves on; returns its first control.
  function openHelp(root, index) {
    const view = root.warmup, { help, helpFor } = root.parts;
    view.helping = index;
    const forward = document.createElement('button'); forward.type = 'button'; forward.className = 'small-btn small-btn-quiet warmup-forward';
    forward.textContent = unanswered(view, index) === undefined ? t('Done') : t('Next word');
    forward.addEventListener('click', () => advance(root, index));
    const panel = helpFor(view.cards[index]);
    help.replaceChildren(panel, forward);
    return panel.querySelector('button') || forward;
  }
  function closeHelp(root) {
    root.warmup.helping = null;
    root.parts.help?.replaceChildren();
  }

  // Cards that belong to no generation run.
  function show(root, { id, language, cards }) {
    Object.assign(root.warmup, { opId: id, cards, index: 0, revealed: false, language, answered: new Map() });
    closeHelp(root);
    root.hidden = false;
    build(root); update(root);
  }

  // Listening plays that card's word without flipping it or moving the carousel.
  async function listen(root, index) {
    const view = root.warmup, item = view.cards[index];
    if (!item || !speech.available) return;
    const spokenText = headwordReading(item.front, item.reading, view.language) || item.front;
    try { await speakSelection(speech, spokenText, resolveLocale(view.language) || SPEECH_LANGUAGES[view.language] || 'en'); }
    catch (error) { toast(localize(`Could not play audio: ${error.message}`)); }
  }

  // One slide per word (the card button and its speaker); rebuilt only for a new run or a furigana setting change.
  function build(root) {
    const view = root.warmup, { track } = root.parts;
    const signature = JSON.stringify([view.opId, state.furigana !== false]);
    if (track.dataset.signature === signature) return;
    track.dataset.signature = signature;
    track.replaceChildren();
    view.cards.forEach((item, index) => {
      const card = document.createElement('button'); card.type = 'button'; card.className = 'warmup-card';
      const front = document.createElement('span'); front.className = 'warmup-front';
      for (const segment of headwordSegments(item.front, item.reading, view.language)) {
        if (!segment.reading) { front.append(document.createTextNode(segment.text)); continue; }
        const ruby = document.createElement('ruby'), rt = document.createElement('rt');
        ruby.append(document.createTextNode(segment.text)); rt.textContent = segment.reading; ruby.append(rt); front.append(ruby);
      }
      front.classList.toggle('hide-furigana', state.furigana === false);
      front.classList.toggle('is-long', [...item.front].length > (baseLanguage(view.language) === 'ja' ? 14 : 40)); // a planned phrase or sentence
      front.lang = resolveLocale(view.language) || SPEECH_LANGUAGES[view.language] || '';
      const back = document.createElement('span'); back.className = 'warmup-back';
      card.append(front, back);
      // Revisit cards: a word read in another form than the headword is shown as it stood, with its reading.
      const { sentence } = item;
      if (item.form && !sentence?.segments) {
        const form = document.createElement('span'); form.className = 'warmup-form is-waiting'; form.lang = front.lang;
        for (const segment of item.form) {
          if (!segment.reading) { form.append(document.createTextNode(segment.text)); continue; }
          const ruby = document.createElement('ruby'), rt = document.createElement('rt');
          ruby.append(document.createTextNode(segment.text)); rt.textContent = segment.reading; ruby.append(rt); form.append(ruby);
        }
        form.classList.toggle('hide-furigana', state.furigana === false);
        card.append(form);
      }
      // Revisit cards ask about the word in the sentence it was looked up in; the headword then comes with the meaning.
      // Every reading in the sentence waits for the answer too.
      if (sentence) {
        card.classList.add('has-sentence');
        const context = document.createElement('span'); context.className = 'warmup-context'; context.lang = front.lang;
        if (sentence.title) { const where = document.createElement('span'); where.className = 'warmup-where'; where.textContent = sentence.title; context.append(where); }
        const line = document.createElement('span'), { offset = 0, source = sentence.text, text, range } = sentence; line.className = 'warmup-sentence is-unrevealed';
        line.classList.toggle('is-long', [...text].length > (baseLanguage(view.language) === 'ja' ? 50 : 110));
        renderHighlightedText(line, source, sentence.segments, offset + range[0], offset + range[1], offset, offset + text.length, { hideFurigana: state.furigana === false });
        context.append(line); card.append(context);
      }
      card.addEventListener('click', () => flip(root, index));
      const speaker = document.createElement('button'); speaker.type = 'button'; speaker.className = 'icon-btn inline-listen warmup-listen';
      speaker.title = t('Listen'); speaker.setAttribute('aria-label', localize(`Listen to ${item.front}`));
      speaker.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4zM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/></svg>';
      speaker.addEventListener('click', () => listen(root, index));
      const slide = document.createElement('div'); slide.className = 'warmup-slide';
      slide.append(card, speaker);
      // Revisit cards: an answered card can be reset, in the corner opposite the speaker (learner decision, 2026-12-24).
      if (root.parts.onUndo) {
        const reset = document.createElement('button'); reset.type = 'button'; reset.className = 'icon-btn warmup-undo'; reset.hidden = true;
        reset.title = t('Undo answer'); reset.setAttribute('aria-label', t('Undo answer'));
        reset.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>';
        reset.addEventListener('click', () => undo(root, index));
        slide.append(reset);
      }
      track.append(slide);
    });
    delete root.dataset.signature;
  }

  // What a hidden card says: the word, or the form asked about and its sentence.
  function asked({ front, sentence }) {
    return sentence ? `${sentence.text.slice(...sentence.range)}: ${sentence.text.replace(/[.。．]\s*$/u, '')}` : front;
  }
  // What a revealed card says to a screen reader; revisit cards add the reading.
  function spoken(word) {
    const reading = word.form ? word.form.map(part => part.reading || part.text).join('') : word.answerReading ? word.reading : '';
    return `${word.front}${reading && state.furigana !== false ? ` (${reading})` : ''}: ${word.back}`;
  }

  function update(root) {
    const view = root.warmup, { ready, readyText, readyTitle, bar, notesText, cancel, close, read, count, track, live, previous, dots, next, answers } = root.parts;
    const item = view.cards[view.index];
    if (!item) return;
    const offer = offers.get(view.opId);
    const signature = JSON.stringify([view.opId, view.index, view.revealed, revealedOnce, speech.available, offer?.message || '', offer?.title || '', offer && [view.steps, view.notes, view.notesRunning], track.dataset.signature, view.answered.get(view.index), view.helping]);
    if (root.dataset.signature === signature) return;
    root.dataset.signature = signature;
    ready.hidden = read.hidden = !offer; root.classList.toggle('is-ready', Boolean(offer));
    if (offer) {
      if (readyText.textContent !== offer.message) readyText.textContent = offer.message; // announced once
      readyTitle.textContent = offer.title || ''; readyTitle.hidden = !offer.title; readyTitle.lang = resolveLocale(view.language) || SPEECH_LANGUAGES[view.language] || '';
      bar.replaceChildren(...(view.steps || []).map(state => { const segment = document.createElement('span'); segment.className = 'gen-seg'; segment.dataset.state = state; return segment; }));
      notesText.textContent = view.notes || ''; cancel.hidden = !view.notesRunning;
      close.hidden = Boolean(view.notesRunning); // closing mid-run would leave a progress card without Read
      read.textContent = t('Read'); read.setAttribute('aria-label', localize(`Read: ${offer.message}`)); root.dataset.storyId = String(held.get(view.opId));
    }
    count.textContent = localize(`${view.index + 1} of ${view.cards.length}`);
    [...track.children].forEach((slide, index) => {
      const current = index === view.index, revealed = current && view.revealed, word = view.cards[index];
      const [card, speaker] = slide.children, back = card.children[1];
      speaker.hidden = !speech.available;
      if (slide.children[2]) slide.children[2].hidden = !(current && view.answered.has(index));
      back.textContent = revealed ? word.back : current && !revealedOnce ? t('Tap to reveal meaning') : '';
      back.classList.toggle('warmup-hint', !revealed);
      card.dataset.revealed = String(revealed);
      // A reading kept for the answer side shows, and is read out, only once revealed.
      card.children[0].classList.toggle('is-unrevealed', Boolean(word.answerReading) && !revealed);
      card.querySelector('.warmup-form')?.classList.toggle('is-waiting', !revealed);
      if (word.sentence) { card.children[0].hidden = !revealed; card.querySelector('.warmup-sentence').classList.toggle('is-unrevealed', !revealed); }
      // Russian stress waits for the answer, on the headword and on the form marked in a revisit card's sentence.
      if (word.stress && baseLanguage(view.language) === 'ru') card.children[0].textContent = revealed ? withRussianStress(word.front, word.stress) : word.front;
      if (word.sentence?.stressed) card.querySelector('.help-highlight').textContent = revealed ? word.sentence.stressed : word.sentence.text.slice(...word.sentence.range);
      card.setAttribute('aria-label', revealed ? spoken(word) : localize(`${asked(word)}. Show the meaning`));
    });
    live.textContent = view.revealed ? spoken(item) : '';
    if (answers) {
      answers.classList.toggle('is-waiting', !view.revealed);
      answers.hidden = view.helping !== null;
      [...answers.children].forEach((button, index) => button.setAttribute('aria-pressed', String(view.answered.get(view.index) === Boolean(index))));
    }
    previous.disabled = view.index === 0;
    dots.replaceChildren();
    view.cards.forEach((_, index) => { const dot = document.createElement('i'); if (index === view.index) dot.className = 'on'; dots.append(dot); });
    next.setAttribute('aria-label', view.index === view.cards.length - 1 ? t('Back to the first card') : t('Next card'));
  }

  // A view put back on the page has lost its scroll position: brings the learner's card into view again.
  const restore = root => goTo(root, root.warmup.index, true);
  const wasShown = opId => shown.has(opId);
  // The chapter can be read: the warm-up stays and its card says so, with Read; Cancel there stops only the notes.
  function offer(opId, storyId, { message, title = '', onRead, onCancel }) {
    held.set(opId, storyId); offers.set(opId, { message, title, onRead, onCancel });
    const root = views.get(opId); if (root && root.warmup.opId === opId) update(root);
  }
  // The run ended, so its progress card is about to go: move the offered warm-up into a host that stays. `stopped`: the
  // learner cancelled the notes, so the bar keeps its unfinished step.
  function keep(opId, host, { stopped = false } = {}) {
    const root = views.get(opId);
    if (!root || !held.has(opId) || !host || root.warmup.opId !== opId) return false;
    const view = root.warmup;
    view.steps = (view.steps || []).map(state => !stopped ? 'done' : state === 'done' ? state : 'pending');
    view.notes = stopped ? t('Vocabulary notes stopped.') : `✓ ${t('Vocabulary notes ready')}`; view.notesRunning = false;
    update(root);
    root.kept = host; root.hidden = false; host.dataset.storyId = String(held.get(opId)); host.replaceChildren(root); host.hidden = false;
    goTo(root, root.warmup.index, true); // moving the card resets its scroll; keep the learner's card in view
    return true;
  }
  // Opening the story (or closing the card) ends the offer: the warm-up hides and a kept card leaves its host.
  function release(storyId) {
    for (const [opId, id] of [...held]) {
      if (storyId !== undefined && id !== storyId) continue;
      held.delete(opId); offers.delete(opId);
      const root = views.get(opId); views.delete(opId);
      if (!root) continue;
      root.hidden = true; delete root.dataset.signature;
      if (root.kept) { const host = root.kept; root.remove?.(); host.hidden = true; delete host.dataset?.storyId; }
    }
  }
  return { createView, paint, restore, show, wasShown, offer, keep, release };
}
