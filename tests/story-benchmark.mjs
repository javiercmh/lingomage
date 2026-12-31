import assert from 'node:assert/strict';
import path from 'node:path';
import {styleMeasures, recycling, pooledRecycling, median, repetition, peopleOf} from '../scripts/evaluation/story-style.mjs';
import {spokenLines, dialogueCounts, pooledDialogue} from '../scripts/evaluation/dialogue.mjs';
import {parseFrequencyList} from '../js/analysis/word-frequency.js';
import {parseWordLevels} from '../js/analysis/word-levels.js';
import {DEFAULT_LOCALES} from '../js/core/locales.js';
import {RUNS, BASELINES, BASELINE_FORMAT, baselineCases, currentBaseline, SETS, setOf, topicOf, fileOf, benchmarkCases, currentPrompts, loadRuns, matchesCurrent, orderedPairs, scoreStories, rankOf, spread, readerLevel, styleTable, loadReference, loadReaders} from '../scripts/evaluation/story-benchmark.mjs';

const cases = benchmarkCases();
assert.deepEqual(SETS.map(set => cases.filter(item => setOf(item) === set).length), [252, 72, 216], 'six languages at six levels, with seven validation topics, two stress and six test topics');
assert.equal(new Set(cases.map(item => item.id)).size, cases.length);
assert.deepEqual(['de-A1', 'es-B1-letter', 'ja-N5-bus', 'ja-N4-chapter', 'ru-C2-parcel'].map(id => [setOf({id}), topicOf({id})]), [['validation', 'tickets'], ['validation', 'letter'], ['test', 'bus'], ['validation', 'chapter'], ['stress', 'parcel']]);
assert.deepEqual([fileOf('de-A1'), fileOf('de-A1', 2)], ['de-A1.json', 'de-A1.2.json'], 'a second copy never replaces the first');
assert.ok(cases.every(item => item.input.scope === 'scene' && item.input.scopeDescription.startsWith('Scene: one place')));
assert.ok(cases.every(item => rankOf(item.level) >= 0 && item.input.levelDescription && (item.method ? !item.instructions && item.draft && item.languageEdit && !item.plan.includes('story holds the facts') : item.instructions.includes(item.level))));
assert.deepEqual([...new Set(cases.filter(item => item.method).map(item => item.level))].sort(), ['A1', 'A2', 'B1', 'N3', 'N4', 'N5']);
const current = currentPrompts();
for (const item of cases) assert.ok(item.input.languageCode === DEFAULT_LOCALES[item.language] && [item.plan, item.languageEdit || item.instructions, ...item.polish].every(text => text.includes(`Write for the locale ${item.input.languageCode}.`)), `${item.id} asks for the default region in every step`);
assert.ok(matchesCurrent({...current, cases: cases.slice(0, 12)}, current), 'added cases leave a run current');
assert.ok(!matchesCurrent({...current, plan: 'other'}, current) && !matchesCurrent({...current, cases: [{...cases[0], draft: 'other'}]}, current), 'a changed prompt does not match');
assert.ok(matchesCurrent({...current, cases: [cases[0], {id: 'de-A2-chapter', input: {scope: 'chapter'}}]}, current), 'a retired chapter of several scenes does not make a run outdated');

// The one-prompt control: one per case, with the same id, and nothing in the request but language, level and topic.
{
  const controls = baselineCases();
  assert.deepEqual(controls.map(item => item.id), cases.map(item => item.id), 'every case, same ids');
  for (const item of controls) {
    const scene = cases.find(other => other.id === item.id);
    assert.equal(item.request, `Write a story for a learner of ${scene.input.language} at ${item.level.startsWith('N') ? 'JLPT' : 'CEFR'} level ${item.level}. Topic: ${scene.input.topic}`);
    assert.equal(item.instructions, BASELINE_FORMAT);
  }
  assert.ok(!/level|simple|learner|vocabulary|sentence/i.test(BASELINE_FORMAT), 'the format asks nothing about difficulty');
  assert.notEqual(currentBaseline().storyPromptHash, current.storyPromptHash);
  assert.ok(path.relative(RUNS, BASELINES).startsWith('..'), 'control stories live outside runs/, so they never join or replace pipeline stories');
  assert.ok(loadRuns().every(run => run.stories.every(item => item.method !== 'one-prompt')));
}

const story = (language, level, windowZipf) => ({language, level, features: {windowZipf}});
assert.deepEqual(orderedPairs([story('de', 'A1', 5.7), story('de', 'B1', 5.5), story('de', 'C1', 5.6), story('ja', 'N1', 5), story('ru', 'A1', null), story('ru', 'C1', 5)], 'windowZipf'), {correct: 2, total: 3, c1c2: {correct: 0, total: 0}}, 'same language only; missing values left out; lower Zipf is harder');
assert.deepEqual(orderedPairs([story('de', 'B2', 5.7), story('de', 'C1', 5.5), story('de', 'C2', 5.6), story('ja', 'N1', 5.5), story('ja', 'C2', 5)], 'windowZipf'), {correct: 2, total: 2, c1c2: {correct: 1, total: 2}}, 'C1 or N1 against C2 is counted apart');

assert.equal(orderedPairs([story('de', 'A2', 5), {...story('de', 'B1', 4), scope: 'chapter'}], 'windowZipf').total, 0, 'saved chapters of several scenes are not compared with scenes');

// Style measures: speech apart from narration, neighbouring sentences that share a content word, what repeats between stories.
{
  const frequency = parseFrequencyList(`the a and but because ${'\n'.repeat(400)}box door girl dog`, 'en'), lists = {frequency, words: parseWordLevels({levels: 'the a and', forms: '', frequency}, 'en')};
  const narrated = 'The girl sees a box. The box falls. A dog barks because the door opens.';
  const plain = styleMeasures(narrated, 'en', lists), spoken = styleMeasures(`${narrated} “But I saw the dog!”`, 'en', lists);
  assert.equal(plain.speechShare, 0); assert.ok(spoken.speechShare > 20);
  assert.equal(spoken.narrationWords, plain.narrationWords, 'speech does not count as narration');
  assert.equal(plain.linkedSentences, 50, 'box links the first two sentences; the does not link the last');
  assert.ok(plain.cause > 0 && plain.contrast === 0 && spoken.contrast > 0);
  assert.equal(plain.sentenceVariation, null, 'too few narrated sentences to judge');
  assert.equal(styleMeasures('The dog barks. '.repeat(8), 'en', lists).sentenceVariation, 0);
  assert.equal(styleMeasures('…', 'en', lists), null);
  const german = {...lists, frequency};
  assert.ok(styleMeasures('Er ging. »Komm doch mit!« Sie blieb.', 'de', german).speechShare < 50, 'German »…« holds the speech');
  assert.deepEqual([median([3, 1, 2]), median([1, 2, null]), median([])], [2, 1.5, null]);
  const tale = (id, name, text) => ({id, language: 'en', story: text, languagePlan: {story: {names: [name], characters: [`${name}: a friend`, 'Zoe: never appears']}}});
  const tales = [tale('en-A1', 'Ben', 'Ben looks at the old box.'), tale('en-A2', 'Ben', 'Ben looks at the old box.'), tale('en-A1-parcel', 'Mia', 'Mia looks at the old box.')];
  assert.deepEqual(peopleOf(tales[0]), ['Ben'], 'only people who appear in the text');
  const topic = item => item.id.includes('parcel') ? 'parcel' : '', found = repetition(tales, 'en', lists, topic);
  assert.deepEqual(found.names, [{text: 'Ben', stories: 2, topics: 1}]);
  assert.deepEqual(found.phrases.map(item => item.text), ['at the old box', 'looks at the old'], 'names are left out of phrases');
  assert.deepEqual(repetition(tales, 'en', lists, () => '').phrases, [], 'one topic explains its own phrases');
}

// Recycling: words above the level that come back within the first hundred words, pooled over a group.
{
  const frequency = parseFrequencyList(`the a and girl sees ${'\n'.repeat(400)}box lamp kite drum`, 'en'), lists = {frequency, words: parseWordLevels({levels: 'the a and girl sees\nbox lamp kite drum', forms: '', frequency}, 'en')};
  const scene = 'The girl sees a box and a lamp. The girl sees a kite and a drum. ';
  const long = recycling(scene.repeat(8), 'en', 'A1', lists);
  assert.deepEqual(long.all, {types: 4, recurring: 4, tokens: 25}, 'four words, 25 times in the first 100');
  assert.deepEqual(recycling(scene.repeat(8), 'en', 'A1', lists, {planned: ['box', 'lamp']}).unplanned, {types: 2, recurring: 2, tokens: 12});
  assert.equal(recycling(scene, 'en', 'A1', lists), null, 'shorter than the window');
  assert.equal(recycling(scene.repeat(8), 'en', 'publisher level', lists), null, 'no level, no recycling');
  assert.equal(recycling(scene.replace(/drum/g, 'Nina').repeat(8), 'en', 'A1', lists).all.types, 3, 'a name is in no list and is left out');
  const once = recycling('The girl sees a box. The girl sees a lamp. The girl sees a kite. The girl sees a drum. ' + 'The girl sees a lamp. '.repeat(30), 'en', 'A1', lists);
  assert.deepEqual(once.all, {types: 4, recurring: 1, tokens: 20});
  assert.deepEqual(pooledRecycling([long, long, once, null]), {hardTypes: 12, recycled: 75, recycledUnplanned: 75, returns: 5.83});
  assert.deepEqual(pooledRecycling([once]), {hardTypes: 4, recycled: null, recycledUnplanned: null, returns: null}, 'too few words to read');
  assert.deepEqual(['A2-B1', 'N4', 'inicial', 'L2', '4000'].map(readerLevel), ['A2', 'N4', null, null, null]);
}

// Dialogue: only what people say, without the narrator's words around it, pooled over a group.
{
  assert.deepEqual(spokenLines('“Come in,” said Ann. She read “The Old House” again. “It is late!”', 'en'), ['Come in,', 'It is late!'], 'a quoted title is no speech');
  assert.deepEqual(spokenLines('—Ven aquí —dijo Ana—. Es tarde.\nAna sale.', 'es').map(line => line.replace(/\s+/g, ' ')), ['Ven aquí Es tarde.']);
  assert.deepEqual(spokenLines('«Komm mit!», sagte er. Das Wort «Haus» ist kurz.', 'de'), ['Komm mit!']);
  assert.deepEqual(spokenLines('ゆいは「行こう。」と言いました。「駅」は遠いです。', 'ja'), ['行こう。']);
  const frequency = parseFrequencyList(`the a and ${"\n".repeat(550)}lamp`, 'en'), lists = {frequency, words: parseWordLevels({levels: 'the a and\n\nlamp', forms: '', frequency}, 'en')};
  const one = dialogueCounts('The lamp fell. “The lamp and Nina,” said Ann.', 'en', lists);
  assert.deepEqual([one.spoken, one.spokenWords, one.narrated, one.hard], [1, 4, 1, 1], 'a name is in no graded list, so it is not a harder word');
  assert.deepEqual(pooledDialogue(Array(29).fill(one)).speechSentence, null, 'too few spoken sentences');
  const pooled = pooledDialogue(Array(30).fill(one));
  assert.deepEqual([pooled.texts, pooled.spoken, pooled.speechSentence, pooled.narrationSentence, pooled.hardSpeech], [30, 30, 4, 3, 25]);
}

// Saved stories stay complete and tied to the prompts stored beside them.
for (const run of loadRuns()) {
  assert.ok(run.stories.length, `${run.dir} has stories`);
  for (const item of run.stories) {
    assert.equal(item.storyPromptHash, run.prompts.storyPromptHash, `${item.id} matches its prompts`);
    assert.ok(run.prompts.cases.some(c => c.id === item.id) && item.model && item.effort && item.title && item.story);
  }
  assert.ok(scoreStories(run.stories).every(item => item.features.wordsPerSentence > 0));
}
// Graded readers: numbers only, and never mistaken for a published excerpt.
assert.deepEqual(spread([3, 1, null, 2, undefined]), [1.2, 2, 2.8]); assert.equal(spread([null]), null);
assert.ok(loadReference().every(item => item.story));
assert.ok(Object.entries(loadReaders()).every(([name, row]) => /^(de|en|es|fr|ru|ja) [a-z-]+ [\w-]+$/.test(name) && Object.values(row).flatMap(value => value?.texts ? Object.values(value) : [value]).every(value => value === null || typeof value === 'number' || value.every(Number.isFinite))), 'no text is kept');
assert.deepEqual(Object.keys(styleTable([], [], {'es cervantes inicial': {texts: 2, narrationWords: [1, 2, 3]}})), ['es readers cervantes inicial']);
console.log('PASS story benchmark: fixed cases, prompt hash, level ordering and saved runs');
