// Bookmarks: passages the learner marks in a chapter version, as a ribbon beside the text, a list in the
// chapter panel and the bar button that adds or removes one near the top of the view.
import { t } from '../core/i18n.js';
import { resolveLocale } from '../core/locales.js';
import { speechUnits } from './reader-player.js';
import { lineClears } from './reader-position.js';

const SNIPPET = 90;
const sameMark = (a, b) => a.chapterId === b.chapterId && a.versionId === b.versionId && a.textOffset === b.textOffset;

export function bookmarkSnippet(text, offset) {
  const rest = text.slice(offset, offset + SNIPPET * 2).replace(/\s+/gu, ' ').trim();
  return rest.length > SNIPPET ? `${[...rest].slice(0, SNIPPET).join('').trim()}…` : rest;
}

// The storyline's bookmarks in reading order. A bookmark belongs to one chapter version, so storylines
// sharing that version share it; one whose version or passage is gone is left out.
export function pathBookmarks(story, path, versionOf) {
  const result = [];
  path.entries.forEach((entry, chapterIndex) => {
    const text = versionOf(entry)?.story || '';
    const marks = (Array.isArray(story.bookmarks) ? story.bookmarks : []).filter(mark => mark?.chapterId === entry.chapterId && mark.versionId === entry.versionId &&
      Number.isInteger(mark.textOffset) && mark.textOffset >= 0 && mark.textOffset < text.length);
    for (const mark of marks.sort((a, b) => a.textOffset - b.textOffset)) result.push({ mark, chapterIndex, snippet: bookmarkSnippet(text, mark.textOffset) });
  });
  return result;
}

export function createReaderBookmarks({
  $, activeChapter, activeVersion, normalizeChapters, onChange = () => {}, openBookmark, persistReaderStory,
  positionReaderPanel, readableArea, readerStory, selectedPath, state, textOffsetAt, textOffsetRect, toast
}) {
  const versionOf = story => entry => normalizeChapters(story).find(chapter => chapter.id === entry.chapterId)?.versions.find(version => version.id === entry.versionId);
  const listed = story => pathBookmarks(story, selectedPath(story), versionOf(story));
  // Distance of each visible chapter's bookmark from the top of the text, measured once per layout.
  let placed = [];
  function bookmarkPlaces() { return placed; }
  function storyTop() { return $('reader-story').getBoundingClientRect().top; }
  // A bookmark is added and removed in the upper half of the text in view, so a second passage further on
  // can be marked while the first is still visible.
  function markInReach() {
    const { top, bottom } = readableArea(), origin = storyTop(), middle = (top + bottom) / 2;
    return placed.find(({ y, height }) => lineClears(origin + y, height, top) && origin + y < middle)?.mark || null;
  }
  // The first sentence starting in the upper half of the view, else the first line the navigation row leaves uncovered.
  function passageInView() {
    const text = activeVersion().story || '', { top, bottom } = readableArea(), middle = (top + bottom) / 2;
    const line = textOffsetAt(top);
    if (line === null) return null;
    const starts = speechUnits('', text, resolveLocale(readerStory().language) || 'en').map(unit => unit.start);
    const sentence = starts.find(start => start >= line), rect = sentence === undefined ? null : textOffsetRect(sentence);
    return rect && rect.top < middle ? sentence : line;
  }
  function updateBookmarkButton() {
    const button = $('reader-bookmark'), { top } = readableArea();
    const pressed = Boolean(markInReach());
    button.setAttribute('aria-pressed', String(pressed));
    // Below the story (explanations) there is no passage to mark.
    button.disabled = !pressed && textOffsetAt(top) === null;
  }
  function renderList() {
    const story = readerStory(), list = $('bookmark-list'), items = listed(story);
    $('bookmark-control').hidden = !items.length; list.textContent = '';
    for (const { mark, chapterIndex, snippet } of items) {
      const row = document.createElement('div'), open = document.createElement('button'), remove = document.createElement('button');
      row.className = 'bookmark-row';
      open.type = 'button'; open.className = 'bookmark-open';
      const passage = document.createElement('span'), place = document.createElement('span');
      passage.className = 'bookmark-passage'; passage.lang = resolveLocale(story.language) || ''; passage.textContent = snippet;
      place.className = 'bookmark-place'; place.textContent = t('Chapter {n}', { n: chapterIndex + 1 });
      open.append(passage, place);
      open.addEventListener('click', () => openBookmark(mark, chapterIndex));
      remove.type = 'button'; remove.className = 'icon-btn bookmark-remove'; remove.textContent = '×';
      remove.setAttribute('aria-label', t('Remove bookmark')); remove.title = t('Remove bookmark');
      remove.addEventListener('click', () => {
        const index = [...list.children].indexOf(row);
        if (!save(marks => marks.filter(item => !sameMark(item, mark)))) return;
        if ($('reader-navigation-panel').hidden) return;
        positionReaderPanel('navigation');
        (list.children[Math.min(index, list.children.length - 1)]?.querySelector('.bookmark-remove') || $('chapter-select')).focus({ preventScroll: true });
      });
      row.append(open, remove); list.append(row);
    }
  }
  // Ribbons sit in their own layer before the text: the story's DOM, offsets, selection and copy stay untouched.
  function placeBookmarks() {
    const story = readerStory(), layer = $('reader-bookmark-marks'); if (!story) return;
    const chapter = activeChapter(story), version = activeVersion(chapter, story), origin = storyTop(), base = layer.getBoundingClientRect().top;
    layer.textContent = ''; placed = [];
    for (const { mark } of listed(story)) {
      if (mark.chapterId !== chapter.id || mark.versionId !== version.id) continue;
      const rect = textOffsetRect(mark.textOffset); if (!rect) continue;
      placed.push({ mark, y: rect.top - origin, height: rect.height });
      const ribbon = document.createElement('span'); ribbon.className = 'bookmark-ribbon';
      ribbon.style.top = `${rect.top + rect.height / 2 - base}px`; layer.append(ribbon);
    }
    updateBookmarkButton(); onChange();
  }
  function renderBookmarks() { renderList(); placeBookmarks(); }
  function save(change) {
    const story = readerStory(), before = story.bookmarks;
    const next = change(Array.isArray(before) ? before : []);
    if (next.length) story.bookmarks = next; else delete story.bookmarks;
    try { persistReaderStory(story); }
    catch (error) { if (before === undefined) delete story.bookmarks; else story.bookmarks = before; toast(error.message, { error: true }); return false; }
    renderBookmarks(); return true;
  }
  function toggleBookmark() {
    const story = readerStory(); if (!story) return;
    const existing = markInReach();
    if (existing) { save(marks => marks.filter(mark => !sameMark(mark, existing))); return; }
    const textOffset = passageInView(); if (textOffset === null) return;
    const chapter = activeChapter(story), mark = { chapterId: chapter.id, versionId: activeVersion(chapter, story).id, textOffset, createdAt: new Date().toISOString() };
    save(marks => [...marks.filter(item => !sameMark(item, mark)), mark]);
  }
  $('reader-bookmark').addEventListener('click', toggleBookmark);
  return { bookmarkPlaces, placeBookmarks, renderBookmarks, toggleBookmark, updateBookmarkButton };
}
