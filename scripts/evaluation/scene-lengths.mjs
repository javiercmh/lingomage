// How long published texts for beginners are, and how many Japanese characters stand for one word: the measurements behind
// the scene lengths of A1, A2, N5 and N4 (docs/research/level-guided-generation.md, "Beginner scene lengths").
// Reads .reference-texts/, which Git ignores. Prints numbers only.
import fs from 'node:fs';
import {wordCount} from '../../js/tracking/reading-exposure.js';

const ROOT = new URL('../../.reference-texts/', import.meta.url), read = file => fs.readFileSync(new URL(file, ROOT), 'utf8'), json = file => JSON.parse(read(file));
const quantile = (values, share) => { const sorted = [...values].sort((a, b) => a - b), at = (sorted.length - 1) * share, low = Math.floor(at); return sorted[low] + ((sorted[low + 1] ?? sorted[low]) - sorted[low]) * (at - low); };
const median = values => quantile(values, 0.5), characters = text => text.replace(/\s/g, '').length;

// Left out: ELG (cut to a fixed size), HablaCultura (single paragraphs), RuAdapt (fragments bundled by our own script).
const LEVELLED = {'cambridge_exams': 'en', 'kwiziq-es': 'es', 'kwiziq-fr': 'fr', 'lingua-fr': 'fr', 'fr-exams': 'fr', ja: 'ja', ru: 'ru'};
const texts = [
  ...Object.entries(LEVELLED).flatMap(([file, language]) => json(`levelled/${file}.json`).map(item => ({language, source: item.source || item.source_name || file, level: item.cefr_level || item.level, text: item.text}))),
  ...json('open-readers/extracted.json'),
  ...json('readers.json').filter(item => item.source !== 'ruadapt'),
  ...json('levelled/ic-uned-rc-es.json').exams.flatMap(exam => exam.exercises.map(({exercise}) => ({language: 'es', source: 'cervantes-exams', level: exam.level, text: typeof exercise.text === 'string' ? exercise.text : ''}))).filter(item => wordCount(item.text, 'es') >= 80)
];
const groups = new Map(), seen = new Set();
for (const {language, source, level, text} of texts) {
  const band = {A1: 'A1', N5: 'N5', A2: 'A2', N4: 'N4'}[level], key = language + text.replace(/\s/g, '').slice(0, 200);
  if (!band || !text || (language === 'ja') !== band.startsWith('N') || seen.has(key)) continue;
  seen.add(key);
  const name = `${band} ${language} ${source}`;
  groups.set(name, [...(groups.get(name) || []), language === 'ja' ? characters(text) : wordCount(text, language)]);
}
for (const band of ['A1', 'A2', 'N5', 'N4']) {
  const rows = [...groups].filter(([name]) => name.startsWith(band)).map(([name, sizes]) => ({source: name.slice(3), texts: sizes.length, p10: Math.round(quantile(sizes, 0.1)), median: Math.round(median(sizes)), p90: Math.round(quantile(sizes, 0.9))})).sort((a, b) => a.median - b.median);
  console.log(`\n${band} (${band.startsWith('N') ? 'characters' : 'words'}): median of ${rows.length} source medians ${median(rows.map(row => row.median))}`);
  console.table(rows);
}

// The same children's stories in six languages (Global Storybooks).
const plain = html => html.replace(/<br\s*\/?>/gi, '\n').replace(/<rt>.*?<\/rt>/gs, '').replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(code)).replace(/&nbsp;/g, ' ').replace(/&[a-z]+;/g, "'");
const story = (language, file) => {
  const url = new URL(`${language === 'fr' ? 'fr/storybooks' : `open-readers/globalstorybooks/${language}`}/${file}`, ROOT);
  return fs.existsSync(url) ? [...fs.readFileSync(url, 'utf8').matchAll(/level\d-txt def"><h3>([\s\S]*?)<\/h3>/g)].map(match => plain(match[1])).join('\n') : '';
};
const others = ['de', 'en', 'es', 'fr', 'ru'], ratios = [];
for (const file of fs.readdirSync(new URL('open-readers/globalstorybooks/ja/', ROOT))) {
  const japanese = characters(story('ja', file)), words = others.map(language => wordCount(story(language, file), language));
  if (japanese && words.every(Boolean)) ratios.push(japanese / (words.reduce((sum, count) => sum + count, 0) / words.length));
}
console.log(`\nJapanese characters per word: median ${median(ratios).toFixed(2)}, middle half ${quantile(ratios, 0.25).toFixed(2)} to ${quantile(ratios, 0.75).toFixed(2)}, ${ratios.length} stories in all six languages`);
