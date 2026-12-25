// The texts that people gave a level, read the same way for the ranges (ranges.mjs) and for comparing measures
// (scripts/evaluation/level-measures.mjs). They are downloaded into a local folder and never committed.
// Japanese needs <folder>/ja.json, which japanese-readers.py collects first, and French needs <folder>/fr-exams.json
// from french-texts.py.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseFrequencyList} from '../../js/analysis/word-frequency.js';
import {parseWordLevels} from '../../js/analysis/word-levels.js';

export const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data');
export const CEFR = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], JLPT = ['N5', 'N4', 'N3', 'N2', 'N1'];
const SETS = {de: ['elg_cefr_de/elg-cefr-de'], en: ['elg_cefr_en/elg-cefr-en', 'cambridge_exams_en/cambridge_exams'], es: ['kwiqiz_es/kwiziq-es', 'hablacultura_es/hablacultura'], fr: ['kwiqiz_fr/kwiziq-fr']};
// Free graded reading texts of lingua.com (copyrighted: only numbers measured on them are kept). Kwiziq has few French
// texts at A1 and A2.
const LINGUA = 'https://lingua.com/french/reading/';
// Textbook fragments of 15 to 30 words for non-commercial research, pinned; levels are 1 (A1) to 6 (C2).
const RUSSIAN = 'https://raw.githubusercontent.com/Digital-Pushkin-Lab/RU-CEFR-Short/d3db59bbf168d24e33f8d5405e335db8b994aa43/ru_cefr_short.csv', BUNDLE = 5;

// Reading passages of Instituto Cervantes exams (CC BY-NC-SA 4.0). Longer texts only: the shorter ones are notices,
// headlines and answers to match. Versions for schools are left out, because their levels overlap.
const CERVANTES = 'https://zenodo.org/api/records/15790139/files/ic-uned-rc-es-without-images-without-keys.json/content', PASSAGE_WORDS = 80;
// Empirical mapping of additional Japanese graded readers (from published-readers.py) onto JLPT N4 to N1.
const EXTRA_JA_LEVELS = {
  'sakura A': 'N4', 'sakura B': 'N3',
  'sakura D': 'N2', 'sakura E': 'N2',
  'sakura F': 'N1', 'sakura G': 'N1', 'sakura H': 'N1',
  'tadoku-info L4': 'N1',
};

export function loadLists(language) {
  const read = folder => fs.readFileSync(path.join(DATA, folder, `${language}.txt`), 'utf8'), frequency = parseFrequencyList(read('word-frequency'), language);
  return {frequency, words: parseWordLevels({levels: read('word-levels'), forms: read('word-forms'), frequency}, language)};
}

// Line breaks matter: speech can open with a dash at the start of a line, and a heading is no part of the next sentence.
// A line that goes on in lower case continues the one before. Kwiziq breaks its lines by sense, so there only a blank
// line ends a paragraph.
const paragraphsOf = (text, set) => text.trim().split(/\n\s*\n/).map(part => set.startsWith('kwiqiz') ? part.replace(/\s+/g, ' ') : part.replace(/[^\S\n]+/g, ' ').replace(/\s*\n\s*(?=[\p{Ll},;])/gu, ' ')).join('\n');

async function local(file, url) {
  if (!fs.existsSync(file)) {
    const reply = await fetch(url);
    if (!reply.ok) throw Error(`${url}: ${reply.status}`);
    fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file, await reply.text());
  }
  return fs.readFileSync(file, 'utf8');
}

const entities = text => text.replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(code)).replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
async function linguaTexts(folder) {
  const file = path.join(folder, 'lingua-fr.json');
  if (!fs.existsSync(file)) {
    const fetched = async url => { const reply = await fetch(url, {headers: {'User-Agent': 'Mozilla/5.0'}}); if (!reply.ok) throw Error(`${url}: ${reply.status}`); return reply.text(); };
    const cards = [...(await fetched(LINGUA)).matchAll(/<a[^>]+href="([^"]+)"[^>]*>(?:(?!<\/a>).)*?lg-card__level">([ABC][12])</gs)];
    const texts = [];
    for (const [, href, level] of cards) {
      const body = (await fetched(new URL(href, LINGUA).href)).match(/class="lg-read__meta">.*?<\/div>(.*?)<div class="player-box/s)?.[1] || '';
      const text = [...body.matchAll(/<p[^>]*>(.*?)<\/p>/gs)].map(match => entities(match[1])).filter(Boolean).join('\n');
      if (text) texts.push({level, text});
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    fs.writeFileSync(file, JSON.stringify(texts));
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// [{language, source, rank, text, names?, group?}], rank 0 for A1 or N5. Texts of one group come from the same exam.
export async function levelledTexts(folder) {
  const texts = [], japanese = path.join(folder, 'ja.json');
  if (!fs.existsSync(japanese)) throw Error(`Missing ${japanese}: run scripts/word-levels/japanese-readers.py first.`);
  for (const {level, text} of JSON.parse(fs.readFileSync(japanese, 'utf8'))) texts.push({language: 'ja', source: 'readers', rank: JLPT.indexOf(level), text});
  const readersFile = path.join(path.dirname(folder), 'readers.json');
  if (fs.existsSync(readersFile)) {
    for (const {language, source, level, text} of JSON.parse(fs.readFileSync(readersFile, 'utf8'))) {
      const mapped = language === 'ja' ? EXTRA_JA_LEVELS[`${source} ${level}`] : null;
      if (mapped) texts.push({language: 'ja', source, rank: JLPT.indexOf(mapped), text});
      // French stories with one CEFR level; those marked A1-A2 and the children's storybooks have none.
      if (language === 'fr' && source === 'easyreaders' && CEFR.includes(level)) texts.push({language, source, rank: CEFR.indexOf(level), text});
    }
  }
  for (const [language, sets] of Object.entries(SETS)) {
    const seen = new Set();
    for (const set of sets) {
      const [name, data] = set.split('/');
      for (const item of JSON.parse(await local(path.join(folder, `${data}.json`), `https://huggingface.co/datasets/UniversalCEFR/${name}/resolve/main/${data}.json`))) {
        const rank = CEFR.indexOf(String(item.cefr_level || '').slice(0, 2)), text = paragraphsOf(String(item.text), set), key = text.replace(/\s+/g, ' ');
        if (rank < 0 || seen.has(key)) continue;
        seen.add(key); texts.push({language, source: data, rank, text});
      }
    }
  }
  for (const {level, text} of await linguaTexts(folder)) texts.push({language: 'fr', source: 'lingua', rank: CEFR.indexOf(level), text});
  const frenchExams = path.join(folder, 'fr-exams.json');
  if (!fs.existsSync(frenchExams)) throw Error(`Missing ${frenchExams}: run scripts/word-levels/french-texts.py first.`);
  for (const {level, text, group} of JSON.parse(fs.readFileSync(frenchExams, 'utf8'))) texts.push({language: 'fr', source: 'delf-exams', rank: CEFR.indexOf(level), text, group});
  const passages = new Set();
  for (const {level, examId, exercises} of JSON.parse(await local(path.join(folder, 'ic-uned-rc-es.json'), CERVANTES)).exams) {
    const rank = CEFR.indexOf(level);
    if (rank >= 0) for (const {type, exercise} of exercises) for (const passage of type === 'multiple-choice' ? [exercise.text] : type === 'matching' ? (exercise.set1 || []).map(item => item.text) : []) {
      const text = paragraphsOf(String(passage || ''), 'cervantes'), key = text.replace(/[^\p{L}]+/gu, '').slice(0, 150);
      if (text.split(/\s+/).length < PASSAGE_WORDS || passages.has(key)) continue;
      passages.add(key); texts.push({language: 'es', source: 'cervantes-exams', rank, text, group: examId});
    }
  }
  // Russian fragments are too short to measure alone, so five neighbours of a level make one text of about 120 words;
  // the file is already in random order. They come without a list of names: a capital inside a sentence marks one.
  const russianNames = text => [...text.matchAll(/(?<=[\p{Ll}\d,;:] [«"]?)\p{Lu}[\p{L}-]+/gu)].map(match => match[0]);
  const fragments = CEFR.map(() => new Set());
  for (const [, quoted, plain, level] of (await local(path.join(folder, 'ru-cefr-short.csv'), RUSSIAN)).matchAll(/^(?:"((?:[^"]|"")*)"|([^",\n]*)),([1-6])\r?$/gm)) fragments[level - 1].add((quoted?.replaceAll('""', '"') ?? plain).trim());
  fragments.forEach((set, rank) => {
    const list = [...set];
    for (let start = 0; start + BUNDLE <= list.length; start += BUNDLE) {
      const text = list.slice(start, start + BUNDLE).join('\n');
      texts.push({language: 'ru', source: 'ru-cefr-short', rank, text, names: russianNames(text)});
    }
  });
  // Whole human-graded Russian texts (MSU Media Library A1-B2 and SPbGU TRKI exams B2-C2), collected by russian-texts.py.
  const russianWhole = path.join(folder, 'ru.json');
  if (fs.existsSync(russianWhole)) {
    for (const {level, source, text} of JSON.parse(fs.readFileSync(russianWhole, 'utf8'))) {
      const rank = CEFR.indexOf(level);
      if (rank >= 0) texts.push({language: 'ru', source, rank, text, names: russianNames(text)});
    }
  }
  return texts;
}
