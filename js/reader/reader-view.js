// Reader: opening and closing the reader, chapters and paths (exact shared versions), title and navigation,
// reader panels and preferences, actions and removal, and story memory for a path.
// Composes reader-panels, word-note, reader-position, reader-bookmarks, reader-scrollbar, story-model, and story-memory.
import { localize, t, tn } from '../core/i18n.js';
import { createReaderPanels } from './reader-panels.js';
import { createWordNote } from './word-note.js';
import { baseLanguage, languageKey, languageName, resolveLocale } from '../core/locales.js';
import { createReaderPosition } from './reader-position.js';
import { bookmarkSnippet, createReaderBookmarks } from './reader-bookmarks.js';
import { createReaderScrollbar } from './reader-scrollbar.js';
import { pathLabel, createStoryModel } from '../core/story-model.js';
import { createStoryMemory } from '../generation/story-memory.js';
import { annotatedText } from './reader-text.js';
import { markParagraphGaps } from './paragraph-gaps.js';
import { indexGlossaryTriggers } from './reader-activation.js';

export function createReaderView({
  $, LANGUAGES, PROFILE_DEFINITIONS, SPEECH_LANGUAGES, activateStoryText, clearExplanationSelection,
  closeStoryMenu, confirmStoryDeletion, fitReaderTitle,
  pendingDeletionBlocked, persistReaderStory, persistStories, readerAi, readingDescription, recordNoteLookup,
  releaseInvalidReaderResponse, renderCheckpointRecovery, renderGenerationRecovery, renderMemoryRebuild,
  renderPendingReaderResult, renderReaderGeneration, renderReaderListen, renderSavedHelp,
  runtime = {}, savePendingReaderResult, selectionMenuRouter, setView, settingsFeedback, restoreEditDraft, showExplanationForHelp,
  startExposure, state, stopExposure, stopSpeech, toast, trySaveSettings, usage, renderChapterNotes = () => {}, renderChapterBrief = () => {}, renderStoryQuestion = () => {}, adoptBackEntry = () => false, closeTopLayer = () => false, releaseBackEntry = () => false
}) {
  // Reader management preserves exact shared versions across surviving paths.
  let restoringPathPosition = false;
  function setRestoringPathPosition(value) { restoringPathPosition = value; }
  function readerStory() { return state.stories.find(item => item.id === state.readerId) || (state.current?.id === state.readerId ? state.current : null); }
  const { normalizeChapters, ensureStoryPaths, initializePathCounter, pruneStoryContent, selectedPath, pathChapters, activeChapter, activeVersion } = createStoryModel({state, readerStory});
  const { memoryChunks, recentProse, decodeMemory, prepareStoryMemory, storyContextReady, pendingSummaryCount } = createStoryMemory({state, normalizeChapters, readerAi:(...args)=>readerAi(...args), savePendingReaderResult:(...args)=>savePendingReaderResult(...args), discardResponse:()=>releaseInvalidReaderResponse()});
  const { closeWordNote, createInlineListenButton, showWordNote } = createWordNote({
    $, SPEECH_LANGUAGES, readerStory, recordNoteLookup, renderReaderGeneration, showExplanationForHelp, state, toast
  });
  const {
    keepReaderLocation, loadReaderPositions, persistReaderPosition, readableArea, readerPanel, readerPositionLocked,
    rememberReaderLocation, rememberReaderPosition, restoreReaderPosition, scrollToTextOffset, setReaderViewport,
    textOffsetAt, textOffsetRect
  } = createReaderPosition({
    $, activeChapter, activeVersion, persistStories, readerStory, selectedPath, state
  });
  const readerPanels = createReaderPanels({state, $, window, document, getComputedStyle, readerPanel, closeWordNote, persistSettings: trySaveSettings, toast, keepReadingLocation: change => keepReaderLocation(change)});
  const { closeReaderActions, closeReaderPanels, positionReaderPanel, toggleReaderPanel, setReaderTextSize, updateReaderNavigation } = readerPanels;
  const JUMP_GAP = 14; // space between the navigation row and a passage jumped to
  const { bookmarkPlaces, placeBookmarks, renderBookmarks, updateBookmarkButton } = createReaderBookmarks({
    $, activeChapter, activeVersion, normalizeChapters, onChange: () => renderTicks(), openBookmark, persistReaderStory,
    positionReaderPanel, readableArea, readerStory, selectedPath, state, textOffsetAt, textOffsetRect, toast
  });
  const { renderTicks } = createReaderScrollbar({
    $, bookmarkPlaces, jumpGap: JUMP_GAP, readableArea, readerPanel, readerPositionLocked,
    passageAtTop: () => { const offset = textOffsetAt(readableArea().top); return offset === null ? '' : bookmarkSnippet(activeVersion().story, offset); }
  });
  // Any reflow of the text (size, rotation, readings, highlights) moves the bookmarks with it.
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(() => { if ($('reader-dialog').open && readerStory()) placeBookmarks(); });
    observer.observe($('reader-story')); observer.observe(readerPanel());
  }
  function openBookmark(mark, chapterIndex) {
    closeReaderPanels(true);
    if (chapterIndex !== state.readerChapter) {
      state.readerChapter = chapterIndex; clearExplanationSelection(); updateReader();
    }
    scrollToTextOffset(mark.textOffset, JUMP_GAP);
  }
  function renderReaderActions() {
    const story = readerStory(); if (!story) return;
    const blocked = pendingDeletionBlocked();
    // The rebuilds stay tappable while an unfinished generation is all that is idle in the way: tapping shows it.
    const unfinished = Boolean(runtime.pipeline?.records.length && !runtime.pipeline.busy);
    $('reader-rebuild-memory').disabled = blocked && !unfinished || state.storageBlocked;
    $('reader-rebuild-notes').disabled = blocked && !unfinished || state.storageBlocked || state.readerEditBusy || state.readerHelpBusy;
    $('reader-rebuild-memory').textContent = story.memoryRebuild ? t('Resume memory rebuild…') : t('Rebuild story memory…');
    $('reader-delete').disabled = blocked; $('reader-actions-note').hidden = !blocked;
    $('reader-actions-note').textContent = unfinished ? t('Finish or discard the unfinished generation before deleting.') : t('Finish or save the current AI response before rebuilding or deleting.');
  }
  function toggleReaderActions() {
    if (!$('reader-actions-menu').hidden) { closeReaderActions(true); return; }
    closeReaderPanels(); closeWordNote();
    renderReaderActions(); $('reader-actions-menu').hidden = false;
    $('reader-actions-toggle').setAttribute('aria-expanded', 'true');
    const rect = $('reader-actions-toggle').getBoundingClientRect();
    const width = Math.min(280, window.innerWidth - 24);
    $('reader-actions-menu').style.width = `${width}px`;
    $('reader-actions-menu').style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - width - 12))}px`;
    const height = $('reader-actions-menu').getBoundingClientRect().height;
    $('reader-actions-menu').style.top = `${Math.max(12, rect.bottom + height + 6 > window.innerHeight ? rect.top - height - 6 : rect.bottom + 6)}px`;
    if (!$('reader-delete').disabled) $('reader-delete').focus();
  }
  function finishDeletedStoryReader(ids) {
    for (const key of Object.keys(state.readerPositions)) if ([...ids].some(id => key === id || key.startsWith(`${id}:`))) delete state.readerPositions[key];
    if (ids.has(state.readerEditDraft?.storyId)) state.readerEditDraft = null;
    if (ids.has(state.current?.id)) state.current = null;
    if (!ids.has(state.readerId)) return;
    closeReaderActions(); state.readerId = null; $('reader-dialog').close(); setView('library');
  }
  function chapterRange(first, last) { return first === last ? t('Chapter {n}', { n: first }) : t('Chapters {n}–{m}', { n: first, m: last }); }
  // Story actions → Delete: the choices that apply to the open chapter, each naming what it affects.
  function openReaderDelete() {
    if (pendingDeletionBlocked()) { toast(t('Finish or save the current AI response before deleting.')); return; }
    const story = readerStory(), path = selectedPath(story), first = state.readerChapter + 1, end = path.entries.length;
    const several = story.paths.length > 1, label = pathLabel(story, path);
    const scoped = range => several ? t('{range}, only in {path}', { range, path: label }) : range;
    // Deleting the only chapter, or from the first one on, is deleting the storyline or story.
    const choices = {
      chapter: end > 1 && scoped(chapterRange(first, first)),
      chapters: first > 1 && first < end && scoped(chapterRange(first, end)),
      path: several && t('All of {path}. Other storylines stay.', { path: label }),
      story: several ? t('All {n} storylines', { n: story.paths.length }) : tn(end, '{n} chapter', '{n} chapters')
    };
    const offered = Object.keys(choices).filter(kind => choices[kind]);
    if (offered.length === 1) { confirmReaderRemoval('story'); return; }
    closeReaderActions();
    for (const kind of Object.keys(choices)) { $(`reader-delete-${kind}`).hidden = !choices[kind]; $(`reader-delete-${kind}-sub`).textContent = choices[kind] || ''; }
    $('reader-delete-dialog').showModal(); $('reader-delete-cancel').focus();
  }
  function confirmReaderRemoval(kind) {
    if (pendingDeletionBlocked()) { toast(t('Finish or save the current AI response before deleting.')); return; }
    const story = readerStory(), path = selectedPath(story), index = state.readerChapter;
    closeReaderActions(); if ($('reader-delete-dialog').open) $('reader-delete-dialog').close();
    if (kind === 'story') { confirmStoryDeletion(new Set([story.id]), story); return; }
    const end = path.entries.length, first = index + 1, label = pathLabel(story, path), several = story.paths.length > 1;
    const range = chapterRange(first, kind === 'chapter' ? first : end);
    state.readerRemoval = { storyId: story.id, pathId: path.id, label, kind, index, entries: JSON.stringify(path.entries) };
    $('reader-removal-title').textContent = kind === 'path' ? t('Delete {path}?', { path: label }) : t('Delete {range}?', { range });
    const title = activeVersion(activeChapter(story), story).title || story.title;
    $('reader-removal-message').textContent = kind === 'path'
      ? localize(`Delete “${label}”, containing ${end} ${end === 1 ? 'chapter' : 'chapters'}? Other storylines keep their chapters and explanations. Content unused by any remaining storyline is permanently deleted. This cannot be undone.`)
      : kind === 'chapter'
        ? several ? t('“{title}” will be deleted from {path}. Other storylines don’t change. This cannot be undone.', { title, path: label })
          : t('“{title}” will be deleted with its notes and explanations. This cannot be undone.', { title })
        : several ? t('{range} will be deleted from {path}. Other storylines don’t change. This cannot be undone.', { range, path: label })
          : t('{range} will be deleted with their notes and explanations. This cannot be undone.', { range });
    $('reader-removal-confirm').textContent = kind === 'path' ? t('Delete storyline') : kind === 'chapter' ? t('Delete chapter') : t('Delete chapters');
    $('reader-removal-error').textContent = '';
    $('reader-removal-dialog').showModal(); $('reader-removal-cancel').focus();
  }
  function removeReaderContent(target = state.readerRemoval) {
    if (!target || pendingDeletionBlocked()) { $('reader-removal-error').textContent = t('Finish or save the current AI response before deleting.'); return false; }
    const story = state.stories.find(item => item.id === target.storyId) || (state.current?.id === target.storyId ? state.current : null);
    const path = story?.paths?.find(item => item.id === target.pathId);
    if (state.readerId !== target.storyId || !['path', 'chapters', 'chapter'].includes(target.kind) || !path || JSON.stringify(path.entries) !== target.entries || target.kind === 'path' && story.paths.length < 2) {
      $('reader-removal-error').textContent = t('The story changed. Cancel and choose the action again.'); return false;
    }
    const before = { ...story }, candidate = JSON.parse(JSON.stringify(story));
    const nextPath = candidate.paths.find(item => item.id === path.id);
    if (target.kind !== 'path') {
      const one = target.kind === 'chapter', count = nextPath.entries.length;
      if (target.index < (one ? 0 : 1) || target.index >= count || count < 2) return false;
      nextPath.entries.splice(target.index, one ? 1 : count);
      if (one && nextPath.forkChapter > target.index + 1) nextPath.forkChapter--;
      if (nextPath.forkChapter > nextPath.entries.length) { delete nextPath.forkChapter; delete nextPath.parentPathId; delete nextPath.parentPathName; }
      candidate.activePathId = nextPath.id;
    } else {
      candidate.paths = candidate.paths.filter(item => item.id !== path.id);
      candidate.activePathId = candidate.paths[0].id;
    }
    try { pruneStoryContent(candidate); }
    catch { $('reader-removal-error').textContent = t('The story has incomplete chapter references. Cancel and reopen the story before trying again.'); return false; }
    Object.assign(story, candidate);
    try { persistReaderStory(story); }
    catch (error) {
      for (const key of Object.keys(story)) delete story[key]; Object.assign(story, before);
      $('reader-removal-error').textContent = localize(`${error.message} Try again to save the removal.`); return false;
    }
    // Clear positions referencing deleted paths/chapters; keep other paths' locations.
    for (const key of Object.keys(state.readerPositions)) {
      if (!key.startsWith(`${story.id}:`)) continue;
      const remaining = story.paths.find(item => key === `${story.id}:${item.id}`);
      if (!remaining || !remaining.entries.some(entry => entry.chapterId === state.readerPositions[key].chapterId)) delete state.readerPositions[key];
    }
    if (state.readerEditDraft?.storyId === story.id) state.readerEditDraft = null;
    clearExplanationSelection(); closeWordNote();
    // The chapter that took the deleted one's place, else the one before.
    state.readerChapter = target.kind === 'path' ? 0 : target.kind === 'chapter' ? Math.min(target.index, candidate.paths.find(item => item.id === path.id).entries.length - 1) : target.index - 1;
    $('reader-removal-dialog').close(); state.readerRemoval = null;
    updateReader(); readerPanel().scrollTop = 0; $('reader-actions-toggle').focus({ preventScroll: true });
    const removedCount = target.kind === 'chapter' ? 1 : path.entries.length - target.index;
    toast(target.kind !== 'path' ? tn(removedCount, '{n} chapter deleted', '{n} chapters deleted') : localize(`${target.label || pathLabel(story, path)} deleted`));
    return true;
  }
  // A rebuild captured its path; it may since have been deleted, so fall back to the captured name.
  function rebuildPathLabel(story, rebuild) {
    const captured = rebuild && story.paths?.find(item => item.id === rebuild.pathId);
    if (captured) return pathLabel(story, captured);
    if (!rebuild?.pathName) return pathLabel(story, selectedPath(story));
    return rebuild.pathName === 'Original' ? t('Main story') : pathLabel({paths: []}, {name: rebuild.pathName});
  }
  function profileSnapshot(story) {
    const version = state.readerId === story.id ? activeVersion(activeChapter(), story) : null;
    const key = languageKey(story.language), locale = resolveLocale(story.language);
    const level = version?.difficulty || state.standardizedLevels[key] || story.readingStartingPoint || story.difficulty || 'beginner';
    return { language: locale, readingStartingPoint: level, readingSelfReport: readingDescription(key, level), languageExpectations: state.languageExpectations[key] || '', profileVersion: PROFILE_DEFINITIONS.version };
  }
  // Title meta, chapter and path selectors and Previous/Next state for the displayed chapter; shared with in-place refreshes.
  function renderChapterNavigation(story) {
    const chapters = pathChapters(story);
    const meta = $('reader-title-meta'); meta.textContent = '';
    const summary = document.createElement('span'); summary.className = 'reader-meta-summary';
    summary.textContent = localize(`${LANGUAGES[languageKey(story.language)] || t(languageName(story.language)) || story.language} · Chapter ${state.readerChapter + 1} of ${chapters.length}`); meta.append(summary);
    if (story.paths.length > 1) {
      const name = document.createElement('span'); name.className = 'reader-meta-path';
      name.textContent = `· ${pathLabel(story, selectedPath(story))}`; name.title = pathLabel(story, selectedPath(story)); meta.append(name);
    }
    $('reader-chapter-label').textContent = localize(`Chapter ${state.readerChapter + 1}`);
    const select = $('chapter-select'); select.textContent = '';
    chapters.forEach((item, index) => { const option = document.createElement('option'); option.value = String(index); option.textContent = localize(`Chapter ${index + 1}`); select.append(option); });
    select.value = String(state.readerChapter);
    const path = selectedPath(story), pathList = $('path-list');
    if (pathList) {
      pathList.textContent = '';
      const disabled = Boolean(state.readerEditBusy || pathList.dataset?.disabled === 'true');
      story.paths.forEach(item => {
        const active = item.id === path.id;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = active ? 'storyline-option is-active' : 'storyline-option';
        button.setAttribute('role', 'radio');
        button.setAttribute('aria-checked', String(active));
        if (button.dataset) button.dataset.pathId = item.id;
        button.disabled = disabled;
        const text = document.createElement('span'); text.className = 'storyline-option-text';
        const name = document.createElement('span'); name.className = 'storyline-option-name'; name.textContent = pathLabel(story, item);
        const meta = document.createElement('span'); meta.className = 'storyline-option-meta';
        const count = item.entries?.length || 0;
        const countText = tn(count, '{n} chapter', '{n} chapters');
        meta.textContent = item.forkChapter ? localize(`From Chapter ${item.forkChapter} · ${countText}`) : countText;
        text.append(name, meta);
        button.append(text);
        if (active) {
          const check = document.createElement('span'); check.className = 'storyline-option-check'; check.setAttribute('aria-hidden', 'true'); check.textContent = '✓';
          button.append(check);
        }
        pathList.append(button);
      });
    }
    $('path-control').hidden = story.paths.length < 2;
    $('chapter-prev').disabled = state.readerChapter === 0; $('chapter-next').disabled = state.readerChapter >= chapters.length - 1;
    $('chapter-context-note').hidden = !path.uncertain;
    $('chapter-context-note').textContent = path.uncertain ? t('This older story has incomplete version history; its original continuity is uncertain.') : '';
  }
  function updateReader(keepNavigation = false) {
    renderCheckpointRecovery();
    if (!keepNavigation) closeReaderPanels();
    closeReaderActions();
    const story = readerStory(); if (!story) return;
    const chapters = pathChapters(story); state.readerChapter = Math.min(state.readerChapter, chapters.length - 1);
    const chapter = chapters[state.readerChapter], version = activeVersion(chapter);
    const speechVersionKey = `${story.id}:${chapter.id}:${version.id}`;
    if (state.speechVersionKey && state.speechVersionKey !== speechVersionKey) stopSpeech();
    state.speechVersionKey = speechVersionKey;
    renderReaderListen();
    const title = version.title || story.title, locale = resolveLocale(story.language) || SPEECH_LANGUAGES[story.language] || 'en', isJa = baseLanguage(story.language) === 'ja';
    annotatedText($('reader-title'), title, version.title ? version.titleSegments : story.titleSegments, { language: locale });
    $('reader-title').classList.toggle('hide-furigana', isJa && !state.furigana);
    requestAnimationFrame(fitReaderTitle);
    renderChapterNavigation(story);
    renderChapterBrief(story, chapter, version);
    closeWordNote();
    annotatedText($('reader-story'), version.story, version.storySegments, {
      language: locale,
      glossary: version.glossary || [],
      onNote: event => activateStoryText(event)
    });
    markParagraphGaps($('reader-story'));
    indexGlossaryTriggers($('reader-story'), version.story, version.glossary || []);
    renderStoryQuestion(version, locale);
    setReaderTextSize(state.readerFontSize);
    $('reader-story').classList.toggle('hide-furigana', isJa && !state.furigana);
    $('furigana-control').hidden = !isJa; $('furigana-toggle').checked = state.furigana;
    renderSavedHelp(chapter, version);
    startExposure(story, version);
    $('selection-toolbar').hidden = true;
    if ($('selection-listen-chip')) $('selection-listen-chip').hidden = true;
    state.readerSelection = null;
    renderPendingReaderResult();
    renderMemoryRebuild(); renderChapterRequest(); renderReaderActions(); renderReaderGeneration();
    renderChapterNotes();
    renderBookmarks();
    if (keepNavigation && !$('reader-navigation-panel').hidden) positionReaderPanel('navigation');
    updateReaderNavigation();
  }
  function renderChapterRequest() {
    const request = state.activeChapterRequest;
    const host = $('reader-chapter-status');
    host.hidden = !request || request.storyId !== state.readerId || Boolean(request.opened);
    // Re-inserting the card on every repaint would cancel a swipe on its warm-up mid-drag.
    if (!host.hidden && request.loading.parentNode !== host) host.append(request.loading);
    const kept = $('warmup-ready-reader'); if (kept?.dataset?.storyId) kept.hidden = kept.dataset.storyId !== String(state.readerId);
    if (typeof renderReaderGeneration === 'function') renderReaderGeneration();
  }
  function openReader(story) {
    closeStoryMenu();
    // An empty legacy chapters array must be replaced too, or synthesized paths would point at chapters that are not saved.
    state.readerId = story.id; if (!story.chapters?.length) story.chapters = normalizeChapters(story);
    clearExplanationSelection();
    const draft = state.readerEditDraft?.storyId === story.id && !state.readerEditDraft.dismissed ? state.readerEditDraft : null;
    if (draft?.pathId && story.paths?.some(path => path.id === draft.pathId)) story.activePathId = draft.pathId;
    const position = draft ? { chapterId: draft.chapterId } : state.readerPositions[`${story.id}:${selectedPath(story).id}`];
    state.readerChapter = Math.max(0, pathChapters(story).findIndex(chapter => chapter.id === position?.chapterId));
    $('reader-help-section').hidden = true;
    updateReader();
    const entry = { ...(history.state && typeof history.state === 'object' ? history.state : {}), lingomageReader: story.id, lingomageGuard: false };
    const adopted = adoptBackEntry();
    if (state.readerHistoryEntry || adopted) history.replaceState(entry, ''); else history.pushState(entry, '');
    state.readerHistoryEntry = true;
    selectionMenuRouter.reset(); $('reader-dialog').showModal(); usage.setReader({ storyId: story.id, language: languageKey(story.language) }); setReaderViewport({ width: window.innerWidth, height: window.innerHeight }); restoreReaderPosition(position); rememberReaderPosition(); rememberReaderLocation(); updateReaderNavigation(); placeBookmarks(); renderGenerationRecovery(); if (typeof renderReaderGeneration === 'function') { renderReaderGeneration(); if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => renderReaderGeneration()); } settingsFeedback.sync();
    if (draft) restoreEditDraft(); // above the reader, so only once the reader is open
  }
  $('reader-dialog').addEventListener('close', () => {
    usage.setReader(null); stopExposure();
    settingsFeedback.sync();
    if (!state.switchingReader) history.replaceState?.({ ...history.state, lingomageReader: null, lingomagePosition: null }, '');
    if (state.readerHistoryEntry && !state.switchingReader) { state.readerHistoryEntry = false; if (!releaseBackEntry()) history.back(); }
    for (const id of ['reader-delete-dialog', 'reader-removal-dialog']) if ($(id).open) $(id).close();
    if ($('continue-choice-dialog')?.open) $('continue-choice-dialog').close();
    if ($('reader-edit-dialog')?.open) $('reader-edit-dialog').close();
    if ($('reader-brief-dialog')?.open) $('reader-brief-dialog').close();
    closeReaderPanels(); closeReaderActions(); stopSpeech(); state.speechVersionKey = ''; closeWordNote(); rememberReaderPosition(); persistReaderPosition(); clearExplanationSelection();
    // setView starts every screen at the top; a Library that was already underneath keeps its place.
    const libraryScroll = $('view-library').classList.contains('active') ? window.scrollY : 0;
    setView('library'); window.scrollTo?.(0, libraryScroll);
  });
  window.addEventListener('popstate', () => {
    if (!$('reader-dialog').open) return;
    // Back first closes what is open over the story (a dialog, the vocabulary note, a menu or panel) and restores the
    // reader's history entry, so a later Back leaves the reader.
    const noteOpen = !$('word-note-popover').hidden;
    if (closeTopLayer() || noteOpen) {
      if (noteOpen) closeWordNote(true);
      history.pushState({ ...(history.state && typeof history.state === 'object' ? history.state : {}), lingomageReader: state.readerId }, '');
      return;
    }
    state.readerHistoryEntry = false;
    $('reader-dialog').close();
  });
  readerPanel().addEventListener('scroll', event => {
    if (event.target !== readerPanel()) return;
    if (readerPositionLocked()) return;
    // Resizing prose can emit scroll events through reflow/scroll anchoring.
    // Keep the native range mounted and still while its preferences panel is open.
    if (!restoringPathPosition && $('reader-preferences-panel').hidden) closeReaderPanels();
    closeReaderActions(); updateReaderNavigation(); updateBookmarkButton(); rememberReaderPosition();
  });
  function sentenceContext(text, start, end) {
    const boundary = /[.!?。！？\n]/u;
    let left = Math.min(start, text.length) - 1;
    while (left >= 0 && !boundary.test(text[left])) left--;
    let right = Math.min(end, text.length);
    while (right < text.length && !boundary.test(text[right])) right++;
    return text.slice(left + 1, Math.min(text.length, right + 1)).trim();
  }
  return {
    activeChapter, activeVersion, closeReaderActions, closeReaderPanels, closeWordNote, confirmReaderRemoval,
    createInlineListenButton, ensureStoryPaths, finishDeletedStoryReader, keepReaderLocation, loadReaderPositions,
    normalizeChapters, openReader, openReaderDelete, pathChapters, pendingSummaryCount, persistReaderPosition, positionReaderPanel,
    prepareStoryMemory, profileSnapshot, readerPanel, readerPanels, readerStory, rebuildPathLabel, recentProse,
    rememberReaderPosition, removeReaderContent, renderChapterNavigation, renderChapterRequest,
    renderReaderActions, restoreReaderPosition, selectedPath, sentenceContext, setReaderTextSize,
    setReaderViewport, setRestoringPathPosition, showWordNote, storyContextReady, toggleReaderActions,
    updateReader, updateReaderNavigation
  };
}
