// How far stories lie from published texts of the level they were written for, per model, language and level.
// Method, unit and limits: docs/evaluation/generation-tests/story-benchmark/README.md#distance-from-published-texts
import fs from 'node:fs';
import path from 'node:path';
import {narrationDifficulty} from '../../js/analysis/text-features.js';
import {lineOfLevel} from '../../js/analysis/difficulty.js';

// How far a published text typically lies from the line of its own level, in the language's difficulty score: the mean
// distance per level, averaged over levels. Printed by level-scores.mjs; update it whenever LEVEL_LINES changes.
export const PUBLISHED_DISTANCE = {de: 0.975, en: 1.255, es: 1.314, fr: 0.969, ja: 0.696, ru: 0.635};
// Every published text's distance from its line, per language and level, sorted. Written by level-scores.mjs --write.
export const loadPublished = () => JSON.parse(fs.readFileSync(new URL('./published-distances.json', import.meta.url), 'utf8')).languages;
const LEVELS = [['A1', 'N5'], ['A2', 'N4'], ['B1', 'N3'], ['B2', 'N2'], ['C1', 'N1'], ['C2']];
const rank = level => LEVELS.findIndex(names => names.includes(level));
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

// The score minus the line of the level: + too hard, − too easy. null when the text cannot be scored, and for Japanese C2:
// the JLPT ends at N1, so no published text has that level. The app's own C2 (level-ranges.json) is an assumption.
export function rawDistance({story, language, level}, frequency) {
  const line = language.startsWith('ja') && level === 'C2' ? null : lineOfLevel(language, level), score = line === null ? null : narrationDifficulty(story, language, frequency);
  return Number.isFinite(score) ? score - line : null;
}
// The same in typical distances of published texts, so that languages can be averaged and gaps between levels do not matter.
export function placeStory(item, frequency) {
  const language = item.language.slice(0, 2), distance = rawDistance(item, frequency);
  return distance === null ? null : {language, level: item.level, distance: distance / PUBLISHED_DISTANCE[language]};
}

const summary = rows => ({stories: rows.reduce((sum, row) => sum + row.stories, 0), error: mean(rows.map(row => row.error)), bias: mean(rows.map(row => row.bias))});
// Stories are averaged within a level, levels within a language, and languages overall, so that a level with many stories
// does not outweigh the others. error is the mean absolute error, bias the mean signed one (+ too hard, − too easy).
export function distances(placed) {
  const languages = {};
  for (const [language, own] of [...Map.groupBy(placed, item => item.language)].sort((a, b) => a[0].localeCompare(b[0]))) {
    const levels = Object.fromEntries([...Map.groupBy(own, item => item.level)].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))
      .map(([level, items]) => [level, {stories: items.length, error: mean(items.map(item => Math.abs(item.distance))), bias: mean(items.map(item => item.distance))}]));
    languages[language] = {levels, ...summary(Object.values(levels))};
  }
  return Object.keys(languages).length ? {languages, ...summary(Object.values(languages))} : null;
}

// The published range of a level: the middle 80% of its published texts, a reference interval as in laboratory medicine.
// Reasons and sources: docs/research/level-fit-measure.md. null for a level without published texts.
export const RANGE_SHARE = 0.8, FEW_TEXTS = 40, FEWEST_STORIES = 3;
const quantile = (sorted, share) => { const at = share * (sorted.length - 1), low = Math.floor(at); return sorted[low] + (sorted[Math.ceil(at)] - sorted[low]) * (at - low); };
export function publishedRange(published, language, level) {
  const texts = published[language]?.[level];
  return texts ? {texts, low: quantile(texts, (1 - RANGE_SHARE) / 2), high: quantile(texts, (1 + RANGE_SHARE) / 2), few: texts.length < FEW_TEXTS} : null;
}
const insideCount = (items, ranges) => items.filter(({distance}, index) => distance >= ranges[index].low && distance <= ranges[index].high).length;

// What as many published texts of the same languages and levels would get: the middle 95% of DRAWS random draws, always the same ones.
const DRAWS = 2000;
export function levelFit(placed, published) {
  const ranges = placed.map(item => publishedRange(published, item.language, item.level)), found = distances(placed);
  let seed = 1;
  const random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  const draws = Array.from({length: DRAWS}, () => {
    const items = placed.map(({language, level}, index) => ({language, level, distance: ranges[index].texts[Math.floor(random() * ranges[index].texts.length)]})), {error, bias} = distances(items);
    return {inside: insideCount(items, ranges), error, bias};
  });
  const expected = Object.fromEntries(['inside', 'error', 'bias'].map(key => { const sorted = draws.map(draw => draw[key]).sort((a, b) => a - b); return [key, [quantile(sorted, 0.025), quantile(sorted, 0.975)]]; }));
  const fit = {stories: placed.length, inside: insideCount(placed, ranges), error: found.error, bias: found.bias, expected};
  return {...fit, verdict: placed.length < FEWEST_STORIES ? null : verdictOf(fit)};
}
// Falling below the usual error is no fault. An empty list means that no misfit was found, which is no proof of a fit.
const verdictOf = ({inside, error, bias, expected}) => [
  inside < expected.inside[0] && 'too few inside', error > expected.error[1] && 'too far off',
  bias > expected.bias[1] ? 'too hard' : bias < expected.bias[0] && 'too easy'
].filter(Boolean);

// Change in distance on the cases both sides wrote, copies averaged: {before, after, cases, change, margin}. margin is the
// 95% margin of the change over cases, null under three cases.
export function distanceChange(before, after) {
  const byCase = items => Map.groupBy(items, item => item.id), old = byCase(before), now = byCase(after), shared = [...old.keys()].filter(id => now.has(id));
  if (!shared.length) return null;
  const size = items => mean(items.map(item => Math.abs(item.distance))), changes = shared.map(id => size(now.get(id)) - size(old.get(id))), change = mean(changes);
  return {
    before: shared.flatMap(id => old.get(id)), after: shared.flatMap(id => now.get(id)), cases: shared.length, change,
    margin: shared.length < 3 ? null : 1.96 * Math.sqrt(changes.reduce((sum, value) => sum + (value - change) ** 2, 0) / (shared.length - 1) / shared.length)
  };
}

// Stories saved outside runs/, such as an experiment's: every JSON file below the folder that holds a story and its level.
export const storiesIn = folder => fs.readdirSync(folder, {recursive: true}).filter(name => name.endsWith('.json')).sort()
  .map(name => JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'))).filter(item => typeof item.story === 'string' && item.level && item.id);
