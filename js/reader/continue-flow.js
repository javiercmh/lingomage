// Reader → Continue and Rewrite: the continue choice (parallel, add, replace), the edit panel and running the request.
// The code is the former app.js section, moved verbatim; app.js calls createContinueFlow where it used to be.
import { explanationField, localize, t } from '../core/i18n.js';
import { ai } from '../bridge.js';
import { chapterInstructions, scopeGuide } from '../generation/prompts.js';
import { chapterLoadingCopy, hasStoryContext, progressSummary } from '../generation/generation-progress.js';
import { discardFailureMessage, failureInfo } from '../generation/generation-errors.js';
import { lightModelChoice, lightTaskConfig } from '../core/light-model.js';
import { storyEffort } from '../core/model-suggestions.js';
import { parallelLimitFor } from '../generation/generation-pipeline.js';
import { chapterGoal, pathLabel } from '../core/story-model.js';
import { languageKey, languageName, resolveLocale } from '../core/locales.js';

export function createContinueFlow({
  $, activeVersion, aiSession, closeReaderActions, createChapterLoading, elementInView, estimateFor,
  fillLevelOptions, fillScopeOptions, guideFor, LANGUAGES, levelDefinition, LEVELS, normalizeChapters,
  noteParts, notifyStopped, operationPlan, paintChapterProgress, pathChapters, pendingSummaryCount,
  persistReaderStory, prepareStoryMemory, profileSnapshot, readerStory, readingDescription, recentProse,
  releaseInvalidReaderResponse, releaseSavedInference, renderChapterRequest, renderCheckpointRecovery,
  renderPendingReaderResult, renderReaderGeneration, runContentOperation, runtime, selectedPath,
  setReaderGeneration, setScopeDisabled, settleBackgroundContext, showOperationResult, showPendingRecovery,
  showStorageErrors, state, storyContextReady, toast, updateReader
}) {
  function continueTargetSummary(story, path, k, N, continueMode) {
    const range = k + 1 === N ? localize(`Chapter ${N}`) : localize(`Chapters ${k + 1}–${N}`);
    if (continueMode === 'branch') return { text: localize(`Parallel Chapter ${k + 1} · new storyline after Chapter ${k}`), submit: localize(`Write parallel Chapter ${k + 1}`), danger: false };
    if (continueMode === 'replace') return { text: localize(`Replaces ${range} after Chapter ${k} on this storyline once saved; other storylines stay intact.`), submit: localize(`Replace ${range}`), danger: true };
    return { text: localize(`Chapter ${N + 1} · after Chapter ${N} on this storyline`), submit: localize(`Write Chapter ${N + 1}`), danger: false };
  }
  // prefill ({goal, prompt}) comes from the chapter brief; otherwise the goal carries over from the chapter the new
  // text follows (Continue) or replaces (Rewrite), and Rewrite starts from that chapter's prompt.
  function showEditPanel(mode, continueMode = 'append', prefill = null) {
    if (state.readerEditBusy) return;
    const story = readerStory(), chapters = pathChapters(story), version = activeVersion(), key = languageKey(story.language);
    const appending = mode === 'continue' && (continueMode || 'append') === 'append';
    const goalSource = appending ? activeVersion(chapters[chapters.length - 1]) : version;
    fillLevelOptions($('reader-level'), key, version.difficulty || story.difficulty);
    $('reader-level-description').textContent = t(readingDescription(key, $('reader-level').value)) || t('Choose a reading level for the new version.');
    fillScopeOptions($('reader-scope'), version.scope || story.scope, $('reader-scope-description'));
    $('reader-edit-panel').hidden = false; $('reader-edit-error').textContent = '';
    $('reader-goal').value = prefill ? prefill.goal : chapterGoal(story, goalSource);
    $('reader-prompt').value = prefill ? prefill.prompt : mode === 'rewrite' ? String(version.prompt || '').trim() : '';
    $('reader-edit-panel').dataset.mode = mode;
    const resolvedMode = mode === 'continue' ? (continueMode || 'append') : '';
    $('reader-edit-panel').dataset.continueMode = resolvedMode;
    const k = state.readerChapter + 1, N = chapters.length, earlier = mode === 'continue' && k < N;
    const targetRow = $('reader-edit-target'), submit = $('reader-edit-submit');
    if (mode === 'continue') {
      const info = continueTargetSummary(story, selectedPath(story), k, N, resolvedMode);
      if (targetRow) {
        targetRow.hidden = !earlier;
        targetRow.classList.toggle('is-danger', info.danger);
        $('reader-edit-target-text').textContent = earlier ? info.text : '';
      }
      submit.textContent = info.submit;
      submit.classList.toggle('is-danger', info.danger);
    } else {
      if (targetRow) { targetRow.hidden = true; targetRow.classList.remove('is-danger'); }
      submit.textContent = t('Rewrite');
      submit.classList.remove('is-danger');
    }
    $('reader-prompt-label').textContent = mode === 'continue' ? t('What should happen next? (optional)') : t('How should this chapter change? (optional)');
    $('reader-prompt').placeholder = t('Add ideas in any language, or leave blank.');
    $('reader-edit-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); $('reader-prompt').focus();
  }
  let continueChoiceTrigger = null, continueChoicePrefill = null;
  function openContinueChoice(trigger = null, prefill = null) {
    if (state.readerEditBusy) return;
    const story = readerStory(); if (!story) return;
    const path = selectedPath(story), k = state.readerChapter + 1, N = path.entries.length;
    if (k >= N) { showEditPanel('continue', 'append', prefill); return; }
    continueChoicePrefill = prefill;
    const label = pathLabel(story, path), multi = story.paths.length > 1;
    const range = k + 1 === N ? localize(`Chapter ${N}`) : localize(`Chapters ${k + 1}–${N}`);
    continueChoiceTrigger = trigger;
    $('continue-choice-subtitle').textContent = localize(`Reading Chapter ${k} of ${N}${multi ? ` · ${label}` : ''}`);
    $('continue-choice-branch-title').textContent = localize(`Parallel Chapter ${k + 1}`);
    $('continue-choice-branch-sub').textContent = localize(`Starts a new storyline after Chapter ${k}. Keeps ${k + 1 === N ? `the current Chapter ${N}` : range}.`);
    $('continue-choice-append-title').textContent = localize(`Add Chapter ${N + 1}`);
    $('continue-choice-append-sub').textContent = localize(`Continues from the end of this storyline, after Chapter ${N}.`);
    $('continue-choice-replace-title').textContent = localize(`Replace ${range}`);
    $('continue-choice-replace-sub').textContent = localize(`Writes a new Chapter ${k + 1} after Chapter ${k} and removes ${k + 1 === N ? 'the current one' : range}.`);
    $('continue-choice-dialog').showModal();
    $('continue-choice-branch').focus();
  }
  function pickContinueChoice(continueMode) {
    const prefill = continueChoicePrefill;
    continueChoiceTrigger = null; continueChoicePrefill = null;
    $('continue-choice-dialog').close();
    showEditPanel('continue', continueMode, prefill);
  }
  $('continue-choice-branch').addEventListener('click', () => pickContinueChoice('branch'));
  $('continue-choice-append').addEventListener('click', () => pickContinueChoice('append'));
  $('continue-choice-replace').addEventListener('click', () => pickContinueChoice('replace'));
  $('continue-choice-cancel').addEventListener('click', () => $('continue-choice-dialog').close());
  $('continue-choice-dialog').addEventListener('click', event => { if (event.target === $('continue-choice-dialog')) $('continue-choice-dialog').close(); });
  $('continue-choice-dialog').addEventListener('close', () => {
    const trigger = continueChoiceTrigger; continueChoiceTrigger = null;
    trigger?.focus?.({ preventScroll: true });
  });
  // Changing the target keeps what the learner already typed.
  $('reader-edit-change-target').addEventListener('click', () => openContinueChoice($('reader-edit-change-target'), { goal: $('reader-goal').value, prompt: $('reader-prompt').value }));
  function startContinueFlow(trigger) {
    if (state.readerEditBusy) return;
    const chapters = pathChapters(readerStory());
    if (state.readerChapter < chapters.length - 1) openContinueChoice(trigger);
    else showEditPanel('continue', 'append');
  }
  $('continue-story').addEventListener('click', () => startContinueFlow($('continue-story')));
  $('reader-menu-continue').addEventListener('click', () => { closeReaderActions(); startContinueFlow($('reader-actions-toggle')); });
  $('reader-menu-rewrite').addEventListener('click', () => { closeReaderActions(); showEditPanel('rewrite'); });
  $('reader-edit-cancel').addEventListener('click', () => { if (!state.readerEditBusy) { $('reader-edit-panel').hidden = true; state.readerEditDraft = null; } });
  $('reader-edit-submit').addEventListener('click', async () => {
    if (state.readerEditBusy) return;
    if (state.checkpointBlocked || runtime.pipeline?.records.length) { if (runtime.pipeline?.records.length) showPendingRecovery(); else showStorageErrors(); return; }
    const prompt = $('reader-prompt').value.trim(), goal = $('reader-goal').value.trim();
    const story = readerStory(), chapters = pathChapters(story), chapter = chapters[state.readerChapter], version = activeVersion(chapter), mode = $('reader-edit-panel').dataset.mode;
    const continueMode = mode === 'continue' ? ($('reader-edit-panel').dataset.continueMode || 'append') : '';
    const path = selectedPath(story), entries = path.entries.map(entry => ({ ...entry })), rewriteIndex = state.readerChapter;
    const sourceVersion = mode === 'continue' ? (continueMode === 'append' ? activeVersion(chapters[chapters.length - 1]) : version) : version;
    const providerId = state.providerId, model = state.model, config = { providerId, model, reasoning: storyEffort(state), light: lightModelChoice(state), notesParts: noteParts(), parallelLimit: parallelLimitFor(state.concurrentRequests), noteDensity: state.noteDensity, progressive: true, retryBroken: state.retryBrokenReplies !== false, ...explanationField(state, story.language) }, memoryConfig = lightTaskConfig(state);
    const difficulty = $('reader-level').value, scope = $('reader-scope').value;
    const key = languageKey(story.language), locale = resolveLocale(story.language);
    if (!levelDefinition(key,difficulty)) { $('reader-edit-error').textContent=t('Choose a reading level for this generation.'); return; }
    if (ai.available === false || (Array.isArray(state.models) && !state.models.length && $('ai-setup')?.hidden === false)) { $('reader-edit-error').textContent=t('Open App² → Settings → AI and connect a provider, then return here.'); return; }
    if (!String(model || '').trim()) { $('reader-edit-error').textContent=t('No AI model is selected. Open Settings and choose an AI model before generating.'); return; }
    if (Array.isArray(state.models) && !state.models.some(item => item.id === model)) { $('reader-edit-error').textContent=t('The selected AI model is not available now. Open Settings and choose an available model.'); return; }
    const input = { topic: story.topic || '', practice: story.practice || (story.words || []).join(', '), language: LANGUAGES[key] || languageName(story.language), languageCode: locale, difficulty, framework: LEVELS[key].framework, levelDescription: guideFor(key, difficulty), readingSelfReport: readingDescription(key, difficulty), languageExpectations: state.languageExpectations[key] || '', scope, scopeDescription: scopeGuide(scope, locale, difficulty), learnerProfile: { ...profileSnapshot(story), readingStartingPoint: difficulty, readingSelfReport: readingDescription(key, difficulty) }, goal, prompt };
    const instructions = chapterInstructions(LANGUAGES[key] || languageName(story.language), difficulty, guideFor(key, difficulty), mode, locale);
    const memoryEntries = mode === 'continue' ? (continueMode === 'append' ? entries : entries.slice(0, rewriteIndex + 1)) : entries.slice(0, rewriteIndex);
    const target = {
      storyId: story.id, pathId: path.id, entries, chapterId: chapter.id, sourceVersionId: sourceVersion.id, index: rewriteIndex,
      ...(mode === 'continue' && continueMode !== 'append' ? { continueMode, baseEntries: memoryEntries } : {})
    };
    const copyOverride = typeof chapterLoadingCopy === 'function' ? chapterLoadingCopy(mode, target) : null;
    state.readerEditBusy = true; state.readerEditDraft = null;
    const busyPathList = $('path-list');
    if (busyPathList) {
      if (busyPathList.dataset) busyPathList.dataset.disabled = 'true';
      busyPathList.querySelectorAll?.('button').forEach(item => { item.disabled = true; });
    }
    const loading = createChapterLoading(mode, copyOverride);
    // The estimate is made now, while it can still count the story-context summaries this run will make.
    const estimate = estimateFor(operationPlan({ kind: mode, language: story.language, input: { scope }, config }, pendingSummaryCount(story, memoryEntries)));
    const request = state.activeChapterRequest = { storyId: story.id, loading, stopped:false, cancelledByUser:false, opened:false, clockId: `chapter-request-${Date.now()}`, timings: [], estimate };
    config.signal=request; memoryConfig.signal=request;
    const provisional = { id: request.clockId, kind: mode, language: story.language, stage: storyContextReady(story, memoryEntries) && !runtime.backgroundRun ? 'plan' : 'context', target };
    if (hasStoryContext(provisional)) { loading.querySelector('strong').textContent = t('Preparing story context…'); paintChapterProgress(request, provisional); }
    const formWasInView = typeof elementInView === 'function' && elementInView($('reader-edit-panel'), true);
    $('reader-edit-panel').hidden = true;
    renderChapterRequest();
    if (formWasInView) {
      const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      $('reader-chapter-status').scrollIntoView?.({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    }
    setReaderGeneration({ storyId: story.id, phase: 'working', message: hasStoryContext(provisional) ? progressSummary(provisional).text : mode === 'continue' ? t('Preparing next chapter…') : t('Preparing rewrite…') });
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => renderReaderGeneration());
    $('reader-edit-cancel').disabled = true; $('reader-prompt').disabled = true; $('reader-goal').disabled = true; $('reader-level').disabled = true; setScopeDisabled($('reader-scope'), true);
    const button = $('reader-edit-submit'); button.disabled = true; button.textContent = t('Working…'); $('reader-edit-error').textContent = '';
    try {
      await settleBackgroundContext(story.id, memoryEntries);
      persistReaderStory(story);
      await releaseSavedInference();
      // Summary preparation and every generation stage share one session; readerAi joins it and never ends it.
      const op = await aiSession.run(async () => {
        input.storyMemory = await prepareStoryMemory(story, memoryEntries, loading, memoryConfig, loading.requestHost);
        if (request.cancelledByUser) throw Object.assign(new Error('Generation cancelled.'), {code:'generation_cancelled'});
        const priorEntry = mode === 'continue' ? memoryEntries[memoryEntries.length - 1] : entries[rewriteIndex - 1];
        const priorVersion = priorEntry ? normalizeChapters(story).find(c => c.id === priorEntry.chapterId).versions.find(v => v.id === priorEntry.versionId) : null;
        input.recentProse = priorVersion ? recentProse(priorVersion.story) : '';
        if (mode === 'rewrite') input.currentChapter = { title: sourceVersion.title, story: sourceVersion.story };
        const proseStageMessage = mode === 'continue' ? t('Writing the next chapter…') : t('Rewriting this chapter…');
        if (runtime.readerGeneration) { runtime.readerGeneration.message = proseStageMessage; renderReaderGeneration(); }
        loading.querySelector('strong').textContent = proseStageMessage;
        return runContentOperation({kind:mode,language:locale,input,instructions,config,timings:request.timings,target});
      });
      showOperationResult(op);
    } catch (error) {
      try { await releaseInvalidReaderResponse(); } catch {}
      // A deliberate cancel clears the status instead of reporting a failure.
      if (runtime.readerGeneration?.storyId === story.id) setReaderGeneration(error.code === 'generation_cancelled' || request.cancelledByUser ? null : { ...runtime.readerGeneration, phase: 'error', message: runtime.pipeline?.records[0]?.discardRequested ? discardFailureMessage(runtime.pipeline.records[0]) : t('Generation stopped.') });
      if ((error.code === 'generation_cancelled' || request.cancelledByUser) && !runtime.pipeline?.records.length) toast(t('Generation cancelled'));
      else if (error.code !== 'generation_cancelled' && !request.cancelledByUser) notifyStopped(mode);
      const message = error.code === 'generation_cancelled' || request.cancelledByUser ? '' : runtime.pipeline?.records.length ? '' : localize(`${failureInfo(error, 'context').message} Submit again to retry.`);
      state.readerEditDraft = { storyId: story.id, pathId: path.id, chapterId: chapter.id, mode, continueMode, goal, prompt, difficulty, scope, error: message };
      if (state.readerId === story.id) {
        state.readerChapter = chapters.indexOf(chapter); updateReader();
        if (typeof showEditPanel === 'function') showEditPanel(mode, continueMode || 'append', { goal, prompt });
        else { $('reader-edit-panel').hidden = false; $('reader-edit-panel').dataset.mode = mode; $('reader-edit-panel').dataset.continueMode = continueMode; }
        $('reader-prompt').value = prompt; $('reader-goal').value = goal;
        if ($('reader-level')) $('reader-level').value = difficulty;
        $('reader-edit-error').textContent = localize(message); renderPendingReaderResult();
      }
    }
    finally {
      const idlePathList = $('path-list');
      if (idlePathList) {
        if (idlePathList.dataset) idlePathList.dataset.disabled = '';
        idlePathList.querySelectorAll?.('button').forEach(item => { item.disabled = false; });
      }
      loading.remove(); state.activeChapterRequest = null; renderChapterRequest();
      state.readerEditBusy = false; $('reader-edit-cancel').disabled = false; $('reader-prompt').disabled = false; $('reader-goal').disabled = false;
      $('reader-level').disabled = false; setScopeDisabled($('reader-scope'), false); button.disabled = false;
      if (typeof showEditPanel !== 'function' || $('reader-edit-panel').hidden) { button.classList?.remove?.('is-danger'); button.textContent = mode === 'continue' ? t('Continue') : t('Rewrite'); }
      renderCheckpointRecovery();
    }

  });
  return {
    showEditPanel
  };
}
