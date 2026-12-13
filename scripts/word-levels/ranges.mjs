// Builds data/level-ranges.json from texts that people gave a CEFR level (development only; the texts are downloaded,
// never committed). Run: node scripts/word-levels/ranges.mjs .reference-texts/levelled
// Japanese needs <folder>/ja.json, which scripts/word-levels/japanese-readers.py collects first.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {analyzeText, LEVEL_CHECK_VERSION} from '../../js/analysis/level-check.js';
import {CEFR as LEVELS, DATA, JLPT, levelledTexts, loadLists} from './levelled-texts.mjs';

const folder = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'levelled-')), MIN_WORDS = 40;
const quantile = (values, share) => { const sorted = [...values].sort((a, b) => a - b), at = share * (sorted.length - 1), low = Math.floor(at); return sorted[low] + (sorted[Math.ceil(at)] - sorted[low]) * (at - low); };
const round = (value, places) => Math.round(value * 10 ** places) / 10 ** places;
const KEYS = {above: 3, atLevel: 3, sentenceWords: 1, longSentence: 1, clauses: 2, variety: 3}, LIMITS = ['above', 'sentenceWords', 'longSentence', 'clauses'];

const found = {}, lists = {}, web = LEVELS.map(() => []);
for (const {language, source, rank, text, names} of await levelledTexts(folder)) {
  const result = analyzeText(text, language, (language === 'ja' ? JLPT : LEVELS)[rank], lists[language] ??= loadLists(language), {names});
  if (!(result?.measures.words >= MIN_WORDS)) continue;
  // Ranges come from whole sentences of narration only.
  if (result.measures.aroundSpeech) result.measures.sentenceWords = result.measures.longSentence = null;
  (found[language] ??= LEVELS.map(() => []))[rank].push(result.measures);
  if (language === 'es' && source !== 'cervantes-exams') web[rank].push(result.measures);
}
const {ja: readers, ru: bundles, ...samples} = found;
// A1 and N5 are for people who start from zero, so a draft may be as hard as the middle text of that level, not as its
// hardest ones, which suit the end of the level (PED-004).
const quantiles = (list, rank) => Object.fromEntries(Object.keys(KEYS).map(key => { const values = list.map(item => item[key]).filter(Number.isFinite); return [key, [quantile(values, 0.1), quantile(values, rank === 0 && LIMITS.includes(key) ? 0.5 : 0.9)]]; }));
const rangesOf = levels => levels.map((list, rank) => list.length >= 15 ? {texts: list.length, ...quantiles(list, rank)} : null);
const measured = Object.fromEntries(Object.entries(samples).map(([language, levels]) => [language, rangesOf(levels)]));
// The mean of the three languages above stands in where a language has no measurement of its own. Spanish lends its
// website texts only: the sentences of its exam articles are far longer than those of the other sources.
const lenders = [measured.de, measured.en, rangesOf(web)];
const mean = rank => {
  const found = lenders.map(levels => levels[rank]).filter(Boolean);
  return Object.fromEntries(Object.keys(KEYS).map(key => [key, [0, 1].map(end => found.reduce((sum, item) => sum + item[key][end], 0) / found.length)]));
};
// Russian sentences are measured from A1 to B1 only: fragments end at 30 words, which would cut the long sentences of
// higher levels short. Variety stays borrowed, because a bundle mixes five subjects.
measured.ru = LEVELS.map((_, rank) => {
  const {variety, ...own} = quantiles(bundles[rank], rank), borrowed = mean(rank), short = rank < 3;
  if (!short) for (const key of ['sentenceWords', 'longSentence', 'clauses']) delete own[key];
  return {texts: bundles[rank].length, assumed: short ? ['variety'] : ['sentenceWords', 'longSentence', 'clauses', 'variety'], ...borrowed, ...own};
});
// Japanese sentence lengths are measured on graded readers where a level has enough of them (N5 to N3). Above, the
// borrowed values are scaled by what N3 shows, which fits the few N2 books; N1 and C2 keep a wide upper end, since fiction
// for adults runs longer than any graded reader. Vocabulary stays borrowed everywhere: readers explain rare words with
// pictures and count names as hard words, so their limit would let hard stories through.
const SENTENCES = ['sentenceWords', 'longSentence'], JA_UNITS = 1.6, top = readers.findLastIndex(list => list.length >= 15);
measured.ja = LEVELS.map((_, rank) => {
  const borrowed = mean(rank), books = readers[rank], own = books.length >= 15 ? quantiles(books, rank) : null, highest = quantiles(readers[top]);
  const sentences = Object.fromEntries(SENTENCES.map(key => [key, own?.[key] || borrowed[key].map((value, end) => end && rank > 3 ? value * JA_UNITS : value * highest[key][end] / mean(top)[key][end])]));
  return {...(own ? {texts: books.length} : {}), assumed: own ? ['above', 'atLevel', 'variety'] : true, ...borrowed, ...sentences};
});
for (const levels of Object.values(measured)) {
  levels.forEach((item, rank) => { if (!item) levels[rank] = structuredClone({...levels[rank - 1], assumed: true, texts: undefined}); });
  // A higher level never gets a tighter sentence limit than the one below it.
  for (const key of ['sentenceWords', 'longSentence', 'clauses']) levels.forEach((item, rank) => { if (rank) item[key] = item[key].map((value, end) => Math.max(value, levels[rank - 1][key][end])); });
}
// Japanese links clauses with particles that also do other work, so its count is not comparable.
for (const item of measured.ja) delete item.clauses;
const languages = Object.fromEntries(Object.entries(measured).map(([language, levels]) => [language, levels.map(item => Object.fromEntries(Object.entries(item).map(([key, value]) => [key, KEYS[key] ? value.map(number => round(number, KEYS[key])) : value])))]));
// What an A2, B1, N4 or N3 draft with long sentences is shortened to: the middle of the level's published texts (PED-004).
for (const [language, levels] of Object.entries(languages)) for (const rank of [1, 2]) levels[rank].sentenceAim = round(quantile(found[language][rank].map(item => item.sentenceWords).filter(Number.isFinite), 0.5), 1);
const lines = Object.entries(languages).map(([language, levels]) => `    "${language}": [\n${levels.map(item => `      ${JSON.stringify(item)}`).join(',\n')}\n    ]`);
fs.writeFileSync(path.join(DATA, 'level-ranges.json'), `{
  "version": ${JSON.stringify(LEVEL_CHECK_VERSION)},
  "basis": "10th to 90th percentile of texts levelled by people, A1 or N5 first; the upper limits of A1 and N5 are medians; sentenceAim is the median sentence length of A2, B1, N4 or N3; assumed marks values borrowed from other languages or levels (a list names only those measures). Built by scripts/word-levels/ranges.mjs; see docs/research/level-indicators.md.",
  "languages": {\n${lines.join(',\n')}\n  }
}\n`);
for (const [language, levels] of Object.entries(languages)) levels.forEach((item, rank) => console.log(language, LEVELS[rank], JSON.stringify(item)));
