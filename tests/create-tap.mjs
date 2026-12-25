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
  createCreateFlow(deps({
    $, state, runtime, signals: { ranked: () => [] }, LANGUAGES: { de: 'German' }, PROFILE_DEFINITIONS: { version: '1' }, guideFor: () => '', noteParts: () => 1,
    createProgressRoot: () => ({ dataset: {} }), storyInput: () => '{"topic":"Markt"}', toast: message => toasts.push(message),
    setReaderGeneration: value => statuses.push(value), renderCheckpointRecovery() {}, renderReaderGeneration() {},
    notifyStopped: kind => stopped.push(kind), showOperationResult() {}, runContentOperation: async spec => { started.push(spec); return {}; },
    stopBackgroundContext: () => new Promise(resolve => { releaseBackground = () => { runtime.backgroundRun = null; state.requestId = null; resolve(); }; })
  }));
  return { $, runtime, started, statuses, toasts, stopped, calls: () => calls, models: () => finishModels(), fail: error => failModels(error), background: () => releaseBackground(),
    card: () => ({ card: !$('loading-card').hidden, form: !$('story-form').hidden }) };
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
