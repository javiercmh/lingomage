// Settings → AI models: the Story model, Light model and Photo import model rows, and the sheet that picks a model
// with its reasoning effort (and, for the light model, its tasks). Every choice applies immediately.
import { t } from '../core/i18n.js';
import { LIGHT_TASKS, lightTasks } from '../core/light-model.js';
import { availableSetups, modelParts, resolveEffort, setupDifferences, suggestedEffort } from '../core/model-suggestions.js';
import { DEVICE_READER, readsPhotos } from '../core/photo-model.js';

const CHECK = '<svg class="model-check" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';
const STAR = '<svg class="model-star" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.6 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z"/></svg>';

export function createModelSheet({ $, state, trySaveSettings }) {
  const dialog = $('model-dialog');
  const FIELDS = { story: ['model', 'reasoning'], light: ['lightModel', 'lightReasoning'], photo: ['photoModel', 'photoReasoning'] };
  let kind = 'story', setupProvider = '';
  const chosen = which => state.models?.find(model => model.id === state[FIELDS[which][0]]);
  const parts = model => modelParts(model, state.providerId);
  const effortName = level => level ? t(level[0].toUpperCase() + level.slice(1)) : t('Default');
  // Where the device reads photos itself, it is the recommended photo reader and no AI model is tagged for photos.
  const deviceReads = which => which === 'photo' && state.deviceTextRecognition;
  const recommended = (model, which) => deviceReads(which) ? undefined : suggestedEffort(model, which, state.providerId);
  const emptyLabel = which => t(deviceReads(which) ? 'On-device text recognition' : 'Same as story model');

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function paintRow(which) {
    const row = $(`${which}-model-open`), model = chosen(which), effort = model && resolveEffort(model, state[FIELDS[which][1]], which, state.providerId);
    row.disabled = !state.models?.length || Boolean(state.storageBlocked);
    row.hidden = which === 'photo' && !state.imagesSupported && !state.deviceTextRecognition;
    row.dataset.model = model?.id || '';
    $(`${which}-model-value`).textContent = model
      ? parts(model).label + (model.reasoningLevels?.includes(effort) ? ` · ${t('{effort} effort', { effort: effortName(effort) })}` : '')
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
    if (on && model?.reasoningLevels?.length) {
      const effort = element('div', 'model-effort'), levels = element('div', 'segmented');
      // A recommended model stars its recommended level, preselected until another is chosen, and offers no provider default.
      const starred = model.reasoningLevels.includes(tag), current = resolveEffort(model, state[FIELDS[kind][1]], kind, state.providerId);
      levels.setAttribute('role', 'group'); levels.setAttribute('aria-label', t('Reasoning effort'));
      [...(starred || kind === 'photo' ? [] : ['']), ...model.reasoningLevels].forEach(level => {
        const segment = button('segment', `effort:${level}`, level === current, () => chooseEffort(level));
        segment.textContent = effortName(level);
        if (starred && level === tag) { segment.insertAdjacentHTML?.('afterbegin', STAR); segment.setAttribute('aria-label', `${effortName(level)}, ${t('Recommended')}`); }
        levels.append(segment);
      });
      const helper = element('p', 'helper', t('Reasoning effort') + (starred ? ' ·' : ''));
      if (starred) {
        const legend = element('span', 'model-legend', t('Recommended').toLowerCase());
        legend.insertAdjacentHTML?.('afterbegin', STAR); helper.append(' ', legend);
      }
      effort.append(helper, levels);
      card.append(effort);
    }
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
  // The recommended setup of one provider above the rows: a card that applies it, or, once its models are in use,
  // a line that says whether they still are.
  function paintSetup() {
    const box = $('model-setup'), setups = (state.storageBlocked ? [] : availableSetups(state.models || [], state.providerId, state.imagesSupported))
      .map(setup => state.deviceTextRecognition ? { ...setup, photo: DEVICE_READER } : setup);
    box.hidden = !setups.length;
    if (!setups.length) return box.replaceChildren();
    const scored = setups.map(setup => ({ setup, differences: setupDifferences(state, setup) }));
    const best = scored.reduce((a, b) => b.differences.length < a.differences.length || (b.differences.length === a.differences.length && b.setup.provider === setupProvider) ? b : a);
    const apply = setup => {
      state.model = setup.story.id; state.reasoning = ''; state.lightModel = setup.light.id; state.lightReasoning = '';
      if (setup.photo) { state.photoModel = setup.photo.id; state.photoReasoning = ''; }
      save();
    };
    if (best.differences.length < (best.setup.photo ? 3 : 2)) {
      const line = element('div', 'setup-line'), text = element('span', 'share-row-text');
      text.append(element('b', '', t('{provider} recommended', { provider: best.setup.provider })),
        element('small', 'helper', best.differences.length ? t(best.differences.length > 1 ? 'More than one model differs' : { story: 'Story model differs', light: 'Light model differs', photo: 'Photo import model differs' }[best.differences[0]]) : t('In use')));
      line.append(text);
      if (best.differences.length) {
        const reset = element('button', 'link-btn', t('Use recommended')); reset.type = 'button';
        reset.addEventListener('click', () => apply(best.setup)); line.append(reset);
      }
      return box.replaceChildren(line);
    }
    const shown = scored.find(item => item.setup.provider === setupProvider)?.setup || best.setup;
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
    for (const which of ['story', 'light', 'photo']) {
      const model = shown[which]; if (!model) continue;
      const effort = !model.device && resolveEffort(model, '', which, state.providerId);
      list.append(element('dt', '', t({ story: 'Story model', light: 'Light model', photo: 'Photo import model' }[which])),
        element('dd', '', model.device ? t('On-device text recognition') : parts(model).label + (effort ? ` · ${effortName(effort)}` : '')));
    }
    const use = element('button', 'primary-btn setup-apply', t('Use this setup')); use.type = 'button';
    use.addEventListener('click', () => apply(shown));
    card.append(head, list, use);
    box.replaceChildren(card);
  }
  // The Create form names the story model that will write; without a connected service model-settings explains setup.
  function paintCreateNote() {
    const note = $('create-ai-note'), model = chosen('story');
    if (!note) return;
    if (model) { note.textContent = t('Story model: {model}', { model: parts(model).label }); note.hidden = false; }
    else if (state.models?.length) note.hidden = true;
  }
  function paint() {
    paintSetup(); paintRow('story'); paintRow('light'); paintRow('photo'); paintCreateNote();
    if (!dialog.open) return;
    if (state.models?.length) paintSheet(); else dialog.close();
  }
  // The failed-save notice is on the page, so the sheet must not cover it.
  function save() { if (trySaveSettings()) paint(); else if (dialog.open) dialog.close(); }
  function chooseModel(id) {
    const [modelField, effortField] = FIELDS[kind], model = state.models.find(item => item.id === id);
    if (state[modelField] !== id) {
      state[modelField] = id;
      // A recommended model starts at its recommended effort.
      if (kind === 'light' || (model && recommended(model, kind)) || !model?.reasoningLevels?.includes(state[effortField])) state[effortField] = '';
      save();
    }
    // Stay open only while there is something more to choose.
    if (dialog.open && !(model && (kind === 'light' || model.reasoningLevels?.length))) dialog.close();
  }
  function chooseEffort(level) { state[FIELDS[kind][1]] = level; save(); }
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
