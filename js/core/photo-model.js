// Settings → AI models → Photo import model: the model that reads the text of photos (Library → Import story → Photos). It is a
// category of its own, not a light task: empty, or no longer offered by the provider, means the device's own text
// recognition where the host has it, else the story model. A model the
// host reports as text only (images: false) cannot read photos; a model that says nothing is tried.
import { resolveEffort } from './model-suggestions.js';

export const readsPhotos = model => model.images !== false;
// The device's own text recognition (system OCR, `textRecognition` in js/bridge.js), on hosts that offer it (the
// standalone iOS app). It is the empty choice there, so it is the default and the recommended reader: free, offline,
// and the photo stays on the device. An AI model is used only when the learner picks one.
export const DEVICE_READER = Object.freeze({ id: '', device: true });

// {device: true} where the device reads photos and no AI model is picked, else {providerId, model, reasoning} to
// read photos with, or {problem} when no model can: 'none' (no models offered),
// 'text-only' (the chosen Photo import model), 'story-text-only' (no Photo import model is chosen and the story model cannot).
// The effort is the learner's choice for the Photo import model, else the lowest the model offers; reading is not reasoning.
export function photoModelChoice(state) {
  const models = state.models || [], picked = models.find(item => item.id === state.photoModel);
  if (!picked && state.deviceTextRecognition) return { device: true };
  const model = picked || models.find(item => item.id === state.model);
  if (!model) return { problem: 'none' };
  if (!readsPhotos(model)) return { problem: picked ? 'text-only' : 'story-text-only' };
  return { providerId: state.providerId, model, reasoning: resolveEffort(model, picked ? state.photoReasoning : '', 'photo', state.providerId) };
}
