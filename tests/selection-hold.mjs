// Holding Speak: a tap speaks the selection, a full hold listens from its sentence, and moving away cancels.
import assert from 'node:assert/strict';
import { loadFactory, deps, stubDom, bridge } from './support/factory-harness.mjs';

const createReaderSelection = await loadFactory('js/reader/reader-selection.js', 'createReaderSelection');
const dom = stubDom();
const listeners = {};
dom.document.hidden = false;
dom.document.addEventListener = (type, fn) => { (listeners[type] ||= []).push(fn); };
const value = 'Hallo. Welt.';
const textNode = { nodeType: 3, nodeValue: value, childNodes: [] };
const story = dom.$('reader-story');
story.append(textNode);
story.contains = target => target === textNode || target === story;
dom.document.createTreeWalker = () => { let done = false; return { nextNode: () => done ? null : (done = true, textNode) }; };
const range = { startContainer: textNode, startOffset: 7, endContainer: textNode, endOffset: 11, getBoundingClientRect: () => ({ left: 10, right: 60, width: 50, top: 300, bottom: 320, height: 20 }) };
globalThis.Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 };
globalThis.NodeFilter = { SHOW_TEXT: 4, FILTER_REJECT: 2, FILTER_ACCEPT: 1 };
globalThis.matchMedia = () => ({ matches: false });
globalThis.document = dom.document;
globalThis.window = {
  innerWidth: 400, innerHeight: 800, addEventListener() {}, removeEventListener() {},
  getSelection: () => ({ isCollapsed: false, anchorNode: textNode, focusNode: textNode, getRangeAt: () => range, removeAllRanges() {} })
};
globalThis.getComputedStyle = () => ({});

// Timers run only when the test advances the clock.
let now = 0, nextId = 0;
const timers = new Map();
globalThis.setTimeout = (fn, ms = 0) => { timers.set(++nextId, { at: now + ms, fn }); return nextId; };
globalThis.clearTimeout = id => { timers.delete(id); };
const advance = async ms => {
  const end = now + ms;
  for (;;) {
    const due = [...timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
    if (!due) break;
    timers.delete(due[0]); now = due[1].at; due[1].fn();
  }
  now = end;
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

const spoken = [], listened = [];
bridge.speech.available = true;
bridge.speech.speak = async ({ text }) => { spoken.push(text); return { status: 'completed' }; };
bridge.translation.availability = async () => ({ available: true });
const state = { readerSelection: null, playerEnabled: true, player: null };
const toolbar = dom.$('selection-toolbar'), speak = dom.$('selection-speak'), hint = dom.$('selection-hold-hint');
toolbar.hidden = true; hint.hidden = true;
speak.closest = () => speak;
dom.$('reader-navigation-bar').closest = () => null;

createReaderSelection(deps({
  $: dom.$, state, SPEECH_LANGUAGES: { de: 'de-DE' },
  readerStory: () => ({ id: 's', language: 'de', title: 'Titel' }), activeChapter: () => ({ id: 'c' }),
  activeVersion: () => ({ id: 'v', story: value }), sentenceContext: () => 'Welt.', profileSnapshot: () => ({}),
  startListening: async options => { listened.push(options); }
}));

async function select() {
  listeners.selectionchange.forEach(fn => fn());
  await advance(200);
  assert.equal(toolbar.hidden, false, 'the toolbar is open');
}
const at = (x = 20, y = 20) => ({ button: 0, pointerId: 1, clientX: x, clientY: y, target: speak, detail: 1 });
const press = () => toolbar.dispatch('pointerdown', at());
const release = async () => { (listeners.pointerup || []).forEach(fn => fn(at())); await speak.dispatch('click', at()); await advance(0); };

await select();
await press();
await advance(150);
assert.equal(hint.hidden, true, 'a tap never flashes the hint');
await advance(100);
assert.equal(hint.hidden, false, 'a longer press shows the hint');
assert.equal(dom.$('selection-hold-hint-label').textContent, 'Hold to listen from here');
await release();
assert.equal(hint.hidden, true, 'releasing early removes the hint');
await advance(1000);
assert.deepEqual(listened, [], 'releasing early never starts listening');
assert.deepEqual(spoken, ['Welt'], 'releasing early speaks the selection');

for (const [name, cancel] of [
  ['moving away', () => toolbar.dispatch('pointermove', at(20, 45))],
  ['a cancelled pointer', () => listeners.pointercancel.forEach(fn => fn(at()))]
]) {
  await press(); await advance(300); await cancel();
  assert.equal(hint.hidden, true, `${name} removes the hint`);
  await advance(1000);
  assert.deepEqual(listened, [], `${name} cancels the hold`);
}
await press(); await advance(300); await toolbar.dispatch('pointermove', at(32, 32));
assert.equal(hint.hidden, false, 'a small drift keeps the hold');
await advance(400);
assert.deepEqual(listened, [], 'listening does not start before the full hold');
await advance(100);
// Unit 0 is the title, so the second sentence of the story is unit 2.
assert.deepEqual(listened, [{ startIndex: 2 }], 'a full hold listens from the selected sentence');
assert.equal(toolbar.hidden, true);
let swallowed = false;
listeners.click.forEach(fn => fn({ detail: 1, preventDefault() { swallowed = true; }, stopPropagation() {} }));
assert.equal(swallowed, true, 'the release after a full hold never reaches the text underneath');
await release();
assert.deepEqual(spoken, ['Welt'], 'the release after a full hold does not speak the selection');
listeners.pointerdown.forEach(fn => fn({}));
swallowed = false;
listeners.click.forEach(fn => fn({ detail: 1, preventDefault() { swallowed = true; }, stopPropagation() {} }));
assert.equal(swallowed, false, 'the next tap is an ordinary click');

state.player = {}; state.playerUnits = [{ source: 'story', start: 0, end: 6 }, { source: 'story', start: 7, end: 12 }];
await select();
await press(); await advance(250);
assert.equal(dom.$('selection-hold-hint-label').textContent, 'Hold to listen from here', 'the same words during playback');
await release();

// Android's long press may not select text while the toolbar is pressed; elsewhere it still does.
const blocked = type => { let prevented = false; listeners[type].forEach(fn => fn({ target: story, preventDefault() { prevented = true; } })); return prevented; };
await select();
assert.equal(blocked('selectstart'), false, 'selecting in the story is left alone');
await press();
assert.deepEqual([blocked('selectstart'), blocked('contextmenu')], [true, true], 'no native selection or menu under a held button');
let clicks = 0;
speak.click = () => { clicks++; };
listeners.pointerup.forEach(fn => fn(at()));
assert.equal(clicks, 1, 'released after that long press, which sends no click, it still speaks the selection');
assert.equal(blocked('selectstart'), false, 'selecting works again after the release');
await press(); listeners.pointerup.forEach(fn => fn(at()));
assert.equal(clicks, 1, 'an ordinary tap relies on its own click');

// Title selections have no sentence to listen from.
state.player = null;
await select();
state.readerSelection.kind = 'title';
await press(); await advance(1000);
assert.equal(hint.hidden, true);
assert.equal(listened.length, 1, 'holding on a title selection does nothing more');
console.log('selection hold: ok');
