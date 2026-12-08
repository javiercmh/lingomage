// Recommended models per role with their recommended effort, at most one per provider, and the effort a request uses.
// Evidence: docs/evaluation/generation-tests/results.md.
export const SUGGESTED_MODELS = { story: { 'gpt-6.2-sol': 'low', 'gemini-4-neon': 'medium' }, light: { 'gpt-6-luna': 'high', 'gemini-4-hydrogen': 'low' } };
const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// The provider heading and short name of a model. Hosts without group/label put both in a Combined name.
export function modelParts(model, providerId) {
  if (model.group || model.label) return { group: model.group || '', label: model.label || model.name };
  const at = providerId === 'combined' ? model.name?.indexOf(' · ') : -1;
  return at > 0 ? { group: model.name.slice(0, at), label: model.name.slice(at + 3) } : { group: '', label: model.name };
}

// The recommended effort of a recommended model; undefined for any other model.
export const suggestedEffort = (model, role, providerId) => Object.entries(SUGGESTED_MODELS[role]).find(([id]) =>
  [model.id, model.name, modelParts(model, providerId).label].some(name => normalize(name) === normalize(id)))?.[1];

// The effort to send: the learner's choice, else the recommended one, else '' (provider default).
export function resolveEffort(model, saved, role, providerId) {
  const offered = level => model.reasoningLevels?.includes(level), recommended = suggestedEffort(model, role, providerId);
  return offered(saved) ? saved : offered(recommended) ? recommended : '';
}
export function storyEffort(state) {
  const model = (state.models || []).find(item => item.id === state.model);
  return model ? resolveEffort(model, state.reasoning, 'story', state.providerId) : state.reasoning;
}
