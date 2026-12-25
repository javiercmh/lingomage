// Bookmarks and the reader scrollbar, through the production factories with a text laid out on a fixed grid.
import assert from 'node:assert/strict';
import { deps, loadFactory, stubDom } from './support/factory-harness.mjs';
import { bookmarkSnippet, pathBookmarks } from '../js/reader/reader-bookmarks.js';
import { createStoryModel } from '../js/core/story-model.js';
import { storyForExport } from '../js/screens/story-share.js';

const createReaderBookmarks = await loadFactory('js/reader/reader-bookmarks.js', 'createReaderBookmarks');
const createReaderScrollbar = await loadFactory('js/reader/reader-scrollbar.js', 'createReaderScrollbar');

// Sentences of 40 characters, 20 characters and 20px per line: sentence n starts at line 2n.
const text = Array.from({ length: 60 }, (_, n) => `Satz ${String(n).padStart(2, '0')} ${'x'.repeat(30)}. `).join('');
const makeStory = () => ({
  id: 's', language: 'de', activePathId: 'main',
  chapters: ['a', 'b'].map(id => ({ id, activeVersionId: `${id}1`, versions: [1, 2].map(n => ({ id: `${id}${n}`, story: text })) })),
  paths: [{ id: 'main', entries: [{ chapterId: 'a', versionId: 'a1' }, { chapterId: 'b', versionId: 'b1' }] },
    { id: 'alt', entries: [{ chapterId: 'a', versionId: 'a1' }, { chapterId: 'b', versionId: 'b2' }] }]
});

function setup() {
  const dom = stubDom(), { $ } = dom, story = makeStory(), saves = [], toasts = [], opened = [];
  globalThis.document = dom.document; globalThis.requestAnimationFrame = fn => { fn(); return 0; }; globalThis.cancelAnimationFrame = () => {};
  const state = { stories: [story], readerId: 's', readerChapter: 0 }, control = { fail: false };
  const view = { top: 100, bottom: 500 }, panel = $('panel');
  Object.assign(panel, { scrollTop: 0, clientHeight: 500, scrollHeight: 3000, getBoundingClientRect: () => ({ top: 0, bottom: 500 }) });
  const height = Math.ceil(text.length / 20) * 20, storyTop = () => 100 - panel.scrollTop;
  $('reader-dialog').open = true; $('reader-navigation-panel').hidden = true;
  $('reader-story').getBoundingClientRect = () => ({ top: storyTop(), bottom: storyTop() + height });
  $('reader-bookmark-marks').getBoundingClientRect = () => ({ top: storyTop() });
  const rectOf = offset => { const top = storyTop() + Math.floor(offset / 20) * 20; return { top, bottom: top + 20, height: 20 }; };
  const model = createStoryModel({ state, readerStory: () => story });
  let renderTicks = () => {};
  const bookmarks = createReaderBookmarks(deps({
    ...model, $, state, readerStory: () => story, readableArea: () => view, textOffsetRect: rectOf,
    textOffsetAt: y => { const offset = Math.max(0, Math.floor((y - storyTop() + 10) / 20) * 20); return offset < text.length ? offset : null; },
    persistReaderStory() { if (control.fail) throw Error('disk'); saves.push(JSON.parse(JSON.stringify(story.bookmarks ?? null))); },
    toast: message => toasts.push(message), openBookmark: (mark, index) => opened.push([mark.textOffset, index]), onChange: () => renderTicks()
  }));
  const scrollbar = createReaderScrollbar({ $, bookmarkPlaces: bookmarks.bookmarkPlaces, passageAtTop: () => 'passage', readableArea: () => view, readerPanel: () => panel, readerPositionLocked: () => false });
  renderTicks = scrollbar.renderTicks;
  return { $, dom, story, state, panel, control, saves, toasts, opened, bookmarks, scrollbar, height };
}

{
  const s = setup(), { $, story } = s, button = $('reader-bookmark');
  s.bookmarks.renderBookmarks();
  assert.equal(button.getAttribute('aria-pressed'), 'false'); assert.equal($('bookmark-control').hidden, true, 'no empty section');

  // Line 3 is the second line of sentence 1, so the next sentence start (2) is marked.
  s.panel.scrollTop = 60; button.dispatch('click');
  assert.deepEqual(story.bookmarks.map(({ chapterId, versionId, textOffset }) => [chapterId, versionId, textOffset]), [['a', 'a1', 80]]);
  assert.equal(button.getAttribute('aria-pressed'), 'true'); assert.equal($('bookmark-control').hidden, false);
  assert.equal(story.lastActivityAt, undefined, 'marking a place is not story activity');

  // Out of reach in the lower half: a second place can be marked; the same button removes the one in reach.
  s.panel.scrollTop = 0; s.bookmarks.updateBookmarkButton(); assert.equal(button.getAttribute('aria-pressed'), 'true');
  s.panel.scrollTop = 1000; s.bookmarks.updateBookmarkButton(); assert.equal(button.getAttribute('aria-pressed'), 'false');
  button.dispatch('click'); assert.deepEqual(story.bookmarks.map(mark => mark.textOffset), [80, 1000]);
  button.dispatch('click'); assert.deepEqual(story.bookmarks.map(mark => mark.textOffset), [80]);

  // A failed save changes nothing and says why.
  s.control.fail = true; button.dispatch('click');
  assert.deepEqual(story.bookmarks.map(mark => mark.textOffset), [80]); assert.deepEqual(s.toasts, ['disk']); s.control.fail = false;

  // Nothing to mark below the text.
  s.panel.scrollTop = s.height + 50; s.bookmarks.updateBookmarkButton(); assert.equal(button.disabled, true);

  // Opening from the list names the chapter; removing the last one drops the field and the section.
  const [open, remove] = $('bookmark-list').children.at(-1).children;
  open.dispatch('click'); assert.deepEqual(s.opened, [[80, 0]]);
  remove.dispatch('click'); assert.equal('bookmarks' in story, false); assert.equal($('bookmark-control').hidden, true);
  console.log('PASS bookmarks: mark, unmark, second place, failed save, list');
}

{
  const story = makeStory(), versionOf = entry => story.chapters.find(c => c.id === entry.chapterId).versions.find(v => v.id === entry.versionId);
  const mark = (chapterId, versionId, textOffset) => ({ chapterId, versionId, textOffset });
  story.bookmarks = [mark('b', 'b1', 40), mark('b', 'b2', 0), mark('a', 'a1', 80), mark('a', 'a1', 0), mark('a', 'a1', 99999), mark('x', 'x', 0), null];
  const places = path => pathBookmarks(story, path, versionOf).map(item => [item.chapterIndex, item.mark.versionId, item.mark.textOffset]);
  assert.deepEqual(places(story.paths[0]), [[0, 'a1', 0], [0, 'a1', 80], [1, 'b1', 40]]);
  assert.deepEqual(places(story.paths[1]), [[0, 'a1', 0], [0, 'a1', 80], [1, 'b2', 0]], 'storylines share bookmarks only in shared versions');
  assert.equal('bookmarks' in storyForExport(story), false, 'bookmarks are reading data and never leave in a story file');
  const model = createStoryModel({ state: {}, readerStory: () => story });
  story.paths.pop(); model.pruneStoryContent(story);
  assert.deepEqual(story.bookmarks.map(item => item.versionId), ['b1', 'a1', 'a1', 'a1'], 'deleted versions take their bookmarks with them');
  assert.equal(bookmarkSnippet('Eins.\n\nZwei.', 0), 'Eins. Zwei.'); assert(bookmarkSnippet(text, 0).endsWith('…'));
  console.log('PASS bookmarks: storylines, export, pruning, damaged records');
}

{
  const s = setup(), { $, panel } = s, handle = $('reader-scroll-handle'), bar = $('reader-scrollbar');
  const range = s.height - 400; // the last line reaches the bottom of the view
  bar.getBoundingClientRect = () => ({ top: 100, height: 448 }); handle.getBoundingClientRect = () => ({ top: 100, height: 48 });
  s.story.bookmarks = [{ chapterId: 'a', versionId: 'a1', textOffset: 1200 }]; s.bookmarks.renderBookmarks();
  assert.equal(bar.hidden, false); assert.equal($('reader-scroll-ticks').children.length, 1);

  const at = clientY => handle.dispatch('pointermove', { pointerId: 1, clientY });
  at(300); assert.equal(panel.scrollTop, 0, 'moving without pressing does nothing');
  handle.dispatch('pointerdown', { pointerId: 1, clientY: 124, button: 0 }); assert.equal($('reader-scroll-bubble').hidden, false);
  at(224); assert.equal(Math.round(panel.scrollTop), range / 4); assert.equal(handle.getAttribute('aria-valuetext'), '25%');
  // The bookmarked line rests 14px below the navigation row; the handle stops there when it comes close.
  const marked = 1200 - 14; at(124 + marked / range * 400 + 6); assert.equal(Math.round(panel.scrollTop), marked);
  at(9999); assert.equal(panel.scrollTop, range); assert.equal(handle.getAttribute('aria-valuenow'), '100');
  handle.dispatch('pointerup'); assert.equal($('reader-scroll-bubble').hidden, true);
  at(124); assert.equal(panel.scrollTop, range, 'released');
  handle.dispatch('keydown', { key: 'Home' }); assert.equal(panel.scrollTop, 0);
  handle.dispatch('keydown', { key: 'PageDown' }); assert.equal(Math.round(panel.scrollTop), range / 10);

  $('reader-story').getBoundingClientRect = () => ({ top: 100, bottom: 520 }); panel.scrollTop = 0; s.scrollbar.updateScrollbar(); assert.equal(bar.hidden, true, 'text that all but fits has no scrollbar');
  $('reader-story').getBoundingClientRect = () => ({ top: 100, bottom: 700 }); s.scrollbar.updateScrollbar(); assert.equal(bar.hidden, false, 'under half a screen off view still has one');
  $('reader-dialog').dispatch('close');
  console.log('PASS reader scrollbar: drag, bookmark stops, keys, short text');
}

{
  // Lines of 20 characters and 20px. As in the browser, a paragraph gap's second line break reports a box
  // one line below the paragraph it precedes (the gap's negative margin).
  const createReaderPosition = await loadFactory('js/reader/reader-position.js', 'createReaderPosition');
  const { $, document } = stubDom(), line = 'x'.repeat(20), story = `${line}\n\n${line}${line}\n\n${line}`;
  const tops = [...story].map((c, i) => i < 20 ? 0 : i === 20 ? 0 : i === 21 ? 50 : i < 42 ? 30 : i < 62 ? 50 : i === 62 ? 50 : i === 63 ? 100 : 80);
  const root = $('reader-story'), node = { nodeValue: story }; root.textContent = story;
  globalThis.NodeFilter = { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 };
  document.createTreeWalker = () => { let done = false; return { nextNode: () => done ? null : (done = true, node) }; };
  document.createRange = () => ({ setStart(_, at) { this.at = at; }, setEnd() {}, getBoundingClientRect() { return { top: tops[this.at], bottom: tops[this.at] + 20, height: 20 }; } });
  globalThis.document = document;
  const { textOffsetAt, textOffsetRect } = createReaderPosition(deps({ $, activeVersion: () => ({ story }) }));
  for (let y = 0; y <= 80; y++) assert(textOffsetRect(textOffsetAt(y)).top + 2.5 >= y, `the line found at ${y} is not covered`);
  assert.equal(textOffsetRect(textOffsetAt(10)).top, 30, 'a half covered line is skipped');
  assert.equal(textOffsetRect(textOffsetAt(40)).top, 50, 'a paragraph gap never leads back to a covered line');
  assert.equal(textOffsetAt(95), null, 'no whole line left');
  console.log('PASS reader position: first uncovered line across paragraph gaps');
}
