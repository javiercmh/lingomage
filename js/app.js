import { localize, t } from './core/i18n.js';
import { lightTasks } from './core/light-model.js';
import { hasMultipleLocales, languageKey, localeLabel, selectedLocale } from './core/locales.js';
import { ai, readFile, writeFile, writeFileAsync, listFiles, selectionMenu } from './bridge.js';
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
import { createLanguageSettings } from './screens/language-settings.js';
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
import { createReaderSelection } from './reader/reader-selection.js';
import { createReaderListen } from './reader/reader-listen.js';
import { createHelpCards } from './reader/help-cards.js';
import { createReaderRequests } from './reader/reader-requests.js';
import { createDefineNote } from './reader/define-note.js';
import { cancelDialog, createBackNavigation } from './core/back-navigation.js';

// Every ai.start goes through aiSession; multi-request operations scope it with aiSession.run, and
// cleanup-only paths (finish request, save response, acknowledge, discard) never open a session.
const aiSession = createAiSession({ ai });
const LANGUAGES = {de:'German',en:'English',ja:'Japanese',ru:'Russian','es-CL':'Spanish'};
// English names go into prompts; labels are what the learner sees.
const LANGUAGE_LABELS = Object.fromEntries(Object.entries(LANGUAGES).map(([code, name]) => [code, t(name)]));
const SPEECH_LANGUAGES = { de: 'de-DE', en: 'en-US', ja: 'ja-JP', ru: 'ru-RU', 'es-CL': 'es-CL' };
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
  languageExpectations: {}, languageLocales: {}, languageSetupDismissed: false, providerId: '', model: '', reasoning: '', lightModel: '',
  lightReasoning: '', lightTasks: null, splitNotes: true, concurrentRequests: true,
  noteDensity: DEFAULT_NOTE_DENSITY, retryBrokenReplies: true, notifyWhenReady: false, backgroundStoryContext: true,
  shareVocabularyNotes: false, readerFontSize: 19, furigana: true, speechRate: 1, followAlong: true,
  // AI models offered by the host
  models: [],
  // AI requests in flight and unsaved responses
  requestId: null, pendingStoryRequestId: null, pendingGeneration: null, pendingReaderRequestId: null,
  pendingReaderResult: null, activeHelpRequest: null, activeChapterRequest: null, readerEditBusy: false,
  readerEditDraft: null, readerHelpBusy: false, memoryRebuildFailure: null,
  // Reader
  readerId: null, readerChapter: 0, readerVersion: 0, readerSelection: null, readerHistoryEntry: false,
  wordNoteTrigger: null, explanationSelectionMode: false, selectedExplanationIds: new Set(), selectionFocusId: '',
  followUpEdit: null, readerRemoval: null, switchingReader: false,
  // Chapter listening
  speechVersionKey: '', playerEnabled: false, player: null, playerUnits: [], playerRate: null, following: true,
  // Library
  libraryLanguage: 'all', librarySort: 'recent', storyMenu: null, libraryStale: false, libraryPlainHero: false,
  deleteTrigger: null, deleteStoryIds: new Set(), storySelectionMode: false, selectedStoryIds: new Set(),
  storySelectionFocusId: '', importingStory: false, shareDialog: null, shareCopiedTimer: null,
  // Profile
  statsRange: 'today',
  // Page
  toastTimer: null
};

// Bindings that several modules read and reassign live on `runtime`, so every module sees the current value.
const runtime = { pipeline: null, readerGeneration: null, creatingStory: false, backgroundRun: null, playbackContext: {storyId:'', language:''} };
function readJson(path, fallback) {
  try { const text = readFile(path); return text.trim() ? JSON.parse(text) : fallback; }
  catch (error) { console.error(`Could not read ${path}`, error); return fallback; }
}
const workspaceStorage = createWorkspaceStorage({read:readFile, write:writeFile, writeAsync:writeFileAsync, exists:path => { const files=listFiles({strict:true}); return files.some(file=>file.name === path); }});
// Android's own selection menu would compete with the LingoMage bar on story text, but fields need Cut/Copy/Paste.
const selectionMenuRouter = createSelectionMenuRouter({ host: selectionMenu, document, window });

function persistStories() { workspaceStorage.save('data/stories.json', state.stories); }
function persistReaderStory(story) {
  const alreadySaved = state.stories.some(item => item.id === story.id);
  if (!alreadySaved) state.stories.unshift(story);
  try { persistStories(); libraryChanged(); }
  catch (error) { if (!alreadySaved) state.stories = state.stories.filter(item => item.id !== story.id); throw error; }
}
function persistSettings() { settingsPersistence.save(); }
// A failed save has already been rolled back and reported by the settings feedback notice.
function trySaveSettings() { try { persistSettings(); return true; } catch { return false; } }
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
  document.querySelectorAll('#view-settings input, #view-settings select, #view-settings textarea, #view-settings button:not(#settings-back), #my-languages input, #my-languages select, #my-languages textarea, #my-languages button:not(.language-toggle)').forEach(control=>{control.disabled=true;});
}
$('storage-retry').addEventListener('click', () => {
  const reason=unsavedWorkReason({state, pipeline: runtime.pipeline, persistence:settingsPersistence});
  $('storage-retry-note').textContent=localize(reason);
  if (!reason) window.location.reload();
});
function toast(message) {
  const el = $('toast');
  ([...document.querySelectorAll('dialog[open]')].at(-1) || document.body).append(el);
  el.textContent = localize(message); el.hidden = false;
  clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}
function setView(name) {
  if (name !== 'library' && state.storySelectionMode) leaveStorySelection();
  const tabView = name === 'settings' ? 'profile' : name; // Settings is reached from Profile, which keeps its tab.
  document.querySelectorAll('.tab').forEach(tab => {
    const active = tab.dataset.view === tabView;
    tab.classList.toggle('active', active);
    if (active) tab.setAttribute('aria-current', 'page'); else tab.removeAttribute('aria-current');
  });
  document.querySelectorAll('.view').forEach(view => view.classList.toggle('active', view.id === `view-${name}`));
  if (name === 'library') renderLibrary();
  if (name === 'settings') refreshServices();
  if (name === 'profile') { renderStats(); renderLookups(); startStatsRefresh(); } else stopStatsRefresh();
  if (name === 'profile' || name === 'settings') { if (name === 'profile') renderTargetLanguageSettings(); if (state.storageBlocked) showStorageErrors(); }
  window.scrollTo(0, 0);
  history.replaceState?.({ ...history.state, lingomageView: name }, '');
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
  note.textContent = region ? t('Region: {region} (change in Profile).', { region }) : '';
}
function populateDifficulty(selected = '') {
  const language = $('language').value, select = $('difficulty');
  fillLevelOptions(select, language, selected || state.standardizedLevels[language]);
  $('difficulty-description').textContent = t(readingDescription(language, select.value) || 'Select the description closest to what you can comfortably read.');
  describeScope($('reading-scope')); updateCreateRegionNote();
}
function populateTargetPicker(preferred = '') {
  const select = $('language'), previous = preferred || select.value;
  select.textContent = '';
  const allLanguages = state.languageOrder;
  const selectedLanguages = allLanguages.filter(code => state.targetLanguages[code]);
  const availableLanguages = selectedLanguages.length ? selectedLanguages : allLanguages;
  $('language-setup').hidden = Boolean(selectedLanguages.length) || state.languageSetupDismissed;
  availableLanguages.forEach(code => { const option = document.createElement('option'); option.value = code; option.textContent = LANGUAGE_LABELS[code]; select.append(option); });
  select.value = availableLanguages.includes(previous) ? previous : (select.options[0]?.value || '');
  select.disabled = false;
  populateDifficulty();
  applyGenerationLocks();
}
function decodeResponse(text, languageCode) { return validateStory(parseContent(text),languageCode); }
function pendingDeletionBlocked() { return !!(state.checkpointBlocked || runtime.pipeline?.records.length || state.requestId || state.pendingGeneration || state.pendingStoryRequestId || state.pendingReaderRequestId || state.pendingReaderResult || state.readerEditBusy || state.readerHelpBusy); }

$('background-context').addEventListener('change', () => {
  state.backgroundStoryContext = $('background-context').checked;
  if (!trySaveSettings()) return;
  if (!state.backgroundStoryContext) stopBackgroundContext().catch(() => {});
});
// A single settings surface. Only the host can collect credentials or change device permissions.
let serviceRevision = 0;
async function refreshServices() {
  if (!ai.hostSettings || state.storageBlocked) return;
  const revision = ++serviceRevision;
  $('host-services').hidden = false;
  try {
    const status = await ai.hostSettings('status');
    if (revision !== serviceRevision) return;
    const names = {chatgpt:'ChatGPT', openrouter:'OpenRouter', custom:t('Custom endpoint')};
    const rows = [], available = [];
    const focused = document.activeElement?.dataset.service;
    for (const {id, connected} of status.providers) {
      if (!Object.hasOwn(names, id)) continue;
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'model-row service-row';
      row.dataset.service = id;
      row.setAttribute('aria-haspopup', 'dialog');
      const label = document.createElement('span');
      label.textContent = names[id];
      if (!connected) row.setAttribute('aria-label', names[id] + ' · ' + t('Connect'));
      row.append(label);
      if (connected) {
        const detail = document.createElement('span');
        detail.className = 'helper';
        detail.textContent = status.active === id ? t('Active') : t('Connected');
        row.append(detail);
      }
      row.addEventListener('click', () => openService('provider', id));
      (connected ? rows : available).push(row);
    }
    $('service-list').replaceChildren(...rows);
    $('available-services').replaceChildren(...available);
    $('add-service').hidden = !available.length;
    if (!available.length) $('add-service').open = false;
    if (focused) [...rows, ...available].find(row => row.dataset.service === focused)?.focus({preventScroll:true});
    $('host-notifications').hidden = !status.notifications;
    $('host-backup').hidden = !status.backup;
    $('host-device').hidden = !status.notifications && !status.backup;
    $('service-error').hidden = true;
  } catch { if (revision === serviceRevision) serviceError(); }
}
function serviceError() {
  $('service-error').textContent = t('Could not open settings. Try again.');
  $('service-error').hidden = false;
}
async function openService(action, provider) {
  try {
    $('service-error').hidden = true;
    await ai.hostSettings(action, provider);
  } catch { serviceError(); $('service-error').scrollIntoView({block:'nearest'}); }
}
$('host-notifications').addEventListener('click', () => openService('notifications'));
$('host-backup').addEventListener('click', () => openService('backup'));
window.addEventListener('lingomage:services', () => {
  window.chimeraSettingsRequested = false;
  setView('settings');
  $('add-service').open = true;
  $('host-services').scrollIntoView({block:'start'});
});
for (const event of ['focus', 'app2:ai:connection', 'chimera:settings']) {
  window.addEventListener(event, () => {
    if ($('view-settings').classList.contains('active')) refreshServices();
  });
}

$('open-settings').addEventListener('click', () => { setView('settings'); $('settings-back').focus({ preventScroll: true }); });
$('settings-back').addEventListener('click', () => { setView('profile'); $('open-settings').focus({ preventScroll: true }); });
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
const {
  renderLookupStatus, renderLookups, renderStats, renderUsageStatus, startStatsRefresh, stopStatsRefresh
} = createStatsView({
  $, LANGUAGES: LANGUAGE_LABELS, SPEECH_LANGUAGES, signals, state, toast, usage
});
const vocabWarmup = createVocabWarmup({ SPEECH_LANGUAGES, signals, state, toast });
const {
  createProgressView, estimateFor, notifyResult, notifyStopped, operationPlan, paintNotificationControls,
  paintProgress, setReadyNotifications
} = createGenerationStatusUi({
  $, generationLive: (...args) => generationLive(...args), state, trySaveSettings, vocabWarmup
});
const {
  enabledLanguages, renderTargetLanguageSettings, syncLanguageSettings
} = createLanguageSettings({
  $, LANGUAGES: LANGUAGE_LABELS, applyStorageBlock, fillLevelOptions, levelDefinition, populateDifficulty, populateTargetPicker,
  readingDescription, state, trySaveSettings
});
const {
  noteParts, SETTINGS_ADMIT, settingsFeedback,
  settingsPersistence
} = createSettingsControls({
  syncDisplayLanguage: () => displayLanguage.syncDisplayLanguage(), syncModelControls: () => modelSheet.paint(),
  syncTheme: () => themeControl.syncTheme(),
  $, enabledLanguages, LANGUAGES, levelDefinition, LEVELS, paintNotificationControls,
  renderPlayerFollow: (...args) => renderPlayerFollow(...args),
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
  leaveStorySelection, normalizeChapters: (...args) => normalizeChapters(...args), openReader: (...args) => openReader(...args),
  openShareDialog: (...args) => openShareDialog(...args), pendingDeletionBlocked, persistStories, removeSelectedStories,
  state, syncStorySelection, toast, toggleStorySelection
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
  adoptBackEntry: () => backNavigation.adopt(), closeTopLayer: () => closeReaderLayer(),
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
  savePendingReaderResult: (...args) => savePendingReaderResult(...args),
  selectionMenuRouter, setView, settingsFeedback, restoreEditDraft: (...args) => restoreEditDraft(...args),
  showExplanationForHelp: (...args) => showExplanationForHelp(...args), startExposure, state, stopExposure,
  stopSpeech: (...args) => stopSpeech(...args), toast, trySaveSettings, usage
});
// Opening a story ends its warm-up offer (PED-006).
function openReader(story) { vocabWarmup.release(story.id); return openReaderView(story); }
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
  explainSelection: (...args) => explainSelection(...args), pendingDeletionBlocked, persistReaderStory,
  profileSnapshot, readerPanel, readerStory, revealCard, showWordNote, SPEECH_LANGUAGES, state, toast,
  wireLongPress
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
  $, aiSession, elementInView, ensureReaderOpen, ensureStoryPaths, fillLevelOptions, generationAction,
  isViewingChapter, normalizeChapters, notifyResult, persistReaderPosition, persistReaderStory,
  queueBackgroundContext, readerPanel, readingDescription, rememberReaderPosition, renderChapterNavigation, vocabWarmup,
  renderCheckpointRecovery: (...args) => renderCheckpointRecovery(...args),
  renderReaderActions, renderReaderGeneration, runtime, selectedPath, setReaderGeneration, setScope,
  showStorageErrors, state, toast, updateReader, updateReaderNavigation, workspaceStorage
});
const {
  applyGenerationLocks, createProgressRoot, paintChapterProgress, renderCheckpointRecovery, revealRecovery,
  runContentOperation, showPendingRecovery
} = createCheckpointRecovery({
  $, aiSession, closeReader, createChapterLoading, createProgressView, ensureReaderOpen, generationAction,
  isViewingChapter, LANGUAGES: LANGUAGE_LABELS, notesProgressMessage, notifyStopped, paintProgress, PROFILE_DEFINITIONS,
  renderChapterNotes: (...args) => renderChapterNotes(...args), renderChapterRequest, renderReaderGeneration, revealCard, runtime, setReaderGeneration, setScopeDisabled,
  setView, showOperationResult, state, stopBackgroundContext, toast, workspaceStorage
});
const {
  finishGeneratedRequest, renderGenerationRecovery
} = createCreateFlow({
  $, LANGUAGES, PROFILE_DEFINITIONS, createProgressRoot, describeScope, guideFor, noteParts, notifyStopped, openReader,
  persistReaderStory, populateDifficulty, readingDescription, renderCheckpointRecovery, renderReaderGeneration,
  revealRecovery, runContentOperation, runtime, setReaderGeneration, showOperationResult, showPendingRecovery,
  showStorageErrors, state, stopBackgroundContext, storyInput, toast
});
const {
  renderPlayerFollow, runReaderPlayer
} = createReaderPlayerUi({
  $, SPEECH_LANGUAGES, clearExplanationSelection, closeWordNote, readerPanel, state,
  stopSpeech: (...args) => stopSpeech(...args), toast, trackedSpeech, trySaveSettings
});
const {
  fitReaderTitle, renderReaderListen, stopSpeech
} = createReaderListen({
  $, activeChapter, activeVersion, readerStory, runReaderPlayer, runtime, SPEECH_LANGUAGES, state, toast,
  trackedSpeech, usage
});
const {
  explainSelection, readerAi, releaseInvalidReaderResponse, releaseSavedInference, renderPendingReaderResult,
  savePendingReaderResult
} = createReaderRequests({
  $, activeChapter, activeVersion, aiSession, confirmReplaceHelp, createHelpLoading, finishGeneratedRequest,
  LANGUAGES, normalizeChapters, persistReaderStory, readerPanel, readerStory, recordSelectionLookup,
  renderCheckpointRecovery, renderReaderGeneration, renderSavedHelp, runContentOperation, runtime,
  setReaderGeneration, showOperationResult, state, stopBackgroundContext, toast, updateReader, workspaceStorage
});
const {
  defineSelection
} = createDefineNote({
  $, activeChapter, activeVersion, closeWordNote, LANGUAGES, normalizeChapters, persistReaderStory, readerAi,
  readerPanel, readerStory, releaseInvalidReaderResponse, releaseSavedInference, renderCheckpointRecovery,
  renderPendingReaderResult, renderReaderGeneration, runtime, savePendingReaderResult, setReaderGeneration,
  showWordNote, state, stopBackgroundContext, toast, updateReader
});
createReaderSelection({
  $, activeChapter, activeVersion, closeWordNote, defineSelection, explainSelection, profileSnapshot,
  readerStory, recordSelectionLookup, sentenceContext, SPEECH_LANGUAGES, state, toast
});
const {
  openShareDialog
} = createShareDialog({
  $, activeVersion, libraryChanged, normalizeChapters, pathChapters, persistStories, readJson, renderLibrary,
  selectedPath, state, toast, trySaveSettings, workspaceStorage
});
createImportDialog({
  $, LANGUAGES: LANGUAGE_LABELS, LEVELS, fillLevelOptions, libraryChanged, openReader, persistStories,
  state, toast, workspaceStorage
});
const {
  renderChapterNotes, renderMemoryRebuild
} = createStoryRebuild({
  $, activeVersion, aiSession, closeReaderActions, createHelpLoading, guideFor, LANGUAGES, LEVELS,
  normalizeChapters, noteParts, pathChapters, pendingDeletionBlocked, persistReaderStory, prepareStoryMemory,
  profileSnapshot, readerStory, readingDescription, rebuildPathLabel, releaseInvalidReaderResponse,
  releaseSavedInference, renderChapterRequest, renderCheckpointRecovery, renderReaderActions,
  renderReaderGeneration, revealRecovery, runContentOperation, runtime, selectedPath, setReaderGeneration,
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
  restoreEditDraft, showEditPanel
} = createContinueFlow({
  $, activeVersion, aiSession, closeReaderActions, createChapterLoading, elementInView, estimateFor,
  fillLevelOptions, fillScopeOptions, guideFor, LANGUAGES, levelDefinition, LEVELS, normalizeChapters,
  noteParts, notifyStopped, operationPlan, paintChapterProgress, pathChapters, pendingSummaryCount,
  persistReaderStory, prepareStoryMemory, profileSnapshot, readerStory, readingDescription, recentProse,
  releaseInvalidReaderResponse, releaseSavedInference, renderChapterRequest, renderCheckpointRecovery,
  renderPendingReaderResult, renderReaderGeneration, runContentOperation, runtime, selectedPath,
  setReaderGeneration, setScopeDisabled, settleBackgroundContext, showOperationResult, showPendingRecovery,
  showStorageErrors, state, storyContextReady, toast, updateReader
});
const { renderStoryQuestion } = createStoryQuestion({
  $, activeChapter, activeVersion, createInlineListenButton, guideFor, LANGUAGES, normalizeChapters, persistReaderStory, readerAi, readerPanel, readerStory,
  releaseInvalidReaderResponse, releaseSavedInference, renderPendingReaderResult, renderReaderGeneration, runtime,
  savePendingReaderResult, showWordNote, state, stopBackgroundContext, toast
});
const { renderChapterBrief } = createChapterBrief({ $, pathChapters, readerStory, showEditPanel, state });
const modelSheet = createModelSheet({ $, state, trySaveSettings });
const {
  refreshModels
} = createModelSettings({
  $, modelSheet, PREFERRED_MODEL, setReadyNotifications, setView, state,
  trySaveSettings
});
const displayLanguage = createDisplayLanguage({
  $, state, syncLanguageSettings, trySaveSettings, reload: () => window.location.reload(),
  blockedReason: () => unsavedWorkReason({state, pipeline: runtime.pipeline, persistence: settingsPersistence})
});
const themeControl = createThemeControl({ $, state, trySaveSettings });
$('reader-level').addEventListener('change', () => { $('reader-level-description').textContent = t(readingDescription(readerStory().language, $('reader-level').value)); describeScope($('reader-scope')); });
$('reader-share').addEventListener('click', () => {
  const story = readerStory(); if (!story) return;
  closeReaderActions(); openShareDialog(story, {chapterIndex:state.readerChapter, trigger:$('reader-actions-toggle')});
});
$('reader-dialog').addEventListener('click', event => { if (event.target === $('reader-dialog')) $('reader-dialog').close(); });
state.stories = JSON.parse(JSON.stringify(workspaceStorage.load('data/stories.json').value));
loadReaderPositions();
const settings = workspaceStorage.load('data/settings.json').value; state.providerId = settings.providerId || ''; state.model = settings.model || PREFERRED_MODEL; state.reasoning = settings.reasoning || ''; state.lightModel = settings.lightModel || ''; state.lightReasoning = settings.lightReasoning || ''; state.lightTasks = lightTasks(settings); state.splitNotes = settings.splitNotes !== false; state.concurrentRequests = settings.concurrentRequests !== false; state.noteDensity = NOTE_DENSITIES.includes(settings.noteDensity) ? settings.noteDensity : DEFAULT_NOTE_DENSITY; state.retryBrokenReplies = settings.retryBrokenReplies !== false; state.notifyWhenReady = settings.notifyWhenReady === true;
state.appLanguage = settings.appLanguage || 'en'; state.explanationLanguage = settings.explanationLanguage || 'app';
state.theme = normalizeTheme(settings.theme);
state.furigana = settings.readingPreferences?.furigana !== false;
state.readerFontSize = Math.max(15, Math.min(30, Number(settings.readingPreferences?.fontSize) || 19));
state.speechRate = SPEECH_RATES.includes(Number(settings.readingPreferences?.speechRate)) ? Number(settings.readingPreferences.speechRate) : 1;
state.followAlong = settings.readingPreferences?.followAlong !== false;
state.backgroundStoryContext = settings.backgroundStoryContext !== false;
state.shareVocabularyNotes = settings.shareVocabularyNotes === true;
$('retry-broken').checked = state.retryBrokenReplies;
$('notify-ready').checked = state.notifyWhenReady;
$('split-notes').checked = state.splitNotes;
$('concurrent-requests').checked = state.concurrentRequests;
$('note-density').value = state.noteDensity;
$('background-context').checked = state.backgroundStoryContext;
state.languageSetupDismissed = settings.languageSetupDismissed === true;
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
  if (!visible) stopStatsRefresh(); else if ($('view-profile').classList.contains('active')) { renderStats(); startStatsRefresh(); }
});
window.addEventListener('pagehide', () => usage.setVisible(false));
window.addEventListener('pageshow', () => usage.setVisible(document.visibilityState === 'visible'));
document.addEventListener('scroll',scheduleRecoveryVisibility,{capture:true,passive:true});
document.addEventListener('toggle',scheduleRecoveryVisibility,true);
window.visualViewport?.addEventListener('resize',scheduleRecoveryVisibility);
initializePipeline();
showStorageErrors();
refreshModels();
paintNotificationControls();

// What Android Back closes, topmost first. The reader asks for its own layers; the rest is guarded by backNavigation.
const openDialog = () => [...document.querySelectorAll('dialog[open]')].filter(dialog => dialog.id !== 'reader-dialog').at(-1);
function closeReaderLayer() {
  const dialog = openDialog();
  if (dialog) cancelDialog(dialog);
  else if (!$('word-note-popover').hidden) closeWordNote(true);
  else if (!$('reader-actions-menu').hidden) closeReaderActions(true);
  else if (document.querySelector('.reader-floating-panel:not([hidden])')) closeReaderPanels(true);
  else if (state.explanationSelectionMode) clearExplanationSelection();
  else return false;
  return true;
}
const settingsOpen = () => $('view-settings').classList.contains('active');
const backNavigation = createBackNavigation({
  readerOpen: () => $('reader-dialog').open,
  currentView: () => document.querySelector('.view.active')?.id.slice('view-'.length),
  isOpen: () => Boolean(openDialog() || state.storyMenu || state.storySelectionMode || settingsOpen()),
  closeTop() {
    const dialog = openDialog();
    if (dialog) cancelDialog(dialog);
    else if (state.storyMenu) closeStoryMenu(true);
    else if (state.storySelectionMode) leaveStorySelection(true);
    else if (settingsOpen()) $('settings-back').click();
  }
});
new MutationObserver(backNavigation.schedule).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'hidden', 'class'] });

// A recreated page keeps the current tab and reader entry, rather than returning to Create.
const restoredNavigation = history.state;
if (['create', 'library', 'profile', 'settings'].includes(restoredNavigation?.lingomageView)) setView(restoredNavigation.lingomageView);
const restoredStory = state.stories.find(story => story.id === restoredNavigation?.lingomageReader);
if (restoredStory) {
  if (restoredStory.paths?.some(path => path.id === restoredNavigation.lingomagePathId)) restoredStory.activePathId = restoredNavigation.lingomagePathId;
  const position = restoredNavigation.lingomagePosition;
  if (position?.chapterId && Number.isFinite(position.scrollTop)) state.readerPositions[`${restoredStory.id}:${selectedPath(restoredStory).id}`] = position;
  state.readerHistoryEntry = true;
  openReader(restoredStory);
}

if (ai.hostSettings && window.chimeraSettingsRequested) window.dispatchEvent(new Event('lingomage:services'));
