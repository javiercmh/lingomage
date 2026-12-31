// Failed steps (unreadable or invalid replies, provider errors, failed starts) are resent automatically, up to three
// times per stage or part, and every resend is announced. Rate limits, cancellation and errors a resend cannot fix are
// never resent; after the limit or without retryBroken, recovery is explicit.
import assert from 'node:assert/strict';
import { createPipeline, MAX_BROKEN_RESENDS } from '../js/generation/generation-pipeline.js';
import { progressSteps } from '../js/generation/generation-progress.js';
import { recoverySummary } from '../js/generation/generation-errors.js';
import { decodePlan } from '../js/generation/story-generation.js';
import { parseContent, parseProseContent } from '../js/generation/learning-validation.js';
import { validSettings, settingsSnapshot } from '../js/core/workspace-storage.js';

const literalParagraphs = '{"title":"Tickets","story":"One.\n\nTwo.\tThree."}';
assert.deepEqual(parseProseContent(literalParagraphs), {title: 'Tickets', story: 'One.\n\nTwo.\tThree.'});
assert.deepEqual(parseProseContent('{"title":"Tickets","story":"She said \\"yes\\".\nNext."}'), {
  title: 'Tickets', story: 'She said "yes".\nNext.'
});
assert.throws(() => parseProseContent(literalParagraphs.slice(0, -2)), {code: 'invalid_json'});
assert.throws(() => parseContent(literalParagraphs), {code: 'invalid_json'});

// A story sent without JSON: a title line, an empty line and the text.
const plainBody = 'I still remember the day my brother and I bought a present.\n\n"It is perfect," he said, and we took it home with us.';
assert.deepEqual(parseProseContent(`A Gift for Grandma\n\n${plainBody}`), {title: 'A Gift for Grandma', story: plainBody});
assert.deepEqual(parseProseContent(`**Title: Who Is at the Door?**\r\n\r\n${plainBody}`), {title: 'Who Is at the Door?', story: plainBody});
assert.deepEqual(parseProseContent(`# A "Lucky" Mistake\n\n${plainBody}`), {title: 'A "Lucky" Mistake', story: plainBody});
for (const reply of [
  plainBody, `Here is your story:\n\n${plainBody}`, `Sure!\n\n${plainBody}`, "I'm sorry, I can't write that.\n\nPlease ask for something else, and I will gladly write a story for you instead.",
  'A Gift\n\nToo short.', `A Gift\n${plainBody.replaceAll('\n', ' ')}`, `{"title":"Tickets","story":"${plainBody}`, `Tickets\n\n"story": "${plainBody}"`, `\`\`\`json\n{"title": "Tickets",\n\n${plainBody}`
]) assert.throws(() => parseProseContent(reply), {code: 'invalid_json'}, reply);
assert.throws(() => parseContent(`A Gift for Grandma\n\n${plainBody}`), {code: 'invalid_json'});

const WORDS = ['Hund', 'Katze', 'Vogel', 'Fisch', 'Pferd', 'Maus'];
const story = WORDS.map(word => `Der ${word} läuft schnell durch den Garten. `.repeat(12).trim()).join('\n\n');
const prose = { title: 'Tiere', story };

// broken: {label: n} answers the first n requests for that label with text that is not JSON.
function harness({ retryBroken = true, notesParts = 1, broken = {}, unmatched = false, failures = {}, startFailures = {} } = {}) {
  let n = 0; const starts = [], kinds = new Map(), announced = [];
  const ai = {
    async start(args) { const input = JSON.parse(args.input), label = input.kind === 'notes' && input.focus ? `notes-${input.focus.part}` : input.kind; starts.push(`start ${label}`); if (startFailures[label]?.length) throw Object.assign(new Error('Network failed.'), { code: startFailures[label].shift() }); starts.pop(); const id = `r${++n}`; kinds.set(id, { label, input }); starts.push(label); return id; },
    async wait(id) {
      const { label, input } = kinds.get(id);
      if (broken[label] > 0) { broken[label]--; return 'Sorry, here are the notes: {glossary: [unfinished'; }
      if (failures[label]?.length) throw Object.assign(new Error('The AI service failed.'), { code: failures[label].shift() });
      if (input.kind === 'language-plan') return JSON.stringify({ vocabulary: [], grammar: [], guidance: '' });
      if (input.kind === 'create') return JSON.stringify(prose);
      if (unmatched) return JSON.stringify({ glossary: [{ word: 'Elefant', meaning: 'elephant', forms: ['Elefant'] }] });
      const text = input.chapter.story.replace(/\[\d+\]/g, "");
      return JSON.stringify({ glossary: WORDS.filter(word => text.includes(word)).map(word => ({ word, meaning: `the ${word}`, forms: [word] })) });
    },
    acknowledge: async () => {}, cancel: async () => {}
  };
  const pipeline = createPipeline({ records: [], persist: () => {}, ai, parallel: true, apply: async () => {}, onResend: (op, key, count) => announced.push(`${key} ${count}`) });
  const op = pipeline.create({ kind: 'create', language: 'de', planned: true, input: { difficulty: 'B1' }, instructions: 'Write.', config: { providerId: 'p', model: 'main', notesParts, ...(retryBroken === 'absent' ? {} : { retryBroken }) } });
  return { pipeline, op, starts, announced };
}

{ // Both parsers mark broken replies; a JSON reply with wrong content is not "broken".
  assert.throws(() => parseContent('not json'), error => error.code === 'invalid_json');
  assert.throws(() => decodePlan('not json', 'de'), error => error.code === 'invalid_json');
  assert.throws(() => decodePlan('{"vocabulary":"x"}', 'de'), error => error.code !== 'invalid_json');
}

{ // Broken notes replies are resent and announced each time; the operation finishes within the limit.
  assert.equal(MAX_BROKEN_RESENDS, 3);
  const h = harness({ broken: { notes: 2 } });
  await h.pipeline.run(h.op);
  assert.deepEqual(h.starts, ['language-plan', 'create', 'notes', 'notes', 'notes']);
  assert.deepEqual(h.announced, ['notes 1', 'notes 2']);
  assert.equal(h.pipeline.records.length, 0);
}

{ // The plan stage is resent too.
  const h = harness({ broken: { 'language-plan': 1 } });
  await h.pipeline.run(h.op);
  assert.deepEqual(h.starts.slice(0, 2), ['language-plan', 'language-plan']);
}

{ // After three automatic resends the fourth broken reply stops; recovery says so; Retry is explicit.
  const h = harness({ broken: { notes: 4 } });
  await assert.rejects(h.pipeline.run(h.op), /not valid JSON/);
  assert.equal(h.starts.filter(label => label === 'notes').length, 4);
  assert.deepEqual(h.announced, ['notes 1', 'notes 2', 'notes 3']);
  assert.equal(h.op.failure.code, 'invalid_json'); assert.deepEqual(h.op.retried, { notes: 3 });
  assert.match(recoverySummary(h.op), /already retried this step automatically 3 times, and every reply was unreadable/);
  await h.pipeline.run(h.op); // explicit Retry after recovery: one more request, no further automatic resends
  assert.equal(h.starts.filter(label => label === 'notes').length, 5);
  assert.equal(h.announced.length, 3);
}

{ // Setting off, or an older operation without the flag: no automatic resend.
  for (const retryBroken of [false, 'absent']) {
    const h = harness({ retryBroken, broken: { notes: 1 } });
    await assert.rejects(h.pipeline.run(h.op), /not valid JSON/);
    assert.equal(h.starts.filter(label => label === 'notes').length, 1);
    assert.doesNotMatch(recoverySummary(h.op), /already retried/); assert.deepEqual(h.announced, []);
  }
}

{ // Valid JSON that fails validation (no note matches the chapter) is resent too, then stops after three resends.
  const h = harness({ unmatched: true });
  await assert.rejects(h.pipeline.run(h.op), /None of the AI vocabulary notes matched/);
  assert.equal(h.starts.filter(label => label === 'notes').length, 4);
  assert.deepEqual(h.announced, ['notes 1', 'notes 2', 'notes 3']);
  assert.match(recoverySummary(h.op), /already retried this step automatically 3 times\./);
}

{ // Provider and network errors during a request, and failed starts, are resent; in a split part only that part.
  const h = harness({ failures: { create: ['service'] } });
  await h.pipeline.run(h.op);
  assert.deepEqual(h.starts.filter(label => label === 'create').length, 2); assert.deepEqual(h.announced, ['prose 1']);
  const part = harness({ notesParts: 3, failures: { 'notes-3': ['network', 'timeout'] } });
  await part.pipeline.run(part.op);
  assert.equal(part.starts.filter(label => label === 'notes-3').length, 3); assert.deepEqual(part.announced, ['notes-3 1', 'notes-3 2']);
  const start = harness({ startFailures: { 'language-plan': ['network'] } });
  await start.pipeline.run(start.op);
  assert.deepEqual(start.announced, ['plan 1']); assert.equal(start.pipeline.records.length, 0);
}

{ // Never resent: a rate limit, cancellation, or errors a resend cannot fix.
  for (const code of ['usage_limit', 'generation_cancelled', 'permission', 'authentication', 'models', 'provider']) {
    const h = harness({ failures: { notes: [code] } });
    await assert.rejects(h.pipeline.run(h.op));
    assert.equal(h.starts.filter(label => label === 'notes').length, 1, code); assert.deepEqual(h.announced, [], code);
    assert.doesNotMatch(recoverySummary(h.op), /already retried/);
  }
}

{ // Split notes: only the broken part is resent; progress shows the retry on the notes step.
  const h = harness({ notesParts: 3, broken: { 'notes-2': 1 } });
  await h.pipeline.run(h.op);
  assert.deepEqual(h.starts.filter(label => label.startsWith('notes')).sort(), ['notes-1', 'notes-2', 'notes-2', 'notes-3']);
  assert.deepEqual(h.announced, ['notes-2 1']);
  const steps = progressSteps({ kind: 'create', language: 'de', stage: 'enrich', retried: { 'notes-2': 2 }, parallel: { 'notes-1': { done: true }, 'notes-2': { done: false }, 'notes-3': { done: true } } });
  assert.match(steps.find(step => step.key === 'notes').label, /· retry 2 of 3$/);
  const finished = progressSteps({ kind: 'create', language: 'de', stage: 'ready', retried: { notes: 1 } });
  assert.doesNotMatch(finished.find(step => step.key === 'notes').label, /retry/, 'finished steps drop the retry label');
}

{ // Setting file: optional boolean, absent means on.
  assert.equal(validSettings({ retryBrokenReplies: false }), true);
  assert.equal(validSettings({ retryBrokenReplies: 'yes' }), false);
  assert.equal(settingsSnapshot({ readerFontSize: 19 }).retryBrokenReplies, true);
  assert.equal(settingsSnapshot({ readerFontSize: 19, retryBrokenReplies: false }).retryBrokenReplies, false);
}

console.log('PASS automatic resends: up to three announced resends per stage or part for broken or invalid replies, provider errors and failed starts; never after a rate limit, cancellation or unfixable errors; setting and legacy operations respected');
