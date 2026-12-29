// Vocabulary warm-up (PED-006): plan word cards, visibility, flip-card navigation, furigana, listening and lookups.
import assert from 'node:assert/strict';
import { loadFactory, deps, bridge } from './support/factory-harness.mjs';

const createVocabWarmup = await loadFactory('js/generation/vocab-warmup.js', 'createVocabWarmup');
const { warmupCards, warmupVisible, headwordSegments } = await import('../js/generation/vocab-warmup.js');
const { decodePlan } = await import('../js/generation/story-generation.js');
const { PLAN_INSTRUCTIONS } = await import('../js/generation/prompts.js');

const plan = {
  vocabulary: [{ word: '買う', meaning: 'to buy', reading: 'かう' }, { word: '友達', meaning: 'friend', reading: 'ともだち' }, { word: 'パン', meaning: 'bread' }],
  grammar: [{ focus: '〜に会う', explanation: 'You meet someone with に.' }],
  guidance: ''
};
const op = (extra = {}) => ({ id: 'op-1', kind: 'create', language: 'ja', stage: 'prose', plan, ...extra });
const SPEECH_LANGUAGES = { ja: 'ja-JP', de: 'de-DE' };
const text = node => (node.children || []).map(child => child.nodeType === 3 ? child.nodeValue : child.tagName === 'RT' ? `(${child.textContent})` : text(child)).join('');

// 1. Cards: the plan's words in order, malformed entries skipped; grammar focuses are never cards.
{
  const cards = warmupCards({ vocabulary: [...plan.vocabulary, { word: ' ', meaning: 'x' }], grammar: [...plan.grammar, { focus: 'x' }] });
  assert.deepEqual(cards.map(card => card.front), ['買う', '友達', 'パン']);
  assert.deepEqual(warmupCards({ vocabulary: [], grammar: plan.grammar }), []);
  assert.deepEqual(warmupCards(undefined), []);
}

// 1b. A later chapter never shows a word planned for an earlier one; with none left there is no warm-up.
{
  const { plannedWordsBefore } = await import('../js/generation/prompts.js');
  const version = (id, ...words) => ({ id, languagePlan: { vocabulary: words.map(word => ({ word, meaning: 'x' })) } });
  const chapters = [{ id: 'c1', versions: [version('v1', 'briskly', 'to linger'), version('v1b', 'other path')] },
    { id: 'c2', versions: [version('v2', 'Briskly', 'ledger')] }, { id: 'c3', versions: [{ id: 'v3' }] }];
  const entries = [{ chapterId: 'c1', versionId: 'v1' }, { chapterId: 'c2', versionId: 'v2' }, { chapterId: 'c3', versionId: 'v3' }];
  assert.deepEqual(plannedWordsBefore(chapters, entries), ['Briskly', 'ledger', 'to linger'], 'newest first, once each, only the versions followed');
  assert.deepEqual(plannedWordsBefore(chapters, entries, 2), ['Briskly', 'ledger']);
  assert.deepEqual(plannedWordsBefore(chapters, []), []);
  assert.equal(warmupVisible(op({ kind: 'continue', plannedBefore: ['買う'] })), true);
  assert.equal(warmupVisible(op({ kind: 'continue', plannedBefore: ['買う', '友達', 'パン'] })), false);
  const view = createVocabWarmup(deps({ SPEECH_LANGUAGES, state: { furigana: true }, toast() {} })), root = view.createView();
  view.paint(root, op({ kind: 'continue', plannedBefore: ['買う'] }));
  assert.deepEqual(root.warmup.cards.map(card => card.front), ['友達', 'パン']);
}

// 2. Visible only for Create, Continue and Rewrite with a plan, until the chapter can be read or the run is cancelled.
{
  assert.equal(warmupVisible(op()), true);
  for (const kind of ['continue', 'rewrite']) assert.equal(warmupVisible(op({ kind })), true, kind);
  assert.equal(warmupVisible(op({ stage: 'plan', plan: undefined })), false);
  assert.equal(warmupVisible(op({ plan: { vocabulary: [], grammar: [], guidance: '' } })), false);
  assert.equal(warmupVisible(op({ plan: { vocabulary: [], grammar: plan.grammar, guidance: '' } })), false, 'grammar alone shows no warm-up');
  assert.equal(warmupVisible(op({ kind: 'examples' })), false);
  assert.equal(warmupVisible(op({ earlyApplied: true })), false);
  assert.equal(warmupVisible(op({ discardRequested: true })), false);
  for (const stage of ['ready', 'applied']) assert.equal(warmupVisible(op({ stage })), false, stage);
  assert.equal(warmupVisible(null), false);
}

// 3. Furigana sits over the kanji only; other languages and missing readings show plain headwords.
{
  assert.deepEqual(headwordSegments('買う', 'かう', 'ja'), [{ text: '買', reading: 'か' }, { text: 'う' }]);
  assert.deepEqual(headwordSegments('友達', 'ともだち', 'ja'), [{ text: '友達', reading: 'ともだち' }]);
  assert.deepEqual(headwordSegments('友達', '', 'ja'), [{ text: '友達' }]);
  assert.deepEqual(headwordSegments('Markt', 'x', 'de'), [{ text: 'Markt' }]);
}

// 4. Flip cards in a scroll-snap carousel: the meaning is hidden until the card is tapped (tapping again hides it);
// the learner moves on without revealing, by scrolling, button or arrow key; the last card wraps to the first.
{
  const state = { furigana: true };
  const warmup = createVocabWarmup(deps({ SPEECH_LANGUAGES, state }));
  const root = warmup.createView(), { count, track, previous, next } = root.parts;
  const scrolls = []; track.scrollTo = options => scrolls.push(options.left);
  const card = index => track.children[index].children[0], listen = index => track.children[index].children[1], front = index => card(index).children[0], back = index => card(index).children[1];
  assert.equal(root.hidden, true);
  warmup.paint(root, op());
  assert.equal(root.hidden, false);
  assert.equal(track.children.length, 3, 'one card per word');
  assert.equal(count.textContent, '1 of 3');
  assert.equal(text(front(0)), '買(か)う');
  assert.equal(text(front(1)), '友達(ともだち)');
  assert.match(back(0).textContent, /^Tap to reveal meaning$/);
  assert.equal(back(1).textContent, '', 'only the current card carries the hint');
  assert.equal(previous.disabled, true);
  assert.equal(next.getAttribute('aria-label'), 'Next card');
  assert.equal(listen(0).hidden, true, 'no speech host');
  assert.equal(root.parts.listen, undefined, 'the speaker sits on each card, not in the bottom row');
  await card(0).dispatch('click');
  assert.equal(back(0).textContent, 'to buy');
  assert.equal(card(0).getAttribute('aria-label'), '買う: to buy');
  await card(0).dispatch('click'); // tapping a revealed card hides it again and stays on the card
  assert.equal(count.textContent, '1 of 3');
  assert.equal(back(0).textContent, '', 'the reveal hint shows only until the first reveal');
  // Layout for the scroll position: cards 300px wide with an 8px gap.
  track.children.forEach((item, index) => Object.assign(item, { offsetWidth: 300, offsetLeft: 16 + index * 308 }));
  Object.assign(track, { scrollLeft: 0, scrollWidth: 940, clientWidth: 328 });
  await next.dispatch('click'); // moving on does not require revealing, and scrolls the card in
  assert.equal(count.textContent, '2 of 3');
  assert.deepEqual(scrolls, [308]);
  await card(1).dispatch('click'); await next.dispatch('click'); await previous.dispatch('click');
  assert.equal(back(1).textContent, '', 'cards are hidden again when revisited');
  // Tapping the peeking card brings it in instead of revealing it.
  await card(2).dispatch('click');
  assert.equal(count.textContent, '3 of 3');
  assert.deepEqual(root.parts.dots.children.map(dot => dot.className || ''), ['', '', 'on'], 'only the current card\'s dot is lit');
  assert.equal(back(2).textContent, '');
  // Scrolling picks the card nearest the scroll position; the end of the track is the last card.
  track.scrollLeft = 20; await track.dispatch('scroll');
  assert.equal(count.textContent, '1 of 3');
  track.scrollLeft = 290; await track.dispatch('scroll');
  assert.equal(count.textContent, '2 of 3');
  track.scrollLeft = 611; await track.dispatch('scroll');
  assert.equal(count.textContent, '3 of 3');
  track.scrollLeft = 0; await track.dispatch('scroll');
  assert.equal(count.textContent, '1 of 3');
  // A repaint of the same run keeps the learner's place and the cards.
  const first = track.children[0];
  warmup.paint(root, op({ stage: 'enrich' }));
  assert.equal(count.textContent, '1 of 3');
  assert.equal(track.children[0], first);
  await previous.dispatch('click'); // no card before the first
  assert.equal(count.textContent, '1 of 3');
  // Arrow keys page through the cards.
  await root.dispatch('keydown', { key: 'ArrowRight' }); await root.dispatch('keydown', { key: 'ArrowRight' });
  assert.equal(count.textContent, '3 of 3');
  assert.equal(next.getAttribute('aria-label'), 'Back to the first card');
  await card(2).dispatch('click');
  assert.equal(back(2).textContent, 'bread');
  await next.dispatch('click');
  assert.equal(count.textContent, '1 of 3');
  assert.equal(scrolls.at(-1), 0);
  // A new run starts from its first card; the early-opened chapter hides the warm-up.
  await next.dispatch('click');
  warmup.paint(root, op({ id: 'op-2' }));
  assert.equal(count.textContent, '1 of 3');
  warmup.paint(root, op({ id: 'op-2', earlyApplied: true }));
  assert.equal(root.hidden, true);
  warmup.paint(root, null);
  assert.equal(root.hidden, true);
  // The reader's furigana setting applies here too.
  state.furigana = false;
  warmup.paint(root, op({ id: 'op-3' }));
  assert.equal(front(0).classList.contains('hide-furigana'), true);
  // Keeping an offered card moves it to a lasting host; the move resets the scroll, so it returns to the current card.
  track.children.forEach((item, index) => Object.assign(item, { offsetWidth: 300, offsetLeft: 16 + index * 308 }));
  await next.dispatch('click');
  warmup.offer('op-3', 's-1', { message: 'Your story is ready' });
  scrolls.length = 0;
  assert.equal(warmup.keep('op-3', document.createElement('div')), true);
  assert.equal(count.textContent, '2 of 3');
  assert.deepEqual(scrolls, [308]);
  assert.equal(warmup.wasShown('op-1'), true);
  assert.equal(warmup.wasShown('op-x'), false);
}

// 5. Listening uses Japanese headword readings even with furigana hidden; failures are reported.
{
  const spoken = [], toasts = [];
  bridge.speech.available = true;
  bridge.speech.speak = async options => { spoken.push(options); return { status: 'completed' }; };
  try {
    const warmup = createVocabWarmup(deps({ SPEECH_LANGUAGES, state: { furigana: false }, toast: message => toasts.push(message) }));
    const root = warmup.createView(), { track, count } = root.parts;
    const vocabulary = [plan.vocabulary[0], { word: '上', meaning: 'above', reading: 'うえ' },
      { word: '朝', meaning: 'morning', reading: 'asa' }];
    warmup.paint(root, op({ plan: { vocabulary } }));
    const listen = track.children[0].children[1];
    assert.equal(listen.hidden, false);
    assert.equal(listen.getAttribute('aria-label'), 'Listen to 買う');
    await listen.dispatch('click');
    assert.deepEqual(spoken, [{ text: 'かう', language: 'ja-JP' }]);
    // Each card's speaker plays its own word without flipping it or moving the carousel.
    await track.children[1].children[1].dispatch('click');
    assert.deepEqual(spoken.at(-1), { text: 'うえ', language: 'ja-JP' });
    await track.children[2].children[1].dispatch('click');
    assert.deepEqual(spoken.at(-1), { text: '朝', language: 'ja-JP' });
    assert.equal(count.textContent, '1 of 3');
    assert.equal(track.children[1].children[0].dataset.revealed, 'false');
    bridge.speech.speak = async () => { throw new Error('No voice'); };
    await listen.dispatch('click');
    assert.deepEqual(toasts, ['Could not play audio: No voice']);
  } finally {
    bridge.speech.available = false;
    bridge.speech.speak = async () => ({ status: 'completed' });
  }
}

// 6. Plan readings: Japanese kana readings for kanji headwords are kept; anything else is dropped, never fatal.
{
  const decoded = decodePlan(JSON.stringify({ vocabulary: [
    { word: '友達', meaning: 'friend', reading: 'ともだち' },
    { word: 'パン', meaning: 'bread', reading: 'ぱん' },
    { word: '会う', meaning: 'to meet', reading: 'au' },
    { word: '朝', meaning: 'morning', reading: 42 }
  ], grammar: [], guidance: '' }), 'ja');
  assert.deepEqual(decoded.vocabulary, [{ word: '友達', meaning: 'friend', reading: 'ともだち' }, { word: 'パン', meaning: 'bread' }, { word: '会う', meaning: 'to meet' }, { word: '朝', meaning: 'morning' }]);
  assert.deepEqual(decodePlan(JSON.stringify({ vocabulary: [{ word: 'Markt', meaning: 'market', reading: 'まると' }], grammar: [], guidance: '' }), 'de').vocabulary, [{ word: 'Markt', meaning: 'market' }]);
  // Prompt contract: the plan asks for whole-headword hiragana readings for Japanese only, and short glosses.
  for (const phrase of ['For Japanese only, give every headword that contains kanji a reading field', 'hiragana reading of the whole headword', 'omit reading for kana-only headwords', 'For Russian only, give every headword a reading field', 'Omit reading for other languages', 'short contextual English gloss']) assert.ok(PLAN_INSTRUCTIONS.includes(phrase), phrase);
  assert.ok(!/warm-up/i.test(PLAN_INSTRUCTIONS), 'the model is asked for the format only; it is not told about the warm-up (prompt 2026-12-05.2)');
}

// 6b. Russian stress: kept as positions when the reading is the same word, dropped otherwise; the headword stays unmarked.
// The card shows it only once revealed, and speech and the accessible name keep the plain word.
{
  const decoded = decodePlan(JSON.stringify({ vocabulary: [
    { word: 'рынок', meaning: 'market', reading: 'ры\u0301нок' },
    { word: 'идти домой', meaning: 'to go home', reading: 'идти\u0301 домо\u0301й' },
    { word: 'купи\u0301ть', meaning: 'to buy' },
    { word: 'хлеб', meaning: 'bread', reading: 'ры\u0301нок' },
    { word: 'ёлка', meaning: 'fir tree', reading: 'ёлка' }
  ], grammar: [], guidance: '' }), 'ru-RU');
  assert.deepEqual(decoded.vocabulary, [{ word: 'рынок', meaning: 'market', stress: [1] }, { word: 'идти домой', meaning: 'to go home', stress: [3, 8] },
    { word: 'купить', meaning: 'to buy', stress: [3] }, { word: 'хлеб', meaning: 'bread' }, { word: 'ёлка', meaning: 'fir tree' }]);
  const view = createVocabWarmup(deps({ SPEECH_LANGUAGES: { ru: 'ru-RU' }, state: { furigana: false }, toast() {} })), root = view.createView();
  view.paint(root, op({ language: 'ru', plan: decoded }));
  const card = root.parts.track.children[0].children[0], front = () => card.children[0].textContent;
  assert.equal(front(), 'рынок', 'the stress is not given away before the tap');
  await card.dispatch('click');
  assert.equal(front(), 'ры\u0301нок');
  assert.equal(card.getAttribute('aria-label'), 'рынок: market');
  await card.dispatch('click');
  assert.equal(front(), 'рынок', 'hiding the meaning hides the stress');
}

// 7. While the warm-up shows, the checklist collapses to one line that expands it; without a plan it stays full.
{
  const createGenerationStatusUi = await loadFactory('js/generation/generation-status-ui.js', 'createGenerationStatusUi');
  const vocabWarmup = createVocabWarmup(deps({ SPEECH_LANGUAGES, state: { furigana: true } }));
  const ui = createGenerationStatusUi(deps({ generationLive: () => true, state: { stories: [], notifyWhenReady: false }, vocabWarmup }));
  const root = ui.createProgressView();
  ui.paintProgress(root, op({ stage: 'plan', plan: undefined }));
  assert.equal(root.stepsToggle.hidden, true);
  assert.equal(root.stepsList.hidden, false);
  ui.paintProgress(root, op());
  assert.equal(root.stepsToggle.hidden, false);
  assert.equal(root.stepsList.hidden, true);
  assert.equal(root.stepsToggle.getAttribute('aria-expanded'), 'false');
  assert.ok(root.stepsToggleText.textContent.length > 0, 'the line names the current step');
  await root.stepsToggle.dispatch('click');
  assert.equal(root.stepsList.hidden, false);
  assert.equal(root.stepsToggle.getAttribute('aria-expanded'), 'true');
  ui.paintProgress(root, op({ stage: 'enrich' }));
  assert.equal(root.stepsList.hidden, false, 'an expanded checklist stays open for the run');
  ui.paintProgress(root, op({ id: 'op-9' }));
  assert.equal(root.stepsList.hidden, true, 'a new run starts collapsed');
}

// 7a. The notification offer shows for short waits too, until the chapter is readable; never for work that sends none.
{
  const createGenerationStatusUi = await loadFactory('js/generation/generation-status-ui.js', 'createGenerationStatusUi');
  const ui = createGenerationStatusUi(deps({ generationLive: () => true, state: { stories: [], notifyWhenReady: false }, vocabWarmup: createVocabWarmup(deps({ SPEECH_LANGUAGES, state: { furigana: true } })) }));
  const offered = extra => {
    const root = ui.createProgressView(); root.presetEstimate = { steps: {}, total: 20000 };
    const find = root.querySelector.bind(root);
    root.querySelector = selector => selector === '.gen-wait' ? root.waitNote : find(selector);
    const query = document.querySelectorAll;
    document.querySelectorAll = selector => selector === '.gen-progress' ? [root] : [];
    ui.paintProgress(root, op(extra));
    document.querySelectorAll = query;
    return !root.waitNote.hidden;
  };
  assert.equal(offered({ id: 'short' }), true);
  assert.equal(offered({ id: 'open', stage: 'enrich', earlyApplied: true }), false);
  assert.equal(offered({ id: 'notes', kind: 'notes' }), false);
}

// 7b. The waiting note's notification offer is a quiet switch: on asks for notifications, and it can be turned off
// again. Without permission a line offers Allow, which asks again; a second Allow opens Android's notification settings.
{
  const { stubDom } = await import('./support/factory-harness.mjs');
  const createGenerationStatusUi = await loadFactory('js/generation/generation-status-ui.js', 'createGenerationStatusUi');
  const state = { stories: [], notifyWhenReady: false }, saves = [], asked = [], opened = [];
  let saveWorks = true, granted = false;
  const permissionUpdates = [];
  const dom = stubDom();
  const original = { ...bridge };
  // Fake interval: the permission poll runs on demand instead of after a real second.
  const realSetInterval = globalThis.setInterval, realClearInterval = globalThis.clearInterval, intervals = new Map();
  let nextInterval = 0;
  globalThis.setInterval = (fn, ms) => { const id = ++nextInterval; intervals.set(id, {fn, ms}); return id; };
  globalThis.clearInterval = id => intervals.delete(id);
  const runIntervals = ms => [...intervals.values()].filter(timer => timer.ms === ms).forEach(timer => timer.fn());
  bridge.hasNotificationPermission = () => granted;
  bridge.requestNotificationPermission = async () => { asked.push(true); return false; };
  bridge.openNotificationSettings = () => { opened.push(true); return true; };
  try {
    const ui = createGenerationStatusUi(deps({ $: dom.$, generationLive: () => true, state, onNotificationStatus: () => permissionUpdates.push(granted), vocabWarmup: createVocabWarmup(deps({ SPEECH_LANGUAGES, state })), trySaveSettings: () => { saves.push(state.notifyWhenReady); return saveWorks; } }));
    const root = ui.createProgressView(), note = root.children.find(child => child.className === 'gen-wait');
    const [row, status] = note.children, toggle = row.children[2], allow = status.children[1];
    assert.equal(row.tagName, 'LABEL', 'the whole row toggles the switch');
    assert.equal(toggle.getAttribute('role'), 'switch');
    assert.equal(row.children[1].textContent, 'Notify me when I can read it');
    toggle.checked = true; await toggle.dispatch('change');
    assert.equal(state.notifyWhenReady, true);
    assert.equal(asked.length, 1, 'turning it on asks for permission');
    assert.match(dom.$('notify-ready-status').textContent, /^Notifications are off for LingoMage\. Allow them/);
    assert.doesNotMatch(dom.$('notify-ready-status').textContent, /won’t be told/);
    await allow.dispatch('click');
    assert.deepEqual([asked.length, opened.length], [2, 0], 'the first Allow asks again');
    await allow.dispatch('click');
    assert.deepEqual([asked.length, opened.length], [2, 1], 'the next one opens the notification settings');
    toggle.checked = false; await toggle.dispatch('change');
    assert.equal(state.notifyWhenReady, false);
    assert.deepEqual(saves, [true, false]);
    saveWorks = false;
    ui.setReadyNotifications(true);
    assert.equal(asked.length, 3, 'enabling asks even when the preference cannot be saved');
    assert.equal(state.notifyWhenReady, false);
    assert.equal(dom.$('notify-ready').checked, false);
    granted = true;
    runIntervals(1000);
    assert.equal(permissionUpdates.at(-1), true, 'the Device row refreshes even without a host permission event');
  } finally { Object.assign(bridge, original); globalThis.setInterval = realSetInterval; globalThis.clearInterval = realClearInterval; }
}

// 8. A reveal is reported to the host of the cards (the revisit cards store the date); listening and skipping
// report nothing. The warm-up has no such host, so it records nothing (PED-006).
{
  const revealed = [];
  bridge.speech.available = true;
  try {
    const warmup = createVocabWarmup(deps({ SPEECH_LANGUAGES, onReveal: entry => revealed.push(entry), state: { furigana: true } }));
    const root = warmup.createView(), { track, next, previous } = root.parts;
    const card = { dispatch: (...args) => track.children[root.warmup.index].children[0].dispatch(...args) };
    const listen = { dispatch: (...args) => track.children[root.warmup.index].children[1].dispatch(...args) };
    warmup.paint(root, op());
    await next.dispatch('click'); await previous.dispatch('click'); await listen.dispatch('click');
    assert.deepEqual(revealed, [], 'skipping and listening report nothing');
    await card.dispatch('click');
    assert.deepEqual(revealed, [{ language: 'ja', word: '買う' }]);
  } finally { bridge.speech.available = false; }
}

console.log('vocab-warmup: ok');
