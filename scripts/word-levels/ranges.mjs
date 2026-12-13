// Builds data/level-ranges.json from texts that people gave a CEFR level (development only; the texts are downloaded,
// never committed). Run: node scripts/word-levels/ranges.mjs .reference-texts/levelled
// Japanese needs <folder>/ja.json, which scripts/word-levels/japanese-readers.py collects first.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseFrequencyList} from '../../js/analysis/word-frequency.js';
import {parseWordLevels} from '../../js/analysis/word-levels.js';
import {analyzeText, LEVEL_CHECK_VERSION} from '../../js/analysis/level-check.js';

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data');
const folder = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'levelled-'));
const SETS = {de: ['elg_cefr_de/elg-cefr-de'], en: ['elg_cefr_en/elg-cefr-en', 'cambridge_exams_en/cambridge_exams'], es: ['kwiqiz_es/kwiziq-es', 'hablacultura_es/hablacultura']};
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], MIN_WORDS = 40;
const read = file => fs.readFileSync(path.join(DATA, file), 'utf8');
const loadLists = language => {
  const frequency = parseFrequencyList(read(`word-frequency/${language}.txt`), language);
  return {frequency, words: parseWordLevels({levels: read(`word-levels/${language}.txt`), forms: read(`word-forms/${language}.txt`), frequency}, language)};
};
const quantile = (values, share) => { const sorted = [...values].sort((a, b) => a - b), at = share * (sorted.length - 1), low = Math.floor(at); return sorted[low] + (sorted[Math.ceil(at)] - sorted[low]) * (at - low); };
const round = (value, places) => Math.round(value * 10 ** places) / 10 ** places;
const KEYS = {above: 3, atLevel: 3, sentenceWords: 1, longSentence: 1, clauses: 2, variety: 3};

// Line breaks matter: speech can open with a dash at the start of a line, and a heading is no part of the next sentence.
// A line that goes on in lower case continues the one before. Kwiziq breaks its lines by sense, so there only a blank
// line ends a paragraph.
const paragraphsOf = (text, set) => text.trim().split(/\n\s*\n/).map(part => set.startsWith('kwiqiz') ? part.replace(/\s+/g, ' ') : part.replace(/[^\S\n]+/g, ' ').replace(/\s*\n\s*(?=[\p{Ll},;])/gu, ' ')).join('\n');

const samples = {};
const japanese = path.join(folder, 'ja.json'), JLPT = ['N5', 'N4', 'N3', 'N2', 'N1'];
if (!fs.existsSync(japanese)) throw Error(`Missing ${japanese}: run scripts/word-levels/japanese-readers.py first.`);
const readers = LEVELS.map(() => []), jaLists = loadLists('ja');
for (const {level, text} of JSON.parse(fs.readFileSync(japanese, 'utf8'))) {
  const result = analyzeText(text, 'ja', level, jaLists);
  if (result?.measures.words >= MIN_WORDS) readers[JLPT.indexOf(level)].push(result.measures);
}
for (const [language, sets] of Object.entries(SETS)) {
  const lists = loadLists(language), seen = new Set();
  samples[language] = LEVELS.map(() => []);
  for (const set of sets) {
    const file = path.join(folder, `${path.basename(set)}.json`);
    if (!fs.existsSync(file)) {
      const [name, data] = set.split('/'), reply = await fetch(`https://huggingface.co/datasets/UniversalCEFR/${name}/resolve/main/${data}.json`);
      if (!reply.ok) throw Error(`${set}: ${reply.status}`);
      fs.mkdirSync(folder, {recursive: true}); fs.writeFileSync(file, await reply.text());
    }
    for (const item of JSON.parse(fs.readFileSync(file, 'utf8'))) {
      const rank = LEVELS.indexOf(String(item.cefr_level || '').slice(0, 2)), text = paragraphsOf(String(item.text), set), key = text.replace(/\s+/g, ' ');
      if (rank < 0 || seen.has(key)) continue;
      seen.add(key);
      const result = analyzeText(text, language, LEVELS[rank], lists);
      if (result?.measures.words >= MIN_WORDS) samples[language][rank].push(result.measures);
    }
  }
}
const quantiles = list => Object.fromEntries(Object.keys(KEYS).map(key => { const values = list.map(item => item[key]).filter(Number.isFinite); return [key, [quantile(values, 0.1), quantile(values, 0.9)]]; }));
const measured = Object.fromEntries(Object.entries(samples).map(([language, levels]) => [language, levels.map(list => list.length >= 15 ? {texts: list.length, ...quantiles(list)} : null)]));
// Russian has no levelled reading texts with a usable licence: it takes the mean of the three measured languages.
const mean = rank => {
  const found = Object.values(measured).slice(0, 3).map(levels => levels[rank]).filter(Boolean);
  return Object.fromEntries(Object.keys(KEYS).map(key => [key, [0, 1].map(end => found.reduce((sum, item) => sum + item[key][end], 0) / found.length)]));
};
measured.ru = LEVELS.map((_, rank) => ({assumed: true, ...mean(rank)}));
// Japanese sentence lengths are measured on graded readers where a level has enough of them (N5 to N3). Above, the
// borrowed values are scaled by what N3 shows, which fits the few N2 books; N1 and C2 keep a wide upper end, since fiction
// for adults runs longer than any graded reader. Vocabulary stays borrowed everywhere: readers explain rare words with
// pictures and count names as hard words, so their limit would let hard stories through.
const SENTENCES = ['sentenceWords', 'longSentence'], JA_UNITS = 1.6, top = readers.findLastIndex(list => list.length >= 15);
measured.ja = LEVELS.map((_, rank) => {
  const borrowed = mean(rank), books = readers[rank], own = books.length >= 15 ? quantiles(books) : null, highest = quantiles(readers[top]);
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
const lines = Object.entries(languages).map(([language, levels]) => `    "${language}": [\n${levels.map(item => `      ${JSON.stringify(item)}`).join(',\n')}\n    ]`);
fs.writeFileSync(path.join(DATA, 'level-ranges.json'), `{
  "version": ${JSON.stringify(LEVEL_CHECK_VERSION)},
  "basis": "10th to 90th percentile of texts levelled by people, A1 or N5 first; assumed marks values borrowed from other languages or levels (a list names only those measures). Built by scripts/word-levels/ranges.mjs; see docs/research/level-indicators.md.",
  "languages": {\n${lines.join(',\n')}\n  }
}\n`);
for (const [language, levels] of Object.entries(languages)) levels.forEach((item, rank) => console.log(language, LEVELS[rank], JSON.stringify(item)));
