import assert from 'node:assert/strict';
import {causalStructure, episodeStructure, emotionalRange, sameness} from '../scripts/evaluation/judge-measures.mjs';

// C10: event 3 has no link, and only 1, 2 and 4 lie on a path from the first event to the last.
const events = [{n: 1, dependsOn: []}, {n: 2, dependsOn: [1]}, {n: 3, dependsOn: []}, {n: 4, dependsOn: [2]}];
assert.deepEqual(causalStructure(events), {events: 4, linked: 2 / 3, chain: 3 / 4, isolated: 1});
// Links to itself, to a later event, to an unknown one or twice are ignored.
assert.deepEqual(causalStructure([{n: 1, dependsOn: [2]}, {n: 2, dependsOn: [2, 9]}]), {events: 2, linked: 0, chain: 0, isolated: 2});
assert.deepEqual(causalStructure([{n: 'E1'}, {n: 'E2', dependsOn: ['E1', 'E1']}]), {events: 2, linked: 1, chain: 1, isolated: 0});
assert.deepEqual(causalStructure([]), {events: 0, linked: null, chain: null, isolated: 0});

const there = {present: true}, gone = {present: false};
assert.deepEqual(episodeStructure({goal: there, attempt: there, outcome: there, setting: gone}), {present: 3, complete: true});
assert.deepEqual(episodeStructure({goal: there, attempt: gone, outcome: there}), {present: 2, complete: false});

assert.deepEqual(emotionalRange([[{feeling: 'Glad', valence: 'positive'}, {feeling: 'glad', valence: 'positive'}], [{feeling: 'worried', valence: 'negative'}], [{feeling: 'torn', valence: 'mixed'}], []]),
  {stories: 4, feelings: 4, distinct: 3, negative: 1 / 4, negativeOrMixed: 2 / 4});

assert.deepEqual(sameness([{turn: 'choice', ending: 'stays in the moment'}, {turn: 'Choice', ending: 'open question'}, {turn: 'discovery'}], ['turn', 'ending', 'object']),
  {turn: {stories: 3, shared: 2, distinct: 2}, ending: {stories: 2, shared: 1, distinct: 2}, object: {stories: 0, shared: 0, distinct: 0}});
console.log('judge measures passed');
