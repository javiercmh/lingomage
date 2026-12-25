// A Continue or Rewrite saved before its story summaries, and Retry after an offline start.
import assert from 'node:assert/strict';
import { createPipeline } from '../js/generation/generation-pipeline.js';
import { recoverySummary } from '../js/generation/generation-errors.js';
import { PROMPT_VERSION } from '../js/generation/prompts.js';
import { SAFEGUARD_VERSION } from '../js/generation/learning-validation.js';
import { validCheckpoints } from '../js/core/workspace-storage.js';
const { bridge, loadFactory, deps, stubDom } = await import('./support/factory-harness.mjs');
const createCheckpointRecovery = await loadFactory('js/generation/checkpoint-recovery.js', 'createCheckpointRecovery');
const createContextStep = await loadFactory('js/reader/story-context.js', 'createContextStep');
globalThis.requestAnimationFrame = fn => fn();

const lost = () => Object.assign(Error('The connection failed.'), { code: 'network' });
const story = { id: 'S', chapters: [{ id: 'c1', versions: [{ id: 'v1', title: 'One', story: 'Eins.' }] }, { id: 'c2', versions: [{ id: 'v2', title: 'Two', story: 'Zwei.' }] }] };
const entries = [{ chapterId: 'c1', versionId: 'v1' }, { chapterId: 'c2', versionId: 'v2' }];
const spec = { kind: 'continue', needsContext: true, planned: true, language: 'de-DE', promptVersion: PROMPT_VERSION, instructions: 'Write.', input: { language: 'German', difficulty: 'B2' },
  config: { providerId: 'p', model: 'm', memory: { providerId: 'p', model: 'm' } }, target: { storyId: 'S', pathId: 'path', entries, chapterId: 'c2', sourceVersionId: 'v2' } };

function contextStep(prepareStoryMemory) {
  return createContextStep({ state: { stories: [story] }, normalizeChapters: item => item.chapters, prepareStoryMemory, recentProse: text => text,
    releaseSavedInference: async () => {}, releaseInvalidReaderResponse: async () => {} });
}

{ // The request is saved before the summaries; after a reload, Retry prepares them and goes on.
  let online = false, saved = [], planInput;
  const io = {
    persist: value => { saved = structuredClone(value); assert.ok(validCheckpoints(saved)); }, apply() {},
    prepareContext: contextStep(async () => { if (!online) throw lost(); return { events: [] }; }),
    ai: { async start(args) { planInput ||= JSON.parse(args.input); throw Object.assign(Error('stop here'), { code: 'refused' }); }, async wait() {}, async acknowledge() {}, async cancel() {} }
  };
  const pipeline = createPipeline({ ...io, records: [] }), op = pipeline.create(spec);
  await assert.rejects(pipeline.run(op));
  assert.deepEqual([saved[0].stage, saved[0].failure.category], ['context', 'connection']);
  assert.match(recoverySummary(saved[0]), /during story context\. The AI service could not be reached/);
  online = true;
  const records = structuredClone(saved);
  await assert.rejects(createPipeline({ ...io, records }).run(records[0]), /stop here/);
  assert.equal(records[0].stage, 'plan', 'the context is not prepared twice');
  assert.equal(planInput.previousStory ?? planInput.recentProse ?? records[0].input.recentProse, 'Zwei.');
  assert.deepEqual(records[0].input.storyMemory, { events: [] });
}
{ // Cancelling during the summaries stops them and drops the saved request.
  let stop;
  const pipeline = createPipeline({ records: [], persist() {}, apply() {}, ai: {},
    prepareContext: () => ({ done: new Promise((_, reject) => stop = reject), cancel: () => stop(Error('Request cancelled.')) }) });
  const op = pipeline.create(spec), run = pipeline.run(op);
  await pipeline.cancel();
  await assert.rejects(run, error => error.code === 'generation_cancelled');
  assert.deepEqual(pipeline.records, []);
}

{ // A queued Rewrite gets the chapter being rewritten and only the chapters before it.
  let asked;
  const step = contextStep(async (_, followed) => { asked = followed; return { events: [] }; });
  const fields = await step({ ...spec, kind: 'rewrite', target: { ...spec.target, index: 1 } }).done;
  assert.deepEqual(asked, [entries[0]]);
  assert.deepEqual([fields.currentChapter, fields.recentProse], [{ title: 'Two', story: 'Zwei.' }, 'Eins.']);
  const records = [];
  let input;
  const pipeline = createPipeline({ records, persist() {}, apply() {}, prepareContext: step,
    ai: { async start(args) { input = JSON.parse(args.input); throw Object.assign(Error('stop here'), { code: 'refused' }); }, async wait() {}, async acknowledge() {}, async cancel() {} } });
  await assert.rejects(pipeline.run(pipeline.create({ ...spec, kind: 'rewrite', target: { ...spec.target, index: 1 } })), /stop here/);
  assert.deepEqual(records[0].input.currentChapter, { title: 'Two', story: 'Zwei.' });
  assert.ok(input);
}
{ // The story is gone by the time of Retry: nothing is sent, and the saved request can still be discarded.
  const records = [];
  const pipeline = createPipeline({ records, persist() {}, apply() {}, ai: {}, prepareContext: contextStep(async () => ({ events: [] })) });
  const op = pipeline.create({ ...spec, target: { ...spec.target, storyId: 'gone' } });
  await assert.rejects(pipeline.run(op), /no longer exists/);
  assert.equal(records[0].stage, 'context');
  await pipeline.discard(records[0]);
  assert.deepEqual(records, []);
}

// Saved while the model list could not load: Retry reads it first, and only once.
const levels = ['low', 'medium', 'high'];
const list = [{ id: 'm', name: 'Main', reasoningLevels: levels }, { id: 'light', name: 'Light', reasoningLevels: levels }];
function offlineOp() {
  return { id: 'op', kind: 'create', method: 'draft-first', stage: 'draft', promptVersion: PROMPT_VERSION, safeguardVersion: SAFEGUARD_VERSION,
    config: { providerId: 'p', model: 'm', effortPending: true, light: null, memory: { providerId: 'p', model: 'm' } } };
}
function recovery(op) {
  const runs = [], state = { stories: [], models: [], model: 'm', lightModel: 'light', providerId: 'p', readerEditDraft: null };
  const runtime = { readerGeneration: null, pipeline: { records: [op], busy: false, async run(item) { runs.push(structuredClone(item.config)); this.records.splice(0); },
    async discard() { this.records.splice(0); } } };
  const api = createCheckpointRecovery(deps({ $: stubDom().$, LANGUAGES: {}, state, runtime, aiSession: { run: fn => fn() }, setReaderGeneration() {} }));
  return { api, runs, state, runtime };
}
{
  let answer, lookups = 0;
  bridge.ai.models = () => { lookups++; return new Promise(resolve => answer = resolve); };
  const op = offlineOp(), { api, runs, state } = recovery(op);
  const first = api.resumeCheckpoint(op), second = api.resumeCheckpoint(op);
  answer({ models: list }); await Promise.all([first, second]);
  assert.equal(lookups, 1);
  assert.equal(runs.length, 1, 'a second tap during the lookup does nothing');
  const [config] = runs;
  assert.equal(config.effortPending, undefined);
  assert.ok(levels.includes(config.reasoning) && levels.includes(config.editReasoning), 'recommended efforts');
  assert.equal(config.light.model, 'light');
  assert.equal(config.memory.model, 'light', 'story summaries use the light model, as when saved online');
  assert.equal(state.models.length, 2);
}
{ // Discarded while the list loads: nothing runs.
  let answer;
  bridge.ai.models = () => new Promise(resolve => answer = resolve);
  const op = offlineOp(), { api, runs, runtime } = recovery(op);
  const retry = api.resumeCheckpoint(op);
  await runtime.pipeline.discard(op); answer({ models: list }); await retry;
  assert.deepEqual(runs, []);
}
{ // The list still cannot load: the run goes on, to report it, and the efforts stay pending.
  bridge.ai.models = async () => { throw lost(); };
  const op = offlineOp(), { api, runs } = recovery(op);
  await api.resumeCheckpoint(op);
  assert.equal(runs[0].effortPending, true);
}
{ // After a restart the Create form shows the queued story's language: it is saved as a locale.
  const createGenerationResults = await loadFactory('js/generation/generation-results.js', 'createGenerationResults');
  const { $ } = stubDom(), runtime = {};
  const saved = [{ id: 'op', kind: 'create', language: 'de-DE', input: { difficulty: 'B2', scope: 'scene', topic: 'Markt' } }];
  createGenerationResults(deps({ $, state: {}, runtime, readingDescription: language => language, workspaceStorage: { load: () => ({ status: 'ok', value: saved }) } })).initializePipeline();
  assert.deepEqual([$('language').value, $('topic').value], ['de', 'Markt']);
}
console.log('queued chapters: ok');
