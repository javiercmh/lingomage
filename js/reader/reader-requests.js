// Reader AI requests: readerAi, saving or releasing pending responses, and Explain with follow-ups and examples.
// See docs/architecture/generation-pipeline.md (help requests).
// The code is the former js/reader-help.js section, moved verbatim; app.js calls createReaderRequests where it used to be.
import { explanationField, explanationLanguage, localize, t } from '../core/i18n.js';
import { bindConnectionText, connectionError, modelUsable } from '../core/connection.js';
import { PROMPT_VERSION, READING_INSTRUCTIONS, helpInstructions } from '../generation/prompts.js';
import { ai } from '../bridge.js';
import { aiNotification } from '../core/ai-notification.js';
import { appendFailureDetails, failureInfo, recoverySummary, stoppedStatus } from '../generation/generation-errors.js';
import { lightModelChoice, lightTaskConfig } from '../core/light-model.js';
import { storyEffort } from '../core/model-suggestions.js';
import { markStoryActivity } from '../screens/library-activity.js';
import { saveBeforeAcknowledge } from '../core/request-lifecycle.js';
import { timingEntry } from '../generation/generation-timing.js';
import { helpContext, overlappingHelp, resolvedHelpContext, savedFollowUps, validTextRange } from './help-context.js';
import { addWaiting, removeWaiting } from './waiting-help.js';
import { helpAccess, laneTaken, takeLane, toastBlocked } from './help-lanes.js';
import { clearDefinePending, completeDefinePending, markDefinePending } from './pending-underline.js';
import { attachReadings, parseContent, readingPlan, validateExamples } from '../generation/learning-validation.js';
import { baseLanguage, frenchSpacing, languageKey, languageName, resolveLocale } from '../core/locales.js';

export function createReaderRequests({
  $, activeChapter, activeVersion, aiSession, confirmReplaceHelp, enableConcurrentRequests, createHelpLoading, finishGeneratedRequest,
  guideFor, LANGUAGES, normalizeChapters, persistReaderStory, readerPanel, readerStory,
  recordSelectionLookup, renderCheckpointRecovery, renderReaderGeneration, renderSavedHelp,
  runContentOperation, runtime, setReaderGeneration, showOperationResult, state,
  stopBackgroundContext, toast, updateReader, workspaceStorage
}) {
  // Requests of different lanes may run at once, but there is one place for a reply that is being saved, so each
  // waits its turn. A reply that could not be released does not hold it; the next request releases it first.
  const slotWaiters = [];
  let unreleased = null, saving = null;
  const freeSlot = () => { for (const resume of slotWaiters.splice(0)) resume(); };
  async function claimSlot(id) {
    while (state.pendingReaderResult || (state.pendingReaderRequestId && ![id, unreleased].includes(state.pendingReaderRequestId))) await new Promise(resume => slotWaiters.push(resume));
    // A request that could not be released gets one more try before it loses the slot.
    const stale = state.pendingReaderRequestId;
    if (stale && stale !== id) ai.acknowledge(stale).catch(() => {});
    state.pendingReaderRequestId = id;
  }
  // An error from readerAi is marked released: the caller must not release again, or it could take the reply of
  // another tool that has the slot by then.
  async function readerAi(...args) {
    try { return await requestReader(...args); }
    catch (error) { error.released = true; throw error; }
  }
  async function requestReader(kind, input, instructions, requestPanel, config = { providerId: state.providerId, model: state.model, reasoning: storyEffort(state) }) {
    if (config.signal?.stopped || config.signal?.cancelledByUser) throw new Error('Request cancelled.');
    workspaceStorage.assertWritable();
    // alongside: a reader tool's request. It may run next to other tools' requests and to a generation, which owns
    // state.requestId, so it keeps its own id and never touches that slot.
    const shared = !config.alongside;
    if (shared && state.pendingReaderResult) throw new Error('Save the completed response before starting another request.');
    if (shared && state.requestId) throw new Error('Another AI request is still running. Wait for it to finish before starting another.');
    if (!ai.available) throw new Error(ai.hostSettings ? 'Connect an AI service in Settings.' : 'Connect an AI service in App² Settings → AI first.');
    // A list that could not load (no connection) does not stop the attempt: its failure is what tells the learner.
    const model = state.models.find(item => item.id === config.model) || (modelUsable(state, config.model) ? { id: config.model } : null); if (!model) throw new Error(String(config.model || '').trim() ? 'The selected AI model is not available now. Open Settings and choose an available model.' : 'No AI model is selected. Open Settings and choose an AI model first.');
    const { providers } = await ai.providers();
    const connected = providers?.filter(provider => provider.connected) || [];
    const provider = connected.find(item => item.id === (config.providerId || state.providerId)) || connected[0];
    if (!provider) throw new Error(ai.hostSettings ? 'Connect an AI service in Settings.' : 'Connect an AI service in App² Settings → AI first.');
    if (config.providerId && provider.id !== config.providerId) throw new Error('The available AI service changed. Choose a model in Settings first.');
    const providerId = provider.id;
    if (shared) state.requestId = 'starting';
    let id; const startedAt = Date.now();
    try { id = await aiSession.start({ providerId, model: model.id, instructions, input: JSON.stringify({ kind, ...input }), reasoningEffort: model.reasoningLevels?.includes(config.reasoning) ? config.reasoning : undefined, ...aiNotification(kind) }); }
    catch (error) { if (shared) state.requestId = null; throw error; }
    if (shared) state.requestId = id;
    let running = true;
    config.onTaskStarted?.();
    const panel = requestPanel || (['continue','rewrite'].includes(kind) ? $('reader-chapter-status') : $('reader-help'));
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'small-btn reader-ai-cancel'; cancel.textContent = t('Cancel request');
    let cancelled = false;
    cancel.addEventListener('click', async () => { if (shared ? state.requestId !== id : !running) return; cancel.disabled = true; cancelled = true; if (config.signal) config.signal.cancelledByUser=true; try { await ai.cancel(id); } catch (error) { cancelled = false; cancel.disabled = false; toast(localize(`Could not cancel: ${error.message}`)); } });
    panel.append(cancel);
    if (config.signal?.cancelledByUser) cancel.click();
    renderReaderGeneration();
    try {
      const result = await ai.wait(id); await claimSlot(id); if (cancelled) throw new Error('Request cancelled.');
      // Story-context summaries before Continue or Rewrite are the operation's first step; their times go with it.
      if (Array.isArray(config.signal?.timings) && ['summary','memory-compact'].includes(kind)) config.signal.timings.push(timingEntry({ stage: 'context', part: kind, model: model.id, reasoning: config.reasoning, startedAt, completedAt: Date.now(), outcome: 'ok' }));
      return result;
    }
    catch (error) {
      await claimSlot(id);
      try { await releaseInvalidReaderResponse(); } catch (releaseError) { error.releaseFailure = releaseError.message; }
      if (cancelled && config.signal && !config.signal.stopped) config.signal.cancelledByUser = true;
      throw cancelled ? new Error('Request cancelled.') : error;
    }
    finally { running = false; if (shared && state.requestId === id) state.requestId = null; cancel.remove(); }
  }
  async function acknowledgeReaderResult() {
    if (!state.pendingReaderRequestId) {
      // Nothing left to release: a saved result must not keep the place from the next reply.
      if (state.pendingReaderResult?.saved) { state.pendingReaderResult = null; freeSlot(); }
      return;
    }
    if (!state.pendingReaderResult?.saved) throw new Error('Save the completed response before starting another request.');
    const id = state.pendingReaderRequestId;
    try { await ai.acknowledge(id); } catch (error) { if (error.code !== 'not_found') throw error; }
    state.pendingReaderRequestId = null; state.pendingReaderResult = null; freeSlot();
  }
  async function releaseSavedInference() {
    while (saving) await saving; // another tool's reply is just being saved
    if (state.pendingReaderResult?.saving) throw new Error('The completed response is still being saved.');
    if (state.pendingReaderResult && !state.pendingReaderResult.saved) throw new Error('Save the completed response before starting another request.');
    if (state.pendingGeneration) {
      if (!state.pendingGeneration.saved) throw new Error('Save the completed story before starting another request.');
      if (!await finishGeneratedRequest()) throw new Error(state.pendingGeneration?.error || 'Finish the completed story request first.');
    } else if (state.pendingStoryRequestId) {
      const id = state.pendingStoryRequestId; await ai.acknowledge(id);
      if (state.requestId === id) state.requestId = null; state.pendingStoryRequestId = null;
    }
    if (state.pendingReaderResult) await acknowledgeReaderResult();
    else await releaseInvalidReaderResponse();
  }
  async function releaseInvalidReaderResponse() {
    if (!state.pendingReaderRequestId || state.pendingReaderResult) return;
    const id = state.pendingReaderRequestId;
    try { await ai.acknowledge(id); } catch (error) { if (error.code !== 'not_found') { unreleased = id; freeSlot(); throw error; } }
    if (state.pendingReaderRequestId === id) { state.pendingReaderRequestId = null; freeSlot(); }
  }
  async function savePendingReaderResult() {
    const pending = state.pendingReaderResult; if (!pending) return;
    if (pending.saving) throw new Error('The completed response is still being saved.');
    pending.saving = true;
    let settle; const done = saving = new Promise(resolve => { settle = resolve; });
    try {
      await saveBeforeAcknowledge({
        saved: pending.saved,
        apply: pending.apply,
        persist: () => persistReaderStory(pending.story),
        onSaved: () => {
          pending.saved = true;
          pending.onSaved?.();
        },
        acknowledge: acknowledgeReaderResult
      });
      if (!pending.alongsideNotes && runtime.readerGeneration?.storyId === pending.story.id && !(state.readerEditBusy && pending.story.memoryRebuild)) { runtime.readerGeneration.phase = 'ready'; runtime.readerGeneration.message = t('Ready'); }
    } catch (error) { pending.failure=failureInfo(error,'saving',pending.saved ? 'release' : 'save'); throw error; }
    finally { pending.saving = false; if (saving === done) saving = null; settle(); renderReaderGeneration(); }
  }
  function renderPendingReaderResult() {
    document.querySelectorAll('.reader-response-recovery').forEach(panel => panel.remove());
    const pending = state.pendingReaderResult;
    if (!pending || pending.story.id !== state.readerId) return;
    const location = pending.readerLocation;
    const chapter = activeChapter(), version = activeVersion(chapter);
    if (location && (location.chapterId !== chapter.id || location.versionId !== version.id)) return;
    const box = $('reader-help'); $('reader-help-section').hidden = false;
    const host = location?.helpId ? [...box.querySelectorAll('.help-card')].find(card => card.dataset.helpId === location.helpId) || box : box;
    const recovery=document.createElement('section'); recovery.className='recovery-panel reader-response-recovery';
    if (location?.followUp) { const question = document.createElement('p'); question.className = 'help-question help-text-selectable'; question.textContent = location.followUp; recovery.append(question); }
    const note = document.createElement('p'); note.textContent = pending.saved ? t('Response saved. Finish releasing the AI request to continue.') : `${pending.preview}\n\n${t('This completed response still needs saving.')}`;
    recovery.append(note);
    if (pending.failure) appendFailureDetails(recovery,pending.failure);
    const actions=document.createElement('div'); actions.className='recovery-actions';
    const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'secondary-btn save-generated-retry'; retry.textContent = pending.saved ? t('Finish request') : t('Save response');
    retry.addEventListener('click', async () => {
      retry.disabled = true;
      try { await savePendingReaderResult(); if (state.readerId === pending.story.id) updateReader(); toast(t('Response saved')); }
      catch (error) { note.textContent = `${pending.preview}\n\n${localize(error.message)}`; retry.disabled = false; }
    });
    actions.append(retry); recovery.append(actions); host.append(recovery);
  }
  // French explanations get the same non-breaking spaces as French stories.
  function decodeHelp(text, action = 'initial', explaining = '') {
    const spaced = string => frenchSpacing(string, explaining);
    if (action === 'detail') {
      const raw = String(text || '').trim();
      if (!raw) throw new Error('The AI response was incomplete or invalid.');
      const legacy = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
      try {
        const value = JSON.parse(legacy);
        if (value && typeof value === 'object' && !Array.isArray(value) && typeof value.explanation === 'string' && value.explanation.trim()) {
          return { explanation: spaced(value.explanation) };
        }
      } catch { /* Plain text is the current detail contract. */ }
      return { explanation: spaced(raw) };
    }
    let value;
    try { value = JSON.parse(String(text || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')); }
    catch { throw new Error('The AI response was not valid JSON.'); }
    const fail = () => { throw new Error('The AI response was incomplete or invalid.'); };
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail();
    if (action === 'examples') {
      if (!Array.isArray(value.examples) || value.examples.length !== 3) fail();
      for (const example of value.examples) {
        if (!example || typeof example.sentence !== 'string' || !example.sentence.trim() || typeof example.translation !== 'string' || !example.translation.trim() || !validTextRange(example.sentence, example.highlightStart, example.highlightEnd)) fail();
        if (example.segments !== undefined && (!Array.isArray(example.segments) || !example.segments.every(part => part && typeof part.text === 'string' && (part.reading === undefined || typeof part.reading === 'string')) || example.segments.map(part => part.text).join('') !== example.sentence)) fail();
      }
    } else if (typeof value.explanation !== 'string' || !value.explanation.trim() || (value.contextTranslation !== undefined && typeof value.contextTranslation !== 'string')) fail();
    if (action === 'examples') return { ...value, examples: value.examples.map(example => ({ ...example, translation: spaced(example.translation) })) };
    return { ...value, explanation: spaced(value.explanation), ...(value.contextTranslation ? { contextTranslation: spaced(value.contextTranslation) } : {}) };
  }
  // Japanese examples get their kanji readings from a second request, after they are saved: without them (failed,
  // cancelled or closed meanwhile) the examples stay as they are.
  async function addExampleReadings({ story, chapter, version, helpId, item, config }) {
    const content = { examples: item.examples };
    let request = null;
    const viewing = () => state.readerId === story.id && activeChapter().id === chapter.id && activeVersion().id === version.id;
    const repaint = () => { if (!viewing()) return; const panel = readerPanel(), current = panel.scrollTop; renderSavedHelp(activeChapter(), activeVersion()); panel.scrollTop = current; };
    try {
      const plan = readingPlan(content, 'examples');
      if (!plan.spans.length) return;
      request = { storyId: story.id, chapterId: chapter.id, versionId: version.id, helpId, action: 'examples', loading: createHelpLoading('examples', '', { title: t('Adding kanji readings…') }) };
      state.activeHelpRequest = request; repaint();
      const raw = await readerAi('examples', { kind: 'readings', languageCode: 'ja', spans: plan.spans }, READING_INSTRUCTIONS, request.loading, { ...config, alongside: true });
      const { examples } = attachReadings(content, plan, parseContent(raw), 'examples');
      // The explanation may have been deleted meanwhile; its readings are then dropped.
      const help = normalizeChapters(story).find(entry => entry.id === chapter.id)?.help?.find(entry => entry.id === helpId);
      const before = help?.followUps;
      if (before?.some(entry => entry.id === item.id)) {
        help.followUps = before.map(entry => entry.id === item.id ? { ...entry, examples } : entry);
        try { persistReaderStory(story); } catch (error) { help.followUps = before; throw error; }
      }
      await releaseInvalidReaderResponse();
    } catch (error) {
      if (error.message === 'Request cancelled.') toast(t('Request cancelled'));
      else console.error('Could not add readings to examples', error);
      // An error from readerAi has released its request already.
      if (!error.released) try { await releaseInvalidReaderResponse(); } catch { /* the next request releases it first */ }
    } finally {
      if (request) {
        if (state.activeHelpRequest === request) state.activeHelpRequest = null;
        request.loading.remove(); repaint();
      }
    }
  }
  async function explainSelection(kind = 'explain', action = 'initial', followUp = '', selected = state.readerSelection, onTaskStarted, followUpEdit) {
    const passage = selected; if (!passage) return;
    if (runtime.backgroundRun) await stopBackgroundContext();
    const access = helpAccess(state, runtime, 'explain');
    if (access.blocked) { toastBlocked(toast, access.reason, enableConcurrentRequests, () => explainSelection(kind, action, followUp, passage, onTaskStarted, followUpEdit)); return; }
    const story = readerStory();
    const chapter = normalizeChapters(story).find(item => item.id === passage.chapterId);
    const version = chapter?.versions.find(item => item.id === passage.versionId);
    if (story.id !== passage.storyId || !version) return;
    if (!validTextRange(version.story, passage.start, passage.end) || version.story.slice(passage.start, passage.end) !== passage.text) { toast(t('Select the passage again to request help.')); return; }
    const existingHelp = action !== 'initial' ? chapter.help?.find(entry => entry.id === passage.helpId) : null;
    if (action !== 'initial' && !existingHelp) return;
    const replacedEntry = followUpEdit && existingHelp === followUpEdit.item ? savedFollowUps(existingHelp)[followUpEdit.index] : null;
    if (followUpEdit && (!replacedEntry || replacedEntry.action === 'examples')) return;
    if (action === 'initial') {
      const overlaps = overlappingHelp(chapter, version.id, passage.start, passage.end);
      if (overlaps.length && !await confirmReplaceHelp(overlaps)) return;
    }
    const providerId = state.providerId, model = state.model, reasoning = storyEffort(state);
    // Explain and Explain further use the light model when Settings → Advanced ticks Explanations; Examples go
    // through the pipeline, which applies the Examples task itself.
    const explainConfig = lightTaskConfig(state, 'explanations');
    if (laneTaken(state, 'explain')) return; // taken while the replace dialog was open
    const freeLane = takeLane(state, 'explain');
    try {
      try { persistReaderStory(story); await releaseSavedInference(); }
      catch (error) { toast(error.message, { error: true }); renderPendingReaderResult(); return; }
      if (!onTaskStarted) {
        $('selection-toolbar').hidden = true;
        if ($('selection-listen-chip')) $('selection-listen-chip').hidden = true;
      }
      const box = $('reader-help');
      // What a later Retry needs if no connection is there now.
      const waiting = { kind: 'explain', requestKind: kind, action, followUp, passage: passage.text, start: passage.start, end: passage.end, ...(existingHelp ? { helpId: existingHelp.id } : {}), ...(passage.profile ? { profile: passage.profile } : {}) };
      const liveVersion = () => normalizeChapters(story).find(item => item.id === chapter.id)?.versions.find(item => item.id === version.id) || version;
      const helpRequest = { storyId: story.id, chapterId: chapter.id, versionId: version.id, helpId: existingHelp?.id || '', action, loading: createHelpLoading(action, followUp) };
      state.activeHelpRequest = helpRequest;
      setReaderGeneration({ storyId: story.id, pathId: story.activePathId, chapterId: chapter.id, versionId: version.id, helpId: existingHelp?.id, kind: 'explain', phase: 'working', message: action === 'initial' ? t('Explaining selection…') : action === 'detail' ? t('Writing more detail…') : t('Generating examples…') });
      renderSavedHelp(chapter, version);
      if (action === 'initial') markDefinePending(passage, 'explain');
      const clearLoading = () => {
        if (state.activeHelpRequest === helpRequest) state.activeHelpRequest = null;
        helpRequest.loading.remove();
      };
      // Examples are checkpointed like a chapter. While another generation waits unfinished, that one keeps the slot and
      // these are requested like any other explanation.
      const checkpointed = action === 'examples' && !runtime.pipeline?.records.length;
      try {
        const context = helpContext(version.story, passage.start, passage.end);
        const savedHistory = existingHelp ? savedFollowUps(existingHelp) : [];
        const retainedHistory = followUpEdit ? savedHistory.slice(0, followUpEdit.index) : savedHistory;
        const promptHistory = followUpEdit ? retainedHistory.filter(entry => entry.action !== 'examples') : retainedHistory;
        const previousExplanation = existingHelp ? JSON.stringify({ explanation: existingHelp.text, followUps: promptHistory.map(entry => ({ action: entry.action || 'detail', question: entry.followUp || '', text: entry.text || '', examples: entry.examples })) }) : '';
        const key = languageKey(story.language), locale = resolveLocale(story.language), explaining = explanationLanguage(state, locale), explainingField = explanationField(state, locale);
        // Examples follow the level of the chapter they come from, described as it was for the story (PED-002).
        const difficulty = action === 'examples' && version.difficulty || story.difficulty, levelDescription = action === 'examples' && guideFor?.(key, difficulty);
        const helpInput={ action, language:LANGUAGES[key] || languageName(story.language), languageCode:locale, difficulty, ...(levelDescription ? { levelDescription } : {}), sourceText:version.story, start:passage.start, end:passage.end, passage:passage.text, ...context, profile:passage.profile, followUp, previousExplanation, ...(action === 'detail' && replacedEntry?.text ? { replacedAnswer: replacedEntry.text } : {}) };
        if (checkpointed) {
          const op=await runContentOperation({kind:'examples',language:locale,input:helpInput,instructions:helpInstructions(action, locale, explaining),config:{providerId,model,reasoning,light:lightModelChoice(state),retryBroken:state.retryBrokenReplies !== false,...explainingField},target:{storyId:story.id,chapterId:chapter.id,versionId:version.id,helpId:existingHelp.id,start:passage.start,end:passage.end,passage:passage.text,...(Number.isInteger(passage.replaceExamplesIndex) ? {replaceIndex:passage.replaceExamplesIndex,...(passage.replaceExamplesId ? {replaceId:passage.replaceExamplesId} : {})} : {})}});
          clearLoading(); recordSelectionLookup(passage, 'examples'); showOperationResult(op); return;
        }
        const config = action === 'examples' ? lightTaskConfig(state, 'examples') : explainConfig;
        const raw = await readerAi(action === 'examples' ? 'examples' : kind, helpInput, helpInstructions(action, locale, explaining), helpRequest.loading, {
          ...config, alongside: true, onTaskStarted
        });
        const result = action === 'examples' ? validateExamples(parseContent(raw), locale, { requireHighlight: true, explaining }) : decodeHelp(raw, action, explaining);
        clearLoading();
        const item = { id: crypto.randomUUID?.() || `help-${Date.now()}`, kind, action, passage: passage.text, start: passage.start, end: passage.end, chapterId: passage.chapterId, versionId: passage.versionId, text: result.explanation || '', followUp, profile: passage.profile, createdAt: new Date().toISOString(), providerId: config.providerId, model: config.model, promptVersion: PROMPT_VERSION, ...explainingField };
        if (action === 'examples') item.examples = result.examples;
        if (action === 'initial') Object.assign(item, resolvedHelpContext(version.story, passage, result));
        if (runtime.readerGeneration) runtime.readerGeneration.helpId = existingHelp?.id || item.id;
        const preview = action === 'examples' ? result.examples.map(example => `${example.sentence}\n${example.translation}`).join('\n\n') : item.text;
        state.pendingReaderResult = { story, saved: false, preview, followUpEdit, readerLocation: { chapterId: chapter.id, versionId: version.id, helpId: existingHelp?.id || '', followUp }, onSaved: followUpEdit ? () => {
          if (state.followUpEdit === followUpEdit) state.followUpEdit = null;
          if (state.readerId === story.id && activeChapter().id === chapter.id && activeVersion().id === version.id) {
            const panel = readerPanel(), current = panel.scrollTop;
            renderSavedHelp(chapter, version); panel.scrollTop = current;
          }
        } : undefined, apply() {
          // Saved with the explanation in the one write; the returned rollback restores the previous value or its absence.
          const undoActivity = markStoryActivity(story);
          // The answer arrived, so the request no longer waits for a connection.
          const restoreWaiting = removeWaiting(liveVersion(), waiting);
          if (existingHelp) {
            const before = { ...existingHelp };
            // Regenerated examples take the place of the ones they were asked from.
            const at = action === 'examples' ? passage.replaceExamplesIndex : undefined;
            const replaces = retainedHistory[at]?.action === 'examples' && (!passage.replaceExamplesId || retainedHistory[at].id === passage.replaceExamplesId);
            const followUps = replaces ? retainedHistory.map((entry, index) => index === at ? item : entry) : [...retainedHistory, item];
            Object.assign(existingHelp, { followUps });
            // Retain the legacy latest-detail fields for older readers.
            if (action === 'detail') Object.assign(existingHelp, { more: item.text, detailProvenance: item });
            return () => { for (const key of Object.keys(existingHelp)) delete existingHelp[key]; Object.assign(existingHelp, before); undoActivity(); restoreWaiting(); };
          }
          const before = chapter.help || [];
          const replaced = new Set(overlappingHelp(chapter, version.id, item.start, item.end));
          chapter.help = [...before.filter(entry => !replaced.has(entry)), item];
          return () => { chapter.help = before; undoActivity(); restoreWaiting(); };
        } };
        // The learner may have kept reading during the request: the re-render keeps where they are now, not where they asked.
        try { await savePendingReaderResult(); }
        catch { if (state.readerId === story.id) renderPendingReaderResult(); return; }
        if (action === 'initial') await completeDefinePending('explain');
        if (!followUpEdit && state.readerId === story.id && activeChapter().id === chapter.id && activeVersion().id === version.id) {
          const panel = readerPanel(), current = panel.scrollTop;
          renderSavedHelp(chapter, version); panel.scrollTop = current;
        }
        recordSelectionLookup(passage, action === 'initial' ? 'explain' : action);
        if (action === 'examples' && baseLanguage(locale) === 'ja') await addExampleReadings({ story, chapter, version, helpId: existingHelp.id, item, config });
      } catch (error) {
        clearLoading();
        // Refused before it started for lack of a connection: close the question sheet, so Retry is not behind it.
        if (connectionError(error)) onTaskStarted?.(() => {});
        const cancelled = error.message === 'Request cancelled.' || error.code === 'generation_cancelled';
        if (!error.released) try { await releaseInvalidReaderResponse(); } catch {}
        if (runtime.readerGeneration?.storyId === story.id) {
          setReaderGeneration(cancelled
            ? (state.pendingReaderRequestId ? { ...runtime.readerGeneration, phase: 'cleanup', message: t('Could not finish cancelled request.') } : null)
            : { ...runtime.readerGeneration, ...stoppedStatus(error, t('Request stopped.')) });
        }
        const failure = failureInfo(error,action);
        // Saved with the story, the request and its Retry are still there after the app closes. An edit of an
        // earlier follow-up and Examples keep their own place (the edit form; the saved operation).
        let kept = false;
        if (!cancelled && failure.category === 'connection' && !followUpEdit && action !== 'examples' && !state.pendingReaderRequestId) {
          const target = liveVersion(), before = target.waiting;
          addWaiting(target, { ...waiting, createdAt: new Date().toISOString(), failure });
          try { persistReaderStory(story); kept = true; } catch { if (before) target.waiting = before; else delete target.waiting; }
        }
        if (state.readerId === story.id && activeChapter().id === chapter.id && activeVersion().id === version.id) {
          renderSavedHelp(chapter, version);
          const card = existingHelp ? [...box.querySelectorAll('.help-card')].find(node => node.dataset.helpId === existingHelp.id) : null;
          const form = action === 'detail' && !followUpEdit ? card?.querySelector('.help-follow-up') : null;
          if (form) {
            form.hidden = false;
            const input = form.querySelector('input'); if (input) input.value = followUp;
            const button = card.querySelector('.help-actions button'); if (button) { button.hidden = true; button.setAttribute('aria-expanded', 'true'); }
          }
          if (cancelled) { if (!state.pendingReaderRequestId) toast(t('Request cancelled')); return; }
          if (runtime.pipeline?.busy || checkpointed && runtime.pipeline?.records.length) { renderCheckpointRecovery(); return; }
          if (kept) { $('reader-help-section').hidden = false; return; }
          const recovery = document.createElement('section'); recovery.className='recovery-panel help-request-recovery';
          const offlineWait = failure.category === 'connection';
          if (offlineWait) recovery.classList.add('recovery-neutral');
          const note = document.createElement('p'); note.setAttribute('role', offlineWait ? 'status' : 'alert');
          bindConnectionText(note, () => recoverySummary({kind:action === 'initial' ? 'explain' : action,error:error.message,failure})); recovery.append(note);
          appendFailureDetails(recovery, failureInfo(error,action));
          const actions=document.createElement('div'); actions.className='recovery-actions';
          const retry=document.createElement('button'); retry.type='button'; retry.className='secondary-btn'; retry.textContent=state.pendingReaderRequestId ? t('Finish request') : t('Retry');
          const retrySelection=JSON.parse(JSON.stringify(passage));
          retry.addEventListener('click', async () => {
            const again = helpAccess(state, runtime, 'explain');
            if (again.blocked) { toastBlocked(toast, again.reason, enableConcurrentRequests, () => retry.click()); return; }
            if (state.readerId !== retrySelection.storyId) return;
            retry.disabled=true;
            try {
              const finishing=retry.textContent === t('Finish request');
              await releaseInvalidReaderResponse();
              if (finishing) {
                if (followUpEdit) { recovery.remove(); return; }
                retry.textContent=t('Retry'); note.textContent=t('Previous request finished. Retry to request a new response.'); return;
              }
              recovery.remove();
              await explainSelection(kind,action,followUp,retrySelection);
            } catch (releaseError) { note.textContent=t('Could not finish the previous request. Try Finish request again.'); }
            finally { retry.disabled=false; }
          });
          if (!followUpEdit || state.pendingReaderRequestId) { actions.append(retry); recovery.append(actions); }
          if (form) form.append(recovery); else (card || box).append(recovery);
          $('reader-help-section').hidden = false;
        }
      } finally { clearLoading(); }
    } finally { if (action === 'initial') clearDefinePending('explain'); freeLane(); renderReaderGeneration(); }
  }
  return {
    decodeHelp, explainSelection, readerAi, releaseInvalidReaderResponse, releaseSavedInference, renderPendingReaderResult,
    savePendingReaderResult
  };
}
