import { localCalendar } from './usage-stats.js';
import { stripRussianStress } from '../reader/reader-text.js';
import { emptySignals } from '../core/workspace-storage.js';

// Learning signals (PED-005). Records what the learner looked up and which tracked items they later met
// while reading, then ranks items for the "Most looked up" list. The file is written whole after each
// change; like usage history it is optional, and an unreadable file is never overwritten.
//
// Weights, half-life, damping and the dedupe window are product assumptions documented in PED-005.
export const ACTION_WEIGHTS = {detail:3, explain:2, examples:2, translate:1.5, note:1, warmup:1, listen:0.5}; // warmup: a revealed warm-up card (PED-006)
export const ACTIONS = Object.keys(ACTION_WEIGHTS);
export const HALF_LIFE_DAYS = 14;
export const DAMPING_ENCOUNTERS = 4;
export const DEDUPE_MS = 2 * 60 * 1000;
export const CONTEXTS_KEPT = 3;
const MAX_WORD = 200, MAX_SENTENCE = 400;
const LANGUAGE_ID = /^[A-Za-z][A-Za-z0-9-]{0,15}$/;

const nfc = value => String(value ?? '').normalize('NFC');
const selectionText = value => nfc(value).trim().replace(/\s+/g, ' ');
// One item per word or passage text. Glossary meanings are written per chapter, so they are not part of the
// identity: a note and a selection of the same text, or the same headword in two chapters, are one item.
const lexicalText = (text, language) => String(language || '').split('-')[0].toLowerCase() === 'ru' ? stripRussianStress(text) : text;
export const itemKey = (word, language) => lexicalText(selectionText(word), language).toLocaleLowerCase();
const dayNumber = key => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
export const daysBetween = (from, to) => Math.max(0, dayNumber(to) - dayNumber(from));
const lookups = item => Object.values(item.counts).reduce((sum, value) => sum + value, 0);

export function itemScore(item, today) {
  const weighted = Object.entries(item.counts).reduce((sum, [action, value]) => sum + (ACTION_WEIGHTS[action] ?? 1) * value, 0);
  if (!weighted) return 0;
  const recency = item.last ? 0.5 ** (daysBetween(item.last, today) / HALF_LIFE_DAYS) : 1;
  const repetition = 1 + Math.log2(Math.max(1, item.days.length));
  const damping = 1 / (1 + (item.seenSinceLookup || 0) / DAMPING_ENCOUNTERS);
  return weighted * recency * repetition * damping;
}
export function rankItems(signals, language, today, limit = Infinity) {
  const items = signals?.languages?.[language]?.items || {};
  return Object.entries(items)
    .map(([key, item]) => ({key, ...item, lookups:lookups(item), score:itemScore(item, today)}))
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
  if (!item.knew || item.last > item.revisited) return true;
  return daysBetween(item.revisited, today) >= REVISIT_REST_DAYS[Math.min(item.knew, REVISIT_REST_DAYS.length) - 1];
}
export function revisitItems(signals, language, today, limit = REVISIT_LIMIT) {
  return rankItems(signals, language, today)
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
  // The answer goes with the later revisit.
  if (item.revisited && !(old.revisited > item.revisited)) {
    old.revisited = item.revisited;
    if (item.knew === undefined) delete old.knew; else old.knew = item.knew;
  }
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
  // In-memory only: where each item was last looked up, so reading the very chapter version the lookup came
  // from that day still counts as exposure but not as a later encounter since the lookup.
  const recent = new Map(), lookedUpIn = new Map();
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
      const key = itemKey(text, language), now = clock.now(), tag = `${language}\u0000${key}\u0000${action}`;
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
      item.counts[action] = (item.counts[action] || 0) + 1;
      if (!item.days.includes(date)) item.days.push(date);
      item.last = date; item.seenSinceLookup = 0;
      lookedUpIn.set(`${language}\u0000${key}`, {where, date});
      if (where && Number.isInteger(paragraphIndex) && paragraphIndex >= 0) {
        const counts = ((languageData(language).paragraphLookups ||= {})[where] ||= {})[paragraphIndex] ||= {};
        counts[action] = (counts[action] || 0) + 1;
      }
      if (context && (item.contexts?.[0]?.sentence !== context || ruby || where)) item.contexts = [{sentence:context, date, ...(where ? {where} : {}), ...(ruby ? {ruby} : {})}, ...(item.contexts || []).filter(old => old.sentence !== context)].slice(0, CONTEXTS_KEPT);
      recorded();
      return true;
    },
    // Records a paragraph the learner probably read. Counts once per paragraph, version and local day.
    // `notes` are glossary notes matched in the paragraph: [{word, meaning, count}].
    recordExposure({language, storyId, versionId, paragraphIndex, text, words, notes = []}) {
      if (!LANGUAGE_ID.test(language || '') || !storyId || !versionId || !Number.isInteger(paragraphIndex)) return false;
      const date = today(), lang = languageData(language), mark = `${storyId}/${versionId}`;
      const marks = (lang.readMarks ||= {})[mark] ||= {};
      if (marks[paragraphIndex] === date) return false;
      marks[paragraphIndex] = date;
      const day = (lang.reading ||= {})[date] ||= {words:0, paragraphs:0};
      day.words += Math.max(0, Math.round(words || 0)); day.paragraphs += 1;
      const items = lang.items || {}, paragraph = itemKey(text, language);
      const seen = new Map();
      // Note items are seen through glossary matches (any inflected form); selection items as literal text.
      for (const note of notes) { const key = itemKey(note.word, language); if (items[key]?.kind === 'note') seen.set(key, (seen.get(key) || 0) + (note.count || 1)); }
      for (const [key, item] of Object.entries(items)) if (item.kind === 'selection') { const found = occurrences(paragraph, key); if (found) seen.set(key, found); }
      for (const [key, found] of seen) {
        const item = items[key];
        item.exposures = (item.exposures || 0) + found;
        const origin = lookedUpIn.get(`${language}\u0000${key}`);
        if (!(origin && origin.where === mark && origin.date === date)) item.seenSinceLookup = (item.seenSinceLookup || 0) + found;
        item.lastExposure = date;
      }
      recorded();
      return true;
    },
    // Adds reading time per paragraph for one chapter version: `silent`, `audio`, `first` (the first-read part
    // of silent), `shown` and `firstShown` (their parts with furigana shown) are {paragraphIndex: wholeMs}.
    recordReadingTime({language, storyId, versionId, silent = {}, audio = {}, first = {}, shown = {}, firstShown = {}}) {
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
      recorded();
      return true;
    },
    // Paragraph indices of a chapter version already marked probably read on any day.
    readParagraphs(language, storyId, versionId) {
      return new Set(Object.keys(data.languages[language]?.readMarks?.[`${storyId}/${versionId}`] || {}).map(Number));
    },
    storyReadingTime(language, storyId) { return storyReadingTime(data, language, storyId); },
    ranked(language, limit) { return rankItems(data, language, today(), limit); },
    revisitQueue(language) { return blocked ? [] : revisitItems(data, language, today()); },
    // A revealed revisit card stores its date, an answered one also the run of remembered answers. Neither is a
    // lookup, so counts, ranking and new stories stay as they were.
    revisit(language, word, knew) {
      const item = data.languages[language]?.items?.[itemKey(word, language)];
      if (blocked || !item) return false;
      if (item.revisited === today() && (knew === undefined || item.knew === knew)) return true;
      item.revisited = today();
      if (knew !== undefined) item.knew = knew;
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
    clearLanguage(language) {
      if (blocked || !data.languages[language]) return false;
      delete data.languages[language]; revision++;
      return save();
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
