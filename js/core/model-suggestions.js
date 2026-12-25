// Recommended models per role with their recommended effort, and the effort a request uses. Evidence:
// docs/evaluation/generation-tests/results.md. The recommended setup of each provider names one model and effort per role.
export const SUGGESTED_SETUPS = {
  ChatGPT: { story: ['gpt-6.2-sol', 'low'], light: ['gpt-6.1-terra', 'medium'], photo: ['gpt-6-luna', 'low'] },
  Gemini: { story: ['gemini-4-neon', 'medium'], light: ['gemini-4-helium', 'medium'], photo: ['gemini-3.5-flash-lite', 'low'] },
  Claude: { story: ['claude-opus-5-6', 'low'], light: ['claude-sonnet-5-6', 'medium'], photo: ['claude-haiku-5-5', 'low'] }
};
// Role → model id → effort, at most one model per provider.
export const SUGGESTED_MODELS = Object.fromEntries(['story', 'light', 'photo'].map(role =>
  [role, Object.fromEntries(Object.values(SUGGESTED_SETUPS).map(setup => setup[role]))]));
// Light models that 1.12.0 recommended. Learners who took that setup keep the effort it came with.
const RETIRED_EFFORTS = { light: { 'claude-sonnet-5-5': 'medium', 'gemini-4-hydrogen': 'low' } };
// Other models: the first of these the model offers. Reading a photo is perception, not reasoning.
const OTHER_EFFORTS = { story: ['low'], photo: ['none', 'minimal', 'low'] };
const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// The provider heading and short name of a model. Hosts without group/label put both in a Combined name.
export function modelParts(model, providerId) {
  if (model.group || model.label) return { group: model.group || '', label: model.label || model.name };
  const at = providerId === 'combined' ? model.name?.indexOf(' · ') : -1;
  return at > 0 ? { group: model.name.slice(0, at), label: model.name.slice(at + 3) } : { group: '', label: model.name };
}

// The recommended effort of a recommended model; undefined for any other model.
const isModel = (model, id, providerId) => [model.id, model.name, modelParts(model, providerId).label].some(name => normalize(name) === normalize(id));
export const suggestedEffort = (model, role, providerId) => Object.entries(SUGGESTED_MODELS[role]).find(([id]) => isModel(model, id, providerId))?.[1];

// The effort to send. The learner picks models only: the app uses the recommended effort of a model it recommends or
// recommended before, and otherwise low for stories and the lowest one for photos. '' means the provider default; a level the model does not
// offer is never sent. Efforts saved by earlier versions stay in the settings file unused.
export function resolveEffort(model, role, providerId) {
  const offered = level => model.reasoningLevels?.includes(level);
  const recommended = suggestedEffort(model, role, providerId)
    || Object.entries(RETIRED_EFFORTS[role] || {}).find(([id]) => isModel(model, id, providerId))?.[1];
  return offered(recommended) ? recommended : (OTHER_EFFORTS[role] || []).find(offered) || '';
}
// The edits of a draft-first story (js/generation/prompts.js) think at high effort, whatever the model's story effort,
// except where a model has its own edit effort.
const EDIT_EFFORTS = ['high', 'medium'];
const MODEL_EDIT_EFFORTS = { 'gemini-4-neon': 'medium' };
export function editEffort(state) {
  const model = storyModel(state);
  if (!model) return '';
  const own = Object.entries(MODEL_EDIT_EFFORTS).find(([id]) => isModel(model, id, state.providerId))?.[1];
  return [own, ...EDIT_EFFORTS].find(level => model.reasoningLevels?.includes(level)) || '';
}
const storyModel = state => (state.models || []).find(item => item.id === state.model);
export function storyEffort(state) {
  const model = storyModel(state);
  return model ? resolveEffort(model, 'story', state.providerId) : '';
}

// The host's service id of each provider with a recommended setup.
export const SERVICE_IDS = { ChatGPT: 'chatgpt', Gemini: 'gemini', Claude: 'claude' };

// The recommended setup of every provider this app has models from, as { provider, story, light, photo }. A role
// holds the model the app can use, or else { id, name, missing }: 'addable' (the provider offers it, but it is not in
// this app's model list), 'unavailable' (not offered) or 'unknown' (the host has not said). catalogs maps a provider
// to every model it offers, on hosts that list them. photo is absent when photos are not wanted or it reads none.
export const providerSetups = (models, providerId, withPhoto = false, catalogs = new Map()) => Object.entries(SUGGESTED_SETUPS).flatMap(([provider, setup]) => {
  const find = (list, role) => list.find(model => isModel(model, setup[role][0], providerId));
  const roles = ['story', 'light', 'photo'];
  // Connected by name or group, or (hosts that name neither) offering both recommended models: a single matching
  // model, say on a custom endpoint, connects nothing.
  if (providerId !== SERVICE_IDS[provider] && !models.some(model => modelParts(model, providerId).group === provider)
    && !(find(models, 'story') && find(models, 'light'))) return [];
  const result = { provider };
  for (const role of withPhoto ? roles : ['story', 'light']) {
    const own = find(models, role), catalog = catalogs.get(provider), offered = catalog && find(catalog, role);
    if (role === 'photo' && (own || offered)?.images === false) continue;
    result[role] = own || (offered ? { id: offered.id, name: offered.name || offered.id, missing: 'addable' }
      : { id: setup[role][0], name: setup[role][0], missing: catalog ? 'unavailable' : 'unknown' });
  }
  return [result];
});

// The roles of a setup whose model differs from the current choice, in the order story, light, photo; a light or photo
// model left on its default differs too. A setup whose photo reader is the device's (DEVICE_READER,
// js/core/photo-model.js) matches only the empty photo choice.
export function setupDifferences(state, setup) {
  const offered = id => (state.models || []).some(item => item.id === id);
  return [['story', 'model'], ['light', 'lightModel'], ['photo', 'photoModel']].filter(([role, field]) => {
    const wanted = setup[role];
    return wanted && !wanted.missing && (wanted.device ? state[field] !== '' : state[field] !== wanted.id || !offered(wanted.id));
  }).map(([role]) => role);
}
