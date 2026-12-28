// Figures for Profile → Reading insights (PED-010), derived from data/usage.json, data/learning-signals.json and the
// saved stories. Pure: nothing is recorded. "Read" means probably read (PED-005) and "remembered" is the learner's own
// answer on revisit cards (PED-009); neither says that a word is known.
import { periodStart, chaptersOf } from './consultation-signals.js';
import { shiftDateKey } from './usage-stats.js';
import { paragraphRanges, wordCount } from './reading-exposure.js';
import { frequencyTokens } from '../analysis/word-frequency.js';
import { languageKey } from '../core/locales.js';

// Below this many words a rate says little. Product assumption.
export const MIN_RATE_WORDS = 300;
// Remembered answers in a row before a word counts as remembered. Product decision, 2026-12-28.
export const REMEMBERED_RUN = 2;
const PERIOD_DAYS = {'7d':7, '30d':30};
const within = (date, {from = '', to = ''}) => Boolean(date) && !(from && date < from) && !(to && date > to);
const dayNumber = key => Date.parse(`${key}T00:00:00Z`) / 86400000;

export function periodRange(period, today) { return {from:periodStart(period, today), to:today}; }
// The equally long period before a period counted in days; null for longer ones, and when reading was not yet
// recorded for all of it, since the comparison would then only show that recording had started.
export function previousRange(period, today, firstDay) {
  const days = PERIOD_DAYS[period];
  if (!days) return null;
  const to = shiftDateKey(today, -days), from = shiftDateKey(to, 1 - days);
  return firstDay && firstDay <= from ? {from, to, days} : null;
}
// Bars of a period: days up to a month, else calendar months, else years. `kind` says which.
export function chartBuckets({from, to}, firstDay) {
  const start = from || [firstDay || to, shiftDateKey(to, -6)].sort()[0], out = [];
  const days = dayNumber(to) - dayNumber(start) + 1;
  const kind = days <= 31 ? 'day' : days <= 731 ? 'month' : 'year', size = {day:10, month:7, year:4}[kind];
  for (let day = start; day <= to; day = shiftDateKey(day, 1)) {
    const key = day.slice(0, size);
    if (out.at(-1)?.key === key) out.at(-1).to = day; else out.push({key, kind, from:day, to:day});
  }
  return out;
}
// Equal parts of a period for a trend line; none for less than a month.
export function trendParts({from, to}, firstDay, count = 6) {
  const start = from && firstDay ? [from, firstDay].sort()[1] : from || firstDay || to, days = dayNumber(to) - dayNumber(start) + 1;
  if (days < 28) return [];
  const at = index => shiftDateKey(start, Math.round(index * days / count));
  return Array.from({length:count}, (_, index) => ({from:at(index), to:shiftDateKey(at(index + 1), -1)}));
}

export const readingMs = (usage, code, range) => Object.entries(usage.days)
  .reduce((sum, [date, day]) => within(date, range) ? sum + (day.languages[code]?.reading || 0) : sum, 0);
export const wordsRead = (signals, code, range) => Object.entries(signals.languages[code]?.reading || {})
  .reduce((sum, [date, day]) => within(date, range) ? sum + day.words : sum, 0);
export const firstReadingDay = (signals, codes) => codes.flatMap(code => Object.keys(signals.languages[code]?.reading || {})).sort()[0];
// Languages with recorded reading, in the learner's order.
export function insightLanguages(usage, signals, order = []) {
  const codes = new Set(Object.keys(signals.languages).filter(code => wordsRead(signals, code, {}) > 0));
  for (const day of Object.values(usage.days)) for (const [code, activities] of Object.entries(day.languages)) if (activities.reading >= 60000) codes.add(code);
  const place = code => order.indexOf(code) + 1 || order.length + 1;
  return [...codes].sort((a, b) => place(a) - place(b) || a.localeCompare(b));
}

// One lookup per word and session; words looked up before sessions were kept count once per day.
export function lookupCount(signals, code, range) {
  let total = 0;
  for (const item of Object.values(signals.languages[code]?.items || {})) {
    const sessions = item.sessions || [], dated = new Set(sessions.map(session => session.date));
    total += sessions.filter(session => within(session.date, range)).length;
    total += (item.days || []).filter(day => !dated.has(day) && within(day, range)).length;
  }
  return total;
}
export function lookupRate(signals, code, range) {
  const words = wordsRead(signals, code, range);
  return words >= MIN_RATE_WORDS ? lookupCount(signals, code, range) / words * 1000 : null;
}

// A lookup ends the run of remembered answers, so a run also means: not looked up since.
export const isRemembered = item => (item.knew || 0) >= REMEMBERED_RUN;
const lastAnswer = item => (item.answers || []).map(answer => answer.date).sort().at(-1) || item.revisited;
const entriesOf = (signals, code) => Object.entries(signals.languages[code]?.items || {}).map(([key, item]) => ({key, code, item}));
export const rememberedWords = (signals, code, range) => entriesOf(signals, code)
  .filter(({item}) => isRemembered(item) && within(lastAnswer(item), range))
  .sort((a, b) => lastAnswer(b.item).localeCompare(lastAnswer(a.item)));
// Looked up on more than one day, the last time in the period, and not remembered since.
export const returningWords = (signals, code, range) => entriesOf(signals, code)
  .filter(({item}) => (item.days || []).length > 1 && !isRemembered(item) && within(item.last, range))
  .sort((a, b) => b.item.days.length - a.item.days.length || b.item.last.localeCompare(a.item.last));

// The words of the paragraphs the learner probably read, per chapter version. `lists` is called only when a paragraph
// was not counted before, and `pause` between chapters so a long history never holds up the page. `cache` keeps the
// words of each paragraph for the session. Stories that were deleted have no text left to count.
export async function readParagraphs({signals, stories, code, lists, cache, pause = async () => {}}) {
  const lang = signals.languages[code] || {}, out = [];
  for (const story of stories) {
    if (languageKey(story.language) !== code) continue;
    for (const version of chaptersOf(story).flatMap(chapter => chapter.versions || [])) {
      const mark = `${story.id}/${version.id}`, marks = lang.readMarks?.[mark];
      if (!marks || !version.story) continue;
      let worked = false;
      for (const {index, text} of paragraphRanges(version.story)) {
        const last = marks[index];
        if (!last) continue;
        const key = `${code}/${mark}/${index}`;
        let entry = cache.get(key);
        if (entry?.text !== text) { entry = {text, count:wordCount(text, code), words:dictionaryWords(text, code, lists())}; cache.set(key, entry); worked = true; }
        // A mark holds the latest day; the day time was first counted for the version is the first.
        const started = lang.readStarted?.[mark];
        out.push({first:started && started < last ? started : last, last, count:entry.count, words:entry.words, ms:lang.paragraphFirstTime?.[mark]?.[index] || 0});
      }
      if (worked) await pause();
    }
  }
  return out;
}
// Dictionary forms with the level of the graded list they stand in (undefined: in none). A capitalized word that no list
// grades is most likely a name, except in German, where every noun is capitalized.
export function dictionaryWords(text, code, {words, frequency}) {
  return frequencyTokens(text, code, frequency).flatMap(({text:token}) => {
    const {lemma, listed} = words.lookup(token);
    return !listed && code !== 'de' && /^\p{Lu}/u.test(token) ? [] : [{lemma, level:listed ? words.listedLevel(lemma) : undefined}];
  });
}

export function metWords(paragraphs, range) {
  const met = new Map();
  for (const paragraph of paragraphs) if (within(paragraph.first, range) || within(paragraph.last, range))
    for (const {lemma, level} of paragraph.words) { const entry = met.get(lemma); if (entry) entry.count++; else met.set(lemma, {count:1, level}); }
  const often = {once:0, some:0, many:0}, levels = [];
  for (const {count, level} of met.values()) {
    often[count === 1 ? 'once' : count < 6 ? 'some' : 'many']++;
    if (level !== undefined) levels[level] = (levels[level] || 0) + 1;
  }
  return {total:met.size, often, levels};
}
// How many words were met for the first time ever in the range.
export function firstMet(paragraphs, range) {
  const first = new Map();
  for (const paragraph of paragraphs) for (const {lemma} of paragraph.words) if (!(first.get(lemma) <= paragraph.first)) first.set(lemma, paragraph.first);
  return [...first.values()].filter(date => within(date, range)).length;
}
// Words per minute of first silent reads.
export function readingPace(paragraphs, range) {
  let words = 0, ms = 0;
  for (const paragraph of paragraphs) if (paragraph.ms > 0 && within(paragraph.first, range)) { words += paragraph.count; ms += paragraph.ms; }
  return words >= MIN_RATE_WORDS ? words / (ms / 60000) : null;
}
