// Reader: story-text activation (vocabulary notes, explained passages), saved help cards with follow-ups and examples,
// explanation selection mode, help locating in the text, and the loading and chapter status cards. PED-002.
import { removeWaiting, waitingCard, waitingRequests } from './waiting-help.js';
import { laneTaken, takenReason, toastBlocked } from './help-lanes.js';
import { localize, t } from '../core/i18n.js';
import { applyExplainedMarks } from './reader-text.js';
import { resolveLocale } from '../core/locales.js';
import { createReaderActivation, glossaryForTrigger, normalizeReaderControls } from './reader-activation.js';
import {
  createShowInTextButton, exampleHighlightRange, helpContext, overlappingHelp, renderDetailText, renderHighlightedText, resolvedHelpContext, savedFollowUps,
  validTextRange
} from './help-context.js';

export function createHelpCards({
  $, activeChapter, activeVersion, cancelGeneration, closeWordNote, createInlineListenButton, explainSelection,
  enableConcurrentRequests, pendingDeletionBlocked, persistReaderStory, profileSnapshot, readerPanel, readerStory, revealCard,
  showWordNote, SPEECH_LANGUAGES, state, toast, wireLongPress, defineSelection
}) {
  // A press outside an open vocabulary note only closes it: the click that follows on story text does not open
  // another note or jump to an explanation. Controls outside the story still act on the same press.
  let noteDismissPress = false;
  const noteDismissClicks = new WeakSet();
  $('reader-dialog').addEventListener('pointerdown', event => {
    noteDismissPress = !$('word-note-popover').hidden && !event.target.closest?.('#word-note-popover');
    if (noteDismissPress) closeWordNote();
  });
  function activateStoryText(event) {
    if (event.type === 'click' && (noteDismissPress || noteDismissClicks.has(event))) { noteDismissPress = false; noteDismissClicks.add(event); return; }
    activateReaderText(event);
  }
  function confirmReplaceHelp(items) {
    const dialog = $('replace-help-dialog');
    const quotes = items.map(entry => `“${entry.passage.length > 40 ? `${entry.passage.slice(0, 40)}…` : entry.passage}”`).join(', ');
    $('replace-help-message').textContent = items.length === 1
      ? localize(`This selection overlaps the saved explanation for ${quotes}. The new explanation will replace it, along with its follow-ups and examples.`)
      : localize(`This selection overlaps ${items.length} saved explanations (${quotes}). The new explanation will replace them, along with their follow-ups and examples.`);
    return new Promise(resolve => {
      let answer = false;
      const done = value => { answer = value; dialog.close(); };
      const onConfirm = () => done(true), onCancel = () => done(false);
      $('replace-help-confirm').addEventListener('click', onConfirm); $('replace-help-cancel').addEventListener('click', onCancel);
      dialog.addEventListener('close', () => {
        $('replace-help-confirm').removeEventListener('click', onConfirm); $('replace-help-cancel').removeEventListener('click', onCancel);
        resolve(answer);
      }, { once: true });
      dialog.showModal(); $('replace-help-cancel').focus();
    });
  }
  // A quiet button that asks for a new example set in place of the one above it.
  function createRegenerateButton(label, run) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'help-regenerate';
    button.setAttribute('aria-label', label); button.title = label;
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>';
    const text = document.createElement('span'); text.textContent = t('Regenerate'); button.append(text);
    button.addEventListener('click', async () => {
      if (button.disabled) return;
      button.disabled = true;
      try { await run(); } finally { button.disabled = false; }
    });
    return button;
  }
  function renderHelpExamples(card, examples, passage, language = 'en', explaining = 'en', regenerate = null, wish = '') {
    const section = document.createElement('section'); section.className = 'help-examples help-text-selectable';
    const title = document.createElement('h3'); title.textContent = t('Examples');
    const list = document.createElement('ol');
    for (const example of examples) {
      const row = document.createElement('li');
      const sentence = document.createElement('p'); sentence.className = 'help-example-sentence story-text help-text-selectable'; sentence.lang = resolveLocale(language) || SPEECH_LANGUAGES[language] || 'en';
      const [start, end] = exampleHighlightRange(example, passage);
      renderHighlightedText(sentence, example.sentence, example.segments, start, end, 0, example.sentence.length, { hideFurigana: !state.furigana });
      const translation = document.createElement('p'); translation.className = 'help-context-translation help-text-selectable'; translation.textContent = example.translation; translation.lang = explaining;
      const line = document.createElement('div'); line.className = 'help-example-line';
      line.append(sentence, createInlineListenButton(example.sentence, language));
      row.append(line, translation); list.append(row);
    }
    // What the learner asked this set to show stands above its sentences.
    const body = [list];
    if (wish) { const asked = document.createElement('p'); asked.className = 'help-examples-wish'; asked.textContent = wish; body.unshift(asked); }
    if (regenerate) {
      const head = document.createElement('div'); head.className = 'help-examples-head';
      head.append(title, createRegenerateButton(t('Regenerate examples'), regenerate));
      section.append(head, ...body);
    } else section.append(title, ...body);
    card.append(section);
  }
  function toggleAllExplanations() {
    const ids = [...$('reader-help').querySelectorAll('.help-card')].map(card => card.dataset.helpId);
    if (ids.every(id => state.selectedExplanationIds.has(id))) { clearExplanationSelection(); return; }
    state.selectedExplanationIds = new Set(ids); syncExplanationSelection();
  }
  function syncExplanationSelection() {
    const box = $('reader-help');
    const toolbar = box.querySelector('.explanation-selection-toolbar');
    box.classList.toggle('selection-active', !!toolbar && state.explanationSelectionMode);
    readerPanel().classList.toggle('explanation-selection-active', !!toolbar && state.explanationSelectionMode);
    if (toolbar) {
      const all = toolbar.querySelector('.select-all-explanations');
      const total = box.querySelectorAll('.help-card').length;
      all.checked = total > 0 && state.selectedExplanationIds.size === total;
      all.indeterminate = state.selectedExplanationIds.size > 0 && !all.checked;
      all.setAttribute('aria-label', all.checked ? t('Clear selection and exit selection mode') : t('Select all explanations'));
      toolbar.querySelector('.selection-count').textContent = localize(`${state.selectedExplanationIds.size} selected`);
      toolbar.querySelector('.delete-selected-explanations').disabled = !state.selectedExplanationIds.size || pendingDeletionBlocked();
    }
    box.querySelectorAll('.help-card').forEach(card => {
      const selected = state.selectedExplanationIds.has(card.dataset.helpId);
      card.classList.toggle('selected-card', selected);
      const checkbox = card.querySelector('.explanation-select-checkbox');
      if (checkbox) checkbox.checked = selected;
    });
  }
  function clearExplanationSelection() {
    const focusId = state.selectionFocusId || [...state.selectedExplanationIds][0];
    state.explanationSelectionMode = false; state.selectedExplanationIds.clear();
    const story = readerStory();
    if (story) {
      const panel = readerPanel(), scrollTop = panel.scrollTop;
      const chapter = activeChapter(story); renderSavedHelp(chapter, activeVersion(chapter)); panel.scrollTop = scrollTop;
      const action = [...$('reader-help').querySelectorAll('.help-card')].find(card => card.dataset.helpId === focusId)?.querySelector('.card-select-action');
      action?.focus({ preventScroll: true });
    }
    state.selectionFocusId = '';
  }
  function beginExplanationSelection(id) {
    const panel = readerPanel(), scrollTop = panel.scrollTop;
    state.selectionFocusId = id;
    state.explanationSelectionMode = true; state.selectedExplanationIds.clear(); state.selectedExplanationIds.add(id);
    renderSavedHelp(activeChapter(), activeVersion());
    panel.scrollTop = scrollTop;
    [...$('reader-help').querySelectorAll('.help-card')].find(card => card.dataset.helpId === id)?.querySelector('.explanation-select-checkbox')?.focus({ preventScroll: true });
  }
  function toggleExplanationSelection(id) {
    if (state.selectedExplanationIds.has(id)) state.selectedExplanationIds.delete(id); else state.selectedExplanationIds.add(id);
    if (!state.selectedExplanationIds.size) { state.selectionFocusId = id; clearExplanationSelection(); return; }
    syncExplanationSelection();
  }
  function removeSelectedExplanations(story,chapter,version,ids) {
    if (!ids.size || pendingDeletionBlocked()) return false;
    const before=chapter.help || []; chapter.help=before.filter(item=>!(item.versionId===version.id&&ids.has(item.id)));
    try { persistReaderStory(story); clearExplanationSelection(); renderSavedHelp(chapter,version); toast(localize(`${ids.size} ${ids.size===1?'explanation':'explanations'} deleted`)); return true; }
    catch(error) { chapter.help=before; renderSavedHelp(chapter,version); toast(error.message, { error: true }); return false; }
  }
  function createHelpLoading(action, followUp, copyOverride = null) {
    const panel = document.createElement('div'); panel.className = 'help-loading'; panel.setAttribute('role', 'status'); panel.setAttribute('aria-live', 'polite');
    const sparkle = document.createElement('span'); sparkle.className = 'help-loading-sparkle'; sparkle.setAttribute('aria-hidden', 'true'); sparkle.textContent = '✦';
    const copy = document.createElement('div'); copy.className = 'help-loading-copy';
    const title = document.createElement('strong'); title.textContent = copyOverride?.title || (action === 'continue' ? t('Writing the next chapter…') : action === 'rewrite' ? t('Rewriting this chapter…') : action === 'examples' ? t('Generating examples…') : action === 'detail' ? t('Adding more detail…') : t('Preparing an explanation…'));
    const note = document.createElement('p'); note.textContent = copyOverride?.note || (['continue', 'rewrite'].includes(action) ? t('Your current chapter stays available while this is prepared.') : ['initial', 'detail'].includes(action) && followUp ? localize(`Answering: ${followUp}`) : t('Your saved explanations will stay here while this is prepared.'));
    copy.append(title, note);
    panel.append(sparkle, copy); return panel;
  }
  // The chapter status card: one Cancel request for the whole run (story memory requests and operation stages).
  // A memory request's own cancel control goes into a hidden host, so the card never shows two.
  function createChapterLoading(kind, copyOverride = null) {
    const panel = createHelpLoading(kind, '', copyOverride);
    panel.requestHost = document.createElement('span'); panel.requestHost.hidden = true;
    const actions = document.createElement('div'); actions.className = 'help-loading-actions';
    const openReady = document.createElement('button'); openReady.type = 'button'; openReady.className = 'small-btn small-btn-strong chapter-open-ready'; openReady.hidden = true;
    openReady.addEventListener('click', () => { panel.onOpenReady?.(); });
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'small-btn chapter-cancel'; cancel.textContent = t('Cancel request');
    cancel.addEventListener('click', () => { cancel.disabled = true; cancelGeneration().finally(() => { cancel.disabled = false; }); });
    actions.append(openReady, cancel);
    panel.openReadyButton = openReady;
    panel.append(actions, panel.requestHost); return panel;
  }
  function deleteFollowUp(story, item, index) {
    if (pendingDeletionBlocked()) throw new Error('Finish or save the current AI response before deleting.');
    const before = { ...item };
    const followUps = savedFollowUps(item).filter((_, position) => position !== index);
    const latestDetail = followUps.findLast(entry => entry.action !== 'examples');
    item.followUps = followUps;
    if (latestDetail) Object.assign(item, { more: latestDetail.text, detailProvenance: latestDetail });
    else { delete item.more; delete item.detailProvenance; }
    try { persistReaderStory(story); }
    catch (error) { Object.assign(item, before); if (!('followUps' in before)) delete item.followUps; throw error; }
    const draft = state.followUpEdit;
    if (draft?.item === item) {
      if (draft.index === index) state.followUpEdit = null;
      else if (draft.index > index) draft.index--;
    }
  }
  function confirmDeleteFollowUp(trigger, question, remove) {
    const dialog = $('delete-follow-up-dialog');
    if (dialog.open) return;
    const cancel = $('cancel-delete-follow-up'), confirm = $('confirm-delete-follow-up');
    const error = $('delete-follow-up-error');
    $('delete-follow-up-question').textContent = question;
    error.textContent = '';
    let focusAfterDelete;
    function onConfirm() {
      try { focusAfterDelete = remove(); dialog.close(); }
      catch (failure) { error.textContent = localize(failure.message); }
    }
    const onCancel = () => dialog.close();
    confirm.addEventListener('click', onConfirm);
    cancel.addEventListener('click', onCancel);
    dialog.addEventListener('close', () => {
      confirm.removeEventListener('click', onConfirm);
      cancel.removeEventListener('click', onCancel);
      (focusAfterDelete || trigger).focus({ preventScroll: true });
    }, { once: true });
    dialog.showModal(); cancel.focus();
  }
  // One optional line under a card's buttons, opened by `trigger`, whose name its submit button repeats. Opening one
  // closes the card's other one; opening and cancelling make no request.
  function createAskForm(id, trigger, { label: text, placeholder, run }) {
    const form = document.createElement('form'); form.className = 'help-follow-up'; form.hidden = true; form.id = id; trigger.setAttribute('aria-controls', id);
    const label = document.createElement('label'); label.className = 'field-label'; label.textContent = text; label.htmlFor = `${id}-input`;
    const input = document.createElement('input'); input.type = 'text'; input.id = label.htmlFor; input.className = 'field'; input.maxLength = 500; input.placeholder = placeholder;
    const actions = document.createElement('div'); actions.className = 'reader-edit-actions';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'secondary-btn'; cancel.textContent = t('Cancel');
    const send = document.createElement('button'); send.type = 'submit'; send.className = 'primary-btn'; send.textContent = trigger.textContent;
    actions.append(cancel, send); form.append(label, input, actions);
    form.toggle = open => { form.hidden = !open; trigger.hidden = open; trigger.setAttribute('aria-expanded', String(open)); };
    trigger.addEventListener('click', () => { form.other?.toggle(false); form.toggle(true); input.focus(); });
    cancel.addEventListener('click', () => { form.toggle(false); trigger.focus(); });
    form.addEventListener('submit', async event => {
      event.preventDefault(); if (send.disabled) return;
      send.disabled = true;
      try { await run(input.value.trim()); } finally { send.disabled = false; }
    });
    return form;
  }
  function renderFollowUpEdit(card, trigger, draft, removesLaterContent, selected) {
    const form = document.createElement('form'); form.className = 'help-edit-follow-up';
    form.id = `edit-follow-up-${draft.item.id}-${draft.index}`;
    // An answer written without a question can be regenerated too; its question stays optional.
    const hasQuestion = Boolean(draft.question);
    const label = document.createElement('label'); label.className = 'field-label'; label.textContent = hasQuestion ? t('Edit follow-up question') : t('What would you like explained?');
    const input = document.createElement('textarea'); input.rows = 2; input.className = 'field'; input.required = hasQuestion; input.maxLength = 500;
    if (!hasQuestion) input.placeholder = t('E.g. How is this form different? (optional)');
    input.id = `${form.id}-input`; label.htmlFor = input.id; input.value = draft.question;
    input.addEventListener('input', () => { draft.question = input.value; });
    form.append(label, input);
    if (removesLaterContent) {
      const warning = document.createElement('p'); warning.className = 'helper'; warning.id = `${form.id}-warning`;
      warning.textContent = t('Later explanations and examples will be removed.');
      input.setAttribute('aria-describedby', warning.id); form.append(warning);
    }
    const actions = document.createElement('div'); actions.className = 'reader-edit-actions';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'secondary-btn'; cancel.textContent = t('Cancel');
    const submit = document.createElement('button'); submit.type = 'submit'; submit.className = 'primary-btn'; submit.textContent = t('Regenerate');
    actions.append(cancel, submit); form.append(actions); card.append(form);
    draft.syncControls = () => {
      const locked = draft.running || state.pendingReaderResult?.followUpEdit === draft;
      input.readOnly = cancel.disabled = submit.disabled = Boolean(locked);
    };
    draft.syncControls();
    cancel.addEventListener('click', () => {
      state.followUpEdit = null;
      form.remove();
      card.querySelector('.help-request-recovery')?.remove();
      trigger.focus();
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const question = input.value.trim();
      if ((hasQuestion && !question) || submit.disabled) return;
      draft.question = input.value; draft.running = true; draft.syncControls();
      try { await explainSelection('explain', 'detail', question, selected(), undefined, draft); }
      finally { draft.running = false; draft.syncControls(); }
    });
  }
  // Explain and Define requests still waiting for a connection, under the explanation they follow up, if any.
  function renderWaitingHelp(chapter, version, box) {
    if (state.explanationSelectionMode) return;
    const story = readerStory();
    for (const entry of waitingRequests(chapter, version)) {
      const selected = () => ({ text: entry.passage, start: entry.start, end: entry.end, sentence: entry.sentence || '', storyId: story.id, chapterId: chapter.id, versionId: version.id, helpId: entry.helpId || '', profile: entry.profile || profileSnapshot(story) });
      const card = waitingCard(entry, {
        retry: () => entry.kind === 'define' ? defineSelection(selected()) : explainSelection(entry.requestKind || 'explain', entry.action || 'initial', entry.followUp || '', selected()),
        discard: () => {
          const restore = removeWaiting(version, entry);
          try { persistReaderStory(story); } catch (error) { restore(); toast(error.message, { error: true }); }
          renderSavedHelp(chapter, version);
        }
      });
      const followed = entry.helpId ? [...box.querySelectorAll('.help-card')].find(node => node.dataset.helpId === entry.helpId) : null;
      (followed || box).append(card);
    }
  }
  function renderSavedHelp(chapter, version) {
    const box = $('reader-help'), section = $('reader-help-section'); box.textContent = '';
    // Cards follow the text: by selection start, then end; equal ranges keep the newest first. Stored order is unchanged.
    const offset = value => Number.isFinite(value) ? value : Infinity;
    const orderedHelp = (chapter.help || []).map((item,index)=>({item,index})).filter(row=>row.item.versionId === version.id).sort((a,b)=>{
      const byText = offset(a.item.start) - offset(b.item.start) || offset(a.item.end) - offset(b.item.end);
      if (byText) return byText;
      const at=Date.parse(a.item.createdAt||''), bt=Date.parse(b.item.createdAt||'');
      if(Number.isFinite(at)!==Number.isFinite(bt)) return Number.isFinite(at)?-1:1;
      return Number.isFinite(at)&&at!==bt ? bt-at : b.index-a.index;
    });
    if (state.explanationSelectionMode && orderedHelp.length) {
      const toolbar = document.createElement('div'); toolbar.className = 'explanation-selection-toolbar'; toolbar.setAttribute('role', 'toolbar'); toolbar.setAttribute('aria-label', t('Explanation selection'));
      const count = document.createElement('span'); count.className = 'selection-count'; count.setAttribute('aria-live', 'polite');
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'icon-btn danger-icon-btn delete-selected-explanations'; remove.setAttribute('aria-label', t('Delete selected explanations')); remove.title = t('Delete selected explanations');
      remove.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3"/></svg>';
      remove.addEventListener('click', () => removeSelectedExplanations(readerStory(), chapter, version, new Set(state.selectedExplanationIds)));
      const control = document.createElement('label'); control.className = 'selection-all-control';
      const all = document.createElement('input'); all.type = 'checkbox'; all.className = 'select-all-explanations';
      all.addEventListener('change', toggleAllExplanations); control.append(all);
      toolbar.append(count, remove, control); box.append(toolbar);
    }
    const pending = state.activeHelpRequest;
    const pendingMatches = pending && pending.storyId === readerStory()?.id && pending.chapterId === chapter.id && pending.versionId === version.id;
    if (pendingMatches && pending.action === 'initial') box.append(pending.loading);
    orderedHelp.forEach(({item}) => {
      const card = document.createElement('article'); card.className = 'help-card'; card.dataset.helpId = item.id;
      if (state.explanationSelectionMode) {
        card.classList.toggle('selected-card', state.selectedExplanationIds.has(item.id)); card.classList.add('selecting');
        const control = document.createElement('label'); control.className = 'explanation-check-control';
        const check = document.createElement('input'); check.type = 'checkbox'; check.className = 'explanation-select-checkbox'; check.checked = state.selectedExplanationIds.has(item.id); check.setAttribute('aria-label', localize(`Select explanation for ${item.passage}`));
        check.addEventListener('change', () => toggleExplanationSelection(item.id)); control.append(check); card.append(control);
      } else {
        const select = document.createElement('button'); select.type = 'button'; select.className = 'card-select-action'; select.textContent = t('Select explanation');
        select.addEventListener('click', event => { event.stopPropagation(); beginExplanationSelection(item.id); }); card.append(select);
      }
      const title = item.kind === 'translate' ? document.createElement('strong') : null; if (title) { title.className = 'help-text-selectable'; title.textContent = t('Translation'); }
      const quote = document.createElement('p'); quote.className = 'help-quote story-text help-text-selectable'; quote.lang = resolveLocale(readerStory().language) || SPEECH_LANGUAGES[readerStory().language] || 'en';
      const hasContext = validTextRange(version.story || '', item.contextStart, item.contextEnd) && item.contextStart <= item.start && item.contextEnd >= item.end;
      if (hasContext) renderHighlightedText(quote, version.story, version.storySegments, item.start, item.end, item.contextStart, item.contextEnd, { hideFurigana: !state.furigana });
      else quote.textContent = item.passage;
      const body = document.createElement('p'); body.className = 'help-text-selectable'; body.textContent = item.text; body.lang = item.explanationLanguage || 'en';
      const profile = item.profile || {};
      const stale = JSON.stringify(profile) !== JSON.stringify(profileSnapshot(readerStory()));
      const status = document.createElement('p'); status.className = 'helper help-text-selectable'; status.textContent = stale ? t('Based on an earlier reading profile.') : '';
      if (title) card.append(title);
      if (hasContext && !state.explanationSelectionMode) {
        const context = document.createElement('div'); context.className = 'help-context';
        const footer = document.createElement('div'); footer.className = 'help-context-footer';
        footer.append(createShowInTextButton(item.passage, () => showPassageInText(item.id))); context.append(quote, footer); card.append(context);
      } else card.append(quote);
      if (hasContext && item.contextTranslation) { const translation = document.createElement('p'); translation.className = 'help-context-translation help-text-selectable'; translation.textContent = item.contextTranslation; translation.lang = item.explanationLanguage || 'en'; card.append(translation); }
      if (item.followUp) { const initialQuestion = document.createElement('p'); initialQuestion.className = 'help-question help-text-selectable'; initialQuestion.textContent = item.followUp; card.append(initialQuestion); }
      card.append(body);
      const followUps = savedFollowUps(item);
      const regenerating = item.kind === 'explain' && !state.explanationSelectionMode;
      const selected = () => ({ text: item.passage, start: item.start ?? 0, end: item.end ?? ((item.start ?? 0) + item.passage.length), storyId: readerStory().id, chapterId: chapter.id, versionId: version.id, helpId: item.id, profile: profileSnapshot(readerStory()) });
      for (const [index, followUp] of followUps.entries()) {
        if (followUp.action === 'examples') {
          renderHelpExamples(card, followUp.examples, item.passage, readerStory().language, followUp.explanationLanguage,
            regenerating ? () => explainSelection('explain', 'examples', followUp.followUp || '', { ...selected(), replaceExamplesIndex: index, ...(followUp.id ? { replaceExamplesId: followUp.id } : {}) }) : null, followUp.followUp);
          continue;
        }
        const openEdit = () => {
          if (laneTaken(state, 'explain')) { toastBlocked(toast, takenReason(state, 'explain'), enableConcurrentRequests, openEdit); return; }
          if (state.pendingReaderResult) { toast(t('Save the completed response before starting another request.'), { error: true }); return; }
          const open = state.followUpEdit;
          if (open?.item !== item || open.index !== index) state.followUpEdit = { item, index, question: followUp.followUp || '' };
          renderSavedHelp(chapter, version);
          document.getElementById(`edit-follow-up-${item.id}-${index}-input`)?.focus();
        };
        // Regenerate opens the edit form (prefilled, question optional) so the prompt can change before asking again.
        const regenerate = regenerating ? createRegenerateButton(t('Regenerate explanation'), async () => openEdit()) : null;
        const editing = state.followUpEdit?.item === item && state.followUpEdit.index === index ? state.followUpEdit : null;
        if (followUp.followUp) {
          const row = document.createElement('div'); row.className = 'help-question-row';
          const question = document.createElement('p'); question.className = 'help-question help-text-selectable'; question.textContent = followUp.followUp; row.append(question);
          card.append(row);
          if (!state.explanationSelectionMode) {
            const draft = editing;
            const menu = document.createElement('details'); menu.className = 'follow-up-menu';
            const trigger = document.createElement('summary'); trigger.className = 'icon-btn follow-up-menu-toggle';
            trigger.setAttribute('aria-label', localize(`Actions for follow-up: ${followUp.followUp}`)); trigger.title = t('Follow-up actions');
            trigger.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.75"/><circle cx="12" cy="12" r="1.75"/><circle cx="12" cy="19" r="1.75"/></svg>';
            const actions = document.createElement('div'); actions.className = 'follow-up-menu-actions';
            const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'follow-up-edit'; edit.textContent = t('Edit');
            const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'follow-up-delete'; remove.textContent = t('Delete');
            actions.append(edit, remove); menu.append(trigger, actions); row.append(menu);
            menu.addEventListener('keydown', event => {
              if (event.key !== 'Escape' || !menu.open) return;
              event.preventDefault(); event.stopPropagation();
              menu.open = false; trigger.focus();
            });
            if (draft) renderFollowUpEdit(card, trigger, draft, index < followUps.length - 1, selected);
            remove.addEventListener('click', () => {
              if (pendingDeletionBlocked()) { toast(t('Finish or save the current AI response before deleting.')); return; }
              const story = readerStory();
              menu.open = false;
              confirmDeleteFollowUp(trigger, followUp.followUp, () => {
                deleteFollowUp(story, item, index);
                renderSavedHelp(chapter, version);
                const replacement = [...$('reader-help').querySelectorAll('.help-card')].find(node => node.dataset.helpId === item.id);
                toast(t('Follow-up deleted'));
                return replacement?.querySelector('.follow-up-menu-toggle') || replacement?.querySelector('.help-actions button');
              });
            });
            edit.addEventListener('click', () => { menu.open = false; openEdit(); });
          }
        } else if (editing && regenerate) {
          renderFollowUpEdit(card, regenerate, editing, index < followUps.length - 1, selected);
        }
        const more = document.createElement('div'); more.className = 'help-detail help-text-selectable'; more.lang = followUp.explanationLanguage || 'en'; renderDetailText(more, followUp.text); card.append(more);
        if (regenerate) { const row = document.createElement('div'); row.className = 'help-regenerate-row'; row.append(regenerate); card.append(row); }
      }
      if (item.kind === 'explain' && !state.explanationSelectionMode) {
        const buttons = document.createElement('div'); buttons.className = 'help-actions';
        const detail = document.createElement('button'); detail.type = 'button'; detail.className = 'small-btn'; detail.textContent = t('Explain further'); detail.setAttribute('aria-expanded', 'false');
        const hasExamples = followUps.some(entry => entry.action === 'examples');
        const examples = document.createElement('button'); examples.type = 'button'; examples.className = 'small-btn'; examples.textContent = t(hasExamples ? 'More examples' : 'Generate examples');
        const forms = [createAskForm(`follow-up-${item.id}`, detail, { label: t('What would you like explained?'), placeholder: t('E.g. How is this form different? (optional)'),
          run: question => explainSelection('explain', 'detail', question, selected()) })];
        // The first set needs no question; for more, the learner can say what the examples should show.
        if (hasExamples) {
          examples.setAttribute('aria-expanded', 'false');
          forms.push(createAskForm(`more-examples-${item.id}`, examples, { label: t('What would you like examples of?'), placeholder: t('E.g. With other nouns (optional)'),
            run: wish => explainSelection('explain', 'examples', wish, selected()) }));
          forms[0].other = forms[1]; forms[1].other = forms[0];
        } else examples.addEventListener('click', async () => {
          examples.disabled = true;
          try { await explainSelection('explain', 'examples', '', selected()); }
          finally { examples.disabled = false; }
        });
        buttons.append(detail, examples); card.append(buttons, ...forms);
      }
      if (stale) card.append(status);
      if (pendingMatches && pending.action !== 'initial' && pending.helpId === item.id) card.append(pending.loading);
      box.append(card);
      const isHelpText = event => !!event.target.closest?.('.help-text-selectable');
      wireLongPress(card,()=>beginExplanationSelection(item.id),event=>{
        if(isHelpText(event)||!state.explanationSelectionMode||event.target.closest?.('button,input,select,textarea,a,form'))return;
        event.preventDefault();toggleExplanationSelection(item.id);
      }, false, isHelpText);
    });
    renderWaitingHelp(chapter, version, box);
    section.hidden = !box.childElementCount;
    syncExplanationSelection();
    if (typeof refreshExplainedMarks === 'function') refreshExplainedMarks(chapter, version);
  }
  function refreshExplainedMarks(chapter, version) {
    const root = $('reader-story'); if (typeof root?.normalize !== 'function') return;
    const ranges = (chapter.help || []).filter(item => item.versionId === version.id && validTextRange(version.story || '', item.start, item.end) && version.story.slice(item.start, item.end) === item.passage)
      .sort((a, b) => (Date.parse(a.createdAt || '') || 0) - (Date.parse(b.createdAt || '') || 0))
      .map(item => ({ id: item.id, start: item.start, end: item.end, label: item.passage }));
    applyExplainedMarks(root, ranges);
    normalizeReaderControls(root);
  }
  function pulse(elements) {
    elements.forEach(node => { node.classList.add('mark-pulse'); setTimeout(() => node.classList.remove('mark-pulse'), 1400); });
  }
  function showPassageInText(helpId) {
    const marks = [...$('reader-story').querySelectorAll('mark.explained-expression')].filter(mark => mark.dataset.helpId === helpId);
    if (!marks.length) { toast(t('This passage is no longer highlighted.')); return; }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    marks[0].scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    pulse(marks);
  }
  function helpCardFor(helpId) { return [...$('reader-help').querySelectorAll('.help-card')].find(node => node.dataset.helpId === helpId); }
  function showExplanationForHelp(helpId) {
    const card = helpCardFor(helpId);
    if (card) revealCard(card);
  }
  const activateReaderText = createReaderActivation({
    root: $('reader-story'), glossaryFor: glossaryForTrigger,
    hasExplanation: helpId => !state.explanationSelectionMode && Boolean(helpCardFor(helpId)),
    selectionCollapsed: () => window.getSelection().isCollapsed,
    closeNote: () => closeWordNote(),
    showNote: (vocab, helpId) => showWordNote(vocab.trigger, vocab.notes, vocab.surface, helpId),
    showExplanation: showExplanationForHelp
  });
  $('reader-story').addEventListener('click', activateStoryText);
  $('reader-story').addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') activateReaderText(event); });
  return {
    activateStoryText, clearExplanationSelection, confirmReplaceHelp, createChapterLoading, createHelpLoading,
    helpContext, overlappingHelp, renderSavedHelp, resolvedHelpContext, savedFollowUps, showExplanationForHelp,
    validTextRange
  };
}
