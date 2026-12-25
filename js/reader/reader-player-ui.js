// Reader: the sentence-level listening player (controls at the bottom, spoken-sentence highlight, following, speed).
// Playback itself is js/reader/reader-player.js.
import { localize, t } from '../core/i18n.js';
import { speechUnits, createReaderPlayer, canonicalRange, canonicalOffsetFromPoint, unitIndexForOffset } from './reader-player.js';
import { speech } from '../bridge.js';
import { resolveLocale } from '../core/locales.js';

// A scroll this soon after a wheel, touch or scroll key is the learner's; other scrolls are the app's own.
const HAND_SCROLL_MS = 400;
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

export function createReaderPlayerUi({
  $, SPEECH_LANGUAGES, clearExplanationSelection, closeWordNote, readerPanel, state, stopSpeech, toast,
  trackedSpeech, trySaveSettings
}) {
  let playerScrubbing = false, handScrollAt = -Infinity;
  const PLAYER_ICON_LABELS = { paused: [t('Resume'), t('Resume listening')], playing: [t('Pause'), t('Pause listening')] };
  // One panel at a time shows above the pill; Follow along takes that place when none is open.
  const PLAYER_PANELS = [['player-rate', 'player-speeds'], ['player-position', 'player-jump']];
  async function runReaderPlayer(story, version, isCurrent, options = {}) {
    const language = resolveLocale(story.language) || SPEECH_LANGUAGES[story.language];
    const units = speechUnits(version.title || story.title, version.story, language);
    const player = createReaderPlayer({ speech: trackedSpeech, units, language, rate: state.speechRate, onChange: renderPlayer,
      onError: error => { if (isCurrent()) toast(localize(`Could not play audio: ${error.message}`)); } });
    state.player = player; state.playerUnits = units; state.playerRate = state.speechRate; state.following = true;
    $('player-jump-text').lang = language || '';
    playerScrubbing = false; renderPlayerRate(); showPlayerPanel(null);
    player.play(options.startIndex ?? 0);
    await player.done;
    if (state.player === player) { state.player = null; state.playerUnits = []; renderPlayer({ state: 'idle' }); }
  }
  function clearSpeechHighlight() { if (typeof CSS !== 'undefined' && CSS.highlights) CSS.highlights.delete('speaking'); }
  function speechRange(unit) {
    if (unit.source === 'title') {
      return canonicalRange($('reader-title'), unit.start, unit.end);
    }
    return canonicalRange($('reader-story'), unit.start, unit.end);
  }
  function currentRange() {
    const unit = state.player && state.playerUnits[state.player.snapshot.index];
    return unit ? speechRange(unit) : null;
  }
  const isActive = mode => mode === 'playing' || mode === 'paused';
  // The position as shown: the sentence being chosen while the slider moves, else the spoken one.
  function renderPosition(index, count) {
    $('player-count').textContent = `${index + 1}/${count}`;
    $('player-jump-text').textContent = state.playerUnits[index]?.text || '';
    $('player-scrub').setAttribute('aria-valuetext', localize(`Sentence ${index + 1} of ${count}`));
  }
  function renderPlayer({ state: mode, index = 0, count = 0 }) {
    const active = isActive(mode);
    $('reader-player').hidden = !active; readerPanel().classList.toggle('has-player', active);
    if (!active) { playerScrubbing = false; showPlayerPanel(null); clearSpeechHighlight(); return; }
    const toggle = $('player-toggle'), [label, title] = PLAYER_ICON_LABELS[mode];
    toggle.dataset.paused = String(mode === 'paused'); toggle.setAttribute('aria-label', label); toggle.title = title;
    $('player-close').hidden = mode !== 'paused';
    const scrub = $('player-scrub'); scrub.max = String(count);
    if (!playerScrubbing) { scrub.value = String(index + 1); renderPosition(index, count); }
    const unit = state.playerUnits[index], range = unit && speechRange(unit);
    if (range && typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight === 'function') CSS.highlights.set('speaking', new Highlight(range));
    if (range && state.following && mode === 'playing' && !followingWaits()) followSpeech(range);
    renderPlayerFollow();
  }
  // The learner is reading or choosing something at this place, so the page stays until that is closed.
  function followingWaits() {
    const selection = window.getSelection?.();
    return Boolean((selection && !selection.isCollapsed) || !$('selection-toolbar').hidden || !$('word-note-popover').hidden ||
      !$('story-question-return').hidden || !$('reader-actions-menu').hidden || !$('reader-navigation-panel').hidden ||
      !$('reader-preferences-panel').hidden);
  }
  // The part of the reader between the pinned chapter bar and whatever the player shows.
  function visibleArea() {
    const box = readerPanel().getBoundingClientRect();
    return { top: Math.max(box.top, $('reader-navigation-bar').getBoundingClientRect().bottom), bottom: Math.min(box.bottom, $('reader-player').getBoundingClientRect().top) };
  }
  function followSpeech(range = currentRange()) {
    if (!range) return;
    const area = visibleArea(), rect = range.getBoundingClientRect(), top = area.top + 16, bottom = area.bottom - 16;
    if (rect.top >= top && rect.bottom <= bottom) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // A fifth of the way down, or higher for a sentence that would not fit from there.
    const lead = Math.max(0, Math.min((bottom - top) * .2, bottom - top - (rect.bottom - rect.top)));
    readerPanel().scrollBy({ top: rect.top - (top + lead), behavior: reduce ? 'auto' : 'smooth' });
  }
  function renderPlayerFollow() {
    const button = $('player-follow'), active = isActive(state.player?.snapshot.state);
    button.hidden = !active || Boolean(state.following) || PLAYER_PANELS.some(([, id]) => !$(id).hidden);
    if (button.hidden) return;
    const range = currentRange(), rect = range?.getBoundingClientRect(), area = visibleArea();
    $('player-follow-arrow').textContent = !rect ? '' : rect.bottom <= area.top ? '↑ ' : rect.top >= area.bottom ? '↓ ' : '';
  }
  function resumeFollowing() { state.following = true; renderPlayerFollow(); followSpeech(); }
  function stopFollowing() { if (!state.player || !state.following) return; state.following = false; renderPlayerFollow(); }
  function renderPlayerRate() {
    $('player-rate-value').textContent = `${state.speechRate}×`;
    for (const button of $('player-speeds').querySelectorAll('button')) button.setAttribute('aria-pressed', String(Number(button.dataset.rate) === state.speechRate));
  }
  function showPlayerPanel(open) {
    for (const [button, panel] of PLAYER_PANELS) {
      $(panel).hidden = panel !== open; $(button).setAttribute('aria-expanded', String(panel === open));
    }
    renderPlayerFollow();
  }
  // Closes the open speeds or slider; false when there was nothing to close (Back and Escape then go on).
  function closePlayerPanel() {
    const open = PLAYER_PANELS.find(([, panel]) => !$(panel).hidden); if (!open) return false;
    const focused = $(open[1]).contains(document.activeElement);
    showPlayerPanel(null);
    if (focused) $(open[0]).focus({ preventScroll: true });
    return true;
  }
  function announceSentence() { const { index, count } = state.player.snapshot; $('player-live').textContent = localize(`Sentence ${index + 1} of ${count}`); }
  // The learner's own move always brings the sentence into view. Following is off during it, so the page scrolls once.
  function moveAndFollow(move) { state.following = false; move(); resumeFollowing(); }
  function moveTo(position) { moveAndFollow(() => state.player.seek(position)); announceSentence(); }
  for (const [button, panel] of PLAYER_PANELS) $(button).addEventListener('click', () => showPlayerPanel($(panel).hidden ? panel : null));
  $('player-toggle').addEventListener('click', () => {
    const player = state.player; if (!player) return;
    if (player.snapshot.state === 'playing') { player.pause(); return; }
    moveAndFollow(() => player.resume());
  });
  // The slider stays open: these two are its fine adjustment in a long chapter.
  for (const [id, step] of [['player-prev', -1], ['player-next', 1]]) $(id).addEventListener('click', () => {
    if (!state.player) return;
    if (!$('player-speeds').hidden) showPlayerPanel(null);
    moveTo(state.player.snapshot.index + step);
  });
  $('player-close').addEventListener('click', () => stopSpeech(true));
  $('player-follow').addEventListener('click', resumeFollowing);
  $('player-scrub').addEventListener('input', event => { playerScrubbing = true; renderPosition(Number(event.target.value) - 1, Number(event.target.max)); });
  $('player-scrub').addEventListener('change', event => { playerScrubbing = false; if (state.player) moveTo(Number(event.target.value) - 1); });
  // Dragging back to where it started sends no change, so the end of the drag puts the position back in step.
  for (const type of ['pointerup', 'pointercancel', 'blur']) $('player-scrub').addEventListener(type, () => setTimeout(() => {
    if (!playerScrubbing) return;
    playerScrubbing = false; if (state.player) renderPlayer(state.player.snapshot);
  }, 0));
  $('player-speeds').addEventListener('click', event => {
    const rate = Number(event.target.closest('button')?.dataset.rate); if (!rate) return;
    closePlayerPanel();
    if (rate === state.speechRate) return;
    state.speechRate = rate; state.playerRate = rate; renderPlayerRate(); state.player?.setRate(rate);
    // A failed save restores the saved speed on the button and the playing utterance (syncSettingsControls).
    trySaveSettings();
  });
  let suppressStoryJump = false;
  $('reader-story').addEventListener('pointerdown', () => {
    suppressStoryJump = Boolean(
      !window.getSelection()?.isCollapsed ||
      !$('selection-toolbar').hidden ||
      !$('word-note-popover').hidden ||
      PLAYER_PANELS.some(([, panel]) => !$(panel).hidden) ||
      !$('reader-actions-menu').hidden ||
      !$('reader-navigation-panel').hidden ||
      !$('reader-preferences-panel').hidden
    );
  });
  $('reader-story').addEventListener('click', event => {
    const skip = suppressStoryJump;
    suppressStoryJump = false;
    if (skip || !isActive(state.player?.snapshot.state) || !state.playerUnits?.length) return;
    if (event.defaultPrevented || !window.getSelection()?.isCollapsed) return;
    const target = event.target?.nodeType === 3 ? event.target.parentElement : event.target;
    if (!target || target.closest('.gloss-note-trigger, mark.explained-expression, button, a, input, textarea, select')) return;
    const offset = canonicalOffsetFromPoint($('reader-story'), event.clientX, event.clientY);
    if (offset < 0) return;
    const index = unitIndexForOffset(state.playerUnits, offset);
    if (index < 0) return;
    if (index === state.player.snapshot.index) resumeFollowing(); else moveTo(index);
  });
  const inPlayer = event => Boolean(event.target.closest?.('#reader-player'));
  // Runs after the story's own pointerdown, so the tap that closes a panel does not also jump.
  readerPanel().addEventListener('pointerdown', event => { if (state.player && !inPlayer(event)) showPlayerPanel(null); });
  // Scrolling by hand stops following until the learner plays, jumps or taps Follow along. A touch that does not
  // scroll (a long press on a word) changes nothing.
  const noteHand = event => { if (!inPlayer(event)) handScrollAt = Date.now(); };
  for (const type of ['wheel', 'touchmove']) readerPanel().addEventListener(type, noteHand, { passive: true });
  readerPanel().addEventListener('keydown', event => { if (SCROLL_KEYS.has(event.key)) noteHand(event); });
  readerPanel().addEventListener('scroll', () => {
    if (!state.player) return;
    if (Date.now() - handScrollAt < HAND_SCROLL_MS) { if (state.following) { showPlayerPanel(null); stopFollowing(); } }
    if (!state.following) renderPlayerFollow();
  }, { passive: true });
  for (const type of ['pointerdown', 'keydown']) $('reader-scroll-handle').addEventListener(type, stopFollowing);
  state.playerEnabled = speech.available;
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !$('word-note-popover').hidden) {
      event.preventDefault(); event.stopPropagation(); closeWordNote(true); return;
    }
    if (event.key === 'Escape' && $('reader-dialog').open && closePlayerPanel()) { event.preventDefault(); return; }
    if (event.key === 'Escape' && state.explanationSelectionMode && $('reader-dialog').open) {
      event.preventDefault(); clearExplanationSelection();
    }
  });
  return {
    closePlayerPanel, renderPlayerRate, runReaderPlayer
  };
}
