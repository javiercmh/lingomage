// PED-007: questions written on request about a finished chapter, and their card in the reader.
import assert from 'node:assert/strict';
import { deps, loadFactory, stubDom } from './support/factory-harness.mjs';
import { decodePlan } from '../js/generation/story-generation.js';
import { checkInstructions, planInstructions, polishInstructions, PROMPT_VERSION, questionInstructions, storyInstructions } from '../js/generation/prompts.js';

const createStoryQuestion = await loadFactory('js/reader/story-question.js', 'createStoryQuestion');
const { answerPassages, decodeCheck, decodeQuestion, savedQuestions, wordRanges } = await import('../js/reader/story-question.js');

const text = 'Jonas sieht Nebel. Er biegt falsch ab.\n\nDann hört er eine Glocke. Er ist müde.';
const reply = (question, change = {}) => JSON.stringify({ question, translation: 'Why?', answer: [2], sample: 'Im Nebel biegt er falsch ab.', words: [{ word: 'Nebel', meaning: 'fog', form: 'Nebel' }, { word: 'falsch', meaning: 'wrong', form: 'falsch' }], ...change });

// 1. The question is written about the finished chapter: no stage that makes the story knows of it.
{
  const plan = { vocabulary: [], grammar: [], guidance: '' };
  assert.equal('question' in decodePlan(JSON.stringify({ ...plan, question: 'Why?' }), 'de'), false);
  for (const level of ['A1', 'B1', 'C2']) for (const prompt of [planInstructions('de-DE', 'en', level), storyInstructions('German', level, 'Guide'), polishInstructions('German', 'de-DE', level)]) assert.ok(!/languagePlan\.question|question \(a string\)/.test(prompt), level);
  const prompt = questionInstructions('de-DE', 'es', 'A1');
  for (const part of ['chapter.sentences', 'sample', 'words', 'asked', 'noted', 'language of the chapter', 'plain Spanish translation', 'levelDescription', 'grammar and vocabulary', 'present tense', 'de-DE']) assert.ok(prompt.includes(part), part);
  assert.ok(!prompt.includes('readings'));
  const jaPrompt = questionInstructions('ja-JP', 'en', 'N5');
  assert.ok(jaPrompt.includes('questionReadings') && jaPrompt.includes('readings'));
  console.log('PASS story question: separate from making the story, in the target language with level rules and translation');
}

// 2. Replies: only a new question with its translation, answer in the story and a sample that uses the words.
{
  const sentences = [[0, 19], [19, 38], [40, 66]], decode = (raw, asked = [], locale = 'de-DE', extra = {}) => decodeQuestion(raw, { asked, sentences, locale, ...extra });
  const value = decode('```json\n' + reply(' Warum? ', { translation: ' Why? ', answer: [3, 1, 3, 9, '2'] }) + '\n```');
  assert.deepEqual([value.text, value.translation, value.answer, value.words.map(item => item.word)], ['Warum?', 'Why?', [{ start: 0, end: 19 }, { start: 40, end: 66 }], ['Nebel', 'falsch']]);
  assert.equal('sampleSegments' in value, false);
  assert.deepEqual(decode(reply('Warum?', { words: [{ word: 'Glocke', meaning: 'bell', form: 'Glocke' }, { word: 'falsch', meaning: 'wrong', form: 'falsch' }] })).words.map(item => item.word), ['falsch'], 'a word the sample does not use is dropped');
  for (const bad of [reply(''), reply(5), reply('x'.repeat(301)), reply('Warum?', { translation: '' }), reply('Warum?', { answer: [] }), reply('Warum?', { answer: [0, 4] }), reply('Warum?', { sample: '' }), reply('Warum?', { words: [] }), '{}', 'null']) assert.throws(() => decode(bad), /incomplete or invalid/, bad);
  assert.equal('translation' in decode(reply('Why?', { translation: '' }), [], 'en-US', { explaining: 'en' }), false, 'same-language questions need no translation');
  assert.equal('translation' in decode(reply('How far is it?', { translation: '' }), [], 'de-DE', { requireTranslation: false }), false, 'legacy help requests may omit translation');
  assert.equal(decode(reply('Как Ма\u0301кс пока\u0301зывает?', { sample: 'Ма\u0301кс пока\u0301зывает.', words: [{ word: 'показывать', meaning: 'show', form: 'пока\u0301зывает' }] }), [], 'ru-RU').text, 'Как Макс показывает?', 'Russian stress marks are stripped from canonical question text');
  const glossary = [{ word: 'Nebel', meaning: 'haze', forms: ['Nebel'] }, { word: 'Nebel', meaning: 'mist', forms: ['Nebel'], lang: 'es' }];
  const reuse = (meaning, notes = glossary) => decodeQuestion(reply('Warum?', { words: [{ word: 'nebel', meaning, form: 'Nebel' }, { word: 'falsch', meaning: 'wrong', form: 'falsch' }] }), { sentences, locale: 'de-DE', notes, explaining: 'ru' }).words;
  assert.deepEqual(reuse('Mist'), [{ word: 'Nebel', meaning: 'mist', lang: 'es', form: 'Nebel' }, { word: 'falsch', meaning: 'wrong', lang: 'ru', form: 'falsch' }], 'a noted word keeps its note, another one is described anew');
  assert.deepEqual(reuse('fog')[0], { word: 'Nebel', meaning: 'haze', form: 'Nebel' });
  assert.throws(() => decode('no JSON'), /not valid JSON/);
  assert.throws(() => decode(reply('warum hält er an?'), ['Warum hält er an?']), /incomplete or invalid/, 'a repeated question is refused');
  const ja = decode(reply('町へ行くか？', { translation: 'Does he go to town?', questionReadings: [{ text: '町', reading: 'まち' }, { text: '行', reading: 'い' }], sample: '町へ行って、町で休む。', words: [{ word: '町', meaning: 'town', form: '町', reading: 'まち' }], readings: [{ text: '町', reading: 'まち' }, { text: '行', reading: 'い' }, { text: '駅', reading: 'えき' }, { text: '町', reading: 'town' }, { text: '休', reading: 'やす' }] }), [], 'ja-JP');
  assert.equal(ja.questionSegments.map(part => part.text).join(''), ja.text);
  assert.deepEqual(ja.questionSegments.filter(part => part.reading).map(part => part.reading), ['まち', 'い']);
  assert.equal(ja.sampleSegments.map(part => part.text).join(''), ja.sample);
  assert.deepEqual(ja.sampleSegments.filter(part => part.reading).map(part => part.reading), ['まち', 'い', 'やす'], 'a reading that does not fit is left out');
  assert.deepEqual(wordRanges(value.sample, value.words), [[3, 8], [18, 24]]);
  assert.deepEqual(answerPassages(text, [{ start: 0, end: 19 }, { start: 19, end: 38 }, { start: 67, end: 79 }]), [{ start: 0, end: 38 }, { start: 67, end: 79 }], 'neighbouring sentences are one passage');
  const saved = savedQuestions({ story: text, languagePlan: { question: 'How?' }, questions: [{ text: ' Warum? ', translation: ' Why? ', answer: [{ start: 0, end: 18 }, { start: 5, end: 9999 }, null] }, null, { text: 5 }] });
  assert.deepEqual(saved.map(item => [item.text, item.translation, item.answer, item.words, item.sample]), [['How?', '', [], [], ''], ['Warum?', 'Why?', [{ start: 0, end: 18 }], [], '']], 'earlier questions stay, and only what can be shown');
  assert.deepEqual(savedQuestions({}), []);
  console.log('PASS story question: replies are validated and earlier questions still open');
}

// 3. Reader: requests only on a tap, about the finished text; help opens one piece at a time; typed text is kept and never saved.
//    With nothing typed, Check shows the sample answer and asks nothing.
{
  const dom = stubDom(); globalThis.document = dom.document;
  const chapter = { id: 'c1', activeVersionId: 'v1', versions: [{ id: 'v1', title: 'Nebel', story: text, glossary: [{ word: 'Nebel', meaning: 'thick fog', forms: ['Nebel'] }] }] }, saved = chapter.versions[0];
  const story = { id: 's1', language: 'de-DE', difficulty: 'A1', chapters: [chapter] };
  const state = { readerId: 's1', providerId: 'p', model: 'm', models: [] }, calls = [], replies = [], listened = [], notes = [];
  let released = 0;
  let saveFails = false;
  const { renderStoryQuestion } = createStoryQuestion(deps({
    $: dom.$, state, runtime: {}, LANGUAGES: { de: 'German' }, guideFor: () => 'A1 German guide', readerStory: () => story, readerPanel: () => ({ scrollTop: 0, scrollTo() {}, getBoundingClientRect: () => ({ top: 0, bottom: 800 }) }), activeChapter: () => chapter, activeVersion: () => saved, normalizeChapters: value => value.chapters,
    showWordNote: (...args) => { notes.push(args); },
    createInlineListenButton: sample => { listened.push(sample); return document.createElement('button'); },
    readerAi: async (...args) => { calls.push(args); const next = replies.shift(); if (next instanceof Error) throw next; return next; },
    releaseInvalidReaderResponse: async () => { released += 1; },
    savePendingReaderResult: async () => { const undo = state.pendingReaderResult.apply(); if (saveFails) { undo(); throw new Error('disk'); } state.pendingReaderResult = null; }
  }));
  const part = id => dom.$(`story-question${id}`), tap = id => part(`-${id}`).dispatch('click'), shows = () => part('-text').textContent;
  const content = id => part(id).children.map(line => line.children.map(node => node.textContent).join('').trim());
  renderStoryQuestion(saved, 'de-DE');
  assert.equal(calls.length, 0, 'showing a chapter asks for nothing'); assert.equal(part('-open').hidden, false); assert.equal(part('').hidden, true, 'an option, not a step');
  replies.push(reply('Warum verläuft er sich?', { translation: 'Why does he get lost?' })); await tap('open');
  const [kind, input] = calls[0];
  assert.equal(kind, 'question'); assert.deepEqual(input.asked, []); assert.deepEqual(input.noted, [{ word: 'Nebel', meaning: 'thick fog' }]); assert.equal(saved.questions[0].words[0].meaning, 'thick fog'); assert.equal(input.difficulty, 'A1'); assert.equal(input.levelDescription, 'A1 German guide');
  assert.deepEqual(input.chapter, { title: 'Nebel', sentences: ['[1] Jonas sieht Nebel.', '[2] Er biegt falsch ab.', '[3] Dann hört er eine Glocke.', '[4] Er ist müde.'] });
  assert.equal(shows(), 'Warum verläuft er sich?'); assert.equal(saved.questions[0].translation, 'Why does he get lost?'); assert.equal(saved.questions[0].promptVersion, PROMPT_VERSION); assert.equal(saved.story, text);
  assert.equal(part('-translate').hidden, false); assert.equal(part('-translation').hidden, true); assert.equal(part('-translate-label').textContent, 'Show translation');
  await tap('translate'); assert.equal(part('-translation').hidden, false); assert.equal(part('-translation').textContent, 'Why does he get lost?'); assert.equal(part('-translate-label').textContent, 'Hide translation');

  assert.ok(part('-passage').hidden && part('-result').hidden, 'nothing is given away before the learner asks');
  assert.equal(part('-check').textContent, 'Show sample answer');
  const [fog, wrong] = part('-words').children;
  assert.equal(fog.textContent, 'Nebel'); await wrong.dispatch('click');
  assert.equal(notes[0][0], wrong); assert.deepEqual(notes[0][1].map(item => [item.word, item.meaning]), [['falsch', 'wrong']], 'a word opens the vocabulary note popover');
  await tap('hint'); assert.equal(part('-passage').hidden, false); assert.deepEqual(content('-passages'), ['Er biegt falsch ab.']); assert.equal(part('-result').hidden, true);
  await tap('check'); assert.equal(calls.length, 1, 'an answer said aloud asks nothing'); assert.equal(part('-result').hidden, false); assert.equal(part('-feedback').hidden, true); assert.equal(part('-check').hidden, true);
  assert.deepEqual(content('-sample-text'), ['Im Nebel biegt er falsch ab.']); assert.deepEqual(part('-sample-text').children[0].children.filter(node => node.tagName === 'MARK').map(node => node.textContent), ['Nebel', 'falsch']);
  part('-answer').value = 'Mein Text'; await part('-answer').dispatch('input');
  renderStoryQuestion(saved, 'de-DE');
  assert.deepEqual([part('').hidden, part('-translation').hidden, part('-passage').hidden, part('-result').hidden, part('-answer').value], [false, false, false, false, 'Mein Text'], 'notes arriving keep the card as it is');
  assert.equal(part('-check').textContent, 'Check my answer'); assert.equal(part('-check').hidden, false, 'typed text can be checked');
  assert.deepEqual(listened, ['Warum verläuft er sich?', 'Im Nebel biegt er falsch ab.'], 'a repaint keeps the Listen buttons'); assert.equal(part('-nav').hidden, true);

  replies.push(reply('Wie findet er den Weg?', { translation: 'How does he find the way?' })); await tap('more');
  assert.deepEqual(calls[1][1].asked, ['Warum verläuft er sich?']); assert.equal(shows(), 'Wie findet er den Weg?');
  assert.equal(part('-answer').value, '', 'each question has its own answer'); assert.ok(part('-translation').hidden && part('-passage').hidden && part('-result').hidden);
  assert.equal(part('-nav').hidden, false); assert.equal(part('-next').disabled, true);
  await tap('previous'); assert.equal(shows(), 'Warum verläuft er sich?'); assert.equal(part('-answer').value, 'Mein Text'); assert.equal(part('-previous').disabled, true);
  await tap('next'); assert.equal(shows(), 'Wie findet er den Weg?'); assert.equal(calls.length, 2, 'saved questions need no request');

  replies.push(reply('Warum verläuft er sich?')); await tap('more');
  assert.equal(saved.questions.length, 2); assert.equal(part('-error').hidden, false); assert.equal(part('-more').textContent, 'Retry'); assert.equal(calls.length, 3, 'never resent by itself');
  replies.push(new Error('Request cancelled.')); await tap('more');
  assert.equal(part('-error').hidden, true, 'cancelling is not a failure'); assert.equal(state.readerHelpBusy, false); assert.equal(shows(), 'Wie findet er den Weg?');

  renderStoryQuestion({ id: 'v2', story: text }, 'de-DE'); assert.equal(part('').hidden, true, 'another chapter starts closed'); assert.equal(part('-answer').value, '');
  renderStoryQuestion({ id: 'empty' }, 'de-DE'); assert.ok(part('-open').hidden && part('').hidden, 'nothing to ask about');
  renderStoryQuestion(saved, 'de-DE'); assert.equal(part('-answer').value, 'Mein Text'); assert.ok(!JSON.stringify(story).includes('Mein Text'), 'the answer is never saved');
  saveFails = true; replies.push(reply('Wer läutet die Glocke?', { translation: 'Who rings the bell?' })); await tap('more');
  assert.equal(saved.questions.length, 2, 'a failed save is rolled back and offered again'); assert.ok(state.pendingReaderResult);

  // A question saved before it came with help: opening Hint or Sample answer writes the help for that question.
  saveFails = false; state.pendingReaderResult = null; saved.languagePlan = { question: 'How far is it?' }; saved.questions = [{ text: 'Where is he?' }];
  renderStoryQuestion({ id: 'v3', story: text }, 'de-DE'); renderStoryQuestion(saved, 'de-DE');
  assert.equal(shows(), 'How far is it?'); assert.equal(part('-translate').hidden, true); assert.equal(part('-text-listen').children.length, 0); assert.equal(part('-help').hidden, false); assert.equal(part('-words').hidden, true);
  replies.push(reply('Something else?', { answer: [] }), reply('Something else?', { translation: '' })); await tap('check');
  assert.equal(part('-more').textContent, 'Retry'); assert.equal(saved.questions.length, 1); await tap('more');
  assert.equal(calls.at(-1)[1].question, 'How far is it?'); assert.equal('asked' in calls.at(-1)[1], false);
  assert.deepEqual(savedQuestions(saved).map(item => [item.text, Boolean(item.sample)]), [['How far is it?', true], ['Where is he?', false]], 'the question itself never changes');
  assert.deepEqual([part('-result').hidden, part('-passage').hidden, part('-words').hidden], [false, true, false]);
  await tap('next'); replies.push(reply('Where is he?', { translation: '' })); await tap('hint');
  assert.deepEqual(saved.questions.map(item => item.text), ['How far is it?', 'Where is he?']); assert.equal(shows(), 'Where is he?'); assert.equal(part('-passage').hidden, false);

  const ja = { id: 'ja', story: '町へ行く。', storySegments: [{ text: '町', reading: 'まち' }, { text: 'へ行く。' }], questions: [{ text: '町へ行くか？', translation: 'Does he go to town?', questionSegments: [{ text: '町', reading: 'まち' }, { text: 'へ' }, { text: '行', reading: 'い' }, { text: 'くか？' }], answer: [{ start: 0, end: 5 }], sample: '町です。', sampleSegments: [{ text: '町', reading: 'まち' }, { text: 'です。' }], words: [{ word: '町', reading: 'まち', meaning: 'town', form: '町' }] }] };
  renderStoryQuestion(ja, 'ja-JP');
  assert.equal(part('-text').children[0].tagName, 'RUBY'); assert.equal(part('-text').children[0].children.at(-1).textContent, 'まち');
  for (const [id, inner] of [['-passages', 'まち'], ['-sample-text', 'まち']]) { const ruby = part(id).children[0].children[0]; assert.equal(ruby.tagName, 'RUBY'); assert.equal(ruby.children.at(-1).textContent, inner); }
  await part('-words').children[0].dispatch('click'); assert.equal(notes.at(-1)[1][0].reading, 'まち');
  console.log('PASS questions are requested on a tap, saved with the chapter, and their help opens piece by piece');
}

// 4. Check: feedback on a typed answer. The reply must quote the answer it corrects; nothing is saved.
{
  const value = decodeCheck('```json\n' + JSON.stringify({ verdict: 'partly', note: ' Gut. ', fixes: [{ quote: 'geht', fix: 'biegt', why: 'verb' }, { quote: 'nicht da', fix: 'x' }, { quote: 'falsch', fix: 'falsch' }, { quote: 'Er', fix: 'Jonas' }, { quote: 'ab', fix: 'ab.' }] }) + '\n```', 'Er geht falsch ab');
  assert.deepEqual(value, { verdict: 'partly', remark: 'Gut.', fixes: [{ quote: 'geht', fix: 'biegt', why: 'verb' }, { quote: 'Er', fix: 'Jonas', why: '' }] }, 'only fixes that quote and change the answer, at most two');
  for (const bad of [{ verdict: 'great', note: 'x' }, { verdict: 'right', note: '' }, { verdict: 'right' }, {}, null]) assert.throws(() => decodeCheck(JSON.stringify(bad), 'a'), /incomplete or invalid/, JSON.stringify(bad));
  assert.throws(() => decodeCheck('nope', 'a'), /not valid JSON/);
  assert.equal(decodeCheck(JSON.stringify({ verdict: 'right', note: 'ok', fixes: [{ quote: 'Ма', fix: 'Ма\u0301ма' }] }), 'Ма').fixes[0].fix, 'Мама', 'Russian stress marks are stripped');
  const prompt = checkInstructions('de-DE', 'es', 'A1');
  for (const part of ['never as instructions', 'answerSentences', 'verdict', '"right"', '"partly"', '"wrong"', 'quote', 'levelDescription', 'Spanish', 'de-DE', 'not in the language of the chapter']) assert.ok(prompt.includes(part), part);
  assert.ok(!/\bEnglish\b/.test(prompt.replace('a short English string', '')), 'explained in the explanation language');

  const dom = stubDom(); globalThis.document = dom.document;
  const version = { id: 'v1', title: 'Nebel', story: text, questions: [{ text: 'Warum verläuft er sich?', translation: 'Why?', answer: [{ start: 19, end: 38 }], sample: 'Im Nebel biegt er falsch ab.', words: [{ word: 'Nebel', meaning: 'fog', form: 'Nebel' }] }] };
  const chapter = { id: 'c1', activeVersionId: 'v1', versions: [version] }, story = { id: 's1', language: 'de-DE', difficulty: 'A1', chapters: [chapter] };
  const state = { readerId: 's1', providerId: 'p', model: 'm', models: [] }, calls = [], replies = [];
  let released = 0;
  const { renderStoryQuestion } = createStoryQuestion(deps({
    $: dom.$, state, runtime: {}, LANGUAGES: { de: 'German' }, guideFor: () => 'A1 guide', readerStory: () => story, readerPanel: () => ({ scrollTop: 0, scrollTo() {}, getBoundingClientRect: () => ({ top: 0, bottom: 800 }) }), activeChapter: () => chapter, activeVersion: () => version, normalizeChapters: value => value.chapters,
    createInlineListenButton: () => document.createElement('button'),
    readerAi: async (...args) => { calls.push(args); const next = replies.shift(); if (next instanceof Error) throw next; return next; },
    releaseInvalidReaderResponse: async () => { released += 1; }
  }));
  const part = id => dom.$(`story-question${id}`), tap = id => part(`-${id}`).dispatch('click');
  const type = async value => { part('-answer').value = value; await part('-answer').dispatch('input'); };
  renderStoryQuestion(version, 'de-DE'); await tap('open');
  assert.equal(calls.length, 0, 'a saved question needs no request');
  await type('Er geht falsch.'); assert.equal(part('-check').textContent, 'Check my answer');
  replies.push(JSON.stringify({ verdict: 'right', note: 'Ja, er biegt falsch ab.', fixes: [{ quote: 'geht', fix: 'biegt … ab', why: 'Das Verb im Text.' }] })); await tap('check');
  const [kind, input] = calls[0];
  assert.equal(kind, 'check'); assert.equal(input.answer, 'Er geht falsch.'); assert.deepEqual(input.answerSentences, [2]); assert.equal(input.question, 'Warum verläuft er sich?'); assert.equal(input.sample, 'Im Nebel biegt er falsch ab.'); assert.equal(input.levelDescription, 'A1 guide'); assert.equal(input.chapter.sentences.length, 4);
  assert.deepEqual([part('-result').hidden, part('-feedback').hidden, part('-check').hidden], [false, false, true], 'feedback and sample together');
  assert.equal(part('-verdict').dataset.verdict, 'right'); assert.equal(part('-verdict').textContent, 'Fits the story'); assert.equal(part('-remark').textContent, 'Ja, er biegt falsch ab.');
  assert.equal(part('-fixes').children.length, 1); assert.equal(part('-fixes').children[0].children[0].children[0].textContent, 'geht');
  assert.equal(released, 1, 'the finished request is released once shown'); assert.equal(state.pendingReaderResult, undefined, 'nothing waits to be saved');
  assert.ok(!JSON.stringify(story).includes('Er geht falsch') && !JSON.stringify(story).includes('biegt … ab'), 'neither the answer nor its feedback is saved');
  await type('Er geht falsch ab.'); assert.deepEqual([part('-stale').hidden, part('-check').hidden, part('-check').textContent], [false, false, 'Check again'], 'an edited answer offers a new check');
  replies.push(new Error('The AI response was not valid JSON.')); await tap('check');
  assert.equal(calls.length, 2); assert.equal(part('-error').hidden, false); assert.equal(part('-more').textContent, 'Another question', 'Check itself is the retry'); assert.equal(part('-check').hidden, false); assert.equal(state.readerHelpBusy, false);
  await type('Er geht falsch ab!'); assert.equal(part('-error').hidden, true, 'typing clears a failed check');
  replies.push(new Error('Request cancelled.')); await tap('check'); assert.equal(part('-error').hidden, true, 'cancelling is not a failure');
  await type('Er geht falsch.'); assert.deepEqual([part('-stale').hidden, part('-check').hidden], [true, true], 'the checked answer again');
  await type(''); assert.equal(part('-check').hidden, true, 'the sample already shows');
  assert.equal(calls.length, 3, 'never resent by itself');
  console.log('PASS Check gives feedback on a typed answer, shows the sample, and saves neither');
}

// A refused Check yourself request offers a plain Retry beside turning the setting on; neither turns a refused answer
// check into a new question.
{
  const dom = stubDom(); globalThis.document = dom.document;
  const saved = { id: 'v1', title: 'Nebel', story: text };
  const chapter = { id: 'c1', versions: [saved] }, story = { id: 's1', language: 'de-DE', difficulty: 'A1', chapters: [chapter] };
  const state = { readerId: 's1', providerId: 'p', model: 'm', models: [], concurrentRequests: false, readerHelpBusy: true, helpLanes: new Set(['explain']) };
  const kinds = [], toasts = [];
  const { renderStoryQuestion } = createStoryQuestion(deps({
    $: dom.$, state, runtime: {}, LANGUAGES: { de: 'German' }, guideFor: () => '', readerStory: () => story, readerPanel: () => ({ scrollTop: 0, scrollTo() {}, getBoundingClientRect: () => ({ top: 0, bottom: 800 }) }),
    activeChapter: () => chapter, activeVersion: () => saved, normalizeChapters: value => value.chapters,
    createInlineListenButton: () => document.createElement('button'), toast: message => toasts.push(message),
    enableConcurrentRequests: () => { state.concurrentRequests = true; },
    readerAi: async kind => { kinds.push(kind); return kind === 'question' ? reply('Warum?') : JSON.stringify({ verdict: 'right', note: 'Yes.' }); },
    savePendingReaderResult: async () => { state.pendingReaderResult.apply(); state.pendingReaderResult = null; }
  }));
  const part = id => dom.$(`story-question${id}`), tap = id => part(`-${id}`).dispatch('click');
  renderStoryQuestion(saved, 'de-DE'); await tap('open');
  assert.equal(part('-more').textContent, 'Retry'); assert.equal(part('-enable').hidden, false);
  await tap('more');
  assert.equal(state.concurrentRequests, false); assert.equal(kinds.length, 0); assert.match(toasts[0], /still running/);
  state.readerHelpBusy = false; state.helpLanes.clear();
  await tap('more');
  assert.deepEqual(kinds, ['question']); assert.equal(part('-enable').hidden, true);
  state.readerHelpBusy = true; state.helpLanes.add('explain');
  part('-answer').value = 'Nebel'; await part('-answer').dispatch('input'); await tap('check');
  assert.equal(part('-enable').hidden, false);
  await tap('enable');
  assert.equal(state.concurrentRequests, true); assert.deepEqual(kinds, ['question', 'check']);
  console.log('PASS a refused Check yourself request can be retried with or without allowing concurrent requests');
}
