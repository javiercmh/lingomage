// Settings → AI models: the Story model, Light model and Photo import model rows, and the sheet that picks a model
// (and, for the light model, its tasks). Every choice applies immediately.
import { t, tn } from '../core/i18n.js';
import { LIGHT_TASKS, lightTasks } from '../core/light-model.js';
import { SERVICE_IDS, modelParts, providerSetups, setupDifferences, suggestedEffort } from '../core/model-suggestions.js';
import { paintAiCard } from '../core/ai-setup.js';
import { DEVICE_READER, readsPhotos } from '../core/photo-model.js';

const CHECK = '<svg class="model-check" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';

export function createModelSheet({ $, state, trySaveSettings, services, servicesSupported, reloadModels }) {
  const dialog = $('model-dialog');
  const FIELDS = { story: 'model', light: 'lightModel', photo: 'photoModel' };
  let kind = 'story', setupProvider = '';
  // What each incompletely offered provider has beyond this app's model list, fetched once per loaded model list.
  let catalogs = new Map(), requested = new Set(), loading = new Set(), catalogsFor = null;
  // A provider whose models are being added to the list, and whether that failed.
  let pending = null, adding = false, failed = '';
  const chosen = which => state.models?.find(model => model.id === state[FIELDS[which]]);
  const parts = model => modelParts(model, state.providerId);
  // Where the device reads photos itself, it is the recommended photo reader and no AI model is tagged for photos.
  const deviceReads = which => which === 'photo' && state.deviceTextRecognition;
  const recommended = (model, which) => !deviceReads(which) && Boolean(suggestedEffort(model, which, state.providerId));
  const emptyLabel = which => t(deviceReads(which) ? 'On-device text recognition' : 'Same as story model');

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function paintRow(which) {
    const row = $(`${which}-model-open`), model = chosen(which);
    row.disabled = !state.models?.length || Boolean(state.storageBlocked);
    row.hidden = which === 'photo' && !state.imagesSupported && !state.deviceTextRecognition;
    row.dataset.model = model?.id || '';
    $(`${which}-model-value`).textContent = model
      ? parts(model).label
      : which !== 'story' ? emptyLabel(which) : state.models?.length ? t('Choose a model') : t('No models available');
  }
  function button(className, key, pressed, act) {
    const node = element('button', className);
    node.type = 'button'; node.dataset.key = key; node.setAttribute('aria-pressed', String(pressed));
    node.addEventListener('click', act);
    return node;
  }
  function choice(model) {
    const id = model?.id || '', on = id === (chosen(kind)?.id || ''), tag = model && recommended(model, kind);
    const card = element('div', `model-choice${on ? ' on' : ''}`), row = button('share-row', `model:${id}`, on, () => chooseModel(id));
    const text = element('span', 'share-row-text'); text.append(element('b', '', model ? parts(model).label : emptyLabel(kind)));
    if (!model && deviceReads(kind)) text.append(element('small', 'helper', t('Free and offline. Photos stay on this device.')));
    row.append(text);
    if (tag || (!model && deviceReads(kind))) row.append(element('span', 'model-tag', t('Recommended')));
    row.insertAdjacentHTML?.('beforeend', CHECK);
    card.append(row);
    // The chosen light model carries its task checkboxes, so they sit where the learner just tapped
    // instead of after the last model of a long list. The ticks are not per model: they carry over.
    if (on && model && kind === 'light') card.append(taskList());
    return card;
  }
  const TASK_LABELS = { notes: 'Vocabulary notes (including Define)', readings: 'Japanese readings', memory: 'Story context summaries', explanations: 'Explanations and follow-ups', examples: 'Examples' };
  function taskList() {
    const set = element('fieldset', 'light-tasks'), ticked = lightTasks(state);
    set.append(element('legend', 'field-label', t('Use it for')));
    LIGHT_TASKS.forEach(task => {
      const label = element('label', 'settings-check light-task-check'), box = element('input');
      box.type = 'checkbox'; box.checked = ticked.includes(task); box.dataset.key = `task:${task}`;
      box.addEventListener('change', () => chooseTask(task, box.checked));
      label.append(box, ' ' + t(TASK_LABELS[task]));
      set.append(label);
    });
    set.append(element('p', 'helper settings-hint', t('Unticked tasks use the story model.')));
    return set;
  }
  function paintSheet() {
    $('model-dialog-title').textContent = { story: t('Story model'), light: t('Light model'), photo: t('Photo import model') }[kind];
    $('model-dialog-subtitle').textContent = { story: t('Writes stories, examples and explanations.'), light: t('An optional faster model for lighter tasks.'), photo: t('Reads the text of photos when you import a story. Models that cannot read images are not listed.') }[kind];
    const groups = new Map();
    if (kind !== 'story') groups.set(null, [null]);
    state.models.filter(model => kind !== 'photo' || readsPhotos(model)).forEach(model => { const { group } = parts(model); groups.set(group, [...(groups.get(group) || []), model]); });
    const key = dialog.contains(document.activeElement) ? document.activeElement.dataset?.key : null;
    $('model-dialog-list').replaceChildren(...[...groups].map(([group, models]) => {
      const section = element('section', 'share-group');
      if (group) { section.setAttribute('aria-label', group); section.append(element('p', 'settings-section-label', group)); }
      section.append(...models.map(choice));
      return section;
    }));
    // Rebuilding the list must not drop keyboard focus.
    if (key) [...dialog.querySelectorAll('[data-key]')].find(node => node.dataset.key === key)?.focus({ preventScroll: true });
  }
  async function loadCatalog(provider) {
    requested.add(provider); loading.add(provider);
    const cache = catalogs, busy = loading;
    try {
      if (await servicesSupported) cache.set(provider, (await services.models(SERVICE_IDS[provider])).models || []);
    } catch { /* stays unknown: the card says where to look */ }
    busy.delete(provider);
    if (cache === catalogs) paintSetup();
  }
  const setupsNow = () => (state.storageBlocked ? [] : providerSetups(state.models || [], state.providerId, state.imagesSupported, catalogs))
    .map(setup => state.deviceTextRecognition ? { ...setup, photo: DEVICE_READER } : setup);
  const missing = (setup, status) => ['story', 'light', 'photo'].map(role => setup[role]).filter(model => model?.missing && (!status || model.missing === status));
  function applySetup(setup) {
    state.model = setup.story.id;
    state.lightModel = setup.light.id;
    if (setup.photo && !setup.photo.missing) state.photoModel = setup.photo.id;
    save();
  }
  // Adds the recommended models to this app's list for the service; the setup applies once the new list has loaded.
  async function addAndUse(setup) {
    adding = true; failed = ''; paintSetup();
    try {
      const id = SERVICE_IDS[setup.provider];
      const { models: listed } = (await services.list()).services.find(item => item.id === id);
      // No list means every model already shows, so reloading is enough.
      if (listed) await services.setModels(id, [...new Set([...listed, ...missing(setup, 'addable').map(model => model.id)])]);
      pending = { provider: setup.provider, from: state.models };
      await reloadModels();
    } catch { failed = setup.provider; }
    adding = false; paintSetup();
  }
  // Catalogs and the failure notice belong to one loaded model list.
  function resetCatalogs() {
    if (catalogsFor === state.models) return;
    catalogsFor = state.models; catalogs = new Map(); requested = new Set(); loading = new Set(); failed = '';
  }
  function applyPending() {
    if (!pending || state.models === pending.from || !state.models?.length) return;
    resetCatalogs();
    const { provider } = pending, setup = setupsNow().find(item => item.provider === provider);
    pending = null;
    if (setup && !setup.story.missing && !setup.light.missing) applySetup(setup);
    else failed = provider;
  }
  function paintSetup() {
    resetCatalogs();
    const box = $('model-setup'), setups = setupsNow();
    if (services) setups.filter(setup => missing(setup).length && !requested.has(setup.provider)).forEach(setup => loadCatalog(setup.provider));
    box.hidden = !setups.length;
    if (!setups.length) return box.replaceChildren();
    // Preview the setup closest to the current choice, preferring one that needs nothing added.
    const scored = setups.map(setup => ({ setup, rank: missing(setup).length * 10 + setupDifferences(state, setup).length }));
    const shown = (scored.find(item => item.setup.provider === setupProvider) || scored.reduce((a, b) => b.rank < a.rank ? b : a)).setup;
    const focusedKey = box.contains(document.activeElement) ? document.activeElement.dataset?.key : null;
    const card = element('div', 'setup-card'), head = element('div', 'setup-head'), list = element('dl', 'setup-list');
    head.append(element('b', '', t('Recommended setup')));
    if (setups.length > 1) {
      const choices = element('div', 'segmented');
      choices.setAttribute('role', 'group'); choices.setAttribute('aria-label', t('Provider'));
      setups.forEach(({ provider }) => {
        const choice = button('segment', `setup:${provider}`, provider === shown.provider, () => { setupProvider = provider; paintSetup(); });
        choice.textContent = provider; choices.append(choice);
      });
      head.append(choices);
    }
    const checking = loading.has(shown.provider);
    const MISSING = { addable: '{model} · not in your list', unavailable: '{model} · not offered', unknown: '{model} · not available' };
    for (const which of ['story', 'light', 'photo']) {
      const model = shown[which]; if (!model) continue;
      const gap = model.missing && !checking;
      list.append(element('dt', '', t({ story: 'Story model', light: 'Light model', photo: 'Photo import model' }[which])),
        element('dd', gap ? 'setup-missing' : '', model.device ? t('On-device text recognition')
          : gap ? t(MISSING[model.missing], { model: model.name }) : model.missing ? model.name : parts(model).label));
    }
    card.append(head, list);
    const note = (text, role) => { const node = element('p', 'helper setup-note', text); if (role) node.setAttribute('role', role); card.append(node); };
    const NOTES = {
      addable: 'Your {provider} model list doesn’t include every model here.',
      unavailable: 'Your {provider} account doesn’t offer every model here.',
      unknown: 'Check your {provider} models in App².'
    };
    if (!checking) Object.keys(NOTES).filter(status => missing(shown, status).length).forEach(status => note(t(NOTES[status], { provider: shown.provider })));
    if (failed === shown.provider) note(t('Couldn’t update your model list. Try again.'), 'alert');
    // Without a story and a light model there is nothing to apply; a missing photo model does not hold them back.
    const blocked = [shown.story, shown.light].some(model => model.missing && model.missing !== 'addable');
    const additions = blocked ? 0 : missing(shown, 'addable').length;
    if (!blocked) {
      const inUse = !additions && !setupDifferences(state, shown).length;
      const use = element('button', 'primary-btn setup-apply',
        additions ? tn(additions, 'Add model and use', 'Add models and use') : t(inUse ? 'In use' : 'Use this setup'));
      use.type = 'button';
      use.dataset.key = 'setup:apply';
      use.setAttribute('aria-disabled', String(inUse || adding));
      use.addEventListener('click', () => {
        if (inUse || adding) return;
        if (additions) addAndUse(shown); else applySetup(shown);
      });
      card.append(use);
    }
    box.replaceChildren(card);
    if (focusedKey) [...box.querySelectorAll('[data-key]')].find(node => node.dataset.key === focusedKey)?.focus({ preventScroll: true });
  }
  // The Create form names the story model that will write; without a connected service model-settings explains setup.
  function paintCreateNote() {
    const note = $('create-ai-note'), model = chosen('story');
    if (!note) return;
    if (model) { note.textContent = t('Story model: {model}', { model: parts(model).label }); note.hidden = false; }
    else if (state.models?.length) note.hidden = true;
    // Connected, but nothing chosen: the card offers the way to choose.
    if (model) paintAiCard($, ''); else if (state.models?.length) paintAiCard($, 'model');
  }
  function paint() {
    applyPending();
    paintSetup(); paintRow('story'); paintRow('light'); paintRow('photo'); paintCreateNote();
    if (!dialog.open) return;
    if (state.models?.length) paintSheet(); else dialog.close();
  }
  // The failed-save notice is on the page, so the sheet must not cover it.
  function save() { if (trySaveSettings()) paint(); else if (dialog.open) dialog.close(); }
  function chooseModel(id) {
    if (state[FIELDS[kind]] !== id) { state[FIELDS[kind]] = id; save(); }
    // Stay open only while there is something more to choose: the tasks of a light model.
    if (dialog.open && !(id && kind === 'light')) dialog.close();
  }
  function chooseTask(task, on) { const ticked = lightTasks(state); state.lightTasks = LIGHT_TASKS.filter(item => item === task ? on : ticked.includes(item)); save(); }
  function open(which) {
    if (!state.models?.length || state.storageBlocked) return;
    kind = which; paintSheet(); dialog.showModal();
    (dialog.querySelector('.model-choice.on > button') || $('model-dialog-close')).focus();
  }
  for (const which of ['story', 'light', 'photo']) $(`${which}-model-open`).addEventListener('click', () => open(which));
  $('model-dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => $(`${kind}-model-open`).focus());
  return { paint, close: () => { if (dialog.open) dialog.close(); } };
}
