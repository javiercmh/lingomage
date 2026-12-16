// Reader → chapter brief: chips under the title show the request the chapter was written from (the first chapter's
// story idea when it had none) and the learning goal of an older chapter. Either chip opens a read-only sheet with the
// full text and Rewrite with these, which opens the edit panel filled in with that text. Editing happens only in that panel.
import { localize, t } from '../core/i18n.js';
import { chapterDirection, chapterGoal, chapterRequest } from '../core/story-model.js';

export function createChapterBrief({ $, pathChapters, readerStory, showEditPanel, state }) {
  let shown = null, trigger = null;

  function renderChapterBrief(story, chapter, version) {
    const index = pathChapters(story).indexOf(chapter);
    const goal = chapterGoal(story, version), direction = chapterDirection(story, version, index);
    shown = { goal, direction, request: chapterRequest(story, version, index), version, index };
    $('reader-brief-goal').hidden = !goal;
    $('reader-brief-goal-text').textContent = goal;
    $('reader-brief-direction').hidden = !direction.text;
    $('reader-brief-direction-label').textContent = direction.kind === 'idea' ? t('Story idea:') : t('Story direction:');
    $('reader-brief-direction-text').textContent = direction.text;
    $('reader-brief').hidden = !goal && !direction.text;
    if ($('reader-brief-dialog').open) fillSheet();
  }

  function fillSheet() {
    const { goal, direction, version, index } = shown;
    $('reader-brief-title').textContent = localize(`Chapter ${index + 1}`);
    $('reader-brief-subtitle').textContent = [version.difficulty, version.scope === 'chapter' ? t('Chapter') : version.scope ? t('Scene') : ''].filter(Boolean).join(' · ');
    $('reader-brief-goal-section').hidden = !goal;
    $('reader-brief-goal-full').textContent = goal;
    $('reader-brief-direction-section').hidden = !direction.text;
    $('reader-brief-direction-heading').textContent = direction.kind === 'idea' ? t('Story idea') : t('Story direction');
    $('reader-brief-direction-full').textContent = direction.text;
    const busy = Boolean(state.readerEditBusy);
    $('reader-brief-rewrite').disabled = busy;
  }

  function openBrief(from) {
    if (!shown || !readerStory()) return;
    trigger = from; fillSheet();
    $('reader-brief-dialog').showModal();
    $('reader-brief-close').focus();
  }
  // The panel gets what the sheet shows: the request (the story idea for a first chapter without one) and any goal.
  function rewriteWithBrief() {
    const values = { prompt: shown.request };
    trigger = null; $('reader-brief-dialog').close();
    showEditPanel('rewrite', 'append', values);
  }

  $('reader-brief-goal').addEventListener('click', () => openBrief($('reader-brief-goal')));
  $('reader-brief-direction').addEventListener('click', () => openBrief($('reader-brief-direction')));
  $('reader-brief-close').addEventListener('click', () => $('reader-brief-dialog').close());
  $('reader-brief-dialog').addEventListener('click', event => { if (event.target === $('reader-brief-dialog')) $('reader-brief-dialog').close(); });
  $('reader-brief-dialog').addEventListener('close', () => { const from = trigger; trigger = null; from?.focus?.({ preventScroll: true }); });
  $('reader-brief-rewrite').addEventListener('click', rewriteWithBrief);

  return { renderChapterBrief };
}
