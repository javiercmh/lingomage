// Applying generation results: early results while notes are written, final results, announced automatic resends,
// and creating the pipeline from data/generation-checkpoints.json.
// The code is the former app.js section, moved verbatim; app.js calls createGenerationResults where it used to be.
import { localize, t } from '../core/i18n.js';
import { languageKey } from '../core/locales.js';
import { MAX_BROKEN_RESENDS, createPipeline } from './generation-pipeline.js';
import { ai, readFile } from '../bridge.js';
import { continueChapterNumber, continuePrefixEntries, continueResultPathId, pathLabel } from '../core/story-model.js';
import { createGenerationController } from './generation-controller.js';
import { failureInfo } from './generation-errors.js';
import { createLevelAnalysis } from './level-analysis.js';
import { savedFollowUps } from '../reader/help-context.js';

export function createGenerationResults({
  $, aiSession, cancelGeneration, elementInView, ensureReaderOpen, ensureStoryPaths, fillLevelOptions, generationAction,
  isViewingChapter, normalizeChapters, notifyResult, prepareContext, persistReaderPosition, persistReaderStory,
  queueBackgroundContext, readerPanel, readingDescription, rememberReaderPosition, renderChapterNavigation,
  vocabWarmup, renderCheckpointRecovery, renderReaderActions, renderReaderGeneration, runtime, selectedPath,
  setReaderGeneration, describeLength, syncCreateSettingsSummary, showStorageErrors, state, toast, updateReader, updateReaderNavigation,
  workspaceStorage
}) {
  const { operationProvenance, applyContentOperation, clearNotesPending } = createGenerationController({state, normalizeChapters:(...args)=>normalizeChapters(...args), ensureStoryPaths:(...args)=>ensureStoryPaths(...args), persistReaderStory, savedFollowUps});
  // Reading while notes are written: the chapter opens once its text (and Japanese readings) is saved; notes appear as
  // their parts finish. The status bar keeps Cancel and counts saved note parts; the reader keeps its place.
  function notesProgressMessage(op) {
    const parts = Object.entries(op.parallel || {}).filter(([name]) => name === 'notes' || name.startsWith('notes-'));
    return parts.length > 1 ? localize(`Notes ${parts.filter(([, part]) => part.done).length} of ${parts.length}`) : t('Adding notes…');
  }
  function refreshReaderInPlace(storyId) {
    if (state.readerId !== storyId || !$('reader-dialog').open) return;
    // Never rebuild under an open note or an active selection; the next part or the final save refreshes instead.
    if (!$('word-note-popover').hidden || !$('selection-toolbar').hidden) return;
    const scrollTop = readerPanel().scrollTop; updateReader(true); readerPanel().scrollTop = scrollTop;
  }
  function clearReplacedPositions(story, op) {
    if (op.kind !== 'continue' || op.target?.continueMode !== 'replace') return;
    const path = story.paths?.find(item => item.id === op.target.pathId);
    const key = path ? `${story.id}:${path.id}` : '';
    const saved = key ? state.readerPositions?.[key] : null;
    if (saved && !path.entries.some(entry => entry.chapterId === saved.chapterId)) delete state.readerPositions[key];
  }
  function watchingChapterLoading(story, op) {
    if (!$('reader-dialog').open || state.readerId !== story.id) return false;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false;
    if (selectedPath(story)?.id !== op.target?.pathId) return false;
    if ($('word-note-popover')?.hidden === false || $('selection-toolbar')?.hidden === false) return false;
    if (state.player || state.explanationSelectionMode) return false;
    if (['continue-choice-dialog', 'reader-edit-dialog', 'share-dialog', 'reader-delete-dialog', 'reader-removal-dialog', 'notes-rebuild-dialog', 'memory-rebuild-dialog'].some(id => $(id)?.open)) return false;
    return elementInView($('reader-chapter-status'), true);
  }
  function scrollToChapterStart() {
    const panel = readerPanel();
    if (panel) panel.scrollTop = 0;
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    $('reader-title')?.scrollIntoView?.({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
  }
  // A rewrite replaces the text being read, so the old scroll offset means nothing: start the new version at its top.
  function openRewriteResult(story, op) {
    state.readerChapter = op.target.index;
    state.readerPositions[`${story.id}:path-${op.id}`] = { chapterId: op.target.chapterId, scrollTop: 0 };
    state.readerEditDraft = null;
    updateReader();
    if ($('reader-dialog').open) scrollToChapterStart();
    persistReaderPosition();
  }
  function openContinueResult(story, op) {
    const resultPathId = continueResultPathId(op);
    const targetPath = story.paths?.find(item => item.id === resultPathId);
    if (!targetPath) return null;
    const index = targetPath.entries.findIndex(entry => entry.chapterId === `chapter-${op.id}` && entry.versionId === `version-${op.id}`);
    if (index < 0) return null;
    if (story.activePathId !== targetPath.id) {
      rememberReaderPosition?.();
      const previous = story.activePathId; story.activePathId = targetPath.id;
      try { persistReaderStory(story); } catch (error) { story.activePathId = previous; toast(error.message, { error: true }); return null; }
    }
    state.readerChapter = index;
    if (state.readerPositions) state.readerPositions[`${story.id}:${targetPath.id}`] = { chapterId: `chapter-${op.id}`, scrollTop: 0 };
    persistReaderPosition?.();
    state.readerEditDraft = null;
    if ($('reader-chapter-status')) $('reader-chapter-status').hidden = true;
    updateReader();
    scrollToChapterStart();
    return targetPath;
  }
  const warmupShown = opId => vocabWarmup?.wasShown?.(opId) === true;
  // PED-006: when the learner was shown the warm-up, the chapter is offered on the warm-up card itself (ready
  // message with Read beside it) instead of opening; when the run ends the card moves to a host that stays.
  // Cancel on that card stops only the notes: the chapter is saved, so the card stays (keepAfterCancel).
  let notesCancelled = '';
  const cancelNotes = op => () => { notesCancelled = op.id; return cancelGeneration(); };
  function offerStory(op, story) {
    vocabWarmup?.offer?.(op.id, story.id, { message: t('Your story is ready'), title: op.prose?.title || story.title, onCancel: cancelNotes(op), onRead: () => ensureReaderOpen(story).catch(error => toast(error.message, { error: true })) });
  }
  function offerChapter(op, story, message) {
    // Read follows the status bar's chapter offer; once that chapter has been opened there is nothing left to do.
    vocabWarmup?.offer?.(op.id, story.id, { message, title: op.prose?.title || '', onCancel: cancelNotes(op), onRead: () => { const status = runtime.readerGeneration; if (status?.storyId === story.id && (status.readyTarget || status.phase === 'ready')) generationAction(); } });
  }
  const keepWarmup = (op, hostId, options) => vocabWarmup?.keep?.(op.id, $(hostId), options) === true;
  function offerReadyChapter(op, story, options) {
    const num = continueChapterNumber(op), isBranch = op.target?.continueMode === 'branch';
    const ready = {
      storyId: story.id, phase: 'ready', persistent: true, actionLabel: localize(`Read Ch. ${num}`),
      message: isBranch ? localize(`Parallel Chapter ${num} is ready`) : localize(`Chapter ${num} is ready`),
      pathId: continueResultPathId(op), chapterId: `chapter-${op.id}`, versionId: `version-${op.id}`, helpId: ''
    };
    if (runtime.readerGeneration && runtime.readerGeneration.storyId === story.id) { Object.assign(runtime.readerGeneration, ready); renderReaderGeneration(); }
    else setReaderGeneration(ready);
    if (warmupShown(op.id)) {
      offerChapter(op, story, ready.message);
      const kept = keepWarmup(op, 'warmup-ready-reader', options);
      if (kept) $('reader-chapter-status').hidden = true; // its progress card is removed right after this
      return kept;
    }
    return false;
  }
  // The learner cancelled the notes from the ready card. runtime.readyKept tells the flow that ends the run to leave the
  // card and its status alone, with no "cancelled" message: the story is there and the card says the notes stopped.
  function keepAfterCancel(op, story) {
    if (notesCancelled !== op.id) return;
    notesCancelled = '';
    if (op.kind === 'create') { setReaderGeneration(null); runtime.readyKept = keepWarmup(op, 'warmup-ready-create', { stopped: true }); }
    else if (op.kind === 'continue') runtime.readyKept = offerReadyChapter(op, story, { stopped: true });
  }
  // The ready card is shorter than the waiting card and moves to another host when the run ends. In the reader, what the
  // learner is looking at (the words, else the explanations below) stays at the same height on screen; at the end of the
  // page that needs some room below the card (--ready-room), which goes away with the card.
  function holdPlace(op, change) {
    const panel = op.kind === 'continue' && $('reader-dialog').open && state.readerId === op.target?.storyId ? readerPanel() : null;
    const anchor = [...(panel?.querySelectorAll?.('.warmup-track, #reader-help-section') || [])].find(item => elementInView(item, true));
    if (!anchor) { change(); return; }
    if (!panel.querySelector('.vocab-warmup.is-ready:not([hidden])')) panel.style.removeProperty('--ready-room');
    const chapter = state.readerChapter, before = anchor.getBoundingClientRect().top;
    change();
    if (state.readerChapter !== chapter || !$('reader-dialog').open || !anchor.getClientRects().length) return; // another chapter opened
    const top = panel.scrollTop + anchor.getBoundingClientRect().top - before;
    const missing = Math.ceil(top - (panel.scrollHeight - panel.clientHeight));
    if (missing > 0) panel.style.setProperty('--ready-room', `${(parseFloat(panel.style.getPropertyValue('--ready-room')) || 0) + missing}px`);
    panel.scrollTop = top;
  }
  const showEarlyResult = (op, first) => holdPlace(op, () => earlyResult(op, first));
  const showOperationResult = op => holdPlace(op, () => operationResult(op));
  function earlyResult(op, first) {
    const story = state.stories.find(s => op.kind === 'create' ? s.operationId === op.id : s.id === op.target.storyId);
    if (!story) return;
    clearReplacedPositions(story, op);
    const isContinue = op.kind === 'continue';
    const num = isContinue ? continueChapterNumber(op) : 0;
    const isBranch = isContinue && op.target?.continueMode === 'branch';
    const isReplace = isContinue && op.target?.continueMode === 'replace';
    const resultPathId = isContinue ? continueResultPathId(op) : '';
    const targetRef = isContinue ? { storyId: story.id, pathId: resultPathId, chapterId: `chapter-${op.id}`, versionId: `version-${op.id}`, chapterNumber: num, isBranch } : null;
    if (!first || op.kind === 'notes') { // an imported chapter is already open and readable
      refreshReaderInPlace(story.id);
      if (isContinue && !isViewingChapter(targetRef)) {
        setReaderGeneration({ storyId: story.id, phase: 'working', message: localize(`${isBranch ? 'Parallel ' : ''}Chapter ${num} ready · ${notesProgressMessage(op)}`), readyTarget: targetRef });
      } else {
        setReaderGeneration({ storyId: story.id, phase: 'working', message: notesProgressMessage(op) });
      }
      return;
    }
    notifyResult(op, story); // readable now; showOperationResult does not notify again when the notes finish
    // A learner who was shown the warm-up for this run is offered the chapter instead (PED-006); the warm-up stays.
    const offer = warmupShown(op.id);
    if (op.kind === 'create') {
      setReaderGeneration({ storyId: story.id, phase: 'working', message: notesProgressMessage(op) });
      if (offer) { offerStory(op, story); return; }
      ensureReaderOpen(story).catch(error => toast(error.message, { error: true })); toast(t('Your story is ready. Vocabulary notes are on their way.')); return;
    }
    if (isContinue) {
      const viewingReplaced = isReplace && $('reader-dialog').open && state.readerId === story.id && selectedPath(story)?.id === op.target.pathId && state.readerChapter >= continuePrefixEntries(op.target).length;
      if (viewingReplaced || (!offer && watchingChapterLoading(story, op))) {
        if (state.activeChapterRequest?.storyId === story.id) state.activeChapterRequest.opened = true;
        const openedPath = openContinueResult(story, op);
        if (openedPath) {
          setReaderGeneration({ storyId: story.id, phase: 'working', message: notesProgressMessage(op) });
          toast(isBranch ? localize(`Chapter ${num} opened (${pathLabel(story, openedPath)}). Vocabulary notes are on their way.`) : localize(`Chapter ${num} opened. Vocabulary notes are on their way.`));
          return;
        }
        if (state.activeChapterRequest?.storyId === story.id) state.activeChapterRequest.opened = false;
      }
      if (state.readerId === story.id && $('reader-dialog').open && selectedPath(story).id === op.target.pathId) {
        const scrollTop = readerPanel().scrollTop, focused = document.activeElement;
        state.readerEditDraft = null;
        renderChapterNavigation(story); renderReaderActions(); updateReaderNavigation();
        readerPanel().scrollTop = scrollTop; if (focused?.isConnected && document.activeElement !== focused) focused.focus({ preventScroll: true });
      }
      const loading = state.activeChapterRequest?.storyId === story.id ? state.activeChapterRequest.loading : null;
      if (loading?.openReadyButton && !offer) { // with the warm-up, Read sits next to its ready message instead
        loading.openReadyButton.hidden = false;
        loading.openReadyButton.textContent = localize(`Read Chapter ${num}`);
        loading.onOpenReady = () => generationAction();
      }
      setReaderGeneration({ storyId: story.id, phase: 'working', message: localize(`${isBranch ? 'Parallel ' : ''}Chapter ${num} ready · ${notesProgressMessage(op)}`), readyTarget: targetRef });
      if (offer) offerChapter(op, story, localize(`${isBranch ? 'Parallel ' : ''}Chapter ${num} is ready`));
      return;
    }
    setReaderGeneration({ storyId: story.id, phase: 'working', message: notesProgressMessage(op) });
    if (state.readerId === story.id) openRewriteResult(story, op);
    toast(t('New storyline created. Vocabulary notes are on their way.'));
  }
  function operationResult(op) {
    const story=state.stories.find(s=>op.kind === 'create' ? s.operationId === op.id : s.id === op.target.storyId);
    if (!story) return;
    if (!op.earlyApplied) notifyResult(op, story); // otherwise sent when the chapter became readable
    clearReplacedPositions(story, op);
    const isContinue = op.kind === 'continue';
    const num = isContinue ? continueChapterNumber(op) : 0;
    const isBranch = isContinue && op.target?.continueMode === 'branch';
    const isReplace = isContinue && op.target?.continueMode === 'replace';
    const resultPathId = isContinue ? continueResultPathId(op) : '';
    const targetRef = isContinue ? { storyId: story.id, pathId: resultPathId, chapterId: `chapter-${op.id}`, versionId: `version-${op.id}` } : null;
    if (op.earlyApplied && op.kind !== 'notes') {
      // The chapter was already saved; only its notes finished.
      refreshReaderInPlace(story.id);
      queueBackgroundContext(story.id, isContinue ? resultPathId : op.kind === 'rewrite' ? `path-${op.id}` : null);
      if (isContinue && !isViewingChapter(targetRef)) {
        offerReadyChapter(op, story);
        return;
      }
      if (runtime.readerGeneration?.storyId === story.id) setReaderGeneration(null);
      if (op.kind === 'create' && warmupShown(op.id) && !($('reader-dialog').open && state.readerId === story.id)) { offerStory(op, story); keepWarmup(op, 'warmup-ready-create'); return; }
      toast(t('Vocabulary notes ready')); return;
    }
    if (op.kind === 'notes') {
      // Notes rebuilt in place: the learner stays on the same chapter, scroll position and path.
      if (runtime.readerGeneration?.storyId === story.id) setReaderGeneration(null);
      if (state.readerId === story.id && $('reader-dialog').open) { const scrollTop = readerPanel().scrollTop; updateReader(); readerPanel().scrollTop = scrollTop; }
      toast(op.asWritten && op.target.firstNotes ? (op.withReadings && op.result?.storySegments ? t('Vocabulary notes and furigana ready') : t('Vocabulary notes ready')) : t('Vocabulary notes rebuilt')); return;
    }
    if (op.kind !== 'examples') queueBackgroundContext(story.id, isContinue ? resultPathId : op.kind === 'rewrite' ? `path-${op.id}` : null);
    const offer = warmupShown(op.id);
    if (op.kind === 'create') { setReaderGeneration(null); if (offer) { offerStory(op, story); keepWarmup(op, 'warmup-ready-create'); return; } ensureReaderOpen(story).catch(error => toast(error.message, { error: true })); return; }
    if (isContinue) {
      const viewingReplaced = isReplace && $('reader-dialog').open && state.readerId === story.id && selectedPath(story)?.id === op.target.pathId && state.readerChapter >= continuePrefixEntries(op.target).length;
      if (viewingReplaced || (!offer && watchingChapterLoading(story, op))) {
        const openedPath = openContinueResult(story, op);
        if (openedPath) {
          if (runtime.readerGeneration?.storyId === story.id) setReaderGeneration(null);
          toast(isBranch ? localize(`Chapter ${num} opened (${pathLabel(story, openedPath)})`) : localize(`Chapter ${num} opened`));
          return;
        }
      }
      offerReadyChapter(op, story);
      if (state.readerId === story.id && $('reader-dialog').open && selectedPath(story).id === op.target.pathId) {
        const scrollTop = readerPanel().scrollTop, focused = document.activeElement;
        state.readerEditDraft = null;
        renderChapterNavigation(story); renderReaderActions(); updateReaderNavigation();
        readerPanel().scrollTop = scrollTop; if (focused?.isConnected && document.activeElement !== focused) focused.focus({ preventScroll: true });
      }
      return;
    }
    if (runtime.readerGeneration && runtime.readerGeneration.storyId === story.id) {
      Object.assign(runtime.readerGeneration,{phase:'ready',message:t('Ready'),pathId:op.kind === 'rewrite' ? `path-${op.id}` : runtime.readerGeneration.pathId,chapterId:op.kind === 'examples' ? op.target.chapterId : op.target?.chapterId,versionId:op.kind === 'examples' ? op.target.versionId : `version-${op.id}`,helpId:op.kind === 'examples' ? op.target.helpId : ''});
      renderReaderGeneration();
    }
    if (state.readerId === story.id) {
      if (op.kind === 'rewrite') openRewriteResult(story, op);
      else updateReader(); // examples: a Continue request being written stays open
    }
    toast(op.kind === 'examples' ? t('Examples saved') : t('New storyline created'));
  }
  // Automatic resends of unreadable replies are announced, never silent (Settings → Advanced).
  function resendStepName(key) {
    if (key.startsWith('notes-')) return localize(`vocabulary notes (part ${key.slice(6)})`);
    if (key.startsWith('readings-')) return localize(`kanji readings (part ${key.slice(9)})`);
    return {plan:'language plan',prose:'story text',draft:'story text',edit:'story text',polish:'story text',notes:'vocabulary notes',readings:'kanji readings'}[key] || 'AI';
  }
  function announceResend(op, key, count, error) {
    const what = error?.code === 'invalid_json' ? 'reply was unreadable' : failureInfo(error, key).category === 'validation' ? 'reply did not pass the checks' : 'request failed';
    toast(localize(`The ${resendStepName(key)} ${what}. Retrying automatically (${count} of ${MAX_BROKEN_RESENDS}).`));
  }
  function initializePipeline() {
    const entry=workspaceStorage.load('data/generation-checkpoints.json');
    if (entry.status === 'invalid') { state.checkpointBlocked=true; showStorageErrors(); return; }
    const records=entry.value;
    const levelAnalysis=createLevelAnalysis({readFile});
    runtime.pipeline=createPipeline({records,persist:value=>workspaceStorage.save('data/generation-checkpoints.json',value),apply:applyContentOperation,applyPartial:(op,content,{first})=>{applyContentOperation(op,{content}); showEarlyResult(op,first);},discarded:op=>{clearNotesPending(op); const story=state.stories.find(s=>op.kind === 'create' ? s.operationId === op.id : s.id === op.target?.storyId); if(story) holdPlace(op,()=>{refreshReaderInPlace(story.id); keepAfterCancel(op,story);});},parallel:true,prepareContext,levelCheck:levelAnalysis,plannedWordsUsed:levelAnalysis.plannedWordsUsed,onResend:announceResend,changed:()=>{if(runtime.pipeline && !runtime.pipeline.busy) state.requestId=null; renderCheckpointRecovery();},ai:{
      start:async args=>{workspaceStorage.assertWritable(); if (!String(args?.model || '').trim()) throw new Error('No AI model is selected. Open Settings and choose an AI model before generating.'); state.requestId='starting'; try {const id=await aiSession.start(args); state.requestId=id; return id;} catch(error){state.requestId=null;throw error;}},
      wait:async id=>{state.requestId=id; try {const text=await ai.wait(id); return text;} finally {if(state.requestId===id) state.requestId=null;}},
      acknowledge:id=>ai.acknowledge(id), cancel:id=>ai.cancel(id)
    }});
    const pendingCreate=records.find(op=>op.kind === 'create');
    if (pendingCreate) {
      $('topic').value=pendingCreate.input.topic || '';
      const language=languageKey(pendingCreate.language); // saved as a locale; the form offers language codes
      $('language').value=language;
      fillLevelOptions($('difficulty'),language,pendingCreate.input.difficulty);
      $('difficulty-description').textContent=t(readingDescription(language,pendingCreate.input.difficulty));
      describeLength($('difficulty')); syncCreateSettingsSummary();
    }
    renderCheckpointRecovery();
  }
  return {
    initializePipeline, notesProgressMessage, showEarlyResult, showOperationResult
  };
}
