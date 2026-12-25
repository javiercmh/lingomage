// "Set up AI": opens App² Settings → AI over LingoMage (ai.openSettings) on hosts that support it.
// Older hosts and browsers get the written directions instead. A connection made there reaches the app
// as app2:ai:connection, which refreshes the AI models settings (js/generation/model-settings.js).
import { ai } from '../bridge.js';
import { t } from './i18n.js';

// -> boolean. Any failure of the probe means "show the written directions".
export async function canOpenAiSetup() {
  if (typeof ai.settingsSupported !== 'function') return false;
  try { return !!(await ai.settingsSupported()); } catch { return false; }
}

// The card at the top of Create while AI is not ready. kind: 'connect' (no service), 'model' (no story model) or ''
// (hidden). canOpen false leaves the written directions without a button.
export function paintAiCard($, kind, { canOpen = true } = {}) {
  $('ai-setup-card').hidden = !kind;
  if (!kind) return;
  const model = kind === 'model';
  $('ai-setup-card-title').textContent = model ? t('Choose a story model') : t('Connect an AI service');
  $('ai-setup-card-text').textContent = model ? t('Your service is connected. Pick the model that writes your stories.')
    : canOpen ? t('LingoMage needs one to write your stories.') : t('Open App² → Settings → AI and connect an AI service, then return here.');
  $('ai-setup-card-open').textContent = model ? t('Choose a model') : t('Set up AI');
  $('ai-setup-card-open').hidden = !canOpen;
}

// Shows `button` when App² can open its AI settings; a failed open is reported through `report(message)`.
export function bindAiSetupButton(button, report) {
  button.addEventListener('click', () => { ai.openSettings().catch(error => report(error?.message || String(error))); });
}
