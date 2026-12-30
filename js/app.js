import { localize, t } from './core/i18n.js';
import { lightTasks } from './core/light-model.js';
import { hasMultipleLocales, languageKey, localeLabel, selectedLocale } from './core/locales.js';
import { ai, dataBackup, textRecognition, updates, readFile, writeFile, writeFileAsync, listFiles, selectionMenu, clipboard, hasNotificationPermission, openNotificationSettings } from './bridge.js';
import { createSelectionMenuRouter } from './core/selection-menu.js';
import { SPEECH_RATES } from './reader/reader-player.js';
import { parseContent, validateStory } from './generation/learning-validation.js';
import { NOTE_DENSITIES, DEFAULT_NOTE_DENSITY, scopeGuide } from './generation/prompts.js';
import { scopeHelper } from './generation/scope-helper.js';
import { createWorkspaceStorage, optionalStore } from './core/workspace-storage.js';
import { createAiSession } from './core/ai-session.js';
import { createDisplayLanguage } from './core/display-language.js';
import { createThemeControl, normalizeTheme } from './core/theme.js';
import { unsavedWorkReason } from './core/settings-feedback.js';
import { createStatsView } from './screens/stats-view.js';
import { createInsightsView } from './screens/insights-view.js';
import { createReadingReminders } from './tracking/reading-reminders.js';
import { createWordHelp } from './screens/word-help.js';
import { createLanguageSettings } from './screens/language-settings.js';
import { createLanguagesPage } from './screens/languages-page.js';
import { canOpenAiSetup } from './core/ai-setup.js';
import { createOnboarding, needsOnboarding } from './screens/onboarding.js';
import { createImportDialog } from './screens/import-dialog.js';
import { createShareDialog } from './screens/share-dialog.js';
import { createReaderPlayerUi } from './reader/reader-player-ui.js';
import { createLibraryView } from './screens/library-view.js';
import { createGenerationStatusUi } from './generation/generation-status-ui.js';
import { createVocabWarmup } from './generation/vocab-warmup.js';
import { createCreateFlow } from './screens/create-flow.js';
import { createReaderView } from './reader/reader-view.js';
import { createGenerationBar } from './generation/generation-bar.js';
import { createBackgroundContext } from './generation/background-context.js';
import { createLearnerTracking } from './tracking/learner-tracking.js';
import { createSettingsControls } from './core/settings-controls.js';
import { createContextStep } from './reader/story-context.js';
import { createCheckpointRecovery } from './generation/checkpoint-recovery.js';
import { createGenerationResults } from './generation/generation-results.js';
import { createLibrarySelection } from './screens/library-selection.js';
import { createStoryRebuild } from './reader/story-rebuild.js';
import { createReaderControls } from './reader/reader-controls.js';
import { createContinueFlow } from './reader/continue-flow.js';
import { createChapterBrief } from './reader/chapter-brief.js';
import { createStoryQuestion } from './reader/story-question.js';
import { createModelSettings } from './generation/model-settings.js';
import { createModelSheet } from './generation/model-sheet.js';
import { createServiceDetail } from './screens/service-detail.js';
import { createBackupSheet } from './screens/backup-sheet.js';
import { createKeySheet } from './screens/key-sheet.js';
import { createUpdateSheet, createUpdateBanner } from './screens/update-sheet.js';
import { createReaderSelection } from './reader/reader-selection.js';
import { createReaderListen } from './reader/reader-listen.js';
import { createHelpCards } from './reader/help-cards.js';
import { createReaderRequests } from './reader/reader-requests.js';
import { createDefineNote } from './reader/define-note.js';
import { cancelDialog, createBackNavigation } from './core/back-navigation.js';

// Every ai.start goes through aiSession; multi-request operations scope it with aiSession.run, and
// cleanup-only paths (finish request, save response, acknowledge, discard) never open a session.
const aiSession = createAiSession({ ai });
const LANGUAGES = {de:'German',en:'English',ja:'Japanese',ru:'Russian','es-CL':'Spanish',fr:'French'};
// English names go into prompts; labels are what the learner sees.
const LANGUAGE_LABELS = Object.fromEntries(Object.entries(LANGUAGES).map(([code, name]) => [code, t(name)]));
const SPEECH_LANGUAGES = { de: 'de-DE', en: 'en-US', ja: 'ja-JP', ru: 'ru-RU', 'es-CL': 'es-CL', fr: 'fr-FR' };
const PROFILE_DEFINITIONS = readJson('data/learning-profiles.json', {});
const STORY_GUIDES = PROFILE_DEFINITIONS.generationGuides;
const JOURNEY_DESCRIPTIONS = PROFILE_DEFINITIONS.languages;
const LEVELS = PROFILE_DEFINITIONS.standardizedLevels;
const SCOPES = PROFILE_DEFINITIONS.scopes;
function levelDefinition(language, id) { return LEVELS[languageKey(language)]?.levels.find(level => level.id === id); }
function guideFor(language, id) { const key = languageKey(language); return levelDefinition(key, id)?.guide || STORY_GUIDES[key]?.[id] || ''; }
function readingDescription(language, id) { const key = languageKey(language); return levelDefinition(key, id)?.description || JOURNEY_DESCRIPTIONS[key]?.[id] || ''; }
function fillLevelOptions(select, language, selected) {
  const key = languageKey(language);
  select.textContent = '';
  const placeholder = document.createElement('option'); placeholder.value = ''; placeholder.textContent = t('Choose a reading level'); select.append(placeholder);
  LEVELS[key].levels.forEach(level => { const option = document.createElement('option'); option.value = level.id; option.textContent = t(level.label); select.append(option); });
  select.value = levelDefinition(key, selected) ? selected : '';
}
const LEGACY_SCOPES = { longer: 'chapter' };
function normalizeScope(value) { return SCOPES[value] ? value : SCOPES[LEGACY_SCOPES[value]] ? LEGACY_SCOPES[value] : 'scene'; }
// Each Reading scope control: its helper line, and the language and level that decide the length named there.
const SCOPE_CONTROLS = {
  'reading-scope': { helper: 'scope-description', level: 'difficulty', language: () => $('language').value },
  'reader-scope': { helper: 'reader-scope-description', level: 'reader-level', language: () => readerStory()?.language }
};
function describeScope(input) {
  const { helper, level, language } = SCOPE_CONTROLS[input.id], scope = normalizeScope(input.value);
  $(helper).textContent = scopeHelper({ description: SCOPES[scope].description, scope, language: languageKey(language()), difficulty: $(level).value });
  if (input.id === 'reading-scope') syncCreateSettingsSummary();
}
function setScope(input, value) {
  const scope = normalizeScope(value); input.value = scope;
  document.querySelectorAll(`#${input.id}-group [role="radio"]`).forEach(button => { const on = button.dataset.value === scope; button.setAttribute('aria-checked', String(on)); button.tabIndex = on ? 0 : -1; });
  describeScope(input);
}
function setScopeDisabled(input, disabled) { input.disabled = disabled; document.querySelectorAll(`#${input.id}-group [role="radio"]`).forEach(button => { button.disabled = disabled; }); }
function fillScopeOptions(input, selected = 'scene') {
  const group = $(`${input.id}-group`);
  if (group) {
    group.textContent = '';
    Object.entries(SCOPES).forEach(([value, scope]) => {
      const button = document.createElement('button'); button.type = 'button'; button.setAttribute('role', 'radio'); button.dataset.value = value; button.className = 'segment'; button.textContent = t(scope.label);
      button.addEventListener('click', () => { if (!button.disabled) setScope(input, value); });
      button.addEventListener('keydown', event => {
        const keys = Object.keys(SCOPES), step = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0;
        if (!step) return; event.preventDefault();
        const next = keys[(keys.indexOf(input.value) + step + keys.length) % keys.length]; setScope(input, next); group.querySelector(`[data-value="${next}"]`).focus();
      });
      group.append(button);
    });
  }
  setScope(input, selected);
}

// PREFERRED_MODEL preselects the story model on first use only.
const PREFERRED_MODEL = 'gpt-6.2-sol';
const $ = id => document.getElementById(id);
// Runtime state by area. Every field a module reads or sets is declared here with its initial value.
const state = {
  // Stores
  stories: [], current: null, readerPositions: {}, checkpointBlocked: false, storageBlocked: false,
  // Settings (saved in data/settings.json; SETTINGS_ADMIT in js/core/settings-controls.js limits what loads)
  languageOrder: Object.keys(LANGUAGES), standardizedLevels: {}, targetLanguages: {}, learnerProfiles: {},
  appLanguage: 'en', explanationLanguage: 'app', explanationLanguages: {}, theme: 'dark',
  languageExpectations: {}, languageLocales: {}, languageSetupDismissed: false, providerId: '', model: '', lightModel: '',
  photoModel: '', imagesSupported: false, deviceTextRecognition: false, lightTasks: null, splitNotes: true, concurrentRequests: true,
  pullToCheckUpdates: true, noteDensity: DEFAULT_NOTE_DENSITY, retryBrokenReplies: true, notifyWhenReady: false, backgroundStoryContext: true, aiNoticeSeen: false, weeklyReadingDays: 0, readingReminder: null,
  shareVocabularyNotes: false, readerFontSize: 19, furigana: true, speechRate: 1,
  // First launch: '' not started, 'story' in the tutorial, 'done'. aiConnected is null until the host has answered.
  onboarding: '', aiConnected: null,
  // AI models offered by the host
  models: [],
  modelsUnloaded: false,
  // AI requests in flight and unsaved responses
  requestId: null, pendingStoryRequestId: null, pendingGeneration: null, pendingReaderRequestId: null,
  pendingReaderResult: null, activeHelpRequest: null, activeChapterRequest: null, readerEditBusy: false,
  readerEditDraft: null, readerHelpBusy: false, helpLanes: new Set(), memoryRebuildFailure: null,
  // Reader
  readerId: null, readerChapter: 0, readerVersion: 0, readerSelection: null, readerHistoryEntry: false,
  wordNoteTrigger: null, explanationSelectionMode: false, selectedExplanationIds: new Set(), selectionFocusId: '',
  followUpEdit: null, readerRemoval: null, switchingReader: false,
  // Chapter listening
  speechVersionKey: '', playerEnabled: false, player: null, playerUnits: [], playerRate: null, following: true,
  // Library
  libraryLanguage: 'all', librarySort: 'recent', storyMenu: null, libraryStale: false, libraryPlainHero: false,
  deleteTrigger: null, deleteStoryIds: new Set(), storySelectionMode: false, selectedStoryIds: new Set(),
  storySelectionFocusId: '', importingStory: false, importTrigger: null, importFromCreate: false, shareDialog: null, shareCopiedTimer: null,
  // Profile
  // Page
  toastTimer: null
};

// Bindings that several modules read and reassign live on `runtime`, so every module sees the current value.
const runtime = { pipeline: null, readerGeneration: null, creatingStory: false, readyKept: false, backgroundRun: null, playbackContext: {storyId:'', language:''} };
function readJson(path, fallback) {
  try { const text = readFile(path); return text.trim() ? JSON.parse(text) : fallback; }
  catch (error) { console.error(`Could not read ${path}`, error); return fallback; }
}
const workspaceStorage = createWorkspaceStorage({read:readFile, write:writeFile, writeAsync:writeFileAsync, exists:path => { const files=listFiles({strict:true}); return files.some(file=>file.name === path); }});
// Android's own selection menu would compete with the LingoMage bar on story text, but fields need Cut/Copy/Paste.
const selectionMenuRouter = createSelectionMenuRouter({ host: selectionMenu, document, window });

// The chapter record behind the story counts follows the saved stories; it is optional data and never fails a save.
function syncStoryRecord(completion = false) { try { signals.syncChapters(state.stories, {completion}); } catch (error) { console.error('Could not record stories', error); } }
function persistStories() { workspaceStorage.save('data/stories.json', state.stories); syncStoryRecord(); }
function persistReaderStory(story) {
  const alreadySaved = state.stories.some(item => item.id === story.id);
  if (!alreadySaved) state.stories.unshift(story);
  try { persistStories(); libraryChanged(); }
  catch (error) { if (!alreadySaved) state.stories = state.stories.filter(item => item.id !== story.id); throw error; }
}
function persistSettings() { settingsPersistence.save(); }
// A failed save has already been rolled back and reported by the settings feedback notice.
function trySaveSettings() { try { persistSettings(); return true; } catch { return false; } }
// The button beside "has to wait because concurrent requests are off". A failed write is reported by settingsFeedback.
function enableConcurrentRequests() { state.concurrentRequests = true; $('concurrent-requests').checked = true; trySaveSettings(); }
// Unreadable stores only; settings write failures are reported by settingsFeedback.
function showStorageErrors() {
  const errors=[...workspaceStorage.entries.values()].filter(entry=>entry.status === 'invalid' && !optionalStore(entry.path));
  const text=errors.map(entry=>localize(entry.error)).join(' '), message=$('storage-recovery-message');
  $('storage-recovery').hidden=!errors.length;
  if (message.textContent !== text) message.textContent=text;
  state.storageBlocked=errors.length > 0;
  if (runtime.pipeline) renderCheckpointRecovery();
  if (state.storageBlocked) { $('generate').disabled=true; applyStorageBlock(); }
}
// Settings stay readable (disclosure toggles work) but cannot be edited while a store is unreadable.
function applyStorageBlock() {
  document.querySelectorAll('#view-settings input, #view-settings select, #view-settings textarea, #view-settings button:not(#settings-back, .settings-destination, .language-toggle)').forEach(control=>{control.disabled=true;});
}
$('storage-retry').addEventListener('click', () => {
  const reason=unsavedWorkReason({state, pipeline: runtime.pipeline, persistence:settingsPersistence});
  $('storage-retry-note').textContent=localize(reason);
  if (!reason) window.location.reload();
});
// A toast confirms briefly; an error toast ({error: true}) stays until closed or replaced (DESIGN.md: Feedback channel).
function toast(message, { error = false, action } = {}) {
  const el = $('toast');
  ([...document.querySelectorAll('dialog[open]')].at(-1) || document.body).append(el);
  clearTimeout(state.toastTimer); el.classList.toggle('toast-action', error); el.textContent = '';
  if (error) {
    const text = document.createElement('span'); text.className = 'toast-text'; text.textContent = localize(message);
    const close = document.createElement('button'); close.type = 'button'; close.className = 'toast-close'; close.setAttribute('aria-label', t('Close')); close.textContent = '×';
    close.addEventListener('click', () => { el.hidden = true; });
    el.append(text, close);
    if (action) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'small-btn toast-button'; button.textContent = action.label;
      button.addEventListener('click', () => { el.hidden = true; action.run(); });
      close.before(button);
    }
  } else {
    el.textContent = localize(message);
    state.toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }
  el.hidden = false;
}
// Where Back from the Settings overview leads: the screen Settings was opened from.
let settingsOrigin = 'profile';
const activeView = () => document.querySelector('.view.active')?.id.slice('view-'.length);
function setView(name) {
  const from = activeView();
  if (name === 'settings' && from && from !== 'settings') settingsOrigin = from;
  if (name !== 'library' && state.storySelectionMode) leaveStorySelection();
  const tabView = name === 'settings' || name === 'insights' ? 'profile' : name; // Both are reached from Profile, which keeps its tab.
  document.querySelectorAll('.tab').forEach(tab => {
    const active = tab.dataset.view === tabView;
    tab.classList.toggle('active', active);
    if (active) tab.setAttribute('aria-current', 'page'); else tab.removeAttribute('aria-current');
  });
  document.querySelectorAll('.view').forEach(view => view.classList.toggle('active', view.id === `view-${name}`));
  const topbar = document.querySelector('.topbar');
  if (topbar) topbar.hidden = name !== 'create';
  if (name === 'library') renderLibrary();
  if (name === 'settings') { refreshServices(); refreshUpdates(); }
  if (name === 'profile') { renderStats(); renderLookups(); startStatsRefresh(); } else { stopStatsRefresh(); endRevisit(); }
  if (name === 'insights') renderInsights(); else stopInsights();
  if (name === 'profile' || name === 'settings') { renderTargetLanguageSettings(); if (state.storageBlocked) showStorageErrors(); }
  window.scrollTo(0, 0);
  history.replaceState?.({ ...history.state, lingomageView: name, lingomageSettingsOrigin: settingsOrigin }, '');
  renderReaderGeneration();
}
function storyInput() {
  workspaceStorage.assertWritable();
  const language = $('language').value, locale = selectedLocale(language, state.languageLocales), difficulty = $('difficulty').value;
  const level = levelDefinition(language, difficulty);
  if (!level) throw new Error('Choose a reading level before generating.');
  const scope = $('reading-scope').value;
  return JSON.stringify({ language: LANGUAGES[language], languageCode: locale, difficulty, framework: LEVELS[language].framework, levelDescription: level.guide, readingStartingPoint: state.standardizedLevels[language] || difficulty, readingSelfReport: level.description, languageExpectations: state.languageExpectations[language] || '', scope, scopeDescription: scopeGuide(scope, locale, difficulty), profileVersion: PROFILE_DEFINITIONS.version, topic: $('topic').value.trim(), practice: '' });
}
function updateCreateRegionNote() {
  const note = $('language-region-note');
  if (!note) return;
  const language = $('language').value;
  if (!hasMultipleLocales(language)) { note.hidden = true; note.textContent = ''; return; }
  const region = localeLabel(selectedLocale(language, state.languageLocales));
  note.hidden = !region;
  note.textContent = region ? t('Region: {region} (change in My languages).', { region }) : '';
}
function syncCreateSettingsSummary() {
  const summaryEl = $('create-settings-summary');
  if (!summaryEl) return;
  const language = $('language').value;
  const difficulty = $('difficulty').value;
  const scope = normalizeScope($('reading-scope').value);
  const langName = LANGUAGE_LABELS[language] || '';
  const scopeLabel = t(SCOPES[scope]?.label || 'Scene');
  if (difficulty) summaryEl.textContent = [langName, difficulty, scopeLabel].filter(Boolean).join(' · ');
  else {
    // Generate needs a level, so a missing one stands out here before the learner presses it.
    const missing = document.createElement('span'); missing.className = 'create-level-missing'; missing.textContent = t('Choose a reading level');
    summaryEl.replaceChildren(document.createTextNode(langName ? `${langName} · ` : ''), missing, document.createTextNode(` · ${scopeLabel}`));
  }
  const profileLevel = state.standardizedLevels[language] || '';
  const isOverride = Boolean(difficulty && profileLevel && difficulty !== profileLevel);
  const isChapter = scope === 'chapter';
  const badge = $('create-settings-badge');
  if (badge) {
    const parts = [];
    if (isOverride) parts.push(difficulty);
    if (isChapter) parts.push(scopeLabel);
    badge.textContent = parts.length === 2 ? parts.join(' · ') : isOverride ? t('{level} override', { level: difficulty }) : isChapter ? scopeLabel : '';
    badge.hidden = !badge.textContent;
  }
  const saveRow = $('create-save-default-row'), saveInput = $('create-save-default'), saveLabel = $('create-save-default-label');
  if (saveRow && saveInput && saveLabel) {
    saveRow.hidden = !isOverride;
    saveInput.checked = false;
    if (isOverride) saveLabel.textContent = t('Save {level} as default for {language}', { level: difficulty, language: langName });
  }
  const chips = $('create-language-chips');
  if (chips?.querySelectorAll) {
    chips.querySelectorAll('.create-language-chip').forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.code === language)));
  }
}
function renderCreateLanguageChips(enabledLanguages) {
  const zone = $('create-language-chips-zone'), chips = $('create-language-chips');
  const selectGroup = $('create-language-select-group'), thisStoryLabel = $('create-this-story-label'), footerLink = $('create-languages-footer-link');
  if (!zone || !chips || !selectGroup) return;
  const multi = enabledLanguages.length > 1;
  const single = enabledLanguages.length === 1;
  zone.hidden = !multi;
  if (thisStoryLabel) thisStoryLabel.hidden = !multi;
  selectGroup.hidden = multi || single;
  if (footerLink) footerLink.hidden = !single;
  chips.textContent = '';
  if (!multi) return;
  const current = $('language').value;
  enabledLanguages.forEach(code => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'create-language-chip';
    btn.dataset.code = code;
    btn.setAttribute('aria-pressed', String(code === current));
    const name = document.createElement('span');
    name.textContent = LANGUAGE_LABELS[code];
    btn.append(name);
    const lvl = state.standardizedLevels[code];
    if (lvl) {
      const lvlSpan = document.createElement('span');
      lvlSpan.className = 'create-chip-level';
      lvlSpan.textContent = lvl;
      btn.append(lvlSpan);
    }
    btn.addEventListener('click', () => {
      if (btn.disabled || $('language').value === code) return;
      $('language').value = code;
      $('language').dispatchEvent(new Event('change'));
    });
    chips.append(btn);
  });
}
function populateDifficulty(selected = '') {
  const language = $('language').value, select = $('difficulty');
  fillLevelOptions(select, language, selected || state.standardizedLevels[language]);
  select.dataset.saved = state.standardizedLevels[language] || ''; // Tells a level picked for this story apart.
  $('difficulty-description').textContent = t(readingDescription(language, select.value) || 'Select the description closest to what you can comfortably read.');
  describeScope($('reading-scope')); updateCreateRegionNote(); syncCreateSettingsSummary();
}
function populateTargetPicker(preferred = '') {
  const select = $('language'), previous = preferred || select.value;
  // Editing My languages keeps a level picked only for this story, while its language stays selected.
  const level = $('difficulty'), storyLevel = level.value !== level.dataset.saved ? level.value : '', storyLanguage = select.value;
  select.textContent = '';
  const allLanguages = state.languageOrder;
  const selectedLanguages = allLanguages.filter(code => state.targetLanguages[code]);
  const availableLanguages = selectedLanguages.length ? selectedLanguages : allLanguages;
  $('language-setup').hidden = Boolean(selectedLanguages.length) || state.languageSetupDismissed;
  availableLanguages.forEach(code => { const option = document.createElement('option'); option.value = code; option.textContent = LANGUAGE_LABELS[code]; select.append(option); });
  select.value = availableLanguages.includes(previous) ? previous : (select.options[0]?.value || '');
  select.disabled = false;
  renderCreateLanguageChips(selectedLanguages);
  populateDifficulty(select.value === storyLanguage ? storyLevel : '');
  applyGenerationLocks();
}
function decodeResponse(text, languageCode) { return validateStory(parseContent(text),languageCode); }
function pendingDeletionBlocked() { return !!(state.checkpointBlocked || runtime.pipeline?.records.length || state.requestId || state.pendingGeneration || state.pendingStoryRequestId || state.pendingReaderRequestId || state.pendingReaderResult || state.readerEditBusy || state.readerHelpBusy); }

$('background-context').addEventListener('change', () => {
  state.backgroundStoryContext = $('background-context').checked;
  if (!trySaveSettings()) return;
  if (!state.backgroundStoryContext) stopBackgroundContext().catch(() => {});
});
// A single settings surface matching App². Only the host can collect credentials or change device permissions.
const PROVIDER_PATHS = {
  chatgpt: { fill: true, d: 'M22.28 9.82a5.98 5.98 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9A6.07 6.07 0 0 0 4.98 4.18a5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .75 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.51 2.9A5.98 5.98 0 0 0 13.26 24a6.06 6.06 0 0 0 5.77-4.21 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.75-7.07Zm-9.02 12.61a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.79.79 0 0 0 .39-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.05v5.58a4.5 4.5 0 0 1-4.49 4.5ZM3.6 18.3a4.47 4.47 0 0 1-.54-3.01l.14.08 4.78 2.76a.77.77 0 0 0 .78 0l5.84-3.37v2.33a.08.08 0 0 1-.03.06L9.74 19.95a4.5 4.5 0 0 1-6.14-1.65ZM2.34 7.9A4.49 4.49 0 0 1 4.71 5.92V11.6a.77.77 0 0 0 .39.68l5.81 3.35-2.02 1.17a.08.08 0 0 1-.07 0L4 14.01a4.5 4.5 0 0 1-1.66-6.12Zm16.6 3.85-5.84-3.39L15.12 7.2a.08.08 0 0 1 .07 0l4.83 2.79a4.49 4.49 0 0 1-.68 8.1v-5.68a.79.79 0 0 0-.41-.66Zm2.01-3.02-.14-.09-4.77-2.78a.78.78 0 0 0-.79 0L9.41 9.23V6.9a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.66ZM8.31 12.86l-2.02-1.16a.08.08 0 0 1-.04-.06V6.07a4.5 4.5 0 0 1 7.38-3.45l-.14.08-4.79 2.76a.79.79 0 0 0-.39.68v6.72Zm1.1-2.36 2.6-1.5 2.61 1.5v3l-2.6 1.5-2.61-1.5v-3Z' },
  openrouter: { fill: false, d: 'M3 12h17m-5-5 5 5-5 5M3 4h5l4 8M3 20h5l4-8' },
  gemini: { fill: true, d: 'M12 2C12.8 7.2 16.8 11.2 22 12c-5.2.8-9.2 4.8-10 10-.8-5.2-4.8-9.2-10-10 5.2-.8 9.2-4.8 10-10Z' },
  claude: { fill: true, d: 'M7 14c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2Zm5.65-4C11.83 7.67 9.61 6 7 6a6 6 0 1 0 5.65 8H17v4h4v-4h2v-4H12.65Z' },
  custom: { fill: true, d: 'M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2Zm0 14H4V8h16v10Zm-8-4H8v-2h4v2Zm6 0h-4v-2h4v2Z' }
};
function iconSvg(pathData, fill, extraClass = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const kind = fill ? 'icon-fill' : 'icon-stroke';
  svg.setAttribute('class', extraClass ? `${kind} ${extraClass}` : kind);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', pathData);
  svg.appendChild(path);
  return svg;
}
function serviceIcon(kind, wrapperClass) {
  const box = document.createElement('span');
  box.className = wrapperClass;
  box.setAttribute('aria-hidden', 'true');
  const spec = PROVIDER_PATHS[kind] || PROVIDER_PATHS.custom;
  box.append(iconSvg(spec.d, spec.fill));
  return box;
}
function chevronSvg(className = '') {
  return iconSvg('m9 6 6 6-6 6', false, className);
}

let serviceRevision = 0;
let servicesExpanded = false;
let lastAvailableCount = 0;
// On hosts with ai.services the page draws service management itself; the host only keeps credentials.
const servicesSupported = ai.services ? ai.services.supported() : Promise.resolve(false);
let lastListing = null;
// LingoMage draws the key form where App² can verify and store a key it collected (host level 14).
const keyFormSupported = ai.services?.saveKeySupported ? ai.services.saveKeySupported() : Promise.resolve(false);
const keySheet = createKeySheet({
  ai, t, toast,
  onSaved: refreshServices
});
// Adding a service is the consent to send it content, so say what is sent the first time.
function acceptAiNotice() {
  if (state.aiNoticeSeen || lastListing?.services.some(item => item.status !== 'not_connected')) return true;
  const dialog = $('ai-notice-dialog');
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => dialog.addEventListener('close', () => {
    const accepted = dialog.returnValue === 'continue';
    if (accepted) { state.aiNoticeSeen = true; trySaveSettings(); }
    resolve(accepted);
  }, {once: true}));
}
async function connectService(service) {
  if (!await acceptAiNotice()) return;
  if (service.kind !== 'chatgpt' && await keyFormSupported) keySheet.open(service);
  else await ai.services.connect(service.id);
}
const serviceDetail = createServiceDetail({
  ai, $, t, serviceIcon, connect: connectService,
  onChange: () => refreshServices()
});
const SERVICE_STATES = {
  connecting: 'Connecting…', restoring: 'Restoring saved connection…', signin_required: 'Sign-in needed',
  unavailable: 'Can’t use AI'
};
function servicesToProviders(listing) {
  const providers = listing.services.map(({ id, name, status, enabled }) => ({
    id, name, status, enabled, connected: status !== 'not_connected'
  }));
  const customs = listing.services.filter(service => service.kind === 'custom').length;
  if (customs < (listing.maxCustomEndpoints || 1)) providers.push({ id: 'custom:new', name: '', connected: false, canAdd: true });
  return providers;
}
function paintNotificationsRow() {
  const row = $('host-notifications');
  const allowed = hasNotificationPermission();
  const text = document.createElement('span');
  text.className = 'share-row-text';
  const title = document.createElement('b');
  title.textContent = t('Notification permissions');
  const detail = document.createElement('small');
  detail.className = `service-state${allowed ? ' is-connected' : ''}`;
  detail.textContent = allowed ? t('Allowed') : t('Off. Tap to allow.');
  text.append(title, detail);
  row.replaceChildren(text, chevronSvg());
}
function paintServicesHeader(connectedCount) {
  const hasConnected = connectedCount > 0;
  const open = hasConnected && servicesExpanded;
  $('services-body').hidden = !open;
  $('services-header').setAttribute('aria-expanded', String(open));
  const d = !hasConnected ? 'M12 5v14M5 12h14' : open ? 'm18 15-6-6-6 6' : 'm6 9 6 6 6-6';
  $('services-header-icon').replaceChildren(iconSvg(d, false));
}
const backupSheet = createBackupSheet({
  $, dataBackup, toast,
  blockedReason: () => unsavedWorkReason({state, pipeline: runtime.pipeline, persistence: settingsPersistence}),
  openFallback: () => openService('backup'),
});
backupSheet.reportRestore();
function serviceTitle(id, name) {
  const names = { chatgpt: 'ChatGPT', openrouter: 'OpenRouter', gemini: 'Gemini', claude: 'Claude', custom: t('Custom endpoint') };
  if (id === 'custom' && (!name || name === 'Custom endpoint')) return t('Custom endpoint');
  return name || names[id.startsWith('custom') ? 'custom' : id] || id;
}
// A service to connect, as listed in Settings and in the tutorial.
function servicePickerRow({ id, name, canAdd }) {
  const kind = id.startsWith('custom') ? 'custom' : id;
  const summaries = {
    chatgpt: t('Sign in with your ChatGPT account'),
    openrouter: t('Connect with an OpenRouter API key'),
    gemini: t('Connect with a Google AI Studio API key'),
    claude: t('Connect with a Claude API key'),
    custom: t('Use your own compatible server')
  };
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'share-row share-row-btn service-picker-row';
  row.dataset.service = id;
  row.setAttribute('aria-haspopup', 'dialog');
  const text = document.createElement('span');
  text.className = 'share-row-text';
  const title = document.createElement('b');
  title.textContent = canAdd ? t('Custom endpoint') : serviceTitle(id, name);
  const helper = document.createElement('small');
  helper.className = 'helper';
  helper.textContent = summaries[kind] || '';
  text.append(title, helper);
  row.append(serviceIcon(kind, 'service-picker-icon'), text, chevronSvg('service-picker-chevron'));
  return row;
}
async function refreshServices() {
  if (!ai.hostSettings || state.storageBlocked) return;
  const revision = ++serviceRevision;
  $('host-services').hidden = false;
  if ($('model-footer')) $('model-footer').textContent = t('Manage AI services in Settings.');
  try {
    const status = await ai.hostSettings('status');
    let listing = null;
    if (await servicesSupported) { try { listing = await ai.services.list(); } catch { /* falls back to the host's own list */ } }
    if (revision !== serviceRevision) return;
    lastListing = listing;
    if (listing) { status.providers = servicesToProviders(listing); serviceDetail.update(listing.services); }
    const rows = [], available = [], enabledNames = [], connectedNames = [];
    const focused = document.activeElement?.dataset.service;
    for (const { id, name, connected, enabled, canAdd, status: serviceStatus } of status.providers || []) {
      const kind = id.startsWith('custom') ? 'custom' : id;
      const baseTitle = serviceTitle(id, name);
      const isConnected = Boolean(connected && !canAdd);
      if (isConnected) {
        const isEnabled = enabled !== false;
        connectedNames.push(baseTitle);
        if (isEnabled) enabledNames.push(baseTitle);
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'model-row service-item';
        row.dataset.service = id;
        row.setAttribute('aria-haspopup', 'dialog');
        const text = document.createElement('span');
        text.className = 'share-row-text';
        const title = document.createElement('b');
        title.textContent = baseTitle;
        const stateText = document.createElement('small');
        stateText.className = `service-state${isEnabled ? ' is-connected' : ''}`;
        stateText.textContent = SERVICE_STATES[serviceStatus] ? t(SERVICE_STATES[serviceStatus]) : !isEnabled ? t('Hidden') : status.active === id ? t('Active') : t('Connected');
        text.append(title, stateText);
        row.append(serviceIcon(kind, 'service-icon'), text, chevronSvg());
        row.addEventListener('click', () => openService('provider', id));
        rows.push(row);
      } else {
        const row = servicePickerRow({ id, name, canAdd });
        row.addEventListener('click', () => {
          $('service-picker-dialog')?.close?.();
          openService('provider', id);
        });
        available.push(row);
      }
    }
    lastAvailableCount = available.length;
    $('service-list').replaceChildren(...rows);
    $('available-services').replaceChildren(...available);
    $('add-service').hidden = !available.length;
    if (!rows.length) {
      $('services-summary').textContent = t('No services added');
    } else if (enabledNames.length) {
      $('services-summary').textContent = t('{names} · available to apps', { names: enabledNames.join(', ') });
    } else {
      $('services-summary').textContent = t('{names} · hidden from apps', { names: connectedNames.join(', ') });
    }
    paintServicesHeader(rows.length);
    if (!available.length && $('service-picker-dialog')?.open) $('service-picker-dialog').close();
    if (focused) [...rows, ...available].find(row => row.dataset.service === focused)?.focus({preventScroll:true});
    $('host-notifications').hidden = !status.notifications;
    if (listing && status.notifications) paintNotificationsRow();
    $('host-backup').hidden = !status.backup;
    backupSheet.setBridged(status.dataBackup === true);
    $('service-error').hidden = true;
    paintAiLinkSummary();
  } catch { if (revision === serviceRevision) { serviceError(); paintAiLinkSummary(); } }
}
// The overview row names the connected services where the host lists them, otherwise the story model.
function paintAiLinkSummary() {
  const services = !$('host-services').hidden && $('service-error').hidden;
  const model = !$('story-model-open').disabled ? $('story-model-value').textContent : '';
  $('settings-ai-link-summary').textContent = services ? $('services-summary').textContent : model;
}
$('services-header')?.addEventListener('click', () => {
  if (!$('service-list').children.length) {
    if (lastAvailableCount) $('service-picker-dialog')?.showModal?.();
  } else {
    servicesExpanded = !servicesExpanded;
    paintServicesHeader($('service-list').children.length);
  }
});
$('add-service')?.addEventListener('click', () => {
  if (lastAvailableCount) $('service-picker-dialog')?.showModal?.();
});
$('service-picker-close')?.addEventListener('click', () => $('service-picker-dialog')?.close?.());
$('service-picker-dialog')?.addEventListener('click', event => {
  if (event.target === $('service-picker-dialog')) $('service-picker-dialog').close();
});
let updateRevision = 0;
let updatesDrawn = false;
function formatVersion(version) {
  const clean = String(version || '').trim();
  if (!clean) return '';
  return /^[0-9]/.test(clean) ? `v${clean}` : clean;
}
async function refreshUpdates() {
  const section = $('host-updates');
  if (!section) return;
  if (!updates.available || state.storageBlocked) {
    section.hidden = true;
    $('settings-updates-link').hidden = true;
    return;
  }
  const revision = ++updateRevision;
  section.hidden = false;
  $('settings-updates-link').hidden = false;
  let currentVersion = '';
  let update = null;
  try {
    const info = await updates.status();
    if (revision !== updateRevision) return;
    $('update-auto-check-setting').hidden = info?.review !== true || typeof info?.autoCheck !== 'boolean';
    if (typeof info?.autoCheck === 'boolean') $('update-auto-check').checked = info.autoCheck;
    currentVersion = formatVersion(info?.version);
    if (info?.availableVersion) {
      update = {host: false, version: formatVersion(info.availableVersion)};
      $('host-updates-label').textContent = t('LingoMage update available');
      $('host-updates-detail').textContent = update.version;
    } else if (info?.hostAvailableVersion) {
      update = {host: true, version: formatVersion(info.hostAvailableVersion)};
      $('host-updates-label').textContent = t('App² update available');
      $('host-updates-detail').textContent = update.version;
    } else {
      $('host-updates-label').textContent = t('Check for updates');
      $('host-updates-detail').textContent = currentVersion;
    }
    $('host-updates-error').hidden = true;
  } catch {
    if (revision === updateRevision) {
      $('host-updates-label').textContent = t('Check for updates');
      $('host-updates-detail').textContent = '';
    }
  } finally {
    if (revision === updateRevision) {
      // One template per state, so each language can order the versions itself.
      const versions = {version: currentVersion, available: update?.version};
      const summary = $('settings-updates-link-summary');
      summary.textContent = !update ? (currentVersion ? t('Current version: {version}', versions) : t('Check for updates'))
        : update.host ? t(currentVersion ? 'Current version: {version} · App² {available} available' : 'App² {available} available', versions)
          : t(currentVersion ? 'Current version: {version} · LingoMage {available} available' : 'LingoMage {available} available', versions);
      summary.classList.toggle('is-update', Boolean(update));
    }
  }
}
function serviceError() {
  $('service-error').textContent = t('Could not open settings. Try again.');
  $('service-error').hidden = false;
}
async function openService(action, provider) {
  const error = $(action === 'backup' || action === 'notifications' ? 'host-' + action + '-error' : 'service-error');
  try {
    error.hidden = true;
    if (action === 'provider' && lastListing) {
      const service = lastListing.services.find(item => item.id === provider);
      if (service && service.status !== 'not_connected') serviceDetail.open(service);
      else await connectService(service || { id: provider, kind: 'custom', name: '' });
      return;
    }
    await ai.hostSettings(action, provider);
  } catch {
    error.textContent = t('Could not open settings. Try again.');
    error.hidden = false;
    error.scrollIntoView({block:'nearest'});
  }
}
$('host-notifications').addEventListener('click', () => {
  if (!lastListing) { openService('notifications'); return; }
  // Allow first; once Android stops asking, the way back is the app's notification settings.
  if (!hasNotificationPermission()) askNotificationPermission();
  else openNotificationSettings();
});
$('host-backup').addEventListener('click', () => backupSheet.open());
// Updates drawn by LingoMage (host level 14, status().review); older hosts open App²'s review instead.
const updateSheet = createUpdateSheet({
  updates, toast,
  blockedReason: () => unsavedWorkReason({state, pipeline: runtime.pipeline, persistence: settingsPersistence}),
  onOpen: () => updateBanner.silence(),
  onDone: () => refreshUpdates(),
});
$('update-auto-check').addEventListener('change', async () => {
  const wanted = $('update-auto-check').checked;
  try { await updates.setAutoCheck(wanted); }
  catch { $('update-auto-check').checked = !wanted; toast(t('Couldn’t change this setting. Try again.'), { error: true }); }
});
const updateBanner = createUpdateBanner({ updates, onReview: () => updateSheet.open() });
// App² keeps checking in the background but shows no banner over LingoMage, so LingoMage shows its own.
async function announceUpdate() {
  if (!updatesDrawn || state.storageBlocked) return;
  try { await updateBanner.show(await updates.status()); } catch { /* no announcement */ }
}
async function openUpdates(fromCreate = false) {
  if (!updates.available || state.storageBlocked || openingUpdates) return;
  openingUpdates = true;
  try {
    $('host-updates-error').hidden = true;
    if (updatesDrawn) updateSheet.open();
    else await updates.open();
  } catch {
    const message = t('Could not open updates. Try again.');
    if (fromCreate) toast(message);
    else {
      $('host-updates-error').textContent = message;
      $('host-updates-error').hidden = false;
    }
  } finally {
    openingUpdates = false;
  }
}
let openingUpdates = false;
$('host-updates-open').addEventListener('click', () => openUpdates());
$('pull-to-check-updates-label').textContent = t('Pull down on Create to check for updates');
$('pull-to-check-updates').addEventListener('change', () => {
  state.pullToCheckUpdates = $('pull-to-check-updates').checked;
  trySaveSettings();
});

const createView = $('view-create');
const pullIndicator = $('pull-update-indicator');
const updatePullThreshold = 72;
let updatePullStart = null;
let updatePullDistance = 0;
const canPullForUpdates = () => updates.available && state.pullToCheckUpdates && !state.storageBlocked
  && !openingUpdates && createView.classList.contains('active') && window.scrollY <= 0;
function resetUpdatePull() {
  updatePullStart = null;
  updatePullDistance = 0;
  pullIndicator.hidden = true;
}
createView.addEventListener('touchstart', event => {
  resetUpdatePull();
  if (event.touches.length !== 1 || !canPullForUpdates()
      || event.target.closest('input, textarea, select, [contenteditable]')) return;
  const {clientX, clientY} = event.touches[0];
  updatePullStart = {clientX, clientY};
}, {passive: true});
createView.addEventListener('touchmove', event => {
  if (!updatePullStart) return;
  if (event.touches.length !== 1 || !canPullForUpdates() || !event.cancelable) {
    resetUpdatePull();
    return;
  }
  const {clientX, clientY} = event.touches[0];
  const distance = clientY - updatePullStart.clientY;
  if (distance <= 0 || Math.abs(clientX - updatePullStart.clientX) > distance) {
    resetUpdatePull();
    return;
  }
  event.preventDefault();
  updatePullDistance = distance;
  const progress = Math.min(distance / updatePullThreshold, 1);
  pullIndicator.hidden = false;
  pullIndicator.style.transform = `translateY(${progress * 36}px) rotate(${progress * 360}deg)`;
}, {passive: false});
createView.addEventListener('touchcancel', resetUpdatePull);
createView.addEventListener('touchend', () => {
  const ready = updatePullDistance >= updatePullThreshold && canPullForUpdates();
  resetUpdatePull();
  if (ready) openUpdates(true);
});
async function openServicesSection(event) {
  window.chimeraSettingsRequested = false;
  window.app2SettingsRequested = false;
  window.app2OpenSettingsRequested = false;
  servicesExpanded = true;
  // The launcher's Settings shortcut (app2:open-settings) is not a visit from Create.
  const fromCreate = event?.type === 'lingomage:services' && activeView() === 'create';
  setView('settings');
  showSettingsPage('ai');
  // Opened from Create, Back returns there.
  aiFromCreate = fromCreate;
  paintSettingsBack();
  await refreshServices();
  if (!$('service-list').children.length && lastAvailableCount) {
    $('service-picker-dialog')?.showModal?.();
  }
}
window.addEventListener('lingomage:services', openServicesSection);
window.addEventListener('app2:open-settings', openServicesSection);
for (const event of ['focus', 'app2:ai:connection', 'chimera:settings', 'app2:settings']) {
  window.addEventListener(event, () => {
    if ($('view-settings').classList.contains('active')) {
      refreshServices();
      refreshUpdates();
    }
    if (event === 'app2:settings') refreshModels();
  });
}
window.addEventListener('app2:updates', () => {
  announceUpdate();
  if ($('view-settings').classList.contains('active')) refreshUpdates();
});

const languagesPage = createLanguagesPage({ $, setView, showSettingsPage });
let settingsPage = 'overview';
let settingsOverviewScroll = 0;
let aiFromCreate = false;
const settingsDestinations = ['languages', 'ai', 'updates'];
function showSettingsPage(page, restoreFocus = false) {
  const previous = settingsPage;
  if (previous === 'overview' && page !== 'overview') settingsOverviewScroll = window.scrollY;
  settingsPage = page;
  aiFromCreate = false;
  if (page !== 'languages') languagesPage.forgetOrigin();
  // Hiding a field does not commit it; leaving it does.
  if (previous === 'languages' && page !== previous && $('settings-languages').contains(document.activeElement)) document.activeElement.blur();
  for (const id of ['overview', ...settingsDestinations]) {
    $('settings-' + id).hidden = id !== page;
  }
  paintSettingsBack();
  if (page === 'overview') paintAiLinkSummary();
  if (restoreFocus) {
    $('settings-' + previous + '-link').focus({ preventScroll: true });
    window.scrollTo(0, settingsOverviewScroll);
  } else if (page !== 'overview') {
    window.scrollTo(0, 0);
    $('settings-' + page).querySelector('h1, h2').focus({ preventScroll: true });
  }
}
function paintSettingsBack() {
  const origin = languagesPage.originView() || (aiFromCreate ? 'create' : null) || (settingsPage === 'overview' ? settingsOrigin : null);
  $('settings-back-label').textContent = origin === 'profile' ? t('Back to Profile') : origin === 'create' ? t('Back to Create')
    : origin === 'insights' ? t('Back to Reading insights')
    : origin === 'library' ? t('Back to Library') : t('Back to Settings');
}
for (const page of settingsDestinations) {
  $('settings-' + page + '-link').addEventListener('click', () => showSettingsPage(page));
}
$('profile-languages-link').addEventListener('click', () => languagesPage.openLanguages('profile', $('profile-languages-link')));
$('open-settings').addEventListener('click', () => {
  showSettingsPage('overview');
  setView('settings');
  paintSettingsBack();
  $('settings-back').focus({ preventScroll: true });
});
$('settings-back').addEventListener('click', () => {
  if (languagesPage.returnToOrigin()) return;
  if (aiFromCreate) { aiFromCreate = false; setView('create'); return; }
  if (settingsPage !== 'overview') {
    showSettingsPage('overview', true);
    return;
  }
  setView(settingsOrigin);
  if (settingsOrigin === 'profile') $('open-settings').focus({ preventScroll: true });
});
document.querySelectorAll('.tab').forEach(tab => tab.addEventListener('click', () => setView(tab.dataset.view)));

// Match the starter's bottom navigation behavior when the on-screen keyboard opens.
let nativeImeVisible = null;
let baselineHeight = window.visualViewport?.height || window.innerHeight;
let baselineWidth = window.innerWidth;
window.addEventListener('app2:insets', event => {
  if (typeof event.detail?.imeVisible !== 'boolean') return;
  nativeImeVisible = event.detail.imeVisible;
  document.body.classList.toggle('kb', nativeImeVisible);
});
function updateKeyboardNavigation() {
  if (nativeImeVisible !== null) return;
  const height = window.visualViewport?.height || window.innerHeight;
  if (Math.abs(window.innerWidth - baselineWidth) > 80) {
    baselineWidth = window.innerWidth;
    baselineHeight = height;
    document.body.classList.remove('kb');
    return;
  }
  const visible = baselineHeight - height > 120;
  document.body.classList.toggle('kb', visible);
  if (!visible) baselineHeight = height;
}
window.visualViewport?.addEventListener('resize', updateKeyboardNavigation);
window.addEventListener('resize', updateKeyboardNavigation);

// Factories are created in dependency order; call-time wrappers `(...args) => fn(...args)` remain only for true cycles.
const {
  recordNoteLookup, recordSelectionLookup, signals, startExposure, stopExposure, trackedSpeech, usage
} = createLearnerTracking({
  $, activeChapter: (...args) => activeChapter(...args), activeVersion: (...args) => activeVersion(...args),
  readerPanel: (...args) => readerPanel(...args), readerStory: (...args) => readerStory(...args),
  renderLookupStatus: (...args) => renderLookupStatus(...args),
  renderUsageStatus: (...args) => renderUsageStatus(...args), runtime,
  sentenceContext: (...args) => sentenceContext(...args), SPEECH_LANGUAGES, state, workspaceStorage
});
// Revisit cards (PED-009) store when a word was revisited instead of recording a lookup; listening stores nothing.
const revisitCards = createVocabWarmup({ SPEECH_LANGUAGES, state, toast,
  onReveal: ({ language, word }) => signals.revisit(language, word) });
const readingReminders = createReadingReminders({ state, usage });
const {
  endRevisit, renderLookupStatus, renderLookups, renderStats, renderUsageStatus, startStatsRefresh, stopStatsRefresh
} = createStatsView({
  $, LANGUAGES: LANGUAGE_LABELS, SPEECH_LANGUAGES, revisitCards, signals, state, toast,
  trySaveSettings: () => trySaveSettings(), syncReminders: () => readingReminders.sync(), syncStories: () => syncStoryRecord(true), usage, wordHelp: { panel: card => wordHelp.panel(card), sentence: (entry, code) => wordHelp.sentence(entry, code) },
  writeWithWords: (...args) => writeWithWords(...args)
});
const { renderInsights, stopInsights } = createInsightsView({
  $, LANGUAGES: LANGUAGE_LABELS, openLanguages: languagesPage.openLanguages, readFile, setView, signals, state, usage
});
const vocabWarmup = createVocabWarmup({ SPEECH_LANGUAGES, state, toast });
const {
  askNotificationPermission, createProgressView, estimateFor, notifyResult, notifyStopped, operationPlan, paintNotificationControls,
  paintProgress, setReadyNotifications
} = createGenerationStatusUi({
  $, generationLive: (...args) => generationLive(...args),
  onNotificationStatus: () => { if (lastListing && !$('host-notifications').hidden) paintNotificationsRow(); },
  state, trySaveSettings, vocabWarmup
});
const {
  enabledLanguages, renderTargetLanguageSettings, syncLanguageSettings
} = createLanguageSettings({
  $, LANGUAGES: LANGUAGE_LABELS, applyStorageBlock, fillLevelOptions, levelDefinition, populateDifficulty, populateTargetPicker,
  readingDescription, state, toast, trySaveSettings,
  readingData: {
    has: code => Boolean(signals.data.languages[code]) || Object.values(usage.data.days).some(day => day.languages[code]),
    // Both files are tried, so what can be deleted is.
    clear: code => [signals.clearLanguage(code), usage.clearLanguage(code)].every(Boolean)
  }
});
const {
  noteParts, syncNoteDensity, SETTINGS_ADMIT, settingsFeedback,
  settingsPersistence
} = createSettingsControls({
  syncDisplayLanguage: () => displayLanguage.syncDisplayLanguage(), syncModelControls: () => modelSheet.paint(),
  syncTheme: () => themeControl.syncTheme(),
  $, enabledLanguages, LANGUAGES, levelDefinition, LEVELS, paintNotificationControls,
  renderPlayerRate: (...args) => renderPlayerRate(...args),
  setReaderTextSize: (...args) => setReaderTextSize(...args), state, STORY_GUIDES,
  syncLanguageSettings, workspaceStorage
});
const {
  beginStorySelection, leaveStorySelection, removeSelectedStories, syncStorySelection, toggleStorySelection
} = createLibrarySelection({
  $, closeStoryMenu: (...args) => closeStoryMenu(...args), pendingDeletionBlocked, persistStories,
  renderLibrary: (...args) => renderLibrary(...args), state, toast
});
const {
  closeStoryMenu, confirmStoryDeletion, libraryChanged, renderLibrary, wireLongPress
} = createLibraryView({
  $, LANGUAGES: LANGUAGE_LABELS, beginStorySelection, finishDeletedStoryReader: (...args) => finishDeletedStoryReader(...args),
  leaveStorySelection, normalizeChapters: (...args) => normalizeChapters(...args), openImportDialog: (...args) => openImportDialog(...args),
  openReader: (...args) => openReader(...args), openShareDialog: (...args) => openShareDialog(...args), pendingDeletionBlocked,
  persistStories, removeSelectedStories, setView, state, syncStorySelection, toast, toggleStorySelection
});
const {
  activeChapter, activeVersion, closeReaderActions, closeReaderPanels, closeWordNote, confirmReaderRemoval,
  createInlineListenButton, ensureStoryPaths, finishDeletedStoryReader, keepReaderLocation, loadReaderPositions,
  normalizeChapters, openReader: openReaderView, openReaderDelete, pathChapters, pendingSummaryCount, persistReaderPosition, positionReaderPanel,
  prepareStoryMemory, profileSnapshot, readerPanel, readerPanels, readerStory, rebuildPathLabel, recentProse,
  rememberReaderPosition, removeReaderContent, renderChapterNavigation, renderChapterRequest,
  renderReaderActions, restoreReaderPosition, selectedPath, sentenceContext, setReaderTextSize,
  setReaderViewport, setRestoringPathPosition, showWordNote, storyContextReady, toggleReaderActions,
  updateReader, updateReaderNavigation
} = createReaderView({
  $, LANGUAGES: LANGUAGE_LABELS, PROFILE_DEFINITIONS, SPEECH_LANGUAGES,
  activateStoryText: (...args) => activateStoryText(...args),
  clearExplanationSelection: (...args) => clearExplanationSelection(...args), closeStoryMenu,
  confirmStoryDeletion, fitReaderTitle: (...args) => fitReaderTitle(...args),
  pendingDeletionBlocked, persistReaderStory, persistStories, renderChapterNotes: (...args) => renderChapterNotes(...args),
  renderChapterBrief: (...args) => renderChapterBrief(...args), renderStoryQuestion: (...args) => renderStoryQuestion(...args),
  adoptBackEntry: () => backNavigation.adopt(), releaseBackEntry: () => backNavigation.release(), closeTopLayer: () => closeReaderLayer(),
  readerAi: (...args) => readerAi(...args),
  readingDescription, recordNoteLookup,
  releaseInvalidReaderResponse: (...args) => releaseInvalidReaderResponse(...args),
  renderCheckpointRecovery: (...args) => renderCheckpointRecovery(...args),
  renderGenerationRecovery: (...args) => renderGenerationRecovery(...args),
  renderMemoryRebuild: (...args) => renderMemoryRebuild(...args),
  renderPendingReaderResult: (...args) => renderPendingReaderResult(...args),
  renderReaderGeneration: (...args) => renderReaderGeneration(...args),
  renderReaderListen: (...args) => renderReaderListen(...args),
  renderSavedHelp: (...args) => renderSavedHelp(...args),
  runtime, savePendingReaderResult: (...args) => savePendingReaderResult(...args),
  selectionMenuRouter, setView, settingsFeedback, restoreEditDraft: (...args) => restoreEditDraft(...args),
  showExplanationForHelp: (...args) => showExplanationForHelp(...args), startExposure, state, stopExposure,
  stopSpeech: (...args) => stopSpeech(...args), toast, trySaveSettings, usage
});
// Opening a story ends its warm-up offer (PED-006).
function openReader(story) {
  vocabWarmup.release(story.id);
  return openReaderView(story);
}
const {
  cancelGeneration, closeReader, elementInView, ensureReaderOpen, generationAction, generationLive,
  isViewingChapter, renderReaderGeneration, restartReadyCountdown, revealCard, scheduleRecoveryVisibility,
  setReaderGeneration
} = createGenerationBar({
  $, activeChapter, activeVersion, releaseWarmup: storyId => vocabWarmup.release(storyId),
  maybeStartBackgroundContext: (...args) => maybeStartBackgroundContext(...args),
  notesProgressMessage: (...args) => notesProgressMessage(...args),
  openReader, persistReaderPosition, persistReaderStory, readerPanel, readerStory,
  releaseInvalidReaderResponse: (...args) => releaseInvalidReaderResponse(...args),
  rememberReaderPosition, restoreEditDraft: (...args) => restoreEditDraft(...args), revealRecovery: (...args) => revealRecovery(...args), runtime,
  savePendingReaderResult: (...args) => savePendingReaderResult(...args),
  selectedPath, setView, state, toast, updateReader
});
const {
  activateStoryText, clearExplanationSelection, confirmReplaceHelp, createChapterLoading, createHelpLoading,
  renderSavedHelp, showExplanationForHelp
} = createHelpCards({
  $, activeChapter, activeVersion, cancelGeneration, closeWordNote, createInlineListenButton,
  defineSelection: (...args) => defineSelection(...args), explainSelection: (...args) => explainSelection(...args), pendingDeletionBlocked, persistReaderStory,
  profileSnapshot, readerPanel, readerStory, revealCard, showWordNote, SPEECH_LANGUAGES, state, toast,
  wireLongPress, enableConcurrentRequests
});
const {
  maybeStartBackgroundContext, queueBackgroundContext, settleBackgroundContext, stopBackgroundContext
} = createBackgroundContext({
  generationLive, prepareStoryMemory, renderReaderGeneration, runtime,
  selectedPath, setReaderGeneration, state, storyContextReady, toast
});
const {
  initializePipeline, notesProgressMessage, showOperationResult
} = createGenerationResults({
  $, aiSession, cancelGeneration, elementInView, ensureReaderOpen, ensureStoryPaths, fillLevelOptions, generationAction,
  isViewingChapter, normalizeChapters, notifyResult, prepareContext: createContextStep({ state, normalizeChapters: (...args) => normalizeChapters(...args), prepareStoryMemory: (...args) => prepareStoryMemory(...args), recentProse: (...args) => recentProse(...args), releaseSavedInference: (...args) => releaseSavedInference(...args), releaseInvalidReaderResponse: (...args) => releaseInvalidReaderResponse(...args) }), persistReaderPosition, persistReaderStory,
  queueBackgroundContext, readerPanel, readingDescription, rememberReaderPosition, renderChapterNavigation, vocabWarmup,
  renderCheckpointRecovery: (...args) => renderCheckpointRecovery(...args),
  renderReaderActions, renderReaderGeneration, runtime, selectedPath, setReaderGeneration, setScope,
  showStorageErrors, state, toast, updateReader, updateReaderNavigation, workspaceStorage
});
const {
  applyGenerationLocks, createProgressRoot, paintChapterProgress, renderCheckpointRecovery, revealRecovery,
  runContentOperation, showBlockingRecovery, showPendingRecovery
} = createCheckpointRecovery({
  $, aiSession, editRequest: op => op.kind === 'create' ? editCreateRequest(op.input) : editChapterRequest(op), closeReader, createChapterLoading, createProgressView, ensureReaderOpen, generationAction,
  isViewingChapter, LANGUAGES: LANGUAGE_LABELS, notesProgressMessage, notifyStopped, paintProgress, PROFILE_DEFINITIONS,
  renderChapterNotes: (...args) => renderChapterNotes(...args), renderChapterRequest, renderReaderGeneration, revealCard, runtime, setReaderGeneration, setScopeDisabled,
  setView, showOperationResult, state, stopBackgroundContext, toast, workspaceStorage
});
const {
  editCreateRequest, finishGeneratedRequest, renderGenerationRecovery, writeWithWords
} = createCreateFlow({
  $, closeReader, fillScopeOptions, setView, LANGUAGES, PROFILE_DEFINITIONS, createProgressRoot, describeScope, guideFor, noteParts, notifyStopped, openReader,
  persistReaderStory, populateDifficulty, readingDescription, renderCheckpointRecovery, renderReaderGeneration,
  revealRecovery, runContentOperation, runtime, setReaderGeneration, showOperationResult, showPendingRecovery,
  showStorageErrors, signals, state, stopBackgroundContext, storyInput, syncCreateSettingsSummary, toast
});
const {
  closePlayerPanel, renderPlayerRate, runReaderPlayer
} = createReaderPlayerUi({
  $, SPEECH_LANGUAGES, clearExplanationSelection, closeWordNote, readerPanel, state,
  stopSpeech: (...args) => stopSpeech(...args), toast, trackedSpeech, trySaveSettings
});
const {
  fitReaderTitle, renderReaderListen, startListening, stopSpeech
} = createReaderListen({
  $, activeChapter, activeVersion, readerStory, runReaderPlayer, runtime, SPEECH_LANGUAGES, state, toast,
  trackedSpeech, usage
});
const {
  explainSelection, readerAi, releaseInvalidReaderResponse, releaseSavedInference, renderPendingReaderResult,
  savePendingReaderResult, decodeHelp
} = createReaderRequests({
  $, activeChapter, activeVersion, aiSession, confirmReplaceHelp, createHelpLoading, finishGeneratedRequest,
  guideFor, LANGUAGES, normalizeChapters, persistReaderStory, readerPanel, readerStory, recordSelectionLookup,
  renderCheckpointRecovery, renderReaderGeneration, renderSavedHelp, runContentOperation, runtime,
  setReaderGeneration, showOperationResult, state, stopBackgroundContext, toast, updateReader, workspaceStorage, enableConcurrentRequests
});
// Help under a revisit card that was not remembered (PED-009).
const wordHelp = createWordHelp({
  createHelpLoading, createInlineListenButton, decodeHelp, ensureStoryPaths, guideFor, LANGUAGES, normalizeChapters,
  openStory: story => openReader(story), profileSnapshot, readerAi, releaseInvalidReaderResponse, releaseSavedInference,
  runtime, signals, state, stopBackgroundContext
});
const {
  defineSelection
} = createDefineNote({
  $, activeChapter, activeVersion, closeWordNote, LANGUAGES, normalizeChapters, persistReaderStory, readerAi,
  readerPanel, readerStory, releaseInvalidReaderResponse, releaseSavedInference, renderCheckpointRecovery,
  renderPendingReaderResult, renderReaderGeneration, renderSavedHelp, runtime, savePendingReaderResult, setReaderGeneration,
  showWordNote, state, stopBackgroundContext, toast, updateReader, enableConcurrentRequests
});
createReaderSelection({
  $, activeChapter, activeVersion, closeWordNote, defineSelection, explainSelection, profileSnapshot,
  readerStory, recordSelectionLookup, sentenceContext, SPEECH_LANGUAGES, startListening, state, toast
});
const {
  openShareDialog
} = createShareDialog({
  $, activeVersion, libraryChanged, normalizeChapters, openReader, pathChapters, persistStories, readJson, renderLibrary,
  selectedPath, state, toast, trySaveSettings, workspaceStorage
});
const { openImportDialog } = createImportDialog({
  $, ai, aiSession, clipboard, LANGUAGES: LANGUAGE_LABELS, LEVELS, fillLevelOptions, libraryChanged, openReader, persistStories,
  state, textRecognition, toast, workspaceStorage
});
const {
  renderChapterNotes, renderMemoryRebuild
} = createStoryRebuild({
  $, activeVersion, aiSession, closeReaderActions, createHelpLoading, guideFor, LANGUAGES, LEVELS,
  normalizeChapters, noteParts, pathChapters, pendingDeletionBlocked, persistReaderStory, prepareStoryMemory,
  profileSnapshot, readerStory, readingDescription, rebuildPathLabel, releaseInvalidReaderResponse,
  releaseSavedInference, renderChapterRequest, renderCheckpointRecovery, renderReaderActions,
  renderReaderGeneration, revealRecovery, runContentOperation, runtime, selectedPath, setReaderGeneration, showBlockingRecovery,
  showOperationResult, showPendingRecovery, showStorageErrors, state, stopBackgroundContext, toast,
  workspaceStorage
});
createReaderControls({
  $, clearExplanationSelection, closeReaderActions, closeReaderPanels, closeWordNote, confirmReaderRemoval,
  fitReaderTitle, keepReaderLocation, openReaderDelete, pathChapters, persistReaderStory, positionReaderPanel, readerPanels,
  readerStory, rememberReaderPosition, removeReaderContent, renderReaderGeneration, restoreReaderPosition,
  selectedPath, setReaderViewport, setRestoringPathPosition, state, toast, toggleReaderActions, trySaveSettings,
  updateReader, updateReaderNavigation
});
const {
  editChapterRequest, restoreEditDraft, showEditPanel
} = createContinueFlow({
  $, ensureReaderOpen, activeVersion, aiSession, closeReaderActions, createChapterLoading, elementInView, estimateFor,
  fillLevelOptions, fillScopeOptions, guideFor, LANGUAGES, levelDefinition, LEVELS, normalizeChapters,
  noteParts, notifyStopped, operationPlan, paintChapterProgress, pathChapters, pendingSummaryCount,
  persistReaderStory, prepareStoryMemory, profileSnapshot, readerStory, readingDescription, recentProse,
  releaseInvalidReaderResponse, releaseSavedInference, renderChapterRequest, renderCheckpointRecovery,
  renderPendingReaderResult, renderReaderGeneration, runContentOperation, runtime, selectedPath,
  setReaderGeneration, setScopeDisabled, settleBackgroundContext, showBlockingRecovery, showOperationResult, showPendingRecovery,
  showStorageErrors, state, storyContextReady, toast, updateReader
});
const { renderStoryQuestion } = createStoryQuestion({
  $, activeChapter, activeVersion, createInlineListenButton, guideFor, LANGUAGES, normalizeChapters, persistReaderStory, readerAi, readerPanel, readerStory,
  releaseInvalidReaderResponse, releaseSavedInference, renderPendingReaderResult, renderReaderGeneration, runtime, enableConcurrentRequests,
  savePendingReaderResult, showWordNote, state, stopBackgroundContext, toast
});
const { renderChapterBrief } = createChapterBrief({
  $, pathChapters, readerStory, state,
  showEditPanel: (...args) => { if (!showBlockingRecovery()) showEditPanel(...args); }
});
const modelSheet = createModelSheet({
  $, state, trySaveSettings, services: ai.services, servicesSupported,
  reloadModels: () => { refreshServices(); return refreshModels(); }
});
const {
  refreshModels
} = createModelSettings({
  $, modelSheet, openLanguages: languagesPage.openLanguages, PREFERRED_MODEL, setReadyNotifications, setView, state,
  trySaveSettings, onAiConnection: () => { placeTutorialRow(); onboarding.sync(); }
});
const displayLanguage = createDisplayLanguage({
  $, state, syncLanguageSettings, trySaveSettings, reload: () => window.location.reload(),
  blockedReason: () => unsavedWorkReason({state, pipeline: runtime.pipeline, persistence: settingsPersistence})
});
// The tutorial row heads Settings until an AI service is connected; afterwards it closes the reading group.
function placeTutorialRow() {
  const first = state.aiConnected !== true;
  $(first ? 'settings-tutorial-first' : 'settings-tutorial-later').append($('settings-tutorial'));
  $('settings-tutorial-first').hidden = !first; $('settings-tutorial-later').hidden = first;
  $('settings-tutorial-summary').textContent = first ? t('Learn the reader and connect an AI service') : t('Practise notes and explanations again');
}
const onboarding = createOnboarding({
  $, LANGUAGES, LEVELS, state, trySaveSettings, reload: () => window.location.reload(),
  // Service rows where the host lists them, else its AI setup, else written directions.
  aiOptions: async () => {
    if (ai.hostSettings) await refreshServices();
    if (lastListing) return { rows: servicesToProviders(lastListing).map(servicePickerRow) };
    return { canOpen: Boolean(ai.hostSettings) || await canOpenAiSetup() };
  },
  // The tutorial's card already says what is sent, so the first-service notice does not repeat it.
  connectAi: id => { state.aiNoticeSeen = true; trySaveSettings(); return openService('provider', id); },
  openAiSetup: () => {
    if (ai.hostSettings) openServicesSection(); else ai.openSettings().catch(error => toast(error?.message || String(error), { error: true }));
  },
  restoreAvailable: async () => { await refreshServices(); return Boolean(ai.hostSettings) && !$('host-backup').hidden; },
  openRestore: () => backupSheet.open(),
  onLanguagesChanged: code => { renderTargetLanguageSettings(); populateTargetPicker(code); },
  onFinish: ({ leave }) => { if (leave) setView('create'); }
});
$('settings-tutorial').addEventListener('click', () => onboarding.open({ again: true }));
const themeControl = createThemeControl({ $, state, trySaveSettings });
$('reader-level').addEventListener('change', () => { $('reader-level-description').textContent = t(readingDescription(readerStory().language, $('reader-level').value)); describeScope($('reader-scope')); });
$('reader-share').addEventListener('click', () => {
  const story = readerStory(); if (!story) return;
  closeReaderActions(); openShareDialog(story, {chapterIndex:state.readerChapter, trigger:$('reader-actions-toggle')});
});
$('reader-dialog').addEventListener('click', event => { if (event.target === $('reader-dialog')) $('reader-dialog').close(); });
state.stories = JSON.parse(JSON.stringify(workspaceStorage.load('data/stories.json').value));
syncStoryRecord(true);
loadReaderPositions();
const settings = workspaceStorage.load('data/settings.json').value; state.providerId = settings.providerId || ''; state.model = settings.model || PREFERRED_MODEL; state.lightModel = settings.lightModel || ''; state.photoModel = settings.photoModel || ''; state.lightTasks = lightTasks(settings); state.splitNotes = settings.splitNotes !== false; state.concurrentRequests = settings.concurrentRequests !== false; state.noteDensity = NOTE_DENSITIES.includes(settings.noteDensity) ? settings.noteDensity : DEFAULT_NOTE_DENSITY; state.retryBrokenReplies = settings.retryBrokenReplies !== false; state.notifyWhenReady = settings.notifyWhenReady === true; state.aiNoticeSeen = settings.aiNoticeSeen === true; state.weeklyReadingDays = settings.weeklyReadingDays || 0; state.readingReminder = settings.readingReminder || null;
state.appLanguage = settings.appLanguage || 'en'; state.explanationLanguage = settings.explanationLanguage || 'app';
state.theme = normalizeTheme(settings.theme);
state.furigana = settings.readingPreferences?.furigana !== false;
state.readerFontSize = Math.max(15, Math.min(30, Number(settings.readingPreferences?.fontSize) || 19));
state.speechRate = SPEECH_RATES.includes(Number(settings.readingPreferences?.speechRate)) ? Number(settings.readingPreferences.speechRate) : 1;
state.backgroundStoryContext = settings.backgroundStoryContext !== false;
state.shareVocabularyNotes = settings.shareVocabularyNotes === true;
state.pullToCheckUpdates = settings.pullToCheckUpdates !== false;
$('pull-to-check-updates').checked = state.pullToCheckUpdates;
$('retry-broken').checked = state.retryBrokenReplies;
$('notify-ready').checked = state.notifyWhenReady;
$('split-notes').checked = state.splitNotes;
$('concurrent-requests').checked = state.concurrentRequests;
syncNoteDensity();
$('background-context').checked = state.backgroundStoryContext;
state.languageSetupDismissed = settings.languageSetupDismissed === true;
state.onboarding = settings.onboarding || '';
state.languageOrder = [...new Set([...(Array.isArray(settings.languageOrder) ? settings.languageOrder : []), ...Object.keys(LANGUAGES)])].filter(code => Object.hasOwn(LANGUAGES, code));
const admitted = (field, map) => Object.entries(map || {}).filter(([code, value]) => SETTINGS_ADMIT[field](code, value));
state.targetLanguages = Object.fromEntries(admitted('targetLanguages', settings.targetLanguages));
state.standardizedLevels = Object.fromEntries(admitted('standardizedLevels', settings.standardizedLevels));
fillScopeOptions($('reading-scope'));
state.learnerProfiles = Object.fromEntries(admitted('learnerProfiles', settings.learnerProfiles).map(([code,value]) => [code,value.slice(0,600)]));
state.languageExpectations = Object.fromEntries(admitted('languageExpectations', settings.languageExpectations).map(([code,value]) => [code,value.slice(0,600)]));
state.languageLocales = Object.fromEntries(admitted('languageLocales', settings.languageLocales));
state.explanationLanguages = Object.fromEntries(admitted('explanationLanguages', settings.explanationLanguages));
displayLanguage.syncDisplayLanguage();
themeControl.syncTheme();
settingsPersistence.remember();
renderTargetLanguageSettings(); populateTargetPicker();
$('create-save-default')?.addEventListener('change', () => {
  if (!$('create-save-default').checked) return;
  const code = $('language').value, level = $('difficulty').value;
  if (!code || !level) return;
  state.standardizedLevels[code] = level;
  if (!trySaveSettings()) { $('create-save-default').checked = false; return; }
  $('difficulty').dataset.saved = level; // No longer a level for this story only.
  renderTargetLanguageSettings();
  renderCreateLanguageChips(state.languageOrder.filter(item => state.targetLanguages[item]));
  syncCreateSettingsSummary();
});
// Positions update in memory while scrolling; write them when the reader closes or the page is hidden.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') restartReadyCountdown();
  if (document.visibilityState === 'hidden' && $('reader-dialog').open) { rememberReaderPosition(); persistReaderPosition(); }
});
window.addEventListener('pagehide', () => { if ($('reader-dialog').open) { rememberReaderPosition(); persistReaderPosition(); } });
usage.setVisible(document.visibilityState === 'visible');
document.addEventListener('visibilitychange', () => {
  const visible = document.visibilityState === 'visible';
  usage.setVisible(visible);
  readingReminders.sync(); // reading just counted, or the day has moved on
  if (!visible) stopStatsRefresh(); else if ($('view-profile').classList.contains('active')) { renderStats(); startStatsRefresh(); }
});
window.addEventListener('pagehide', () => usage.setVisible(false));
// Reading reminders follow what was read (PED-008).
setInterval(() => readingReminders.sync(), 30000).unref?.(); // Node tests: never keep the process alive
window.addEventListener('pageshow', () => usage.setVisible(document.visibilityState === 'visible'));
document.addEventListener('scroll',scheduleRecoveryVisibility,{capture:true,passive:true});
document.addEventListener('toggle',scheduleRecoveryVisibility,true);
window.visualViewport?.addEventListener('resize',scheduleRecoveryVisibility);
initializePipeline();
showStorageErrors();
readingReminders.sync(); // only after unreadable stores are known and the language is set
placeTutorialRow();
refreshModels();
paintNotificationControls();
// A launch straight into Settings is not interrupted; the tutorial then waits for the next start.
if (!state.storageBlocked && needsOnboarding(settings, state.stories) && !(window.chimeraSettingsRequested || window.app2SettingsRequested || window.app2OpenSettingsRequested)) onboarding.open();

// What Android Back closes, topmost first. The reader asks for its own layers; the rest is guarded by backNavigation.
const openDialog = () => [...document.querySelectorAll('dialog[open]')].filter(dialog => !['reader-dialog', 'onboarding-dialog'].includes(dialog.id)).at(-1);
function closeReaderLayer() {
  const dialog = openDialog();
  if (dialog) cancelDialog(dialog);
  else if (!$('word-note-popover').hidden) closeWordNote(true);
  else if (closePlayerPanel()) return true;
  else if (!$('reader-actions-menu').hidden) closeReaderActions(true);
  else if (document.querySelector('.reader-floating-panel:not([hidden])')) closeReaderPanels(true);
  else if (state.explanationSelectionMode) clearExplanationSelection();
  else return false;
  return true;
}
const settingsOpen = () => activeView() === 'settings';
const backNavigation = createBackNavigation({
  // The reader counts as open until it has handed its history entry back: its close event can come after this check.
  readerOpen: () => $('reader-dialog').open || Boolean(state.readerHistoryEntry),
  currentView: activeView,
  // Create is the main screen: from any other one, Back returns there before it closes the app.
  isOpen: () => Boolean(openDialog() || onboarding.canGoBack() || state.storyMenu || state.storySelectionMode || (activeView() || 'create') !== 'create'),
  closeTop() {
    const dialog = openDialog();
    if (dialog) cancelDialog(dialog);
    else if (onboarding.canGoBack()) onboarding.back();
    else if (state.storyMenu) closeStoryMenu(true);
    else if (state.storySelectionMode) leaveStorySelection(true);
    else if (settingsOpen()) $('settings-back').click();
    else if (activeView() === 'insights') $('insights-back').click();
    else setView('create');
  }
});
new MutationObserver(backNavigation.schedule).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'hidden', 'class'] });

// A recreated page keeps the current tab and reader entry, rather than returning to Create.
const restoredNavigation = history.state;
if (['create', 'library', 'profile', 'insights', 'settings'].includes(restoredNavigation?.lingomageView)) setView(restoredNavigation.lingomageView);
if (['create', 'library', 'profile'].includes(restoredNavigation?.lingomageSettingsOrigin)) { settingsOrigin = restoredNavigation.lingomageSettingsOrigin; paintSettingsBack(); history.replaceState?.({ ...history.state, lingomageSettingsOrigin: settingsOrigin }, ''); }
const restoredStory = state.stories.find(story => story.id === restoredNavigation?.lingomageReader);
if (restoredStory) {
  if (restoredStory.paths?.some(path => path.id === restoredNavigation.lingomagePathId)) restoredStory.activePathId = restoredNavigation.lingomagePathId;
  const position = restoredNavigation.lingomagePosition;
  if (position?.chapterId && Number.isFinite(position.scrollTop)) state.readerPositions[`${restoredStory.id}:${selectedPath(restoredStory).id}`] = position;
  state.readerHistoryEntry = true;
  openReader(restoredStory);
}

if (ai.hostSettings && (window.chimeraSettingsRequested || window.app2SettingsRequested || window.app2OpenSettingsRequested)) openServicesSection();
// Draw updates from the first load where the host exposes the review bridge.
if (updates.available && !state.storageBlocked) {
  updates.status().then(async info => {
    if (info?.review !== true) return;
    updatesDrawn = true;
    await updates.drawUpdates();
    await updateSheet.reportInstall();
    announceUpdate();
    // The host's check on launch finishes later and sends no event.
    setTimeout(announceUpdate, 10000);
  }).catch(() => {});
}
