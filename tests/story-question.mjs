// PED-007: questions written on request about a finished chapter, and their card in the reader.
import assert from 'node:assert/strict';
import { deps, loadFactory, stubDom } from './support/factory-harness.mjs';
import { decodePlan } from '../js/generation/story-generation.js';
import { planInstructions, polishInstructions, PROMPT_VERSION, questionInstructions, storyInstructions } from '../js/generation/prompts.js';

const createStoryQuestion = await loadFactory('js/reader/story-question.js', 'createStoryQuestion');
const { decodeQuestion, questionSentences, questionWords, savedQuestions } = await import('../js/reader/story-question.js');

// 1. The question is written about the finished chapter: no stage that makes the story knows of it.
{
  const plan = { vocabulary: [], grammar: [], guidance: '' };
  assert.equal('question' in decodePlan(JSON.stringify({ ...plan, question: 'Why?' }), 'de'), false);
  for (const level of ['A1', 'B1', 'C2']) for (const prompt of [planInstructions('de-DE', 'en', level), storyInstructions('German', level, 'Guide'), polishInstructions('German', 'de-DE', level)]) assert.ok(!/languagePlan\.question|question \(a string\)/.test(prompt), level);
  const prompt = questionInstructions('de-DE', 'es');
  for (const part of ['chapter.story', 'asked', 'Spanish']) assert.ok(prompt.includes(part), part);
  assert.equal(decodeQuestion('```json\n{"question":" How does he get home? "}\n```'), 'How does he get home?');
  for (const bad of ['no JSON', '{}', '{"question":5}', '{"question":" "}', JSON.stringify({ question: 'x'.repeat(301) })]) assert.throws(() => decodeQuestion(bad), /The AI response/);
  assert.throws(() => decodeQuestion('{"question":"why does he stop?"}', ['Why does he stop?']), /The AI response/, 'a repeated question is refused');
  console.log('PASS story question: separate from making the story, validated, in the explanation language');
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
  assert.deepEqual(savedQuestions({ ...version, questions: [{ text: ' Why? ' }, null, { text: 5 }] }), ['How does he find the way?', 'Why?'], 'a question from a plan stays first');
  assert.deepEqual(savedQuestions({}), []);
  console.log('PASS the question card uses words and sentences of the finished text');
}

// 3. Reader: closed until asked for; typed text and the open comparison survive repaints; nothing is written to the story.
{
  const dom = stubDom(); globalThis.document = dom.document;
  for (const id of ['story-question', 'story-question-text']) { dom.$(id).scrollIntoView ||= () => {}; dom.$(id).focus ||= () => {}; }
  const { renderStoryQuestion } = createStoryQuestion(deps({ $: dom.$ })), before = JSON.stringify(version);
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
  renderStoryQuestion({ id: 'old', story: text }, 'de-DE'); assert.equal(hidden('-open'), false, 'older and imported chapters can be asked about too');
  renderStoryQuestion({ id: 'empty' }, 'de-DE'); assert.ok(hidden('-open') && hidden(''), 'nothing to ask about');
  assert.equal(JSON.stringify(version), before);

  const ja = { id: 'ja', story: '町へ行く。', languagePlan: { question: 'q' }, glossary: [{ word: '町', meaning: 'm', forms: ['町'], at: [{ start: 0, end: 1 }] }], storySegments: [{ text: '町', reading: 'まち' }, { text: 'へ行く。' }] };
  renderStoryQuestion(ja, 'ja-JP'); await open(); await dom.$('story-question-compare').dispatch('click');
  const ruby = dom.$('story-question-sentences').children[0].children[0];
  assert.equal(ruby.tagName, 'RUBY'); assert.deepEqual(ruby.children.map(node => `${node.tagName}:${node.textContent}`), ['MARK:町', 'RT:まち']);
  console.log('PASS question card: opened on demand, comparison with furigana, kept text, nothing saved');
}

// 4. Requests: only on a tap, about the finished text, saved with the version before the request is released.
{
  const dom = stubDom(); globalThis.document = dom.document;
  const chapter = { id: 'c1', activeVersionId: 'v1', versions: [{ id: 'v1', title: 'Nebel', story: text }] }, saved = chapter.versions[0];
  const story = { id: 's1', language: 'de-DE', chapters: [chapter] };
  const state = { readerId: 's1', providerId: 'p', model: 'm', models: [] }, calls = [], replies = [];
  let saveFails = false;
  const { renderStoryQuestion } = createStoryQuestion(deps({
    $: dom.$, state, runtime: {}, LANGUAGES: { de: 'German' }, readerStory: () => story, activeChapter: () => chapter, activeVersion: () => saved, normalizeChapters: value => value.chapters,
    readerAi: async (...args) => { calls.push(args); const reply = replies.shift(); if (reply instanceof Error) throw reply; return reply; },
    savePendingReaderResult: async () => { const undo = state.pendingReaderResult.apply(); if (saveFails) { undo(); throw new Error('disk'); } state.pendingReaderResult = null; }
  }));
  const tap = id => dom.$(`story-question-${id}`).dispatch('click'), shows = () => dom.$('story-question-text').textContent, label = () => dom.$('story-question-more').textContent;
  renderStoryQuestion(saved, 'de-DE'); assert.equal(calls.length, 0, 'showing a chapter asks for nothing');
  replies.push('{"question":"Why does he get lost?"}'); await tap('open');
  const [kind, input] = calls[0];
  assert.equal(kind, 'question'); assert.deepEqual(input.chapter, { title: 'Nebel', story: text }); assert.deepEqual(input.asked, []);
  assert.equal(shows(), 'Why does he get lost?'); assert.equal(saved.questions[0].promptVersion, PROMPT_VERSION); assert.equal(saved.story, text);
  dom.$('story-question-answer').value = 'Nebel'; await dom.$('story-question-answer').dispatch('input');

  replies.push('{"question":"How does he find the way?"}'); await tap('more');
  assert.deepEqual(calls[1][1].asked, ['Why does he get lost?']); assert.equal(shows(), 'How does he find the way?');
  assert.equal(dom.$('story-question-answer').value, '', 'each question has its own answer');

  replies.push('{"question":"Why does he get lost?"}'); await tap('more');
  assert.equal(saved.questions.length, 2); assert.equal(dom.$('story-question-error').hidden, false); assert.equal(label(), 'Retry'); assert.equal(calls.length, 3, 'never resent by itself');
  replies.push(new Error('Request cancelled.')); await tap('more');
  assert.equal(dom.$('story-question-error').hidden, true, 'cancelling is not a failure'); assert.equal(state.readerHelpBusy, false);
  assert.equal(shows(), 'How does he find the way?');

  renderStoryQuestion({ id: 'v2', story: text }, 'de-DE'); renderStoryQuestion(saved, 'de-DE'); await tap('open');
  assert.equal(shows(), 'Why does he get lost?'); assert.equal(dom.$('story-question-answer').value, 'Nebel');
  await tap('more'); assert.equal(shows(), 'How does he find the way?'); assert.equal(calls.length, 4, 'saved questions need no request');
  saveFails = true; replies.push('{"question":"Who rings the bell?"}'); await tap('more');
  assert.equal(saved.questions.length, 2, 'a failed save is rolled back and offered again'); assert.ok(state.pendingReaderResult);
  console.log('PASS questions are requested on a tap, saved with the chapter, stepped through and retried only by the learner');
}
