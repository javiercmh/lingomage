// Figures for Profile → Reading insights (PED-010), derived from data/usage.json, data/learning-signals.json and the
// saved stories. Pure: nothing is recorded. "Read" means probably read (PED-005); it never says that a word is known.
import { periodStart, chaptersOf } from './consultation-signals.js';
import { shiftDateKey } from './usage-stats.js';
import { paragraphRanges, wordCount } from './reading-exposure.js';
import { frequencyTokens } from '../analysis/word-frequency.js';
import { levelLines } from '../analysis/difficulty.js';
import { narrationDifficulty } from '../analysis/text-features.js';
import { baseLanguage, languageKey } from '../core/locales.js';

// Below this many words a rate says little. Product assumption.
export const MIN_RATE_WORDS = 300;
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
// Points of a trend line, each covering at least `least` words however many days that took, so that a language read
// rarely gets a line too. `days` are {date, words, amount}; words left over join the last point.
export function trendPoints(days, {count = 6, least = MIN_RATE_WORDS} = {}) {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date)), points = [];
  const enough = Math.max(least, sorted.reduce((sum, day) => sum + day.words, 0) / count);
  let open = null;
  for (const {date, words, amount} of sorted) {
    open ||= {from:date, to:date, words:0, amount:0};
    open.to = date; open.words += words; open.amount += amount;
    if (open.words >= enough) { points.push(open); open = null; }
  }
  if (open && points.length) { const last = points.at(-1); last.to = open.to; last.words += open.words; last.amount += open.amount; }
  return points;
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
function lookupDays(signals, code, range) {
  const days = new Map(), add = date => { if (within(date, range)) days.set(date, (days.get(date) || 0) + 1); };
  for (const item of Object.values(signals.languages[code]?.items || {})) {
    const sessions = item.sessions || [], dated = new Set(sessions.map(session => session.date));
    for (const session of sessions) add(session.date);
    for (const day of item.days || []) if (!dated.has(day)) add(day);
  }
  return days;
}
export const lookupCount = (signals, code, range) => [...lookupDays(signals, code, range).values()].reduce((sum, count) => sum + count, 0);
export function lookupTrend(signals, code, range) {
  const lookups = lookupDays(signals, code, range), reading = signals.languages[code]?.reading || {};
  const dates = new Set([...lookups.keys(), ...Object.keys(reading).filter(date => within(date, range))]);
  return trendPoints([...dates].map(date => ({date, words:reading[date]?.words || 0, amount:lookups.get(date) || 0})))
    .map(({from, to, words, amount}) => ({from, to, value:amount / words * 1000}));
}
export function lookupRate(signals, code, range) {
  const words = wordsRead(signals, code, range);
  return words >= MIN_RATE_WORDS ? lookupCount(signals, code, range) / words * 1000 : null;
}

// Silent time of a paragraph probably read on one day only and never with chapter audio, else 0: rereading on a later
// day and the voice's pace would distort the speed. `paragraphFirstTime` cannot measure speed: it ends once the
// paragraph counts as read, which READ_WPM decides, so it hardly ever gives less than that.
export function singleReadMs(lang, mark, index) {
  const day = lang.readMarks?.[mark]?.[index], started = lang.readStarted?.[mark];
  return day && (!started || started === day) && !lang.paragraphAudioTime?.[mark]?.[index] ? lang.paragraphTime?.[mark]?.[index] || 0 : 0;
}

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
        out.push({first:started && started < last ? started : last, last, count:entry.count, words:entry.words, ms:singleReadMs(lang, mark, index)});
      }
      if (worked) await pause();
    }
  }
  return out;
}
// Dictionary forms. A capitalized word that no list
// grades is most likely a name, except in German, where every noun is capitalized.
export function dictionaryWords(text, code, {words, frequency}) {
  return frequencyTokens(text, code, frequency).flatMap(({text:token}) => {
    const {lemma, listed} = words.lookup(token);
    return !listed && code !== 'de' && /^\p{Lu}/u.test(token) ? [] : [{lemma}];
  });
}

export function metWords(paragraphs, range) {
  const met = new Map();
  for (const paragraph of paragraphs) if (within(paragraph.first, range) || within(paragraph.last, range))
    for (const {lemma} of paragraph.words) met.set(lemma, (met.get(lemma) || 0) + 1);
  const often = {once:0, some:0, many:0};
  for (const count of met.values()) often[count === 1 ? 'once' : count < 6 ? 'some' : 'many']++;
  return {total:met.size, often};
}
// How many words were met for the first time ever in the range.
export function firstMet(paragraphs, range) {
  const first = new Map();
  for (const paragraph of paragraphs) for (const {lemma} of paragraph.words) if (!(first.get(lemma) <= paragraph.first)) first.set(lemma, paragraph.first);
  return [...first.values()].filter(date => within(date, range)).length;
}
// Words per minute of silent reading, by the day it was read.
const timed = (paragraphs, range) => paragraphs.filter(paragraph => paragraph.ms > 0 && within(paragraph.first, range));
export function readingPace(paragraphs, range) {
  let words = 0, ms = 0;
  for (const paragraph of timed(paragraphs, range)) { words += paragraph.count; ms += paragraph.ms; }
  return words >= MIN_RATE_WORDS ? words / (ms / 60000) : null;
}
export const paceTrend = (paragraphs, range) => trendPoints(timed(paragraphs, range).map(({first, count, ms}) => ({date:first, words:count, amount:ms})))
  .map(({from, to, words, amount}) => ({from, to, value:words / (amount / 60000)}));

// Fewer texts than this do not show a level: one alone is often a step off. Product assumption.
export const MIN_LEVEL_TEXTS = 3;
// Difficulty (js/analysis/difficulty.js) of every chapter version of which the learner probably read at least half, by the
// first day; null for a language without level lines. `cache` keeps the scores for the session.
export async function readTexts({signals, stories, code, lists, cache, pause = async () => {}}) {
  const lang = signals.languages[code] || {}, base = baseLanguage(code), out = [];
  if (!levelLines(base)) return null;
  for (const story of stories) {
    if (languageKey(story.language) !== code) continue;
    for (const version of chaptersOf(story).flatMap(chapter => chapter.versions || [])) {
      const mark = `${story.id}/${version.id}`, marks = lang.readMarks?.[mark];
      if (!marks || !version.story) continue;
      const ranges = paragraphRanges(version.story), share = ranges.reduce((sum, range) => sum + (marks[range.index] ? range.text.length : 0), 0);
      if (share < ranges.reduce((sum, range) => sum + range.text.length, 0) / 2) continue;
      const key = `difficulty/${code}/${mark}`;
      let entry = cache.get(key);
      if (entry?.text !== version.story) {
        entry = {text:version.story, score:narrationDifficulty(version.story, base, lists().frequency)};
        cache.set(key, entry); await pause();
      }
      if (entry.score !== null) out.push({date:[lang.readStarted?.[mark], ...Object.values(marks)].filter(Boolean).sort()[0], score:entry.score});
    }
  }
  return out;
}
const textsIn = (texts, range) => texts.filter(text => within(text.date, range));
// The mean difficulty; js/analysis/difficulty.js says which level that is closest to.
export function meanDifficulty(texts, range) {
  const read = textsIn(texts, range);
  return read.length >= MIN_LEVEL_TEXTS ? read.reduce((sum, text) => sum + text.score, 0) / read.length : null;
}
export const difficultyTrend = (texts, range) => trendPoints(textsIn(texts, range).map(({date, score}) => ({date, words:1, amount:score})), {least:MIN_LEVEL_TEXTS})
  .map(({from, to, words, amount}) => ({from, to, value:amount / words}));
