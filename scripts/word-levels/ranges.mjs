// Builds data/level-ranges.json from texts that people gave a CEFR level (development only; the texts are downloaded,
// never committed). Run: node scripts/word-levels/ranges.mjs [download folder]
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

const samples = {};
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
      const rank = LEVELS.indexOf(String(item.cefr_level || '').slice(0, 2)), text = String(item.text).replace(/\s+/g, ' ').trim();
      if (rank < 0 || seen.has(text)) continue;
      seen.add(text);
      const result = analyzeText(text, language, LEVELS[rank], lists);
      if (result?.measures.words >= MIN_WORDS) samples[language][rank].push(result.measures);
    }
  }
}
const quantiles = list => Object.fromEntries(Object.keys(KEYS).map(key => { const values = list.map(item => item[key]); return [key, [quantile(values, 0.1), quantile(values, 0.9)]]; }));
const measured = Object.fromEntries(Object.entries(samples).map(([language, levels]) => [language, levels.map(list => list.length >= 15 ? {texts: list.length, ...quantiles(list)} : null)]));
// Russian and Japanese have no levelled reading texts with a usable licence: they take the mean of the three measured
// languages. A Japanese sentence counts about 1.6 times as many units, because particles and endings are separate.
const UNITS = {ru: 1, ja: 1.6};
const mean = (rank, factor) => {
  const found = Object.values(measured).map(levels => levels[rank]).filter(Boolean);
  return Object.fromEntries(Object.keys(KEYS).map(key => [key, [0, 1].map(end => found.reduce((sum, item) => sum + item[key][end], 0) / found.length * (['sentenceWords', 'longSentence'].includes(key) ? factor : 1))]));
};
for (const [language, factor] of Object.entries(UNITS)) measured[language] = LEVELS.map((_, rank) => ({assumed: true, ...mean(rank, factor)}));
for (const levels of Object.values(measured)) {
  levels.forEach((item, rank) => { if (!item) levels[rank] = structuredClone({...levels[rank - 1], assumed: true, texts: undefined}); });
  // A higher level never gets a tighter sentence limit than the one below it.
  for (const key of ['sentenceWords', 'longSentence', 'clauses']) levels.forEach((item, rank) => { if (rank) item[key] = item[key].map((value, end) => Math.max(value, levels[rank - 1][key][end])); });
}
// Japanese links clauses with particles that also do other work, so its count is not comparable.
for (const item of measured.ja) delete item.clauses;
const languages = Object.fromEntries(Object.entries(measured).map(([language, levels]) => [language, levels.map(item => Object.fromEntries(Object.entries(item).map(([key, value]) => [key, Array.isArray(value) ? value.map(number => round(number, KEYS[key])) : value])))]));
const lines = Object.entries(languages).map(([language, levels]) => `    "${language}": [\n${levels.map(item => `      ${JSON.stringify(item)}`).join(',\n')}\n    ]`);
fs.writeFileSync(path.join(DATA, 'level-ranges.json'), `{
  "version": ${JSON.stringify(LEVEL_CHECK_VERSION)},
  "basis": "10th to 90th percentile of texts levelled by people, A1 or N5 first; assumed marks values borrowed from other languages or levels. Built by scripts/word-levels/ranges.mjs; see docs/research/level-indicators.md.",
  "languages": {\n${lines.join(',\n')}\n  }
}\n`);
for (const [language, levels] of Object.entries(languages)) levels.forEach((item, rank) => console.log(language, LEVELS[rank], JSON.stringify(item)));
