import assert from 'node:assert/strict';
import {PUBLISHED_DISTANCE, rawDistance, placeStory, distances, distanceChange} from '../scripts/evaluation/published-distance.mjs';
import {LEVEL_LINES} from '../js/analysis/difficulty.js';
import {parseFrequencyList} from '../js/analysis/word-frequency.js';

const near = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-9, `${message}: ${a} is not ${b}`);
const score = (language, name) => LEVEL_LINES[language].find(line => line[0] === name)[1];

assert.deepEqual(Object.keys(PUBLISHED_DISTANCE).sort(), Object.keys(LEVEL_LINES).sort(), 'every language has its unit');
assert.ok(Object.values(PUBLISHED_DISTANCE).every(value => value > 0));

const frequency = parseFrequencyList('the a and girl dog box door sees runs opens ' + Array.from({length: 300}, (_, i) => `w${i}`).join(' '), 'en');
const text = 'The girl sees a dog and the dog runs. '.repeat(20), easy = placeStory({story: text, language: 'en', level: 'A1'}, frequency), hard = placeStory({story: text, language: 'en', level: 'C1'}, frequency);
near((easy.distance - hard.distance) * PUBLISHED_DISTANCE.en, score('en', 'C1–C2') - score('en', 'A1–A2'), 'the same text lands lower for a higher level');
near(rawDistance({story: text, language: 'en', level: 'A1'}, frequency) / PUBLISHED_DISTANCE.en, easy.distance, 'one unit is the typical distance of a published text');
assert.equal(placeStory({story: text, language: 'en', level: 'X9'}, frequency), null, 'an unknown level has no distance');

const at = (language, level, distance, id = `${language}-${level}`) => ({id, language, level, distance});
const found = distances([at('de', 'A1', 1), at('de', 'A1', -1), at('de', 'A1', 0), at('de', 'B1', -2), at('en', 'A1', 0.4)]);
near(found.languages.de.levels.A1.story, 2 / 3, 'story ignores the direction'); near(found.languages.de.levels.A1.average, 0, 'opposite stories cancel in the average of a level');
near(found.languages.de.story, (2 / 3 + 2) / 2, 'levels count the same, however many stories they have');
near(found.average, (1 + 0.4) / 2, 'languages count the same'); near(found.lean, (-1 + 0.4) / 2, 'lean keeps the direction');
assert.equal(found.stories, 5);
assert.equal(distances([]), null);
near(distances([at('de', 'A1', 1), at('de', 'B1', -1)]).average, 1, 'a level that is too hard does not make up for one that is too easy');

const change = distanceChange([at('de', 'A1', -2, 'a'), at('de', 'A1', -1, 'b'), at('de', 'A1', 1, 'c'), at('de', 'A1', 9, 'only before')], [at('de', 'A1', 1, 'a'), at('de', 'A1', 1, 'a'), at('de', 'A1', 0, 'b'), at('de', 'A1', 0, 'c')]);
assert.equal(change.cases, 3, 'only shared cases count'); near(change.change, -1, 'copies are averaged'); near(change.margin, 0, 'equal changes leave no margin');
assert.equal(distanceChange([at('de', 'A1', 1, 'a')], [at('de', 'A1', 0, 'a')]).margin, null);
assert.equal(distanceChange([at('de', 'A1', 1, 'a')], [at('de', 'A1', 0, 'b')]), null);
