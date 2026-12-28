// Reading insights (PED-010): what each figure counts, and the screen's filters, disclosures and empty states.
import assert from 'node:assert/strict';
import { createTreeDom } from './support/tree-dom.mjs';
import { deps, loadFactory } from './support/factory-harness.mjs';
import * as insights from '../js/tracking/reading-insights.js';
import { createSignalsTracker } from '../js/tracking/consultation-signals.js';
import { parseWordLevels } from '../js/analysis/word-levels.js';
import { parseFrequencyList } from '../js/analysis/word-frequency.js';

const TODAY = '2026-12-28';
const item = (word, more = {}) => ({ kind: 'note', word, meaning: `${word} meaning`, counts: { note: 1 }, days: ['2026-12-20'], first: '2026-12-20', last: '2026-12-20', contexts: [], exposures: 0, seenSinceLookup: 0, ...more });

// Periods: the one before is compared only when reading was recorded for all of it.
assert.deepEqual(insights.previousRange('7d', TODAY, '2026-12-15'), { from: '2026-12-15', to: '2026-12-21', days: 7 });
assert.equal(insights.previousRange('7d', TODAY, '2026-12-16'), null);
assert.equal(insights.previousRange('year', TODAY, '2020-01-01'), null);
const month = insights.chartBuckets(insights.periodRange('30d', TODAY), '2026-01-01');
assert.deepEqual([month.length, month[0].from, month.at(-1).to, month[0].kind], [30, '2026-11-29', TODAY, 'day']);
assert.equal(insights.chartBuckets({ from: '', to: TODAY }, '2026-12-27').length, 7, 'all time shows a week at least');
assert.deepEqual(insights.chartBuckets({ from: '', to: TODAY }, '2026-10-15').map(bucket => bucket.key), ['2026-10', '2026-11', '2026-12']);
assert.equal(insights.chartBuckets({ from: '', to: TODAY }, '2022-10-15')[0].kind, 'year');
assert.deepEqual(insights.trendParts(insights.periodRange('7d', TODAY), '2026-01-01'), []);
const parts = insights.trendParts(insights.periodRange('30d', TODAY), '2026-01-01');
assert.deepEqual([parts.length, parts[0].from, parts.at(-1).to], [6, '2026-11-29', TODAY]);
for (let index = 1; index < parts.length; index++) assert(parts[index].from > parts[index - 1].to, 'parts never overlap');

// Lookups count once per session; older records without sessions once per day.
const signals = { version: 1, languages: { de: { reading: { '2026-12-20': { words: 1000, paragraphs: 9 } }, items: {
  a: item('a', { days: ['2026-12-19', '2026-12-20'], sessions: [{ at: 1, date: '2026-12-20', where: '', actions: { note: 3 } }, { at: 2, date: '2026-12-20', where: '', actions: { note: 1 } }] }),
  b: item('b', { knew: 1, answers: [{ date: '2026-12-22', knew: true }] }),
  c: item('c', { knew: 2, days: ['2026-12-01', '2026-12-02'], last: '2026-12-02', answers: [{ date: '2026-12-21', knew: true }, { date: '2026-12-26', knew: true }] })
} } } };
const all = { from: '', to: TODAY };
assert.equal(insights.lookupCount(signals, 'de', { from: '2026-12-10', to: TODAY }), 4);
assert.equal(insights.lookupRate(signals, 'de', { from: '2026-12-10', to: TODAY }), 4);
assert.equal(insights.lookupRate(signals, 'de', { from: '2026-12-21', to: TODAY }), null, 'no rate from too little reading');
// Remembered needs two answers in a row; a word looked up on several days returns until then.
assert.deepEqual(insights.rememberedWords(signals, 'de', all).map(entry => entry.key), ['c']);
assert.deepEqual(insights.rememberedWords(signals, 'de', { from: '2026-12-27', to: TODAY }), []);
assert.deepEqual(insights.returningWords(signals, 'de', all).map(entry => entry.key), ['a']);

// A new lookup ends the run, so the word is no longer remembered.
{
  let now = Date.UTC(2026, 11, 20, 12), disk = { version: 1, languages: {} };
  const tracker = createSignalsTracker({ clock: { now: () => now }, calendar: { dateKey: ms => new Date(ms).toISOString().slice(0, 10) }, persistence: { load: () => ({ status: 'valid', value: disk }), save: value => { disk = structuredClone(value); } } });
  tracker.record({ language: 'de', kind: 'note', word: 'Fluss', meaning: 'river', action: 'note' });
  for (const run of [1, 2]) { now += 86400000; tracker.revisit('de', 'Fluss', run); }
  assert.equal(insights.rememberedWords(tracker.data, 'de', all).length, 1);
  now += 86400000; tracker.record({ language: 'de', kind: 'note', word: 'Fluss', meaning: 'river', action: 'note' });
  assert.equal(insights.rememberedWords(tracker.data, 'de', all).length, 0);
}

// Words met: dictionary forms of paragraphs probably read, with the level of the list they stand in.
const frequency = parseFrequencyList(`the ${'\n'.repeat(500)}girl sees saw see lamp anna`, 'en');
const lists = { frequency, words: parseWordLevels({ levels: 'the girl see\nlamp', forms: 's|ee ees aw', frequency }, 'en') };
assert.deepEqual(lists.words.listSizes, [3, 1]);
assert.deepEqual(insights.dictionaryWords('Anna sees the lamp', 'en', lists).map(word => [word.lemma, word.level]), [['see', 0], ['the', 0], ['lamp', 1]], 'names are left out');
const story = { id: 's', language: 'en-US', chapters: [{ id: 'c', versions: [{ id: 'v', story: 'The girl sees.\nThe girl saw the lamp.\nNot read.' }] }] };
const read = { languages: { 'en': { readMarks: { 's/v': { 0: '2026-12-10', 1: '2026-12-27' } }, readStarted: { 's/v': '2026-12-10' }, paragraphFirstTime: { 's/v': { 0: 60000 } } } } };
let loads = 0; const cache = new Map();
const collect = () => insights.readParagraphs({ signals: read, stories: [story], code: 'en', cache, lists: () => { loads++; return lists; } });
const paragraphs = await collect();
assert.deepEqual(paragraphs.map(({ first, last, count, ms }) => [first, last, count, ms]), [['2026-12-10', '2026-12-10', 3, 60000], ['2026-12-10', '2026-12-27', 5, 0]]);
const loaded = loads; await collect(); assert.equal(loads, loaded, 'counted paragraphs need no lists again');
assert.deepEqual(insights.metWords(paragraphs, all), { total: 4, often: { once: 1, some: 3, many: 0 }, levels: [3, 1] });
assert.equal(insights.metWords(paragraphs, { from: '2026-12-20', to: TODAY }).total, 4, 'rereading counts in its own period');
assert.equal(insights.firstMet(paragraphs, { from: '2026-12-20', to: TODAY }), 0, 'but is not a first time');
assert.equal(insights.readingPace(paragraphs, all), null);
assert.equal(insights.readingPace([{ first: TODAY, count: 400, ms: 240000 }, { first: TODAY, count: 90, ms: 0 }], all), 100);

// The screen.
const dom = createTreeDom();
Object.assign(globalThis, dom.globals);
dom.window.scrollTo = () => {};
const createInsightsView = await loadFactory('js/screens/insights-view.js', 'createInsightsView');
const elements = new Map();
const $ = id => {
  if (!elements.has(id)) { const node = dom.document.createElement(id === 'insights-period' ? 'select' : 'div'); node.id = id; dom.document.body.append(node); elements.set(id, node); }
  return elements.get(id);
};
const usage = { data: { version: 1, days: { '2026-12-20': { app: 900000, languages: { de: { reading: 600000 }, ja: { reading: 120000 } } } } }, status: {}, observe() {}, today: () => TODAY };
const store = { data: { version: 1, languages: { ...structuredClone(signals.languages), ja: { reading: { '2026-12-20': { words: 100, paragraphs: 1 } } } } }, status: {}, revisitQueue: code => code === 'de' ? [{}, {}] : [] };
const calls = [];
const view = createInsightsView(deps({ $, LANGUAGES: { de: 'German', ja: 'Japanese' }, LEVELS: {}, SPEECH_LANGUAGES: {}, signals: store, usage, state: { stories: [], languageOrder: ['ja', 'de'], languageLocales: {} },
  readFile() { throw new Error('missing'); }, setView: name => calls.push(name), startRevisit: code => calls.push(code), openLookupDetail: (code, key) => calls.push(`${code}/${key}`) }));
view.renderInsights();
const content = $('insights-content'), question = id => content.querySelector(`[data-question="${id}"]`), chips = $('insights-languages');
const tick = () => new Promise(resolve => setTimeout(resolve, 20));
assert.deepEqual([...chips.children].map(chip => chip.dataset.language), ['all', 'ja', 'de'], 'languages in the learner’s order');
assert.match(question('new').textContent, /Counting words/);
await tick();
assert.equal(question('new'), null, 'nothing to count, so no question');
assert.match(question('amount').textContent, /1,100 words · 12 minutes/);
assert.equal(question('amount').querySelector('.insight-toggle').getAttribute('aria-expanded'), 'true');
assert.match(question('languages').textContent, /Mostly German, 10 minutes/);
assert.equal(question('languages').querySelector('.insight-rows'), null, 'a closed question is built when opened');
// Rates of several languages stand without bars, which would compare them.
dom.dispatch(question('help').querySelector('.insight-toggle'), 'click');
assert.equal(question('help').querySelectorAll('.insight-row').length, 1);
assert.equal(question('help').querySelector('.insight-track'), null);
// Choosing a language keeps the open questions and leaves out the one about languages.
dom.dispatch(chips.children[2], 'click');
assert.equal(question('languages'), null);
assert.match(question('help').textContent, /lookups per 1,000 words/);
assert.equal(question('help').querySelector('.insight-toggle').getAttribute('aria-expanded'), 'true');
assert.match(question('remembered').textContent, /1 word remembered/);
dom.dispatch(question('returning').querySelector('.insight-toggle'), 'click');
dom.dispatch(question('returning').querySelector('.lookup-row'), 'click');
dom.dispatch(question('returning').querySelector('.insight-action'), 'click');
assert.deepEqual(calls, ['de/a', 'profile', 'de']);
// No wording claims that a word is known or learned.
assert.doesNotMatch(content.textContent, /\b(learned|mastered|known)\b/i);
// A period without reading says so once.
$('insights-period').value = '7d'; dom.dispatch($('insights-period'), 'change');
assert.equal(content.textContent, 'Nothing in this period.');
view.stopInsights();
// Only languages being learned are shown. A stopped one leaves a note that names it, and nothing else changes for it.
{
  const nodes = new Map(), opened = [];
  const el = id => {
    if (!nodes.has(id)) { const node = dom.document.createElement(id === 'insights-period' ? 'select' : 'div'); node.id = id; dom.document.body.append(node); nodes.set(id, node); }
    return nodes.get(id);
  };
  const learner = { stories: [], languageOrder: ['ja', 'de'], targetLanguages: { ja: 'enabled', de: 'enabled' }, languageLocales: {} };
  const page = createInsightsView(deps({ $: el, LANGUAGES: { de: 'German', ja: 'Japanese' }, LEVELS: {}, SPEECH_LANGUAGES: {}, signals: store, usage, state: learner,
    readFile() { throw new Error('missing'); }, setView() {}, startRevisit() {}, openLookupDetail() {}, openLanguages: (from, trigger) => opened.push([from, trigger.id]) }));
  const show = async () => { page.renderInsights(); await tick(); return el('insights-content').textContent; };
  const both = await show();
  assert.equal(el('insights-hidden').hidden, true, 'no note while nothing is hidden');
  delete learner.targetLanguages.de;
  const one = await show();
  assert.match(one, /100 words · 2 minutes/, 'totals leave the stopped language out');
  assert.doesNotMatch(one, /German/);
  assert.equal(el('insights-languages').hidden, true);
  assert.equal(el('insights-hidden').hidden, false);
  assert.equal(el('insights-hidden-title').textContent, '1 language is hidden');
  assert.equal(el('insights-hidden-body').hidden, true, 'the note starts closed');
  dom.dispatch(el('insights-hidden-toggle'), 'click');
  assert.equal(el('insights-hidden-body').hidden, false); assert.equal(el('insights-hidden-toggle').getAttribute('aria-expanded'), 'true');
  assert.match(el('insights-hidden-text').textContent, /German/); assert.doesNotMatch(el('insights-hidden-text').textContent, /Japanese/);
  dom.dispatch(el('insights-hidden-languages'), 'click');
  assert.deepEqual(opened, [['insights', 'insights-hidden-languages']]);
  // Everything recorded is hidden: the page says so instead of speaking of the period.
  learner.targetLanguages = { fr: 'enabled' }; learner.languageOrder.push('fr');
  assert.match(await show(), /No reading yet in the languages/);
  assert.equal(el('insights-period-row').hidden, true); assert.equal(el('insights-hidden-title').textContent, '2 languages are hidden');
  // Added again: the same figures as before, and no note.
  learner.targetLanguages = { ja: 'enabled', de: 'enabled' };
  assert.equal(await show(), both); assert.equal(el('insights-hidden').hidden, true);
  // With no language chosen, everything recorded shows.
  learner.targetLanguages = {};
  assert.equal(await show(), both); assert.equal(el('insights-hidden').hidden, true);
  page.stopInsights();
}
console.log('reading insights: ok');
