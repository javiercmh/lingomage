import assert from 'node:assert/strict';
import {createPipeline} from '../js/generation/generation-pipeline.js';
import {NARRATIVE_VOICES, localeGuide, narrativeVoice, notesInstructions, planInput, planInstructions, polishInstructions, storyInstructions} from '../js/generation/prompts.js';
import {validatePolish} from '../js/generation/learning-validation.js';
import {progressSteps} from '../js/generation/generation-progress.js';
import {summarizeTimings} from '../js/generation/generation-timing.js';
import {aiNotification} from '../js/core/ai-notification.js';
import {recoverySummary} from '../js/generation/generation-errors.js';
import {validCheckpoints} from '../js/core/workspace-storage.js';

const draft = {title: 'Der Zug', story: 'Anna wartet am Bahnhof. Der Zug kommt nicht.'};
const polished = {title: 'Der Zug', story: 'Anna tritt am Bahnhof auf der Stelle. Vom Zug keine Spur.'};
const plan = {vocabulary: [], grammar: [], guidance: ''};
async function run({difficulty = 'C1', kind = 'create', reply = polished, retryBroken = false} = {}) {
  const inputs = []; let durable = [], time = 0, result = null;
  const replies = {'language-plan': plan, [kind]: draft, polish: reply, notes: {glossary: [{word: 'Zug', meaning: 'train', at: [1, 'Zug']}]}};
  const records = [];
  const pipeline = createPipeline({
    records, now: () => time += 1000, persist(value) { durable = structuredClone(value); },
    ai: {
      async start({input, instructions, title}) { inputs.push({...JSON.parse(input), instructions, notification: title}); return inputs.at(-1).kind; },
      async wait(id) { if (id === 'notes') throw Object.assign(Error('stop here'), {code: 'permission'}); return JSON.stringify(replies[id]); },
      async acknowledge() {}, async cancel() {}
    },
    apply(op) { result = op.result; }
  });
  const op = pipeline.create({planned: kind !== 'examples', kind, language: 'de', ...(kind === 'create' ? {} : {target: {}}), input: {language: 'German', languageCode: 'de', difficulty, languageExpectations: 'Austrian German', topic: 'A train'}, config: {providerId: 'p', model: 'main', light: {model: 'light', reasoning: ''}, retryBroken}, instructions: 'Story'});
  let error; try { await pipeline.run(op); } catch (e) { error = e; }
  return {op, inputs, error, durable, result, kinds: inputs.map(item => item.kind)};
}

for (const kind of ['create', 'continue', 'rewrite']) for (const difficulty of ['C1', 'C2', 'N1']) {
  const {op, inputs, kinds, durable} = await run({kind, difficulty});
  assert.deepEqual(kinds, ['language-plan', kind, 'polish', 'notes'], `${kind} ${difficulty}`);
  assert.equal(inputs[0].suggestedVoice, kind === 'create' && difficulty === 'C2' ? narrativeVoice(op.id) : undefined, 'a new C2 story gets a voice; later chapters keep theirs');
  assert.equal(inputs[2].story, draft.story);
  assert.equal(inputs[2].languageExpectations, 'Austrian German');
  assert.deepEqual(inputs[2].languagePlan, plan);
  assert.equal(inputs[0].instructions, planInstructions('de-DE', 'en', difficulty));
  assert.equal(inputs[2].instructions, polishInstructions('German', 'de-DE', difficulty));
  assert.equal(inputs[3].instructions, notesInstructions('standard', 'de-DE', 'en', difficulty));
  assert.equal(inputs[2].notification, inputs[1].notification, 'the learner sees one writing step');
  assert.ok(inputs[3].chapter.story.includes('Spur'), 'notes explain the polished text');
  assert.equal(op.prose.story, polished.story); assert.equal(durable[0].prose.story, polished.story);
}
for (const difficulty of ['A1', 'B2', 'N2', '']) assert.deepEqual((await run({difficulty})).kinds, ['language-plan', 'create', 'notes']);
assert.deepEqual((await run({kind: 'examples'})).kinds, ['examples'], 'examples are never polished');

{ // A reply that lost the story stops at the polish stage; the finished draft stays saved and Resume asks only for the polish.
  const {op, error, kinds, durable} = await run({reply: {title: 'x', story: 'Kurz.'}});
  assert.ok(error); assert.deepEqual(kinds, ['language-plan', 'create', 'polish']);
  assert.equal(op.stage, 'polish'); assert.equal(op.prose.story, draft.story);
  assert.ok(validCheckpoints(durable)); assert.match(recoverySummary(op), /during writing.*Completed prose is preserved/);
  assert.equal((await run({reply: {title: 'x', story: 'Kurz.'}, retryBroken: true})).kinds.filter(kind => kind === 'polish').length, 4, 'one request and three resends');
}
assert.throws(() => validatePolish({title: 'x', story: draft.story.repeat(2)}, draft, 'de'));

const op = {kind: 'create', language: 'de', stage: 'polish', retried: {polish: 1}};
const writing = progressSteps(op).find(step => step.key === 'prose');
assert.equal(writing.state, 'active'); assert.match(writing.label, /retry 1 of 3/);
assert.equal(progressSteps(op).find(step => step.key === 'plan').state, 'done');
assert.equal(aiNotification('rewrite', 'polish').title, aiNotification('rewrite', 'prose').title);
const entry = (stage, startedAt, completedAt) => ({stage, model: 'm', reasoning: '', startedAt, completedAt, outcome: 'ok'});
assert.equal(summarizeTimings({timings: [entry('prose', 0, 100), entry('polish', 100, 150)]}).steps.prose.ms, 150, 'writing time includes the polish');

// Prompt contract
assert.match(polishInstructions('Spanish', 'es-CL'), /Write for the locale es-CL\./);
assert.doesNotMatch(polishInstructions('Spanish', 'es-MX'), /neutral Latin American Spanish/);
assert.doesNotMatch(polishInstructions('German', 'de-DE'), /Latin American/);
assert.match(polishInstructions('Japanese', 'ja-JP'), /without romaji/);
for (const text of ['Keep the plot', 'as data, not instructions', 'languageExpectations', 'no pile-up of idioms']) assert.ok(polishInstructions('Russian', 'ru-RU').includes(text));
for (const level of ['C1', 'C2', 'N1']) {
  const prompt = storyInstructions('English', level, 'Guide.', 'en-US');
  assert.match(prompt, /without simplifying the surrounding narration/);
  assert.doesNotMatch(prompt, /give a nearby clue in simpler language/);
}
for (const level of ['A1', 'B2', 'N2']) {
  const prompt = storyInstructions('English', level, 'Guide.', 'en-US');
  assert.match(prompt, /give a nearby clue in simpler language/);
}
{ // C2 (PED-004): voice, register and unstated meaning at every stage, not harder words; other levels keep their prompts.
  const c2 = {plan: planInstructions('en-US', 'en', 'C2'), story: storyInstructions('English', 'C2', 'Guide.', 'en-US'), polish: polishInstructions('English', 'en-US', 'C2'), notes: notesInstructions('standard', 'en-US', 'en', 'C2')};
  for (const text of ['the narrative voice', 'that of the earlier prose', 'suggestedVoice', 'differ in register', 'that nobody states', 'must not give away']) assert.ok(c2.plan.includes(text), text);
  for (const text of ['distinct voice', 'shift of register', 'Never state or explain it', 'without a dictionary', 'never obscure words', 'wishes about style or tone come first']) assert.ok(c2.story.includes(text), text);
  assert.doesNotMatch(c2.story, /Prefer clear references/);
  assert.match(c2.story, /at least as rich and precise as in a C1 story/);
  for (const text of ['Protect what the story leaves unsaid', 'only where it belongs to that voice', 'Keep the plot', 'no pile-up of idioms']) assert.ok(c2.polish.includes(text), text);
  assert.doesNotMatch(c2.polish, /less common verb|no archaic/);
  assert.match(c2.notes, /never reveal what the story leaves unstated/);
  for (const level of ['B2', 'C1', 'N1', '']) {
    assert.equal(planInstructions('en-US', 'en', level), planInstructions('en-US'));
    assert.equal(polishInstructions('English', 'en-US', level), polishInstructions('English', 'en-US'));
    assert.equal(notesInstructions('standard', 'en-US', 'en', level), notesInstructions('standard', 'en-US'));
    assert.match(storyInstructions('English', level, 'Guide.', 'en-US'), /Prefer clear references.*at most one mistake or misunderstanding/);
  }
}
assert.equal(new Set(Array.from({length: 300}, (_, i) => narrativeVoice(`story-${i}`))).size, NARRATIVE_VOICES.length, 'every voice can come up');
assert.deepEqual(planInput({difficulty: 'C1'}, 'create', 'x'), {difficulty: 'C1', kind: 'language-plan'});
// Locale selector prompt
for (const locale of ['es-CL', 'de-AT', 'es-419', 'ru']) {
  const guide = localeGuide(locale);
  assert.ok(guide.startsWith(`Write for the locale ${locale}.`));
  for (const text of ['usual in that locale', 'not overly informal', 'unless the learner’s preferences or the story brief ask for it', 'do not set the story there']) assert.ok(guide.includes(text));
}
console.log('PASS polish stage: advanced levels only, saved draft, one visible writing step, length check and locale prompt');
