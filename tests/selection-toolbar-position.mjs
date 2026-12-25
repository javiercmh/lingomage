// The selection toolbar stays clear of the reader's top edge and follows its selection out of view.
import assert from 'node:assert/strict';
import { loadFactory, deps, stubDom, bridge } from './support/factory-harness.mjs';

const createReaderSelection = await loadFactory('js/reader/reader-selection.js', 'createReaderSelection');
const dom = stubDom();
const listeners = {};
dom.document.hidden = false;
dom.document.addEventListener = (type, fn) => { (listeners[type] ||= []).push(fn); };
const textNode = { nodeType: 3, nodeValue: 'Hallo', childNodes: [] };
const story = dom.$('reader-story');
story.append(textNode);
story.contains = target => target === textNode || target === story;
dom.document.createTreeWalker = () => { let done = false; return { nextNode: () => done ? null : (done = true, textNode) }; };

let rect;
const place = top => { rect = { left: 100, right: 160, width: 60, top, bottom: top + 20, height: 20 }; };
const range = { startContainer: textNode, startOffset: 0, endContainer: textNode, endOffset: 5, getBoundingClientRect: () => rect };
globalThis.Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 };
globalThis.NodeFilter = { SHOW_TEXT: 4, FILTER_REJECT: 2, FILTER_ACCEPT: 1 };
globalThis.matchMedia = () => ({ matches: false });
globalThis.document = dom.document;
globalThis.window = {
  innerWidth: 400, innerHeight: 800, addEventListener() {}, removeEventListener() {},
  getSelection: () => ({ isCollapsed: false, anchorNode: textNode, focusNode: textNode, getRangeAt: () => range, removeAllRanges() {} })
};
// A 30px status bar inset: the reader panel pads its top by 12px more than that.
const panel = { scrollTop: 0, getBoundingClientRect: () => ({ top: 0 }) };
const stickyTop = new Map();
globalThis.getComputedStyle = element => element === panel ? { paddingTop: '42px' } : { top: `${stickyTop.get(element) || 0}px` };
bridge.translation.availability = async () => ({ available: true });

const toolbar = dom.$('selection-toolbar');
toolbar.hidden = true; toolbar.offsetWidth = 300; toolbar.offsetHeight = 52;
const bar = dom.$('reader-navigation-bar');
bar.closest = selector => selector === '.reader-panel' ? panel : null;
let barTop = 200;
bar.getBoundingClientRect = () => ({ top: barTop, bottom: barTop + 66 });
const anchor = dom.$('reader-player-anchor'), player = dom.$('reader-player');
anchor.hidden = true; stickyTop.set(anchor, 74);
let anchorTop = 300;
anchor.getBoundingClientRect = () => ({ top: anchorTop });
player.getBoundingClientRect = () => ({ bottom: anchorTop + 54 });

createReaderSelection(deps({
  $: dom.$, state: { readerSelection: null }, SPEECH_LANGUAGES: { de: 'de-DE' },
  readerStory: () => ({ id: 's', language: 'de' }), activeChapter: () => ({ id: 'c' }),
  activeVersion: () => ({ id: 'v', story: 'Hallo' }), sentenceContext: () => 'Hallo', profileSnapshot: () => ({})
}));

place(400);
const realSetTimeout = globalThis.setTimeout;
let scheduled;
globalThis.setTimeout = fn => { scheduled = fn; return 1; };
listeners.selectionchange.forEach(fn => fn());
globalThis.setTimeout = realSetTimeout;
scheduled();
const scrollTo = top => { place(top); listeners.scroll.forEach(fn => fn()); };
const shown = () => ({ top: toolbar.style.top, visibility: toolbar.style.visibility });

assert.deepEqual(shown(), { top: '338px', visibility: '' }, 'above the selection');
scrollTo(80);
assert.deepEqual(shown(), { top: '110px', visibility: '' }, 'below a selection with no room under the status bar');
scrollTo(-200);
assert.equal(shown().visibility, 'hidden', 'out of sight once the selection is scrolled past');
assert.equal(toolbar.hidden, false, 'still open, so scrolling keeps repositioning it');
scrollTo(900);
assert.equal(shown().visibility, 'hidden', 'out of sight below the screen');
scrollTo(400);
assert.deepEqual(shown(), { top: '338px', visibility: '' }, 'back with the selection');

// Scrolled: the chapter bar is pinned under the status bar, whether or not its floating style is set yet.
panel.scrollTop = 500; barTop = 42;
scrollTo(140);
assert.deepEqual(shown(), { top: '170px', visibility: '' }, 'below the selection rather than over the floating bar');
scrollTo(80);
assert.equal(shown().visibility, 'hidden', 'a selection behind the floating bar counts as out of view');

anchor.hidden = false; anchorTop = 116;
scrollTo(200);
assert.deepEqual(shown(), { top: '230px', visibility: '' }, 'below the selection rather than over the pinned player');
scrollTo(140);
assert.equal(shown().visibility, 'hidden', 'a selection behind the player counts as out of view');
anchorTop = 300;
scrollTo(200);
assert.deepEqual(shown(), { top: '138px', visibility: '' }, 'a player still in the text flow covers nothing above it');

console.log('PASS selection toolbar position');
