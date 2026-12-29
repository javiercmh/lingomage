import assert from 'node:assert/strict';
import {PUBLISHED_DISTANCE, rawDistance, placeStory, distances, distanceChange, loadPublished, publishedRange, levelFit} from '../scripts/evaluation/published-distance.mjs';
import {levelPlot} from '../scripts/evaluation/level-plot.mjs';
import {LEVEL_LINES} from '../js/analysis/difficulty.js';
import {parseFrequencyList} from '../js/analysis/word-frequency.js';

const near = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-9, `${message}: ${a} is not ${b}`);
const score = (language, name) => LEVEL_LINES[language].find(line => line[0] === name)[1];

assert.deepEqual(Object.keys(PUBLISHED_DISTANCE).sort(), Object.keys(LEVEL_LINES).sort(), 'every language has its unit');
assert.ok(Object.values(PUBLISHED_DISTANCE).every(value => value > 0));

const frequency = parseFrequencyList('the a and girl dog box door sees runs opens ' + Array.from({length: 300}, (_, i) => `w${i}`).join(' '), 'en');
const text = 'The girl sees a dog and the dog runs. '.repeat(20), easy = placeStory({story: text, language: 'en', level: 'A1'}, frequency), hard = placeStory({story: text, language: 'en', level: 'C1'}, frequency);
near((easy.distance - hard.distance) * PUBLISHED_DISTANCE.en, score('en', 'C1–C2') - score('en', 'A1'), 'the same text lands lower for a higher level');
near(rawDistance({story: text, language: 'en', level: 'A1'}, frequency) / PUBLISHED_DISTANCE.en, easy.distance, 'one unit is the typical distance of a published text');
assert.equal(placeStory({story: text, language: 'en', level: 'X9'}, frequency), null, 'an unknown level has no distance');
const japanese = parseFrequencyList(Array.from({length: 300}, (_, i) => `w${i}`).join(' ') + ' 犬 家 走る', 'ja'), tale = {story: '犬が家の前を走る。'.repeat(40), language: 'ja'};
assert.ok(placeStory({...tale, level: 'N1'}, japanese)); assert.equal(placeStory({...tale, level: 'C2'}, japanese), null, 'the JLPT ends at N1');

const at = (language, level, distance, id = `${language}-${level}`) => ({id, language, level, distance});
const found = distances([at('de', 'A1', 1), at('de', 'A1', -1), at('de', 'A1', 0), at('de', 'B1', -2), at('en', 'A1', 0.4)]);
near(found.languages.de.levels.A1.error, 2 / 3, 'the error ignores the direction'); near(found.languages.de.levels.A1.bias, 0, 'opposite stories cancel in the bias');
near(found.languages.de.error, (2 / 3 + 2) / 2, 'levels count the same, however many stories they have');
near(found.error, ((2 / 3 + 2) / 2 + 0.4) / 2, 'languages count the same'); near(found.bias, (-1 + 0.4) / 2, 'the bias keeps the direction');
assert.equal(found.stories, 5);
assert.equal(distances([]), null);
near(distances([at('de', 'A1', 1), at('de', 'B1', -1)]).error, 1, 'a level that is too hard does not make up for one that is too easy');

const change = distanceChange([at('de', 'A1', -2, 'a'), at('de', 'A1', -1, 'b'), at('de', 'A1', 1, 'c'), at('de', 'A1', 9, 'only before')], [at('de', 'A1', 1, 'a'), at('de', 'A1', 1, 'a'), at('de', 'A1', 0, 'b'), at('de', 'A1', 0, 'c')]);
assert.equal(change.cases, 3, 'only shared cases count'); near(change.change, -1, 'copies are averaged'); near(change.margin, 0, 'equal changes leave no margin');
assert.equal(distanceChange([at('de', 'A1', 1, 'a')], [at('de', 'A1', 0, 'a')]).margin, null);
assert.equal(distanceChange([at('de', 'A1', 1, 'a')], [at('de', 'A1', 0, 'b')]), null);

// The saved distances: every level but Japanese C2, sorted, around the line of the level, and one unit in the mean.
const published = loadPublished();
assert.deepEqual(Object.keys(published).sort(), Object.keys(LEVEL_LINES).sort());
for (const [language, levels] of Object.entries(published)) {
  assert.deepEqual(Object.keys(levels).sort(), (language === 'ja' ? ['N1', 'N2', 'N3', 'N4', 'N5'] : ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']));
  for (const [level, values] of Object.entries(levels)) {
    assert.ok(values.length >= 15 && values.every((value, i) => !i || values[i - 1] <= value), `${language} ${level} is sorted`);
    const {low, high} = publishedRange(published, language, level), inside = values.filter(value => value >= low && value <= high).length / values.length;
    assert.ok(low < high && Math.abs(inside - 0.8) <= Math.max(0.02, 2 / values.length), `${language} ${level}: the range holds the middle 80% (${inside})`);
  }
  const {error} = distances(Object.entries(levels).flatMap(([level, values]) => values.map(value => at(language, level, value))));
  assert.ok(Math.abs(error - 1) < 0.002, `${language}: a published text is one unit off (${error}); run level-scores.mjs --write`);
}
assert.equal(publishedRange(published, 'ja', 'N1').few, true); assert.equal(publishedRange(published, 'de', 'A2').few, false);
assert.equal(publishedRange(published, 'ja', 'C2'), null); assert.equal(publishedRange(published, 'de', 'X9'), null);

// The verdict holds stories against as many published texts of the same levels.
const even = {de: {A1: Array.from({length: 101}, (_, i) => (i - 50) / 25)}}, many = distance => Array.from({length: 12}, (_, i) => at('de', 'A1', distance(i), `s${i}`));
near(publishedRange(even, 'de', 'A1').low, -1.6, 'tenth percentile');
const fits = levelFit(many(i => (i - 5.5) / 4), even); assert.deepEqual(fits.verdict, []); assert.deepEqual(fits, levelFit(many(i => (i - 5.5) / 4), even), 'the same stories always get the same figures');
assert.deepEqual(levelFit(many(() => 0), even).verdict, [], 'being closer than published texts is no fault');
assert.deepEqual(levelFit(many(() => 1), even).verdict, ['too hard'], 'inside the range one by one, but all to one side');
assert.deepEqual(levelFit(many(() => -3), even).verdict, ['too few inside', 'too far off', 'too easy']);
assert.equal(levelFit(many(() => 9).slice(0, 2), even).verdict, null, 'two stories get no verdict');

const figure = levelPlot([{name: 'model <a>, before', model: 0, filled: false, items: [at('ja', 'N1', 3.4)]}, {name: 'model a, after', model: 0, filled: true, items: [at('ja', 'N1', 1), at('ja', 'N5', -1)]}], published);
assert.equal(figure.match(/<title>/g).length, 3, 'every story is a dot'); assert.match(figure, /model &lt;a&gt;, before, N1: \+3\.4/); assert.doesNotMatch(figure, /C2/); assert.doesNotMatch(figure, /NaN|German/);
console.log('PASS distance from published texts: unit, published ranges, verdict and figure');
