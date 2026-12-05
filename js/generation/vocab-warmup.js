// Vocabulary warm-up (PED-006): while a chapter is written, the waiting card shows the saved language plan's words
// and grammar focuses as flip cards, one at a time with the meaning hidden until the learner taps. It reads the
// checkpoint and never changes it; nothing is scored, recorded or saved, and no request is made.
import { japaneseSegments } from '../reader/reader-text.js';
import { speakSelection } from '../reader/reader-speech.js';
import { speech } from '../bridge.js';

const KINDS = new Set(['create', 'continue', 'rewrite']);

// Words first, then grammar focuses, in plan order. Malformed entries are skipped (the plan validator already
// rejects them; older checkpoints are read defensively).
export function warmupCards(plan) {
  const text = value => typeof value === 'string' ? value.trim() : '';
  const words = (Array.isArray(plan?.vocabulary) ? plan.vocabulary : [])
    .filter(item => text(item?.word) && text(item?.meaning))
    .map(item => ({ kind: 'word', front: text(item.word), back: text(item.meaning), reading: text(item.reading) }));
  const grammar = (Array.isArray(plan?.grammar) ? plan.grammar : [])
    .filter(item => text(item?.focus) && text(item?.explanation))
    .map(item => ({ kind: 'grammar', front: text(item.focus), back: text(item.explanation), reading: '' }));
  return [...words, ...grammar];
}

// Shown from the saved plan until the chapter can be read (an early-opened chapter or the final result), and
// never for a run being cancelled. Examples and notes rebuilds have no plan.
export function warmupVisible(op) {
  return Boolean(op && KINDS.has(op.kind) && !op.earlyApplied && !op.discardRequested
    && !['ready', 'applied'].includes(op.stage) && warmupCards(op.plan).length);
}

// Japanese headwords with a usable reading get ruby over their kanji only (okurigana stays plain); a reading that
// cannot be split this way stays over the whole headword, as the reader does for unaligned readings.
export function headwordSegments(word, reading, language) {
  if (language !== 'ja' || !reading) return [{ text: word }];
  return japaneseSegments(word, [{ text: word, reading }]);
}

export function createVocabWarmup({ SPEECH_LANGUAGES, state, toast }) {
  function createView() {
    const root = document.createElement('section'); root.className = 'vocab-warmup'; root.hidden = true;
    root.setAttribute('aria-label', 'Vocabulary warm-up');
    const head = document.createElement('div'); head.className = 'warmup-head';
    const title = document.createElement('h3'); title.textContent = 'Warm up with this story’s words';
    const count = document.createElement('span'); count.className = 'warmup-count';
    head.append(title, count);
    const note = document.createElement('p'); note.className = 'helper warmup-note';
    note.textContent = 'Chosen for this story; some may not appear.';
    const card = document.createElement('button'); card.type = 'button'; card.className = 'warmup-card';
    const kind = document.createElement('span'); kind.className = 'warmup-kind';
    const front = document.createElement('span'); front.className = 'warmup-front';
    const back = document.createElement('span'); back.className = 'warmup-back'; back.setAttribute('aria-live', 'polite');
    card.append(kind, front, back);
    const nav = document.createElement('div'); nav.className = 'warmup-nav';
    const previous = document.createElement('button'); previous.type = 'button'; previous.className = 'small-btn small-btn-quiet warmup-back-btn'; previous.textContent = '‹ Back';
    const dots = document.createElement('span'); dots.className = 'warmup-dots'; dots.setAttribute('aria-hidden', 'true');
    const listen = document.createElement('button'); listen.type = 'button'; listen.className = 'small-btn warmup-listen'; listen.textContent = '🔊';
    const next = document.createElement('button'); next.type = 'button'; next.className = 'small-btn small-btn-strong warmup-next';
    nav.append(previous, dots, listen, next);
    root.append(head, note, card, nav);
    Object.assign(root, { warmup: { cards: [], index: 0, revealed: false, opId: null, language: '' }, parts: { count, card, kind, front, back, previous, dots, listen, next } });
    const advance = () => {
      const view = root.warmup;
      if (!view.revealed) view.revealed = true;
      else { view.index = (view.index + 1) % view.cards.length; view.revealed = false; }
      render(root);
    };
    card.addEventListener('click', () => { if (!root.warmup.revealed) advance(); });
    next.addEventListener('click', advance);
    previous.addEventListener('click', () => { const view = root.warmup; if (view.index > 0) { view.index--; view.revealed = false; render(root); } });
    listen.addEventListener('click', async () => {
      const view = root.warmup, item = view.cards[view.index];
      if (!item || item.kind !== 'word' || !speech.available) return;
      try { await speakSelection(speech, item.front, SPEECH_LANGUAGES[view.language] || 'en'); }
      catch (error) { toast(`Could not play audio: ${error.message}`); }
    });
    return root;
  }

  // Called on every progress repaint; it rebuilds only when the run, the card, the reveal or furigana changes.
  function paint(root, op) {
    if (!root?.warmup) return;
    const visible = warmupVisible(op);
    root.hidden = !visible;
    if (!visible) return;
    const view = root.warmup;
    if (view.opId !== op.id) Object.assign(view, { opId: op.id, cards: warmupCards(op.plan), index: 0, revealed: false, language: op.language || '' });
    render(root);
  }

  function render(root) {
    const view = root.warmup, { count, card, kind, front, back, previous, dots, listen, next } = root.parts;
    const item = view.cards[view.index];
    if (!item) return;
    const signature = JSON.stringify([view.opId, view.index, view.revealed, state.furigana !== false, speech.available]);
    if (root.dataset.signature === signature) return;
    root.dataset.signature = signature;
    const label = item.kind === 'grammar' ? 'Grammar' : '';
    count.textContent = `${view.index + 1} of ${view.cards.length}`;
    kind.textContent = label; kind.hidden = !label;
    front.replaceChildren();
    for (const segment of headwordSegments(item.front, item.reading, view.language)) {
      if (!segment.reading) { front.append(document.createTextNode(segment.text)); continue; }
      const ruby = document.createElement('ruby'), rt = document.createElement('rt');
      ruby.append(document.createTextNode(segment.text)); rt.textContent = segment.reading; ruby.append(rt); front.append(ruby);
    }
    front.classList.toggle('hide-furigana', state.furigana === false);
    front.classList.toggle('warmup-front-grammar', item.kind === 'grammar');
    front.lang = item.kind === 'word' ? (SPEECH_LANGUAGES[view.language] || '') : '';
    back.textContent = view.revealed ? item.back : (item.kind === 'grammar' ? 'What does it do? Tap to see.' : 'What could it mean? Tap to see.');
    back.classList.toggle('warmup-hint', !view.revealed);
    card.dataset.revealed = String(view.revealed);
    card.setAttribute('aria-label', view.revealed ? `${item.front}: ${item.back}` : `${item.front}. Show the meaning`);
    previous.disabled = view.index === 0;
    dots.replaceChildren();
    view.cards.forEach((_, index) => { const dot = document.createElement('i'); if (index <= view.index) dot.className = 'on'; dots.append(dot); });
    listen.hidden = item.kind !== 'word' || !speech.available;
    listen.setAttribute('aria-label', `Listen to ${item.front}`);
    const last = view.index === view.cards.length - 1;
    next.textContent = !view.revealed ? 'Show' : last ? 'Start over' : 'Next ›';
  }

  return { createView, paint };
}
