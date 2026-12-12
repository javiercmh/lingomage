import assert from 'node:assert/strict';
import {benchmarkCases, currentPrompts, loadRuns, matchesCurrent, orderedPairs, scoreStories, rankOf} from '../scripts/evaluation/story-benchmark.mjs';

const cases = benchmarkCases();
assert.equal(cases.filter(item => item.input.scope === 'scene').length, 60, 'four CEFR languages (A1–C2) plus Japanese (N5–N1 and C2), two topics each');
const chapters = cases.filter(item => item.input.scope === 'chapter');
assert.equal(chapters.length, 10, 'one chapter per language at A2 or N4 and at B1 or N3');
assert.ok(chapters.every(item => item.id.endsWith('-chapter') && item.input.scopeDescription.startsWith('Chapter:')));
assert.ok(cases.every(item => rankOf(item.level) >= 0 && item.input.levelDescription && item.instructions.includes(item.level)));
const current = currentPrompts();
assert.ok(matchesCurrent({...current, cases: cases.slice(0, 12)}, current), 'added cases leave a run current');
assert.ok(!matchesCurrent({...current, plan: 'other'}, current) && !matchesCurrent({...current, cases: [{...cases[0], instructions: 'other'}]}, current), 'a changed prompt does not match');

const story = (language, level, windowZipf) => ({language, level, features: {windowZipf}});
assert.deepEqual(orderedPairs([story('de', 'A1', 5.7), story('de', 'B1', 5.5), story('de', 'C1', 5.6), story('ja', 'N1', 5), story('ru', 'A1', null), story('ru', 'C1', 5)], 'windowZipf'), {correct: 2, total: 3, c1c2: {correct: 0, total: 0}}, 'same language only; missing values left out; lower Zipf is harder');
assert.deepEqual(orderedPairs([story('de', 'B2', 5.7), story('de', 'C1', 5.5), story('de', 'C2', 5.6), story('ja', 'N1', 5.5), story('ja', 'C2', 5)], 'windowZipf'), {correct: 2, total: 2, c1c2: {correct: 1, total: 2}}, 'C1 or N1 against C2 is counted apart');

assert.equal(orderedPairs([story('de', 'A2', 5), {...story('de', 'B1', 4), scope: 'chapter'}], 'windowZipf').total, 0, 'chapters are not compared with scenes');

// Saved stories stay complete and tied to the prompts stored beside them.
for (const run of loadRuns()) {
  assert.ok(run.stories.length, `${run.dir} has stories`);
  for (const item of run.stories) {
    assert.equal(item.storyPromptHash, run.prompts.storyPromptHash, `${item.id} matches its prompts`);
    assert.ok(run.prompts.cases.some(c => c.id === item.id) && item.model && item.effort && item.title && item.story);
  }
  assert.ok(scoreStories(run.stories).every(item => item.features.wordsPerSentence > 0));
}
console.log('PASS story benchmark: fixed cases, prompt hash, level ordering and saved runs');
