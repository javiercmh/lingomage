// Reader: text selection and its toolbar (position, translation availability, press handling) and the selection
// actions Translate, Listen, Define, Explain and Copy. PED-002.
// The code is the former js/reader-help.js section, moved verbatim, with the selection actions (formerly at the end of
// that module) moved up beside the toolbar; app.js calls createReaderSelection where the section used to be.
import { localize, t } from '../core/i18n.js';
import { getCanonicalSelection } from './reader-text.js';
import { glossaryForTrigger } from './reader-activation.js';
import { helpContext, renderHighlightedText, validTextRange } from './help-context.js';
import { speakSelection } from './reader-speech.js';
import { canonicalOffsetFromPoint, canonicalRange, shouldShowListenFromHereChip, speechUnits, unitIndexForOffset } from './reader-player.js';
import { resolveLocale } from '../core/locales.js';
import { speech, translation } from '../bridge.js';

export function createReaderSelection({
  $, activeChapter, activeVersion, closeWordNote, defineSelection, explainSelection, profileSnapshot,
  readerStory, recordSelectionLookup, sentenceContext, SPEECH_LANGUAGES, startListening, state, toast
}) {
  function selectedTitle() {
    const value = getCanonicalSelection($('reader-title')); if (!value || !value.text.trim()) return null;
    const story = readerStory(), chapter = activeChapter(story), version = activeVersion(chapter);
    return { ...value, kind: 'title', storyId: story.id, chapterId: chapter.id, versionId: version.id, language: story.language, languageTag: resolveLocale(story.language) || SPEECH_LANGUAGES[story.language] || 'en', rect: window.getSelection().getRangeAt(0).getBoundingClientRect() };
  }
  function selectedPassage() { return selectedBodyPassage() || selectedTitle(); }
  function selectedBodyPassage() {
    const value = getCanonicalSelection($('reader-story')); if (!value || !value.text.trim()) return null;
    const story = readerStory(), chapter = activeChapter(story), version = activeVersion(chapter);
    const selection = window.getSelection(), range = selection.getRangeAt(0);
    return { ...value, sentence: sentenceContext(version.story, value.start, value.end), storyId: story.id, chapterId: chapter.id, versionId: version.id, language: story.language, languageTag: resolveLocale(story.language) || SPEECH_LANGUAGES[story.language] || 'en', profile: profileSnapshot(story), rect: range.getBoundingClientRect() };
  }
  // The lowest point covered at the top of the reader: the status bar inset, or a pinned chapter bar.
  // Read from its position, since this can run before the reader has updated the bar's floating style.
  function coveredTop() {
    const bar = $('reader-navigation-bar'), panel = bar.closest('.reader-panel');
    if (!panel) return 0;
    const padding = parseFloat(getComputedStyle(panel).paddingTop) || 0;
    const edge = panel.getBoundingClientRect().top + padding;
    const pinned = element => panel.scrollTop > 0 &&
      element.getBoundingClientRect().top <= edge + (parseFloat(getComputedStyle(element).top) || 0) + .5;
    // The panel's top padding is 12px plus the safe-area inset (css/style.css).
    let covered = Math.max(0, padding - 12);
    if (pinned(bar)) covered = bar.getBoundingClientRect().bottom;
    return covered;
  }
  function positionSelectionToolbar(rect = state.readerSelection?.rect) {
    const toolbar = $('selection-toolbar'); if (!rect || toolbar.hidden) return;
    const gap = 10, margin = 8, vw = window.innerWidth, vh = window.visualViewport?.height || window.innerHeight;
    const topLimit = coveredTop() + margin, player = $('reader-player');
    // The listening player covers the bottom of the reader.
    const bottomLimit = player.hidden ? vh : Math.min(vh, player.getBoundingClientRect().top);
    // Scrolled out of view: out of sight, but still open so that scrolling back brings it back.
    toolbar.style.visibility = rect.bottom <= topLimit || rect.top >= bottomLimit ? 'hidden' : '';
    // Layout size: the opening animation scales the bounding rectangle.
    const { width: shownWidth, height: shownHeight } = toolbar.getBoundingClientRect();
    const width = toolbar.offsetWidth || shownWidth, height = toolbar.offsetHeight || shownHeight;
    const left = Math.max(margin, Math.min(vw - width - margin, rect.left + rect.width / 2 - width / 2));
    // Prefer above the selection; fall back to below, clear of mobile selection handles.
    const above = rect.top - height - gap, handles = matchMedia('(pointer: coarse)').matches ? 26 : 0;
    const below = rect.bottom + gap + handles;
    const top = above >= topLimit ? above : Math.min(below, bottomLimit - height - margin);
    toolbar.style.left = `${Math.round(left)}px`;
    toolbar.style.top = `${Math.round(Math.max(topLimit, top))}px`;
    toolbar.classList.toggle('below-selection', above < topLimit);
    toolbar.classList.toggle('title-selection', state.readerSelection?.kind === 'title');
  }
  function hideListenChip() {
    const chip = $('selection-listen-chip');
    if (chip) chip.hidden = true;
  }
  function updateListenChip(passage) {
    const chip = $('selection-listen-chip');
    if (!chip) return;
    const show = Boolean(
      passage &&
      passage.kind !== 'title' &&
      speech.available &&
      state.playerEnabled &&
      !state.player && // its place belongs to the player, and tapping a sentence already moves playback
      shouldShowListenFromHereChip(passage.text, passage.languageTag || passage.language)
    );
    chip.hidden = !show;
  }
  function showSelectionToolbar() {
    const passage = selectedPassage(); const toolbar = $('selection-toolbar');
    if (!passage) { toolbar.hidden = true; hideListenChip(); state.readerSelection = null; return; }
    const translationSelectionChanged = toolbar.hidden || !state.readerSelection ||
      ['storyId', 'chapterId', 'versionId', 'start', 'end', 'text'].some(key => passage[key] !== state.readerSelection[key]);
    if (!state.readerSelection || passage.text !== state.readerSelection.text) closeWordNote();
    state.readerSelection = passage; toolbar.hidden = false;
    speakLongPressFired = false;
    if (translationSelectionChanged) refreshTranslationAvailability();
    $('selection-speak').disabled = !speech.available;
    $('selection-speak').title = !speech.available
      ? t('Speech is available in App².')
      : state.playerEnabled && passage.kind !== 'title'
        ? t('Speak selected text (hold to listen from here)')
        : t('Speak selected text');
    positionSelectionToolbar(passage.rect);
    updateListenChip(passage);
  }
  let translationAvailability = 'unknown';
  let translationLaunching = false;
  let translationCheckId = 0;
  let translationCheckPending = false;
  function renderTranslationButton() {
    const button = $('selection-translate');
    button.disabled = translationLaunching || translationAvailability !== 'available';
    button.title = translationLaunching ? t('Opening device translator') :
      translationAvailability === 'available' ? t('Open selected text in your device translator') :
      translationAvailability === 'unavailable' ? t('No device translation handler is available. Requires a supported App² host.') :
      translationCheckPending ? t('Checking device translation availability') : t('Select text again to check device translation availability.');
  }
  async function refreshTranslationAvailability() {
    if (document.hidden) return;
    const checkId = ++translationCheckId;
    translationCheckPending = true;
    renderTranslationButton();
    try {
      const { available } = await translation.availability();
      if (checkId === translationCheckId && !document.hidden) {
        translationAvailability = available ? 'available' : 'unavailable';
      }
    } catch {
      // A background rejection or timeout does not invalidate a confirmed handler.
    } finally {
      if (checkId === translationCheckId) {
        translationCheckPending = false;
        renderTranslationButton();
      }
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      translationCheckId++;
      translationCheckPending = false;
      renderTranslationButton();
    }
  });
  window.addEventListener('resize', () => { if (!$('selection-toolbar').hidden) showSelectionToolbar(); });
  document.addEventListener('scroll', () => { if (!$('selection-toolbar').hidden) showSelectionToolbar(); }, true);
  window.visualViewport?.addEventListener('resize', () => { if (!$('selection-toolbar').hidden) showSelectionToolbar(); });
  const SPEAK_HOLD_TIP_KEY = 'lingomage:tip-speak-hold';
  function markSpeakHoldTipSeen() {
    try { localStorage.setItem(SPEAK_HOLD_TIP_KEY, '1'); } catch {}
  }
  function maybeShowSpeakHoldTip() {
    try {
      if (localStorage.getItem(SPEAK_HOLD_TIP_KEY)) return;
      localStorage.setItem(SPEAK_HOLD_TIP_KEY, '1');
    } catch {
      return;
    }
    toast(t('Tip: Hold the speaker button on any word or phrase to listen from here.'));
  }
  // Speak held: the hint appears after a tap would have ended, and its fill ends when playback starts.
  const HOLD_HINT_DELAY_MS = 200;
  const HOLD_FIRE_MS = 800;
  const HOLD_MOVE_LIMIT_PX = 20;
  let speakHoldDelayTimer = 0;
  let speakHoldTimer = 0;
  let speakHoldOrigin = null;
  let speakLongPressFired = false;
  function cancelSpeakHold() {
    clearTimeout(speakHoldDelayTimer);
    clearTimeout(speakHoldTimer);
    speakHoldDelayTimer = 0;
    speakHoldTimer = 0;
    speakHoldOrigin = null;
    $('selection-speak')?.classList.remove('is-holding');
    $('selection-hold-hint').hidden = true;
  }
  function listenFromSelection(passage = state.readerSelection) {
    if (!passage || passage.kind === 'title' || !speech.available || !startListening) return;
    const story = readerStory(), chapter = story && activeChapter(story), version = chapter && activeVersion(chapter);
    if (!story || !version) return;
    const language = resolveLocale(story.language) || SPEECH_LANGUAGES[story.language];
    const units = state.player && state.playerUnits?.length ? state.playerUnits : speechUnits(version.title || story.title, version.story, language);
    const startIndex = unitIndexForOffset(units, passage.start);
    window.getSelection()?.removeAllRanges();
    clearTimeout(selectionTimer);
    state.readerSelection = null;
    $('selection-toolbar').hidden = true;
    hideListenChip();
    if (startIndex >= 0) void startListening({ startIndex });
    else void startListening();
  }
  let selectionTimer;
  document.addEventListener('selectionchange', () => { cancelSpeakHold(); clearTimeout(selectionTimer); selectionTimer = setTimeout(showSelectionToolbar, 180); });
  // A long press on Japanese text takes the underlined word under the finger, else the kanji sharing one reading. Android's
  // own choice splits compounds and words with okurigana, and takes the next word when the finger is on the right half of a
  // character. The word is one selection unit only while the finger is down, so Android still selects it and keeps its
  // handles (a selection set by script loses them), which can then move freely.
  function japaneseWordAt(root, x, y) {
    // The browser finds no position on a reading, so look on the characters below it too.
    const carets = [y, y + parseFloat(getComputedStyle(root).fontSize) * .75].map(at => canonicalOffsetFromPoint(root, x, at));
    for (const at of carets.flatMap(caret => [caret, caret - 1])) {
      const range = at >= 0 ? canonicalRange(root, at, at + 1) : null, rect = range?.getBoundingClientRect();
      // The reading above a character belongs to it.
      if (!rect || x < rect.left || x > rect.right || y < rect.top - rect.height || y > rect.bottom) continue;
      const element = range.startContainer.parentElement, trigger = element.closest('.gloss-note-trigger'), ruby = element.closest('ruby');
      // The ruby rather than the note inside it, so the reading is part of the held word.
      if (!trigger) return ruby;
      if (glossaryForTrigger(trigger)?.surface !== trigger.textContent) return trigger.closest('.noted-word') || trigger;
      return ruby?.textContent === trigger.textContent ? ruby : trigger;
    }
    return null;
  }
  let heldWord = null;
  function releaseHeldWord() { heldWord?.classList.remove('held-word'); heldWord = null; }
  document.addEventListener('pointerdown', event => {
    releaseHeldWord();
    if (event.pointerType !== 'touch' || !(resolveLocale(readerStory()?.language) || '').startsWith('ja')) return;
    const root = [$('reader-story'), $('reader-title')].find(item => item.contains(event.target));
    heldWord = root ? japaneseWordAt(root, event.clientX, event.clientY) : null;
    heldWord?.classList.add('held-word');
  }, true);
  // contextmenu follows Android's selection of the word.
  for (const type of ['contextmenu', 'pointerup', 'pointercancel']) document.addEventListener(type, releaseHeldWord, true);
  let selectionPressedButton = null;
  let selectionPressOrigin = null;
  let selectionPressCancelled = false;
  function clearSelectionPress() {
    selectionPressedButton?.classList.remove('selection-action-pressed');
    selectionPressedButton = null;
  }
  $('selection-toolbar').addEventListener('pointerdown', event => {
    event.preventDefault(); clearTimeout(selectionTimer); clearSelectionPress(); cancelSpeakHold();
    selectionPressOrigin = null; selectionPressCancelled = false; speakLongPressFired = false;
    const button = event.target.closest('button');
    if (event.button !== 0 || !button || button.disabled) return;
    selectionPressOrigin = selectionPressedButton = button;
    button.classList.add('selection-action-pressed');
    const passage = state.readerSelection;
    if (button.id === 'selection-speak' && passage && passage.kind !== 'title' && speech.available && state.playerEnabled && startListening) {
      speakHoldOrigin = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
      speakHoldDelayTimer = setTimeout(() => {
        if (!speakHoldOrigin) return;
        $('selection-speak').classList.add('is-holding');
        const hint = $('selection-hold-hint');
        $('selection-hold-hint-label').textContent = t('Hold to listen from here');
        hint.style.setProperty('--speak-hold-fill', `${HOLD_FIRE_MS - HOLD_HINT_DELAY_MS}ms`);
        hint.hidden = false;
      }, HOLD_HINT_DELAY_MS);
      speakHoldTimer = setTimeout(() => {
        const current = state.readerSelection;
        speakLongPressFired = true;
        markSpeakHoldTipSeen();
        cancelSpeakHold();
        clearSelectionPress();
        selectionPressOrigin = null;
        navigator.vibrate?.(12);
        listenFromSelection(current);
      }, HOLD_FIRE_MS);
    }
  });
  $('selection-toolbar').addEventListener('pointermove', event => {
    if (!speakHoldOrigin || event.pointerId !== speakHoldOrigin.pointerId) return;
    const dx = event.clientX - speakHoldOrigin.x, dy = event.clientY - speakHoldOrigin.y;
    if (dx * dx + dy * dy > HOLD_MOVE_LIMIT_PX ** 2) cancelSpeakHold();
  });
  $('selection-toolbar').addEventListener('pointerleave', () => { clearSelectionPress(); cancelSpeakHold(); });
  $('selection-toolbar').addEventListener('click', event => {
    if (event.detail && selectionPressCancelled) { event.preventDefault(); event.stopPropagation(); }
  }, true);
  // Android's own long press comes before the hold is complete. Even on an unselectable button it selects the nearest
  // text (a label beside it, or the story underneath), which replaces the learner's selection and cancels the touch.
  let toolbarPressed = false, nativeLongPress = false;
  $('selection-toolbar').addEventListener('pointerdown', () => { toolbarPressed = true; nativeLongPress = false; });
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => { toolbarPressed = false; }, true);
  for (const type of ['selectstart', 'contextmenu']) document.addEventListener(type, event => {
    if (!toolbarPressed) return;
    event.preventDefault(); nativeLongPress = true;
  }, true);
  // A full hold closes the toolbar under the finger, so the release can arrive as a click on the story, which would
  // move playback to the sentence found there.
  document.addEventListener('pointerdown', () => { speakLongPressFired = false; }, true);
  document.addEventListener('click', event => {
    if (!speakLongPressFired || !event.detail) return;
    speakLongPressFired = false; event.preventDefault(); event.stopPropagation();
  }, true);
  document.addEventListener('pointerup', event => {
    // Android sends no click after its long press, so a hold released between the two speaks the selection from here.
    const speakNow = nativeLongPress && speakHoldOrigin && event.pointerId === speakHoldOrigin.pointerId;
    nativeLongPress = false;
    if (!speakHoldOrigin || event.pointerId === speakHoldOrigin.pointerId) cancelSpeakHold();
    if (speakNow) $('selection-speak').click();
    if (selectionPressOrigin) {
      const rect = selectionPressOrigin.getBoundingClientRect();
      selectionPressCancelled = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
      selectionPressOrigin = null;
    }
    clearSelectionPress();
  });
  function cancelSelectionPress() {
    cancelSpeakHold();
    if (selectionPressOrigin) selectionPressCancelled = true;
    selectionPressOrigin = null; clearSelectionPress();
  }
  document.addEventListener('pointercancel', cancelSelectionPress);
  window.addEventListener('blur', cancelSelectionPress);
  document.addEventListener('scroll', cancelSpeakHold, true);
  function runSelectionAction(button, action) {
    if (button.getAttribute('aria-busy') === 'true') return Promise.resolve();
    button.classList.add('selection-action-active');
    button.setAttribute('aria-busy', 'true');
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      button.classList.remove('selection-action-active');
      button.setAttribute('aria-busy', 'false');
    };
    return Promise.resolve().then(() => action(finish)).finally(finish);
  }
  $('selection-translate').addEventListener('click', () => {
    void runSelectionAction($('selection-translate'), async () => {
      const passage = state.readerSelection;
      if (!passage || translationLaunching || translationAvailability !== 'available') return;
      translationLaunching = true; renderTranslationButton();
      let opened = false;
      try { await translation.open({ text: passage.text }); opened = true; }
      catch (error) { toast(localize(`Could not open translator: ${error.message}`)); }
      finally { translationLaunching = false; renderTranslationButton(); }
      if (opened) recordSelectionLookup(passage, 'translate');
    });
  });
  $('selection-listen-chip')?.addEventListener('pointerdown', event => {
    event.preventDefault(); clearTimeout(selectionTimer);
  });
  $('selection-listen-chip')?.addEventListener('click', () => {
    const passage = state.readerSelection;
    listenFromSelection(passage);
    if (passage && passage.kind !== 'title' && speech.available && startListening) maybeShowSpeakHoldTip();
  });
  $('selection-speak').addEventListener('click', event => {
    if (event.detail && speakLongPressFired) { speakLongPressFired = false; return; }
    speakLongPressFired = false;
    void runSelectionAction($('selection-speak'), async () => {
      const passage = state.readerSelection; if (!passage || !speech.available) return;
      try { await speakSelection(speech, passage.text, passage.languageTag); }
      catch (error) { toast(localize(`Could not play audio: ${error.message}`)); }
    });
  });
  $('selection-define').addEventListener('click', () => {
    if (state.readerSelection?.kind === 'title') return;
    void runSelectionAction($('selection-define'), () => defineSelection(state.readerSelection));
  });
  let explainDraft = null;
  let explainSubmitting = false;
  function submitExplain(trigger, question) {
    const passage = explainDraft;
    if (!passage || explainSubmitting) return;
    explainSubmitting = true;
    $('explain-submit').disabled = true;
    const done = () => {
      explainSubmitting = false;
      $('explain-submit').disabled = false;
    };
    void runSelectionAction(trigger, finish => explainSelection('explain', 'initial', question, passage, () => {
      explainDraft = null;
      $('explain-dialog').close();
      $('selection-toolbar').hidden = true;
      finish();
      done();
    })).finally(done);
  }
  function syncExplainSubmit() {
    $('explain-submit').textContent = $('explain-question').value.trim() ? t('Ask & Explain') : t('Explain');
  }
  function openExplainDialog(passage) {
    if (!passage) return;
    explainDraft = passage;
    window.getSelection()?.removeAllRanges();
    clearTimeout(selectionTimer);
    state.readerSelection = null;
    $('selection-toolbar').hidden = true;
    hideListenChip();
    const quote = $('explain-quote');
    quote.lang = passage.languageTag || 'en';
    const story = readerStory?.();
    const chapter = story ? activeChapter?.(story) : null;
    const version = chapter ? activeVersion?.(chapter) : null;
    const canonical = version?.story || '';
    if (canonical && validTextRange(canonical, passage.start, passage.end) && canonical.slice(passage.start, passage.end) === passage.text) {
      const ctx = helpContext(canonical, passage.start, passage.end);
      let excerptStart = passage.start - ctx.selectionStart;
      let excerptEnd = excerptStart + ctx.sentence.length;
      while (excerptStart < passage.start && /\s/.test(canonical[excerptStart])) excerptStart++;
      while (excerptEnd > passage.end && /\s/.test(canonical[excerptEnd - 1])) excerptEnd--;
      renderHighlightedText(quote, canonical, version.storySegments, passage.start, passage.end, excerptStart, excerptEnd, { hideFurigana: !state.furigana });
    } else {
      quote.textContent = passage.text;
    }
    const input = $('explain-question');
    input.value = '';
    const submit = $('explain-submit');
    submit.disabled = false;
    submit.setAttribute('aria-busy', 'false');
    submit.classList.remove('selection-action-active');
    syncExplainSubmit();
    $('explain-dialog').showModal();
    submit.focus();
  }
  $('explain-question').addEventListener('input', syncExplainSubmit);
  $('explain-question').addEventListener('keydown', event => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      $('explain-form').dispatchEvent(new Event('submit', { cancelable: true }));
    }
  });
  $('explain-cancel').addEventListener('click', () => $('explain-dialog').close());
  $('explain-dialog').addEventListener('click', event => {
    if (event.target === $('explain-dialog')) $('explain-dialog').close();
  });
  $('explain-dialog').addEventListener('close', () => { explainDraft = null; });
  $('explain-form').addEventListener('submit', event => {
    event.preventDefault();
    submitExplain($('explain-submit'), $('explain-question').value.trim());
  });
  $('selection-explain').addEventListener('click', () => {
    if (state.readerSelection?.kind === 'title' || !state.readerSelection) return;
    openExplainDialog(state.readerSelection);
  });
  $('selection-copy').addEventListener('click', () => {
    void runSelectionAction($('selection-copy'), async () => {
      const passage = state.readerSelection; if (!passage) return;
      // The reader's copy listener writes the canonical text, without furigana.
      try {
        if (!document.execCommand('copy')) await navigator.clipboard.writeText(passage.text);
        window.getSelection()?.removeAllRanges();
        clearTimeout(selectionTimer);
        state.readerSelection = null;
        $('selection-toolbar').hidden = true;
        hideListenChip();
      }
      catch { toast(t('Could not copy the selection.'), { error: true }); }
    });
  });
  return {};
}
