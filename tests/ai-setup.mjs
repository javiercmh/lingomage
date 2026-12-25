// Set up AI: Settings → AI models (js/generation/model-settings.js) and the Create form
// (js/screens/create-flow.js) offer App² Settings → AI only on hosts that report ai.settingsSupported().
import assert from 'node:assert/strict';
import { loadFactory, deps, stubDom, bridge } from './support/factory-harness.mjs';

const createModelSettings = await loadFactory('js/generation/model-settings.js', 'createModelSettings');
const createCreateFlow = await loadFactory('js/screens/create-flow.js', 'createCreateFlow');

function host({ supported, connected = false }) {
  let opened = 0;
  Object.assign(bridge.ai, {
    available: true,
    providers: async () => ({ providers: [{ id: 'chatgpt', connected }] }),
    models: async () => ({ models: [{ id: 'm', name: 'M', reasoningLevels: [] }] }),
    settingsSupported: supported === undefined ? undefined : async () => { if (supported instanceof Error) throw supported; return supported; },
    openSettings: async () => { opened++; return true; }
  });
  return { opened: () => opened };
}

function settings() {
  const { $ } = stubDom();
  const helper = $('ai-setup-helper');
  $('ai-setup').querySelector = () => helper;
  const state = { providerId: '', model: '', reasoning: '', models: [] };
  const api = createModelSettings(deps({ $, state, modelSheet: { paint() {}, close() {} }, PREFERRED_MODEL: 'm', trySaveSettings: () => true }));
  return { $, helper, api };
}

for (const [name, supported, shown] of [['supporting host', true, true], ['older host', false, false], ['host without the method', undefined, false], ['failing probe', new Error('timeout'), false]]) {
  const fake = host({ supported });
  const { $, helper, api } = settings();
  await api.refreshModels();
  assert.equal($('ai-setup').hidden, false, `${name}: the setup card is shown`);
  assert.equal($('ai-setup-open').hidden, !shown, `${name}: Set up AI is ${shown ? 'shown' : 'hidden'}`);
  assert.match(helper.textContent, shown ? /^Connect an AI service in App²/ : /^Open App² → Settings → AI/, `${name}: helper text`);
  if (shown) { await $('ai-setup-open').dispatch('click'); assert.equal(fake.opened(), 1, 'the button opens App² Settings → AI'); }
}

{ // A connection made in App² hides both buttons on the next refresh.
  host({ supported: true, connected: true });
  const { $, api } = settings();
  $('ai-setup-open').hidden = false; $('form-ai-setup').hidden = false;
  await api.refreshModels();
  assert.equal($('ai-setup').hidden, true); assert.equal($('form-ai-setup').hidden, true);
}

{ // A failed open is reported where the button is.
  host({ supported: true });
  bridge.ai.openSettings = async () => { throw new Error('AI settings can only be opened while the app is on screen.'); };
  const { $, helper, api } = settings();
  await api.refreshModels();
  await $('ai-setup-open').dispatch('click');
  await new Promise(resolve => setImmediate(resolve));
  assert.match(helper.textContent, /on screen/);
}

{ // A model list that fails to load (network) offers Try again, not setup; a later success clears it.
  host({ supported: true, connected: true });
  let fail = true;
  bridge.ai.models = async () => { if (fail) throw Object.assign(new Error('The connection failed.'), { code: 'network' }); return { models: [{ id: 'm', name: 'M', reasoningLevels: [] }] }; };
  const { $, api } = settings();
  await api.refreshModels();
  assert.equal($('ai-models-error').hidden, false, 'the load error is shown');
  assert.equal($('ai-setup').hidden, true, 'the setup card is not shown for a connected provider');
  assert.equal($('model-controls').hidden, true);
  fail = false;
  await $('ai-models-retry').dispatch('click');
  assert.equal($('ai-models-error').hidden, true, 'Try again reloads and clears the error');
  assert.equal($('model-controls').hidden, false);
}

for (const [supported, shown] of [[true, true], [false, false]]) {
  const fake = host({ supported });
  const { $ } = stubDom(); $('difficulty').value = 'A1';
  const state = { providerId: '', model: 'm', models: [] };
  createCreateFlow(deps({ $, state, runtime: {}, createProgressRoot: () => ({ dataset: {} }), setReaderGeneration() {}, renderCheckpointRecovery() {}, renderReaderGeneration() {} }));
  await $('story-form').dispatch('submit');
  assert.equal($('form-ai-setup').hidden, !shown, `Create form: Set up AI ${shown ? 'shown' : 'hidden'}`);
  assert.match($('form-error').textContent, shown ? /^Connect an AI service in App²/ : /^Open App² → Settings → AI/);
  if (shown) { await $('form-ai-setup').dispatch('click'); assert.equal(fake.opened(), 1); }
}
{
  host({ supported: true });
  bridge.ai.hostSettings = async () => ({ providers: [] });
  const { $, api } = settings();
  await api.refreshModels();
  assert.equal($('ai-setup').hidden, true, 'standalone connections replace the App² setup card');
  assert.equal($('ai-settings').hidden, true, 'no empty model header until connected');
  host({ supported: true, connected: true });
  await api.refreshModels();
  assert.equal($('ai-settings').hidden, false);
  assert.equal($('model-controls').hidden, false);
  delete bridge.ai.hostSettings;
}
// The Create card: what is missing, where its button goes, and hidden once ready or unknown.
{
  const events = [];
  globalThis.window.dispatchEvent = event => { events.push(event.type); return true; };
  const fake = host({ supported: true });
  let { $, api } = settings();
  await api.refreshModels();
  assert.equal($('ai-setup-card').hidden, false, 'no service: the card shows');
  assert.equal($('ai-setup-card-open').hidden, false);
  assert.equal($('create-ai-note').hidden, true, 'the card replaces the note');
  await $('ai-setup-card-open').dispatch('click');
  assert.equal(fake.opened(), 1, 'App² hosts open Settings → AI');

  host({ supported: false });
  ({ $, api } = settings());
  await api.refreshModels();
  assert.equal($('ai-setup-card').hidden, false);
  assert.equal($('ai-setup-card-open').hidden, true, 'older hosts get directions only');

  bridge.ai.hostSettings = async () => ({ providers: [] });
  await api.refreshModels();
  await $('ai-setup-card-open').dispatch('click');
  assert.deepEqual(events, ['lingomage:services'], 'integrated hosts open LingoMage Settings');
  delete bridge.ai.hostSettings;

  for (const [integrated, shown] of [[true, true], [false, false]]) {
    host({ supported: true });
    bridge.ai.available = false;
    if (integrated) bridge.ai.hostSettings = async () => ({ providers: [] });
    await api.refreshModels();
    assert.equal($('ai-setup-card-open').hidden, !shown, `no AI bridge: button ${shown ? 'shown' : 'hidden'}`);
    delete bridge.ai.hostSettings;
  }

  host({ supported: true, connected: true });
  await api.refreshModels();
  assert.equal($('ai-setup-card').hidden, true, 'the card is hidden until the model sheet says a model is missing');

  bridge.ai.providers = async () => { throw new Error('network'); };
  $('ai-setup-card').hidden = false;
  await api.refreshModels();
  assert.equal($('ai-setup-card').hidden, true, 'an unknown state offers Try again, not setup');
}
console.log('PASS Set up AI is offered only where App² can open Settings → AI, opens it, reports a failed open and hides once a provider connects; a failed model list offers Try again instead');
