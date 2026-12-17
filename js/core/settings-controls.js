// Settings persistence and controls: what settings.json loads into state, the save transaction and its notice, and
// keeping Settings controls in line with state (the AI model rows and sheet: js/generation/model-sheet.js).
// The code is the former app.js section, moved verbatim; app.js calls createSettingsControls where it used to be.
import { isDisplayLanguage, t } from './i18n.js';
import { MAX_NOTE_PARTS } from '../generation/learning-validation.js';
import { createSettingsFeedback } from './settings-feedback.js';
import { createSettingsPersistence } from './workspace-storage.js';
import { LANGUAGE_LOCALES, validLocaleFor } from './locales.js';

export function createSettingsControls({
  $, enabledLanguages, LANGUAGES, levelDefinition, LEVELS, paintNotificationControls, renderPlayerFollow,
  setReaderTextSize, state, STORY_GUIDES, syncDisplayLanguage, syncLanguageSettings, syncModelControls, syncTheme = () => {}, workspaceStorage
}) {
  // What this version loads into runtime state. Every other entry in settings.json is preserved by saves.
  const SETTINGS_ADMIT = {
    targetLanguages: code => Object.hasOwn(LEVELS, code),
    standardizedLevels: (code, level) => Object.hasOwn(LEVELS, code) && Boolean(levelDefinition(code, level)),
    learnerProfiles: (code, value) => Object.hasOwn(STORY_GUIDES, code) && typeof value === 'string',
    languageExpectations: (code, value) => Object.hasOwn(STORY_GUIDES, code) && typeof value === 'string',
    languageLocales: (code, locale) => Object.hasOwn(LANGUAGE_LOCALES, code) && validLocaleFor(code, locale),
    explanationLanguages: (code, value) => Object.hasOwn(LANGUAGE_LOCALES, code) && isDisplayLanguage(value),
    languageOrder: code => Object.hasOwn(LANGUAGES, code)
  };
  const settingsPersistence=createSettingsPersistence({storage:workspaceStorage,state,admit:SETTINGS_ADMIT,
    onRollback:() => syncSettingsControls(),
    onReapply:({changes}) => {
      syncSettingsControls();
      if (state.player && changes.some(change => change.path.join('.') === 'readingPreferences.followAlong')) { state.following = state.followAlong; renderPlayerFollow(); }
    },
    onError:info => settingsFeedback.show(info),
    onSaved:() => { if (!settingsPersistence.pending) settingsFeedback.clear(); }});
  const settingsFeedback = createSettingsFeedback({$, document, persistence:settingsPersistence, readerOpen:() => $('reader-dialog').open});
  function syncNoteDensity() {
    for (const option of document.querySelectorAll('#note-density input')) {
      option.checked = option.value === state.noteDensity;
    }
  }
  // Puts every control a settings save can touch back in line with state after a rollback or a retry.
  // Re-rendered language rows keep keyboard focus and uncommitted typing.
  function syncSettingsControls() {
    syncLanguageSettings(); syncDisplayLanguage(); syncTheme();
    setReaderTextSize(state.readerFontSize);
    $('furigana-toggle').checked=state.furigana;
    $('reader-story').classList.toggle('hide-furigana', !state.furigana);
    $('reader-title').classList.toggle('hide-furigana', !state.furigana);
    document.querySelectorAll('#reader-help .story-text').forEach(node=>node.classList.toggle('hide-furigana', !state.furigana));
    $('language-setup').hidden=Boolean(enabledLanguages().length) || state.languageSetupDismissed;
    $('player-rate').value=String(state.speechRate);
    if (state.player && state.playerRate !== state.speechRate) { state.playerRate=state.speechRate; state.player.setRate(state.speechRate); }
    // During playback `following` may differ from the preference (manual scroll); otherwise it mirrors the saved Follow setting.
    if (!state.player) { state.following=state.followAlong; renderPlayerFollow(); }
    $('background-context').checked = state.backgroundStoryContext;
    $('split-notes').checked = state.splitNotes;
    $('concurrent-requests').checked = state.concurrentRequests;
    syncNoteDensity();
    $('pull-to-check-updates').checked = state.pullToCheckUpdates;
    $('retry-broken').checked = state.retryBrokenReplies;
    paintNotificationControls();
    syncModelControls();
  }
  // Settings → Split vocabulary notes: paragraph parts of similar size (up to MAX_NOTE_PARTS; Allow concurrent requests runs
  // up to MAX_PARALLEL at once, else one at a time), or one request.
  const noteParts = () => state.splitNotes === false ? 1 : MAX_NOTE_PARTS;
  return {
    noteParts, syncNoteDensity, SETTINGS_ADMIT, settingsFeedback,
    settingsPersistence
  };
}
