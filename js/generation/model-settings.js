// Settings → AI models: loading providers and models from the host, and the
// generation preference controls. Choosing a model: js/generation/model-sheet.js.
// The code is the former app.js section, moved verbatim; app.js calls createModelSettings where it used to be.
import { t } from '../core/i18n.js';
import { ai } from '../bridge.js';

export function createModelSettings({
  $, modelSheet, PREFERRED_MODEL, setReadyNotifications, setView, state,
  trySaveSettings
}) {
  let modelRefreshVersion = 0;
  async function refreshModels() {
    if (state.storageBlocked) return;
    const refreshVersion = ++modelRefreshVersion;
    if (!ai.available) { $('ai-setup').hidden = false; $('model-controls').hidden = true; modelSheet.close(); return; }
    try {
      const {providers} = await ai.providers();
      if (refreshVersion !== modelRefreshVersion) return;
      const connected = providers?.filter(provider => provider.connected) || [];
      const provider = connected.find(item => item.id === state.providerId) || connected[0];
      if (!provider) {
        state.models = [];
        $('ai-setup').hidden = false; $('model-controls').hidden = true; modelSheet.close();
        $('ai-setup').querySelector('.helper').textContent = ai.developmentLive
          ? t('ChatGPT is not connected in Codex. Run `codex login`, then restart the development server with --chatgpt.')
          : t('Open App² → Settings → AI, then connect a provider. Return here when it’s ready.');
        return;
      }
      const hadModel = !!state.model;
      const providerChanged = !!state.providerId && state.providerId !== provider.id;
      if (providerChanged) { state.model = ''; state.reasoning = ''; state.lightModel = ''; state.lightReasoning = ''; state.models = []; }
      state.providerId = provider.id; $('ai-setup').hidden = true; $('model-controls').hidden = false;
      const response = await ai.models(provider.id);
      if (refreshVersion !== modelRefreshVersion) return;
      state.models = response.models || [];
      if (!state.models.some(model => model.id === state.model)) { state.model = ''; state.reasoning = ''; }
      if (state.lightModel && !state.models.some(model => model.id === state.lightModel)) { state.lightModel = ''; state.lightReasoning = ''; }
      trySaveSettings(); // A write failure is reported by the settings notice; it does not mean the provider is unavailable.
      if (state.models.length) {
        const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const preferred = ai.developmentMock ? state.models[0] : (state.models.find(item => item.id === state.model) || (!providerChanged && !hadModel && state.models.find(item => normalize(item.id) === normalize(PREFERRED_MODEL) || normalize(item.name) === normalize(PREFERRED_MODEL))));
        state.model = preferred ? preferred.id : '';
        if (preferred) { if (!preferred.reasoningLevels?.includes(state.reasoning)) state.reasoning = ''; trySaveSettings(); }
      } else { state.model = ''; state.reasoning = ''; }
      modelSheet.paint();
    } catch { if (refreshVersion !== modelRefreshVersion) return; $('ai-setup').hidden = false; $('model-controls').hidden = true; modelSheet.close(); }
  }
  $('language-settings-open').addEventListener('click', () => { setView('profile'); $('my-languages').scrollIntoView({ block: 'start' }); });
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
  $('note-density').addEventListener('change', () => { state.noteDensity = $('note-density').value; trySaveSettings(); });
  window.addEventListener('app2:ai:connection', refreshModels);
  window.addEventListener('pageshow', () => { if (document.visibilityState === 'visible') refreshModels(); });
  return {
    refreshModels
  };
}
