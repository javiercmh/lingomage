// Settings → Language (interface) and the Explanation language default of Settings → My languages (AI-written notes,
// explanations, translations). Each language's own choice is in js/screens/language-settings.js.
import { DISPLAY_LANGUAGES, defaultExplanationLanguage, isDisplayLanguage, localize, t } from './i18n.js';

export function createDisplayLanguage({ $, state, syncLanguageSettings, trySaveSettings, blockedReason, reload }) {
  const app = $('app-language'), explanations = $('explanation-language'), note = $('app-language-note');
  const option = (value, label) => Object.assign(document.createElement('option'), { value, textContent: label });
  app.append(option('auto', t('Phone language')));
  explanations.append(option('app', t('Same as app ({language})', { language: DISPLAY_LANGUAGES[defaultExplanationLanguage({})] })));
  for (const [code, name] of Object.entries(DISPLAY_LANGUAGES)) for (const select of [app, explanations]) {
    const item = option(code, name); item.lang = code; select.append(item);
  }
  function syncDisplayLanguage() {
    app.value = state.appLanguage === 'auto' || isDisplayLanguage(state.appLanguage) ? state.appLanguage : 'en';
    explanations.value = isDisplayLanguage(state.explanationLanguage) ? state.explanationLanguage : 'app';
  }
  // The interface is built once per page, so a new language reloads it, never over unsaved work.
  app.addEventListener('change', () => {
    const reason = blockedReason();
    note.textContent = reason ? localize(reason) : ''; note.hidden = !reason;
    if (reason) { syncDisplayLanguage(); return; }
    state.appLanguage = app.value;
    if (trySaveSettings()) reload();
  });
  explanations.addEventListener('change', () => { state.explanationLanguage = explanations.value; if (trySaveSettings()) syncLanguageSettings(); });
  return { syncDisplayLanguage };
}
