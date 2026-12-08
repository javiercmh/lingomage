// Settings → AI models: the Story model and Light model rows, and the sheet that picks a model with its reasoning
// effort (and, for the light model, its tasks). Every choice applies immediately.
import { t } from '../core/i18n.js';
import { LIGHT_TASKS, lightTasks } from '../core/light-model.js';

const CHECK = '<svg class="model-check" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';
const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// The provider heading and short name of a model. Hosts without group/label put both in a Combined name.
export function modelParts(model, providerId) {
  if (model.group || model.label) return { group: model.group || '', label: model.label || model.name };
  const at = providerId === 'combined' ? model.name.indexOf(' · ') : -1;
  return at > 0 ? { group: model.name.slice(0, at), label: model.name.slice(at + 3) } : { group: '', label: model.name };
}

export function createModelSheet({ $, state, SUGGESTED_MODELS, trySaveSettings }) {
  const dialog = $('model-dialog');
  const FIELDS = { story: ['model', 'reasoning'], light: ['lightModel', 'lightReasoning'] };
  let kind = 'story';
  const chosen = which => state.models?.find(model => model.id === state[FIELDS[which][0]]);
  const parts = model => modelParts(model, state.providerId);
  const effortName = level => level ? t(level[0].toUpperCase() + level.slice(1)) : t('Default');
  const suggested = (model, which) => [model.id, model.name, parts(model).label].some(name => normalize(name) === normalize(SUGGESTED_MODELS[which]));

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function paintRow(which) {
    const row = $(`${which}-model-open`), model = chosen(which), effort = state[FIELDS[which][1]];
    row.disabled = !state.models?.length || Boolean(state.storageBlocked);
    row.dataset.model = model?.id || '';
    $(`${which}-model-value`).textContent = model
      ? parts(model).label + (model.reasoningLevels?.includes(effort) ? ` · ${t('{effort} effort', { effort: effortName(effort) })}` : '')
      : which === 'light' ? t('Same as story model') : state.models?.length ? t('Choose a model') : t('No models available');
  }
  function button(className, key, pressed, act) {
    const node = element('button', className);
    node.type = 'button'; node.dataset.key = key; node.setAttribute('aria-pressed', String(pressed));
    node.addEventListener('click', act);
    return node;
  }
  function choice(model) {
    const id = model?.id || '', on = id === (chosen(kind)?.id || ''), tag = model && suggested(model, kind);
    const card = element('div', `model-choice${on ? ' on' : ''}`), row = button('share-row', `model:${id}`, on, () => chooseModel(id));
    const text = element('span', 'share-row-text'); text.append(element('b', '', model ? parts(model).label : t('Same as story model')));
    row.append(text);
    if (tag) row.append(element('span', 'model-tag', t('Suggested')));
    row.insertAdjacentHTML?.('beforeend', CHECK);
    card.append(row);
    if (on && model?.reasoningLevels?.length) {
      const effort = element('div', 'model-effort'), levels = element('div', 'segmented');
      const current = model.reasoningLevels.includes(state[FIELDS[kind][1]]) ? state[FIELDS[kind][1]] : '';
      levels.setAttribute('role', 'group'); levels.setAttribute('aria-label', t('Reasoning effort'));
      ['', ...model.reasoningLevels].forEach(level => {
        const segment = button('segment', `effort:${level}`, level === current, () => chooseEffort(level));
        segment.textContent = effortName(level); levels.append(segment);
      });
      effort.append(element('p', 'helper', t('Reasoning effort') + (tag && model.reasoningLevels.includes('low') ? ` · ${t('Low suggested')}` : '')), levels);
      card.append(effort);
    }
    return card;
  }
  function paintSheet() {
    $('model-dialog-title').textContent = kind === 'story' ? t('Story model') : t('Light model');
    $('model-dialog-subtitle').textContent = kind === 'story' ? t('Writes stories, examples and explanations.') : t('An optional faster model for lighter tasks.');
    const groups = new Map();
    if (kind === 'light') groups.set(null, [null]);
    state.models.forEach(model => { const { group } = parts(model); groups.set(group, [...(groups.get(group) || []), model]); });
    const key = dialog.contains(document.activeElement) ? document.activeElement.dataset?.key : null;
    $('model-dialog-list').replaceChildren(...[...groups].map(([group, models]) => {
      const section = element('section', 'share-group');
      if (group) { section.setAttribute('aria-label', group); section.append(element('p', 'settings-section-label', group)); }
      section.append(...models.map(choice));
      return section;
    }));
    // Rebuilding the list must not drop keyboard focus.
    if (key) [...dialog.querySelectorAll('[data-key]')].find(node => node.dataset.key === key)?.focus({ preventScroll: true });
    $('light-tasks').hidden = kind !== 'light' || !chosen('light');
    const ticked = lightTasks(state);
    document.querySelectorAll('[data-light-task]').forEach(box => { box.checked = ticked.includes(box.dataset.lightTask); });
  }
  function paint() {
    paintRow('story'); paintRow('light');
    if (!dialog.open) return;
    if (state.models?.length) paintSheet(); else dialog.close();
  }
  // The failed-save notice is on the page, so the sheet must not cover it.
  function save() { if (trySaveSettings()) paint(); else if (dialog.open) dialog.close(); }
  function chooseModel(id) {
    const [modelField, effortField] = FIELDS[kind], model = state.models.find(item => item.id === id);
    if (state[modelField] !== id) {
      state[modelField] = id;
      if (kind === 'light' || !model?.reasoningLevels?.includes(state[effortField])) state[effortField] = '';
      save();
    }
    // Stay open only while there is something more to choose.
    if (dialog.open && !(model && (kind === 'light' || model.reasoningLevels?.length))) dialog.close();
  }
  function chooseEffort(level) { state[FIELDS[kind][1]] = level; save(); }
  function open(which) {
    if (!state.models?.length || state.storageBlocked) return;
    kind = which; paintSheet(); dialog.showModal();
    (dialog.querySelector('.model-choice.on > button') || $('model-dialog-close')).focus();
  }
  for (const which of ['story', 'light']) $(`${which}-model-open`).addEventListener('click', () => open(which));
  $('model-dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => $(`${kind}-model-open`).focus());
  document.querySelectorAll('[data-light-task]').forEach(box => box.addEventListener('change', () => {
    state.lightTasks = LIGHT_TASKS.filter(task => document.querySelector(`[data-light-task="${task}"]`).checked); save();
  }));
  return { paint, close: () => { if (dialog.open) dialog.close(); } };
}
