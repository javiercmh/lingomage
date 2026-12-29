// Profile's weekly rhythm (PED-008) and revisit cards (PED-009): week summary, goal setting, revisit queue and what
// the screen shows.
import assert from 'node:assert/strict';
import { loadFactory, deps } from './support/factory-harness.mjs';
import { createTreeDom } from './support/tree-dom.mjs';
import { weekSummary } from '../js/tracking/usage-stats.js';
import { createSignalsTracker, rankItems, lookedUpWords, revisitItems, mergeSignals, REVISIT_LIMIT } from '../js/tracking/consultation-signals.js';
import { rubyRange } from '../js/reader/reader-text.js';
import { validSignals, validSettings, emptySignals, settingsSnapshot, mergeSettings } from '../js/core/workspace-storage.js';

const usageOf = minutes => ({ version: 1, days: Object.fromEntries(Object.entries(minutes).map(([date, n]) => [date, { app: n * 60000, languages: { de: { reading: n * 60000 } } }])) });

// 1. The week is the last 7 days, today included, across a Monday; 2026-12-23 is a Wednesday.
{
  const week = weekSummary(usageOf({ '2026-12-16': 9, '2026-12-17': 5, '2026-12-21': 5, '2026-12-22': 7, '2026-12-25': 30 }), '2026-12-23');
  assert.deepEqual(week.days.map(day => day.date), ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23']);
  assert.equal(week.count, 3, '6 days ago counts, 7 days ago and a future date do not');
  assert.equal(week.run, 2, 'a day not yet read today does not end the run');
}
// Under a minute is not a reading day; 7 days without one leave no figure.
{
  const usage = usageOf({ '2026-12-14': 4, '2026-12-17': 6 });
  usage.days['2026-12-22'] = { app: 59999, languages: { de: { reading: 59999 } } };
  assert.equal(weekSummary(usage, '2026-12-23').count, 1);
  assert.equal(weekSummary(usage, '2026-12-24').count, 0, 'the day leaves the week overnight');
}
// Languages are summed within a day.
assert.equal(weekSummary({ version: 1, days: { '2026-12-23': { app: 80000, languages: { de: { reading: 40000 }, ja: { reading: 40000 } } } } }, '2026-12-23').count, 1);

// 2. The goal and the last read story are ordinary settings; other versions' values are not rejected.
assert.equal(validSettings({ weeklyReadingDays: 4 }), true);
assert.equal(validSettings({ weeklyReadingDays: 99 }), true, 'out of range is clamped on screen, never blocks the app');
assert.equal(validSettings({ weeklyReadingDays: '4' }), false);
{
  const state = { targetLanguages: {}, languageOrder: [], learnerProfiles: {}, languageExpectations: {}, standardizedLevels: {} };
  const snapshot = settingsSnapshot(state);
  assert.equal(snapshot.weeklyReadingDays, 0);
  const saved = settingsSnapshot({ ...state, weeklyReadingDays: 3 });
  assert.equal(mergeSettings({ weeklyReadingDays: 3 }, settingsSnapshot({ ...state, weeklyReadingDays: 5 }), saved).weeklyReadingDays, 5);
}

// 3. Revisit queue: a saved meaning, not looked up or revisited today, longest since revisited first.
const item = (word, extra = {}) => ({ kind: 'note', word, meaning: `${word}-meaning`, counts: { note: 1 }, days: ['2026-12-20'], first: '2026-12-20', last: '2026-12-20', contexts: [], ...extra });
const signalsOf = items => ({ version: 1, languages: { de: { items: Object.fromEntries(items.map(entry => [entry.word, entry])) } } });
{
  const signals = signalsOf([item('a', { counts: { explain: 3 } }), item('b', { revisited: '2026-12-21' }), item('c', { meaning: '' }), item('d', { last: '2026-12-23' }), item('e', { revisited: '2026-12-23' }), item('f', { revisited: '2026-12-22' }), item('g')]);
  assert.deepEqual(revisitItems(signals, 'de', '2026-12-23').map(entry => entry.word), ['a', 'g', 'b', 'f']);
  assert.equal(revisitItems(signalsOf([...'abcdefgh'].map(word => item(word))), 'de', '2026-12-23').length, REVISIT_LIMIT);
  assert.equal(validSignals(signals), true);
  assert.equal(validSignals(signalsOf([item('a', { revisited: 'soon' })])), false);
}
// Revisiting stores a date only: ranking and the words sent to new stories stay as they were.
{
  const signals = signalsOf([item('a', { counts: { explain: 2 }, seenSinceLookup: 3 }), item('b')]);
  let disk = signals;
  const tracker = createSignalsTracker({ clock: { now: () => Date.UTC(2026, 11, 23, 12) }, calendar: { dateKey: ms => new Date(ms).toISOString().slice(0, 10) },
    persistence: { load: () => ({ status: 'valid', value: disk }), save: value => { disk = structuredClone(value); } } });
  const before = structuredClone(tracker.data.languages.de.items.a), ranked = lookedUpWords(rankItems(tracker.data, 'de'));
  assert.equal(tracker.revisit('de', 'a'), true);
  assert.deepEqual(disk.languages.de.items.a, { ...before, revisited: '2026-12-23', peeked: true });
  assert.deepEqual(lookedUpWords(rankItems(tracker.data, 'de')), ranked);
  assert.deepEqual(tracker.revisitQueue('de').map(entry => entry.word), ['b']);
  assert.equal(tracker.revisit('de', 'missing'), false);
}
// Answers are kept with the counters they were given on; a remembered word moves down, undo restores it.
{
  let disk = signalsOf([item('a', { counts: { note: 2 } }), item('b', { counts: { note: 2 } })]), day = 23;
  const tracker = createSignalsTracker({ clock: { now: () => Date.UTC(2026, 11, day, 12) }, calendar: { dateKey: ms => new Date(ms).toISOString().slice(0, 10) },
    persistence: { load: () => ({ status: 'valid', value: disk }), save: value => { disk = structuredClone(value); } } });
  const order = () => tracker.ranked('de').map(entry => entry.word), stored = () => disk.languages.de.items.a;
  tracker.revisit('de', 'a'); assert.equal(stored().answers, undefined, 'a reveal alone is no answer');
  tracker.revisit('de', 'a', 0);
  assert.equal(stored().answers.length, 1, 'a miss at run 0 is kept');
  assert.equal(stored().answers[0].knew, false);
  tracker.revisit('de', 'a', 1);
  assert.deepEqual(stored().answers.map(answer => [answer.date, answer.knew, answer.run, answer.counts.note]), [['2026-12-23', true, 0, 2]], 'a changed answer replaces the day’s entry');
  assert.deepEqual(order(), ['b', 'a']);
  assert.deepEqual(stored().counts, { note: 2 });
  tracker.undoRevisit('de', 'a', 0);
  assert.equal(stored().answers, undefined);
  assert.deepEqual(order(), ['a', 'b']);
  assert.ok(validSignals(disk));
  tracker.revisit('de', 'a', 1); day = 24; tracker.revisit('de', 'a', 2);
  assert.deepEqual(stored().answers.map(answer => [answer.date, answer.run]), [['2026-12-23', 0], ['2026-12-24', 1]]);
  assert.ok(validSignals(disk));
  const merged = mergeSignals(structuredClone(disk), disk);
  assert.equal(merged.languages.de.items.a.answers.length, 2, 'merging keeps one answer per day');
}
// A miss raises a word until it is remembered; a new lookup ends the run and keeps what it reset; each answer
// keeps when the word was last met and revisited.
{
  let disk = signalsOf([item('a', { exposures: 4, seenSinceLookup: 4, lastExposure: '2026-12-20', revisited: '2026-12-01', knew: 2 }), item('b')]), day = 23;
  const tracker = createSignalsTracker({ clock: { now: () => Date.UTC(2026, 11, day, 12) }, calendar: { dateKey: ms => new Date(ms).toISOString().slice(0, 10) },
    persistence: { load: () => ({ status: 'valid', value: disk }), save: value => { disk = structuredClone(value); } } });
  const stored = () => disk.languages.de.items.a, score = () => tracker.ranked('de').find(entry => entry.word === 'a').score;
  tracker.revisit('de', 'a'); tracker.revisit('de', 'a', 0);
  const [first] = stored().answers;
  assert.deepEqual([first.exposures, first.lastExposure, first.revisited, first.run], [4, '2026-12-20', '2026-12-01', 2]);
  assert.equal(score(), 2 / 1.5, 'one note and one miss over four sightings');
  day = 24; tracker.revisit('de', 'a', 0); assert.equal(score(), 2, 'misses add up');
  day = 25; tracker.revisit('de', 'a', 1); assert.equal(score(), 1 / (1 + 5 / 8), 'remembering clears the misses');
  day = 26; tracker.record({ language: 'de', kind: 'note', word: 'a', meaning: 'a-meaning', action: 'note' });
  assert.equal(stored().knew, undefined);
  assert.deepEqual(stored().relookups, [{ date: '2026-12-26', last: '2026-12-20', seen: 4, run: 1 }]);
  tracker.revisit('de', 'a', 3); assert.equal(stored().knew, 1, 'a run from before the lookup does not come back');
  tracker.undoRevisit('de', 'a', 2); assert.equal(stored().knew, 0);
  assert.ok(validSignals(disk));
  assert.equal(mergeSignals(structuredClone(disk), disk).languages.de.items.a.relookups.length, 1);
}
// A reveal without an answer brings a remembered word back the next day and keeps its run; so does an undo.
{
  let disk = signalsOf([item('a', { revisited: '2026-12-01', knew: 2 })]), day = 23;
  const tracker = createSignalsTracker({ clock: { now: () => Date.UTC(2026, 11, day, 12) }, calendar: { dateKey: ms => new Date(ms).toISOString().slice(0, 10) },
    persistence: { load: () => ({ status: 'valid', value: disk }), save: value => { disk = structuredClone(value); } } });
  const due = () => tracker.revisitQueue('de').length;
  tracker.revisit('de', 'a'); assert.equal(due(), 0, 'not again the same day');
  day = 24; assert.equal(due(), 1);
  assert.equal(disk.languages.de.items.a.knew, 2);
  tracker.revisit('de', 'a', 3); day = 25; assert.equal(due(), 0, 'an answer rests it');
  day = 23 + 40; tracker.revisit('de', 'a', 4); tracker.undoRevisit('de', 'a', 3); day += 1; assert.equal(due(), 1);
}
// Reading past a remembered word restarts its wait; a word never remembered stays due.
{
  const due = extra => revisitItems(signalsOf([item('a', { last: '2026-10-01', revisited: '2026-12-10', ...extra })]), 'de', '2026-12-23').length;
  assert.equal(due({ knew: 1 }), 1);
  assert.equal(due({ knew: 1, lastExposure: '2026-12-20' }), 0);
  assert.equal(due({ knew: 0, lastExposure: '2026-12-20' }), 1);
}
// Remembered words rest 7 days, doubling; a miss, a bare reveal or a later lookup does not rest.
{
  const due = extra => revisitItems(signalsOf([item('a', { last: '2026-10-01', ...extra })]), 'de', '2026-12-23').length;
  assert.equal(due({ revisited: '2026-12-17', knew: 1 }), 0);
  assert.equal(due({ revisited: '2026-12-16', knew: 1 }), 1);
  assert.equal(due({ revisited: '2026-12-10', knew: 2 }), 0);
  assert.equal(due({ revisited: '2026-12-09', knew: 2 }), 1);
  assert.equal(due({ revisited: '2026-10-28', knew: 9 }), 1, 'the rest stops growing at 56 days');
  assert.equal(due({ revisited: '2026-12-22', knew: 0 }), 1);
  assert.equal(due({ revisited: '2026-12-22', knew: 3, last: '2026-12-22' }), 0, 'looked up the same day as the answer');
  assert.equal(due({ revisited: '2026-12-21', knew: 3, last: '2026-12-22' }), 1, 'looked up again after it');
  assert.equal(validSignals(signalsOf([item('a', { knew: -1 })])), false);
}
// Merging after a repaired file keeps the later revisit date and adds no empty field.
{
  const target = signalsOf([item('a', { revisited: '2026-12-21' }), item('b')]), source = signalsOf([item('a', { revisited: '2026-12-22' }), item('b')]);
  mergeSignals(target, source);
  assert.equal(target.languages.de.items.a.revisited, '2026-12-22');
  assert.equal(Object.hasOwn(target.languages.de.items.b, 'revisited'), false);
  assert.equal(validSignals(mergeSignals(emptySignals(), source)), true);
}

// 4. The screen.
const dom = createTreeDom();
Object.assign(globalThis, dom.globals);
dom.window.matchMedia = () => ({ matches: false });
const createStatsView = await loadFactory('js/screens/stats-view.js', 'createStatsView');
const createVocabWarmup = await loadFactory('js/generation/vocab-warmup.js', 'createVocabWarmup');

const elements = new Map();
const $ = id => {
  if (!elements.has(id)) { const node = dom.document.createElement(id.endsWith('dialog') ? 'dialog' : 'div'); node.id = id; dom.document.body.append(node); elements.set(id, node); }
  return elements.get(id);
};
$('view-profile').className = 'view active';
Object.assign($('week-goal-dialog'), { showModal() { this.open = true; }, close() { this.open = false; } });
dom.document.querySelectorAll = selector => dom.document.body.querySelectorAll(selector.split(' ').at(-1));

let today = '2026-12-23';
const usage = { data: usageOf({ '2026-12-21': 5, '2026-12-22': 7 }), status: {}, observe() {}, today: () => today };
let disk = signalsOf([item('Werkstatt'), item('Fluss')]);
const signals = createSignalsTracker({ clock: { now: () => Date.UTC(2026, 11, 23, 12) }, calendar: { dateKey: ms => new Date(ms).toISOString().slice(0, 10) },
  persistence: { load: () => ({ status: 'valid', value: disk }), save: value => { disk = structuredClone(value); } } });
const state = { languageOrder: ['de'], languageLocales: {}, stories: [], weeklyReadingDays: 0 };
const toasts = [];
let saves = 0;
const revisitCards = createVocabWarmup({ SPEECH_LANGUAGES: { de: 'de-DE' }, state, toast() {},
  onReveal: ({ language, word }) => signals.revisit(language, word) });
const helped = [];
const wordHelp = { panel: card => { helped.push(card.word); return dom.document.createElement('div'); } };
const view = createStatsView(deps({ wordHelp, $, LANGUAGES: { de: 'German' }, SPEECH_LANGUAGES: { de: 'de-DE' }, state, usage, signals, revisitCards, toast: message => toasts.push(message),
  trySaveSettings: () => { saves++; return true; } }));

const week = () => $('week-content');
const words = () => week().textContent;
view.renderStats();
assert.match(words(), /Last 7 days2 reading days/);
assert.equal(week().querySelector('.week-bars').getAttribute('role'), 'img');
assert.match(week().querySelector('.week-bars').getAttribute('aria-label'), /^Thursday: no reading, .*Monday: 5 minutes, Tuesday: 7 minutes, Wednesday: no reading$/);
assert.doesNotMatch(words(), /in a row/, 'a run shows from three days');
// The goal is set on the sheet by tapping the bar, saved at once, and shown on the card.
const body = () => $('week-goal-body'), part = n => body().querySelectorAll('.week-goal-part')[n - 1];
const filled = node => node.querySelectorAll('i').map(i => i.classList.contains('is-on'));
assert.equal(week().querySelector('.week-progress'), null, 'no bar without a goal');
assert.match(words(), /Reading goalNot set/);
dom.dispatch(week().querySelector('.week-goal-row'), 'click');
assert.equal($('week-goal-dialog').open, true);
assert.equal(body().querySelectorAll('.week-goal-part').length, 7);
assert.equal(body().querySelector('.week-goal-remove'), null);
part(4).focus(); dom.dispatch(part(4), 'click');
assert.deepEqual([state.weeklyReadingDays, saves], [4, 1]);
assert.equal(part(4).getAttribute('aria-pressed'), 'true');
assert.equal(dom.document.activeElement, part(4), 'focus stays on the tapped part');
assert.match(words(), /2 of 4 reading days/);
assert.deepEqual(filled(week().querySelector('.week-progress')), [true, true, false, false]);
dom.dispatch(body().querySelector('.week-goal-remove'), 'click');
assert.deepEqual([state.weeklyReadingDays, saves], [0, 2]);
assert.equal(week().querySelector('.week-progress'), null);
dom.dispatch($('week-goal-close'), 'click');
assert.equal($('week-goal-dialog').open, false);

// A goal met today is open again once a day leaves the week; 7 days without reading show no figure, zero or goal.
state.weeklyReadingDays = 2; view.renderStats();
assert.match(words(), /You reached your goal of 2 reading days\./);
today = '2026-12-28'; view.renderStats();
assert.match(words(), /Last 7 days1 of 2 reading days/);
today = '2026-12-29'; view.renderStats();
assert.equal(week().querySelector('.week-bars'), null);
assert.equal(week().querySelector('.stats-total'), null);
assert.equal(week().querySelector('.week-progress'), null, 'an empty bar would be a zero');
state.weeklyReadingDays = 4;
// Without recorded time the card says where reading days will appear.
today = '2026-12-23'; const recorded = usage.data; usage.data = { version: 1, days: {} }; view.renderStats();
assert.match(words(), /Your reading days of the last 7 days appear here\./);
usage.data = recorded;

// The way to Reading insights: hidden before any reading and while the lookup history is unreadable.
{
  view.renderStats(); assert.equal($('open-insights').hidden, false);
  usage.data = { version: 1, days: {} }; view.renderStats();
  assert.equal($('open-insights').hidden, true, 'nothing read yet');
  usage.data = recorded; usage.status.blocked = true; view.renderStats();
  assert.equal($('open-insights').hidden, true, 'an unreadable file would show wrong figures');
  usage.status.blocked = false; view.renderStats();
  view.renderStats(); assert.equal($('open-insights').hidden, false);
}

// Open cards hide the whole list, so nothing on screen or in a label gives a meaning away before it is revealed.
const lookups = () => $('lookups-content');
const spoken = node => [node.textContent, ...node.querySelectorAll('button').map(button => button.getAttribute('aria-label') || '')].join(' ');
view.renderLookups();
assert.equal(lookups().querySelector('.lookup-list'), null, 'due cards are open instead of the list');
assert.equal($('lookups-footer').hidden, true);
assert.doesNotMatch(spoken(lookups()), /-meaning/);
const card = lookups().querySelector('.warmup-card'), word = card.children[0].textContent;
dom.dispatch(card, 'click');
assert.ok(spoken(card).includes(`${word}-meaning`));
assert.equal(disk.languages.de.items[word.toLowerCase()].revisited, '2026-12-23');
assert.deepEqual(disk.languages.de.items[word.toLowerCase()].counts, { note: 1 });
view.renderLookups();
assert.ok(lookups().querySelector('.vocab-warmup'), 'a repaint keeps the cards');
// Answers appear with the meaning; changing one does not count twice; the last one closes the cards.
const answers = () => lookups().querySelector('.warmup-answers');
const [missed, knew] = answers().children;
assert.equal(answers().classList.contains('is-waiting'), false);
dom.dispatch(knew, 'click');
assert.equal(disk.languages.de.items[word.toLowerCase()].knew, 1);
assert.equal(answers().classList.contains('is-waiting'), true, 'the next card starts unanswered');
dom.dispatch(lookups().querySelectorAll('.warmup-card')[0], 'click'); // back to the first card
dom.dispatch(lookups().querySelectorAll('.warmup-card')[0], 'click');
assert.equal(knew.getAttribute('aria-pressed'), 'true');
dom.dispatch(knew, 'click');
assert.equal(disk.languages.de.items[word.toLowerCase()].knew, 1);
const other = lookups().querySelectorAll('.warmup-card')[1], second = other.children[0].textContent;
dom.dispatch(other, 'click');
dom.dispatch(missed, 'click');
assert.equal(disk.languages.de.items[second.toLowerCase()].knew, 0);
assert.deepEqual(helped, [second], 'a miss keeps the card and offers help');
assert.equal(answers().hidden, true);
dom.dispatch(other, 'click');
assert.ok(spoken(other).includes(`${second}-meaning`), 'the meaning stays while help is open');
assert.equal(lookups().querySelector('.warmup-nav').hidden, false, 'paging stays beside the help');
dom.dispatch(lookups().querySelectorAll('.warmup-card')[0], 'click');
assert.equal(answers().hidden, false);
dom.dispatch(other, 'click');
assert.deepEqual(helped, [second, second], 'paging back to a missed card shows its help again');
assert.equal(answers().hidden, true);
assert.equal(other.dataset.revealed, 'true');
const undoIn = card => lookups().querySelectorAll('.warmup-undo')[card];
assert.equal(undoIn(1).hidden, false);
dom.dispatch(undoIn(1), 'click');
assert.equal(undoIn(1).hidden, true);
assert.equal(answers().hidden, false, 'undo brings the answers back');
assert.equal(missed.getAttribute('aria-pressed'), 'false');
assert.equal(lookups().querySelector('.warmup-help').children.length, 0);
assert.equal(other.dataset.revealed, 'true', 'the meaning stays');
dom.dispatch(missed, 'click');
assert.deepEqual(toasts, []);
dom.dispatch(lookups().querySelector('.warmup-forward'), 'click');
assert.match(lookups().querySelector('.revisit-end').textContent, /All cards answered\./);
assert.equal(lookups().querySelector('.small-btn-strong'), null, 'nothing more is due');
// Going through them again saves nothing: the meanings were just on screen.
const lookupTab = name => lookups().querySelectorAll('.segment').find(node => node.dataset.tab === name);
{
  const before = structuredClone(signals.data);
  dom.dispatch(lookups().querySelector('.small-btn-quiet'), 'click');
  dom.dispatch(lookups().querySelectorAll('.warmup-card')[0], 'click');
  dom.dispatch(answers().children[0], 'click');
  dom.dispatch(lookups().querySelectorAll('.warmup-undo')[0], 'click');
  dom.dispatch(answers().children[1], 'click');
  assert.deepEqual(signals.data, before);
}
// The list is its own tab; a round keeps its place while the list is open.
dom.dispatch(lookupTab('list'), 'click');
assert.match(lookups().textContent, /Fluss-meaning/);
assert.equal(lookups().querySelector('.vocab-warmup'), null);
assert.equal($('lookups-footer').hidden, false);
assert.equal(dom.document.activeElement, lookupTab('list'));
dom.dispatch(lookupTab('cards'), 'click');
assert.equal(lookups().querySelectorAll('.warmup-undo')[0].hidden, true);
assert.equal(lookups().querySelector('.vocab-warmup').warmup.index, 1, 'the second card is still open');
// Nothing due on the next visit: the list comes first, and Cards says so.
view.endRevisit(); view.renderLookups();
assert.ok(lookups().querySelector('.lookup-list'));
dom.dispatch(lookupTab('cards'), 'click');
assert.match(lookups().textContent, /No words to revisit right now\./);
for (const entry of Object.values(signals.data.languages.de.items)) { delete entry.revisited; delete entry.knew; }
view.endRevisit(); view.renderLookups();
assert.ok(lookups().querySelector('.vocab-warmup'), 'due cards open by themselves');
assert.equal(lookups().querySelector('.lookup-languages'), null, 'one language needs no choice');

// Several languages: one at a time, the first with due words until the learner chooses; another set follows a finished one.
{
  const many = { version: 1, languages: { de: { items: { a: item('a', { revisited: '2026-12-23' }) } }, fr: { items: Object.fromEntries(Array.from({ length: 34 }, (_, i) => [`f${i}`, item(`f${i}`)])) }, ru: { items: { r: item('r') } } } };
  const own = createSignalsTracker({ clock: { now: () => Date.UTC(2026, 11, 23, 12) }, calendar: { dateKey: ms => new Date(ms).toISOString().slice(0, 10) }, persistence: { load: () => ({ status: 'valid', value: many }), save() {} } });
  const cards = createVocabWarmup({ SPEECH_LANGUAGES: {}, state, toast() {}, onReveal: ({ language, word }) => own.revisit(language, word) });
  const sentence = entry => entry.word === 'f0' ? { text: 'Il f0x ici.', range: [3, 6], title: 'La clé', stressed: 'f0\u0301x' } : null;
  const sent = [];
  const two = createStatsView(deps({ writeWithWords: (code, words) => { sent.push([code, words]); return sent.length > 1; }, wordHelp: { ...wordHelp, sentence }, $, LANGUAGES: { de: 'German', fr: 'French' }, SPEECH_LANGUAGES: {}, state: { ...state, languageOrder: ['de', 'fr', 'ru'], targetLanguages: { de: 'enabled', fr: 'enabled' } }, usage, signals: own, revisitCards: cards, toast() {}, trySaveSettings: () => true }));
  two.renderLookups();
  assert.deepEqual(lookups().querySelectorAll('.language-chip').map(node => node.dataset.language), ['de', 'fr'], 'a language no longer learned is not shown');
  const chip = code => lookups().querySelectorAll('.language-chip').find(node => node.dataset.language === code);
  assert.equal(chip('fr').getAttribute('aria-pressed'), 'true');
  // A word with a saved sentence is asked about there; its headword and meaning come with the answer.
  const asked = lookups().querySelectorAll('.warmup-card')[0];
  assert.match(asked.querySelector('.warmup-context').textContent, /La cléIl f0x ici\./);
  assert.equal(asked.querySelector('.help-highlight').textContent, 'f0x');
  assert.equal(asked.children[0].hidden, true);
  assert.equal(asked.getAttribute('aria-label'), 'f0x: Il f0x ici. Show the meaning');
  dom.dispatch(asked, 'click'); assert.equal(asked.children[0].hidden, false);
  assert.equal(asked.querySelector('.help-highlight').textContent, 'f0\u0301x', 'stress comes with the answer');
  dom.dispatch(asked, 'click'); assert.equal(asked.querySelector('.help-highlight').textContent, 'f0x');
  dom.dispatch(asked, 'click');
  assert.equal(lookups().querySelectorAll('.warmup-card')[1].querySelector('.warmup-context'), null, 'no sentence: the plain card');
  for (let i = 0; i < 5; i++) {
    if (i) dom.dispatch(lookups().querySelectorAll('.warmup-card')[i], 'click');
    dom.dispatch(lookups().querySelector('.warmup-answers').children[1], 'click');
  }
  assert.equal(lookups().querySelector('.small-btn-strong').textContent, 'Revisit 5 words');
  assert.equal(dom.document.activeElement, lookups().querySelector('.small-btn-strong'));
  dom.dispatch(lookupTab('list'), 'click');
  // The list is a picker for a new story: any number of words, in list order, kept until Create has taken them.
  const boxes = () => lookups().querySelectorAll('input'), tick = (n, on = true) => { boxes()[n].checked = on; dom.dispatch(boxes()[n], 'change'); };
  const write = () => lookups().querySelector('.lookup-write');
  assert.equal(boxes().length, 10); assert.equal(write().hidden, true);
  const listed = lookups().querySelectorAll('.lookup-word').map(node => node.textContent);
  listed.forEach((_, n) => tick(n));
  assert.equal(write().textContent, 'Write a story with 10 words'); assert.ok(boxes().every(box => !box.disabled), 'no limit');
  // Show more adds ten; fewer than five left over come along. Ticked words stay ticked and focus goes to the first new row.
  const more = () => lookups().querySelector('.lookup-more');
  assert.match(more().textContent, /^Show more10 of 34$/);
  dom.dispatch(more(), 'click');
  assert.equal(boxes().length, 20); assert.match(more().textContent, /20 of 34/); assert.equal(dom.document.activeElement, boxes()[10]);
  assert.ok(boxes().slice(0, 10).every(box => box.checked));
  dom.dispatch(more(), 'click');
  assert.equal(boxes().length, 34, 'the last four are not left for another tap'); assert.equal(more(), null); assert.equal(dom.document.activeElement, boxes()[20]);
  two.renderLookups(); assert.equal(boxes().length, 34, 'a repaint keeps the length');
  tick(10); assert.equal(write().textContent, 'Write a story with 11 words');
  two.endRevisit(); two.renderLookups(); if (!boxes().length) dom.dispatch(lookupTab('list'), 'click');
  assert.equal(boxes().length, 20, 'a new visit starts short'); assert.equal(boxes()[10].checked, true, 'but shows every picked word');
  for (let n = 4; n <= 10; n++) tick(n, false);
  two.renderLookups(); assert.equal(boxes().length, 20, 'unticking does not shorten the list');
  dom.dispatch(write(), 'click'); assert.deepEqual(sent[0], ['fr', listed.slice(0, 4)]);
  two.endRevisit(); two.renderLookups(); if (!boxes().length) dom.dispatch(lookupTab('list'), 'click');
  assert.equal(boxes().filter(box => box.checked).length, 4, 'nothing was taken: the picks stay');
  dom.dispatch(write(), 'click'); two.renderLookups();
  assert.equal(boxes().filter(box => box.checked).length, 0);
  dom.dispatch(chip('de'), 'click');
  assert.equal(dom.document.activeElement, chip('de'));
  assert.match(lookups().textContent, /a-meaning/); assert.doesNotMatch(lookups().textContent, /f1-meaning/);
}
view.renderLookups();

// 5. Readings are saved as they stood in the text and show on the answer side only.
{
  const story = '彼は食べました。今日は勉強。';
  const segments = [{ text: '彼', reading: 'かれ' }, { text: 'は' }, { text: '食べました', reading: 'たべました' }, { text: '。' }, { text: '今日', reading: 'きょう' }, { text: 'は' }, { text: '勉強', reading: 'べんきょう' }, { text: '。' }];
  const at = text => [story.indexOf(text), story.indexOf(text) + text.length];
  assert.deepEqual(rubyRange(story, segments, ...at('食べました')), [{ text: '食', reading: 'た' }, { text: 'べました' }]);
  assert.deepEqual(rubyRange(story, segments, ...at('今日')), [{ text: '今日', reading: 'きょう' }]);
  assert.equal(rubyRange(story, segments, ...at('勉')), undefined, 'part of a compound is never guessed');
  assert.equal(rubyRange(story, segments, ...at('ました')), undefined, 'no kanji');
  assert.equal(rubyRange(story, null, ...at('今日')), undefined);

  disk = emptySignals();
  signals.retryLoad(); signals.clearLanguage('de');
  let now = Date.UTC(2026, 11, 1, 12), store = emptySignals();
  const tracker = createSignalsTracker({ clock: { now: () => now }, calendar: { dateKey: ms => new Date(ms).toISOString().slice(0, 10) },
    persistence: { load: () => ({ status: 'valid', value: store }), save: value => { store = structuredClone(value); } } });
  const look = (extra, sentence) => { now += 86400000; tracker.record({ language: 'ja', kind: 'note', word: '今日', meaning: 'today', action: 'note', sentence, where: 's/v', ...extra }); };
  look({ ruby: [{ text: '今日', reading: 'きょう' }] }, 'a');
  look({ ruby: [{ text: '今日', reading: 'こんにち' }] }, 'b');
  const saved = store.languages.ja.items['今日'];
  assert.equal(saved.meanings[0].ruby[0].reading, 'こんにち', 'the reading of the latest context');
  assert.deepEqual(saved.contexts.map(context => context.ruby[0].reading), ['こんにち', 'きょう'], 'each sentence keeps its own');
  tracker.record({ language: 'ja', kind: 'note', word: '今日', meaning: 'today', action: 'warmup' });
  assert.equal(store.languages.ja.items['今日'].meanings[0].ruby[0].reading, 'こんにち', 'a card without a place in the text keeps it');
  assert.equal(validSignals(store), true);
  store.languages.ja.items['今日'].meanings[0].ruby = [{ reading: 'x' }];
  assert.equal(validSignals(store), false);

  const ja = emptySignals();
  const noted = (word, ruby) => ({ ...item(word), meanings: [{ text: `${word}-meaning`, count: 1, ruby }] });
  ja.languages.ja = { items: { 今日: noted('今日', [{ text: '今日', reading: 'きょう' }]), 食べる: noted('食べる', [{ text: '食', reading: 'た' }, { text: 'べました' }]) } };
  const jaSignals = createSignalsTracker({ clock: { now: () => Date.UTC(2026, 11, 23, 12) }, calendar: { dateKey: ms => new Date(ms).toISOString().slice(0, 10) },
    persistence: { load: () => ({ status: 'valid', value: ja }), save() {} } });
  const jaView = createStatsView(deps({ wordHelp, $, LANGUAGES: { ja: 'Japanese' }, SPEECH_LANGUAGES: { ja: 'ja-JP' }, state: { ...state, languageOrder: ['ja'] }, usage, signals: jaSignals, revisitCards, toast() {}, trySaveSettings: () => true }));
  jaView.renderLookups();
  const cardFor = word => lookups().querySelectorAll('.warmup-card').find(node => node.textContent.includes(word));
  const same = cardFor('今日'), inflected = cardFor('食べる');
  assert.equal(same.children[0].classList.contains('is-unrevealed'), true);
  assert.doesNotMatch(same.getAttribute('aria-label'), /きょう/);
  assert.equal(inflected.querySelector('.warmup-form').classList.contains('is-waiting'), true);
  assert.equal(inflected.children[0].textContent, '食べる', 'no reading on the front');
  const first = lookups().querySelectorAll('.warmup-card')[0];
  dom.dispatch(first, 'click');
  if (first === same) { assert.equal(first.children[0].classList.contains('is-unrevealed'), false); assert.match(first.getAttribute('aria-label'), /今日 \(きょう\)/); }
  else { assert.equal(first.querySelector('.warmup-form').classList.contains('is-waiting'), false); assert.match(first.getAttribute('aria-label'), /食べる \(たべました\)/); }
}
console.log('profile rhythm: ok');
