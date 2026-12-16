// Reader: text selection and its toolbar (position, translation availability, press handling) and the selection
// actions Translate, Listen, Define, Explain and Copy. PED-002.
// The code is the former js/reader-help.js section, moved verbatim, with the selection actions (formerly at the end of
// that module) moved up beside the toolbar; app.js calls createReaderSelection where the section used to be.
import { localize, t } from '../core/i18n.js';
import { getCanonicalSelection } from './reader-text.js';
import { helpContext, renderHighlightedText, validTextRange } from './help-context.js';
import { speakSelection } from './reader-speech.js';
import { languageKey, resolveLocale } from '../core/locales.js';
import { speech, translation } from '../bridge.js';

export function explainChipsFor(language) {
  return languageKey(language) === 'en'
    ? [t('Phrase meaning'), t('How it connects'), t('Who does what?'), t('Tone & nuance')]
    : [t('Phrase meaning'), t('Why this form?'), t('Who does what?'), t('Tone & nuance')];
}

export function createReaderSelection({
  $, activeChapter, activeVersion, closeWordNote, defineSelection, explainSelection, profileSnapshot,
  readerStory, recordSelectionLookup, sentenceContext, SPEECH_LANGUAGES, state, toast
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
  function positionSelectionToolbar(rect = state.readerSelection?.rect) {
    const toolbar = $('selection-toolbar'); if (!rect || toolbar.hidden) return;
    const gap = 10, margin = 8, vw = window.innerWidth, vh = window.visualViewport?.height || window.innerHeight;
    const topLimit = margin;
    // Layout size: the opening animation scales the bounding rectangle.
    const { width: shownWidth, height: shownHeight } = toolbar.getBoundingClientRect();
    const width = toolbar.offsetWidth || shownWidth, height = toolbar.offsetHeight || shownHeight;
    const left = Math.max(margin, Math.min(vw - width - margin, rect.left + rect.width / 2 - width / 2));
    // Prefer above the selection; fall back to below, clear of mobile selection handles.
    const above = rect.top - height - gap, handles = matchMedia('(pointer: coarse)').matches ? 26 : 0;
    const below = rect.bottom + gap + handles;
    const top = above >= topLimit ? above : Math.min(below, vh - height - margin);
    toolbar.style.left = `${Math.round(left)}px`;
    toolbar.style.top = `${Math.round(Math.max(topLimit, top))}px`;
    toolbar.classList.toggle('below-selection', above < topLimit);
    toolbar.classList.toggle('title-selection', state.readerSelection?.kind === 'title');
  }
  function showSelectionToolbar() {
    const passage = selectedPassage(); const toolbar = $('selection-toolbar');
    if (!passage) { toolbar.hidden = true; state.readerSelection = null; return; }
    const translationSelectionChanged = toolbar.hidden || !state.readerSelection ||
      ['storyId', 'chapterId', 'versionId', 'start', 'end', 'text'].some(key => passage[key] !== state.readerSelection[key]);
    if (!state.readerSelection || passage.text !== state.readerSelection.text) closeWordNote();
    state.readerSelection = passage; toolbar.hidden = false;
    if (translationSelectionChanged) refreshTranslationAvailability();
    $('selection-speak').disabled = !speech.available;
    $('selection-speak').title = speech.available ? t('Speak selected text') : t('Speech is available in App².');
    positionSelectionToolbar(passage.rect);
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
  let selectionTimer;
  document.addEventListener('selectionchange', () => { clearTimeout(selectionTimer); selectionTimer = setTimeout(showSelectionToolbar, 180); });
  let selectionPressedButton = null;
  let selectionPressOrigin = null;
  let selectionPressCancelled = false;
  function clearSelectionPress() {
    selectionPressedButton?.classList.remove('selection-action-pressed');
    selectionPressedButton = null;
  }
  $('selection-toolbar').addEventListener('pointerdown', event => {
    event.preventDefault(); clearTimeout(selectionTimer); clearSelectionPress();
    selectionPressOrigin = null; selectionPressCancelled = false;
    const button = event.target.closest('button');
    if (event.button !== 0 || !button || button.disabled) return;
    selectionPressOrigin = selectionPressedButton = button;
    button.classList.add('selection-action-pressed');
  });
  $('selection-toolbar').addEventListener('pointerleave', clearSelectionPress);
  $('selection-toolbar').addEventListener('click', event => {
    if (event.detail && selectionPressCancelled) { event.preventDefault(); event.stopPropagation(); }
  }, true);
  document.addEventListener('pointerup', event => {
    if (selectionPressOrigin) {
      const rect = selectionPressOrigin.getBoundingClientRect();
      selectionPressCancelled = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
      selectionPressOrigin = null;
    }
    clearSelectionPress();
  });
  function cancelSelectionPress() {
    if (selectionPressOrigin) selectionPressCancelled = true;
    selectionPressOrigin = null; clearSelectionPress();
  }
  document.addEventListener('pointercancel', cancelSelectionPress);
  window.addEventListener('blur', cancelSelectionPress);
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
  $('selection-speak').addEventListener('click', () => {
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
  function setExplainControlsDisabled(disabled) {
    $('explain-submit').disabled = disabled;
    const chips = $('explain-chips');
    for (const chip of chips.children || []) chip.disabled = disabled;
  }
  function submitExplain(trigger, question) {
    const passage = explainDraft;
    if (!passage || explainSubmitting) return;
    explainSubmitting = true;
    setExplainControlsDisabled(true);
    const done = () => {
      explainSubmitting = false;
      setExplainControlsDisabled(false);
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
  function renderExplainChips(language) {
    const container = $('explain-chips');
    const nodes = explainChipsFor(language).map(label => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'explain-chip';
      button.textContent = label;
      button.addEventListener('click', () => submitExplain(button, label));
      return button;
    });
    container.replaceChildren(...nodes);
  }
  function openExplainDialog(passage) {
    if (!passage) return;
    explainDraft = passage;
    window.getSelection()?.removeAllRanges();
    clearTimeout(selectionTimer);
    state.readerSelection = null;
    $('selection-toolbar').hidden = true;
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
    renderExplainChips(passage.language);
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
      }
      catch { toast(t('Could not copy the selection.'), { error: true }); }
    });
  });
  return {};
}
