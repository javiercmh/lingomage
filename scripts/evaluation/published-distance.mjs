// How far stories lie from published texts of the level they were written for, per model, language and level.
// Method, unit and limits: docs/evaluation/generation-tests/story-benchmark/README.md#distance-from-published-texts
import fs from 'node:fs';
import path from 'node:path';
import {narrationDifficulty} from '../../js/analysis/text-features.js';
import {lineOfLevel} from '../../js/analysis/difficulty.js';

// How far a published text typically lies from the line of its own level, in the language's difficulty score: the mean
// distance per level, averaged over levels. Printed by level-scores.mjs; update it whenever LEVEL_LINES changes.
export const PUBLISHED_DISTANCE = {de: 0.971, en: 1.250, es: 1.308, fr: 0.965, ja: 0.564, ru: 0.635};
const LEVELS = [['A1', 'N5'], ['A2', 'N4'], ['B1', 'N3'], ['B2', 'N2'], ['C1', 'N1'], ['C2']];
const rank = level => LEVELS.findIndex(names => names.includes(level));
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

// The score minus the line of the level: + too hard, − too easy. null when the text cannot be scored.
export function rawDistance({story, language, level}, frequency) {
  const line = lineOfLevel(language, level), score = line === null ? null : narrationDifficulty(story, language, frequency);
  return Number.isFinite(score) ? score - line : null;
}
// The same in typical distances of published texts, so that languages can be averaged and gaps between levels do not matter.
export function placeStory(item, frequency) {
  const language = item.language.slice(0, 2), distance = rawDistance(item, frequency);
  return distance === null ? null : {language, level: item.level, distance: distance / PUBLISHED_DISTANCE[language]};
}

const summary = rows => ({stories: rows.reduce((sum, row) => sum + row.stories, 0), story: mean(rows.map(row => row.story)), average: mean(rows.map(row => row.average)), lean: mean(rows.map(row => row.lean))});
// Stories are averaged within a level, levels within a language, and languages overall, so that a level with many stories
// does not outweigh the others. story is how far off a single story is, average how far off the average of a level is (the part a
// prompt can correct), lean the same with its direction.
export function distances(placed) {
  const languages = {};
  for (const [language, own] of [...Map.groupBy(placed, item => item.language)].sort((a, b) => a[0].localeCompare(b[0]))) {
    const levels = Object.fromEntries([...Map.groupBy(own, item => item.level)].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))
      .map(([level, items]) => [level, {stories: items.length, story: mean(items.map(item => Math.abs(item.distance))), average: Math.abs(mean(items.map(item => item.distance))), lean: mean(items.map(item => item.distance))}]));
    languages[language] = {levels, ...summary(Object.values(levels))};
  }
  return Object.keys(languages).length ? {languages, ...summary(Object.values(languages))} : null;
}

// Change in distance on the cases both sides wrote, copies averaged: {before, after, cases, change, margin}. margin is the
// 95% margin of the change over cases, null under three cases.
export function distanceChange(before, after) {
  const byCase = items => Map.groupBy(items, item => item.id), old = byCase(before), now = byCase(after), shared = [...old.keys()].filter(id => now.has(id));
  if (!shared.length) return null;
  const size = items => mean(items.map(item => Math.abs(item.distance))), changes = shared.map(id => size(now.get(id)) - size(old.get(id))), change = mean(changes);
  return {
    before: distances(shared.flatMap(id => old.get(id))), after: distances(shared.flatMap(id => now.get(id))), cases: shared.length, change,
    margin: shared.length < 3 ? null : 1.96 * Math.sqrt(changes.reduce((sum, value) => sum + (value - change) ** 2, 0) / (shared.length - 1) / shared.length)
  };
}

// Stories saved outside runs/, such as an experiment's: every JSON file below the folder that holds a story and its level.
export const storiesIn = folder => fs.readdirSync(folder, {recursive: true}).filter(name => name.endsWith('.json')).sort()
  .map(name => JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'))).filter(item => typeof item.story === 'string' && item.level && item.id);
