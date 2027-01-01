// Reading insights (PED-010): what each figure counts, and the screen's filters, disclosures and empty states.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createTreeDom } from './support/tree-dom.mjs';
import { deps, loadFactory } from './support/factory-harness.mjs';
import { createExposureTracker, wordCount, wordPieces } from '../js/tracking/reading-exposure.js';
import { LEVEL_LINES, levelLines, lineOfLevel, nearestLevel } from '../js/analysis/difficulty.js';
import * as insights from '../js/tracking/reading-insights.js';
import { singleReadMs } from '../scripts/reading-analysis/analyze.mjs';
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
// A trend point covers enough words, however many days that took; what is left over joins the last one.
const daily = (date, words, amount) => ({ date: `2026-12-${date}`, words, amount });
assert.deepEqual(insights.trendPoints([daily('10', 200, 1), daily('01', 300, 6), daily('12', 100, 2), daily('20', 350, 3), daily('21', 50, 1)]),
  [{ from: '2026-12-01', to: '2026-12-01', words: 300, amount: 6 }, { from: '2026-12-10', to: '2026-12-12', words: 300, amount: 3 }, { from: '2026-12-20', to: '2026-12-21', words: 400, amount: 4 }]);
assert.deepEqual(insights.trendPoints([daily('01', 200, 1)]), []);
assert.ok(insights.trendPoints(Array.from({ length: 30 }, (_, i) => daily(String(i + 1).padStart(2, '0'), 1000, 1))).length <= 6);

const signals = { version: 1, languages: { de: { reading: { '2026-12-20': { words: 1000, paragraphs: 9 } }, items: {
  a: item('a', { days: ['2026-12-19', '2026-12-20'], sessions: [{ at: 1, date: '2026-12-20', where: '', actions: { note: 3 } }, { at: 2, date: '2026-12-20', where: '', actions: { note: 1 } }] }),
  b: item('b', { knew: 1, answers: [{ date: '2026-12-22', knew: true }] }),
  c: item('c', { knew: 2, days: ['2026-12-01', '2026-12-02'], last: '2026-12-02', answers: [{ date: '2026-12-21', knew: true }, { date: '2026-12-26', knew: true }] })
} } } };
const all = { from: '', to: TODAY };
assert.equal(insights.lookupCount(signals, 'de', { from: '2026-12-10', to: TODAY }), 4);
assert.equal(insights.lookupRate(signals, 'de', { from: '2026-12-10', to: TODAY }), 4);
assert.equal(insights.lookupRate(signals, 'de', { from: '2026-12-21', to: TODAY }), null, 'no rate from too little reading');
// Words met: dictionary forms of paragraphs probably read, with the level of the list they stand in.
const frequency = parseFrequencyList(`the ${'\n'.repeat(500)}girl sees saw see lamp anna`, 'en');
const lists = { frequency, words: parseWordLevels({ levels: 'the girl see\nlamp', forms: 's|ee ees aw', frequency }, 'en') };
assert.deepEqual(insights.dictionaryWords('Anna sees the lamp', 'en', lists).map(word => word.lemma), ['see', 'the', 'lamp'], 'names are left out');
const story = { id: 's', language: 'en-US', chapters: [{ id: 'c', versions: [{ id: 'v', story: 'The girl sees.\nThe girl saw the lamp.\nNot read.' }] }] };
const read = { languages: { 'en': { readMarks: { 's/v': { 0: '2026-12-10', 1: '2026-12-27' } }, readStarted: { 's/v': '2026-12-10' }, paragraphTime: { 's/v': { 0: 60000, 1: 9000 } } } } };
let loads = 0; const cache = new Map();
const collect = () => insights.readParagraphs({ signals: read, stories: [story], code: 'en', cache, lists: () => { loads++; return lists; } });
const paragraphs = await collect();
assert.deepEqual(paragraphs.map(({ first, last }) => [first, last]), [['2026-12-10', '2026-12-10'], ['2026-12-10', '2026-12-27']]);
const loaded = loads; await collect(); assert.equal(loads, loaded, 'counted paragraphs need no lists again');
assert.deepEqual(insights.metWords(paragraphs, all), { total: 4, often: { once: 1, some: 3, many: 0 } });
assert.equal(insights.metWords(paragraphs, { from: '2026-12-20', to: TODAY }).total, 4, 'rereading counts in its own period');
assert.equal(insights.firstMet(paragraphs, { from: '2026-12-20', to: TODAY }), 0, 'but is not a first time');
assert.equal(singleReadMs({ ...read.languages.en, paragraphAudioTime: { 's/v': { 0: 5 } } }, 's/v', 0), 0, 'the voice sets the pace of what was heard');

// Level of what was read: a mean difficulty, named after the line it lies closest to.
assert.deepEqual([lineOfLevel('fr-FR', 'C1'), lineOfLevel('ru', 'C1'), lineOfLevel('es', 'B2'), lineOfLevel('it', 'B2'), lineOfLevel('de', 'X')], [LEVEL_LINES.fr[4][1], LEVEL_LINES.ru[4][1], LEVEL_LINES.es[3][1], null, null]);
assert.equal(nearestLevel(.9, 'de'), 'B1'); assert.equal(nearestLevel(0, 'fr-FR'), 'A1'); assert.equal(nearestLevel(3.6, 'es'), 'C1'); assert.equal(nearestLevel(3.4, 'es'), 'B2'); assert.equal(nearestLevel(2, 'ja'), 'N2–N1+'); assert.equal(nearestLevel(9, 'es-CL'), 'C2'); assert.equal(nearestLevel(-9, 'ja'), 'N5'); assert.equal(levelLines('it'), null);
for (const lines of Object.values(LEVEL_LINES)) assert.ok(lines.every((line, index) => !index || line[1] > lines[index - 1][1]), 'a higher level never has a lower line');
const scored = (day, level) => ({ date: `2026-12-${day}`, score: level });
const texts = [scored('01', 1), scored('02', 1), scored('03', 1), scored('10', 3), scored('11', 3), scored('12', 3), scored('13', 3)];
assert.equal(insights.meanDifficulty(texts.slice(0, 2), all), null, 'too few texts say nothing');
assert.equal(insights.meanDifficulty(texts, { from: '2026-12-10', to: TODAY }), 3);
assert.deepEqual(insights.difficultyTrend(texts, all).map(point => [point.from, point.to, point.value]), [['2026-12-01', '2026-12-03', 1], ['2026-12-10', '2026-12-13', 3]]);
{
  const long = 'The girl saw the lamp. '.repeat(30).trim(), version = (id, more = '') => ({ id, story: long + more });
  const shelf = [{ id: 't', language: 'en-US', chapters: [{ id: 'c', versions: [version('read'), version('begun', `\n${long} ${long}`), version('unread')] }] }];
  const marked = { languages: { en: { readMarks: { 't/read': { 0: '2026-12-12' }, 't/begun': { 0: '2026-12-12' } }, readStarted: { 't/read': '2026-12-11' } } } };
  const out = await insights.readTexts({ signals: marked, stories: shelf, code: 'en', cache: new Map(), lists: () => lists });
  assert.equal(out.length, 1, 'only what was read at least by half'); assert.equal(out[0].date, '2026-12-11'); assert.ok(Number.isFinite(out[0].score));
  assert.equal(await insights.readTexts({ signals: marked, stories: shelf, code: 'it', cache: new Map(), lists: () => lists }), null);
}

// The screen.
const dom = createTreeDom();
Object.assign(globalThis, dom.globals);
dom.window.scrollTo = () => {};
const createInsightsView = await loadFactory('js/screens/insights-view.js', 'createInsightsView');
const elements = new Map();
const $ = id => {
  if (!elements.has(id)) { const node = dom.document.createElement(id === 'insights-period' ? 'select' : id === 'word-info-dialog' ? 'dialog' : 'div'); node.id = id; dom.document.body.append(node); elements.set(id, node); }
  return elements.get(id);
};
const usage = { data: { version: 1, days: { '2026-12-20': { app: 900000, languages: { de: { reading: 600000 }, ja: { reading: 120000 } } } } }, status: {}, observe() {}, today: () => TODAY };
const store = { data: { version: 1, languages: { ...structuredClone(signals.languages), ja: { reading: { '2026-12-20': { words: 100, paragraphs: 1 } } } } }, status: {} };
const view = createInsightsView(deps({ $, LANGUAGES: { de: 'German', ja: 'Japanese' }, signals: store, usage, state: { stories: [], languageOrder: ['ja', 'de'], languageLocales: {} },
  readFile() { throw new Error('missing'); }, setView() {} }));
view.renderInsights();
const content = $('insights-content'), question = id => content.querySelector(`[data-question="${id}"]`), chips = $('insights-languages');
const tick = () => new Promise(resolve => setTimeout(resolve, 20));
assert.deepEqual([...chips.children].map(chip => chip.dataset.language), ['all', 'ja', 'de'], 'languages in the learner’s order');
assert.match(question('new').textContent, /Counting words/); assert.match(question('level').textContent, /Counting words/, 'its place is kept, so nothing below moves');
assert.deepEqual(content.children.map(card => card.dataset.question), ['amount', 'new', 'level', 'help']);
await tick();
assert.equal(question('new'), null, 'nothing to count, so no question');
assert.match(question('amount').textContent, /1,100 words · 12 minutes/);
assert.equal(question('amount').querySelector('.insight-toggle').getAttribute('aria-expanded'), 'true');
assert.deepEqual(question('amount').querySelectorAll('.insight-row').map(row => row.textContent), ['German10 minutes', 'Japanese2 minutes'], 'the time of each language, most first');
assert.equal(question('help').querySelector('.insight-rates'), null, 'a closed question is built when opened');
// Many bars: a tap shows one's number and date, a second tap or a tap elsewhere closes it. Few bars carry their numbers and take no taps.
{
  const amount = () => question('amount'), bars = () => amount().querySelectorAll('.insight-bar');
  assert.equal(bars().length, 30);
  const tip = () => amount().querySelector('.insight-tip');
  assert.equal(tip().hidden, true, 'nothing is chosen at first');
  dom.dispatch(bars()[0], 'click');
  assert.equal(tip().hidden, false); assert.equal(tip().textContent, '0 wordsNov 29'); assert.equal(bars()[0].getAttribute('aria-pressed'), 'true');
  dom.dispatch(bars()[0], 'click'); assert.equal(tip().hidden, true);
  dom.dispatch(bars()[21], 'click'); assert.equal(tip().textContent, '1,100 wordsDec 20');
  dom.dispatch(content, 'pointerdown'); assert.equal(tip().hidden, true); assert.equal(bars()[21].getAttribute('aria-pressed'), 'false');
  const { today } = usage; usage.today = () => '2026-12-21';
  $('insights-period').value = '7d'; dom.dispatch($('insights-period'), 'change');
  assert.equal(bars().length, 7); assert.equal(tip(), null); assert.equal(amount().querySelector('button.insight-bar'), null);
  assert.deepEqual(amount().querySelectorAll('.insight-bar-value').map(node => node.textContent), ['1,100'], 'a day without reading has no number');
  assert.match(amount().querySelector('.insight-axis').textContent, /Sun20Mon21$/);
  usage.today = today; $('insights-period').value = '30d'; dom.dispatch($('insights-period'), 'change');
}
// Rates of several languages stand without bars, which would compare them.
dom.dispatch(question('help').querySelector('.insight-toggle'), 'click');
assert.equal(question('help').querySelectorAll('.insight-rate').length, 1);
assert.equal(question('help').querySelector('.insight-track'), null); assert.equal(question('help').querySelector('button.insight-rate'), null, 'one day of reading has no direction');
assert.match(question('help').textContent, /Choose a longer period/);
// Tapping a language in the amount shows only that one, as its chip does; the open questions stay open.
dom.dispatch(question('amount').querySelector('button.insight-row'), 'click');
assert.equal(chips.children[2].getAttribute('aria-pressed'), 'true'); assert.equal(question('amount').querySelector('.insight-row'), null, 'one language has nothing to divide');
assert.match(question('help').textContent, /lookups per 1,000 words/);
assert.equal(question('help').querySelector('.insight-toggle').getAttribute('aria-expanded'), 'true');
Object.assign($('word-info-dialog'), { showModal() { this.open = true; }, close() { this.open = false; } });
// What counts as a word: Japanese is explained only when it is among the figures.
dom.dispatch($('insights-word-info'), 'click');
assert.equal($('word-info-dialog').open, true); assert.match($('word-info-body').textContent, /counts each time/); assert.doesNotMatch($('word-info-body').textContent, /Japanese/);
$('word-info-dialog').close();
dom.dispatch(chips.children[0], 'click'); dom.dispatch($('insights-word-info'), 'click');
assert.match($('word-info-body').textContent, /Japanese is written without spaces/);
assert.match($('word-info-body').textContent, new RegExp(`${wordPieces('本を読みました。', 'ja').length} words`), 'the example is counted as the figures are');
assert.equal(wordPieces('本を読みました。', 'ja').length, wordCount('本を読みました。', 'ja'));
$('word-info-dialog').close();
// No wording claims that a word is known or learned.
assert.doesNotMatch(content.textContent, /\b(learned|mastered|known)\b/i);
// A period without reading says so once.
$('insights-period').value = '7d'; dom.dispatch($('insights-period'), 'change');
assert.equal(content.textContent, 'Nothing in this period.'); assert.equal($('insights-word-info').hidden, true);
// A language with enough reading gets a small line; a tap opens its chart, whose points name their days.
{
  store.data.languages.de.reading = Object.fromEntries(['05', '10', '15', '20'].map(day => [`2026-12-${day}`, { words: 400, paragraphs: 3 }]));
  $('insights-period').value = '30d'; dom.dispatch($('insights-period'), 'change');
  const row = () => question('help').querySelector('button.insight-rate'), chart = () => question('help').querySelector('.insight-line');
  dom.dispatch(chips.children[0], 'click');
  assert.ok(row().querySelector('.insight-spark').querySelector('i')); assert.equal(chart(), null);
  dom.dispatch(row(), 'click');
  assert.equal(row().getAttribute('aria-expanded'), 'true'); assert.equal(chart().querySelectorAll('.insight-dot').length, 4);
  dom.dispatch(chart().querySelectorAll('.insight-dot')[3], 'click');
  assert.match(chart().querySelector('.insight-tip').textContent, /Dec 20/); assert.equal(chart().querySelector('.insight-tip').hidden, false);
  dom.dispatch(question('amount').querySelectorAll('.insight-bar')[3], 'click');
  assert.equal(chart().querySelector('.insight-tip').hidden, true, 'one tooltip at a time');
  dom.dispatch(row(), 'click'); assert.equal(row().getAttribute('aria-expanded'), 'false');
  dom.dispatch(chips.children[2], 'click'); assert.equal(chart().querySelectorAll('.insight-dot').length, 4, 'a chosen language shows its chart at once');
  store.data.languages.de.reading = { '2026-12-20': { words: 1000, paragraphs: 9 } };
}
// The level card names the line closest to the stories read, and explains where the lines come from.
{
  const root = new URL('../', import.meta.url), story = 'Die Frau geht heute in die Stadt. Dort kauft sie Brot und Milch für ihre Kinder. '.repeat(12).trim();
  const nodes = new Map(), el = id => {
    if (!nodes.has(id)) { const node = dom.document.createElement(id === 'insights-period' ? 'select' : 'div'); nodes.set(id, node); }
    return nodes.get(id);
  };
  let titled = 0; Object.assign(el('word-info-dialog'), { showModal() { titled++; }, close() {} });
  const ids = ['a', 'b', 'c'], day = '2026-12-20', shelf = ids.map(id => ({ id, language: 'de', chapters: [{ id: 'c', versions: [{ id: 'v', story }] }] }));
  const marked = { version: 1, languages: { de: { reading: { [day]: { words: 600, paragraphs: 3 } }, readMarks: Object.fromEntries(ids.map(id => [`${id}/v`, { 0: day }])) } } };
  const page = createInsightsView(deps({ $: el, LANGUAGES: { de: 'German' }, signals: { data: marked, status: {} }, usage, state: { stories: shelf, languageOrder: ['de'], targetLanguages: { de: 'enabled' }, languageLocales: {} },
    readFile: name => fs.readFileSync(new URL(name, root), 'utf8'), setView() {}, openLanguages() {} }));
  page.renderInsights();
  const card = () => el('insights-content').querySelector('[data-question="level"]');
  for (let wait = 0; wait < 100 && (!card() || card().getAttribute('aria-busy')); wait++) await tick();
  assert.match(card().textContent, /Around (A1|A2)\./);
  dom.dispatch(card().querySelector('.insight-toggle'), 'click');
  assert.equal(card().querySelectorAll('.insight-dot').length, 1); assert.match(card().querySelector('.insight-scale').textContent, /A1A2B1B2C1C2/);
  dom.dispatch(card().querySelector('.insight-info'), 'click');
  assert.equal(titled, 1); assert.match(el('word-info-title').textContent, /levels come from/); assert.match(el('word-info-body').textContent, /texts that people graded/);
  page.stopInsights();
}
view.stopInsights();
// Only languages being learned are shown. A stopped one leaves a note that names it, and nothing else changes for it.
{
  const nodes = new Map(), opened = [];
  const el = id => {
    if (!nodes.has(id)) { const node = dom.document.createElement(id === 'insights-period' ? 'select' : 'div'); node.id = id; dom.document.body.append(node); nodes.set(id, node); }
    return nodes.get(id);
  };
  const learner = { stories: [], languageOrder: ['ja', 'de'], targetLanguages: { ja: 'enabled', de: 'enabled' }, languageLocales: {} };
  const page = createInsightsView(deps({ $: el, LANGUAGES: { de: 'German', ja: 'Japanese' }, signals: store, usage, state: learner,
    readFile() { throw new Error('missing'); }, setView() {}, openLanguages: (from, trigger) => opened.push([from, trigger.id]) }));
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
// The speed in the reading-time analysis is the speed read, however many paragraphs fit the screen.
for (const onScreen of [1, 2, 3]) {
  let now = 0; const stored = {}, marks = {}, list = Array.from({ length: 20 }, (_, index) => ({ index, words: 50, text: '' })), total = 1000 / 100 * 60000;
  const at = () => Math.min(Math.floor(now / total * 20), 20 - onScreen);
  const tracker = createExposureTracker({ clock: { monotonic: () => now, now: () => now }, onRead: paragraph => { marks[paragraph.index] = TODAY; }, onTime: ({ silent }) => { for (const [index, ms] of Object.entries(silent)) stored[index] = (stored[index] || 0) + ms; } });
  tracker.start({ paragraphs: list, context: { storyId: 's', versionId: 'v' }, measure: ({ index }) => index >= at() && index < at() + onScreen ? 1 : 0 });
  while (now < total) { now += 1000; tracker.interacted(); tracker.sample(); }
  tracker.stop();
  const lang = { readMarks: { 's/v': marks }, readStarted: { 's/v': TODAY }, paragraphTime: { 's/v': stored } };
  const pace = total && list.reduce((sum, { words }) => sum + words, 0) / (list.reduce((sum, { index }) => sum + singleReadMs(lang, 's/v', index), 0) / 60000);
  assert.ok(Math.abs(pace - 100) < 5, `100 words per minute with ${onScreen} on screen, not ${pace}`);
}
// Opening a section pushes what follows down: with scroll anchoring the browser may keep the content below in place instead.
assert.match(fs.readFileSync(new URL('../css/style.css', import.meta.url), 'utf8'), /html:has\(:is\(#view-profile, #view-insights, #view-settings\)\.active\) \{ overflow-anchor: none; \}/);
console.log('reading insights: ok');
