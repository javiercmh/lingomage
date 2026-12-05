// Vocabulary warm-up (PED-006): while a chapter is written, the waiting card shows the saved language plan's words
// as flip cards, one at a time with the meaning hidden until the learner taps (grammar focuses are not shown, learner
// decision 2026-12-05). It reads the checkpoint and never changes it and makes no request. Nothing is scored; a
// revealed or listened-to word counts as a lookup in the lookup history (PED-005), once per card and run.
import { japaneseSegments } from '../reader/reader-text.js';
import { speakSelection } from '../reader/reader-speech.js';
import { speech } from '../bridge.js';

const KINDS = new Set(['create', 'continue', 'rewrite']);

// The plan's words in plan order; grammar focuses are left out. Malformed entries are skipped (the plan validator
// already rejects them; older checkpoints are read defensively).
export function warmupCards(plan) {
  const text = value => typeof value === 'string' ? value.trim() : '';
  return (Array.isArray(plan?.vocabulary) ? plan.vocabulary : [])
    .filter(item => text(item?.word) && text(item?.meaning))
    .map(item => ({ front: text(item.word), back: text(item.meaning), reading: text(item.reading) }));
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

export function createVocabWarmup({ SPEECH_LANGUAGES, signals, state, toast }) {
  // The reveal hint is shown until the learner has revealed one card in this session (learner decision, 2026-12-05).
  let revealedOnce = false;
  // Runs whose warm-up was on screen; runs held open after their chapter became readable (storyId by op id), with
  // their offer (message, Read action) and their view. In memory only: a reload shows the reader as before.
  const shown = new Set(), held = new Map(), offers = new Map(), views = new Map();
  // Lookup history (PED-005): a reveal ('warmup', weighted like a note) and a listen each count once per card and run.
  const counted = new Set();
  function recordLookup(view, item, action) {
    const key = `${view.opId}\u0000${view.index}\u0000${action}`;
    if (counted.has(key) || !signals?.record) return;
    counted.add(key);
    try { signals.record({ language: view.language, kind: 'note', word: item.front, meaning: item.back, action }); }
    catch (error) { console.error('Could not record lookup', error); }
  }
  function createView() {
    const root = document.createElement('section'); root.className = 'vocab-warmup'; root.hidden = true;
    root.setAttribute('aria-label', 'Vocabulary warm-up');
    // Shown once the chapter can be read: the ready message with Read and Close beside it (learner decision, 2026-12-05).
    const ready = document.createElement('div'); ready.className = 'warmup-ready'; ready.hidden = true;
    const readyText = document.createElement('p'); readyText.className = 'warmup-ready-text'; readyText.setAttribute('role', 'status');
    const read = document.createElement('button'); read.type = 'button'; read.className = 'small-btn small-btn-strong warmup-read';
    const close = document.createElement('button'); close.type = 'button'; close.className = 'icon-btn warmup-close'; close.setAttribute('aria-label', 'Close warm-up'); close.title = 'Close';
    close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    ready.append(readyText, read, close);
    read.addEventListener('click', () => { const opId = root.warmup.opId, offer = offers.get(opId); release(held.get(opId)); offer?.onRead?.(); });
    close.addEventListener('click', () => release(held.get(root.warmup.opId)));
    const head = document.createElement('div'); head.className = 'warmup-head';
    const title = document.createElement('h3'); title.textContent = 'Warm up with this story’s words';
    const count = document.createElement('span'); count.className = 'warmup-count sr-only'; // the dots show position visually
    head.append(title, count);
    const card = document.createElement('button'); card.type = 'button'; card.className = 'warmup-card';
    const front = document.createElement('span'); front.className = 'warmup-front';
    const back = document.createElement('span'); back.className = 'warmup-back'; back.setAttribute('aria-live', 'polite');
    card.append(front, back);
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
    root.append(ready, head, card, nav);
    Object.assign(root, { warmup: { cards: [], index: 0, revealed: false, opId: null, language: '' }, parts: { ready, readyText, read, close, count, card, front, back, previous, dots, listen, next } });
    // The learner moves on whether or not they revealed the card; the last card wraps to the first. The old card
    // slides out the way the learner moved and the new one slides in from the other side (learner decision, 2026-12-05).
    const step = delta => {
      const view = root.warmup, index = view.index + delta;
      if (!view.cards.length || index < 0) return false;
      const change = () => { view.index = index % view.cards.length; view.revealed = false; render(root); };
      slide(card, delta, change);
      return true;
    };
    const flip = () => {
      const view = root.warmup; view.revealed = !view.revealed;
      if (view.revealed) { revealedOnce = true; if (view.cards[view.index]) recordLookup(view, view.cards[view.index], 'warmup'); }
      render(root);
    };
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
      if (!item || !speech.available) return;
      recordLookup(view, item, 'listen');
      try { await speakSelection(speech, item.front, SPEECH_LANGUAGES[view.language] || 'en'); }
      catch (error) { toast(`Could not play audio: ${error.message}`); }
    });
    return root;
  }

  function slide(card, delta, change) {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || typeof requestAnimationFrame !== 'function') { change(); return; }
    clearTimeout(card.slideTimer);
    card.classList.add('sliding'); card.style.setProperty('--warmup-swipe-x', `${delta > 0 ? -110 : 110}%`);
    card.slideTimer = setTimeout(() => {
      change();
      card.classList.add('swiping'); card.style.setProperty('--warmup-swipe-x', `${delta > 0 ? 110 : -110}%`);
      requestAnimationFrame(() => requestAnimationFrame(() => { card.classList.remove('swiping'); card.style.setProperty('--warmup-swipe-x', '0px'); card.slideTimer = setTimeout(() => { card.classList.remove('sliding'); card.style.removeProperty('--warmup-swipe-x'); }, 180); }));
    }, 140);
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
      if (wasLocked && completed && (Math.abs(offset) >= 48 || (Math.abs(offset) >= 24 && velocity >= 0.4))) { pointerId = null; locked = false; dx = 0; card.classList.remove('swiping'); if (!onSwipe(offset < 0 ? 1 : -1)) reset(); return; }
      reset();
    };
    card.addEventListener('pointerup', event => finish(event, true));
    card.addEventListener('pointercancel', event => finish(event, false));
    // Losing the pointer (the card moved in the page, the system took the gesture) springs the card back.
    card.addEventListener('lostpointercapture', event => finish(event, false));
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
    if (view.opId !== op.id) Object.assign(view, { opId: op.id, cards: warmupCards(op.plan), index: 0, revealed: false, language: op.language || '' });
    render(root);
  }

  function render(root) {
    const view = root.warmup, { count, card, front, back, previous, dots, listen, next } = root.parts;
    const item = view.cards[view.index];
    if (!item) return;
    const offer = offers.get(view.opId);
    const signature = JSON.stringify([view.opId, view.index, view.revealed, revealedOnce, state.furigana !== false, speech.available, offer?.message || '']);
    if (root.dataset.signature === signature) return;
    root.dataset.signature = signature;
    const { ready, readyText, read } = root.parts;
    ready.hidden = !offer; root.classList.toggle('is-ready', Boolean(offer));
    if (offer) { readyText.textContent = `✓ ${offer.message}`; read.textContent = 'Read'; read.setAttribute('aria-label', `Read: ${offer.message}`); root.dataset.storyId = String(held.get(view.opId)); }
    count.textContent = `${view.index + 1} of ${view.cards.length}`;
    front.replaceChildren();
    for (const segment of headwordSegments(item.front, item.reading, view.language)) {
      if (!segment.reading) { front.append(document.createTextNode(segment.text)); continue; }
      const ruby = document.createElement('ruby'), rt = document.createElement('rt');
      ruby.append(document.createTextNode(segment.text)); rt.textContent = segment.reading; ruby.append(rt); front.append(ruby);
    }
    front.classList.toggle('hide-furigana', state.furigana === false);
    front.lang = SPEECH_LANGUAGES[view.language] || '';
    back.textContent = view.revealed ? item.back : revealedOnce ? '' : 'Tap to reveal meaning';
    back.classList.toggle('warmup-hint', !view.revealed);
    card.dataset.revealed = String(view.revealed);
    card.setAttribute('aria-label', view.revealed ? `${item.front}: ${item.back}` : `${item.front}. Show the meaning`);
    previous.disabled = view.index === 0;
    next.setAttribute('aria-label', view.index === view.cards.length - 1 ? 'Back to the first card' : 'Next card');
    dots.replaceChildren();
    view.cards.forEach((_, index) => { const dot = document.createElement('i'); if (index <= view.index) dot.className = 'on'; dots.append(dot); });
    listen.hidden = !speech.available;
    listen.setAttribute('aria-label', `Listen to ${item.front}`); listen.title = 'Listen';
  }

  // The chapter became readable: while the learner was warming up, the app offers it instead of opening it (learner
  // decision, 2026-12-05) and the warm-up stays until the learner opens the story.
  const wasShown = opId => shown.has(opId);
  // The chapter can be read: the warm-up stays and shows the ready message with Read beside it.
  function offer(opId, storyId, { message, onRead }) {
    held.set(opId, storyId); offers.set(opId, { message, onRead });
    const root = views.get(opId); if (root && root.warmup.opId === opId) render(root);
  }
  // The run ended, so its progress card is about to go: move the offered warm-up into a host that stays.
  function keep(opId, host) {
    const root = views.get(opId);
    if (!root || !held.has(opId) || !host || root.warmup.opId !== opId) return false;
    root.kept = host; root.hidden = false; host.dataset.storyId = String(held.get(opId)); host.replaceChildren(root); host.hidden = false;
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
  return { createView, paint, wasShown, offer, keep, release };
}
