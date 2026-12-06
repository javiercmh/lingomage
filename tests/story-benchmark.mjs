import assert from 'node:assert/strict';
import {benchmarkCases, currentPrompts, loadRuns, orderedPairs, scoreStories, rankOf} from '../scripts/evaluation/story-benchmark.mjs';

const cases = benchmarkCases();
assert.equal(cases.length, 12, 'four languages at three levels');
assert.ok(cases.every(item => rankOf(item.level) !== undefined && item.input.levelDescription && item.instructions.includes(item.level)));
assert.equal(currentPrompts().storyPromptHash, currentPrompts().storyPromptHash);

const story = (language, level, windowZipf) => ({language, level, features: {windowZipf}});
assert.deepEqual(orderedPairs([story('de', 'A1', 5.7), story('de', 'B1', 5.5), story('de', 'C1', 5.6), story('ja', 'N1', 5), story('ru', 'A1', null), story('ru', 'C1', 5)], 'windowZipf'), {correct: 2, total: 3}, 'same language only; missing values left out; lower Zipf is harder');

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
