// Player controls: one panel at a time, the sentence slider, following and its pause, speeds, and closing.
import assert from 'node:assert/strict';
import { loadFactory, deps, stubDom, bridge } from './support/factory-harness.mjs';

const createReaderPlayerUi = await loadFactory('js/reader/reader-player-ui.js', 'createReaderPlayerUi');
const dom = stubDom(), { $ } = dom, docListeners = {};
dom.document.addEventListener = (type, fn) => { (docListeners[type] ||= []).push(fn); };
dom.document.createTreeWalker = root => { let done = false; return { nextNode: () => done || !root.children[0] ? null : (done = true, root.children[0]) }; };
let sentenceTop = 300, selection = { isCollapsed: true }, now = 10000;
dom.document.createRange = () => ({ setStart() {}, setEnd() {}, getBoundingClientRect: () => ({ top: sentenceTop, bottom: sentenceTop + 20 }) });
globalThis.Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 };
globalThis.NodeFilter = { SHOW_TEXT: 4, FILTER_REJECT: 2, FILTER_ACCEPT: 1 };
globalThis.document = dom.document;
globalThis.window = { getSelection: () => selection, matchMedia: () => ({ matches: false }) };
Date.now = () => now;
const settle = () => new Promise(resolve => setTimeout(resolve, 5));

const text = 'Eins ist da. Zwei ist da. Drei ist da. Vier ist da.';
$('reader-story').append({ nodeType: 3, nodeValue: text, childNodes: [] });
$('reader-title').append({ nodeType: 3, nodeValue: 'Titel', childNodes: [] });
for (const id of ['reader-player', 'player-speeds', 'player-jump', 'player-follow', 'player-close', 'selection-toolbar', 'word-note-popover', 'story-question-return', 'reader-actions-menu', 'reader-navigation-panel', 'reader-preferences-panel']) $(id).hidden = true;
const panel = $('reader-panel'), scrolled = [];
panel.getBoundingClientRect = () => ({ top: 0, bottom: 800 });
panel.scrollBy = ({ top }) => scrolled.push(top);
$('reader-navigation-bar').getBoundingClientRect = () => ({ top: 0, bottom: 100 });
$('reader-player').getBoundingClientRect = () => ({ top: 700, bottom: 754 });
const rates = [0.75, 1, 1.25, 1.5].map(rate => { const button = dom.document.createElement('button'); button.dataset.rate = String(rate); button.closest = () => button; return button; });
$('player-speeds').querySelectorAll = () => rates;

// Each utterance runs until the test ends it.
const spoken = []; let finish = () => {};
const trackedSpeech = {
  speak: ({ text: words }) => { spoken.push(words); return new Promise(resolve => { finish = () => resolve({ status: 'completed' }); }); },
  stop: async () => {}, voices: async () => ({ voices: [] })
};
bridge.speech.available = true;
let stops = 0, saves = 0;
const state = { speechRate: 1, player: null };
const ui = createReaderPlayerUi(deps({ $, SPEECH_LANGUAGES: { de: 'de-DE' }, readerPanel: () => panel, state, trackedSpeech, stopSpeech: () => { stops++; }, trySaveSettings: () => { saves++; } }));
const listen = async () => { ui.runReaderPlayer({ language: 'de', title: 'Titel' }, { title: 'Titel', story: text }, () => true); await settle(); };
const click = async (id, event) => { await $(id).dispatch('click', event); await settle(); };
const handScroll = async () => { await panel.dispatch('wheel', { target: panel }); await panel.dispatch('scroll'); };
panel.closest = () => null;

await listen();
assert.equal($('reader-player').hidden, false);
assert.equal($('player-count').textContent, '1/5', 'the title counts as the first sentence');
assert.equal($('player-close').hidden, true, 'nothing to close while it plays');
assert.equal(state.following, true, 'every playback starts by following');

// One panel at a time, toggled by its own button.
await click('player-rate');
assert.deepEqual([$('player-speeds').hidden, $('player-jump').hidden, $('player-rate').attributes['aria-expanded']], [false, true, 'true']);
await click('player-position');
assert.deepEqual([$('player-speeds').hidden, $('player-jump').hidden, $('player-rate').attributes['aria-expanded']], [true, false, 'false']);

// The slider previews the sentence under the thumb and moves playback only on release.
const slide = value => { $('player-scrub').value = String(value); return $('player-scrub').dispatch('input'); };
await slide(4);
assert.deepEqual([$('player-count').textContent, $('player-jump-text').textContent.trim()], ['4/5', 'Drei ist da.']);
assert.equal(state.player.snapshot.index, 0);
await $('player-scrub').dispatch('change'); await settle();
assert.equal(state.player.snapshot.index, 3);
assert.equal($('player-jump').hidden, false, 'the slider stays open');
await slide(2); await slide(4); await $('player-scrub').dispatch('pointerup'); await settle();
await click('player-next');
assert.equal($('player-count').textContent, '5/5', 'a drag that ends where it began leaves the position live');
assert.equal($('player-jump').hidden, false, 'previous and next keep the slider open');
await click('player-rate'); await click('player-prev');
assert.equal($('player-speeds').hidden, true, 'previous and next close the speeds');

// Following scrolls only when the sentence leaves the space between the chapter bar and the player.
scrolled.length = 0; sentenceTop = 690; await click('player-prev');
assert.equal(scrolled.length, 1, 'a sentence behind the player is brought into view');
scrolled.length = 0; sentenceTop = 300; await click('player-prev');
assert.deepEqual(scrolled, []);

// The app's own scrolling, and a touch that scrolls nothing, keep following; the learner's scrolling stops it.
await panel.dispatch('scroll'); assert.equal(state.following, true);
await panel.dispatch('touchmove', { target: panel }); assert.equal(state.following, true);
now += 5000; await panel.dispatch('scroll'); assert.equal(state.following, true);
await click('player-position'); await handScroll();
assert.equal(state.following, false);
assert.equal($('player-jump').hidden, true, 'scrolling closes the open panel');
assert.equal($('player-follow').hidden, false);
assert.equal($('player-follow-arrow').textContent, '', 'no arrow while the sentence is visible');
sentenceTop = 900; await panel.dispatch('scroll'); assert.equal($('player-follow-arrow').textContent.trim(), '↓');
sentenceTop = 20; await panel.dispatch('scroll'); assert.equal($('player-follow-arrow').textContent.trim(), '↑');
scrolled.length = 0; finish(); await settle();
assert.deepEqual(scrolled, [], 'the next sentence does not pull the page back');
await click('player-rate'); assert.equal($('player-follow').hidden, true, 'an open panel takes the place of Follow along');
await click('player-rate'); assert.equal($('player-follow').hidden, false);
await click('player-follow');
assert.equal(state.following, true); assert.equal($('player-follow').hidden, true); assert.equal(scrolled.length, 1);

// Playing, stepping and jumping also follow again.
for (const resume of [
  async () => { await click('player-toggle'); await click('player-toggle'); },
  () => click('player-next'), () => click('player-prev'),
  async () => { await slide(2); await $('player-scrub').dispatch('change'); }
]) { await handScroll(); assert.equal(state.following, false); await resume(); assert.equal(state.following, true); }

// Selected text or an open note holds the page still.
sentenceTop = 900;
for (const [hold, release] of [
  [() => { selection = { isCollapsed: false }; }, () => { selection = { isCollapsed: true }; }],
  [() => { $('word-note-popover').hidden = false; }, () => { $('word-note-popover').hidden = true; }]
]) { hold(); scrolled.length = 0; finish(); await settle(); assert.deepEqual(scrolled, []); release(); }
finish(); await settle(); assert.equal(scrolled.length, 1, 'following goes on with the next sentence');

// Speed: applied at once, saved, and the list closes.
await click('player-rate'); await click('player-speeds', { target: rates[2] });
assert.deepEqual([state.speechRate, saves, $('player-rate-value').textContent, $('player-speeds').hidden], [1.25, 1, '1.25×', true]);
assert.deepEqual(rates.map(button => button.attributes['aria-pressed']), ['false', 'false', 'true', 'false']);

// Back and Escape close a panel first; a tap on the text closes it without moving playback.
await click('player-position'); assert.equal(ui.closePlayerPanel(), true); assert.equal(ui.closePlayerPanel(), false);
await click('player-position');
const index = state.player.snapshot.index;
await $('reader-story').dispatch('pointerdown'); await panel.dispatch('pointerdown', { target: panel }); await click('reader-story');
assert.equal($('player-jump').hidden, true); assert.equal(state.player.snapshot.index, index);

// Paused: the close button appears and stops listening.
await click('player-toggle');
assert.equal($('player-close').hidden, false);
await click('player-close'); assert.equal(stops, 1);
await click('player-toggle');

// The end of the chapter takes the player away.
for (let i = 0; i < 8; i++) { finish(); await settle(); }
await new Promise(resolve => setTimeout(resolve, 1500)); finish(); await settle();
assert.equal(state.player, null); assert.equal($('reader-player').hidden, true);
assert.equal(panel.classList.contains('has-player'), false);
console.log('reader player ui: ok');
