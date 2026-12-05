// Vocabulary warm-up (PED-006): plan cards, visibility, flip-card navigation, furigana and listening.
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

// 1. Cards: words then grammar, malformed entries skipped.
{
  const cards = warmupCards({ vocabulary: [...plan.vocabulary, { word: ' ', meaning: 'x' }], grammar: [...plan.grammar, { focus: 'x' }] });
  assert.deepEqual(cards.map(card => [card.kind, card.front]), [['word', '買う'], ['word', '友達'], ['word', 'パン'], ['grammar', '〜に会う']]);
  assert.deepEqual(warmupCards(undefined), []);
}

// 2. Visible only for Create, Continue and Rewrite with a plan, until the chapter can be read or the run is cancelled.
{
  assert.equal(warmupVisible(op()), true);
  for (const kind of ['continue', 'rewrite']) assert.equal(warmupVisible(op({ kind })), true, kind);
  assert.equal(warmupVisible(op({ stage: 'plan', plan: undefined })), false);
  assert.equal(warmupVisible(op({ plan: { vocabulary: [], grammar: [], guidance: '' } })), false);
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

// 4. Flip cards: the meaning is hidden until the card is tapped (tapping again hides it); the learner can move on
// without revealing, by button, swipe or arrow key; the last card wraps to the first.
{
  const state = { furigana: true };
  const warmup = createVocabWarmup(deps({ SPEECH_LANGUAGES, state }));
  const root = warmup.createView(), { count, card, front, back, previous, next, listen } = root.parts;
  assert.equal(root.hidden, true);
  warmup.paint(root, op());
  assert.equal(root.hidden, false);
  assert.equal(count.textContent, '1 of 4');
  assert.equal(text(front), '買(か)う');
  assert.match(back.textContent, /^Tap to reveal meaning$/);
  assert.equal(previous.disabled, true);
  assert.equal(next.getAttribute('aria-label'), 'Next card');
  assert.equal(listen.hidden, true, 'no speech host');
  await card.dispatch('click');
  assert.equal(back.textContent, 'to buy');
  await card.dispatch('click'); // tapping a revealed card hides it again and stays on the card
  assert.equal(count.textContent, '1 of 4');
  assert.match(back.textContent, /^Tap to reveal meaning$/);
  await next.dispatch('click'); // moving on does not require revealing
  assert.equal(count.textContent, '2 of 4');
  assert.equal(text(front), '友達(ともだち)');
  await card.dispatch('click'); await next.dispatch('click'); await previous.dispatch('click');
  assert.match(back.textContent, /^Tap to reveal meaning$/, 'cards are hidden again when revisited');
  await previous.dispatch('click');
  assert.equal(count.textContent, '1 of 4');
  // A repaint of the same run keeps the learner's place.
  warmup.paint(root, op({ stage: 'enrich' }));
  assert.equal(count.textContent, '1 of 4');
  // Swipes: left goes forward, right goes back, a short drag or a vertical drag does nothing, and no click flips.
  const swipe = async (dx, dy = 0) => {
    await card.dispatch('pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 100 });
    await card.dispatch('pointermove', { pointerId: 1, clientX: 200 + dx, clientY: 100 + dy });
    await card.dispatch('pointerup', { pointerId: 1, clientX: 200 + dx, clientY: 100 + dy });
  };
  await swipe(-80);
  assert.equal(count.textContent, '2 of 4');
  await card.dispatch('click'); // the click that follows a swipe is swallowed
  assert.match(back.textContent, /^Tap to reveal meaning$/);
  await swipe(90);
  assert.equal(count.textContent, '1 of 4');
  await swipe(90); // no card before the first
  assert.equal(count.textContent, '1 of 4');
  await swipe(-15); await swipe(-20, 80);
  assert.equal(count.textContent, '1 of 4');
  await new Promise(resolve => setTimeout(resolve, 150)); // later taps flip again
  // Arrow keys page through the cards.
  await root.dispatch('keydown', { key: 'ArrowRight' }); await root.dispatch('keydown', { key: 'ArrowRight' }); await root.dispatch('keydown', { key: 'ArrowRight' });
  assert.equal(count.textContent, '4 of 4');
  assert.match(back.textContent, /^Tap to reveal explanation$/);
  assert.equal(next.getAttribute('aria-label'), 'Back to the first card');
  await card.dispatch('click');
  assert.equal(back.textContent, 'You meet someone with に.');
  await next.dispatch('click');
  assert.equal(count.textContent, '1 of 4');
  // A new run starts from its first card; the early-opened chapter hides the warm-up.
  await next.dispatch('click');
  warmup.paint(root, op({ id: 'op-2' }));
  assert.equal(count.textContent, '1 of 4');
  warmup.paint(root, op({ id: 'op-2', earlyApplied: true }));
  assert.equal(root.hidden, true);
  warmup.paint(root, null);
  assert.equal(root.hidden, true);
  // The reader's furigana setting applies here too.
  state.furigana = false;
  warmup.paint(root, op({ id: 'op-3' }));
  assert.equal(front.classList.contains('hide-furigana'), true);
}

// 5. Listening speaks the headword in the story language; failures are reported, grammar cards cannot be spoken.
{
  const spoken = [], toasts = [];
  bridge.speech.available = true;
  bridge.speech.speak = async options => { spoken.push(options); return { status: 'completed' }; };
  try {
    const warmup = createVocabWarmup(deps({ SPEECH_LANGUAGES, state: { furigana: true }, toast: message => toasts.push(message) }));
    const root = warmup.createView(), { listen, next } = root.parts;
    warmup.paint(root, op());
    assert.equal(listen.hidden, false);
    assert.equal(listen.getAttribute('aria-label'), 'Listen to 買う');
    await listen.dispatch('click');
    assert.deepEqual(spoken, [{ text: '買う', language: 'ja-JP' }]);
    bridge.speech.speak = async () => { throw new Error('No voice'); };
    await listen.dispatch('click');
    assert.deepEqual(toasts, ['Could not play audio: No voice']);
    for (let i = 0; i < 3; i++) await next.dispatch('click');
    assert.equal(listen.hidden, true, 'grammar card');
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
  for (const phrase of ['For Japanese only, give every headword that contains kanji a reading field', 'hiragana reading of the whole headword', 'omit reading for kana-only headwords and for other languages', 'warm-up while the story is written']) assert.ok(PLAN_INSTRUCTIONS.includes(phrase), phrase);
}

console.log('vocab-warmup: ok');
