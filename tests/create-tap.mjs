// Generate answers the tap at once: the card is shown while App² still loads the model list from the network,
// a second tap starts nothing, and Cancel works before any request exists (js/screens/create-flow.js).
import assert from 'node:assert/strict';
import { loadFactory, deps, stubDom, bridge } from './support/factory-harness.mjs';

const createCreateFlow = await loadFactory('js/screens/create-flow.js', 'createCreateFlow');
const tick = () => new Promise(resolve => setImmediate(resolve));

function harness({ background = false, model = 'm' } = {}) {
  let finishModels, failModels, calls = 0, releaseBackground;
  const started = [], statuses = [], toasts = [], stopped = [];
  Object.assign(bridge.ai, {
    available: true,
    providers: async () => ({ providers: [{ id: 'chatgpt', connected: true }] }),
    models: () => { calls++; return new Promise((resolve, reject) => { finishModels = () => resolve({ models: [{ id: 'm', name: 'M', reasoningLevels: [] }] }); failModels = reject; }); }
  });
  const { $ } = stubDom();
  $('loading-card').hidden = true; $('story-form').hidden = false; $('language').value = 'de'; $('difficulty').value = 'A1';
  const runtime = { pipeline: { records: [] }, backgroundRun: background ? {} : null, creatingStory: false };
  const state = { providerId: 'chatgpt', model, models: [], languageLocales: {}, requestId: background ? 'context' : null };
  const views = [];
  const flow = createCreateFlow(deps({
    $, setView: name => views.push(name), state, runtime, signals: { ranked: () => [] }, LANGUAGES: { de: 'German' }, PROFILE_DEFINITIONS: { version: '1' }, guideFor: () => '', noteParts: () => 1,
    createProgressRoot: () => ({ dataset: {} }), storyInput: () => '{"topic":"Markt"}', toast: message => toasts.push(message),
    setReaderGeneration: value => statuses.push(value), renderCheckpointRecovery() {}, renderReaderGeneration() {},
    notifyStopped: kind => stopped.push(kind), showOperationResult() {}, runContentOperation: async spec => { started.push(spec); return {}; },
    stopBackgroundContext: () => new Promise(resolve => { releaseBackground = () => { runtime.backgroundRun = null; state.requestId = null; resolve(); }; })
  }));
  return { $, flow, views, runtime, started, statuses, toasts, stopped, calls: () => calls, models: () => finishModels(), fail: error => failModels(error), background: () => releaseBackground(),
    card: () => ({ card: !$('loading-card').hidden, form: !$('story-form').hidden }) };
}

{ // Words picked in Profile join the prompt as one line, after the learner's own text; a second pick replaces it.
  const h = harness(), topic = h.$('topic'); topic.value = 'Ein Markt am Meer'; topic.maxLength = 1200; topic.disabled = false;
  assert.equal(h.flow.writeWithWords('de', ['zögern', 'heimlich']), true);
  assert.equal(topic.value, 'Ein Markt am Meer\nInclude the following vocabulary: zögern, heimlich');
  h.flow.writeWithWords('de', ['das Tau']);
  assert.equal(topic.value, 'Ein Markt am Meer\nInclude the following vocabulary: das Tau');
  topic.value = 'Practise das Tau and more'; h.flow.writeWithWords('ja', ['縁側', '湯気']);
  assert.equal(topic.value, 'Practise das Tau and more\nInclude the following vocabulary: 縁側、湯気', 'an edited line is the learner’s own');
  assert.equal(h.$('language').value, 'ja');
  // Without an idea yet, the first line is left free and the cursor waits there.
  topic.value = ''; topic.setSelectionRange = (from, to) => { topic.cursor = [from, to]; }; h.flow.writeWithWords('de', ['das Tau']);
  assert.equal(topic.value, '\nInclude the following vocabulary: das Tau'); assert.deepEqual(topic.cursor, [0, 0]);
  topic.value = `Ein Markt${topic.value}`; h.flow.writeWithWords('de', ['heimlich']);
  assert.equal(topic.value, 'Ein Markt\nInclude the following vocabulary: heimlich'); assert.deepEqual(topic.cursor, [9, 9], 'the cursor follows the idea');
  const kept = topic.value; topic.maxLength = 60;
  assert.equal(h.flow.writeWithWords('ja', ['縁'.repeat(80)]), false); assert.equal(topic.value, kept); assert.equal(h.toasts.length, 1);
  h.runtime.creatingStory = true; topic.maxLength = 1200;
  assert.equal(h.flow.writeWithWords('ja', ['湯気']), false); assert.equal(topic.value, kept); assert.equal(h.views.at(-1), 'create');
}
{ // The card is there before anything is awaited; a second tap starts nothing.
  const h = harness();
  const first = h.$('story-form').dispatch('submit');
  assert.deepEqual(h.card(), { card: true, form: false }, 'the card answers the tap');
  await tick();
  await h.$('story-form').dispatch('submit');
  assert.equal(h.calls(), 1, 'one model lookup'); assert.deepEqual(h.card(), { card: true, form: false });
  h.models(); await first;
  assert.equal(h.started.length, 1); assert.deepEqual(h.card(), { card: false, form: true });
}
{ // Cancel while the model list loads: no request, no stop notice, and a late list changes nothing.
  const h = harness();
  const run = h.$('story-form').dispatch('submit'); await tick();
  await h.$('cancel-generation').dispatch('click'); await run;
  assert.deepEqual(h.card(), { card: false, form: true }); assert.equal(h.toasts.length, 1); assert.equal(h.stopped.length, 0); assert.equal(h.statuses.at(-1), null);
  h.models(); await tick();
  assert.equal(h.started.length, 0); assert.equal(h.runtime.creatingStory, false);
}
{ // A model list that fails returns to the form with the reason.
  const h = harness();
  const run = h.$('story-form').dispatch('submit'); await tick();
  h.fail(new Error('The connection failed.')); await run;
  assert.deepEqual(h.card(), { card: false, form: true }); assert.match(h.$('form-error').textContent, /connection failed/i); assert.equal(h.started.length, 0);
}
{ // Story context prepared in the background is stopped behind the card too.
  const h = harness({ background: true });
  const run = h.$('story-form').dispatch('submit');
  assert.deepEqual(h.card(), { card: true, form: false });
  h.background(); await tick(); h.models(); await run;
  assert.equal(h.started.length, 1);
}
{ // A service that cannot be reached may fail the model list only as 'models' (iOS): the chosen model is still used, so
  // the run can save the request for Retry. With no chosen model there is nothing to save.
  for (const code of ['models', 'timeout']) {
    const h = harness();
    const run = h.$('story-form').dispatch('submit'); await tick();
    h.fail(Object.assign(new Error('Could not load models.'), { code })); await run;
    assert.equal(h.started.length, 1, code); assert.equal(h.started[0].config.model, 'm');
  }
  const refused = harness();
  const refusedRun = refused.$('story-form').dispatch('submit'); await tick();
  refused.fail(Object.assign(new Error('Sign in again.'), { code: 'authentication' })); await refusedRun;
  assert.equal(refused.started.length, 0);
  const empty = harness({ model: '' });
  const stoppedRun = empty.$('story-form').dispatch('submit'); await tick();
  empty.fail(Object.assign(new Error('Could not load models.'), { code: 'models' })); await stoppedRun;
  assert.equal(empty.started.length, 0); assert.match(empty.$('form-error').textContent, /Could not load models/);
}
console.log('PASS Generate shows the card at once, ignores a second tap, and can be cancelled before the first request');
{ // No reading level: Story settings opens calmly, the field itself says so and takes focus; nothing starts and no generation failure is reported.
  const h = harness(); h.$('difficulty').value = ''; h.$('create-settings-dialog').open = false;
  let focused = false; h.$('difficulty').focus = () => { focused = true; };
  await h.$('story-form').dispatch('submit');
  assert.equal(h.$('create-settings-dialog').open, true, 'Story settings opens to reveal the level field');
  assert.equal(h.$('difficulty-error').textContent, 'Choose a reading level before generating.');
  assert.equal(h.$('difficulty').getAttribute('aria-invalid'), 'true'); assert.equal(focused, true);
  assert.equal(h.$('form-error').textContent, ''); assert.equal(h.calls(), 0); assert.deepEqual(h.card(), { card: false, form: true });
  h.$('language').dispatch('change'); // a new language repopulates the levels, so the old error goes
  assert.equal(h.$('difficulty-error').textContent, ''); assert.equal(h.$('difficulty').getAttribute('aria-invalid'), null);
}
