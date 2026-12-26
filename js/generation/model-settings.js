// Settings → AI models: loading providers and models from the host, and the
// generation preference controls. Choosing a model: js/generation/model-sheet.js.
// The code is the former app.js section, moved verbatim; app.js calls createModelSettings where it used to be.
import { t } from '../core/i18n.js';
import { ai, textRecognition } from '../bridge.js';
import { onConnectionChange } from '../core/connection.js';
import { bindAiSetupButton, canOpenAiSetup, paintAiCard } from '../core/ai-setup.js';

export function createModelSettings({
  $, modelSheet, PREFERRED_MODEL, setReadyNotifications, openLanguages, state,
  trySaveSettings, onAiConnection = () => {}
}) {
  let modelRefreshVersion = 0;
  // Host-aware wording: inside an integrated host (App² 12+ or a standalone build) services live in LingoMage Settings.
  $('model-footer').textContent = t(ai.hostSettings ? 'Manage AI services in Settings.' : 'Connect more AI services in App² → Settings → AI.');
  function createNote(text) { const note = $('create-ai-note'); note.textContent = text || ''; note.hidden = !text; }
  // A missing story model is chosen in LingoMage Settings on every host; a missing service on integrated hosts too.
  let cardKind = '';
  function card(kind, options) { cardKind = kind; paintAiCard($, kind, options); }
  // Known only once the host has answered; a failed check keeps the last answer.
  function connection(connected) { state.aiConnected = connected; onAiConnection(); }
  $('ai-setup-card-open').addEventListener('click', () => {
    if (cardKind !== 'connect' || ai.hostSettings) { window.dispatchEvent(new Event('lingomage:services')); return; }
    ai.openSettings().catch(error => { $('ai-setup-card-text').textContent = error?.message || String(error); });
  });
  async function refreshModels() {
    if (state.storageBlocked) return;
    const refreshVersion = ++modelRefreshVersion;
    $('ai-models-error').hidden = true;
    // The device's own text recognition does not depend on an AI service: photos can be imported without one.
    state.deviceTextRecognition = (await textRecognition.availability().catch(() => null))?.available === true;
    if (refreshVersion !== modelRefreshVersion) return;
    if (!ai.available) { connection(false); createNote(''); card('connect', { canOpen: !!ai.hostSettings }); $('ai-setup').hidden = false; $('model-controls').hidden = true; modelSheet.close(); return; }
    try {
      const {providers} = await ai.providers();
      if (refreshVersion !== modelRefreshVersion) return;
      const connected = providers?.filter(provider => provider.connected) || [];
      const provider = connected.find(item => item.id === state.providerId) || connected[0];
      connection(Boolean(provider));
      if (!provider) {
        state.models = []; state.modelsUnloaded = false; createNote('');
        card('connect', { canOpen: !!ai.hostSettings });
        $('ai-setup').hidden = false; $('model-controls').hidden = true; modelSheet.close();
        if (ai.hostSettings) { $('ai-setup').hidden = true; $('ai-settings').hidden = true; return; }
        const helper = $('ai-setup').querySelector('.helper');
        helper.textContent = ai.developmentLive
          ? t('ChatGPT is not connected in Codex. Run `codex login`, then restart the development server with --chatgpt.')
          : t('Open App² → Settings → AI, then connect an AI service. Return here when it’s ready.');
        $('ai-setup-open').hidden = true;
        if (!ai.developmentLive && await canOpenAiSetup() && refreshVersion === modelRefreshVersion) {
          helper.textContent = t('Connect an AI service in App² to write stories.');
          $('ai-setup-open').hidden = false;
          card('connect');
        }
        return;
      }
      if (ai.hostSettings) $('ai-settings').hidden = false;
      const hadModel = !!state.model;
      const providerChanged = !!state.providerId && state.providerId !== provider.id;
      if (providerChanged) { state.model = ''; state.lightModel = ''; state.photoModel = ''; state.models = []; }
      // A provider is connected now, so the Create form's "Set up AI" button has done its job too.
      state.providerId = provider.id; $('ai-setup').hidden = true; $('model-controls').hidden = false; $('form-ai-setup').hidden = true;
      createNote(''); card('');
      const response = await ai.models(provider.id);
      if (refreshVersion !== modelRefreshVersion) return;
      state.models = response.models || [];
      state.modelsUnloaded = false;
      // Hosts that cannot send images to the AI and have no text recognition of their own hide the Photo import model
      // and the Photos import.
      state.imagesSupported = await ai.imagesSupported();
      if (refreshVersion !== modelRefreshVersion) return;
      if (!state.models.some(model => model.id === state.model)) state.model = '';
      if (state.lightModel && !state.models.some(model => model.id === state.lightModel)) { state.lightModel = ''; }
      if (state.photoModel && !state.models.some(model => model.id === state.photoModel)) { state.photoModel = ''; }
      trySaveSettings(); // A write failure is reported by the settings notice; it does not mean the provider is unavailable.
      if (state.models.length) {
        const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const preferred = ai.developmentMock ? state.models[0] : (state.models.find(item => item.id === state.model) || (!providerChanged && !hadModel && state.models.find(item => normalize(item.id) === normalize(PREFERRED_MODEL) || normalize(item.name) === normalize(PREFERRED_MODEL))));
        state.model = preferred ? preferred.id : '';
        if (preferred) trySaveSettings();
      } else state.model = '';
      modelSheet.paint();
    } catch {
      // The host or the provider could not answer (often the network): offer a retry, not "connect a provider",
      // which would send someone with a working connection back to setup.
      if (refreshVersion !== modelRefreshVersion) return;
      createNote(''); card(''); state.modelsUnloaded = true;
      $('ai-setup').hidden = true; $('model-controls').hidden = true; $('ai-models-error').hidden = false; modelSheet.close();
    }
  }
  $('ai-models-retry').addEventListener('click', () => refreshModels());
  bindAiSetupButton($('ai-setup-open'), message => { $('ai-setup').querySelector('.helper').textContent = message; });
  for (const id of ['language-settings-open', 'create-languages-manage', 'create-languages-footer-link']) {
    $(id)?.addEventListener('click', () => { $('create-settings-dialog').close?.(); openLanguages('create', $(id)); });
  }
  $('language-setup-dismiss').addEventListener('click', () => {
    state.languageSetupDismissed = true;
    $('language-setup').hidden = true;
    if (!trySaveSettings()) $('language-setup-dismiss').focus();
  });
  $('retry-broken').addEventListener('change', () => { state.retryBrokenReplies = $('retry-broken').checked; trySaveSettings(); });
  $('notify-ready').addEventListener('change', () => setReadyNotifications($('notify-ready').checked));
  // Estimates follow the form and the model settings they depend on.
  $('split-notes').addEventListener('change', () => { state.splitNotes = $('split-notes').checked; trySaveSettings(); });
  $('concurrent-requests').addEventListener('change', () => { state.concurrentRequests = $('concurrent-requests').checked; trySaveSettings(); });
  // Settings → Vocabulary notes: picks the notes prompt for chapters started from now on (PED-002).
  $('note-density').addEventListener('change', event => { state.noteDensity = event.target.value; trySaveSettings(); });
  window.addEventListener('app2:ai:connection', refreshModels);
  onConnectionChange(online => { if (online && state.modelsUnloaded) refreshModels(); });
  window.addEventListener('pageshow', () => { if (document.visibilityState === 'visible') refreshModels(); });
  return {
    refreshModels
  };
}
