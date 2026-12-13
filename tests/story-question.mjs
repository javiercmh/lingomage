// PED-007: the question in the plan and the Quick question card in the reader.
import assert from 'node:assert/strict';
import { loadFactory, stubDom } from './support/factory-harness.mjs';
import { decodePlan } from '../js/generation/story-generation.js';
import { planInstructions, polishInstructions, storyInstructions } from '../js/generation/prompts.js';

const createStoryQuestion = await loadFactory('js/reader/story-question.js', 'createStoryQuestion');
const { questionSentences, questionWords, storyQuestion } = await import('../js/reader/story-question.js');

// 1. Plan: every chapter gets a question; it is bounded, and about what happens.
{
  const plan = { vocabulary: [], grammar: [], guidance: '' };
  const decoded = question => decodePlan(JSON.stringify({ ...plan, question }), 'de').question;
  assert.equal(decoded(' How does he get home? '), 'How does he get home?');
  for (const bad of ['', undefined, 5, 'x'.repeat(301)]) assert.equal(decoded(bad), undefined, 'an unusable question never fails the plan');
  for (const level of ['A1', 'B1', 'C2']) {
    const prompt = planInstructions('de-DE', 'en', level);
    for (const text of ['never about grammar, vocabulary', 'fits this story and no other', 'Do not give away the answer']) assert.ok(prompt.includes(text), `${level}: ${text}`);
  }
  assert.ok(planInstructions('de-DE', 'es', 'B1').includes('one short, plain Spanish question'), 'asked in the explanation language');
  assert.ok(storyInstructions('German', 'B1', 'Guide').includes('let what happens answer it, and never mention the question'));
  assert.ok(polishInstructions('German', 'de-DE', 'A1').includes('Keep what answers languagePlan.question'));
  console.log('PASS story question: in every plan, optional when unusable, in the explanation language, about events');
}

const text = 'Jonas sieht Nebel. Er biegt falsch ab.\n\nDann hört er eine Glocke. Er ist müde.';
const at = form => ({ start: text.indexOf(form), end: text.indexOf(form) + form.length });
const note = (word, ...forms) => ({ word, meaning: 'm', forms, at: forms.map(at) });
const version = {
  id: 'v1', story: text, languagePlan: { vocabulary: [{ word: 'Glocke', meaning: 'm' }, { word: 'abbiegen', meaning: 'm' }, { word: 'Hütte', meaning: 'm' }], question: 'How does he find the way?' },
  glossary: [note('müde', 'müde'), note('falsch', 'falsch'), note('Nebel', 'Nebel'), note('abbiegen', 'biegt', 'ab'), note('Glocke', 'Glocke')]
};

// 2. Words and sentences come only from the finished text.
{
  const words = questionWords(version, 'de-DE');
  assert.deepEqual(words.map(item => item.word), ['Nebel', 'abbiegen', 'Glocke', 'müde'], 'planned words first, then other sentences; a planned word that is missing is left out');
  const marked = questionSentences(words).map(({ start, end, ranges }) => [text.slice(start, end).trim(), ranges.map(([a, b]) => text.slice(a, b)).join('|')]);
  assert.deepEqual(marked, [['Jonas sieht Nebel.', 'Nebel'], ['Er biegt falsch ab.', 'biegt|ab'], ['Dann hört er eine Glocke.', 'Glocke'], ['Er ist müde.', 'müde']]);
  assert.deepEqual(questionWords({ story: text }, 'de-DE'), []);
  assert.equal(storyQuestion(version), 'How does he find the way?');
  assert.equal(storyQuestion({}), '');
  console.log('PASS the question card uses words and sentences of the finished text');
}

// 3. Reader: closed until asked for; typed text and the open comparison survive repaints; nothing is written to the story.
{
  const dom = stubDom(); globalThis.document = dom.document;
  for (const id of ['story-question', 'story-question-text']) { dom.$(id).scrollIntoView ||= () => {}; dom.$(id).focus ||= () => {}; }
  const { renderStoryQuestion } = createStoryQuestion({ $: dom.$ }), before = JSON.stringify(version);
  const hidden = id => dom.$(`story-question${id}`).hidden, open = () => dom.$('story-question-open').dispatch('click');
  renderStoryQuestion({ ...version, glossary: [] }, 'de-DE');
  assert.equal(hidden('-open'), false); assert.equal(hidden(''), true, 'an option, not a step');
  await open();
  assert.equal(hidden(''), false); assert.equal(dom.$('story-question-open').attributes['aria-expanded'], 'true');
  assert.equal(dom.$('story-question-text').textContent, 'How does he find the way?');
  assert.equal(hidden('-words'), true); assert.equal(hidden('-compare'), true, 'nothing to compare before the notes');
  dom.$('story-question-answer').value = 'Er hört'; await dom.$('story-question-answer').dispatch('input');
  renderStoryQuestion(version, 'de-DE');
  assert.equal(hidden(''), false); assert.equal(dom.$('story-question-answer').value, 'Er hört', 'notes arriving keep the typed text');
  assert.equal(dom.$('story-question-words').children.length, 4); assert.equal(hidden('-sentences'), true);
  await dom.$('story-question-compare').dispatch('click');
  assert.equal(dom.$('story-question-sentences').children.length, 4);
  renderStoryQuestion(version, 'de-DE'); assert.equal(hidden('-sentences'), false);
  renderStoryQuestion({ ...version, id: 'v2' }, 'de-DE');
  assert.equal(hidden(''), true, 'another chapter starts closed'); assert.equal(dom.$('story-question-answer').value, ''); assert.equal(hidden('-sentences'), true);
  renderStoryQuestion(version, 'de-DE'); assert.equal(dom.$('story-question-answer').value, 'Er hört');
  renderStoryQuestion({ id: 'old', story: text }, 'de-DE'); assert.ok(hidden('-open') && hidden(''), 'older chapters have no question');
  assert.equal(JSON.stringify(version), before);

  const ja = { id: 'ja', story: '町へ行く。', languagePlan: { question: 'q' }, glossary: [{ word: '町', meaning: 'm', forms: ['町'], at: [{ start: 0, end: 1 }] }], storySegments: [{ text: '町', reading: 'まち' }, { text: 'へ行く。' }] };
  renderStoryQuestion(ja, 'ja-JP'); await open(); await dom.$('story-question-compare').dispatch('click');
  const ruby = dom.$('story-question-sentences').children[0].children[0];
  assert.equal(ruby.tagName, 'RUBY'); assert.deepEqual(ruby.children.map(node => `${node.tagName}:${node.textContent}`), ['MARK:町', 'RT:まち']);
  console.log('PASS question card: opened on demand, comparison with furigana, kept text, nothing saved');
}
