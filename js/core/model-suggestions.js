// Recommended models per role with their recommended effort, and the effort a request uses. Evidence:
// docs/evaluation/generation-tests/results.md. The recommended setup of each provider names one model and effort per role.
export const SUGGESTED_SETUPS = {
  ChatGPT: { story: ['gpt-6.2-sol', 'low'], light: ['gpt-6.1-terra', 'medium'], photo: ['gpt-6-luna', 'low'] },
  Gemini: { story: ['gemini-4-neon', 'medium'], light: ['gemini-4-hydrogen', 'low'], photo: ['gemini-3.5-flash-lite', 'low'] },
  Claude: { story: ['claude-opus-5-5', 'low'], light: ['claude-sonnet-5-5', 'medium'], photo: ['claude-haiku-5-5', 'low'] }
};
// Role → model id → effort, at most one model per provider.
export const SUGGESTED_MODELS = Object.fromEntries(['story', 'light', 'photo'].map(role =>
  [role, Object.fromEntries(Object.values(SUGGESTED_SETUPS).map(setup => setup[role]))]));
// Reading a photo is perception, not reasoning: without a choice the lowest effort the model offers is sent.
const PHOTO_EFFORTS = ['none', 'minimal', 'low'];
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

// The effort to send: the learner's choice, else the recommended one, else '' (provider default).
export function resolveEffort(model, saved, role, providerId) {
  const offered = level => model.reasoningLevels?.includes(level), recommended = suggestedEffort(model, role, providerId);
  return offered(saved) ? saved : offered(recommended) ? recommended : role === 'photo' ? PHOTO_EFFORTS.find(offered) || '' : '';
}
export function storyEffort(state) {
  const model = (state.models || []).find(item => item.id === state.model);
  return model ? resolveEffort(model, state.reasoning, 'story', state.providerId) : state.reasoning;
}

// The providers whose recommended story and light models are both offered, as { provider, story, light, photo }
// where each role holds the model. photo is absent when its model is not offered or photos are not wanted.
export const availableSetups = (models, providerId, withPhoto = false) => Object.entries(SUGGESTED_SETUPS).flatMap(([provider, setup]) => {
  const [story, light, photo] = ['story', 'light', 'photo'].map(role => models.find(model => isModel(model, setup[role][0], providerId)));
  return story && light ? [{ provider, story, light, ...(withPhoto && photo && photo.images !== false ? { photo } : {}) }] : [];
});

// The roles of a setup that differ from the current choice, in the order story, light, photo. A role differs by
// model or by the effort that would be sent; a light or photo model left on its default differs too. A setup whose
// photo reader is the device's (DEVICE_READER, js/core/photo-model.js) matches only the empty photo choice.
export function setupDifferences(state, setup) {
  const models = state.models || [], effort = (model, saved, role) => resolveEffort(model, saved, role, state.providerId);
  const differs = (role, field, reasoningField, wanted) => {
    const chosen = models.find(item => item.id === state[field]);
    return state[field] !== wanted.id || !chosen || effort(chosen, state[reasoningField], role) !== effort(wanted, '', role);
  };
  return [
    state.model !== setup.story.id || storyEffort(state) !== effort(setup.story, '', 'story') ? 'story' : '',
    differs('light', 'lightModel', 'lightReasoning', setup.light) ? 'light' : '',
    setup.photo && (setup.photo.device ? state.photoModel !== '' : differs('photo', 'photoModel', 'photoReasoning', setup.photo)) ? 'photo' : ''
  ].filter(Boolean);
}
