// Settings → AI models: the model rows and the sheet that picks a model (js/generation/model-sheet.js).
import assert from 'node:assert/strict';
import { loadFactory, stubDom } from './support/factory-harness.mjs';

const { modelParts } = await import('../js/core/model-suggestions.js');
assert.deepEqual(modelParts({ name: 'Gemini · x', group: 'Gemini', label: 'x' }, 'combined'), { group: 'Gemini', label: 'x' });
assert.deepEqual(modelParts({ name: 'Gemini · x' }, 'combined'), { group: 'Gemini', label: 'x' }, 'older hosts only give a Combined name');
assert.deepEqual(modelParts({ name: 'a · b' }, 'openrouter'), { group: '', label: 'a · b' }, 'single-provider names stay whole');

const create = await loadFactory('js/generation/model-sheet.js', 'createModelSheet');
function fixture(given = {}, host = {}) {
  const dom = stubDom(); globalThis.document = dom.document;
  const state = { providerId: 'combined', model: '', lightModel: '', models: [
    { id: 'a', name: 'ChatGPT · GPT-6.2-Sol', group: 'ChatGPT', label: 'GPT-6.2-Sol', reasoningLevels: ['low', 'high'] },
    { id: 'b', name: 'Gemini · plain', group: 'Gemini', label: 'plain', reasoningLevels: [] }], ...given };
  const saved = { count: 0, ok: true };
  const sheet = create({ $: dom.$, state, trySaveSettings: () => { saved.count++; return saved.ok; }, ...host });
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
  await f.press('model:a'); assert.equal(f.state.model, 'a'); assert.equal(f.dialog.open, false, 'nothing more to choose');
  assert.equal(f.text('story-model-value'), 'GPT-6.2-Sol'); assert.equal(f.saved.count, 1);
  await f.open('story'); assert.equal(f.nodes().filter(n => n.className === 'segment').length, 0, 'the app chooses the effort');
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
  const f = fixture({ model: 'n' }); add(f, ['n', 'Gemini', 'gemini-4-neon'], ['x', 'ChatGPT', 'other']);
  await f.open('story');
  assert.equal(f.nodes().filter(n => n.className === 'model-tag').length, 2, 'each provider has its own recommended story model');
  const terra = fixture({ model: 'a', lightModel: 'l' }); add(terra, ['l', 'ChatGPT', 'GPT-6.1-Terra'], ['h', 'Gemini', 'gemini-4-helium']);
  await terra.open('light');
  assert.equal(terra.nodes().filter(n => n.className === 'model-tag').length, 2, 'each provider has its own recommended light model');
  const light = fixture(); light.state.models.push({ id: 'gemini-4-neon', name: 'gemini-4-neon', reasoningLevels: ['medium'] }); await light.open('light');
  assert.equal(light.nodes().filter(n => n.className === 'model-tag').length, 0, 'a story suggestion does not apply to light tasks');
  const photo = fixture({ imagesSupported: true }); add(photo, ['l', 'ChatGPT', 'GPT-6-Luna'], ['f', 'Gemini', 'gemini-3.5-flash-lite'], ['s', 'Claude', 'claude-sonnet-5-6']); await photo.open('photo');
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
}
{
  const levels = ['low', 'medium', 'high'];
  const catalog = [['gpt-6.2-sol', 'ChatGPT'], ['gpt-6.1-terra', 'ChatGPT'], ['gemini-4-neon', 'Gemini'], ['gemini-4-helium', 'Gemini'], ['claude-opus-5-6', 'Claude'], ['claude-sonnet-5-6', 'Claude']]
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
  assert.deepEqual(parts(f).slice(5), ['gpt-6.2-sol', 'Light model', 'gpt-6.1-terra', 'Use this setup']);
  key(f, 'setup:Claude').dispatch('click');
  assert.deepEqual(pressed(f), ['Claude']); assert.deepEqual(parts(f).slice(-4), ['claude-opus-5-6', 'Light model', 'claude-sonnet-5-6', 'Use this setup'], 'Claude: Opus for stories, Sonnet for light tasks');
  assert.equal(f.state.model, '', 'looking does not choose');
  press(f, 'setup-apply');
  assert.deepEqual([f.state.model, f.state.lightModel], ['claude-opus-5-6', 'claude-sonnet-5-6']);
  assert.equal(f.saved.count, 1); assert.equal(f.text('story-model-value'), 'claude-opus-5-6'); assert.equal(f.text('light-model-value'), 'claude-sonnet-5-6');
  assert.deepEqual(pressed(f), ['Claude'], 'applying keeps the selected provider visible');
  assert.equal(parts(f).at(-1), 'In use');
  assert.equal(key(f, 'setup:apply').getAttribute('aria-disabled'), 'true');
  press(f, 'setup-apply');
  assert.equal(f.saved.count, 1, 'applying the active setup again does not save');
  key(f, 'setup:Gemini').dispatch('click');
  assert.deepEqual(pressed(f), ['Gemini']);
  assert.equal(parts(f).at(-1), 'Use this setup');
  assert.equal(f.state.model, 'claude-opus-5-6', 'previewing another provider leaves the active models alone');
  press(f, 'setup-apply');
  assert.equal(f.state.model, 'gemini-4-neon');
  assert.equal(parts(f).at(-1), 'In use');
  f.state.lightModel = ''; f.sheet.paint();
  assert.equal(parts(f).at(-1), 'Use this setup', 'changing one model makes the setup available again');
  const current = fixture({ models: catalog, model: 'gemini-4-neon', lightModel: 'gemini-4-helium' }); current.sheet.paint();
  assert.deepEqual(pressed(current), ['Gemini'], 'initially preview the setup in use');
  assert.equal(parts(current).at(-1), 'In use');
  const few = fixture({ models: catalog.slice(0, 2) }); few.sheet.paint();
  assert.deepEqual(parts(few), ['Recommended setup', 'Story model', 'gpt-6.2-sol', 'Light model', 'gpt-6.1-terra', 'Use this setup'], 'a single provider needs no switch');
  const half = fixture({ models: [catalog[0], catalog[2], catalog[3]] }); half.sheet.paint();
  assert.deepEqual(pressed(half), ['Gemini'], 'preview the setup that needs nothing added');
  key(half, 'setup:ChatGPT').dispatch('click');
  assert.deepEqual(parts(half).slice(-4), ['gpt-6.2-sol', 'Light model', 'gpt-6.1-terra · not available', 'Check your ChatGPT models in App².'], 'a host that cannot list every model only says what is missing');
  assert.equal(key(half, 'setup:apply'), undefined);
  const stray = fixture({ providerId: 'combined', models: [{ id: 'x', name: 'Mine · claude-haiku-5-5', group: 'Mine', label: 'claude-haiku-5-5', reasoningLevels: [] }] }); stray.sheet.paint();
  assert.equal(box(stray).hidden, true, 'one matching model on another service connects no provider');
  const blocked = fixture({ models: catalog, storageBlocked: true }); blocked.sheet.paint(); assert.equal(box(blocked).hidden, true);
  const other = fixture({ models: [{ id: 'own', name: 'own', reasoningLevels: [] }] }); other.sheet.paint(); assert.equal(box(other).hidden, true, 'nothing to recommend');
  { // Photos: a third role once the host can send images.
    const photoCatalog = [...catalog, ...[['gpt-6-luna', 'ChatGPT'], ['gemini-3.5-flash-lite', 'Gemini'], ['claude-haiku-5-5', 'Claude']].map(([id, group]) => ({ id, name: id, group, label: id, reasoningLevels: levels }))];
    const p = fixture({ models: photoCatalog, imagesSupported: true }); p.sheet.paint();
    assert.deepEqual(parts(p).slice(-5), ['Light model', 'gpt-6.1-terra', 'Photo import model', 'gpt-6-luna', 'Use this setup']);
    key(p, 'setup:Claude').dispatch('click'); assert.deepEqual(parts(p).slice(-3), ['Photo import model', 'claude-haiku-5-5', 'Use this setup'], 'Haiku reads photos for Claude');
    press(p, 'setup-apply');
    assert.equal(p.state.photoModel, 'claude-haiku-5-5');
    assert.equal(parts(p).at(-1), 'In use');
    p.state.photoModel = ''; p.sheet.paint(); assert.equal(parts(p).at(-1), 'Use this setup');
    const noImages = fixture({ models: photoCatalog, imagesSupported: false }); noImages.sheet.paint();
    assert.equal(parts(noImages).includes('Photo import model'), false, 'a host that cannot send images hides the photo line');
    const textOnly = fixture({ models: photoCatalog.map(m => m.id === 'gpt-6-luna' ? { ...m, images: false } : m), imagesSupported: true }); textOnly.sheet.paint();
    assert.equal(parts(textOnly).includes('Photo import model'), false, 'a recommended photo model that reads no images is left out');
    const device = fixture({ models: photoCatalog, imagesSupported: true, deviceTextRecognition: true }); device.sheet.paint();
    assert.deepEqual(parts(device).slice(-3), ['Photo import model', 'On-device text recognition', 'Use this setup'], 'the device is the recommended photo reader');
    press(device, 'setup-apply'); assert.equal(device.state.photoModel, ''); assert.equal(parts(device).at(-1), 'In use');
    device.state.photoModel = 'gpt-6-luna'; device.sheet.paint(); assert.equal(parts(device).at(-1), 'Use this setup');
  }
}
{
  // A recommended model left out of this app's list: the card adds it, then applies the setup.
  // This app's list has Combined ids; the service's own catalog has the provider's.
  const model = (id, group) => ({ id, name: id, group, label: id, reasoningLevels: ['low', 'medium'] });
  const listedModel = id => ({ ...model(id, 'Gemini'), id: `v1:gemini:${id}`, name: `Gemini · ${id}` });
  const all = ['gemini-4-neon', 'gemini-4-hydrogen', 'gemini-4-helium'].map(id => model(id, 'Gemini'));
  const run = async ({ offered = all, fail = false } = {}) => {
    let listed = ['gemini-4-neon', 'gemini-4-hydrogen'], f;
    const calls = [];
    const services = {
      list: async () => ({ services: [{ id: 'gemini', models: listed }] }),
      models: async id => { calls.push(['models', id]); return { models: offered }; },
      setModels: async (id, models) => { if (fail) throw new Error('no'); calls.push(['setModels', id, models]); listed = models; }
    };
    f = fixture({ models: listed.map(listedModel) }, { services, servicesSupported: Promise.resolve(true),
      reloadModels: async () => { f.state.models = listed.map(listedModel); f.sheet.paint(); } });
    const walk = node => [node, ...(node.children || []).flatMap(walk)];
    const settle = () => new Promise(resolve => setImmediate(resolve));
    f.sheet.paint(); await settle();
    const texts = () => walk(f.$('model-setup')).filter(n => n.textContent && !(n.children || []).length).map(n => n.textContent);
    const apply = () => walk(f.$('model-setup')).find(n => n.dataset?.key === 'setup:apply');
    return { f, calls, texts, apply, settle };
  };
  const r = await run();
  assert.deepEqual(r.texts().slice(-3), ['gemini-4-helium · not in your list', 'Your Gemini model list doesn’t include every model here.', 'Add model and use']);
  assert.deepEqual(r.calls, [['models', 'gemini']], 'looking does not change the list');
  r.apply().dispatch('click'); await r.settle();
  assert.deepEqual(r.calls[1], ['setModels', 'gemini', ['gemini-4-neon', 'gemini-4-hydrogen', 'gemini-4-helium']], 'earlier picks are kept');
  assert.deepEqual([r.f.state.model, r.f.state.lightModel], ['v1:gemini:gemini-4-neon', 'v1:gemini:gemini-4-helium']);
  assert.equal(r.texts().at(-1), 'In use');
  const gone = await run({ offered: all.slice(0, 2) });
  assert.deepEqual(gone.texts().slice(-2), ['gemini-4-helium · not offered', 'Your Gemini account doesn’t offer every model here.']);
  assert.equal(gone.apply(), undefined, 'nothing to add');
  const broken = await run({ fail: true }); broken.apply().dispatch('click'); await broken.settle();
  assert.equal(broken.texts().at(-2), 'Couldn’t update your model list. Try again.');
  assert.equal(broken.f.state.model, '');
}
console.log('PASS model rows and sheet');
{
  // The Create form names the story model that will write, and hides the note while none is chosen.
  const f = fixture(); f.sheet.paint();
  assert.equal(f.$('create-ai-note').hidden, true, 'no model chosen yet: the note stays hidden');
  assert.equal(f.$('ai-setup-card').hidden, false, 'connected with no model: the card offers to choose one');
  assert.equal(f.text('ai-setup-card-open'), 'Choose a model');
  f.state.model = 'a'; f.sheet.paint();
  assert.equal(f.$('create-ai-note').hidden, false); assert.equal(f.text('create-ai-note'), 'Story model: GPT-6.2-Sol');
  assert.equal(f.$('ai-setup-card').hidden, true);
}
