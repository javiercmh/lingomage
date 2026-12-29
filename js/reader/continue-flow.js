// Reader → Continue and Rewrite: the continue choice (parallel, add, replace), the request sheet and running the request.
// The code is the former app.js section, moved verbatim; app.js calls createContinueFlow where it used to be.
import { storyContext } from './story-context.js';
import { connectionError, modelUsable } from '../core/connection.js';
import { explanationField, localize, t } from '../core/i18n.js';
import { ai } from '../bridge.js';
import { chapterInstructions, patternsBefore, plannedWordsBefore, scopeGuide, storylineBefore } from '../generation/prompts.js';
import { chapterLoadingCopy, hasStoryContext, progressSummary } from '../generation/generation-progress.js';
import { discardFailureMessage, failureInfo, REFUSED_MESSAGE, stoppedStatus, UNREACHABLE_MESSAGE } from '../generation/generation-errors.js';
import { lightModelChoice, lightTaskConfig } from '../core/light-model.js';
import { storyEffort } from '../core/model-suggestions.js';
import { parallelLimitFor } from '../generation/generation-pipeline.js';
import { chapterRequest, pathLabel, withoutStoryIdea } from '../core/story-model.js';
import { languageKey, languageName, resolveLocale } from '../core/locales.js';

export function createContinueFlow({
  $, ensureReaderOpen, activeVersion, aiSession, closeReaderActions, createChapterLoading, elementInView, estimateFor,
  fillLevelOptions, fillScopeOptions, guideFor, LANGUAGES, levelDefinition, LEVELS, normalizeChapters,
  noteParts, notifyStopped, operationPlan, paintChapterProgress, pathChapters, pendingSummaryCount,
  persistReaderStory, prepareStoryMemory, profileSnapshot, readerStory, readingDescription, recentProse,
  releaseInvalidReaderResponse, releaseSavedInference, renderChapterRequest, renderCheckpointRecovery,
  renderPendingReaderResult, renderReaderGeneration, runContentOperation, runtime, selectedPath,
  setReaderGeneration, setScopeDisabled, settleBackgroundContext, showBlockingRecovery, showOperationResult, showPendingRecovery,
  showStorageErrors, state, storyContextReady, toast, updateReader
}) {
  function continueTargetSummary(story, path, k, N, continueMode) {
    const range = k + 1 === N ? localize(`Chapter ${N}`) : localize(`Chapters ${k + 1}–${N}`);
    if (continueMode === 'branch') return { text: localize(`Parallel Chapter ${k + 1} · new storyline after Chapter ${k}`), submit: localize(`Write parallel Chapter ${k + 1}`), danger: false };
    if (continueMode === 'replace') return { text: localize(`Replaces ${range} after Chapter ${k} on this storyline once saved; other storylines stay intact.`), submit: localize(`Replace ${range}`), danger: true };
    return { text: localize(`Chapter ${N + 1} · after Chapter ${N} on this storyline`), submit: localize(`Write Chapter ${N + 1}`), danger: false };
  }
  const dialog = $('reader-edit-dialog');
  // What the sheet was opened for and with, so closing it can tell whether the learner changed anything.
  let opened = null;
  const fieldValues = () => ({ prompt: $('reader-prompt').value, difficulty: $('reader-level').value, scope: $('reader-scope').value });
  function paintOptionsSummary() {
    const level = $('reader-level').value;
    $('reader-edit-options-summary').textContent = level ? `${level} · ${$('reader-scope').value === 'chapter' ? t('Chapter') : t('Scene')}` : t('Choose a reading level');
  }
  // The scope buttons handle the event first; this runs as it bubbles.
  $('reader-level').addEventListener('change', paintOptionsSummary);
  for (const type of ['click', 'keydown']) $('reader-scope-group').addEventListener(type, paintOptionsSummary);
  // Closing without submitting keeps a changed request for the same chapter until it is sent or the story changes.
  function keepDraft() {
    if (!opened) return;
    const values = fieldValues(), draft = state.readerEditDraft;
    const same = draft && ['storyId', 'pathId', 'chapterId', 'mode'].every(key => draft[key] === opened.target[key]);
    const changed = Object.keys(values).some(key => values[key] !== opened.values[key]);
    if (same || changed) state.readerEditDraft = { ...opened.target, continueMode: dialog.dataset.continueMode, ...values, error: same ? draft.error : '', dismissed: true };
    opened = null;
  }
  dialog.addEventListener('cancel', keepDraft); // Escape and Android Back
  $('reader-edit-close').addEventListener('click', () => { keepDraft(); dialog.close(); });
  dialog.addEventListener('click', event => { if (event.target === dialog) { keepDraft(); dialog.close(); } });
  // Opens the sheet of a failed request again, from the status bar or when its story is reopened.
  function restoreEditDraft() {
    const draft = state.readerEditDraft, story = readerStory();
    if (!draft || !story || draft.storyId !== story.id || dialog.open) return false;
    if (selectedPath(story).id !== draft.pathId) return false;
    const index = pathChapters(story).findIndex(chapter => chapter.id === draft.chapterId);
    if (index < 0) return false;
    if (index !== state.readerChapter) { state.readerChapter = index; updateReader(); }
    showEditPanel(draft.mode, draft.continueMode || 'append', draft);
    return true;
  }
  // The sheet of a discarded request, filled from what it saved.
  async function editChapterRequest(op) {
    const { storyId, pathId, chapterId, index, continueMode } = op.target || {};
    const story = state.stories.find(item => item.id === storyId); if (!story) return;
    await ensureReaderOpen(story);
    if (story.paths?.some(path => path.id === pathId)) story.activePathId = pathId;
    const { prompt, topic, difficulty, scope } = op.input;
    state.readerEditDraft = { storyId, pathId, chapterId, mode: op.kind, continueMode: op.kind === 'continue' ? continueMode || 'append' : '',
      prompt: prompt || (op.kind === 'rewrite' && index === 0 ? topic : '') || '', difficulty, scope, error: '', dismissed: true };
    updateReader();
    restoreEditDraft();
  }
  // The main button is disabled while another request is unfinished; its own notice is behind the sheet.
  function blockedReason() {
    if (!runtime.pipeline?.records?.length) return '';
    return runtime.pipeline.busy ? t('Another AI request is still running. Wait for it to finish.') : t('An unfinished generation needs attention');
  }
  // prefill ({prompt}, and difficulty, scope and error when known) comes from the chapter brief, a changed
  // target or a failed request; without one, a request the learner closed earlier comes back. Otherwise
  // Rewrite starts from that chapter's request (the story idea for a first chapter without one).
  function showEditPanel(mode, continueMode = 'append', prefill = null) {
    if (state.readerEditBusy) return;
    const story = readerStory(), chapters = pathChapters(story), version = activeVersion(), key = languageKey(story.language);
    const editTarget = { storyId: story.id, pathId: selectedPath(story).id, chapterId: chapters[state.readerChapter].id, mode }, kept = state.readerEditDraft;
    if (!prefill && kept && Object.keys(editTarget).every(field => kept[field] === editTarget[field])) prefill = { ...kept, error: '' };
    fillLevelOptions($('reader-level'), key, prefill?.difficulty || version.difficulty || story.difficulty);
    $('reader-level-description').textContent = t(readingDescription(key, $('reader-level').value)) || t('Choose a reading level for the new version.');
    fillScopeOptions($('reader-scope'), prefill?.scope || version.scope || story.scope);
    $('reader-edit-error').textContent = localize(prefill?.error || '') || blockedReason();
    $('reader-prompt').value = prefill ? prefill.prompt : mode === 'rewrite' ? chapterRequest(story, version, state.readerChapter) : '';
    dialog.dataset.mode = mode;
    const resolvedMode = mode === 'continue' ? (continueMode || 'append') : '';
    dialog.dataset.continueMode = resolvedMode;
    const k = state.readerChapter + 1, N = chapters.length, earlier = mode === 'continue' && k < N;
    const targetRow = $('reader-edit-target'), submit = $('reader-edit-submit');
    $('reader-edit-title').textContent = mode === 'continue' ? t('New chapter') : t('Rewrite chapter');
    $('reader-edit-subtitle').textContent = localize(mode === 'rewrite' ? `Chapter ${k}` : `Reading Chapter ${k} of ${N}`);
    if (mode === 'continue') {
      const info = continueTargetSummary(story, selectedPath(story), k, N, resolvedMode);
      if (!earlier) $('reader-edit-subtitle').textContent = info.text;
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
    paintOptionsSummary(); $('reader-edit-options').open = !$('reader-level').value;
    opened = { target: editTarget, values: opened?.values || fieldValues() };
    // Focus starts on the heading, so the whole sheet shows before a keyboard covers half of it.
    if (!dialog.open) { opened.values = fieldValues(); dialog.showModal(); $('reader-edit-title').focus(); }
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
  $('reader-edit-change-target').addEventListener('click', () => openContinueChoice($('reader-edit-change-target'), fieldValues()));
  function startContinueFlow(trigger) {
    if (state.readerEditBusy || showBlockingRecovery()) return;
    const chapters = pathChapters(readerStory());
    if (state.readerChapter < chapters.length - 1) openContinueChoice(trigger);
    else showEditPanel('continue', 'append');
  }
  $('continue-story').addEventListener('click', () => startContinueFlow($('continue-story')));
  $('reader-menu-continue').addEventListener('click', () => { closeReaderActions(true); startContinueFlow($('reader-actions-toggle')); });
  $('reader-menu-rewrite').addEventListener('click', () => { closeReaderActions(true); if (!showBlockingRecovery()) showEditPanel('rewrite'); });
  $('reader-edit-submit').addEventListener('click', async () => {
    if (state.readerEditBusy) return;
    if (state.checkpointBlocked || runtime.pipeline?.records.length) { keepDraft(); dialog.close(); if (runtime.pipeline?.records.length) showPendingRecovery(); else showStorageErrors(); return; }
    // A chapter waits for the reader tools: it changes the story they are writing into.
    if (state.readerHelpBusy) { $('reader-edit-error').textContent = t('Another AI request is still running. Wait for it to finish.'); return; }
    const prompt = $('reader-prompt').value.trim();
    const story = readerStory(), chapters = pathChapters(story), chapter = chapters[state.readerChapter], version = activeVersion(chapter), mode = dialog.dataset.mode;
    // The story idea that Rewrite of a first chapter starts with is sent once, as `topic`; the box keeps it if the request fails.
    const requestPrompt = mode === 'rewrite' && state.readerChapter === 0 ? withoutStoryIdea(story, prompt) : prompt;
    const continueMode = mode === 'continue' ? (dialog.dataset.continueMode || 'append') : '';
    const path = selectedPath(story), entries = path.entries.map(entry => ({ ...entry })), rewriteIndex = state.readerChapter;
    const sourceVersion = mode === 'continue' ? (continueMode === 'append' ? activeVersion(chapters[chapters.length - 1]) : version) : version;
    const providerId = state.providerId, model = state.model, config = { providerId, model, reasoning: storyEffort(state), light: lightModelChoice(state), notesParts: noteParts(), parallelLimit: parallelLimitFor(state.concurrentRequests), noteDensity: state.noteDensity, progressive: true, retryBroken: state.retryBrokenReplies !== false, ...explanationField(state, story.language) }, memoryConfig = lightTaskConfig(state);
    const difficulty = $('reader-level').value, scope = $('reader-scope').value;
    const key = languageKey(story.language), locale = resolveLocale(story.language);
    if (!levelDefinition(key,difficulty)) { $('reader-edit-options').open = true; $('reader-edit-error').textContent=t('Choose a reading level for this generation.'); return; }
    if (ai.available === false || (Array.isArray(state.models) && !state.models.length && $('ai-setup')?.hidden === false)) { $('reader-edit-error').textContent=t(ai.hostSettings ? 'Connect an AI service in Settings.' : 'Open App² → Settings → AI and connect an AI service, then return here.'); return; }
    if (!String(model || '').trim()) { $('reader-edit-error').textContent=t('No AI model is selected. Open Settings and choose an AI model before generating.'); return; }
    if (Array.isArray(state.models) && !modelUsable(state, model)) { $('reader-edit-error').textContent=t('The selected AI model is not available now. Open Settings and choose an available model.'); return; }
    const input = { topic: story.topic || '', practice: story.practice || (story.words || []).join(', '), language: LANGUAGES[key] || languageName(story.language), languageCode: locale, difficulty, framework: LEVELS[key].framework, levelDescription: guideFor(key, difficulty), readingSelfReport: readingDescription(key, difficulty), languageExpectations: state.languageExpectations[key] || '', scope, scopeDescription: scopeGuide(scope, locale, difficulty), learnerProfile: { ...profileSnapshot(story), readingStartingPoint: difficulty, readingSelfReport: readingDescription(key, difficulty) }, prompt: requestPrompt };
    const instructions = chapterInstructions(LANGUAGES[key] || languageName(story.language), difficulty, guideFor(key, difficulty), mode, locale);
    const memoryEntries = mode === 'continue' ? (continueMode === 'append' ? entries : entries.slice(0, rewriteIndex + 1)) : entries.slice(0, rewriteIndex);
    const plannedBefore = plannedWordsBefore(normalizeChapters(story), memoryEntries), storyline = storylineBefore(normalizeChapters(story), memoryEntries);
    const earlierPatterns = mode === 'continue' ? patternsBefore(normalizeChapters(story), memoryEntries) : []; // a rewrite keeps its chapter’s events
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
    const continueInView = typeof elementInView === 'function' && elementInView($('reader-continue-row'), true);
    opened = null; dialog.close();
    renderChapterRequest();
    if (continueInView) {
      const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      $('reader-chapter-status').scrollIntoView?.({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    }
    setReaderGeneration({ storyId: story.id, phase: 'working', message: hasStoryContext(provisional) ? progressSummary(provisional).text : mode === 'continue' ? t('Preparing next chapter…') : t('Preparing rewrite…') });
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => renderReaderGeneration());
    $('reader-prompt').disabled = true; $('reader-level').disabled = true; setScopeDisabled($('reader-scope'), true);
    const button = $('reader-edit-submit'); button.disabled = true; $('reader-edit-error').textContent = '';
    let failed = false;
    try {
      await settleBackgroundContext(story.id, memoryEntries);
      persistReaderStory(story);
      await releaseSavedInference();
      // Summary preparation and every generation stage share one session; readerAi joins it and never ends it.
      const op = await aiSession.run(async () => {
        // With summaries still to write, the request is saved first and they become its first step.
        const needsContext = !storyContextReady(story, memoryEntries);
        if (!needsContext) Object.assign(input, await storyContext({ normalizeChapters, prepareStoryMemory, recentProse }, story, mode, target, loading, memoryConfig, loading.requestHost));
        if (request.cancelledByUser) throw Object.assign(new Error('Generation cancelled.'), {code:'generation_cancelled'});
        const proseStageMessage = needsContext ? t('Preparing story context…') : mode === 'continue' ? t('Writing the next chapter…') : t('Rewriting this chapter…');
        if (runtime.readerGeneration) { runtime.readerGeneration.message = proseStageMessage; renderReaderGeneration(); }
        loading.querySelector('strong').textContent = proseStageMessage;
        const { signal, ...memory } = memoryConfig;
        return runContentOperation({kind:mode,language:locale,input,instructions,config:needsContext ? {...config,memory} : config,timings:request.timings,target,...(plannedBefore.length ? {plannedBefore} : {}),...(storyline ? {storyline} : {}),...(earlierPatterns.length ? {earlierPatterns} : {}),...(needsContext ? {needsContext:true} : {})});
      });
      showOperationResult(op);
    } catch (error) {
      try { await releaseInvalidReaderResponse(); } catch {}
      // A deliberate cancel clears the status instead of reporting a failure.
      const readyKept = runtime.readyKept; runtime.readyKept = false; // only the notes were cancelled; the ready card stays
      if (!readyKept && runtime.readerGeneration?.storyId === story.id) setReaderGeneration(error.code === 'generation_cancelled' || request.cancelledByUser ? null : { ...runtime.readerGeneration, ...(runtime.pipeline?.records[0]?.discardRequested ? { phase: 'error', message: discardFailureMessage(runtime.pipeline.records[0]) } : stoppedStatus(error, t('Generation stopped.'))) });
      if ((error.code === 'generation_cancelled' || request.cancelledByUser) && !runtime.pipeline?.records.length) { if (!readyKept) toast(t('Generation cancelled')); }
      else if (error.code !== 'generation_cancelled' && !request.cancelledByUser) notifyStopped(mode, error);
      const message = error.code === 'generation_cancelled' || request.cancelledByUser ? '' : runtime.pipeline?.records.length ? '' : error.code === 'refused' ? t(REFUSED_MESSAGE) : connectionError(error) ? localize(UNREACHABLE_MESSAGE) : localize(`${failureInfo(error, 'context').message} Submit again to retry.`);
      state.readerEditDraft = { storyId: story.id, pathId: path.id, chapterId: chapter.id, mode, continueMode, prompt, difficulty, scope, error: message, dismissed: !message };
      if (state.readerId === story.id) {
        state.readerChapter = chapters.indexOf(chapter); updateReader();
        renderPendingReaderResult();
        // Only a failure without its own recovery panel reopens the sheet, and never over another dialog; the status
        // bar opens it otherwise.
        failed = Boolean(message);
      }
    }
    finally {
      const idlePathList = $('path-list');
      if (idlePathList) {
        if (idlePathList.dataset) idlePathList.dataset.disabled = '';
        idlePathList.querySelectorAll?.('button').forEach(item => { item.disabled = false; });
      }
      loading.remove(); state.activeChapterRequest = null; renderChapterRequest();
      state.readerEditBusy = false; $('reader-prompt').disabled = false;
      $('reader-level').disabled = false; setScopeDisabled($('reader-scope'), false); button.disabled = false;
      renderCheckpointRecovery();
      if (failed && $('reader-dialog').open && !document.querySelector('dialog[open]:not(#reader-dialog)')) restoreEditDraft();
    }

  });
  return {
    editChapterRequest, restoreEditDraft, showEditPanel
  };
}
