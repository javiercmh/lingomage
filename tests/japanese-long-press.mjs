// A long press on Japanese text marks the whole word as one selection unit, only while the finger is down, so Android
// selects it natively and its handles then move freely.
import assert from 'node:assert/strict';
import { loadFactory, deps, stubDom, bridge } from './support/factory-harness.mjs';

const createReaderSelection = await loadFactory('js/reader/reader-selection.js', 'createReaderSelection');
bridge.translation.availability = async () => ({ available: true });
globalThis.Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 };
globalThis.NodeFilter = { SHOW_TEXT: 4, FILTER_REJECT: 2, FILTER_ACCEPT: 1 };
globalThis.getComputedStyle = () => ({ fontSize: '20px' });

const dom = stubDom(), listeners = {}, story = dom.$('reader-story');
dom.document.addEventListener = (type, fn) => { (listeners[type] ||= []).push(fn); };
// 黄色の借: each character is 20px wide on a line from y 100 to 120, with readings above it.
const piece = (text, parents) => {
  const node = { nodeType: 3, nodeValue: text };
  node.parentElement = { closest: selector => parents[selector] || null };
  return node;
};
const element = name => { const classes = new Set(); return { name, classes, classList: { add: c => classes.add(c), remove: c => classes.delete(c) } }; };
const ruby = element('黄色'), plainRuby = element('借');
const nodes = [piece('黄色', { ruby }), piece('の', {}), piece('借', { ruby: plainRuby })];
story.contains = target => target === story || nodes.includes(target);
const starts = [0, 2, 3];
dom.document.createTreeWalker = () => { let i = 0; return { nextNode: () => nodes[i++] || null }; };
dom.document.createRange = () => {
  const range = { setStart(node, at) { range.startContainer = node; range.from = starts[nodes.indexOf(node)] + at; }, setEnd() {},
    getBoundingClientRect: () => ({ left: range.from * 20, right: range.from * 20 + 20, top: 100, bottom: 120, height: 20 }) };
  return range;
};
// Like the browser: the caret goes to the nearer side of a character, and there is none on a reading.
dom.document.caretPositionFromPoint = (x, y) => {
  if (y < 100) return null;
  const caret = Math.round(x / 20), index = caret <= 2 ? 0 : caret === 3 ? 1 : 2;
  return { offsetNode: nodes[index], offset: caret - starts[index] };
};
story.nodeType = 1; story.matches = () => false; story.append(...nodes);
globalThis.document = dom.document;
globalThis.window = { innerWidth: 400, innerHeight: 800, addEventListener() {}, getSelection: () => ({ isCollapsed: true }) };
let language = 'ja';
createReaderSelection(deps({
  $: dom.$, state: { readerSelection: null }, SPEECH_LANGUAGES: { ja: 'ja-JP', de: 'de-DE' }, readerStory: () => ({ id: 's', language })
}));
const fire = (type, event = {}) => (listeners[type] || []).forEach(fn => fn({ target: story, pointerType: 'touch', preventDefault() {}, ...event }));
const held = () => [ruby, plainRuby].filter(item => item.classes.has('held-word')).map(item => item.name).join();
const press = (x, y, extra) => { fire('pointerdown', { clientX: x, clientY: y, ...extra }); return held(); };

for (const x of [2, 12, 25, 38]) assert.equal(press(x, 110), '黄色', `the whole word from x ${x}, also on the right half of a character`);
assert.equal(press(20, 94), '黄色', 'a press on the reading holds the word below it');
assert.equal(press(75, 110), '借', 'the next press replaces the held word');
assert.equal(press(50, 110), '', 'plain kana keep the platform choice');
assert.equal(press(20, 60), '', 'a press above the line holds nothing');
for (const type of ['contextmenu', 'pointerup', 'pointercancel']) {
  assert.equal(press(12, 110), '黄色'); fire(type);
  assert.equal(held(), '', `${type} releases the word, so its handles can shorten the selection`);
}
assert.equal(press(12, 110, { pointerType: 'mouse' }), '', 'a mouse selects freely');
language = 'de';
assert.equal(press(12, 110), '', 'other languages keep the platform choice');
console.log('PASS a long press on Japanese text or its reading takes the whole word only while the finger is down');
