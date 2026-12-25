// Reader ⋮ → Rebuild story memory and Rebuild vocabulary notes (PED-002): their dialogs, runs and recovery.
// The code is the former app.js section, moved verbatim; app.js calls createStoryRebuild where it used to be.
import { modelUsable } from '../core/connection.js';
import { explanationField, localize, t } from '../core/i18n.js';
import { ai } from '../bridge.js';
import { appendFailureDetails, discardFailureMessage, failureInfo, REFUSED_RETRY_MESSAGE } from '../generation/generation-errors.js';
import { beginMemoryRebuild, finishMemoryRebuild } from '../generation/story-memory.js';
import { lightModelChoice, lightTaskConfig } from '../core/light-model.js';
import { storyEffort } from '../core/model-suggestions.js';
import { parallelLimitFor } from '../generation/generation-pipeline.js';
import { languageKey, languageName, resolveLocale } from '../core/locales.js';
import { chapterGoal } from '../core/story-model.js';
import { MAX_NOTE_PARTS, noteTargetUnits } from '../generation/learning-validation.js';

export function createStoryRebuild({
  $, activeVersion, aiSession, closeReaderActions, createHelpLoading, guideFor, LANGUAGES, LEVELS,
  normalizeChapters, noteParts, pathChapters, pendingDeletionBlocked, persistReaderStory, prepareStoryMemory,
  profileSnapshot, readerStory, readingDescription, rebuildPathLabel, releaseInvalidReaderResponse,
  releaseSavedInference, renderChapterRequest, renderCheckpointRecovery, renderReaderActions,
  renderReaderGeneration, revealRecovery, runContentOperation, runtime, showBlockingRecovery, selectedPath, setReaderGeneration,
  showOperationResult, showPendingRecovery, showStorageErrors, state, stopBackgroundContext, toast,
  workspaceStorage
}) {
  let memoryRebuildStory = null;
  function renderMemoryRebuild() {
    const story = readerStory(), panel = $('reader-memory-recovery');
    panel.hidden = !story?.memoryRebuild || state.readerEditBusy;
    panel.replaceChildren();
    if (panel.hidden) return;
    const title = document.createElement('h3'); title.textContent = t('Story memory rebuild unfinished');
    const text = document.createElement('p'); text.textContent = t('Your chapters are unchanged. Saved summary steps will be reused when you resume. Rebuilding uses AI and may still fail validation.');
    const button = document.createElement('button'); button.type = 'button'; button.className = 'secondary-btn'; button.textContent = t('Resume memory rebuild');
    button.disabled = pendingDeletionBlocked() && !(runtime.pipeline?.records.length && !runtime.pipeline.busy) || state.storageBlocked;
    button.addEventListener('click', () => { if (!showBlockingRecovery()) return runMemoryRebuild(story); });
    panel.append(title, text, button);
    if (state.memoryRebuildFailure?.storyId === story.id) appendFailureDetails(panel, state.memoryRebuildFailure.failure);
  }
  $('reader-rebuild-memory').addEventListener('click', () => {
    if (runtime.pipeline?.records.length) closeReaderActions();
    if (showBlockingRecovery()) return;
    if (pendingDeletionBlocked() || state.storageBlocked) return;
    memoryRebuildStory = readerStory();
    if (!memoryRebuildStory) return;
    closeReaderActions();
    const rebuild = memoryRebuildStory.memoryRebuild;
    $('memory-rebuild-title').textContent = rebuild ? t('Resume story memory rebuild?') : t('Rebuild story memory?');
    $('memory-rebuild-description').textContent = t('Story: {title}. Storyline: {path}. All chapters on this storyline will be summarized with {model}.', { title: memoryRebuildStory.title, path: rebuildPathLabel(memoryRebuildStory, rebuild), model: lightTaskConfig(state).model });
    $('memory-rebuild-effect').textContent = rebuild
      ? t('This uses AI to finish rebuilding story context. Completed summaries will be reused. Your chapters, storylines, vocabulary notes and explanations stay as they are.')
      : t('This uses AI to recreate summaries, characters, events and story context from saved chapters. Your chapters, storylines, vocabulary notes and explanations stay as they are. Saved summaries for this story will be cleared; other storylines prepare their context when needed.');
    $('memory-rebuild-submit').textContent = rebuild ? t('Resume') : t('Rebuild');
    $('memory-rebuild-error').textContent = '';
    $('memory-rebuild-dialog').showModal(); $('memory-rebuild-cancel').focus();
  });
  $('memory-rebuild-cancel').addEventListener('click', () => $('memory-rebuild-dialog').close());
  $('memory-rebuild-dialog').addEventListener('close', () => $('reader-actions-toggle').focus({ preventScroll: true }));
  $('memory-rebuild-submit').addEventListener('click', () => runMemoryRebuild(memoryRebuildStory));

  // Reader ⋮ → Rebuild vocabulary notes: a "notes" operation on the viewed chapter version (PED-002). It uses the
  // current Settings → Vocabulary notes amount and the notes model, keeps Define notes, and recovers like any
  // other saved generation.
  const DENSITY_NAMES = { fewer: t('Fewer'), standard: t('Standard'), more: t('More') };
  let notesRebuildTarget = null;
  $('reader-rebuild-notes').addEventListener('click', () => {
    if (runtime.pipeline?.records.length) closeReaderActions();
    if (showBlockingRecovery()) return;
    if (pendingDeletionBlocked() || state.storageBlocked) return;
    const story = readerStory(), chapter = story && pathChapters(story)[state.readerChapter], version = chapter && activeVersion(chapter);
    if (!version) return;
    closeReaderActions();
    notesRebuildTarget = { storyId: story.id, chapterId: chapter.id, versionId: version.id, index: state.readerChapter };
    const kept = (version.glossary || []).filter(note => note.addedBy === 'learner').length;
    $('notes-rebuild-description').textContent = `${t('Chapter {n} gets new notes ({amount}).', { n: state.readerChapter + 1, amount: DENSITY_NAMES[state.noteDensity] || t('Standard') })}${kept ? ` ${t('Your Define notes stay.')}` : ''}`;
    $('notes-rebuild-error').textContent = '';
    $('notes-rebuild-dialog').showModal(); $('notes-rebuild-cancel').focus();
  });
  $('notes-rebuild-cancel').addEventListener('click', () => $('notes-rebuild-dialog').close());
  $('notes-rebuild-dialog').addEventListener('close', () => { if (!state.readerEditBusy) $('reader-actions-toggle').focus({ preventScroll: true }); });
  $('notes-rebuild-submit').addEventListener('click', () => runNotesRebuild(notesRebuildTarget));
  // Imported text (js/screens/text-import.js) has no notes: version.notesNeeded is set until the learner adds them, so
  // no request is made for chapters that may never be read.
  function viewedVersion() {
    const story = readerStory(), chapter = story && pathChapters(story)[state.readerChapter], version = chapter && activeVersion(chapter, story);
    return version ? { story, chapter, version } : null;
  }
  function renderChapterNotes() {
    const panel = $('reader-notes-needed'), viewed = viewedVersion(), op = runtime.pipeline?.records[0];
    panel.hidden = !viewed?.version.notesNeeded || op?.target?.versionId === viewed.version.id;
    if (panel.hidden) return;
    // An idle unfinished generation leaves the button tappable: tapping it shows where that one is.
    const unfinished = Boolean(op && !runtime.pipeline.busy);
    const waiting = Boolean(pendingDeletionBlocked() && !unfinished || state.storageBlocked);
    $('reader-notes-add').disabled = waiting;
    // Japanese imports get their furigana in the same run.
    const japanese = languageKey(viewed.story.language) === 'ja';
    $('reader-notes-add').textContent = japanese ? t('✦ Add notes and furigana') : t('✦ Add vocabulary notes');
    $('reader-notes-text').hidden = !waiting;
    $('reader-notes-text').textContent = waiting ? t('Another AI request is still running. Wait for it to finish.') : '';
  }
  function chapterTarget({ story, chapter, version }) { return { storyId: story.id, chapterId: chapter.id, versionId: version.id, index: state.readerChapter }; }
  $('reader-notes-add').addEventListener('click', () => { const viewed = viewedVersion(); if (viewed && !showBlockingRecovery()) runNotesRebuild(chapterTarget(viewed), { report: toast }); });
  async function runNotesRebuild(target, { report = null } = {}) {
    const story = state.stories.find(item => item.id === target?.storyId);
    const chapter = story && normalizeChapters(story).find(item => item.id === target.chapterId), version = chapter?.versions.find(item => item.id === target.versionId);
    if (!version) { $('notes-rebuild-dialog').close(); return; }
    if (state.checkpointBlocked || runtime.pipeline?.records.length) { $('notes-rebuild-dialog').close(); if (runtime.pipeline?.records.length) showPendingRecovery(); else showStorageErrors(); return; }
    const fail = message => { if (report) report(localize(message)); else $('notes-rebuild-error').textContent = localize(message); };
    if (pendingDeletionBlocked() || state.readerEditBusy || state.readerHelpBusy) { fail(t('Another AI request is still running. Wait for it to finish.')); return; }
    if (ai.available === false) { fail(t(ai.hostSettings ? 'Connect an AI service in Settings.' : 'Open App² → Settings → AI and connect an AI service, then return here.')); return; }
    if (!String(state.model || '').trim()) { fail(t('No AI model is selected. Open Settings and choose an AI model first.')); return; }
    if (Array.isArray(state.models) && !modelUsable(state, state.model)) { fail(t('The selected AI model is not available now. Open Settings and choose an available model.')); return; }
    const difficulty = version.difficulty || story.difficulty, key = languageKey(story.language), locale = resolveLocale(story.language);
    const input = { topic: story.topic || '', goal: chapterGoal(story, version), practice: story.practice || (story.words || []).join(', '), language: LANGUAGES[key] || languageName(story.language), languageCode: locale, difficulty, framework: LEVELS[key].framework, levelDescription: guideFor(key, difficulty), readingSelfReport: readingDescription(key, difficulty), languageExpectations: state.languageExpectations[key] || '', learnerProfile: version.learnerContext || { ...profileSnapshot(story), readingStartingPoint: difficulty, readingSelfReport: readingDescription(key, difficulty) } };
    const config = { providerId: state.providerId, model: state.model, reasoning: storyEffort(state), light: lightModelChoice(state), notesParts: noteParts(), parallelLimit: parallelLimitFor(state.concurrentRequests), noteDensity: state.noteDensity, retryBroken: state.retryBrokenReplies !== false, ...explanationField(state, story.language) };
    const imported = version.asWritten === true, first = imported && Boolean(version.notesNeeded);
    // A long imported chapter gets more parts, so each stays as small as in a generated chapter.
    if (imported) Object.assign(config, { progressive: true, notesParts: noteParts() > 1 ? Math.max(MAX_NOTE_PARTS, Math.ceil(version.story.length / noteTargetUnits(story.language))) : 1 });
    $('notes-rebuild-dialog').close();
    state.readerEditBusy = true; renderReaderActions();
    setReaderGeneration({ storyId: story.id, phase: 'working', message: first ? (key === 'ja' ? t('Adding vocabulary notes and furigana…') : t('Adding vocabulary notes…')) : t('Rebuilding vocabulary notes…') });
    try {
      if (runtime.backgroundRun) await stopBackgroundContext();
      persistReaderStory(story);
      await releaseSavedInference();
      const op = await runContentOperation({ kind: 'notes', language: story.language, input, plan: version.languagePlan || null, prose: { title: version.title, story: version.story }, config, ...(imported ? { asWritten: true } : {}), ...(first ? { withReadings: true } : {}), target: { storyId: story.id, chapterId: chapter.id, versionId: version.id, index: target.index, ...(first ? { firstNotes: true } : {}) } });
      showOperationResult(op);
    } catch (error) {
      try { await releaseInvalidReaderResponse(); } catch {}
      const cancelled = error.code === 'generation_cancelled';
      if (runtime.readerGeneration?.storyId === story.id) setReaderGeneration(cancelled ? null : { ...runtime.readerGeneration, phase: 'error', message: runtime.pipeline?.records[0]?.discardRequested ? discardFailureMessage(runtime.pipeline.records[0]) : t('Vocabulary notes stopped.') });
      if (cancelled && !runtime.pipeline?.records.length) toast(t('Generation cancelled'));
      else if (runtime.pipeline?.records.length) { renderCheckpointRecovery(); revealRecovery(runtime.pipeline.records[0]); }
      else toast(error.code === 'refused' ? t(REFUSED_RETRY_MESSAGE) : failureInfo(error, 'notes').message);
    } finally { state.readerEditBusy = false; renderReaderActions(); renderCheckpointRecovery(); renderChapterNotes(); }
  }
  async function runMemoryRebuild(story) {
    if (!story || pendingDeletionBlocked() || state.storageBlocked) return;
    state.readerEditBusy = true; $('memory-rebuild-submit').disabled = true;
    state.memoryRebuildFailure = null;
    const loading = createHelpLoading('continue');
    loading.querySelector('strong').textContent = t('Rebuilding story memory…');
    const request = state.activeChapterRequest = { storyId: story.id, loading, stopped: false, cancelledByUser: false };
    const config = { ...lightTaskConfig(state), signal: request };
    try {
      await stopBackgroundContext();
      await releaseSavedInference();
      // Check configuration before discarding the old cache.
      workspaceStorage.assertWritable();
      if (!ai.available) throw new Error(ai.hostSettings ? 'Connect an AI service in Settings.' : 'Connect an AI service in App² Settings → AI first.');
      if (!modelUsable(state, config.model)) throw new Error(String(config.model || '').trim() ? 'The selected AI model is not available now. Open Settings and choose an available model.' : 'No AI model is selected. Open Settings and choose an AI model first.');
      if (request.cancelledByUser) throw new Error('Request cancelled.');
      const rebuild = beginMemoryRebuild(story, selectedPath(story), persistReaderStory);
      $('memory-rebuild-dialog').close();
      renderMemoryRebuild(); renderChapterRequest(); renderReaderActions();
      setReaderGeneration({ storyId: story.id, phase: 'working', message: t('Rebuilding story memory…') });
      await aiSession.run(() => prepareStoryMemory(story, rebuild.entries, loading, config));
      if (request.cancelledByUser) throw new Error('Request cancelled.');
      finishMemoryRebuild(story, persistReaderStory);
      setReaderGeneration(null); toast(t('Story memory rebuilt'));
    } catch (error) {
      try { await releaseInvalidReaderResponse(); } catch {}
      // Host text is shown only in its bounded, redacted form.
      const failure = failureInfo(error, 'context', 'request');
      if (failure.category === 'refused') failure.message = t(REFUSED_RETRY_MESSAGE);
      const waiting = failure.category === 'connection';
      if (waiting) failure.message = t('The AI service could not be reached. Resume the rebuild to try again.');
      state.memoryRebuildFailure = { storyId: story.id, failure };
      if ($('memory-rebuild-dialog').open) $('memory-rebuild-error').textContent = localize(failure.message);
      else {
        setReaderGeneration(state.pendingReaderResult || state.pendingReaderRequestId
          ? { storyId: story.id, phase: 'cleanup', message: failure.message }
          : request.cancelledByUser ? null : { storyId: story.id, phase: 'error', message: t('Story memory rebuild stopped.') });
        if (!request.cancelledByUser) toast(waiting ? failure.message : localize(`${failure.message} Resume memory rebuild to retry.`));
      }
    } finally {
      state.readerEditBusy = false; state.activeChapterRequest = null; loading.remove(); $('memory-rebuild-submit').disabled = false;
      renderChapterRequest(); renderMemoryRebuild(); renderReaderActions(); renderReaderGeneration();
    }
  }
  return {
    renderChapterNotes,
    renderMemoryRebuild, runMemoryRebuild, runNotesRebuild
  };
}
