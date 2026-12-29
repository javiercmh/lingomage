// Create: generating a new story from the form, its cancel control, the saved-progress recovery panel and
// saving the generated story to the Library.
// The code is the former app.js section, moved verbatim except that bindings other app.js code reassigns are
// read and written on the shared `runtime` object (runtime.pipeline, runtime.readerGeneration, …).
// app.js calls createCreateFlow where the section used to be.
import { connectionError } from '../core/connection.js';
import { explanationField, localize, t } from '../core/i18n.js';
import { ai } from '../bridge.js';
import { lookedUpWords } from '../tracking/consultation-signals.js';
import { recentStoryNames, storyInstructions, storyMethod } from '../generation/prompts.js';
import { lightModelChoice } from '../core/light-model.js';
import { editEffort, storyEffort } from '../core/model-suggestions.js';
import { parallelLimitFor } from '../generation/generation-pipeline.js';
import { baseLanguage, languageKey } from '../core/locales.js';
import { recoverySummary, failureInfo, appendFailureDetails, discardFailureMessage, stoppedStatus, UNREACHABLE_MESSAGE } from '../generation/generation-errors.js';
import { saveBeforeAcknowledge } from '../core/request-lifecycle.js';
import { selectedLocale } from '../core/locales.js';
import { canOpenAiSetup } from '../core/ai-setup.js';

export function createCreateFlow({
  closeReader, fillScopeOptions, setView,
  $, LANGUAGES, PROFILE_DEFINITIONS, createProgressRoot, describeScope, guideFor, noteParts, notifyStopped, openReader, persistReaderStory,
  populateDifficulty, readingDescription, renderCheckpointRecovery, renderReaderGeneration, revealRecovery,
  runContentOperation, runtime, setReaderGeneration, showOperationResult, showPendingRecovery,
  showStorageErrors, signals, state, stopBackgroundContext, storyInput, syncCreateSettingsSummary, toast
}) {
  let stopPreparing = null; // set while the card is shown but no saved operation exists yet
  // Settles with the task, or rejects as soon as Cancel is tapped: the model list comes from the network.
  function orCancelled(task) {
    const cancelled = new Promise((resolve, reject) => { stopPreparing = () => reject(Object.assign(new Error('Generation cancelled.'), {code:'generation_cancelled'})); });
    return Promise.race([task, cancelled]).finally(() => { stopPreparing = null; });
  }
  // Optional data: a lookup history that cannot be read never stops a story.
  function plannerLookups(languageCode) {
    try { return lookedUpWords(signals.ranked(languageCode)); } catch (error) { console.error('Could not read lookups', error); return []; }
  }
  async function generate(event) {
    event.preventDefault(); if (runtime.creatingStory) return;
    $('form-error').textContent = ''; $('create-error-details').textContent=''; $('form-ai-setup').hidden = true;
    if (state.checkpointBlocked || runtime.pipeline?.records.length) { if (runtime.pipeline?.records.length) showPendingRecovery(); else showStorageErrors(); return; }
    if (state.pendingReaderResult) { $('form-error').textContent = t('Save the completed reader response before generating another story.'); return; }
    if (state.pendingGeneration) { $('form-error').textContent = t('Finish saving the completed story before generating another.'); return; }
    if (!runtime.backgroundRun && (state.requestId || state.readerEditBusy || state.readerHelpBusy)) { $('form-error').textContent = t('Finish the current AI request before generating another story.'); return; }
    // A missing level is a form mistake, not a stopped generation: open Story settings calmly and flag only the field.
    if (!$('difficulty').value) { openSettings(); $('difficulty-error').textContent = t('Choose a reading level before generating.'); $('difficulty').setAttribute('aria-invalid', 'true'); $('difficulty').focus(); return; }
    if (!ai.available) { $('form-error').textContent = t(ai.hostSettings ? 'Connect an AI service in Settings.' : 'Open App² → Settings → AI and connect an AI service, then return here.'); return; }
    // The card answers the tap at once; providers and the model list are looked up behind it.
    $('story-form').hidden = true; $('import-story').hidden = true; $('loading-card').hidden = false; { const root = createProgressRoot(); root.hidden = true; delete root.dataset.signature; }
    runtime.creatingStory = true; setReaderGeneration({storyId:null,phase:'working',message:t('Writing your story…')});
    // The card is reused: without this it would keep the last run's heading, that its story is ready, until this one is saved.
    $('loading-card-title').textContent = t('Creating your story');
    $('generation-status').textContent = ai.developmentMock ? t('Using the offline development response.') : t('Weaving your ideas into a story.');
    try {
      if (runtime.backgroundRun) await orCancelled(stopBackgroundContext());
      if (state.requestId || state.readerEditBusy || state.readerHelpBusy) { $('form-error').textContent = t('Finish the current AI request before generating another story.'); setReaderGeneration(null); return; }
      const {providers} = await orCancelled(ai.providers());
      const connected = providers?.filter(provider => provider.connected) || [];
      const provider = connected.find(item => item.id === state.providerId) || connected[0];
      if (!provider) { setReaderGeneration(null); await showAiSetup(); return; }
      if (state.providerId && state.providerId !== provider.id) {
        state.model = ''; state.models = [];
      }
      state.providerId = provider.id;
      // Offline, the request is still saved with the chosen model, so it can be retried later. A list that
      // failed or timed out does not stop the run: the request that follows names the real failure.
      try { const modelsResult = await orCancelled(ai.models(provider.id)); state.models = modelsResult.models || []; state.modelsUnloaded = false; }
      catch (error) { if (!(connectionError(error) || ['models', 'timeout'].includes(error?.code)) || !state.model) throw error; if (!state.models.length) state.modelsUnloaded = true; }
      const model = state.models.find(item => item.id === state.model) || (!state.models.length && state.model ? { id: state.model } : null);
      if (!model) throw new Error(String(state.model || '').trim() ? 'The selected AI model is not available now. Open Settings and choose an available model.' : 'No AI model is selected. Open Settings and choose an AI model before generating.');
      state.model = model.id;
      const chosenEffort = storyEffort(state) || undefined;
      const languageCode = $('language').value, locale = selectedLocale(languageCode, state.languageLocales), difficulty = $('difficulty').value;
      const requestInput = storyInput();
      const requestProfile = JSON.parse(requestInput);
      const recentNames = recentStoryNames(state.stories, languageCode);
      const method = storyMethod('create', difficulty);
      const lookedUp = plannerLookups(languageCode);
      const op = await runContentOperation({kind:'create', ...(method ? {method} : {instructions:storyInstructions(LANGUAGES[languageCode],difficulty,guideFor(languageCode,difficulty),locale)}), language:locale, input:requestProfile, ...(recentNames.length ? {recentNames} : {}), ...(lookedUp.length ? {lookedUpWords:lookedUp} : {}), profileVersion:PROFILE_DEFINITIONS.version, config:{providerId:provider.id,model:model.id,reasoning:chosenEffort,...(method ? {editReasoning:editEffort(state)} : {}),light:lightModelChoice(state),notesParts:noteParts(),parallelLimit:parallelLimitFor(state.concurrentRequests),noteDensity:state.noteDensity,progressive:true,retryBroken:state.retryBrokenReplies !== false,...explanationField(state, locale)}});
      showOperationResult(op);
    } catch (error) {
      if (error.code === 'generation_cancelled') { if (runtime.readyKept) { runtime.readyKept = false; return; } setReaderGeneration(null); toast(t('Generation cancelled')); return; }
      notifyStopped('create', error);
      if (state.requestId && !state.pendingGeneration && !runtime.pipeline?.records.length) {
        try { await ai.acknowledge(state.requestId); state.requestId = null; state.pendingStoryRequestId = null; }
        catch (releaseError) { error.message = `${error.message} The AI result still needs release: ${releaseError.message}`; }
      }
      const op = runtime.pipeline?.records[0];
      $('form-error').textContent = op ? '' : connectionError(error) ? localize(UNREACHABLE_MESSAGE) : recoverySummary({kind:'create',stage:'setup',error:error.message,failure:failureInfo(error,'setup')});
      if (!op) appendFailureDetails($('create-error-details'), failureInfo(error,'setup'));
      else requestAnimationFrame(()=>revealRecovery(op));
      // A deliberate cancel leaves no status; a failure with saved progress points to its recovery.
      if (runtime.readerGeneration?.storyId == null) setReaderGeneration(op ? {storyId:null,...(op.discardRequested ? {phase:'error',message:discardFailureMessage(op)} : stoppedStatus(error, t('Story generation stopped.')))} : null);
    } finally { runtime.creatingStory = false; $('loading-card').hidden = true; $('story-form').hidden = false; $('import-story').hidden = false; renderCheckpointRecovery(); renderReaderGeneration(); }
  }
  // No connected provider: a "Set up AI" button where App² can open its AI settings, written directions elsewhere.
  async function showAiSetup() {
    if (ai.hostSettings) {
      $('form-error').textContent = t('Connect an AI service in Settings.');
      $('form-ai-setup').hidden = false;
      return;
    }
    const canOpen = await canOpenAiSetup();
    $('form-error').textContent = canOpen ? t('Connect an AI service in App² to write stories.') : t('Open App² → Settings → AI and connect an AI service, then return here.');
    $('form-ai-setup').hidden = !canOpen;
  }
  $('form-ai-setup').addEventListener('click', () => {
    if (ai.hostSettings) {
      window.dispatchEvent(new Event('lingomage:services'));
      return;
    }
    ai.openSettings().catch(error => { $('form-error').textContent = error?.message || String(error); });
  });
  $('story-form').addEventListener('submit', generate);
  function openSettings() { const sheet = $('create-settings-dialog'); if (!sheet.open) sheet.showModal(); }
  $('create-story-settings').addEventListener('click', openSettings);
  for (const id of ['create-settings-close', 'create-settings-done']) $(id).addEventListener('click', () => $('create-settings-dialog').close());
  $('create-settings-dialog').addEventListener('click', event => { if (event.target === $('create-settings-dialog')) $('create-settings-dialog').close(); });
  $('language').addEventListener('change', () => { populateDifficulty(); $('difficulty-error').textContent = ''; $('difficulty').removeAttribute('aria-invalid'); });
  $('difficulty').addEventListener('change', () => { $('difficulty-error').textContent = ''; $('difficulty').removeAttribute('aria-invalid'); });
  $('difficulty').addEventListener('change', () => { $('difficulty-description').textContent = t(readingDescription($('language').value,$('difficulty').value)); describeScope($('reading-scope')); syncCreateSettingsSummary?.(); });
  $('cancel-generation').addEventListener('click', async () => { if (stopPreparing) { stopPreparing(); return; } try { await runtime.pipeline.cancel(); } catch (error) { toast(error.message, { error: true }); } });

  // The Create form filled from a saved request, so it can be changed and sent again, also after a restart.
  async function editCreateRequest(request) {
    await closeReader(); setView('create');
    $('language').value = languageKey(request.languageCode); populateDifficulty(request.difficulty);
    fillScopeOptions($('reading-scope'), request.scope);
    $('topic').value = request.topic || '';
    $('form-error').textContent = '';
    $('topic').focus();
  }
  // Words picked in Profile, added to the prompt as a last line the learner can edit, with the cursor where the
  // story idea goes. A line added earlier and left as it
  // was is replaced. False when nothing was added: Create then shows what is in the way.
  let wordsLine = '';
  function writeWithWords(code, words) {
    const topic = $('topic');
    if (runtime.creatingStory || $('story-form').hidden || topic.disabled) { setView('create'); return false; }
    const line = t('Include the following vocabulary: {words}', { words: words.join(baseLanguage(code) === 'ja' ? '、' : ', ') });
    const written = topic.value.split('\n').filter(part => !wordsLine || part !== wordsLine).join('\n').trimEnd();
    const value = `${written}\n${line}`; // the first line stays free for the story idea
    if (topic.maxLength > 0 && value.length > topic.maxLength) { toast(t('These words don’t fit in your story prompt. Shorten it or pick fewer words.')); return false; }
    setView('create');
    if ($('language').value !== code) { $('language').value = code; $('language').dispatchEvent(new Event('change')); }
    wordsLine = line; topic.value = value; topic.focus(); topic.setSelectionRange?.(written.length, written.length);
    return true;
  }
  function renderRecoveryPanel(container, pending, savedLabel) {
    container.textContent = ''; container.hidden = !pending;
    if (!pending) return;
    const note = document.createElement('p'); note.className = 'helper';
    note.textContent = localize(pending.error) || (pending.saved ? savedLabel : t('The completed story is waiting to be saved.'));
    const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'secondary-btn';
    retry.textContent = pending.saved ? t('Finish request') : t('Retry save');
    retry.addEventListener('click', async () => {
      retry.disabled = true;
      if (pending.saved) await finishGeneratedRequest();
      else await saveGeneratedStory();
      retry.disabled = false;
    });
    container.append(note, retry);
  }
  function renderGenerationRecovery() {
    const pending = state.pendingGeneration;
    renderRecoveryPanel($('generation-recovery-create'), pending, t('Story saved. Finish releasing the AI request to continue.'));
    renderRecoveryPanel($('generation-recovery-reader'), pending?.saved ? pending : null, t('Story saved. Finish releasing the AI request to continue.'));
  }
  async function finishGeneratedRequest() {
    const pending = state.pendingGeneration;
    if (!pending?.saved) return false;
    try {
      await saveBeforeAcknowledge({ saved: true, acknowledge: () => ai.acknowledge(pending.requestId) });
      if (state.requestId === pending.requestId) state.requestId = null;
      state.pendingStoryRequestId = null; state.pendingGeneration = null;
      renderGenerationRecovery(); return true;
    } catch (error) {
      pending.error = localize(`Story saved. Could not finish the AI request: ${error.message}`);
      renderGenerationRecovery(); return false;
    }
  }
  async function saveGeneratedStory() {
    const pending = state.pendingGeneration;
    if (!pending) return false;
    try {
      await saveBeforeAcknowledge({
        saved: pending.saved,
        apply: () => () => {},
        persist: () => persistReaderStory(pending.story),
        onSaved: () => { pending.saved = true; pending.error = ''; },
        acknowledge: () => ai.acknowledge(pending.requestId)
      });
      if (state.requestId === pending.requestId) state.requestId = null;
      state.pendingStoryRequestId = null; state.pendingGeneration = null;
    } catch (error) {
      pending.error = pending.saved ? localize(`Story saved. Could not finish the AI request: ${error.message}`) : localize(`Could not save the story: ${error.message}`);
    }
    renderGenerationRecovery();
    if (!pending.saved) return false;
    $('generation-recovery-create').hidden = true;
    openReader(pending.story);
    renderGenerationRecovery();
    return !state.pendingGeneration;
  }
  return {
    editCreateRequest, finishGeneratedRequest, renderGenerationRecovery, writeWithWords
  };
}
