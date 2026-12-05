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
// A held run (its chapter became readable while the warm-up was on screen) keeps the warm-up until the learner opens it.
export function warmupVisible(op, held = false) {
  return Boolean(op && KINDS.has(op.kind) && (!op.earlyApplied || held) && !op.discardRequested
    && !['ready', 'applied'].includes(op.stage) && warmupCards(op.plan).length);
}

// Japanese headwords with a usable reading get ruby over their kanji only (okurigana stays plain); a reading that
// cannot be split this way stays over the whole headword, as the reader does for unaligned readings.
export function headwordSegments(word, reading, language) {
  if (language !== 'ja' || !reading) return [{ text: word }];
  return japaneseSegments(word, [{ text: word, reading }]);
}

export function createVocabWarmup({ SPEECH_LANGUAGES, state, toast }) {
  // The reveal hint is shown until the learner has revealed one card in this session (learner decision, 2026-12-05).
  let revealedOnce = false;
  // Runs whose warm-up was on screen, and runs held open after their chapter became readable (storyId by op id).
  // In memory only: a reload shows the reader as before.
  const shown = new Set(), held = new Map();
  function createView() {
    const root = document.createElement('section'); root.className = 'vocab-warmup'; root.hidden = true;
    root.setAttribute('aria-label', 'Vocabulary warm-up');
    const head = document.createElement('div'); head.className = 'warmup-head';
    const title = document.createElement('h3'); title.textContent = 'Warm up with this story’s words';
    const count = document.createElement('span'); count.className = 'warmup-count sr-only'; // the dots show position visually
    head.append(title, count);
    const card = document.createElement('button'); card.type = 'button'; card.className = 'warmup-card';
    const kind = document.createElement('span'); kind.className = 'warmup-kind';
    const front = document.createElement('span'); front.className = 'warmup-front';
    const back = document.createElement('span'); back.className = 'warmup-back'; back.setAttribute('aria-live', 'polite');
    card.append(kind, front, back);
    const nav = document.createElement('div'); nav.className = 'warmup-nav';
    // Icons match the reader: chapter chevrons for paging, the shared speaker for listening.
    const previous = document.createElement('button'); previous.type = 'button'; previous.className = 'small-btn warmup-step'; previous.setAttribute('aria-label', 'Previous card');
    previous.innerHTML = '<svg class="reader-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>';
    const dots = document.createElement('span'); dots.className = 'warmup-dots'; dots.setAttribute('aria-hidden', 'true');
    const listen = document.createElement('button'); listen.type = 'button'; listen.className = 'icon-btn inline-listen warmup-listen';
    listen.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4zM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/></svg>';
    const next = document.createElement('button'); next.type = 'button'; next.className = 'small-btn warmup-step';
    next.innerHTML = '<svg class="reader-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
    nav.append(previous, dots, listen, next);
    root.append(head, card, nav);
    Object.assign(root, { warmup: { cards: [], index: 0, revealed: false, opId: null, language: '' }, parts: { count, card, kind, front, back, previous, dots, listen, next } });
    // The learner moves on whether or not they revealed the card; the last card wraps to the first.
    const step = delta => {
      const view = root.warmup, index = view.index + delta;
      if (!view.cards.length || index < 0) return false;
      view.index = index % view.cards.length; view.revealed = false; render(root);
      return true;
    };
    const flip = () => { root.warmup.revealed = !root.warmup.revealed; if (root.warmup.revealed) revealedOnce = true; render(root); };
    let suppressClick = false;
    card.addEventListener('click', () => { if (suppressClick) { suppressClick = false; return; } flip(); });
    next.addEventListener('click', () => step(1));
    previous.addEventListener('click', () => step(-1));
    root.addEventListener('keydown', event => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      if (step(event.key === 'ArrowRight' ? 1 : -1)) event.preventDefault();
    });
    attachSwipe(card, delta => { suppressClick = true; setTimeout(() => { suppressClick = false; }, 120); return step(delta); });
    listen.addEventListener('click', async () => {
      const view = root.warmup, item = view.cards[view.index];
      if (!item || item.kind !== 'word' || !speech.available) return;
      try { await speakSelection(speech, item.front, SPEECH_LANGUAGES[view.language] || 'en'); }
      catch (error) { toast(`Could not play audio: ${error.message}`); }
    });
    return root;
  }

  // Horizontal swipes on the card page through it (left: next, right: previous); vertical drags still scroll.
  // The card follows the finger and springs back when the swipe is too short or there is no previous card.
  function attachSwipe(card, onSwipe) {
    let pointerId = null, startX = 0, startY = 0, startTime = 0, locked = false, dx = 0;
    const reset = () => { pointerId = null; locked = false; dx = 0; card.classList.remove('swiping'); card.style.removeProperty('--warmup-swipe-x'); };
    card.addEventListener('pointerdown', event => {
      if (pointerId !== null || (event.pointerType === 'mouse' && event.button !== 0)) return;
      pointerId = event.pointerId; startX = event.clientX; startY = event.clientY; startTime = Date.now(); locked = false; dx = 0;
    });
    card.addEventListener('pointermove', event => {
      if (event.pointerId !== pointerId) return;
      const moveX = event.clientX - startX, moveY = event.clientY - startY;
      if (!locked) {
        if (Math.hypot(moveX, moveY) < 10) return;
        if (Math.abs(moveX) <= Math.abs(moveY) * 1.4) { pointerId = null; return; }
        locked = true; card.classList.add('swiping'); card.setPointerCapture?.(pointerId);
      }
      dx = moveX; card.style.setProperty('--warmup-swipe-x', `${dx}px`);
    });
    const finish = (event, completed) => {
      if (event.pointerId !== pointerId) return;
      const wasLocked = locked, offset = dx, velocity = Math.abs(offset) / Math.max(1, Date.now() - startTime);
      try { if (wasLocked && card.hasPointerCapture?.(pointerId)) card.releasePointerCapture(pointerId); } catch {}
      reset();
      if (wasLocked && completed && (Math.abs(offset) >= 48 || (Math.abs(offset) >= 24 && velocity >= 0.4))) onSwipe(offset < 0 ? 1 : -1);
    };
    card.addEventListener('pointerup', event => finish(event, true));
    card.addEventListener('pointercancel', event => finish(event, false));
  }

  // Called on every progress repaint; it rebuilds only when the run, the card, the reveal or furigana changes.
  function paint(root, op) {
    if (!root?.warmup) return;
    const visible = warmupVisible(op, held.has(op?.id));
    root.hidden = !visible;
    if (!visible) return;
    shown.add(op.id);
    const view = root.warmup;
    if (view.opId !== op.id) Object.assign(view, { opId: op.id, cards: warmupCards(op.plan), index: 0, revealed: false, language: op.language || '' });
    render(root);
  }

  function render(root) {
    const view = root.warmup, { count, card, kind, front, back, previous, dots, listen, next } = root.parts;
    const item = view.cards[view.index];
    if (!item) return;
    const signature = JSON.stringify([view.opId, view.index, view.revealed, revealedOnce, state.furigana !== false, speech.available]);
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
    back.textContent = view.revealed ? item.back : revealedOnce ? '' : (item.kind === 'grammar' ? 'Tap to reveal explanation' : 'Tap to reveal meaning');
    back.classList.toggle('warmup-hint', !view.revealed);
    card.dataset.revealed = String(view.revealed);
    card.setAttribute('aria-label', view.revealed ? `${item.front}: ${item.back}` : `${item.front}. Show the meaning`);
    previous.disabled = view.index === 0;
    next.setAttribute('aria-label', view.index === view.cards.length - 1 ? 'Back to the first card' : 'Next card');
    dots.replaceChildren();
    view.cards.forEach((_, index) => { const dot = document.createElement('i'); if (index <= view.index) dot.className = 'on'; dots.append(dot); });
    listen.hidden = item.kind !== 'word' || !speech.available;
    listen.setAttribute('aria-label', `Listen to ${item.front}`); listen.title = 'Listen';
  }

  // The chapter became readable: while the learner was warming up, the app offers it instead of opening it (learner
  // decision, 2026-12-05) and the warm-up stays until the learner opens the story.
  const wasShown = opId => shown.has(opId);
  const hold = (opId, storyId) => { held.set(opId, storyId); };
  const release = storyId => { for (const [opId, id] of held) if (storyId === undefined || id === storyId) held.delete(opId); };
  return { createView, paint, wasShown, hold, release };
}
