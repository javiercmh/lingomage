// "Set up AI": opens App² Settings → AI over LingoMage (ai.openSettings) on hosts that support it.
// Older hosts and browsers get the written directions instead. A connection made there reaches the app
// as app2:ai:connection, which refreshes the AI models settings (js/generation/model-settings.js).
import { ai } from '../bridge.js';

// -> boolean. Any failure of the probe means "show the written directions".
export async function canOpenAiSetup() {
  if (typeof ai.settingsSupported !== 'function') return false;
  try { return !!(await ai.settingsSupported()); } catch { return false; }
}

// Shows `button` when App² can open its AI settings; a failed open is reported through `report(message)`.
export function bindAiSetupButton(button, report) {
  button.addEventListener('click', () => { ai.openSettings().catch(error => report(error?.message || String(error))); });
}
