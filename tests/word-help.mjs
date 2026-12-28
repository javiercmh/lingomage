// Help under a revisit card that was not remembered (PED-009): the saved sentence, its place in a story, and an
// explanation and examples that are requested once and saved.
import assert from 'node:assert/strict';
import { loadFactory, deps } from './support/factory-harness.mjs';
import { createTreeDom } from './support/tree-dom.mjs';
import { createSignalsTracker, mergeSignals } from '../js/tracking/consultation-signals.js';
import { cardSentence, excerptBounds, findForm, lookupPlace } from '../js/screens/word-help.js';
import { validSignals, emptySignals } from '../js/core/workspace-storage.js';

assert.deepEqual(findForm('Она знала, что он прав.', 'он', 'ru'), [15, 17], 'a whole word, not a part of another');
assert.deepEqual(findForm('今日は勉強。', '勉強', 'ja'), [3, 5]);
assert.equal(findForm('Ein Haus.', 'Maus', 'de'), null);

// The preview takes a short sentence before and some text after; a long one before is left out.
assert.deepEqual(excerptBounds('Es war spät. Er ging heim. Dann schlief er.', 13, 26), [0, 43]);
assert.equal(excerptBounds(`${'a'.repeat(90)}. Er ging heim.`, 92, 106)[0], 92);
assert.equal(excerptBounds('x'.repeat(400), 0, 10)[1], 170);

const entry = { word: 'gehen', meaning: 'to go', meanings: [{ text: 'to go', count: 1, sentence: 'Er ging heim.' }], contexts: [] };
const version = { id: 'v1', story: 'Es war spät. Er ging heim.', glossary: [{ word: 'gehen', meaning: 'to go', forms: ['ging'] }] };
const story = { id: 's1', title: 'Der Weg', language: 'de', chapters: [{ id: 'c1', versions: [version] }], paths: [{ id: 'p1', entries: [{ chapterId: 'c1', versionId: 'v1' }] }] };
const chapters = item => item.chapters;
{
  const place = lookupPlace(entry, 'de', [story], chapters);
  assert.equal(place.sentence.slice(...place.range), 'ging', 'the note names the form that stands in the text');
  assert.deepEqual([place.story.id, place.offset], ['s1', 13]);
  const gone = lookupPlace(entry, 'de', [], chapters);
  assert.deepEqual([gone.sentence, gone.story, gone.range], ['Er ging heim.', undefined, null]);
  assert.equal(lookupPlace({ word: 'x', meaning: 'y' }, 'de', [story], chapters), null);
}

// A revisit card asks in the sentence its meaning was saved with, only when the word can be marked there.
{
  const card = cardSentence(entry, 'de', [story], chapters);
  assert.deepEqual([card.text.slice(...card.range), card.title, card.source.slice(card.offset)], ['ging', 'Der Weg', 'Er ging heim.']);
  assert.equal(cardSentence(entry, 'de', [], chapters), null, 'the form is unknown once the story is gone');
  assert.equal(cardSentence({ word: 'gehen', meaning: 'to go', contexts: [{ sentence: 'Wir gehen.' }] }, 'de', [], chapters), null, 'another sentence may show another sense');
  assert.equal(cardSentence({ word: 'Er ging heim.', meaning: 'x', meanings: [{ text: 'x', sentence: 'Er ging heim.' }] }, 'de', [], chapters), null, 'a whole sentence has no context');
  const ja = cardSentence({ word: '諦める', meaning: 'give up', meanings: [{ text: 'give up', sentence: '彼は諦めていない。', ruby: [{ text: '諦', reading: 'あきら' }, { text: 'めて' }] }] }, 'ja', [], chapters);
  assert.equal(ja.text.slice(...ja.range), '諦めて', 'the reading kept with the lookup names the form');
  const ruStory = note => ({ id: 'r', title: 'Река', language: 'ru', chapters: [{ id: 'c', versions: [{ id: 'v', story: 'Мы шли к воде.', glossary: [{ word: 'вода', forms: ['воде'], ...note }] }] }] });
  const ru = note => cardSentence({ word: 'вода', meaning: 'water', meanings: [{ text: 'water', sentence: 'Мы шли к воде.' }] }, 'ru', [ruStory(note)], chapters);
  assert.equal(ru({ stress: [3], formStress: { воде: [3] } }).stressed, 'воде\u0301');
  assert.equal(ru({ stress: [3] }).stressed, undefined, 'the headword’s stress is never guessed onto another form');
}

// A lookup saves where its sentence stood, so a sentence two stories share opens the one it came from.
{
  let stored = emptySignals();
  const tracker = createSignalsTracker({ calendar: { dateKey: () => '2026-12-23' }, persistence: { load: () => ({ status: 'valid', value: emptySignals() }), save: value => { stored = structuredClone(value); } } });
  const other = { id: 's0', title: 'Copy', language: 'de', chapters: [{ id: 'c0', versions: [{ ...version, id: 'v0' }] }] };
  tracker.record({ language: 'de', kind: 'note', word: 'gehen', meaning: 'to go', action: 'note', sentence: 'Er ging heim.', where: 's1/v1' });
  const [looked] = tracker.ranked('de');
  assert.equal(looked.meanings[0].where, 's1/v1');
  assert.equal(looked.contexts[0].where, 's1/v1');
  assert.equal(lookupPlace(looked, 'de', [other, story], chapters).story.id, 's1');
  assert.equal(lookupPlace(looked, 'de', [other], chapters).story.id, 's0', 'a deleted story falls back to the text');
  assert.equal(validSignals(stored), true);
  assert.equal(mergeSignals(emptySignals(), stored).languages.de.items.gehen.meanings[0].where, 's1/v1');
}

const dom = createTreeDom();
Object.assign(globalThis, dom.globals);
const createWordHelp = await loadFactory('js/screens/word-help.js', 'createWordHelp');
let disk = { version: 1, languages: { de: { items: { gehen: { kind: 'note', ...entry, counts: { note: 1 }, days: ['2026-12-20'], last: '2026-12-20' } } } } };
const signals = createSignalsTracker({ clock: { now: () => Date.UTC(2026, 11, 23, 12) }, calendar: { dateKey: ms => new Date(ms).toISOString().slice(0, 10) },
  persistence: { load: () => ({ status: 'valid', value: disk }), save: value => { disk = structuredClone(value); } } });
const state = { stories: [story], readerPositions: {}, languageLocales: {}, furigana: true };
const requests = [], opened = [], released = [];
let reply = () => { throw new Error('offline'); };
const runtime = {};
const help = createWordHelp(deps({
  signals, state, runtime, normalizeChapters: chapters, ensureStoryPaths() {}, openStory: item => opened.push(item.id),
  createHelpLoading: () => dom.document.createElement('div'), createInlineListenButton: () => dom.document.createElement('button'),
  decodeHelp: text => ({ explanation: text }), profileSnapshot: () => ({ language: 'de-DE' }),
  readerAi: async (kind, input) => { requests.push({ kind, input }); return reply(); },
  releaseInvalidReaderResponse: async () => { released.push(Boolean(disk.languages.de.items.gehen.help)); }, releaseSavedInference: async () => {},
  stopBackgroundContext: async () => {}
}));
const tab = (panel, kind) => panel.querySelector(`[data-help="${kind}"]`);

let panel = help.panel({ language: 'de', word: 'gehen' });
assert.match(panel.textContent, /Er ging heim\./, 'the sentence shows without a request');
assert.equal(requests.length, 0);
assert.match(panel.querySelector('.word-help-passage').className, /help-text-selectable/, 'the words can be selected');
dom.dispatch(panel.querySelector('.word-help-page'), 'click');
assert.deepEqual(opened, [], 'only the button opens the story');
dom.dispatch(panel.querySelector('.word-help-read'), 'click');
assert.deepEqual(opened, ['s1']);
assert.deepEqual(state.readerPositions['s1:p1'], { chapterId: 'c1', versionId: 'v1', textOffset: 16, scrollTop: 0 });

// A failure says so, saves nothing and waits for Retry.
dom.dispatch(tab(panel, 'explanation'), 'click');
await panel.done;
assert.equal(requests.length, 1);
assert.equal(requests[0].input.passage, 'ging');
assert.equal(disk.languages.de.items.gehen.help, undefined);
assert.match(panel.textContent, /Retry/);
reply = () => 'It means to walk.';
dom.dispatch(panel.querySelector('.word-help-action'), 'click');
await panel.done;
assert.match(panel.textContent, /It means to walk\./);
assert.equal(disk.languages.de.items.gehen.help.explanation.text, 'It means to walk.');
assert.equal(released.at(-1), true, 'saved before the request is released');

// Saved answers are shown again without a request; a changed meaning asks anew.
reply = () => JSON.stringify({ examples: ['Wir gehen.', 'Ich gehe.', 'Sie gehen.'].map(sentence => ({ sentence, translation: 'go', highlight: sentence.split(' ')[1].slice(0, -1) })) });
dom.dispatch(tab(panel, 'examples'), 'click');
await panel.done;
assert.equal(disk.languages.de.items.gehen.help.examples.list.length, 3);
assert.equal(validSignals(disk), true);
panel = help.panel({ language: 'de', word: 'gehen' });
dom.dispatch(tab(panel, 'explanation'), 'click');
dom.dispatch(tab(panel, 'examples'), 'click');
assert.match(panel.textContent, /Wir gehen\./);
assert.equal(requests.length, 3);
signals.data.languages.de.items.gehen.meaning = 'to leave';
panel = help.panel({ language: 'de', word: 'gehen' });
dom.dispatch(tab(panel, 'explanation'), 'click');
await panel.done;
assert.equal(requests.length, 4);

// A second request while one runs says so.
{
  let finish;
  reply = () => new Promise(resolve => { finish = resolve; });
  signals.data.languages.de.items.gehen.meaning = 'to stroll';
  const busy = help.panel({ language: 'de', word: 'gehen' });
  dom.dispatch(tab(busy, 'examples'), 'click');
  const first = busy.done;
  await new Promise(resolve => setImmediate(resolve));
  dom.dispatch(tab(busy, 'explanation'), 'click');
  await busy.done;
  assert.match(busy.textContent, /Another AI request is still running\./);
  finish('broken'); await first;
}

// Merging keeps the later answer of each kind.
const older = structuredClone(disk); older.languages.de.items.gehen.help.explanation = { text: 'old', createdAt: '2020' };
assert.notEqual(mergeSignals(structuredClone(disk), older).languages.de.items.gehen.help.explanation.text, 'old');
assert.equal(validSignals(mergeSignals(emptySignals(), disk)), true);
// Japanese examples get their readings from a second request.
{
  const ja = { version: 1, languages: { ja: { items: { 勉強: { kind: 'note', word: '勉強', meaning: 'study', counts: { note: 1 }, days: ['2026-12-20'], last: '2026-12-20' } } } } };
  let stored = ja;
  const tracker = createSignalsTracker({ calendar: { dateKey: () => '2026-12-23' }, persistence: { load: () => ({ status: 'valid', value: ja }), save: value => { stored = structuredClone(value); } } });
  const replies = [JSON.stringify({ examples: [1, 2, 3].map(n => ({ sentence: `勉強${n}`, translation: 'study', highlight: '勉強' })) }),
    JSON.stringify({ readings: [0, 1, 2].map(id => ({ id, reading: 'べんきょう' })) })];
  const japanese = createWordHelp(deps({ signals: tracker, state: { ...state, stories: [] }, runtime: {}, normalizeChapters: chapters,
    createHelpLoading: () => dom.document.createElement('div'), createInlineListenButton: () => dom.document.createElement('button'),
    readerAi: async () => replies.shift(), releaseInvalidReaderResponse: async () => {}, releaseSavedInference: async () => {}, stopBackgroundContext: async () => {} }));
  const card = japanese.panel({ language: 'ja', word: '勉強' });
  assert.equal(tab(card, 'story'), null, 'no saved sentence, no story tab');
  dom.dispatch(tab(card, 'examples'), 'click');
  await card.done;
  assert.equal(stored.languages.ja.items['勉強'].help.examples.list[0].segments[0].reading, 'べんきょう');
}
// A stopped generation is not in the way of saved-word help.
{
  runtime.pipeline = { busy: false, records: [{ kind: 'create' }] };
  signals.data.languages.de.items.gehen.meaning = 'to stroll';
  reply = () => 'It means to stroll.';
  const open = help.panel({ language: 'de', word: 'gehen' });
  dom.dispatch(tab(open, 'explanation'), 'click');
  await open.done;
  assert.match(open.textContent, /It means to stroll\./);
  assert.equal(runtime.pipeline.records.length, 1);
}
console.log('word help: ok');
