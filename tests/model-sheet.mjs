// Settings → AI models: the model rows and the sheet that picks a model with its effort (js/generation/model-sheet.js).
import assert from 'node:assert/strict';
import { loadFactory, stubDom } from './support/factory-harness.mjs';

const { modelParts } = await import('../js/generation/model-sheet.js');
assert.deepEqual(modelParts({ name: 'Gemini · x', group: 'Gemini', label: 'x' }, 'combined'), { group: 'Gemini', label: 'x' });
assert.deepEqual(modelParts({ name: 'Gemini · x' }, 'combined'), { group: 'Gemini', label: 'x' }, 'older hosts only give a Combined name');
assert.deepEqual(modelParts({ name: 'a · b' }, 'openrouter'), { group: '', label: 'a · b' }, 'single-provider names stay whole');

const create = await loadFactory('js/generation/model-sheet.js', 'createModelSheet');
function fixture(given = {}) {
  const dom = stubDom(); globalThis.document = dom.document;
  const state = { providerId: 'combined', model: '', reasoning: '', lightModel: '', lightReasoning: '', models: [
    { id: 'a', name: 'ChatGPT · GPT-6.2-Sol', group: 'ChatGPT', label: 'GPT-6.2-Sol', reasoningLevels: ['low', 'high'] },
    { id: 'b', name: 'Gemini · plain', group: 'Gemini', label: 'plain', reasoningLevels: [] }], ...given };
  const saved = { count: 0, ok: true };
  const sheet = create({ $: dom.$, state, SUGGESTED_MODELS: { story: 'gpt-6.2-sol', light: 'gpt-6-luna' }, trySaveSettings: () => { saved.count++; return saved.ok; } });
  const all = node => [node, ...(node.children || []).flatMap(all)];
  const nodes = () => all({ children: dom.$('model-dialog-list').children });
  return { ...dom, state, saved, sheet, nodes, dialog: dom.$('model-dialog'), text: id => dom.$(id).textContent,
    open: which => dom.$(`${which}-model-open`).dispatch('click'), press: key => nodes().find(node => node.dataset?.key === key).dispatch('click') };
}
{
  const f = fixture(); f.sheet.paint();
  assert.equal(f.text('story-model-value'), 'Choose a model'); assert.equal(f.text('light-model-value'), 'Same as story model');
  await f.open('story'); assert.equal(f.dialog.open, true);
  assert.deepEqual(f.nodes().filter(n => n.className === 'settings-section-label').map(n => n.textContent), ['ChatGPT', 'Gemini']);
  assert.equal(f.nodes().filter(n => n.className === 'model-tag').length, 1, 'a Combined model is recognized as suggested by its label');
  await f.press('model:a'); assert.equal(f.state.model, 'a'); assert.equal(f.dialog.open, true, 'stays open for the effort');
  await f.press('effort:low'); assert.equal(f.state.reasoning, 'low'); assert.equal(f.text('story-model-value'), 'GPT-6.2-Sol · Low effort');
  await f.press('model:b'); assert.equal(f.state.reasoning, '', 'an effort the model lacks is cleared'); assert.equal(f.dialog.open, false, 'nothing more to choose');
  assert.equal(f.saved.count, 3);
}
{
  const f = fixture({ model: 'a' });
  await f.open('light'); assert.equal(f.$('light-tasks').hidden, true);
  await f.press('model:b'); assert.equal(f.state.lightModel, 'b'); assert.equal(f.dialog.open, true); assert.equal(f.$('light-tasks').hidden, false);
  await f.press('model:'); assert.equal(f.state.lightModel, ''); assert.equal(f.dialog.open, false);
}
{
  const f = fixture(); f.saved.ok = false; await f.open('story'); await f.press('model:a');
  assert.equal(f.dialog.open, false, 'a failed save closes the sheet so its notice is visible');
  const none = fixture(); await none.open('story'); none.state.models = []; none.sheet.paint();
  assert.equal(none.dialog.open, false); assert.equal(none.$('story-model-open').disabled, true);
  const blocked = fixture({ storageBlocked: true }); blocked.sheet.paint(); await blocked.open('story');
  assert.equal(blocked.dialog.open, false); assert.equal(blocked.$('light-model-open').disabled, true);
}
console.log('PASS model rows and sheet');
