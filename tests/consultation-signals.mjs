import assert from 'node:assert/strict';
import {chapterParagraphs, createExposureTracker} from '../js/tracking/reading-exposure.js';
import fs from 'node:fs';
import {createWorkspaceStorage, emptySignals, validSignals, optionalStore, SIGNALS_PATH} from '../js/core/workspace-storage.js';
import {lookedUpWords, createSignalsTracker, storyReadingTime, rankItems, itemScore, itemKey, mergeSignals, periodStart, DEDUPE_MS} from '../js/tracking/consultation-signals.js';

const DAY = 24 * 60 * 60 * 1000;
const calendar = {dateKey: ms => new Date(ms).toISOString().slice(0, 10)};
function harness({stored = null, invalid = false} = {}) {
  const clock = {wall: Date.UTC(2026, 10, 8, 12), now() { return this.wall; }};
  const disk = {text: stored ? JSON.stringify(stored) : null, writes: 0, fail: false};
  const persistence = {
    load: () => invalid ? {status: 'invalid', value: emptySignals(), error: 'Could not load data/learning-signals.json.'}
      : disk.text === null ? {status: 'missing', value: emptySignals()} : {status: 'valid', value: JSON.parse(disk.text)},
    save(value) {
      if (disk.fail) throw Object.assign(new Error('Could not save.'), {code: 'write_failed'});
      assert.ok(validSignals(value), 'only valid signals are ever written');
      disk.text = JSON.stringify(value); disk.writes++;
    }
  };
  const tracker = createSignalsTracker({clock, calendar, persistence});
  return {clock, disk, tracker, stored: () => JSON.parse(disk.text)};
}
const note = (extra = {}) => ({language: 'de', kind: 'note', word: 'kaufen', meaning: 'buy', action: 'note', sentence: 'Sie kauft Brot.', ...extra});

{
  const h = harness();
  const russian = {language:'ru',word:'молоко\u0301',meaning:'milk'};
  assert.equal(h.tracker.record(note(russian)),true);
  assert.equal(h.tracker.record(note({...russian,word:'молоко'})),false);
  const items = h.stored().languages.ru.items;
  assert.deepEqual(Object.keys(items),['молоко']);
  assert.equal(items.молоко.word,'молоко');
  assert.notEqual(itemKey('всё','ru'),itemKey('все','ru'));
}
// --- Recording: note identity, counts, days, contexts, whole-file write ---------------------------------
{
  const h = harness();
  assert.equal(h.tracker.record(note()), true);
  const item = h.stored().languages.de.items[itemKey('kaufen')];
  assert.deepEqual(item.counts, {note: 1});
  assert.deepEqual(item.days, ['2026-11-08']);
  assert.equal(item.first, '2026-11-08'); assert.equal(item.last, '2026-11-08');
  assert.deepEqual(item.contexts, [{sentence: 'Sie kauft Brot.', date: '2026-11-08'}]);
  assert.equal(h.disk.writes, 1);
  // Same item and action inside the dedupe window counts once; another action counts.
  assert.equal(h.tracker.record(note()), false);
  assert.equal(h.tracker.record(note({action: 'listen'})), true);
  h.clock.wall += DEDUPE_MS;
  assert.equal(h.tracker.record(note()), true);
  assert.deepEqual(h.stored().languages.de.items[itemKey('kaufen')].counts, {note: 2, listen: 1});
  // The same headword with another chapter's meaning is the same item; the latest meaning is shown.
  h.clock.wall += DEDUPE_MS;
  h.tracker.record(note({meaning: 'to buy; kaufte is past tense here'}));
  assert.deepEqual(Object.keys(h.stored().languages.de.items), ['kaufen']);
  assert.equal(h.stored().languages.de.items.kaufen.meaning, 'to buy; kaufte is past tense here');
  assert.equal(h.stored().languages.de.items.kaufen.counts.note, 3);
  // Every meaning is kept, latest first, with its own count and sentence, so homographs can be split later.
  assert.deepEqual(h.stored().languages.de.items.kaufen.meanings.map(m => [m.text, m.count, m.sentence]),
    [['to buy; kaufte is past tense here', 1, 'Sie kauft Brot.'], ['buy', 3, 'Sie kauft Brot.']]);
  h.clock.wall += DEDUPE_MS;
  h.tracker.record(note({sentence: 'Er kauft Milch.'}));
  assert.deepEqual(h.stored().languages.de.items.kaufen.meanings.map(m => [m.text, m.count, m.sentence]),
    [['buy', 4, 'Er kauft Milch.'], ['to buy; kaufte is past tense here', 1, 'Sie kauft Brot.']]);
  assert.equal(h.stored().languages.de.items.kaufen.meaning, 'buy');
  // Contexts keep the three most recent distinct sentences.
  for (const sentence of ['A.', 'B.', 'C.', 'D.']) { h.clock.wall += DEDUPE_MS; h.tracker.record(note({sentence})); }
  assert.deepEqual(h.tracker.data.languages.de.items[itemKey('kaufen')].contexts.map(c => c.sentence), ['D.', 'C.', 'B.']);
}

// --- Selections: normalized key, canonical text, title selections and invalid input are ignored ------------
{
  const h = harness();
  h.tracker.record({language: 'ja', kind: 'selection', word: '  食べて  いる ', action: 'explain', sentence: '猫が魚を食べている。'});
  h.tracker.record({language: 'ja', kind: 'selection', word: '食べて いる', action: 'detail'});
  const items = h.stored().languages.ja.items;
  assert.deepEqual(Object.keys(items), ['食べて いる']);
  assert.equal(items['食べて いる'].word, '食べて いる', 'stores canonical text without readings or extra spaces');
  assert.deepEqual(items['食べて いる'].counts, {explain: 1, detail: 1});
  assert.equal(h.tracker.record({language: 'de', kind: 'selection', word: '   ', action: 'explain'}), false);
  assert.equal(h.tracker.record({language: 'de', kind: 'other', word: 'x', action: 'explain'}), false);
  assert.equal(h.tracker.record({language: 'de', kind: 'selection', word: 'x', action: 'Bad Action'}), false);
}

// --- A selection of a noted word merges with the note, in either order; the note keeps headword and meaning ----
{
  const h = harness();
  h.tracker.record({language: 'ja', kind: 'selection', word: 'の', action: 'explain'});
  h.tracker.record({language: 'ja', kind: 'note', word: 'の', meaning: 'question marker', action: 'note'});
  h.tracker.record({language: 'de', kind: 'note', word: 'Gelegenheit', meaning: 'opportunity', action: 'note'});
  h.tracker.record({language: 'de', kind: 'selection', word: 'gelegenheit', action: 'explain'});
  const ja = h.stored().languages.ja.items, de = h.stored().languages.de.items;
  assert.deepEqual(Object.keys(ja), ['の']);
  assert.deepEqual([ja['の'].kind, ja['の'].meaning, ja['の'].counts], ['note', 'question marker', {explain: 1, note: 1}]);
  assert.deepEqual(Object.keys(de), ['gelegenheit']);
  assert.deepEqual([de.gelegenheit.word, de.gelegenheit.meaning, de.gelegenheit.counts], ['Gelegenheit', 'opportunity', {note: 1, explain: 1}]);
}

// --- Items saved under the earlier headword|meaning and sel: keys are merged on load ------------------------
{
  const old = (word, extra) => ({word, counts: {note: 1}, days: ['2026-11-01'], first: '2026-11-01', last: '2026-11-01', contexts: [], exposures: 1, seenSinceLookup: 1, ...extra});
  const disk = {text: JSON.stringify({version: 1, languages: {ja: {items: {
    'note:の|casual question marker': old('の', {kind: 'note', meaning: 'casual question marker', last: '2026-11-05', days: ['2026-11-05']}),
    'note:の|possessive': old('の', {kind: 'note', meaning: 'possessive'}),
    'sel:の': old('の', {kind: 'selection', counts: {explain: 1}})
  }}}}), writes: 0};
  const tracker = createSignalsTracker({clock: {now: () => Date.UTC(2026, 10, 8)}, calendar, persistence: {load: () => ({status: 'ok', value: JSON.parse(disk.text)}), save: value => { disk.writes++; disk.text = JSON.stringify(value); }}});
  const items = tracker.data.languages.ja.items;
  assert.deepEqual(Object.keys(items), ['の']);
  assert.deepEqual(items['の'].counts, {note: 2, explain: 1});
  assert.equal(items['の'].meaning, 'casual question marker', 'the most recent meaning is shown');
  assert.deepEqual(items['の'].meanings.map(m => [m.text, m.count, m.last]),
    [['casual question marker', 1, '2026-11-05'], ['possessive', 1, '2026-11-01']], 'no meaning is lost in the merge');
  assert.deepEqual(items['の'].days, ['2026-11-01', '2026-11-05']);
  assert.equal(items['の'].exposures, 3);
  assert.equal(disk.writes, 0, 'loading alone does not rewrite the file');
}

// --- Ordering: counter weights, repetition across days, sightings and remembered answers, no time decay ----
{
  const base = {kind: 'note', word: 'a', counts: {note: 1}, days: ['2026-11-08'], first: '2026-11-08', last: '2026-11-08', exposures: 0, seenSinceLookup: 0};
  assert.equal(itemScore(base), 1);
  assert.equal(itemScore({...base, counts: {detail: 1}}), 3, 'a follow-up weighs more than a tap');
  assert.equal(itemScore({...base, counts: {note: 2, listen: 1}}), 1, 'without session records, one day counts its heaviest lookup');
  const session = (date, actions, where = 's/v') => ({at: Date.parse(date), date, where, actions});
  assert.equal(itemScore({...base, counts: {note: 1, explain: 1, detail: 1, listen: 1}, sessions: [session('2026-11-08', {note: 1, explain: 1, detail: 1, listen: 1})]}), 3, 'a session counts its strongest help');
  assert.equal(itemScore({...base, counts: {note: 2}, sessions: [session('2026-11-08', {note: 1}), session('2026-11-08', {note: 1}, 't/v')]}), 2, 'two sessions on one day add up');
  assert.equal(itemScore({...base, last: '2026-01-01'}), 1, 'time alone changes nothing');
  assert.equal(itemScore({...base, days: ['2026-11-06', '2026-11-07', '2026-11-08', '2026-11-05']}), 3, 'repetition across days: 1 + log2(4)');
  assert.equal(itemScore({...base, seenSinceLookup: 8}), 0.5, 'seen in 8 sessions since the lookup halves the need');
  assert.equal(itemScore({...base, knew: 8, revisited: '2026-11-09'}), 0.5, 'a run of remembered answers counts like sightings');
  assert.equal(itemScore({...base, knew: 8, revisited: '2026-11-08'}), 1, 'a lookup on the revisit day cancels it');
  const signals = {version: 1, languages: {de: {items: {
    seen: {...base, word: 'seen', seenSinceLookup: 4},
    twice: {...base, word: 'twice', counts: {note: 2}},
    repeated: {...base, word: 'repeated', days: ['2026-11-01', '2026-11-04', '2026-11-08']}
  }}}};
  assert.deepEqual(rankItems(signals, 'de').map(item => item.word), ['repeated', 'twice', 'seen']);
  assert.equal(rankItems(signals, 'de', 1).length, 1);
  assert.deepEqual(rankItems(signals, 'ru'), []);
}

// --- Exposure: once per paragraph per day, increments seen counts, resets on new lookup --------------------
{
  const h = harness();
  h.tracker.record(note());
  h.tracker.record({language: 'de', kind: 'selection', word: 'auf jeden Fall', action: 'explain'});
  const paragraph = {language: 'de', storyId: 's1', versionId: 'v1', paragraphIndex: 0, text: 'Auf jeden Fall kauft sie Brot, auf jeden Fall.', words: 9, notes: [{word: 'kaufen', meaning: 'buy', count: 1}, {word: 'Brot', meaning: 'bread', count: 1}]};
  assert.equal(h.tracker.recordExposure(paragraph), true);
  assert.equal(h.tracker.recordExposure(paragraph), false, 'same paragraph, same day counts once');
  let items = h.stored().languages.de.items;
  assert.equal(items[itemKey('kaufen')].exposures, 1);
  assert.equal(items['auf jeden fall'].exposures, 1, 'selection matched case-insensitively, one sighting however often');
  assert.equal(items[itemKey('Brot')], undefined, 'untracked notes are not created by exposure');
  assert.deepEqual(h.stored().languages.de.reading, {'2026-11-08': {words: 9, paragraphs: 1}});
  h.clock.wall += DAY;
  assert.equal(h.tracker.recordExposure(paragraph), true, 'a later day counts again');
  items = h.stored().languages.de.items;
  assert.equal(items[itemKey('kaufen')].seenSinceLookup, 2);
  assert.equal(items[itemKey('kaufen')].lastExposure, '2026-11-09');
  h.tracker.record(note());
  assert.equal(h.stored().languages.de.items[itemKey('kaufen')].seenSinceLookup, 0, 'a new lookup resets seen-since-lookup');
  assert.equal(h.stored().languages.de.items[itemKey('kaufen')].exposures, 2, 'total exposures are kept');
}

// --- The session of a lookup is no sighting; another chapter is one -------------------------------------------
{
  const h = harness();
  h.tracker.record(note({where: 's1/v1'}));
  const paragraph = {language: 'de', storyId: 's1', versionId: 'v1', paragraphIndex: 0, text: 'Sie kauft Brot.', words: 3, notes: [{word: 'kaufen', meaning: 'buy', count: 1}]};
  h.tracker.recordExposure(paragraph);
  let item = h.tracker.data.languages.de.items[itemKey('kaufen')];
  assert.equal(item.exposures, 0); assert.equal(item.seenSinceLookup, 0);
  h.tracker.recordExposure({...paragraph, versionId: 'v2'});
  item = h.tracker.data.languages.de.items[itemKey('kaufen')];
  assert.equal(item.seenSinceLookup, 1, 'another chapter the same day is a later encounter');
}

// --- Sessions: another text, or the same one an hour later; lookups and sightings alike ----------------------
{
  const h = harness(), MINUTE = 60 * 1000;
  const item = () => h.tracker.data.languages.de.items[itemKey('kaufen')];
  const paragraph = (versionId, paragraphIndex = 0) => ({language: 'de', storyId: 's1', versionId, paragraphIndex, text: 'Sie kauft Brot.', words: 3, notes: [{word: 'kaufen', meaning: 'buy', count: 1}]});
  h.tracker.record(note({where: 's1/v1'}));
  h.clock.wall += 10 * MINUTE; h.tracker.record(note({where: 's1/v1', action: 'explain'}));
  assert.equal(item().sessions.length, 1);
  assert.equal(itemScore(item()), 2, 'the explanation is the strongest help of the session');
  h.clock.wall += 10 * MINUTE; h.tracker.record(note({where: 's1/v2'}));
  assert.equal(item().sessions.length, 2, 'another text is another session, even with the same help minutes later');
  assert.equal(itemScore(item()), 3);
  h.clock.wall += 60 * MINUTE; h.tracker.record(note({where: 's1/v2'}));
  assert.equal(item().sessions.length, 3, 'the same text an hour later is a new session');
  assert.deepEqual(item().counts, {note: 3, explain: 1});
  h.tracker.recordExposure(paragraph('v2'));
  assert.equal(item().seenSinceLookup, 0, 'the lookup’s own session is no sighting');
  h.clock.wall += 60 * MINUTE;
  assert.equal(h.tracker.recordExposure(paragraph('v2')), true, 'a reread the same day is a new sighting');
  h.tracker.recordExposure(paragraph('v2', 1));
  assert.equal(item().seenSinceLookup, 1, 'once per session');
  h.tracker.recordExposure(paragraph('v3'));
  assert.equal(item().seenSinceLookup, 2);
  assert.deepEqual(h.stored().languages.de.reading['2026-11-08'], {words: 9, paragraphs: 3}, 'reading totals still count a paragraph once a day');
  assert.ok(validSignals(h.stored()));
}

// --- A paragraph is read before its word is tapped: a later visit is still a new session -------------------
for (const [gap, score] of [[DAY, 4], [2 * 60 * 60 * 1000, 2]]) {
  const h = harness();
  const item = () => h.tracker.data.languages.de.items[itemKey('kaufen')];
  const paragraph = {language: 'de', storyId: 's1', versionId: 'v1', paragraphIndex: 0, text: 'Sie kauft Brot.', words: 3, notes: [{word: 'kaufen', meaning: 'buy', count: 1}]};
  h.tracker.record(note({where: 's1/v1'}));
  h.clock.wall += gap;
  h.tracker.recordExposure(paragraph);
  h.tracker.record(note({where: 's1/v1'}));
  assert.equal(item().sessions.length, 2);
  assert.equal(itemScore(item()), score);
  assert.equal(item().exposures, 0, 'the visit of a lookup is no sighting');
  assert.equal(item().seenSinceLookup, 0);
  assert.equal(item().relookups?.[0].seen ?? 0, 0, 'nor is it kept as seen before the lookup');
  assert.ok(validSignals(h.stored()));
}

// --- Reading time: added per paragraph and version; story time is their sum ------------------------------
{
  const h = harness();
  assert.equal(h.tracker.recordReadingTime({language: 'de', storyId: 's1', versionId: 'v1', silent: {0: 3000, 1: 1000}}), true);
  assert.equal(h.tracker.recordReadingTime({language: 'de', storyId: 's1', versionId: 'v1', silent: {0: 500}, audio: {1: 4000}, first: {0: 400}, shown: {0: 300}, firstShown: {0: 200}}), true);
  assert.equal(h.tracker.recordReadingTime({language: 'de', storyId: 's1', versionId: 'v2', silent: {0: 2000}}), true);
  assert.equal(h.tracker.recordReadingTime({language: 'de', storyId: 's2', versionId: 'v9', silent: {0: 7000}}), true);
  assert.equal(h.tracker.recordReadingTime({language: 'de', storyId: 's1', versionId: 'v1', silent: {0: 0, x: 5, 1: 1.5}}), false, 'only whole positive ms per paragraph index');
  assert.deepEqual(h.stored().languages.de.paragraphTime, {'s1/v1': {0: 3500, 1: 1000}, 's1/v2': {0: 2000}, 's2/v9': {0: 7000}});
  assert.deepEqual(h.stored().languages.de.paragraphAudioTime, {'s1/v1': {1: 4000}}, 'audio time is stored apart');
  assert.deepEqual(h.stored().languages.de.paragraphFirstTime, {'s1/v1': {0: 400}});
  assert.deepEqual(h.stored().languages.de.paragraphFuriganaTime, {'s1/v1': {0: 300}});
  assert.deepEqual(h.stored().languages.de.paragraphFirstFuriganaTime, {'s1/v1': {0: 200}});
  const z = {silent: 0, audio: 0, first: 0, shown: 0, firstShown: 0};
  assert.deepEqual(h.tracker.storyReadingTime('de', 's1'), {...z, silent: 6500, audio: 4000, first: 400, shown: 300, firstShown: 200, versions: {
    v1: {...z, silent: 4500, audio: 4000, first: 400, shown: 300, firstShown: 200, paragraphs: {0: {...z, silent: 3500, first: 400, shown: 300, firstShown: 200}, 1: {...z, silent: 1000, audio: 4000}}},
    v2: {...z, silent: 2000, paragraphs: {0: {...z, silent: 2000}}}}});
  assert.deepEqual(storyReadingTime(emptySignals(), 'de', 's1'), {...z, versions: {}});
  h.tracker.recordExposure({language: 'de', storyId: 's1', versionId: 'v1', paragraphIndex: 2, text: 'Hallo.', words: 1});
  assert.deepEqual([...h.tracker.readParagraphs('de', 's1', 'v1')], [2], 'read marks tell which paragraphs were already read');
  assert.equal(h.tracker.readParagraphs('de', 's1', 'v9').size, 0);
  assert.deepEqual(h.stored().languages.de.readStarted, {'s1/v1': '2026-11-08', 's1/v2': '2026-11-08', 's2/v9': '2026-11-08'}, 'the first day with reading time is kept');
  h.clock.wall += DAY;
  h.tracker.recordReadingTime({language: 'de', storyId: 's1', versionId: 'v1', silent: {0: 100}});
  assert.equal(h.stored().languages.de.readStarted['s1/v1'], '2026-11-08', 'later days do not move it');
}

// --- Lookups per paragraph: counted per action where the lookup came from ------------------------------
{
  const h = harness();
  h.tracker.record(note({where: 's1/v1', paragraphIndex: 2}));
  h.tracker.record(note({where: 's1/v1', paragraphIndex: 2}));
  h.tracker.record(note({where: 's1/v1', paragraphIndex: 2, action: 'explain'}));
  h.tracker.record(note({word: 'Brot', where: 's1/v1', paragraphIndex: 0}));
  h.tracker.record(note({word: 'Milch', where: 's1/v1'}));
  h.tracker.record(note({word: 'Käse', paragraphIndex: 1}));
  assert.deepEqual(h.stored().languages.de.paragraphLookups, {'s1/v1': {2: {note: 1, explain: 1}, 0: {note: 1}}},
    'deduplicated lookups are not counted again; lookups without a place or paragraph are not counted here');
}

// --- Optional store: unreadable file blocks saving, is never overwritten, retry merges -------------------
{
  const original = '{"version":1,"languages":{"de":{"items":{"broken":true}}}}';
  const files = new Map([[SIGNALS_PATH, original]]);
  let writes = 0;
  const storage = createWorkspaceStorage({read: name => files.get(name) ?? '', write: (name, value) => { writes++; files.set(name, JSON.stringify(value)); return true; }, exists: name => files.has(name)});
  assert.equal(optionalStore(SIGNALS_PATH), true);
  const tracker = createSignalsTracker({clock: {now: () => Date.UTC(2026, 10, 8)}, calendar, persistence: {load: () => storage.load(SIGNALS_PATH), save: value => storage.save(SIGNALS_PATH, value)}});
  assert.equal(tracker.status.blocked, true);
  tracker.record(note());
  assert.equal(writes, 0); assert.equal(files.get(SIGNALS_PATH), original, 'corrupt bytes are preserved');
  assert.equal(tracker.clearLanguage('de'), false, 'cannot clear while unreadable');
  assert.equal(tracker.retryLoad(), false, 'still unreadable');
  files.set(SIGNALS_PATH, JSON.stringify({version: 1, languages: {de: {items: {[itemKey('kaufen')]: {kind: 'note', word: 'kaufen', meaning: 'buy', counts: {note: 2}, days: ['2026-11-01'], first: '2026-11-01', last: '2026-11-01'}}}}}));
  assert.equal(tracker.retryLoad(), true);
  const merged = JSON.parse(files.get(SIGNALS_PATH)).languages.de.items[itemKey('kaufen')];
  assert.deepEqual(merged.counts, {note: 3}, 'counts gathered while unreadable are merged once');
  assert.deepEqual(merged.days, ['2026-11-01', '2026-11-08']);
  assert.equal(merged.last, '2026-11-08');
}

// --- Write failure keeps counts in memory; clearing removes one language only -----------------------------
{
  const h = harness();
  h.disk.fail = true;
  h.tracker.record(note());
  assert.equal(h.tracker.status.saveError.code, 'write_failed');
  h.disk.fail = false;
  assert.equal(h.tracker.retrySave(), true);
  h.tracker.record({language: 'ru', kind: 'selection', word: 'в руках', action: 'translate'});
  // A deletion that could not be saved leaves the data in place, also for the saves that follow.
  h.disk.fail = true;
  assert.equal(h.tracker.clearLanguage('de'), false);
  assert.ok(h.tracker.data.languages.de.items[itemKey('kaufen')]);
  h.disk.fail = false;
  h.tracker.record({language: 'ru', kind: 'selection', word: 'в доме', action: 'translate'});
  assert.ok(h.stored().languages.de.items[itemKey('kaufen')], 'a later save does not delete it');
  assert.equal(h.tracker.status.saveError, null);
  assert.equal(h.tracker.clearLanguage('de'), true);
  assert.deepEqual(Object.keys(h.stored().languages), ['ru']);
}

// --- Validation and merge helpers -----------------------------------------------------------------------
{
  assert.ok(validSignals(emptySignals()));
  assert.equal(validSignals({version: 2, languages: {}}), false);
  assert.equal(validSignals({version: 1, languages: {de: {items: {x: {kind: 'note', word: 'a', counts: {note: -1}, days: []}}}}}), false);
  assert.equal(validSignals({version: 1, languages: {de: {reading: {'2026-13-01': {words: 1, paragraphs: 1}}}}}), false);
  const target = {version: 1, languages: {de: {reading: {'2026-11-08': {words: 5, paragraphs: 1}}}}};
  mergeSignals(target, {version: 1, languages: {de: {reading: {'2026-11-08': {words: 3, paragraphs: 1}}}}});
  assert.deepEqual(target.languages.de.reading['2026-11-08'], {words: 8, paragraphs: 2});
  assert.ok(validSignals({version: 1, languages: {de: {paragraphTime: {'s1/v1': {0: 1200}}}}}));
  assert.equal(validSignals({version: 1, languages: {de: {paragraphTime: {'s1/v1': {0: 1.5}}}}}), false);
  assert.equal(validSignals({version: 1, languages: {de: {paragraphTime: {'s1/v1': {first: 10}}}}}), false);
  const timed = {version: 1, languages: {de: {paragraphTime: {'s1/v1': {0: 1000}}}}};
  mergeSignals(timed, {version: 1, languages: {de: {paragraphTime: {'s1/v1': {0: 500, 1: 200}}}}});
  assert.deepEqual(timed.languages.de.paragraphTime['s1/v1'], {0: 1500, 1: 200});
  assert.ok(validSignals({version: 1, languages: {de: {paragraphAudioTime: {'s1/v1': {0: 900}}, paragraphFirstTime: {'s1/v1': {0: 800}}}}}));
  assert.equal(validSignals({version: 1, languages: {de: {paragraphFirstTime: {'s1/v1': {0: 'x'}}}}}), false);
  assert.ok(validSignals({version: 1, languages: {ja: {paragraphFuriganaTime: {'s1/v1': {0: 5}}, paragraphFirstFuriganaTime: {'s1/v1': {0: 5}}}}}));
  assert.equal(validSignals({version: 1, languages: {ja: {paragraphFuriganaTime: {'s1/v1': {0: -5}}}}}), false);
  assert.ok(validSignals({version: 1, languages: {de: {paragraphLookups: {'s1/v1': {0: {note: 2}}}, readStarted: {'s1/v1': '2026-11-08'}}}}));
  assert.equal(validSignals({version: 1, languages: {de: {paragraphLookups: {'s1/v1': {0: {Note: 2}}}}}}), false);
  assert.equal(validSignals({version: 1, languages: {de: {readStarted: {'s1/v1': 'yesterday'}}}}), false);
  const looked = {version: 1, languages: {de: {paragraphLookups: {'s1/v1': {0: {note: 1}}}, readStarted: {'s1/v1': '2026-11-09'}}}};
  mergeSignals(looked, {version: 1, languages: {de: {paragraphLookups: {'s1/v1': {0: {note: 2, listen: 1}}}, readStarted: {'s1/v1': '2026-11-08'}}}});
  assert.deepEqual(looked.languages.de.paragraphLookups['s1/v1'][0], {note: 3, listen: 1});
  assert.equal(looked.languages.de.readStarted['s1/v1'], '2026-11-08', 'merge keeps the earlier start');
  assert.equal(validSignals({version: 1, languages: {de: {paragraphAudioTime: {'s1/v1': {0: -1}}}}}), false);
  mergeSignals(timed, {version: 1, languages: {de: {paragraphAudioTime: {'s1/v1': {0: 300}}}}});
  assert.deepEqual(timed.languages.de.paragraphAudioTime['s1/v1'], {0: 300});
  // The shipped seed is empty: learner history is never committed or packaged.
  assert.deepEqual(JSON.parse(fs.readFileSync(new URL('../data/learning-signals.json', import.meta.url), 'utf8')), emptySignals());
}

// --- Asynchronous recording: content handed over at once, outcomes matched to the change they cover ---------
{
  const pending = [], disk = {sync: 0, fail: false};
  const clock = {wall: Date.UTC(2026, 10, 8), now() { return this.wall; }};
  const tracker = createSignalsTracker({clock, calendar, persistence: {
    load: () => ({status: 'missing', value: emptySignals()}),
    save() { if (disk.fail) throw Object.assign(new Error('Could not save.'), {code: 'write_failed'}); disk.sync++; },
    saveAsync: value => new Promise((resolve, reject) => pending.push({value: JSON.stringify(value), resolve, reject}))
  }});
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const refuse = () => Object.assign(new Error('Could not save.'), {code: 'write_failed'});
  tracker.record(note()); tracker.record(note({action: 'listen'}));
  assert.equal(pending.length, 2, 'a second change does not wait for the first write');
  assert.equal(disk.sync, 0);
  assert.doesNotMatch(pending[0].value, /listen/); assert.match(pending[1].value, /listen/);
  pending[0].resolve(); await settle();
  assert.equal(tracker.status.dirty, true, 'an earlier write does not cover a later change');
  pending[1].reject(refuse()); await settle();
  assert.equal(tracker.status.saveError.code, 'write_failed'); assert.equal(tracker.status.dirty, true);
  // Retry is synchronous and reports its outcome.
  disk.fail = true; assert.equal(tracker.retrySave(), false);
  disk.fail = false; assert.equal(tracker.retrySave(), true);
  assert.equal(disk.sync, 1); assert.equal(tracker.status.saveError, null); assert.equal(tracker.status.dirty, false);
  // A write that fails after a later one succeeded lost nothing.
  tracker.record(note({word: 'Brot'})); tracker.record(note({word: 'Milch'}));
  pending[3].resolve(); pending[2].reject(refuse()); await settle();
  assert.equal(tracker.status.saveError, null); assert.equal(tracker.status.dirty, false);
  // The next recorded change retries a failed one, because it writes the whole file.
  tracker.record(note({word: 'Ei'})); pending[4].reject(refuse()); await settle();
  tracker.record(note({word: 'Salz'})); assert.match(pending[5].value, /Ei/); pending[5].resolve(); await settle();
  assert.equal(tracker.status.saveError, null); assert.equal(tracker.status.dirty, false);
  assert.equal(tracker.clearLanguage('de'), true); assert.equal(disk.sync, 2, 'clearing is synchronous');
}

// --- The word planner gets the top of the list: words, phrases and passages alike ---------------------------
{
  const ranked = [{word: 'Er kommt nie, sagt sie.', score: 9}, {word: 'sich freuen auf', meaning: 'to look forward to', score: 8}, {word: 'このバスは公園に行きますか', score: 7}, {word: '𠮷'.repeat(300), score: 6}, ...Array.from({length: 12}, (_, i) => ({word: `Wort${i}`, score: 1}))];
  const words = lookedUpWords(ranked);
  assert.equal(words.length, 10); assert.deepEqual(words.slice(0, 3), [{word: 'Er kommt nie, sagt sie.'}, {word: 'sich freuen auf', meaning: 'to look forward to'}, {word: 'このバスは公園に行きますか'}]);
  assert.equal(words[3].word, '𠮷'.repeat(200), 'a long passage is cut between characters');
  assert.deepEqual(lookedUpWords([]), []);
}

// --- Story deletion does not touch signals: the tracker never reads stories ------------------------------
{
  const source = fs.readFileSync(new URL('../js/tracking/consultation-signals.js', import.meta.url), 'utf8');
  assert.equal(/stories\.json/.test(source), false);
}

console.log('PASS consultation signals: recording, ranking, exposure, optional-store safety');
// --- Story counts: one record per chapter, kept past story deletion ------------------------------
{
  const h = harness();
  const version = (id, extra = {}) => ({id, story: 'Eins.\nZwei.', createdAt: '2026-11-01T12:00:00.000Z', ...extra});
  const own = {id: 's1', language: 'de', chapters: [
    {id: 'c1', versions: [version('v1'), version('v1b', {createdAt: '2026-11-05T12:00:00.000Z'})]},
    {id: 'c2', versions: [version('v2')]}]};
  const text = {id: 's2', language: 'de', importedAt: '2026-11-02T00:00:00.000Z', chapters: [
    {id: 't1', versions: [version('w1', {asWritten: true, createdAt: '2026-11-02T00:00:00.000Z'})]},
    {id: 't2', versions: [version('w2', {createdAt: '2026-11-03T12:00:00.000Z'})]}]};
  const shared = {id: 's3', language: 'de', importedAt: '2026-11-04T00:00:00.000Z', chapters: [{id: 'f1', versions: [version('x1')]}]};
  const counts = () => h.tracker.storyCounts();
  h.tracker.syncChapters([own, text, shared]);
  assert.deepEqual(counts(), {generated: 3, read: 0, completed: 0}, 'versions count once; imported chapters do not count');
  assert.equal(h.stored().languages.de.chapters['s1/c1'].generated, '2026-11-01');
  const read = (versionId, paragraphIndex) => h.tracker.recordExposure({language: 'de', storyId: 's1', chapterId: 'c1', versionId, paragraphIndex, text: 'x', words: 1});
  // 40 words in two paragraphs need 6 s of reading time.
  const time = silent => h.tracker.recordReadingTime({language: 'de', storyId: 's1', chapterId: 'c1', versionId: 'v1b', paragraphWords: [20, 20], silent});
  read('v1', 0);
  assert.deepEqual(counts(), {generated: 3, read: 1, completed: 0});
  h.clock.wall += DAY; time({1: 9000});
  assert.equal(counts().completed, 0, 'time on the end alone, as after jumping there, is not enough');
  time({0: 1});
  assert.equal(counts().completed, 0, 'nor is one sample on the start');
  time({0: 3000});
  assert.deepEqual(h.stored().languages.de.chapters['s1/c1'], {generated: '2026-11-01', read: '2026-11-08', completed: '2026-11-09'});
  h.clock.wall += DAY; time({0: 1000});
  assert.equal(h.stored().languages.de.chapters['s1/c1'].completed, '2026-11-09', 'reading again keeps the first day');
  const writes = h.disk.writes;
  assert.equal(h.tracker.syncChapters([own, text, shared]), false, 'syncing again changes nothing');
  assert.equal(h.disk.writes, writes);
  h.tracker.syncChapters([]);
  assert.deepEqual(counts(), {generated: 3, read: 1, completed: 1}, 'deleted stories stay counted');
  assert.equal(h.tracker.clearLanguage('de'), true);
  assert.equal(h.stored().languages.de, undefined, 'deleting reading data leaves nothing of the language');
  assert.equal(h.tracker.clearLanguage('de'), true, 'a repeated call is already done');
}
// Reading marks saved before the record existed count once it is made.
{
  const h = harness({stored: {version: 1, languages: {de: {readMarks: {'s1/legacy-s1': {0: '2026-11-02', 1: '2026-11-03'}}}}}});
  h.tracker.syncChapters([{id: 's1', language: 'de', story: 'Eins.\nZwei.', createdAt: '2026-11-01T12:00:00.000Z'}], {completion: true});
  assert.deepEqual(h.stored().languages.de.chapters['s1/chapter-s1'], {generated: '2026-11-01', read: '2026-11-02', completed: '2026-11-03'});
}
{
  const h = harness({invalid: true});
  assert.equal(h.tracker.syncChapters([{id: 's1', language: 'de', story: 'Eins.', createdAt: '2026-11-01T12:00:00.000Z'}]), false);
  assert.equal(h.disk.writes, 0, 'an unreadable file is never overwritten');
}
// Periods count each event by its own day.
{
  const chapters = {a: {generated: '2025-11-08', read: '2025-12-25', completed: '2026-11-08'}, b: {generated: '2026-10-10', read: '2026-11-02'},
    c: {generated: '2026-11-08'}, imported: {read: '2026-11-08'}};
  const h = harness({stored: {version: 1, languages: {de: {chapters}}}});
  assert.deepEqual(h.tracker.storyCounts('7d'), {generated: 1, read: 1, completed: 1});
  assert.deepEqual(h.tracker.storyCounts('30d'), {generated: 2, read: 1, completed: 1});
  assert.deepEqual(h.tracker.storyCounts('year'), {generated: 2, read: 2, completed: 1});
  assert.deepEqual(h.tracker.storyCounts('all'), {generated: 3, read: 2, completed: 1});
  assert.equal(periodStart('year', '2026-11-08'), '2025-11-09');
}
{
  const story = {id: 's1', chapters: [{id: 'c1', versions: [{id: 'v1'}]}, {id: 'c2', versions: [{id: 'v2'}, {id: 'v3'}]}]};
  const place = chapterParagraphs(story, {id: 'v3', story: 'Eins.\n\nZwei.\n'});
  assert.equal(place.chapterId, 'c2');
  assert.equal(place.paragraphs.length, 2);
  assert.equal(chapterParagraphs({id: 's1'}, {id: 'legacy-s1', story: 'Eins.'}).chapterId, 'chapter-s1');
}
// Every paragraph on screen is not enough without the time to read them all.
{
  const h = harness();
  const time = silent => h.tracker.recordReadingTime({language: 'de', storyId: 's1', chapterId: 'c1', versionId: 'v1', paragraphWords: [20, 20], silent});
  time({0: 1000, 1: 1000});
  assert.equal(h.stored().languages.de.chapters, undefined);
  time({0: 2000, 1: 2000});
  assert.equal(h.stored().languages.de.chapters['s1/c1'].completed, '2026-11-08');
}
// Reading the first part slowly does not make up for skimming the rest.
{
  const h = harness();
  const time = silent => h.tracker.recordReadingTime({language: 'de', storyId: 's1', chapterId: 'c1', versionId: 'v1', paragraphWords: [100, 100, 100, 100], silent});
  time({0: 90000, 1: 500, 2: 500, 3: 500});
  assert.equal(h.stored().languages.de.chapters, undefined);
  time({1: 13000, 2: 13000});
  assert.deepEqual(h.stored().languages.de.chapters['s1/c1'], {read: '2026-11-08', completed: '2026-11-08'}, 'the last paragraph needs only some time');
}
// A chapter read before time was kept and opened again later still counts.
{
  const h = harness({stored: {version: 1, languages: {de: {readMarks: {'s1/legacy-s1': {0: '2026-11-02', 1: '2026-11-03'}},
    paragraphTime: {'s1/legacy-s1': {0: 100}}, readStarted: {'s1/legacy-s1': '2026-11-08'}}}}});
  const story = {id: 's1', language: 'de', story: 'Eins.\nZwei.', createdAt: '2026-11-01T12:00:00.000Z'};
  h.tracker.syncChapters([story]);
  assert.equal(h.stored().languages.de.chapters['s1/chapter-s1'].completed, undefined, 'ordinary saves do not look for finished chapters');
  h.tracker.syncChapters([story], {completion: true});
  assert.equal(h.stored().languages.de.chapters['s1/chapter-s1'].completed, '2026-11-03');
}
// A whole chapter read while scrolling is finished, although paragraphs on screen together share their time unevenly.
for (const [paragraphs, words, wpm] of [[4, 80, 250], [4, 40, 300], [10, 40, 300], [20, 20, 300]]) {
  for (const screenLines of [12, 18, 25]) for (const anchor of [0.2, 0.5, 0.8]) {
    let now = 0;
    const h = harness();
    const exposure = createExposureTracker({clock: {monotonic: () => now, now: () => now},
      onTime: (times, context) => h.tracker.recordReadingTime({...context, ...times})});
    // Ten words to a line; the line being read sits `anchor` of the way down the screen.
    const lines = words / 10, total = paragraphs * lines, duration = paragraphs * words / wpm * 60000;
    let top = 0;
    exposure.start({paragraphs: Array.from({length: paragraphs}, (_, index) => ({index, words})),
      context: {language: 'de', storyId: 's1', chapterId: 'c1', versionId: 'v1', paragraphWords: Array(paragraphs).fill(words)},
      measure: ({index}) => Math.max(0, Math.min((index + 1) * lines, top + screenLines) - Math.max(index * lines, top)) / Math.min(lines, screenLines)});
    while (now < duration) {
      now += 1000;
      top = Math.max(0, Math.min(total - screenLines, now / duration * total - anchor * screenLines));
      exposure.interacted(); exposure.sample(true);
    }
    exposure.stop();
    assert.ok(h.stored().languages.de.chapters?.['s1/c1']?.completed, `${paragraphs}×${words} words at ${wpm} wpm, ${screenLines} lines, anchor ${anchor}`);
  }
}
console.log('PASS story counts');
