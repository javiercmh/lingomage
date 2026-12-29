import { localCalendar, shiftDateKey } from './usage-stats.js';
import { stripRussianStress } from '../reader/reader-text.js';
import { emptySignals } from '../core/workspace-storage.js';
import { languageKey } from '../core/locales.js';
import { unelided } from '../analysis/word-frequency.js';
import { paragraphRanges, requiredDwellMs, wordCount, READ_WPM } from './reading-exposure.js';

// Learning signals (PED-005). Records what the learner looked up and which tracked items they later met
// while reading, keeps every counter apart and orders items by how much repeating them would help. The file is written whole after each
// change; like usage history it is optional, and an unreadable file is never overwritten.
//
// The ordering formula's parameters and the dedupe window are product assumptions documented in PED-005.
// Everything the ordering formula can be tuned with. One weight per counter, a product assumption. `warmup` is only in records saved before warm-up cards stopped counting (PED-006).
export const NEED_PARAMS = {
  weights: {detail:3, explain:2, examples:2, translate:1.5, note:1, warmup:1, listen:0.5},
  miss: 1, // each "didn't know" since the last "knew it", weighted like a note
  dayGrowth: 1, // how much looking a word up on several days adds (times log2 of the days)
  encounters: 8 // sightings without a lookup, or remembered answers, that halve the need
};
export const ACTIONS = Object.keys(NEED_PARAMS.weights);
export const DEDUPE_MS = 2 * 60 * 1000;
// Lookups and sightings share one rule: a word met in another text, or in the same text after this long without
// it, starts a new session.
export const SESSION_GAP_MS = 60 * 60 * 1000;
export const CONTEXTS_KEPT = 3;
const MAX_WORD = 200, MAX_SENTENCE = 400;
const LANGUAGE_ID = /^[A-Za-z][A-Za-z0-9-]{0,15}$/;

const nfc = value => String(value ?? '').normalize('NFC');
const selectionText = value => nfc(value).trim().replace(/\s+/g, ' ');
// One item per word or passage text. Glossary meanings are written per chapter, so they are not part of the
// identity: a note and a selection of the same text, or the same headword in two chapters, are one item.
const lexicalText = (text, language) => String(language || '').split('-')[0].toLowerCase() === 'ru' ? stripRussianStress(text) : text;
// Fixed words that only look like an elided article and its noun.
const FIXED = /^(?:d['’](?:abord|accord|ailleurs|autant|habitude)|l['’](?:un|une|autre))$/iu;
// French: l’homme, d’homme and homme are one word. The shown word keeps its article, which tells its gender.
export const itemKey = (word, language) => {
  const text = lexicalText(selectionText(word), language);
  return (/\s/.test(text) || FIXED.test(text) ? text : unelided(text, language)).toLocaleLowerCase();
};
const dayNumber = key => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
export const daysBetween = (from, to) => Math.max(0, dayNumber(to) - dayNumber(from));
const lookups = item => Object.values(item.counts).reduce((sum, value) => sum + value, 0);

// Revisit answers "didn't know" since the last "knew it".
function missesSince(item) {
  const answers = item.answers || [];
  return answers.length - 1 - answers.findLastIndex(answer => answer.knew);
}

// The strongest kind of help of each session, added up. Lookups saved before sessions were kept are taken as one
// session per day without a record, using the heaviest of them: an estimate.
function helpStrength(item) {
  const weight = action => NEED_PARAMS.weights[action] ?? 1, sessions = item.sessions || [];
  const rest = {...item.counts};
  let total = 0;
  for (const session of sessions) {
    total += Math.max(0, ...Object.keys(session.actions).map(weight));
    for (const [action, n] of Object.entries(session.actions)) rest[action] = (rest[action] || 0) - n;
  }
  let days = item.days.filter(day => !sessions.some(session => session.date === day)).length;
  for (const [action, n] of Object.entries(rest).sort((a, b) => weight(b[0]) - weight(a[0]))) {
    const taken = Math.max(0, Math.min(n, days));
    total += weight(action) * taken; days -= taken;
  }
  return total;
}

// Notes that the item was met in `where` now. Returns the visit there, {from, last, seen (its sighting was
// counted)}, and whether it starts now.
function touch(item, where, now) {
  const recent = Object.entries(item.touched || {}).filter(([, visit]) => now - visit.last < SESSION_GAP_MS);
  const known = recent.find(([key]) => key === where)?.[1], visit = known || {from:now};
  visit.last = now;
  item.touched = Object.fromEntries([...recent.filter(([key]) => key !== where), [where, visit]]);
  return {visit, fresh:!known};
}

// How much repeating an item would help, used only to order items and never shown. Time alone does not change it.
// A remembered answer counts like a sighting until the word is looked up again (same day included).
export function itemScore(item) {
  const {miss, dayGrowth, encounters} = NEED_PARAMS;
  const asked = helpStrength(item);
  const repetition = 1 + dayGrowth * Math.log2(Math.max(1, item.days.length));
  const remembered = item.knew && item.revisited > item.last ? item.knew : 0;
  return (asked + miss * missesSince(item)) * repetition / (1 + ((item.seenSinceLookup || 0) + remembered) / encounters);
}
export function rankItems(signals, language, limit = Infinity) {
  const items = signals?.languages?.[language]?.items || {};
  return Object.entries(items)
    .map(([key, item]) => ({key, ...item, score:itemScore(item)}))
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || (b.last || '').localeCompare(a.last || '') || a.word.localeCompare(b.word))
    .slice(0, limit);
}

// The top of the same list, words and phrases alike, for the word planner of a new story (PED-005). A very long
// passage is cut.
export const PLANNED_LOOKUPS = 10;
const MAX_PLANNED_TEXT = 200;
const clip = text => [...text].slice(0, MAX_PLANNED_TEXT).join('');
export function lookedUpWords(ranked, limit = PLANNED_LOOKUPS) {
  return ranked.slice(0, limit).map(item => ({word:clip(item.word), ...(item.meaning ? {meaning:clip(item.meaning)} : {})}));
}

// Revisit cards in Profile (PED-009): ranked words with a saved meaning that are due, the longest since revisited
// first. A word not remembered, or only revealed, is due the next day; each remembered answer in a row (`knew`) rests
// it twice as long as the one before. A lookup after the revisit ends the rest. The limit and gaps are product
// assumptions, not a fitted schedule.
export const REVISIT_LIMIT = 5;
export const REVISIT_REST_DAYS = [7, 14, 28, 56];
function revisitDue(item, today) {
  if (item.last >= today) return false;
  if (!item.revisited) return true;
  if (item.revisited >= today) return false;
  if (!item.knew || item.peeked || item.last > item.revisited) return true;
  // Reading past a remembered word restarts its wait.
  const since = item.lastExposure > item.revisited ? item.lastExposure : item.revisited;
  return daysBetween(since, today) >= REVISIT_REST_DAYS[Math.min(item.knew, REVISIT_REST_DAYS.length) - 1];
}
export function revisitItems(signals, language, today, limit = REVISIT_LIMIT) {
  return rankItems(signals, language)
    .filter(item => item.meaning && revisitDue(item, today))
    .sort((a, b) => (a.revisited || '').localeCompare(b.revisited || ''))
    .slice(0, limit);
}

// Non-overlapping occurrences of `needle` in `haystack` (both already normalized).
function occurrences(haystack, needle) {
  if (!needle) return 0;
  let total = 0;
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + needle.length)) total++;
  return total;
}

// Every glossary meaning an item was looked up with, most recent first: {text, count, first, last, sentence, lang (absent: English)}.
// The row shows only the latest, but all are kept so homographs can later be split into senses (PED-005).
// Items saved before this list existed get one entry from their single meaning.
const meaningsOf = item => item.meanings || (item.meaning ? [{text:item.meaning, count:lookups(item), first:item.first, last:item.last}] : []);
function combineMeanings(newer, older) {
  const merged = [];
  for (const entry of [...newer, ...older]) {
    const same = merged.find(m => m.text === entry.text);
    if (!same) { merged.push({...entry}); continue; }
    same.count += entry.count;
    same.first = [same.first, entry.first].filter(Boolean).sort()[0];
    if ((entry.last || '') > (same.last || '')) { same.last = entry.last; if (entry.sentence) { same.sentence = entry.sentence; if (entry.where) same.where = entry.where; else delete same.where; } if (entry.ruby) same.ruby = entry.ruby; }
    else if (!same.sentence && entry.sentence) { same.sentence = entry.sentence; if (entry.where) same.where = entry.where; }
  }
  return merged.sort((a, b) => (b.last || '').localeCompare(a.last || ''));
}

// Folds `item` into `old` (same key). The more recently looked-up item supplies seen-since-lookup, and a
// note supplies the headword; meanings from both are kept.
function mergeItem(old, item) {
  const newer = (item.last || '') >= (old.last || '');
  for (const [action, value] of Object.entries(item.counts)) old.counts[action] = (old.counts[action] || 0) + value;
  old.days = [...new Set([...old.days, ...item.days])].sort();
  old.first = [old.first, item.first].filter(Boolean).sort()[0];
  old.last = [old.last, item.last].filter(Boolean).sort().at(-1);
  old.lastExposure = [old.lastExposure, item.lastExposure].filter(Boolean).sort().at(-1);
  const contexts = newer ? [...(item.contexts || []), ...(old.contexts || [])] : [...(old.contexts || []), ...(item.contexts || [])];
  old.contexts = contexts.filter((c, i) => contexts.findIndex(o => o.sentence === c.sentence) === i).slice(0, CONTEXTS_KEPT);
  old.exposures = (old.exposures || 0) + (item.exposures || 0);
  if (item.answers) old.answers = [...new Map([...(old.answers || []), ...item.answers].map(entry => [entry.date, entry])).values()]
    .sort((a, b) => a.date.localeCompare(b.date));
  // The answer goes with the later revisit.
  if (item.revisited && !(old.revisited > item.revisited)) {
    old.revisited = item.revisited;
    if (item.knew === undefined) delete old.knew; else old.knew = item.knew;
    if (item.peeked) old.peeked = true; else delete old.peeked;
    if (item.revisitedBefore) old.revisitedBefore = item.revisitedBefore; else delete old.revisitedBefore;
  }
  if (item.relookups) old.relookups = [...new Map([...(old.relookups || []), ...item.relookups].map(entry => [entry.date, entry])).values()]
    .sort((a, b) => a.date.localeCompare(b.date));
  if (item.sessions) old.sessions = [...new Map([...(old.sessions || []), ...item.sessions].map(entry => [`${entry.at}\u0000${entry.where}`, entry])).values()]
    .sort((a, b) => a.at - b.at);
  for (const [where, visit] of Object.entries(item.touched || {})) if (!(old.touched?.[where]?.last > visit.last)) (old.touched ||= {})[where] = {...visit};
  // A lookup after the latest revisit ends the run of remembered answers.
  if (old.last > old.revisited) delete old.knew;
  // Saved explanations and examples: the later one of each.
  for (const [kind, value] of Object.entries(item.help || {})) if (!((old.help ||= {})[kind]?.createdAt > value.createdAt)) old.help[kind] = value;
  if (newer) old.seenSinceLookup = item.seenSinceLookup ?? old.seenSinceLookup;
  if (item.kind === 'note' && (old.kind !== 'note' || newer)) old.word = item.word;
  if (item.kind === 'note') old.kind = 'note';
  const meanings = newer ? combineMeanings(meaningsOf(item), meaningsOf(old)) : combineMeanings(meaningsOf(old), meaningsOf(item));
  if (meanings.length) { old.meanings = meanings; old.meaning = meanings[0].text; }
  return old;
}

// Re-keys items saved under older keys (headword|meaning, sel:text) and merges duplicates. Idempotent.
function rekey(signals) {
  for (const [language, lang] of Object.entries(signals.languages)) {
    if (!lang.items) continue;
    const items = {};
    for (const item of Object.values(lang.items)) {
      if (item.meaning && !item.meanings) item.meanings = meaningsOf(item);
      item.word = lexicalText(item.word, language);
      const key = itemKey(item.word, language);
      if (items[key]) mergeItem(items[key], item); else items[key] = item;
    }
    lang.items = items;
  }
  return signals;
}

// The chapter record behind the story counts: {"storyId/chapterId": {generated, read, completed}}, each the first
// local day it happened. It outlives deleted stories and cleared lookups, so it never holds any text.
function noteChapter(entry, dates) {
  let changed = false;
  for (const [field, date] of Object.entries(dates)) if (date && !(entry[field] <= date)) { entry[field] = date; changed = true; }
  return changed;
}
const earliest = dates => dates.filter(Boolean).sort()[0];
// A chapter version was read to the end when every paragraph has reading time (silent or with chapter audio) and
// the time covers the text. Each paragraph counts no more than it needs at READ_WPM, so slow reading of one part
// cannot make up for skipping another; the last one only needs some time unless it is the only one. Paragraphs on
// one screen share their time, so a glance at a short chapter is not enough. COVERED_SHARE is a product assumption.
const COVERED_SHARE = 0.8;
function timedThrough(lang, mark, paragraphWords) {
  const times = paragraphWords.map((_, index) => (lang.paragraphTime?.[mark]?.[index] || 0) + (lang.paragraphAudioTime?.[mark]?.[index] || 0));
  if (!times.length || times.some(ms => !ms)) return false;
  const needs = paragraphWords.map(words => words / READ_WPM * 60000), counted = times.length > 1 ? times.length - 1 : 1;
  let covered = 0, needed = 0;
  for (let index = 0; index < counted; index++) { covered += Math.min(times[index], needs[index]); needed += needs[index]; }
  return covered >= needed * (times.length > 1 ? COVERED_SHARE : 1)
    && times.reduce((sum, ms) => sum + ms, 0) >= requiredDwellMs(paragraphWords.reduce((sum, words) => sum + words, 0));
}
// Stories saved before chapters existed have the single chapter the story model derives for them.
export const chaptersOf = story => story.chapters?.length ? story.chapters
  : [{id:`chapter-${story.id}`, versions:[{id:`legacy-${story.id}`, story:story.story, createdAt:story.createdAt}]}];
// Written by the AI for this learner: not imported text, and not a chapter that arrived in a story file.
const generatedHere = (story, version) => !version.asWritten && Boolean(version.createdAt)
  && !(story.importedAt && version.createdAt <= story.importedAt);

// The first day of a period ending today: '7d' and '30d' count today, 'year' is the 12 months up to today, and
// any other value is all time.
export function periodStart(period, today) {
  if (period === '7d') return shiftDateKey(today, -6);
  if (period === '30d') return shiftDateKey(today, -29);
  if (period !== 'year') return '';
  const [year, month, day] = today.split('-').map(Number);
  return new Date(Date.UTC(year - 1, month - 1, day + 1)).toISOString().slice(0, 10);
}
// Among generated chapters, how many were generated, first read and first finished from `from` to `to`. Each is
// counted by its own day, so in a period `read` can exceed `generated`. `codes` limits it to some languages.
export function storyCounts(signals, {from = '', to = '', codes = Object.keys(signals.languages)} = {}) {
  const counts = {generated:0, read:0, completed:0};
  const within = date => Boolean(date) && !(from && date < from) && !(to && date > to);
  for (const code of codes) for (const entry of Object.values(signals.languages[code]?.chapters || {})) {
    if (!entry.generated) continue;
    for (const field of Object.keys(counts)) if (within(entry[field])) counts[field]++;
  }
  return counts;
}

// Adds counts gathered while the file was unreadable into the repaired file's data.
export function mergeSignals(target, source) {
  for (const [code, from] of Object.entries(source.languages)) {
    const into = target.languages[code] ||= {};
    for (const [key, item] of Object.entries(from.items || {})) {
      const items = into.items ||= {};
      if (items[key]) mergeItem(items[key], item); else items[key] = structuredClone(item);
    }
    for (const [key, day] of Object.entries(from.reading || {})) {
      const reading = into.reading ||= {};
      const old = reading[key] ||= {words:0, paragraphs:0};
      old.words += day.words; old.paragraphs += day.paragraphs;
    }
    for (const [key, marks] of Object.entries(from.readMarks || {})) Object.assign((into.readMarks ||= {})[key] ||= {}, marks);
    for (const [key, paragraphs] of Object.entries(from.paragraphLookups || {})) {
      const version = (into.paragraphLookups ||= {})[key] ||= {};
      for (const [index, actions] of Object.entries(paragraphs)) {
        const counts = version[index] ||= {};
        for (const [action, n] of Object.entries(actions)) counts[action] = (counts[action] || 0) + n;
      }
    }
    for (const [key, dates] of Object.entries(from.chapters || {})) noteChapter((into.chapters ||= {})[key] ||= {}, dates);
    for (const [key, date] of Object.entries(from.readStarted || {})) {
      const started = into.readStarted ||= {};
      if (!started[key] || date < started[key]) started[key] = date;
    }
    for (const field of TIME_FIELDS) for (const [key, times] of Object.entries(from[field] || {})) {
      const paragraphs = (into[field] ||= {})[key] ||= {};
      for (const [index, ms] of Object.entries(times)) paragraphs[index] = (paragraphs[index] || 0) + ms;
    }
  }
  return target;
}

// Silent reading time and time with chapter audio, per paragraph and chapter version.
// First-read time is the part of silent time before the paragraph was first marked probably read.
// Furigana fields are the parts of silent and first-read time with Japanese readings shown.
export const TIME_FIELDS = ['paragraphTime', 'paragraphAudioTime', 'paragraphFirstTime', 'paragraphFuriganaTime', 'paragraphFirstFuriganaTime'];
const TIME_KINDS = {paragraphTime:'silent', paragraphAudioTime:'audio', paragraphFirstTime:'first', paragraphFuriganaTime:'shown', paragraphFirstFuriganaTime:'firstShown'};
const zeroTimes = () => ({silent:0, audio:0, first:0, shown:0, firstShown:0});

// Reading time for one story, derived from paragraph times across all its chapter versions:
// {silent, audio, first, shown, firstShown, versions:{versionId:{...same totals, paragraphs:{index:{...same}}}}}.
export function storyReadingTime(signals, language, storyId) {
  const result = {...zeroTimes(), versions:{}}, prefix = `${storyId}/`, lang = signals.languages[language] || {};
  for (const field of TIME_FIELDS) {
    const kind = TIME_KINDS[field];
    for (const [mark, times] of Object.entries(lang[field] || {})) {
      if (!mark.startsWith(prefix)) continue;
      const version = result.versions[mark.slice(prefix.length)] ||= {...zeroTimes(), paragraphs:{}};
      for (const [index, ms] of Object.entries(times)) {
        (version.paragraphs[index] ||= zeroTimes())[kind] += ms;
        version[kind] += ms; result[kind] += ms;
      }
    }
  }
  return result;
}

export function createSignalsTracker({clock = {now: () => Date.now()}, calendar = localCalendar, persistence, onStatus = () => {}}) {
  let data = emptySignals(), blocked = false, loadError = '', saveError = null;
  // Each change is a revision; asynchronous saves may finish after later changes, so compare revisions.
  let revision = 0, savedRevision = 0, failedRevision = 0;
  const dirty = () => revision > savedRevision;
  const recent = new Map();
  const status = () => ({blocked, loadError, saveError, dirty:dirty()});
  const notify = () => onStatus(status());
  const today = () => calendar.dateKey(clock.now());
  function load() {
    const entry = persistence.load();
    if (entry.status === 'invalid') { blocked = true; loadError = entry.error || 'Lookup history could not be read.'; data = emptySignals(); }
    else { blocked = false; loadError = ''; data = rekey(structuredClone(entry.value)); }
  }
  function saved(at) {
    savedRevision = Math.max(savedRevision, at);
    if (savedRevision >= failedRevision) saveError = null;
    notify();
  }
  function failed(at, error) {
    if (at <= savedRevision) return; // A later whole-file write already includes these changes.
    failedRevision = Math.max(failedRevision, at);
    saveError = {message:error.message, code:error.code || 'write_failed'}; notify();
  }
  // For actions that report the outcome.
  function save() {
    if (blocked || !dirty()) return true;
    try { persistence.save(data); saved(revision); return true; }
    catch (error) { failed(revision, error); return false; }
  }
  // For recording while reading: does not hold up the page. Each call hands over the whole file at once, never
  // waiting for an earlier write, so no change is left behind when the page goes away.
  function recorded() {
    revision++;
    if (!persistence.saveAsync) { save(); return; }
    if (blocked) return;
    const at = revision;
    persistence.saveAsync(data).then(() => saved(at), error => failed(at, error));
  }
  const languageData = code => data.languages[code] ||= {};

  load();
  return {
    // Records one consultation after the learner's action. `kind` is 'note' (glossary headword and its
    // meaning) or 'selection' (canonical selected text, without readings); both are keyed by text.
    // `where` is "storyId/versionId" and `paragraphIndex` the paragraph the lookup came from, when known; the
    // pair is counted per action in paragraphLookups so lookups can be set against reading time.
    // `ruby` is the furigana of the word as it stood there, kept with that meaning and sentence.
    record({language, kind, word, meaning = '', lang = '', action, sentence = '', where = '', paragraphIndex, ruby}) {
      if (!LANGUAGE_ID.test(language || '') || !['note', 'selection'].includes(kind) || !/^[a-z][a-z0-9-]{0,31}$/.test(action || '')) return false;
      const text = lexicalText(kind === 'note' ? nfc(word).trim() : selectionText(word), language);
      if (!text) return false;
      const key = itemKey(text, language), now = clock.now(), tag = `${language}\u0000${key}\u0000${action}\u0000${where}`;
      if (now - (recent.get(tag) ?? -Infinity) < DEDUPE_MS) return false;
      recent.set(tag, now);
      const date = today(), items = languageData(language).items ||= {};
      const item = items[key] ||= {kind, word:text.slice(0, MAX_WORD), counts:{}, days:[], first:date, last:date, contexts:[], exposures:0, seenSinceLookup:0};
      const context = nfc(sentence).trim().slice(0, MAX_SENTENCE);
      // A glossary note names the headword and adds its meaning to the item's list (latest first); a
      // selection never overrides them.
      if (kind === 'note') {
        item.kind = 'note'; item.word = text.slice(0, MAX_WORD);
        const gloss = nfc(meaning).trim();
        if (gloss) {
          const list = meaningsOf(item), entry = list.find(m => m.text === gloss) || {text:gloss, ...(lang ? {lang} : {}), count:0, first:date};
          entry.count += 1; entry.last = date; if (context) { entry.sentence = context; if (where) entry.where = where; else delete entry.where; }
          // A lookup in the text replaces the earlier reading; one without a place in the text leaves it.
          if (ruby) entry.ruby = ruby; else if (where) delete entry.ruby;
          item.meanings = [entry, ...list.filter(m => m !== entry)];
          item.meaning = gloss;
        }
      }
      // A paragraph counts as read before a word in it is tapped: the lookup's own visit is no sighting after all.
      const {visit} = touch(item, where, now);
      if (visit.seen) {
        delete visit.seen;
        item.exposures = Math.max(0, (item.exposures || 0) - 1);
        item.seenSinceLookup = Math.max(0, (item.seenSinceLookup || 0) - 1);
      }
      // What a first lookup on a new day is about to reset is kept: needing a word again after meeting it is a
      // natural sign that it was forgotten.
      if (item.days.length && !item.days.includes(date)) item.relookups = [...(item.relookups || []),
        {date, last:item.last, seen:item.seenSinceLookup || 0, run:item.knew || 0}];
      delete item.knew;
      item.counts[action] = (item.counts[action] || 0) + 1;
      if (!item.days.includes(date)) item.days.push(date);
      item.last = date; item.seenSinceLookup = 0;
      let session = item.sessions?.findLast(entry => entry.where === where && entry.at >= visit.from);
      if (!session) item.sessions = [...(item.sessions || []), session = {at:now, date, where, actions:{}}];
      session.actions[action] = (session.actions[action] || 0) + 1;
      if (where && Number.isInteger(paragraphIndex) && paragraphIndex >= 0) {
        const counts = ((languageData(language).paragraphLookups ||= {})[where] ||= {})[paragraphIndex] ||= {};
        counts[action] = (counts[action] || 0) + 1;
      }
      if (context && (item.contexts?.[0]?.sentence !== context || ruby || where)) item.contexts = [{sentence:context, date, ...(where ? {where} : {}), ...(ruby ? {ruby} : {})}, ...(item.contexts || []).filter(old => old.sentence !== context)].slice(0, CONTEXTS_KEPT);
      recorded();
      return true;
    },
    // Records a paragraph the learner probably read. Reading totals count it once per paragraph, version and local
    // day; each tracked item in it counts one sighting per session, and the session of its lookup counts as none.
    // `notes` are glossary notes matched in the paragraph: [{word, meaning, count}].
    recordExposure({language, storyId, chapterId, versionId, paragraphIndex, text, words, notes = []}) {
      if (!LANGUAGE_ID.test(language || '') || !storyId || !versionId || !Number.isInteger(paragraphIndex)) return false;
      const date = today(), now = clock.now(), lang = languageData(language), mark = `${storyId}/${versionId}`;
      const marks = (lang.readMarks ||= {})[mark] ||= {};
      let changed = false;
      if (marks[paragraphIndex] !== date) {
        marks[paragraphIndex] = date;
        const day = (lang.reading ||= {})[date] ||= {words:0, paragraphs:0};
        day.words += Math.max(0, Math.round(words || 0)); day.paragraphs += 1;
        changed = true;
      }
      if (chapterId && noteChapter((lang.chapters ||= {})[`${storyId}/${chapterId}`] ||= {}, {read:date})) changed = true;
      const items = lang.items || {}, paragraph = itemKey(text, language);
      const seen = new Set();
      // Note items are seen through glossary matches (any inflected form); selection items as literal text.
      for (const note of notes) { const key = itemKey(note.word, language); if (items[key]?.kind === 'note') seen.add(key); }
      for (const [key, item] of Object.entries(items)) if (item.kind === 'selection' && occurrences(paragraph, key)) seen.add(key);
      for (const key of seen) {
        const item = items[key];
        const {visit, fresh} = touch(item, mark, now);
        if (!fresh) continue;
        visit.seen = true;
        item.exposures = (item.exposures || 0) + 1;
        item.seenSinceLookup = (item.seenSinceLookup || 0) + 1;
        item.lastExposure = date;
        changed = true;
      }
      if (changed) recorded();
      return changed;
    },
    // Brings the chapter record up to date with the saved stories. Safe to repeat: an earlier day is never replaced
    // by a later one. It also fills in chapters and reading marks saved before the record existed.
    syncChapters(stories, {completion = false} = {}) {
      if (blocked) return false;
      let changed = false;
      for (const story of stories) {
        const code = languageKey(story.language);
        if (!LANGUAGE_ID.test(code || '')) continue;
        for (const chapter of chaptersOf(story)) {
          const versions = chapter.versions || [], marksOf = version => data.languages[code]?.readMarks?.[`${story.id}/${version.id}`];
          const created = earliest(versions.filter(version => generatedHere(story, version)).map(version => {
            const at = Date.parse(version.createdAt);
            return Number.isFinite(at) ? calendar.dateKey(at) : undefined;
          }));
          const read = earliest(versions.flatMap(version => Object.values(marksOf(version) || {})));
          // From saved data, only when asked, since it counts words: reading time, or a mark on every paragraph for
          // reading from before time was kept. The day is the latest reading mark of that version.
          const recorded = data.languages[code]?.chapters?.[`${story.id}/${chapter.id}`]?.completed;
          const completed = completion && read && !recorded ? earliest(versions.map(version => {
            const lang = data.languages[code], mark = `${story.id}/${version.id}`, marks = marksOf(version) || {};
            const paragraphs = paragraphRanges(version.story || ''), dates = Object.values(marks).sort();
            const timed = lang?.paragraphTime?.[mark] || lang?.paragraphAudioTime?.[mark];
            const untimed = !timed || dates[0] < lang?.readStarted?.[mark];
            const done = untimed && paragraphs.length > 0 && paragraphs.every(paragraph => marks[paragraph.index])
              || Boolean(timed) && timedThrough(lang, mark, paragraphs.map(paragraph => wordCount(paragraph.text, code)));
            return done ? dates.at(-1) : undefined;
          })) : undefined;
          if (!created && !read) continue;
          const entry = (languageData(code).chapters ||= {})[`${story.id}/${chapter.id}`] ||= {};
          if (noteChapter(entry, {generated:created, read, completed})) changed = true;
        }
      }
      if (changed) recorded();
      return changed;
    },
    storyCounts(period, codes) {
      const from = periodStart(period, today());
      return storyCounts(data, {...(from ? {from, to:today()} : {}), ...(codes ? {codes} : {})});
    },
    // Adds reading time per paragraph for one chapter version: `silent`, `audio`, `first` (the first-read part
    // of silent), `shown` and `firstShown` (their parts with furigana shown) are {paragraphIndex: wholeMs}.
    recordReadingTime({language, storyId, chapterId, versionId, paragraphWords = [], silent = {}, audio = {}, first = {}, shown = {}, firstShown = {}}) {
      if (!LANGUAGE_ID.test(language || '') || !storyId || !versionId) return false;
      let changed = false;
      for (const [field, times] of [['paragraphTime', silent], ['paragraphAudioTime', audio], ['paragraphFirstTime', first], ['paragraphFuriganaTime', shown], ['paragraphFirstFuriganaTime', firstShown]]) {
        if (!times || typeof times !== 'object') continue;
        const entries = Object.entries(times).filter(([index, ms]) => /^\d+$/.test(index) && Number.isSafeInteger(ms) && ms > 0);
        if (!entries.length) continue;
        const stored = (languageData(language)[field] ||= {})[`${storyId}/${versionId}`] ||= {};
        for (const [index, ms] of entries) stored[index] = (stored[index] || 0) + ms;
        changed = true;
      }
      if (!changed) return false;
      const started = languageData(language).readStarted ||= {}, mark = `${storyId}/${versionId}`;
      started[mark] ||= today();
      if (chapterId && timedThrough(languageData(language), mark, paragraphWords)) noteChapter((languageData(language).chapters ||= {})[`${storyId}/${chapterId}`] ||= {}, {read:today(), completed:today()});
      recorded();
      return true;
    },
    // Paragraph indices of a chapter version already marked probably read on any day.
    readParagraphs(language, storyId, versionId) {
      return new Set(Object.keys(data.languages[language]?.readMarks?.[`${storyId}/${versionId}`] || {}).map(Number));
    },
    storyReadingTime(language, storyId) { return storyReadingTime(data, language, storyId); },
    ranked(language, limit) { return rankItems(data, language, limit); },
    revisitQueue(language) { return blocked ? [] : revisitItems(data, language, today()); },
    // A revealed revisit card stores its date, an answered one also the run of remembered answers. Neither is a
    // lookup, so the counters stay as they were. Each answer is kept, one per day, with the counters it was given on,
    // so that the ordering formula can later be fitted to what was remembered.
    revisit(language, word, knew) {
      const item = data.languages[language]?.items?.[itemKey(word, language)];
      if (blocked || !item) return false;
      const date = today(), answered = item.answers?.find(entry => entry.date === date);
      if (item.revisited === date && (knew === undefined || (item.knew === knew && answered?.knew === knew > 0))) return true;
      // A reveal comes before the answer, so the earlier revisit date is set aside before today replaces it.
      if (item.revisited !== date) { if (item.revisited) item.revisitedBefore = item.revisited; else delete item.revisitedBefore; }
      if (knew !== undefined) {
        // Looked up again while the cards were open: the run starts over.
        if (item.last >= date) knew = Math.min(knew, 1);
        const entry = {date, knew:knew > 0, run:answered ? answered.run : item.knew || 0,
          counts:{...item.counts}, days:item.days.length, seen:item.seenSinceLookup || 0, last:item.last,
          exposures:item.exposures || 0, ...(item.lastExposure ? {lastExposure:item.lastExposure} : {}),
          ...(item.revisitedBefore ? {revisited:item.revisitedBefore} : {})};
        item.answers = [...(item.answers || []).filter(other => other !== answered), entry];
        item.knew = knew;
      }
      item.revisited = date;
      // Revealed but not answered: due again the next day, with the run kept.
      if (knew === undefined) item.peeked = true; else delete item.peeked;
      recorded();
      return true;
    },
    // Takes today's answer back and restores the run from before it.
    undoRevisit(language, word, run) {
      const item = data.languages[language]?.items?.[itemKey(word, language)];
      if (blocked || !item) return false;
      const date = today();
      item.answers = (item.answers || []).filter(entry => entry.date !== date);
      if (!item.answers.length) delete item.answers;
      item.knew = item.last >= date ? 0 : run;
      item.peeked = true;
      recorded();
      return true;
    },
    // The explanation and examples of a looked-up word (PED-009). False when they are not on disk yet.
    help(language, word) { return data.languages[language]?.items?.[itemKey(word, language)]?.help; },
    saveHelp(language, word, kind, value) {
      const item = data.languages[language]?.items?.[itemKey(word, language)];
      if (!item) return false;
      (item.help ||= {})[kind] = value;
      revision++;
      return !blocked && save();
    },
    readingTotals(language) { return data.languages[language]?.reading || {}; },
    // Forgets everything recorded about reading this language. True once it is gone from disk; otherwise the data is
    // put back, so that no later save deletes what the learner was told is still there.
    clearLanguage(language) {
      if (blocked) return false;
      const kept = data.languages[language];
      if (kept) { delete data.languages[language]; revision++; }
      const done = save();
      if (!done && kept) data.languages[language] = kept;
      return done;
    },
    retrySave() { return save(); },
    retryLoad() {
      if (!blocked) return true;
      const counted = data;
      load();
      if (blocked) { data = counted; return false; }
      mergeSignals(data, counted);
      savedRevision = revision;
      if (Object.keys(counted.languages).length) revision++;
      notify(); save();
      return true;
    },
    get status() { return status(); },
    get data() { return data; },
    today
  };
}
