// Settings → AI models: the model rows and the sheet that picks a model with its effort (js/generation/model-sheet.js).
import assert from 'node:assert/strict';
import { loadFactory, stubDom } from './support/factory-harness.mjs';

const { modelParts } = await import('../js/core/model-suggestions.js');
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
  const sheet = create({ $: dom.$, state, trySaveSettings: () => { saved.count++; return saved.ok; } });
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
  const tasks = () => f.nodes().filter(n => n.className === 'light-tasks');
  const boxes = () => f.nodes().filter(n => n.dataset?.key?.startsWith('task:'));
  await f.open('light'); assert.equal(tasks().length, 0, 'Same as story model has no tasks');
  await f.press('model:b'); assert.equal(f.state.lightModel, 'b'); assert.equal(f.dialog.open, true);
  const card = f.nodes().find(n => n.className === 'model-choice on');
  assert.equal(card.children.at(-1).className, 'light-tasks', 'the tasks sit in the chosen model\'s card, not after the list');
  assert.deepEqual(boxes().map(n => [n.dataset.key, n.checked]), [['task:notes', false], ['task:readings', false], ['task:memory', false], ['task:explanations', false], ['task:examples', false]].map(([k]) => [k, ['task:notes', 'task:readings', 'task:memory'].includes(k)]), 'the default tasks are ticked');
  const examples = boxes().find(n => n.dataset.key === 'task:examples'); examples.checked = true; await examples.dispatch('change');
  assert.deepEqual(f.state.lightTasks, ['notes', 'readings', 'memory', 'examples']);
  const notes = boxes().find(n => n.dataset.key === 'task:notes'); notes.checked = false; await notes.dispatch('change');
  assert.deepEqual(f.state.lightTasks, ['readings', 'memory', 'examples'], 'each tick saves in the canonical order');
  f.state.models.push({ id: 'c', name: 'Gemini · other', group: 'Gemini', label: 'other', reasoningLevels: ['low'] }); f.sheet.paint();
  await f.press('model:c'); assert.deepEqual(boxes().filter(n => n.checked).map(n => n.dataset.key), ['task:readings', 'task:memory', 'task:examples'], 'the ticks carry over to another light model');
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
{
  const add = (f, ...models) => f.state.models.push(...models.map(([id, group, label]) => ({ id, name: label, group, label, reasoningLevels: ['low', 'medium', 'high'] })));
  const efforts = f => f.nodes().filter(n => n.className === 'segment').map(n => n.dataset.key.slice(7));
  const starred = f => f.nodes().filter(n => n.className === 'segment' && n.getAttribute('aria-label')).map(n => n.getAttribute('aria-label'));
  const pressed = f => f.nodes().filter(n => n.className === 'segment' && n.getAttribute('aria-pressed') === 'true').map(n => n.dataset.key);
  const f = fixture({ model: 'n' }); add(f, ['n', 'Gemini', 'gemini-4-neon'], ['x', 'ChatGPT', 'other']);
  await f.open('story');
  assert.equal(f.nodes().filter(n => n.className === 'model-tag').length, 2, 'each provider has its own recommended story model');
  assert.deepEqual(efforts(f), ['low', 'medium', 'high'], 'a recommended model offers no provider default');
  assert.deepEqual(starred(f), ['Medium, Recommended']); assert.deepEqual(pressed(f), ['effort:medium'], 'preselected'); assert.equal(f.state.reasoning, '');
  f.sheet.paint(); assert.equal(f.text('story-model-value'), 'gemini-4-neon · Medium effort', 'the row names the effort that is sent');
  await f.press('effort:high'); assert.deepEqual(pressed(f), ['effort:high']); assert.deepEqual(starred(f), ['Medium, Recommended'], 'the star stays on the recommended level');
  await f.press('model:a'); assert.equal(f.state.reasoning, '', 'a newly chosen recommended model starts at its recommended level'); assert.deepEqual(starred(f), ['Low, Recommended']);
  await f.press('model:x'); assert.deepEqual(efforts(f), ['', 'low', 'medium', 'high'], 'other models keep the provider default'); assert.deepEqual(starred(f), []); assert.deepEqual(pressed(f), ['effort:']);
  const terra = fixture({ model: 'a', lightModel: 'l' }); add(terra, ['l', 'ChatGPT', 'GPT-6.1-Terra'], ['h', 'Gemini', 'gemini-4-hydrogen']);
  await terra.open('light');
  assert.equal(terra.nodes().filter(n => n.className === 'model-tag').length, 2, 'each provider has its own recommended light model');
  assert.deepEqual(starred(terra), ['Medium, Recommended']); await terra.press('model:h'); assert.deepEqual(starred(terra), ['Low, Recommended']);
  const light = fixture(); light.state.models.push({ id: 'gemini-4-neon', name: 'gemini-4-neon', reasoningLevels: ['medium'] }); await light.open('light');
  assert.equal(light.nodes().filter(n => n.className === 'model-tag').length, 0, 'a story suggestion does not apply to light tasks');
  const photo = fixture({ imagesSupported: true }); add(photo, ['l', 'ChatGPT', 'GPT-6-Luna'], ['f', 'Gemini', 'gemini-3.5-flash-lite'], ['s', 'Claude', 'claude-sonnet-5-5']); await photo.open('photo');
  assert.equal(photo.nodes().filter(n => n.className === 'model-tag').length, 2, 'each provider has its own recommended photo model; a story or light model is not one');
  { // On a host that reads photos itself, the device is the first, recommended and default choice; AI models lose the tag.
    const device = fixture({ imagesSupported: true, deviceTextRecognition: true }); add(device, ['l', 'ChatGPT', 'GPT-6-Luna']);
    device.sheet.paint(); assert.equal(device.text('photo-model-value'), 'On-device text recognition'); assert.equal(device.$('photo-model-open').hidden, false);
    await device.open('photo');
    const first = device.nodes().find(n => n.className?.startsWith('model-choice'));
    assert.equal(first.className, 'model-choice on', 'the device is chosen by default');
    const texts = node => [node.textContent, ...(node.children || []).flatMap(texts)].filter(Boolean);
    assert.ok(texts(first).includes('On-device text recognition') && texts(first).includes('Recommended'));
    assert.equal(device.nodes().filter(n => n.className === 'model-tag').length, 1, 'only the device is recommended');
    await device.press('model:l'); assert.equal(device.state.photoModel, 'l');
    device.$('photo-model-open').dispatch('click'); await device.press('model:'); assert.equal(device.state.photoModel, '', 'back to the device');
    const noImages = fixture({ imagesSupported: false, deviceTextRecognition: true }); noImages.sheet.paint();
    assert.equal(noImages.$('photo-model-open').hidden, false, 'the device reads photos without AI images');
  }
  await photo.press('model:l'); assert.deepEqual(starred(photo), ['Low, Recommended']); await photo.press('model:f'); assert.deepEqual(starred(photo), ['Low, Recommended']);
}
{
  const levels = ['low', 'medium', 'high'];
  const catalog = [['gpt-6.2-sol', 'ChatGPT'], ['gpt-6.1-terra', 'ChatGPT'], ['gemini-4-neon', 'Gemini'], ['gemini-4-hydrogen', 'Gemini'], ['claude-opus-5-5', 'Claude'], ['claude-sonnet-5-5', 'Claude']]
    .map(([id, group]) => ({ id, name: id, group, label: id, reasoningLevels: levels }));
  const box = f => f.$('model-setup');
  const walk = node => [node, ...(node.children || []).flatMap(walk)];
  const parts = f => walk(box(f)).filter(n => n.textContent && !(n.children || []).length).map(n => n.textContent);
  const key = (f, k) => walk(box(f)).find(n => n.dataset?.key === k);
  const press = (f, className) => walk(box(f)).find(n => n.className?.includes(className)).dispatch('click');
  const pressed = f => walk(box(f)).filter(n => n.dataset?.key?.startsWith('setup:') && n.getAttribute('aria-pressed') === 'true').map(n => n.dataset.key.slice(6));
  const f = fixture({ models: catalog }); f.sheet.paint();
  assert.equal(box(f).hidden, false);
  assert.deepEqual(parts(f).slice(0, 5), ['Recommended setup', 'ChatGPT', 'Gemini', 'Claude', 'Story model'], 'one card offers every provider whose recommended models are connected');
  assert.deepEqual(pressed(f), ['ChatGPT']);
  assert.deepEqual(parts(f).slice(5), ['gpt-6.2-sol · Low', 'Light model', 'gpt-6.1-terra · Medium', 'Use this setup']);
  key(f, 'setup:Claude').dispatch('click');
  assert.deepEqual(pressed(f), ['Claude']); assert.deepEqual(parts(f).slice(-4), ['claude-opus-5-5 · Low', 'Light model', 'claude-sonnet-5-5 · Medium', 'Use this setup'], 'Claude: Opus low for stories, Sonnet medium for light tasks');
  assert.equal(f.state.model, '', 'looking does not choose');
  press(f, 'setup-apply');
  assert.deepEqual([f.state.model, f.state.reasoning, f.state.lightModel, f.state.lightReasoning], ['claude-opus-5-5', '', 'claude-sonnet-5-5', ''], 'the recommended efforts stay unset so they remain preselected');
  assert.equal(f.saved.count, 1); assert.equal(f.text('story-model-value'), 'claude-opus-5-5 · Low effort'); assert.equal(f.text('light-model-value'), 'claude-sonnet-5-5 · Medium effort');
  assert.deepEqual(parts(f), ['Claude recommended', 'In use'], 'applied: one line, no card');
  f.state.lightReasoning = 'high'; f.sheet.paint();
  assert.deepEqual(parts(f), ['Claude recommended', 'Light model differs', 'Use recommended']);
  f.state.lightReasoning = ''; f.state.model = 'gemini-4-neon'; f.sheet.paint();
  assert.deepEqual(parts(f), ['Claude recommended', 'Story model differs', 'Use recommended'], 'the setup with the fewest differences is the one named');
  press(f, 'link-btn'); assert.equal(f.state.model, 'claude-opus-5-5'); assert.deepEqual(parts(f), ['Claude recommended', 'In use']);
  f.state.model = 'gpt-6.2-sol'; f.state.lightModel = ''; f.sheet.paint();
  assert.deepEqual(parts(f), ['ChatGPT recommended', 'Light model differs', 'Use recommended'], 'one role matching another provider is enough to name it');
  f.state.model = 'gemini-4-hydrogen'; f.state.lightModel = ''; f.sheet.paint();
  assert.equal(parts(f)[0], 'Recommended setup', 'no recommended role in use: the card returns');
  const few = fixture({ models: catalog.slice(0, 2) }); few.sheet.paint();
  assert.deepEqual(parts(few), ['Recommended setup', 'Story model', 'gpt-6.2-sol · Low', 'Light model', 'gpt-6.1-terra · Medium', 'Use this setup'], 'a single provider needs no switch');
  const half = fixture({ models: [catalog[0], catalog[2], catalog[3]] }); half.sheet.paint();
  assert.deepEqual(parts(half), ['Recommended setup', 'Story model', 'gemini-4-neon · Medium', 'Light model', 'gemini-4-hydrogen · Low', 'Use this setup'], 'a provider missing its light model is not offered');
  const noEffort = fixture({ models: catalog.map(model => ({ ...model, reasoningLevels: [] })) }); noEffort.sheet.paint(); key(noEffort, 'setup:Gemini').dispatch('click');
  assert.equal(parts(noEffort).includes('gemini-4-neon'), true, 'a model without effort levels shows no effort');
  const blocked = fixture({ models: catalog, storageBlocked: true }); blocked.sheet.paint(); assert.equal(box(blocked).hidden, true);
  const other = fixture(); other.sheet.paint(); assert.equal(box(other).hidden, true, 'nothing to recommend');
  { // Photos: a third role once the host can send images.
    const photoCatalog = [...catalog, ...[['gpt-6-luna', 'ChatGPT'], ['gemini-3.5-flash-lite', 'Gemini'], ['claude-haiku-5-5', 'Claude']].map(([id, group]) => ({ id, name: id, group, label: id, reasoningLevels: levels }))];
    const p = fixture({ models: photoCatalog, imagesSupported: true }); p.sheet.paint();
    assert.deepEqual(parts(p).slice(-5), ['Light model', 'gpt-6.1-terra · Medium', 'Photo import model', 'gpt-6-luna · Low', 'Use this setup']);
    key(p, 'setup:Claude').dispatch('click'); assert.deepEqual(parts(p).slice(-3), ['Photo import model', 'claude-haiku-5-5 · Low', 'Use this setup'], 'Haiku low reads photos for Claude');
    press(p, 'setup-apply');
    assert.deepEqual([p.state.photoModel, p.state.photoReasoning], ['claude-haiku-5-5', '']);
    assert.deepEqual(parts(p), ['Claude recommended', 'In use']);
    p.state.photoModel = ''; p.sheet.paint(); assert.deepEqual(parts(p), ['Claude recommended', 'Photo import model differs', 'Use recommended']);
    p.state.lightModel = ''; p.sheet.paint(); assert.deepEqual(parts(p), ['Claude recommended', 'More than one model differs', 'Use recommended']);
    const noImages = fixture({ models: photoCatalog, imagesSupported: false }); noImages.sheet.paint();
    assert.equal(parts(noImages).includes('Photo import model'), false, 'a host that cannot send images hides the photo line');
    const textOnly = fixture({ models: photoCatalog.map(m => m.id === 'gpt-6-luna' ? { ...m, images: false } : m), imagesSupported: true }); textOnly.sheet.paint();
    assert.equal(parts(textOnly).includes('Photo import model'), false, 'a recommended photo model that reads no images is left out');
    const device = fixture({ models: photoCatalog, imagesSupported: true, deviceTextRecognition: true }); device.sheet.paint();
    assert.deepEqual(parts(device).slice(-3), ['Photo import model', 'On-device text recognition', 'Use this setup'], 'the device is the recommended photo reader');
    press(device, 'setup-apply'); assert.equal(device.state.photoModel, ''); assert.deepEqual(parts(device), ['ChatGPT recommended', 'In use']);
    device.state.photoModel = 'gpt-6-luna'; device.sheet.paint(); assert.deepEqual(parts(device), ['ChatGPT recommended', 'Photo import model differs', 'Use recommended']);
  }
}
console.log('PASS model rows and sheet');
{
  // The Create form names the story model that will write, and hides the note while none is chosen.
  const f = fixture(); f.sheet.paint();
  assert.equal(f.$('create-ai-note').hidden, true, 'no model chosen yet: the note stays hidden');
  f.state.model = 'a'; f.sheet.paint();
  assert.equal(f.$('create-ai-note').hidden, false); assert.equal(f.text('create-ai-note'), 'Story model: GPT-6.2-Sol');
}
