// Reader → Define (PED-002): an on-demand vocabulary note for the selection, its popover and pending underline.
// The code is the former js/reader-help.js section, moved verbatim; app.js calls createDefineNote where it used to be.
import { bindConnectionText, connectionError } from '../core/connection.js';
import { addWaiting, removeWaiting } from './waiting-help.js';
import { helpAccess, otherLaneRunning, takeLane, toastBlocked } from './help-lanes.js';
import { explanationLanguage, localize, t } from '../core/i18n.js';
import { DEFINE_INSTRUCTIONS, PROMPT_VERSION, defineInstructions } from '../generation/prompts.js';
import { languageKey, languageName, resolveLocale } from '../core/locales.js';
import { clearDefinePending, completeDefinePending, markDefinePending } from './pending-underline.js';
import { failureInfo, recoverySummary, stoppedStatus, UNREACHABLE_MESSAGE } from '../generation/generation-errors.js';
import { glossaryForTrigger } from './reader-activation.js';
import { lightTaskConfig } from '../core/light-model.js';
import { markStoryActivity } from '../screens/library-activity.js';
import { validateDefinedNote } from '../generation/learning-validation.js';
import { validTextRange } from './help-context.js';

export function createDefineNote({
  $, activeChapter, activeVersion, closeWordNote, enableConcurrentRequests, LANGUAGES, normalizeChapters, persistReaderStory, readerAi,
  readerPanel, readerStory, releaseInvalidReaderResponse, releaseSavedInference, renderCheckpointRecovery,
  renderPendingReaderResult, renderReaderGeneration, renderSavedHelp, runtime, savePendingReaderResult, setReaderGeneration,
  showWordNote, state, stopBackgroundContext, toast, updateReader
}) {
  // Define (PED-002): an on-demand vocabulary note for the selection, saved with the chapter's notes and
  // underlined like them. A selection inside an existing note opens that note without an AI request.
  function noteCoveringSelection(passage) {
    let best = null;
    for (const fragment of $('reader-story').querySelectorAll('.gloss-note-trigger')) {
      const info = glossaryForTrigger(fragment);
      if (!info || info.start > passage.start || info.end < passage.end) continue;
      if (!best || info.end - info.start < best.end - best.start) best = info;
    }
    return best;
  }
  function openNoteForSelection(passage) {
    const shown = noteCoveringSelection(passage);
    if (!shown?.trigger) return false;
    showWordNote(shown.trigger, shown.notes, shown.surface);
    return true;
  }
  let defineRequestHost = null;
  function showDefinePopover(passage, build) {
    const popover = $('word-note-popover');
    closeWordNote(); popover.textContent = '';
    const item = document.createElement('div'); item.className = 'word-note-entry';
    const heading = document.createElement('span'); heading.className = 'word-note-heading';
    const word = document.createElement('strong'); word.textContent = passage.text;
    heading.append(word); item.append(heading); build(item, popover, heading); popover.prepend(item);
    popover.dataset.define = 'true'; popover.hidden = false; popover.focus();
    const rect = passage.rect || { left: 12, bottom: 12, top: 12 };
    popover.style.left = `${Math.max(12, Math.min(window.innerWidth - 292, rect.left))}px`;
    popover.style.top = `${Math.min(window.innerHeight - 20, rect.bottom + 8)}px`;
    requestAnimationFrame(() => {
      const box = popover.getBoundingClientRect();
      if (box.bottom > window.innerHeight - 12) popover.style.top = `${Math.max(12, rect.top - box.height - 8)}px`;
    });
  }
  function defineInProgress() { const popover = $('word-note-popover'); return !popover.hidden && popover.dataset.define === 'true'; }
  async function defineSelection(selected = state.readerSelection) {
    const passage = selected; if (!passage || passage.kind === 'title') return;
    const story = readerStory();
    const chapter = normalizeChapters(story).find(item => item.id === passage.chapterId);
    const version = chapter?.versions.find(item => item.id === passage.versionId);
    if (story.id !== passage.storyId || !version) return;
    const waiting = { kind: 'define', passage: passage.text, start: passage.start, end: passage.end, ...(passage.sentence ? { sentence: passage.sentence } : {}), ...(passage.profile ? { profile: passage.profile } : {}) };
    const liveVersion = () => normalizeChapters(story).find(item => item.id === chapter.id)?.versions.find(item => item.id === version.id) || version;
    if (openNoteForSelection(passage)) {
      $('selection-toolbar').hidden = true;
      // A note that arrived meanwhile answers the waiting request.
      if (version.waiting) { const restore = removeWaiting(liveVersion(), waiting); try { persistReaderStory(story); renderSavedHelp(chapter, liveVersion()); } catch { restore(); } }
      return;
    }
    if (runtime.backgroundRun) await stopBackgroundContext();
    // Define also works next to Explain and Check yourself, and while a shown chapter's vocabulary notes are still
    // arriving (any chapter of any story): that operation has already saved its chapter, and the learner's note prevails.
    const { blocked, alongside, reason } = helpAccess(state, runtime, 'define');
    if (blocked) { toastBlocked(toast, reason, enableConcurrentRequests, () => defineSelection(passage)); return; }
    if (!validTextRange(version.story, passage.start, passage.end) || version.story.slice(passage.start, passage.end) !== passage.text) { toast(t('Select the word again to define it.')); return; }
    const config = { ...lightTaskConfig(state, 'notes'), alongside: true };
    // The status bar keeps showing what was already running; the note popover shows this request.
    const quiet = () => alongside || otherLaneRunning(state, 'define');
    const ownStatus = () => !alongside && runtime.readerGeneration?.kind === 'define' && runtime.readerGeneration.storyId === story.id;
    const setStatus = value => { if (!quiet()) setReaderGeneration(value); };
    const freeLane = takeLane(state, 'define');
    try {
      try { persistReaderStory(story); await releaseSavedInference(); }
      catch (error) { toast(error.message, { error: true }); renderPendingReaderResult(); return; }
      $('selection-toolbar').hidden = true;
      if (!defineRequestHost) { defineRequestHost = document.createElement('span'); defineRequestHost.hidden = true; readerPanel().append(defineRequestHost); }
      // A skeleton of the note: the same heading, with shimmering lines where the meaning will appear.
      showDefinePopover(passage, (item, popover, heading) => {
        item.classList.add('word-note-skeleton');
        const status = document.createElement('span'); status.className = 'sr-only'; status.setAttribute('role', 'status'); status.textContent = t('Writing a vocabulary note…');
        const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'icon-btn define-cancel'; cancel.setAttribute('aria-label', t('Cancel vocabulary note')); cancel.title = t('Cancel');
        cancel.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
        cancel.addEventListener('click', () => { defineRequestHost.querySelector('.reader-ai-cancel')?.click(); });
        const lines = ['92%', '64%'].map(width => { const line = document.createElement('span'); line.className = 'skeleton-line'; line.style.width = width; return line; });
        heading.append(cancel); item.append(status, ...lines);
      });
      markDefinePending(passage);
      setStatus({ storyId: story.id, pathId: story.activePathId, chapterId: chapter.id, versionId: version.id, kind: 'define', phase: 'working', message: t('Writing a vocabulary note…') });
      const sameView = () => state.readerId === story.id && activeChapter().id === chapter.id && activeVersion().id === version.id;
      try {
        const locale = resolveLocale(story.language), explaining = explanationLanguage(state, locale);
        const input = { language: LANGUAGES[languageKey(story.language)] || languageName(story.language), languageCode: locale, difficulty: story.difficulty, chapter: { title: version.title || story.title, story: version.story }, start: passage.start, end: passage.end, passage: passage.text, sentence: passage.sentence || '', profile: passage.profile };
        const raw = await readerAi('define', input, defineInstructions(locale, explaining), defineRequestHost, config);
        let value;
        try { value = JSON.parse(String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')); }
        catch { throw new Error('The AI response was not valid JSON.'); }
        const note = { ...validateDefinedNote(value, { title: version.title || story.title, story: version.story }, story.language, passage, explaining, version.asWritten === true), createdAt: new Date().toISOString(), providerId: config.providerId, model: config.model, promptVersion: PROMPT_VERSION };
        state.pendingReaderResult = { story, saved: false, alongsideNotes: quiet(), preview: `${note.word} — ${note.meaning}`, readerLocation: { chapterId: chapter.id, versionId: version.id, helpId: '' }, apply() {
          const undoActivity = markStoryActivity(story);
          // Found again: a generation saving meanwhile (Examples, rebuilt notes) replaces the story's chapter objects.
          const live = liveVersion();
          const before = live.glossary, restoreWaiting = removeWaiting(live, waiting);
          live.glossary = [...(before || []), note];
          return () => { if (before === undefined) delete live.glossary; else live.glossary = before; undoActivity(); restoreWaiting(); };
        } };
        try { await savePendingReaderResult(); }
        catch { if (state.readerId === story.id) { closeWordNote(); renderPendingReaderResult(); } return; }
        if (!sameView()) return;
        renderSavedHelp(activeChapter(), activeVersion());
        await completeDefinePending();
        if (!sameView()) return;
        const panel = readerPanel(), current = panel.scrollTop;
        updateReader(true); panel.scrollTop = current;
        // The note may cover only part of the selection (one word of a phrase), so it is opened at its own place.
        // The opened note is the result, so the reader status bar's Ready / View result is not needed.
        if (openNoteForSelection(note.at) && ownStatus()) setReaderGeneration(null);
      } catch (error) {
        const cancelled = error.message === 'Request cancelled.' || error.code === 'generation_cancelled';
        if (!error.released) try { await releaseInvalidReaderResponse(); } catch {}
        if (ownStatus()) {
          setReaderGeneration(cancelled
            ? (state.pendingReaderRequestId ? { ...runtime.readerGeneration, phase: 'cleanup', message: t('Could not finish cancelled request.') } : null)
            : { ...runtime.readerGeneration, ...stoppedStatus(error, t('Request stopped.')) });
        }
        if (cancelled) { if (defineInProgress()) closeWordNote(); if (!state.pendingReaderRequestId) toast(t('Request cancelled')); return; }
        // The note popover (or a toast after leaving the chapter) carries the failure and Retry, not the status bar.
        if (!state.pendingReaderRequestId && ownStatus() && !runtime.pipeline?.busy) setReaderGeneration(null);
        const failure = failureInfo(error, 'define');
        // Saved with the story, the request and its Retry are still there after the app closes.
        if (failure.category === 'connection' && !state.pendingReaderRequestId) {
          const target = liveVersion(), before = target.waiting;
          addWaiting(target, { ...waiting, createdAt: new Date().toISOString(), failure });
          try { persistReaderStory(story); if (sameView()) renderSavedHelp(activeChapter(), activeVersion()); }
          catch { if (before) target.waiting = before; else delete target.waiting; }
        }
        if (!sameView()) { toast(localize(connectionError(error) ? UNREACHABLE_MESSAGE : `Could not define: ${error.message}`)); return; }
        if (runtime.pipeline?.busy && !alongside) { closeWordNote(); renderCheckpointRecovery(); return; }
        const retrySelection = JSON.parse(JSON.stringify(passage));
        showDefinePopover(passage, (item, popover) => {
          const note = document.createElement('span'); note.setAttribute('role', failure.category === 'connection' ? 'status' : 'alert');
          bindConnectionText(note, () => recoverySummary({ kind: 'define', error: error.message, failure }));
          const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'word-note-view'; retry.textContent = t('Retry');
          retry.addEventListener('click', () => { closeWordNote(); void defineSelection(retrySelection); });
          item.append(note); popover.append(retry);
        });
      }
    } finally { clearDefinePending(); freeLane(); renderReaderGeneration(); }
  }
  return {
    defineSelection
  };
}
