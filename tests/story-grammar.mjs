import assert from 'node:assert/strict';
import {GRAMMAR_LANGUAGES, MIN_TOKENS, MIN_TOPICS, aboveLevel, grammarReport, loadPublishedGrammar, plannedTopics, publishedRates, topicList} from '../scripts/evaluation/story-grammar.mjs';

// A made-up list: one topic at A1, enough at A2 for A1 to be measured, none above A2.
const higher = Array.from({length: MIN_TOPICS}, (_, i) => `a2-${i}`);
const list = {levels: ['A1', 'A2'], topics: new Map([['a1-x', {rank: 0, topic: 'X'}], ...higher.map(id => [id, {rank: 1, topic: id.toUpperCase()}]), ['a2-new', {rank: 1, topic: 'NEW'}]])};
const counted = {'a1-x': 'ok', ...Object.fromEntries(higher.map(id => [id, 'ok'])), 'a2-new': 'unchecked', 'a1-hard': 'meaning cannot be counted'};
const text = {tokens: 200, uses: {'a1-x': 9, 'a2-0': 1, 'a2-1': 2, 'a2-new': 50}};
assert.deepEqual(aboveLevel(text, 0, counted, list.topics), {rate: 15, found: {'a2-0': 1, 'a2-1': 2}}, 'only checked topics above the level count');
assert.equal(aboveLevel(text, 1, counted, list.topics), null, 'nothing to count above the top level');
assert.equal(aboveLevel(text, 0, {...counted, 'a2-0': 'no detector'}, list.topics), null, 'too few countable topics');

const plan = topics => ({grammar: topics.map(topic => ({topic}))});
assert.deepEqual(plannedTopics(plan(['a2-1', 'a2-5', 'a2-new', 'a1-hard', 'gone', 'a2-1', undefined]), text.uses, counted),
  [{topic: 'a2-1', uses: 2}, {topic: 'a2-5', uses: 0}, {topic: 'a2-new', uses: 50, unchecked: true}, {topic: 'a1-hard', why: 'meaning cannot be counted'}, {topic: 'gone', why: 'not in the list'}]);
assert.deepEqual(plannedTopics(undefined, {}, counted), []);

const stories = [{id: 'one', level: 'A1', languagePlan: plan(['a2-5'])}, {id: 'two', level: 'A1'}, {id: 'short', level: 'A1'}, {id: 'top', level: 'A2'}];
const counts = {topics: counted, texts: [text, {tokens: 100, uses: {'a2-0': 4}}, {tokens: MIN_TOKENS - 1, uses: {'a2-0': 9}}, text]};
const report = grammarReport(stories, counts, list, {A1: [0, 10, 20]});
assert.deepEqual(Object.keys(report.levels), ['A1']);
const {stories: count, median, over, published, found} = report.levels.A1;
assert.deepEqual([count, median, over, published.median, published.high, published.few], [2, 27.5, 1, 10, 18, true], 'short stories are left out');
assert.deepEqual(found.map(({id, uses, stories, level}) => [id, uses, stories, level]), [['a2-0', 5, 2, 'A2'], ['a2-1', 2, 1, 'A2']]);
assert.deepEqual(report.planned, [{topic: 'a2-5', uses: 0, story: 'one', level: 'A1'}]);
assert.equal(grammarReport(stories, counts, list, null).levels.A1.published, null);
assert.deepEqual(publishedRates({topics: counted, texts: [{rank: 0, ...text}, {rank: 0, tokens: 300, uses: {}}, {rank: 1, ...text}]}, list), {A1: [0, 15]});

// The published file holds sorted numbers only, for levels of the lists.
const reference = loadPublishedGrammar();
assert.deepEqual(Object.keys(reference).sort(), [...GRAMMAR_LANGUAGES].sort());
for (const [language, {version, levels}] of Object.entries(reference)) {
  assert.match(version, /^[0-9a-f]{12}$/);
  for (const [level, rates] of Object.entries(levels)) assert.ok(topicList(language).levels.includes(level) && rates.length && rates.every((rate, i) => Number.isFinite(rate) && rate >= (rates[i - 1] ?? 0)), `${language} ${level}`);
}
console.log('PASS story grammar: uses above the level, planned topics and published numbers');
