import assert from 'node:assert/strict';
import {plainMedian, weightedMedian, weighSources, TEXTS_PER_PAPER} from '../scripts/evaluation/source-weights.mjs';

const near = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-9, `${message}: ${a} is not ${b}`);
for (const values of [[3, 1, 2], [4, 1, 3, 2], [5]]) near(weightedMedian(values.map(value => [value, 0.1])), plainMedian(values), 'equal weights give the plain median');
assert.equal(weightedMedian([[1, 1], [2, 1], [9, 5]]), 9, 'weight decides, not the number of texts');

// count texts spread evenly around a middle; papers: how many exam papers they come from.
const source = (name, level, middle, count, papers) => Array.from({length: count}, (_, i) => ({level, source: name, score: middle + (count > 1 ? i / (count - 1) - 0.5 : 0), ...(papers ? {group: `${name}${i % papers}`} : {})}));
const shareOf = (found, name) => found.sources.find(cell => cell.source === name).share;

const single = weighSources(source('a', 0, 1, 9)); assert.equal(single.between, 0); near(shareOf(single, 'a'), 1, 'one source has the whole level');
const alike = weighSources([...source('a', 0, 1, 100), ...source('b', 0, 1, 10)]); assert.equal(alike.between, 0); near(shareOf(alike, 'a'), 100 / 110, 'sources that agree count by their texts');
const apart = weighSources([...source('a', 0, 0, 100), ...source('b', 0, 3, 10)]);
assert.ok(apart.between > 1); assert.ok(shareOf(apart, 'a') > 0.5 && shareOf(apart, 'a') < 0.55, 'where sources differ, ten times the texts gain little');
near(apart.items.filter(item => item.source === 'a').reduce((total, item) => total + item.weight, 0), apart.sources[0].weight, 'the texts share the weight of their source');
const papers = weighSources([...source('a', 0, 1, 30, 3), ...source('b', 0, 1, 6)]);
assert.equal(papers.sources[0].independent, 3 * TEXTS_PER_PAPER); near(shareOf(papers, 'a'), 0.5, 'many texts of three papers count as six');
assert.equal(weighSources([{level: 0, source: 'a', score: 1}, {level: 0, source: 'b', score: 1}]).items.every(item => Number.isFinite(item.weight)), true, 'identical scores leave finite weights');
console.log('PASS source weights: equal weights, large sources, differing sources and exam papers');
