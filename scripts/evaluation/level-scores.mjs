// LEVEL_LINES of js/analysis/difficulty.js: the middle narrationDifficulty of the texts that people gave each level, with
// the sources of a level balanced (source-weights.mjs).
//   node scripts/evaluation/level-scores.mjs [.reference-texts/levelled] [--write] [--sources]
// --write saves every published text's distance from its line in published-distances.json (numbers only, no text).
// --sources prints each source's share of a level, by number of texts → as weighted.
// Uses the same texts as scripts/word-levels/ranges.mjs, which says how to get them. Also prints how often three texts
// that did not set the lines land nearest to their own, and where the app's benchmark stories and published graded
// stories (readers.json, when present) land.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {narrationDifficulty} from '../../js/analysis/text-features.js';
import {rawDistance, distances, loadPublished, PUBLISHED_DISTANCE} from './published-distance.mjs';
import {plainMedian as median, weightedMedian, weighSources} from './source-weights.mjs';
import {CEFR, JLPT, levelledTexts, loadLists} from '../word-levels/levelled-texts.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const folder = path.resolve(process.argv.slice(2).find(item => !item.startsWith('--')) || path.join(root, '.reference-texts/levelled'));
const runs = path.join(root, 'docs/evaluation/generation-tests/story-benchmark/runs'), SINCE = '2026-12-12', MIN_WORDS = 40, MAX_LETTERS = 20000;
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const lists = {}, score = (text, language) => text.split(/\s+/).length < MIN_WORDS && language !== 'ja' ? null : narrationDifficulty(text.slice(0, MAX_LETTERS), language, (lists[language] ??= loadLists(language)).frequency);

const texts = [], places = [];
for (const {language, rank, text, source, group} of await levelledTexts(folder)) {
  const value = score(text, language);
  if (value === null) continue;
  texts.push({language, level: rank, score: value, source, group});
  const item = {language, level: (language === 'ja' ? JLPT : CEFR)[rank] || 'C2'}, distance = rawDistance({...item, story: text.slice(0, MAX_LETTERS)}, lists[language].frequency);
  if (distance !== null) places.push({...item, distance});
}
// Every level has its own line, however close to the next, where its texts lie. Only neighbors in the wrong order, the
// higher level easier than the lower one, share the middle of their texts: the order of the levels is known, so such a
// reversal is chance or a difference between sources (pool adjacent violators, as in isotonic regression).
const middleOf = (items, levels) => weightedMedian(items.filter(item => levels.includes(item.level)).map(item => [item.score, item.weight]));
function linesOf(items, groups = [...new Set(items.map(item => item.level))].sort().map(level => [level])) {
  const lines = groups.map(levels => ({levels, score: middleOf(items, levels)}));
  const at = lines.findIndex((line, index) => index && line.score <= lines[index - 1].score);
  return at < 0 ? lines : linesOf(items, [...groups.slice(0, at - 1), [...groups[at - 1], ...groups[at]], ...groups.slice(at + 1)]);
}
const nearest = (lines, value) => lines.reduce((best, line, index) => Math.abs(line.score - value) < Math.abs(lines[best].score - value) ? index : best, 0);
// Japanese has no published C2 texts, so the line of N1 stands for both; the app shows Japanese C2 as N1+.
const nameOf = (line, language) => { const own = language === 'ja' ? JLPT : CEFR, last = own[line.levels.at(-1)] === 'N1' ? 'N1+' : own[line.levels.at(-1)], first = own[line.levels[0]]; return first === last ? first : `${first}–${last}`; };
let seed = 1;
const random = () => (seed = seed * 48271 % 2147483647) / 2147483647, shuffled = values => values.map(value => [random(), value]).sort((a, b) => a[0] - b[0]).map(pair => pair[1]);

const fixed = {};
for (const language of [...new Set(texts.map(text => text.language))].sort()) {
  const own = texts.filter(text => text.language === language), weighed = weighSources(own), lines = fixed[language] = linesOf(weighed.items), groups = lines.map(line => line.levels);
  let right = 0, near = 0, total = 0;
  // Half of each level sets the lines, the other half is judged, fifty times over.
  for (let round = 0; round < 50; round++) {
    const halves = groups.flat().map(level => shuffled(own.filter(text => text.level === level)));
    const setting = weighSources(halves.flatMap(list => list.slice(0, Math.ceil(list.length / 2)))).items, judged = halves.map(list => list.slice(Math.ceil(list.length / 2)));
    const half = groups.map(levels => ({levels, score: middleOf(setting, levels)}));
    judged.forEach((pool, place) => { const level = groups.flat()[place]; for (let draw = 0; draw < 40; draw++) {
      const found = nearest(half, mean(Array.from({length: 3}, () => pool[Math.floor(random() * pool.length)].score))), group = groups.findIndex(levels => levels.includes(level));
      total++; if (found === group) right++; if (Math.abs(found - group) <= 1) near++;
    } });
  }
  console.log(`${language}: [${lines.map(line => `['${nameOf(line, language)}', ${line.score.toFixed(3)}]`).join(', ')}]  (${own.length} texts; three unseen ones: ${Math.round(right / total * 100)}% nearest to their own line, ${Math.round(near / total * 100)}% within one)`);
  const shared = Map.groupBy(weighed.sources, cell => cell.level), percent = value => Math.round(value * 100);
  if (process.argv.includes('--sources')) for (const [level, cells] of [...shared].sort((a, b) => a[0] - b[0])) if (cells.length > 1) console.log(`  ${(language === 'ja' ? JLPT : CEFR)[level]}: ${cells.map(cell => `${cell.source} ${cell.texts.length} texts, ${percent(cell.plainShare)} → ${percent(cell.share)}%`).join('; ')}`);
  console.log(`  sources of a level differ by ${weighed.between.toFixed(2)}`);
}

// PUBLISHED_DISTANCE of js/analysis/difficulty.js, and the distances behind it in that unit: what stories are held against.
const raw = distances(places), spread = Object.fromEntries(Object.entries(raw.languages).map(([language, found]) => [language, found.error]));
console.log(`\nPUBLISHED_DISTANCE: {${Object.entries(spread).map(([language, value]) => `${language}: ${value.toFixed(3)}`).join(', ')}}`);
if (Object.entries(spread).some(([language, value]) => value.toFixed(3) !== PUBLISHED_DISTANCE[language]?.toFixed(3))) console.log('PUBLISHED_DISTANCE in js/analysis/difficulty.js is out of date.');
const saved = {};
for (const {language, level, distance} of places) ((saved[language] ??= {})[level] ??= []).push(Number((distance / spread[language]).toFixed(3)));
for (const levels of Object.values(saved)) for (const values of Object.values(levels)) values.sort((a, b) => a - b);
if (process.argv.includes('--write')) {
  const note = 'Distance of every published text from the line of its level, in units of PUBLISHED_DISTANCE. Built by scripts/evaluation/level-scores.mjs --write; see docs/research/level-fit-measure.md.';
  const body = Object.entries(saved).sort().map(([language, levels]) => `    "${language}": {\n${Object.entries(levels).sort().map(([level, values]) => `      "${level}": ${JSON.stringify(values)}`).join(',\n')}\n    }`).join(',\n');
  fs.writeFileSync(path.join(root, 'scripts/evaluation/published-distances.json'), `{\n  "note": ${JSON.stringify(note)},\n  "languages": {\n${body}\n  }\n}\n`);
} else {
  const kept = loadPublished();
  if (Object.entries(saved).some(([language, levels]) => Object.entries(levels).some(([level, values]) => JSON.stringify(values) !== JSON.stringify(kept[language]?.[level])))) console.log('published-distances.json is out of date: run again with --write.');
}

const placed = (title, items) => {
  console.log(`\n${title}: median score, nearest line`);
  for (const language of Object.keys(fixed)) {
    const groups = Map.groupBy(items.filter(item => item.language === language), item => item.level);
    if (groups.size) console.log(`${language}: ${[...groups].sort((a, b) => a[0].localeCompare(b[0])).map(([level, list]) => { const value = median(list.map(item => item.score)); return `${level} ${value.toFixed(2)} → ${nameOf(fixed[language][nearest(fixed[language], value)], language)} (${list.length})`; }).join(', ')}`);
  }
};
const stories = [];
for (const run of fs.readdirSync(runs).filter(name => name >= SINCE)) for (const file of fs.readdirSync(path.join(runs, run), {recursive: true}).filter(name => name.endsWith('.json'))) {
  const item = JSON.parse(fs.readFileSync(path.join(runs, run, file), 'utf8')), language = item.language?.slice(0, 2);
  if (typeof item.story !== 'string' || !item.level || /-(parcel|tree)$/.test(item.id || '')) continue;
  const value = score(item.story, language);
  if (value !== null) stories.push({language, level: item.level, model: item.model, score: value});
}
for (const model of new Set(stories.map(story => story.model))) placed(`Benchmark stories, ${model}`, stories.filter(story => story.model === model));
const readers = path.join(folder, '../readers.json');
if (fs.existsSync(readers)) placed('Published graded stories', JSON.parse(fs.readFileSync(readers, 'utf8')).filter(item => fixed[item.language]).map(item => ({language: item.language, level: `${item.source} ${item.level}`, score: score(item.text, item.language)})).filter(item => item.score !== null));
