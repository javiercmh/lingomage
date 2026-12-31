// Reader AI requests: readerAi, save/acknowledge/release lifecycle, explainSelection (initial, detail, follow-up edit,
// retry, cancellation, cleanup bar, scroll preservation, contracts) and examples validation.
import assert from 'node:assert/strict';
import { bridge, loadFactory, deps, stubDom } from './support/factory-harness.mjs';
import { PROMPT_VERSION, helpInstructions } from '../js/generation/prompts.js';
import { validateExamples } from '../js/generation/learning-validation.js';
import { japaneseSegments } from '../js/reader/reader-text.js';

const createReaderRequests = await loadFactory('js/reader/reader-requests.js', 'createReaderRequests');
const createHelpCards = await loadFactory('js/reader/help-cards.js', 'createHelpCards');
const createGenerationBar = await loadFactory('js/generation/generation-bar.js', 'createGenerationBar');

const LANGUAGES = { ja: 'Japanese', de: 'German', ru: 'Russian', 'es-CL': 'Spanish' };
const SPEECH_LANGUAGES = { de: 'de-DE', ja: 'ja-JP', ru: 'ru-RU', 'es-CL': 'es-CL' };

function makeHarness(overrides = {}) {
  const dom = stubDom();
  globalThis.document = dom.document;
  const runtime = {};
  const state = { models: [{ id: 'mock' }, { id: 'model' }], providerId: 'mock', model: 'mock', ...(overrides.state || {}) };
  const cards = createHelpCards(deps({ $: dom.$, state, SPEECH_LANGUAGES }));
  let readerGeneration = null;
  const req = createReaderRequests(deps({
    $: dom.$,
    state,
    runtime,
    LANGUAGES,
    workspaceStorage: { assertWritable() {} },
    helpContext: cards.helpContext,
    resolvedHelpContext: cards.resolvedHelpContext,
    validTextRange: cards.validTextRange,
    savedFollowUps: cards.savedFollowUps,
    overlappingHelp: cards.overlappingHelp,
    createHelpLoading: cards.createHelpLoading,
    setReaderGeneration: value => { readerGeneration = value; runtime.readerGeneration = value; },
    renderReaderGeneration() {},
    renderSavedHelp() {},
    renderPendingReaderResult() {},
    renderCheckpointRecovery() {},
    recordSelectionLookup() {},
    readerPanel: () => ({ scrollTop: 0 }),
    ...overrides.deps
  }));
  return { dom, state, runtime, cards, req, get readerGeneration() { return readerGeneration; } };
}

function resetBridgeAi(overrides = {}) {
  bridge.ai.available = true;
  bridge.ai.providers = async () => ({ providers: [{ id: 'mock', connected: true }] });
  bridge.ai.wait = async () => '';
  bridge.ai.acknowledge = async () => {};
  bridge.ai.cancel = async () => {};
  Object.assign(bridge.ai, overrides);
}

// 1. Save failure retention, request blocking, acknowledgement failure, explicit retry.
{
  let failsSave = true, failsAck = false, durable, applied = 0, acked = 0;
  const story = { id: 'A', value: 0 };
  resetBridgeAi({
    acknowledge: async () => { if (failsAck) throw Error('ack'); acked++; }
  });
  const { state, req } = makeHarness({
    state: { pendingReaderRequestId: 'request', readerId: 'A' },
    deps: {
      persistReaderStory: s => { if (failsSave) throw Error('disk'); durable = JSON.parse(JSON.stringify(s)); }
    }
  });
  state.pendingReaderResult = { story, saved: false, apply() { story.value++; applied++; return () => story.value--; } };
  await assert.rejects(req.savePendingReaderResult(), /disk/);
  assert.equal(story.value, 0); assert.equal(acked, 0);
  await assert.rejects(req.releaseSavedInference(), /Save the completed/);
  assert.equal(acked, 0);
  failsSave = false; failsAck = true;
  await assert.rejects(req.savePendingReaderResult(), /ack/);
  assert.equal(story.value, 1); assert.equal(durable.value, 1); assert.equal(state.pendingReaderResult.saved, true);
  failsAck = false;
  await req.savePendingReaderResult();
  assert.equal(applied, 2); assert.equal(story.value, 1); assert.equal(acked, 1); assert.equal(state.pendingReaderResult, null);
  console.log('PASS save failure retention, request blocking, acknowledgement failure, explicit retry');
}

// 2. Overlapping help blocked; response remains anchored after switching stories and captures model provenance; activity stamped only on result save.
{
  let finish, helpRequests = 0;
  const persisted = [];
  const original = { id: 'A', language: 'ja', chapters: [{ id: 'CA', help: [], versions: [{ id: 'VA', story: '日本' }] }] };
  const other = { id: 'B', language: 'de', chapters: [{ id: 'CB', help: [], versions: [{ id: 'VB' }] }] };
  let current = original;
  resetBridgeAi({
    wait: () => new Promise(r => { finish = r; })
  });
  const { state, req } = makeHarness({
    state: { readerId: 'A', readerSelection: { storyId: 'A', text: '日本', start: 0, end: 2, chapterId: 'CA', versionId: 'VA', profile: {} }, model: 'mock', providerId: 'mock' },
    deps: {
      readerStory: () => current,
      normalizeChapters: s => s.chapters,
      activeChapter: () => current.chapters[0],
      activeVersion: () => current.chapters[0].versions[0],
      readerPanel: () => ({ scrollTop: 150 }),
      persistReaderStory(story) { persisted.push({ id: story.id, stamp: story.lastActivityAt }); },
      aiSession: { start: async () => { helpRequests++; return 'req-overlap'; } }
    }
  });
  const pending = req.explainSelection();
  await new Promise(r => setImmediate(r));
  await req.explainSelection();
  assert.equal(helpRequests, 1);
  assert.equal(state.activeHelpRequest.storyId, 'A');
  assert.equal(state.activeHelpRequest.chapterId, 'CA');
  assert.equal(state.activeHelpRequest.versionId, 'VA');
  assert.equal(state.activeHelpRequest.action, 'initial');
  current = other; state.readerId = 'B'; state.model = 'changed-model';
  finish(JSON.stringify({ translation: 'Japan', explanation: 'Meaning' }));
  await pending;
  assert.equal(original.chapters[0].help.length, 1);
  assert.equal(other.chapters[0].help.length, 0);
  assert.equal(original.chapters[0].help[0].model, 'mock');
  console.log('PASS overlapping help blocked; response remains anchored after switching stories and captures model provenance');
  assert.equal(persisted.length, 2, 'one pre-request save and one result save');
  assert.equal(persisted[0].stamp, undefined, 'the pre-request save is not activity');
  assert.ok(Number.isFinite(Date.parse(persisted[1].stamp)), 'the stamp rides the same write as the saved explanation');
  assert.equal(original.lastActivityAt, persisted[1].stamp);
  assert.equal(other.lastActivityAt, undefined, 'only the story that received content is stamped');
  console.log('PASS explanation activity is stamped only with the saved result, never by the pre-request save');
}

// 3. Explanation save failure restores absence of stamp; retry stamps; ack failure keeps it; release does not restamp.
{
  const target = { id: 'F', language: 'ja', chapters: [{ id: 'CF', help: [], versions: [{ id: 'VF', story: '日本' }] }] };
  let resolveAi, failSave = true, failAck = true;
  const saves = [];
  resetBridgeAi({
    wait: () => new Promise(r => { resolveAi = r; }),
    acknowledge: async () => { if (failAck) throw new Error('ack down'); }
  });
  const { state, req } = makeHarness({
    state: { readerId: 'F', readerSelection: { storyId: 'F', text: '日本', start: 0, end: 2, chapterId: 'CF', versionId: 'VF', profile: {} }, model: 'mock', providerId: 'mock' },
    deps: {
      readerStory: () => target,
      normalizeChapters: s => s.chapters,
      activeChapter: () => target.chapters[0],
      activeVersion: () => target.chapters[0].versions[0],
      persistReaderStory(story) { saves.push(story.lastActivityAt); if (failSave && saves.length > 1) throw new Error('disk full'); },
      aiSession: { start: async () => 'req-F' }
    }
  });
  const request = req.explainSelection();
  await new Promise(r => setImmediate(r));
  resolveAi(JSON.stringify({ translation: 'Japan', explanation: 'Meaning' }));
  await request;
  assert.equal(target.lastActivityAt, undefined, 'a failed save leaves no stamp');
  assert.equal(target.chapters[0].help.length, 0);
  assert.equal(state.pendingReaderResult.saved, false);
  failSave = false;
  await assert.rejects(req.savePendingReaderResult(), /ack down/);
  const stamped = target.lastActivityAt;
  assert.ok(Number.isFinite(Date.parse(stamped)));
  assert.equal(target.chapters[0].help.length, 1);
  assert.equal(state.pendingReaderResult.saved, true);
  failAck = false;
  await req.savePendingReaderResult();
  assert.equal(target.lastActivityAt, stamped, 'finishing the release neither re-applies nor restamps');
  assert.equal(target.chapters[0].help.length, 1);
  console.log('PASS explanation save failure restores absence of the stamp; a later save stamps; acknowledgement failure keeps it; release does not restamp');
}

// 4. Explanation and more-detail error panels retry captured selection/question and save exactly once.
for (const action of ['initial', 'detail']) {
  const entry = { id: 'H', passage: 'Brot', start: 0, end: 4, versionId: 'V', text: 'Existing explanation', followUps: [] };
  const story = { id: 'S', language: 'de', chapters: [{ id: 'C', help: action === 'detail' ? [entry] : [], versions: [{ id: 'V', story: 'Brot' }] }] };
  let calls = 0, fail = true, captured;
  const selected = { storyId: 'S', chapterId: 'C', versionId: 'V', text: 'Brot', start: 0, end: 4, profile: {}, helpId: action === 'detail' ? 'H' : undefined };
  resetBridgeAi({
    wait: async () => {
      if (fail) throw Object.assign(Error('Service failed'), { code: 'service' });
      return JSON.stringify({ explanation: 'Saved response' });
    }
  });
  const { dom, state, req } = makeHarness({
    state: { readerId: 'S', readerSelection: selected, model: 'mock', providerId: 'mock' },
    deps: {
      readerStory: () => story,
      normalizeChapters: s => s.chapters,
      activeChapter: () => story.chapters[0],
      activeVersion: () => story.chapters[0].versions[0],
      persistReaderStory() {},
      aiSession: { start: async args => { calls++; captured = JSON.parse(args.input); return `req-retry-${calls}`; } }
    }
  });
  await req.explainSelection('explain', action, 'Why this form?', selected);
  assert.equal(state.readerHelpBusy, false); assert.equal(calls, 1);
  const recovery = dom.$('reader-help').childNodes.find(node => node.className === 'recovery-panel help-request-recovery');
  assert.ok(recovery);
  const retry = recovery.childNodes.at(-1).childNodes[0];
  assert.equal(retry.textContent, 'Retry');
  // Change current selection; explicit retry must use the captured source and question.
  state.readerSelection = { ...selected, text: 'different' };
  fail = false;
  await retry.dispatch('click');
  assert.equal(calls, 2);
  assert.equal(captured.passage, 'Brot');
  assert.equal(captured.followUp, 'Why this form?');
  assert.equal(action === 'detail' ? entry.followUps.length : story.chapters[0].help.length, 1);
  assert.equal(state.readerHelpBusy, false);
}
console.log('PASS explanation and more-detail error panels retry captured selection/question and save exactly once');

// 5. Intentional explanation cancellation clears status, preserves help, permits next request and exposes cleanup failures without recovery.
for (const action of ['initial', 'detail']) for (const cleanupFails of [false, true]) {
  const entry = { id: 'H', passage: 'Brot', start: 0, end: 4, versionId: 'V', text: 'Existing explanation', followUps: [] };
  const story = { id: 'S', language: 'de', chapters: [{ id: 'C', help: action === 'detail' ? [entry] : [], versions: [{ id: 'V', story: 'Brot' }] }] };
  const selected = { storyId: 'S', chapterId: 'C', versionId: 'V', helpId: 'H', text: 'Brot', start: 0, end: 4, profile: {} };
  let shouldCancel = true;
  resetBridgeAi({
    wait: async () => {
      if (shouldCancel) throw Error('Request canceled.');
      return JSON.stringify({ explanation: 'New detail' });
    },
    acknowledge: async () => { if (cleanupFails) throw Error('offline'); }
  });
  const harness = makeHarness({
    state: { readerId: 'S', model: 'mock', providerId: 'mock' },
    deps: {
      readerStory: () => story,
      normalizeChapters: s => s.chapters,
      activeChapter: () => story.chapters[0],
      activeVersion: () => story.chapters[0].versions[0],
      persistReaderStory() {},
      aiSession: { start: async () => 'cancelled-id' }
    }
  });
  await harness.req.explainSelection('explain', action, 'Why this form?', selected);
  assert.equal(harness.readerGeneration?.phase, cleanupFails ? 'cleanup' : undefined);
  assert.equal(harness.state.readerHelpBusy, false);
  assert.equal(harness.dom.$('reader-help').childNodes.some(node => node.className === 'recovery-panel help-request-recovery'), false);
  assert.equal(entry.text, 'Existing explanation');
  assert.equal(entry.followUps.length, 0);
  if (!cleanupFails) {
    shouldCancel = false;
    await harness.req.explainSelection('explain', action, 'Why this form?', selected);
    assert.equal(action === 'detail' ? entry.followUps.length : story.chapters[0].help.length, 1);
  }
}
console.log('PASS intentional explanation cancellation clears status, preserves help, permits next request and exposes cleanup failures without recovery');

// 6. Cleanup status bar exposes Finish request action and clears on successful release.
{
  let failCleanup = true, releases = 0;
  resetBridgeAi({
    acknowledge: async () => { releases++; if (failCleanup) throw Error('offline'); }
  });
  const dom = stubDom();
  globalThis.document = dom.document;
  dom.$('reader-dialog').open = true;
  const state = { readerId: 'S', pendingReaderRequestId: 'cancelled' };
  const runtime = {};
  const req = createReaderRequests(deps({ $: dom.$, state, runtime, LANGUAGES }));
  const bar = createGenerationBar(deps({
    $: dom.$,
    state,
    runtime,
    readerPanel: () => ({ classList: { toggle() {} } }),
    releaseInvalidReaderResponse: req.releaseInvalidReaderResponse
  }));
  bar.setReaderGeneration({ storyId: 'S', phase: 'cleanup', message: 'Could not finish canceled request.' });
  assert.equal(dom.$('reader-generation-action').textContent, 'Finish request');
  await dom.$('reader-generation-action').dispatch('click');
  assert.equal(state.pendingReaderRequestId, 'cancelled');
  failCleanup = false;
  await dom.$('reader-generation-action').dispatch('click');
  assert.equal(state.pendingReaderRequestId, null);
  assert.equal(dom.$('reader-generation-bar').hidden, true);
  assert.equal(releases, 2);
}

// 7. All languages share focused instructions; steered and blank follow-ups preserve legacy history and save before acknowledgement.
for (const code of ['ja', 'de', 'ru', 'es-CL', 'fr']) {
  const entry = { id: 'H', passage: 'く', start: 3, end: 4, text: 'Original explanation', more: 'Legacy detail' };
  const version = { id: 'V', story: '空は青く、遠く。' };
  const chapter = { id: 'C', help: [entry], versions: [version] };
  const story = { id: 'S', language: code, chapters: [chapter] };
  let request, instructions, saved = false;
  resetBridgeAi({
    wait: async () => { saved = false; return 'The ending adds a boundary.\n\n「でも」 marks a contrast.'; },
    acknowledge: async () => { assert.equal(saved, true); }
  });
  const { req } = makeHarness({
    state: { readerId: 'S', providerId: 'mock', model: 'model' },
    deps: {
      readerStory: () => story,
      normalizeChapters: s => s.chapters,
      activeChapter: () => chapter,
      activeVersion: () => version,
      persistReaderStory() { saved = true; },
      aiSession: { start: async args => { request = JSON.parse(args.input); instructions = args.instructions; return 'r'; } }
    }
  });
  const selected = { storyId: 'S', chapterId: 'C', versionId: 'V', helpId: 'H', text: 'く', start: 3, end: 4, profile: {} };
  await req.explainSelection('explain', 'detail', 'explain prefixes', selected);
  assert.equal(request.followUp, 'explain prefixes');
  assert.equal(request.sentence.slice(request.selectionStart, request.selectionEnd), 'く');
  assert.ok(request.previousExplanation.includes('Legacy detail'));
  assert.ok(instructions.includes('Use the learner profile silently'));
  assert.equal(entry.followUps.length, 2);
  assert.equal(entry.followUps[1].followUp, 'explain prefixes');
  assert.equal(entry.followUps[1].text, 'The ending adds a boundary.\n\n「でも」 marks a contrast.');
  assert.equal(entry.followUps[1].promptVersion, PROMPT_VERSION);
  await req.explainSelection('explain', 'detail', '', selected);
  assert.equal(entry.followUps.length, 3);
  assert.ok(request.previousExplanation.includes('The ending adds a boundary.'));
}
console.log('PASS all languages share focused instructions; steered and blank follow-ups preserve legacy history and save before acknowledgement');

// 8. Editing first, middle and last follow-ups truncates saved history after the edited answer, with generation and save retry.
for (const index of [0, 2, 4]) {
  const history = [
    { followUp: 'First?', text: 'First answer' },
    { action: 'examples', examples: [] },
    { followUp: 'Middle?', text: 'Middle answer' },
    { action: 'examples', examples: [] },
    { followUp: 'Last?', text: 'Last answer' },
    { action: 'examples', examples: [] }
  ];
  const entry = { id: 'H', text: 'Original explanation', followUps: history, more: 'Last answer', detailProvenance: history[4] };
  const version = { id: 'V', story: 'Ein Wort.' }, other = { id: 'other', followUps: [{ followUp: 'Unrelated?' }] };
  const chapter = { id: 'C', help: [entry, other], versions: [version] }, story = { id: 'S', language: 'de', chapters: [chapter] };
  const draft = { item: entry, index, question: 'Edited question?' };
  const before = JSON.stringify(story);
  let failGeneration = index === 2, failSave = index === 2, requests = 0, releases = 0, stored;
  resetBridgeAi({
    wait: async () => {
      if (failGeneration) throw Error('Provider unavailable');
      return 'Replacement answer';
    },
    acknowledge: async () => {
      releases++;
      if (!failGeneration) assert.equal(JSON.parse(stored).chapters[0].help[0].followUps.at(-1).followUp, draft.question);
    }
  });
  const { state, req } = makeHarness({
    state: { readerId: 'S', followUpEdit: draft },
    deps: {
      readerStory: () => story,
      normalizeChapters: s => s.chapters,
      activeChapter: () => chapter,
      activeVersion: () => version,
      persistReaderStory() {
        if (failSave && entry.followUps !== history) throw Error('Disk unavailable');
        stored = JSON.stringify(story);
      },
      aiSession: {
        start: async args => {
          requests++;
          assert.equal(JSON.stringify(story), before);
          const input = JSON.parse(args.input);
          const context = JSON.parse(input.previousExplanation);
          assert.equal(context.explanation, entry.text);
          assert.deepEqual(context.followUps.map(item => item.question), history.slice(0, index).filter(item => item.followUp).map(item => item.followUp));
          assert.equal(input.followUp, draft.question);
          return 'edit-request';
        }
      }
    }
  });
  const selected = { storyId: 'S', chapterId: 'C', versionId: 'V', helpId: 'H', text: 'Wort', start: 4, end: 8, profile: {} };
  const regenerate = () => req.explainSelection('explain', 'detail', draft.question, selected, undefined, draft);
  if (failGeneration) {
    await regenerate();
    assert.equal(JSON.stringify(story), before);
    assert.equal(state.followUpEdit, draft);
    assert.equal(state.pendingReaderResult, undefined);
    failGeneration = false;
    releases = 0; // reset release count from failed-generation cleanup ack
  }
  await regenerate();
  if (failSave) {
    assert.equal(JSON.stringify(story), before);
    assert.equal(stored, before);
    assert.equal(state.followUpEdit, draft);
    assert.equal(releases, 0);
    failSave = false;
    await req.savePendingReaderResult();
    assert.equal(requests, 2);
  }
  const reopened = JSON.parse(stored).chapters[0].help;
  assert.deepEqual(reopened[0].followUps.slice(0, -1), history.slice(0, index));
  assert.equal(reopened[0].followUps.at(-1).followUp, draft.question);
  assert.equal(reopened[0].followUps.at(-1).text, 'Replacement answer');
  assert.deepEqual(reopened[0].detailProvenance, reopened[0].followUps.at(-1));
  assert.equal(reopened[0].more, 'Replacement answer');
  assert.deepEqual(reopened[1], other);
  assert.equal(state.followUpEdit, null);
  assert.equal(releases, 1);
}
console.log('PASS editing first, middle and last follow-ups truncates saved history after the edited answer, with generation and save retry');

// 8b. Regenerate a Explain further answer written without a question: the question stays optional, the replaced answer is
// sent so the model answers afresh, and later follow-ups are truncated as for any edit.
{
  const entry = { id: 'H', kind: 'explain', passage: 'Wort', start: 4, end: 8, text: 'Original', followUps: [{ action: 'detail', text: 'Old detail', followUp: '' }, { action: 'detail', text: 'Later detail', followUp: 'Why?' }] };
  const version = { id: 'V', story: 'Das Wort steht hier.' }, chapter = { id: 'C', help: [entry], versions: [version] }, story = { id: 'S', language: 'de', chapters: [chapter] };
  let captured; const draft = { item: entry, index: 0, question: '' };
  resetBridgeAi({ wait: async () => 'Fresh detail.' });
  const { req } = makeHarness({
    state: { readerId: 'S', providerId: 'mock', model: 'model', followUpEdit: draft },
    deps: {
      readerStory: () => story, normalizeChapters: s => s.chapters, activeChapter: () => chapter, activeVersion: () => version,
      persistReaderStory() {}, aiSession: { start: async args => { captured = JSON.parse(args.input); return 'regen-detail'; } }
    }
  });
  await req.explainSelection('explain', 'detail', '', { storyId: 'S', chapterId: 'C', versionId: 'V', helpId: 'H', text: 'Wort', start: 4, end: 8, profile: {} }, undefined, draft);
  assert.equal(captured.replacedAnswer, 'Old detail');
  assert.equal(captured.followUp, '');
  assert.deepEqual(entry.followUps.map(item => item.text), ['Fresh detail.'], 'the answer is replaced and the later follow-up removed');
  // An example set is not a follow-up that can be edited this way.
  const sets = { id: 'H2', kind: 'explain', passage: 'Wort', start: 4, end: 8, text: 'Original', followUps: [{ action: 'examples', examples: [] }] };
  chapter.help.push(sets); let started = 0;
  const harness = makeHarness({ state: { readerId: 'S', providerId: 'mock', model: 'model' }, deps: { readerStory: () => story, normalizeChapters: s => s.chapters, activeChapter: () => chapter, activeVersion: () => version, persistReaderStory() {}, aiSession: { start: async () => { started++; return 'x'; } } } });
  await harness.req.explainSelection('explain', 'detail', '', { storyId: 'S', chapterId: 'C', versionId: 'V', helpId: 'H2', text: 'Wort', start: 4, end: 8, profile: {} }, undefined, { item: sets, index: 0, question: '' });
  assert.equal(started, 0);
  console.log('PASS Regenerate for an answer without a question sends the replaced answer and truncates later follow-ups');
}

// 9. A finished explanation request never moves the learner back to where they asked.
{
  const entry = { id: 'H', passage: 'く', start: 3, end: 4, text: 'Original explanation' };
  const version = { id: 'V', story: '空は青く、遠く。' }, chapter = { id: 'C', help: [entry], versions: [version] }, story = { id: 'S', language: 'ja', chapters: [chapter] };
  const panel = { scrollTop: 900 };
  let renders = 0;
  resetBridgeAi({
    wait: async () => { panel.scrollTop = 120; return 'More detail.'; }
  });
  const { req } = makeHarness({
    state: { readerId: 'S', providerId: 'mock', model: 'model' },
    deps: {
      readerStory: () => story,
      normalizeChapters: s => s.chapters,
      activeChapter: () => chapter,
      activeVersion: () => version,
      readerPanel: () => panel,
      persistReaderStory() {},
      renderSavedHelp() { renders++; panel.scrollTop = 0; },
      aiSession: { start: async () => 'r' }
    }
  });
  await req.explainSelection('explain', 'detail', '', { storyId: 'S', chapterId: 'C', versionId: 'V', helpId: 'H', text: 'く', start: 3, end: 4, profile: {} });
  assert.equal(entry.followUps.length, 1);
  assert.equal(renders, 2);
  assert.equal(panel.scrollTop, 120, 'completion keeps where the learner scrolled during the request, not where they asked');
  console.log('PASS a finished explanation request never moves the learner back to where they asked');
}

// 10. Prompt contracts and explanation/example response contracts.
{
  const detailPrompt = helpInstructions('detail');
  assert.ok(detailPrompt.includes('Return only the explanation text'));
  assert.ok(detailPrompt.includes('or JSON'));
  assert.ok(detailPrompt.includes('**bold**'));
  assert.ok(detailPrompt.includes('Preserve Japanese in Japanese script without romaji'));
  assert.ok(helpInstructions('initial').includes('Return only one JSON object'));
  assert.ok(helpInstructions('examples').includes('Return only one JSON object'));
  for (const phrase of ['following levelDescription when present', 'Take sourceText as the measure of that level', 'neither simpler nor harder', 'When followUp is not empty, it says what the learner wants examples of']) assert.ok(helpInstructions('examples').includes(phrase), phrase);
  assert.ok(helpInstructions('detail').includes('replacedAnswer') && !helpInstructions('initial').includes('replacedAnswer'), 'only Explain further is told which answer it replaces');

  // Examples validation via production learning-validation.js + reader-text.js.
  const examples = [0, 1, 2].map(() => ({
    sentence: '山は高く、道はせまいです。',
    translation: 'The mountain is tall, and the road is narrow.',
    highlightStart: 3,
    highlightEnd: 4,
    segments: [{ text: '山', reading: 'やま' }, { text: 'は' }, { text: '高', reading: 'たか' }, { text: 'く、' }, { text: '道', reading: 'みち' }, { text: 'はせまいです。' }]
  }));
  assert.equal(validateExamples({ examples }, 'ja').examples.length, 3);
  for (const invalid of [
    { examples: examples.slice(1) },
    { examples: [...examples.slice(0, 2), { ...examples[2], highlightEnd: 999 }] },
    { examples: [...examples.slice(0, 2), { ...examples[2], translation: 42 }] }
  ]) {
    assert.throws(() => validateExamples(invalid, 'ja'));
  }
  assert.throws(() => japaneseSegments(examples[2].sentence, [{ text: 'wrong' }], true));

  // Initial & detail decodeHelp contracts via explainSelection.
  async function runDecode(raw, action = 'initial') {
    const entry = { id: 'H', passage: 'Brot', start: 0, end: 4, versionId: 'V', text: 'Existing', followUps: [] };
    const story = { id: 'S', language: 'de', chapters: [{ id: 'C', help: action === 'detail' ? [entry] : [], versions: [{ id: 'V', story: 'Brot' }] }] };
    const selected = { storyId: 'S', chapterId: 'C', versionId: 'V', helpId: action === 'detail' ? 'H' : undefined, text: 'Brot', start: 0, end: 4, profile: {} };
    resetBridgeAi({ wait: async () => raw });
    const { dom, req } = makeHarness({
      state: { readerId: 'S', model: 'mock', providerId: 'mock' },
      deps: {
        readerStory: () => story,
        normalizeChapters: s => s.chapters,
        activeChapter: () => story.chapters[0],
        activeVersion: () => story.chapters[0].versions[0],
        persistReaderStory() {},
        aiSession: { start: async () => 'req-decode' }
      }
    });
    await req.explainSelection('explain', action, '', selected);
    const recovery = dom.$('reader-help').childNodes.find(n => n.className === 'recovery-panel help-request-recovery');
    return { saved: action === 'detail' ? entry.followUps[0]?.text : story.chapters[0].help[0]?.text, recovery };
  }

  assert.ok((await runDecode('null', 'initial')).recovery);
  assert.ok((await runDecode('{"explanation":""}', 'initial')).recovery);
  assert.equal((await runDecode('{"explanation":"Focused."}', 'initial')).saved, 'Focused.');
  assert.equal((await runDecode('```json\n{"explanation":"Prefixes mark word beginnings."}\n```', 'detail')).saved, 'Prefixes mark word beginnings.');
  const plainDetail = '「でも」は対比を表します。\\path\n\nIt changes the relationship between the clauses.';
  assert.equal((await runDecode(plainDetail, 'detail')).saved, plainDetail);
  assert.equal((await runDecode('  A general explanation.  ', 'detail')).saved, 'A general explanation.');
  assert.equal((await runDecode('“Hinaufkle...”', 'detail')).saved, '“Hinaufkle...”');
  assert.ok((await runDecode('   ', 'detail')).recovery);
  console.log('PASS explanation/example contracts reject malformed counts, ranges, translations and annotations');
}

// 11. Cancelled readerAi request does not stage a completed result.
{
  let rejectWait, cancelCalls = 0;
  resetBridgeAi({
    providers: async () => ({ providers: [{ id: 'openrouter', connected: true }] }),
    wait: () => new Promise((_, reject) => { rejectWait = reject; }),
    cancel: async () => { cancelCalls++; rejectWait(Error('cancelled')); }
  });
  const { dom, state, req } = makeHarness({
    state: { models: [{ id: 'mock' }], model: 'mock', providerId: undefined },
    deps: {
      aiSession: {
        start: async args => {
          assert.equal(args.providerId, 'openrouter');
          assert.deepEqual({ title: args.title, body: args.body }, { title: 'Explaining your selection', body: 'Working now.' });
          return 'cancel-id';
        }
      }
    }
  });
  const cancellation = req.readerAi('explain', {}, 'test');
  await new Promise(resolve => setImmediate(resolve));
  const cancelBtn = dom.$('reader-help').childNodes.find(node => node.className === 'small-btn reader-ai-cancel');
  assert.ok(cancelBtn);
  await cancelBtn.dispatch('click');
  await assert.rejects(cancellation, /Request canceled/);
  assert.equal(cancelCalls, 1);
  assert.equal(state.pendingReaderRequestId, null);
  assert.equal(state.requestId, null);
  console.log('PASS cancelled request does not stage a completed result');
}

// 12. Failed reader release remains recoverable; already-released host requests clear without new inference.
for (const code of ['not_found', 'service']) {
  let starts = 0, releaseFails = true;
  resetBridgeAi({
    wait: async () => { throw Object.assign(Error('Service failed'), { code: 'service' }); },
    acknowledge: async () => { if (releaseFails) throw Object.assign(Error('Release failed'), { code }); }
  });
  const { state, req } = makeHarness({
    state: { models: [{ id: 'mock' }], model: 'mock', providerId: 'mock' },
    deps: { aiSession: { start: async () => { starts++; return 'failed-id'; } } }
  });
  await assert.rejects(req.readerAi('explain', {}, 'fixture'), /Service failed/);
  assert.equal(state.requestId, null);
  assert.equal(state.pendingReaderRequestId, code === 'not_found' ? null : 'failed-id');
  releaseFails = false;
  await req.releaseInvalidReaderResponse();
  assert.equal(state.pendingReaderRequestId, null);
  assert.equal(starts, 1);
}
console.log('PASS failed reader release remains recoverable; already-released host requests clear without new inference');

// 13. Reader tools run side by side: a second tool's request starts while the first runs, and replies are saved one
// after another. A second request of the same tool is refused, as is any second one with concurrent requests off.
{
  const { helpAccess, takeLane } = await import('../js/reader/help-lanes.js');
  const state = { readerHelpBusy: false }, runtime = {};
  const free = takeLane(state, 'explain');
  assert.equal(helpAccess(state, runtime, 'question').blocked, false, 'Check yourself runs next to Explain');
  assert.equal(helpAccess(state, runtime, 'define').blocked, false);
  assert.equal(helpAccess(state, runtime, 'explain').blocked, true);
  state.concurrentRequests = false;
  assert.equal(helpAccess(state, runtime, 'question').blocked, true);
  state.concurrentRequests = true;
  free();
  assert.equal(state.readerHelpBusy, false);
  runtime.pipeline = { busy: true, records: [{ kind: 'examples' }] };
  state.requestId = 'examples-request';
  assert.deepEqual(helpAccess(state, runtime, 'question'), { blocked: false, alongside: true, reason: null }, 'Examples does not block Check yourself');
  runtime.pipeline.records = [{ kind: 'continue' }];
  state.readerEditBusy = true;
  assert.equal(helpAccess(state, runtime, 'question').blocked, false, 'and neither does a chapter being written');
  assert.equal(helpAccess(state, runtime, 'explain').reason, 'chapter');
  state.concurrentRequests = false;
  assert.equal(helpAccess(state, runtime, 'define').reason, 'setting');
  runtime.pipeline.records = [{ kind: 'continue', earlyApplied: true }];
  assert.equal(helpAccess(state, runtime, 'define').blocked, false, 'a shown chapter whose notes arrive is joined even then');
  state.concurrentRequests = true; runtime.pipeline.busy = false; state.readerEditBusy = false; state.requestId = null;
  for (const lane of ['explain', 'define', 'question']) assert.equal(helpAccess(state, runtime, lane).blocked, false, 'a stopped generation is in no help request’s way');
  state.readerEditBusy = false; runtime.pipeline = { busy: true, records: [{ kind: 'examples' }] };

  const finish = {}, acknowledged = [], saved = [];
  let releaseFirstAck;
  resetBridgeAi({
    wait: id => new Promise(resolve => { finish[id] = resolve; }),
    acknowledge: id => new Promise(resolve => { acknowledged.push(id); if (id === 'first') releaseFirstAck = resolve; else resolve(); })
  });
  let starts = 0;
  const harness = makeHarness({ deps: { aiSession: { start: async () => ['first', 'second'][starts++] }, persistReaderStory: story => saved.push(story.id) } });
  const config = { providerId: 'mock', model: 'mock', alongside: true };
  const ask = async name => {
    const reply = await harness.req.readerAi('define', {}, 'fixture', harness.dom.$('reader-help'), config);
    harness.state.pendingReaderResult = { story: { id: name }, saved: false, alongsideNotes: true, apply: () => () => {} };
    await harness.req.savePendingReaderResult();
    return reply;
  };
  const tick = () => new Promise(resolve => setImmediate(resolve));
  const one = ask('one'), two = ask('two');
  await tick();
  assert.equal(starts, 2, 'both requests run at once');
  finish.first('1'); await tick();
  finish.second('2'); await tick();
  assert.deepEqual(saved, ['one'], 'the second reply waits while the first is being released');
  releaseFirstAck();
  assert.deepEqual(await Promise.all([one, two]), ['1', '2']);
  assert.deepEqual(saved, ['one', 'two']);
  assert.deepEqual(acknowledged, ['first', 'second']);
  assert.equal(harness.state.pendingReaderRequestId, null);
  console.log('PASS reader tools run side by side and their replies are saved one after another');
}

// 14. Check yourself started while an explanation is written, with the real tools: both results are saved whichever
// reply comes first, a cancelled explanation leaves the question's reply alone, and a chapter replaced meanwhile
// (as when Examples saves) still receives the question.
{
  const createStoryQuestion = await loadFactory('js/reader/story-question.js', 'createStoryQuestion');
  const tick = async () => { for (let i = 0; i < 4; i++) await new Promise(resolve => setImmediate(resolve)); };
  const answers = {
    explain: JSON.stringify({ translation: 'fog', explanation: 'Meaning' }),
    question: JSON.stringify({ question: 'Warum?', translation: 'Why?', answer: [1], sample: 'Der Nebel.', words: [{ word: 'Nebel', meaning: 'fog', form: 'Nebel' }] })
  };
  for (const scenario of ['explanation first', 'question first', 'explanation cancelled', 'chapter replaced']) {
    const story = { id: 'S', language: 'de', difficulty: 'A1', chapters: [{ id: 'C', help: [], versions: [{ id: 'V', title: 'Nebel', story: 'Nebel fällt.' }] }] };
    const version = () => story.chapters[0].versions[0];
    let persisted, releaseSlow;
    const finish = {}, acknowledged = [];
    resetBridgeAi({
      wait: id => new Promise((resolve, reject) => { finish[id] = { resolve: () => resolve(answers[id]), reject }; }),
      acknowledge: id => new Promise(resolve => {
        acknowledged.push(id);
        if (id === 'question') assert.equal(persisted.chapters[0].versions[0].questions?.length, 1, 'acknowledged only once saved');
        if (id === 'explain' && scenario === 'explanation cancelled') releaseSlow = resolve; else resolve();
      })
    });
    const view = {
      readerStory: () => story, normalizeChapters: value => value.chapters,
      activeChapter: () => story.chapters[0], activeVersion: version,
      readerPanel: () => ({ scrollTop: 0, scrollTo() {}, getBoundingClientRect: () => ({ top: 0, bottom: 800 }) }),
      persistReaderStory: value => { persisted = structuredClone(value); }
    };
    const harness = makeHarness({
      state: { readerId: 'S', readerHelpBusy: false, readerSelection: { storyId: 'S', text: 'Nebel', start: 0, end: 5, chapterId: 'C', versionId: 'V', profile: {} } },
      deps: { ...view, aiSession: { start: async args => JSON.parse(args.input).kind === 'question' ? 'question' : 'explain' } }
    });
    const { renderStoryQuestion } = createStoryQuestion(deps({
      $: harness.dom.$, state: harness.state, runtime: harness.runtime, LANGUAGES, ...view,
      createInlineListenButton: () => document.createElement('button'),
      readerAi: harness.req.readerAi, releaseInvalidReaderResponse: harness.req.releaseInvalidReaderResponse,
      releaseSavedInference: harness.req.releaseSavedInference, savePendingReaderResult: harness.req.savePendingReaderResult
    }));
    renderStoryQuestion(version(), 'de-DE');
    const explaining = harness.req.explainSelection();
    await tick();
    const asking = harness.dom.$('story-question-open').dispatch('click');
    await tick();
    assert.deepEqual(Object.keys(finish).sort(), ['explain', 'question'], 'both requests are running');
    if (scenario === 'explanation cancelled') {
      finish.explain.reject(Object.assign(Error('cancelled'), { code: 'generation_cancelled' })); await tick();
      finish.question.resolve(); await tick();
      releaseSlow();
    } else {
      const order = scenario === 'question first' ? ['question', 'explain'] : ['explain', 'question'];
      for (const id of order) {
        // Examples cannot run while an explanation is written, so the chapters are only replaced once it is saved.
        if (id === 'question' && scenario === 'chapter replaced') story.chapters = structuredClone(story.chapters);
        finish[id].resolve(); await tick();
      }
    }
    await Promise.all([explaining, asking]);
    assert.equal(persisted.chapters[0].versions[0].questions?.[0].text, 'Warum?', scenario);
    assert.equal(persisted.chapters[0].help.length, scenario === 'explanation cancelled' ? 0 : 1, scenario);
    assert.deepEqual(acknowledged.sort(), ['explain', 'question'], scenario);
    assert.equal(harness.state.pendingReaderRequestId, null, scenario);
    assert.equal(harness.state.readerHelpBusy, false, scenario);
  }
  console.log('PASS Check yourself and an explanation written at the same time are both saved, in either order');
}

// 15. Explain's Retry keeps its panel and question while a running generation is in the way.
{
  const story = { id: 'S', language: 'de', chapters: [{ id: 'C', help: [], versions: [{ id: 'V', story: 'Brot' }] }] };
  let calls = 0;
  const selected = { storyId: 'S', chapterId: 'C', versionId: 'V', text: 'Brot', start: 0, end: 4, profile: {} };
  resetBridgeAi({ wait: async () => { throw Object.assign(Error('Service failed'), { code: 'service' }); } });
  const { dom, runtime, req } = makeHarness({
    state: { readerId: 'S', readerSelection: selected },
    deps: {
      readerStory: () => story, normalizeChapters: value => value.chapters,
      activeChapter: () => story.chapters[0], activeVersion: () => story.chapters[0].versions[0],
      persistReaderStory() {}, aiSession: { start: async () => `req-${++calls}` }
    }
  });
  await req.explainSelection('explain', 'initial', 'Why?', selected);
  const find = () => dom.$('reader-help').childNodes.find(node => node.className === 'recovery-panel help-request-recovery');
  const recovery = find();
  runtime.pipeline = { busy: true, records: [{ kind: 'continue' }] };
  await recovery.childNodes.at(-1).childNodes[0].dispatch('click');
  assert.equal(find(), recovery); assert.equal(calls, 1);
  console.log('PASS a refused explanation Retry keeps its panel');
}

// Examples asked while another generation waits unfinished are a plain request: that checkpoint keeps the slot.
{
  const help = { id: 'H', kind: 'explain', passage: 'Brot', start: 0, end: 4, versionId: 'V', text: 'Bread.' };
  const story = { id: 'S', language: 'de', chapters: [{ id: 'C', help: [help], versions: [{ id: 'V', story: 'Brot', difficulty: 'B1' }] }] };
  const selected = { storyId: 'S', chapterId: 'C', versionId: 'V', text: 'Brot', start: 0, end: 4, helpId: 'H', profile: {} };
  const examples = Array.from({ length: 3 }, () => ({ sentence: 'Das Brot ist warm.', translation: 'The bread is warm.', highlight: 'Brot' }));
  resetBridgeAi({ wait: async () => JSON.stringify({ examples }) });
  let checkpoints = 0; const inputs = [];
  const { runtime, req } = makeHarness({
    state: { readerId: 'S', readerSelection: selected },
    deps: {
      readerStory: () => story, normalizeChapters: value => value.chapters,
      activeChapter: () => story.chapters[0], activeVersion: () => story.chapters[0].versions[0],
      persistReaderStory() {}, aiSession: { start: async request => { inputs.push(JSON.parse(request.input)); return 'examples'; } }, runContentOperation: async () => { checkpoints++; },
      guideFor: (language, level) => `${language} ${level} guide`
    }
  });
  const waiting = { kind: 'create', error: 'Service failed' };
  runtime.pipeline = { busy: false, records: [waiting] };
  await req.explainSelection('explain', 'examples', 'With other nouns', selected);
  assert.equal(checkpoints, 0);
  assert.deepEqual([inputs[0].difficulty, inputs[0].levelDescription, inputs[0].followUp], ['B1', 'de B1 guide', 'With other nouns'], 'the level of the chapter and what the learner asked for');
  assert.equal(help.followUps.at(-1).followUp, 'With other nouns');
  assert.equal(help.followUps.at(-1).examples.length, 3);
  assert.deepEqual(runtime.pipeline.records, [waiting]);
  await req.explainSelection('explain', 'examples', '', { ...selected, replaceExamplesIndex: 0, replaceExamplesId: help.followUps[0].id });
  assert.equal(help.followUps.length, 1, 'regenerated examples replace the earlier ones');
  console.log('PASS examples run beside a stopped generation');
}

// Japanese examples beside a stopped generation: saved before their request is released, then given their readings.
// Without readings (failed, cancelled, not saved, explanation deleted) nothing saved is lost.
for (const outcome of ['added', 'failed', 'cancelled', 'unsaved', 'deleted']) {
  const old = { id: 'OLD', action: 'examples', examples: [] }, other = { id: 'OTHER', action: 'detail', text: 'More.' };
  const help = { id: 'H', kind: 'explain', passage: '本', start: 0, end: 1, versionId: 'V', text: 'Book.', followUps: [old, other] };
  const story = { id: 'S', language: 'ja', chapters: [{ id: 'C', help: [help], versions: [{ id: 'V', story: '本' }] }] };
  const selected = { storyId: 'S', chapterId: 'C', versionId: 'V', text: '本', start: 0, end: 1, helpId: 'H', profile: {}, replaceExamplesIndex: 0, replaceExamplesId: 'OLD' };
  const examples = Array.from({ length: 3 }, () => ({ sentence: '本を読む。', translation: 'I read a book.', highlight: '本' }));
  let asked = 0, started = 0, durable, atReadings;
  const released = [], loadings = [];
  const saved = () => durable.chapters[0].help[0]?.followUps;
  const hasReadings = entry => Boolean(entry.examples[0].segments?.some(part => part.reading));
  resetBridgeAi({
    acknowledge: async id => { released.push([id, saved()?.[0].examples.length, saved() ? hasReadings(saved()[0]) : null]); },
    wait: async () => {
      if (++asked === 1) return JSON.stringify({ examples });
      atReadings = structuredClone(durable);
      if (outcome === 'failed') throw Error('Service failed');
      if (outcome === 'deleted') { story.chapters[0].help = []; durable = structuredClone(story); }
      if (outcome === 'cancelled') { await loadings.at(-1).childNodes.at(-1).dispatch('click'); throw Error('Stopped'); }
      return JSON.stringify({ readings: Array.from({ length: 6 }, (_, id) => ({ id, reading: 'よみ' })) });
    }
  });
  const harness = makeHarness({
    state: { readerId: 'S', readerSelection: selected },
    deps: {
      readerStory: () => story, normalizeChapters: value => value.chapters,
      activeChapter: () => story.chapters[0], activeVersion: () => story.chapters[0].versions[0],
      persistReaderStory: value => { if (outcome === 'unsaved' && asked === 2) throw Error('disk'); durable = structuredClone(value); },
      createHelpLoading: (...args) => { const loading = harness.cards.createHelpLoading(...args); loadings.push(loading); return loading; },
      aiSession: { start: async () => `ja-${++started}` }
    }
  });
  const { state, runtime, req } = harness;
  runtime.pipeline = { busy: false, records: [{ kind: 'create' }] };
  await req.explainSelection('explain', 'examples', '', selected);
  assert.equal(atReadings.chapters[0].help[0].followUps[0].examples.length, 3, 'saved before the readings are asked for');
  assert.deepEqual(released[0], ['ja-1', 3, false], 'released only after they are saved');
  assert.deepEqual(released.slice(1).map(([id]) => id), ['ja-2'], 'the readings request is released once');
  if (outcome === 'deleted') assert.deepEqual(story.chapters[0].help, []);
  else {
    assert.deepEqual(help.followUps.map(entry => entry.id === 'OTHER'), [false, true], 'the regenerated set keeps its place');
    assert.equal(hasReadings(help.followUps[0]), outcome === 'added');
    assert.deepEqual(saved(), structuredClone(help.followUps));
  }
  if (outcome === 'added') assert.equal(released[1][2], true, 'readings are saved before their request is released');
  assert.equal(state.pendingReaderResult, null); assert.equal(state.pendingReaderRequestId, null);
  assert.equal(state.activeHelpRequest, null); assert.equal(state.readerHelpBusy, false);
  console.log(`PASS Japanese examples beside a stopped generation, readings ${outcome}`);
}

// 16. Define saves its note into the chapter version that is there when the reply arrives, also when a generation
// replaced the story's chapter objects meanwhile (as Examples does when it saves).
{
  const createDefineNote = await loadFactory('js/reader/define-note.js', 'createDefineNote');
  const story = { id: 'S', language: 'de', chapters: [{ id: 'C', versions: [{ id: 'V', title: 'Markt', story: 'Der Markt ist voll.' }] }] };
  const version = () => story.chapters[0].versions[0];
  let finish, persisted;
  resetBridgeAi({ wait: () => new Promise(resolve => { finish = resolve; }) });
  const view = { readerStory: () => story, normalizeChapters: value => value.chapters, activeChapter: () => story.chapters[0], activeVersion: version,
    readerPanel: () => ({ scrollTop: 0, append() {} }), persistReaderStory: value => { persisted = structuredClone(value); } };
  const harness = makeHarness({ state: { readerId: 'S' }, deps: { ...view, aiSession: { start: async () => 'define' } } });
  const { defineSelection } = createDefineNote(deps({
    $: harness.dom.$, state: harness.state, runtime: harness.runtime, LANGUAGES, ...view,
    readerAi: harness.req.readerAi, releaseInvalidReaderResponse: harness.req.releaseInvalidReaderResponse,
    releaseSavedInference: harness.req.releaseSavedInference, savePendingReaderResult: harness.req.savePendingReaderResult
  }));
  const popover = harness.dom.$('word-note-popover'); popover.prepend = node => popover.append(node);
  globalThis.window = { innerWidth: 390, innerHeight: 844 }; globalThis.requestAnimationFrame = () => 0;
  const defining = defineSelection({ storyId: 'S', chapterId: 'C', versionId: 'V', text: 'Markt', start: 4, end: 9, profile: {} });
  await new Promise(resolve => setImmediate(resolve));
  story.chapters = structuredClone(story.chapters);
  finish(JSON.stringify({ glossary: [{ word: 'der Markt', meaning: 'market', forms: ['Markt'] }] }));
  await defining;
  assert.equal(persisted.chapters[0].versions[0].glossary?.[0].word, 'der Markt');
  console.log('PASS a vocabulary note lands in the chapter as it is when the reply arrives');
}

// 16b. A note on one word of the selected phrase is opened at that word, and later overlapping notes are kept beside it.
{
  const createDefineNote = await loadFactory('js/reader/define-note.js', 'createDefineNote');
  const { indexGlossaryTriggers } = await import('../js/reader/reader-activation.js');
  const story = { id: 'S', language: 'de', chapters: [{ id: 'C', versions: [{ id: 'V', title: 'Markt', story: 'Der Markt ist voll.' }] }] };
  const version = () => story.chapters[0].versions[0];
  let meaning = 'full', form = 'voll';
  resetBridgeAi({ wait: async () => JSON.stringify({ glossary: [{ word: form, meaning, forms: [form] }] }) });
  const view = { readerStory: () => story, normalizeChapters: value => value.chapters, activeChapter: () => story.chapters[0], activeVersion: version,
    readerPanel: () => ({ scrollTop: 0, append() {} }), persistReaderStory() {} };
  const harness = makeHarness({ state: { readerId: 'S' }, deps: { ...view, aiSession: { start: async () => 'define' } } });
  // The rendered underline of the saved note, as the reader indexes it.
  const fragment = { nodeType: 1, childNodes: [], matches: selector => selector === '.gloss-note-trigger' };
  let fragments = [];
  harness.dom.$('reader-story').querySelectorAll = () => fragments;
  const shown = [];
  const { defineSelection } = createDefineNote(deps({
    $: harness.dom.$, state: harness.state, runtime: harness.runtime, LANGUAGES, ...view,
    readerAi: harness.req.readerAi, releaseInvalidReaderResponse: harness.req.releaseInvalidReaderResponse,
    releaseSavedInference: harness.req.releaseSavedInference, savePendingReaderResult: harness.req.savePendingReaderResult,
    updateReader: () => {
      const at = { start: Math.min(...version().glossary.map(note => note.at.start)) }, text = version().story;
      fragments = [fragment];
      indexGlossaryTriggers({ childNodes: [{ nodeType: 3, nodeValue: text.slice(0, at.start) }, fragment] }, text, version().glossary);
    },
    showWordNote: (trigger, notes) => shown.push(notes.map(note => note.meaning))
  }));
  const popover = harness.dom.$('word-note-popover'); popover.prepend = node => popover.append(node);
  globalThis.window = { innerWidth: 390, innerHeight: 844 }; globalThis.requestAnimationFrame = () => 0; globalThis.matchMedia = () => ({ matches: true });
  const passage = { storyId: 'S', chapterId: 'C', versionId: 'V', text: 'ist voll', start: 10, end: 18, profile: {} };
  await defineSelection(passage);
  assert.deepEqual(shown, [['full']]);
  // A wider selection asks again; the new note is shown with the earlier one, newest first.
  form = 'Markt ist voll'; meaning = 'the market is full';
  await defineSelection({ ...passage, text: form, start: 4 });
  assert.deepEqual(version().glossary.map(note => note.meaning), ['full', 'the market is full']);
  assert.deepEqual(shown, [['full'], ['the market is full', 'full']]);
  console.log('PASS a vocabulary note on one word of a phrase opens, and keeps the learner notes it overlaps');
}

// 16c. Overlapping Define notes share a popover; each keeps its own wording there and its own reading in the history.
{
  const createWordNote = await loadFactory('js/reader/word-note.js', 'createWordNote');
  const createLearnerTracking = await loadFactory('js/tracking/learner-tracking.js', 'createLearnerTracking');
  const { indexGlossaryTriggers } = await import('../js/reader/reader-activation.js');
  const text = '東京大学です。';
  const own = (word, end) => ({ word, meaning: word, forms: [word], addedBy: 'learner', at: { start: 0, end } });
  const version = { id: 'V', story: text, storySegments: [{ text: '東京', reading: 'とうきょう' }, { text: '大学', reading: 'だいがく' }, { text: 'です。' }], glossary: [own('東京', 2), own('東京大学', 4)] };
  const story = { id: 'S', language: 'ja' };
  const { USAGE_PATH, emptyUsage, emptySignals } = await import('../js/core/workspace-storage.js');
  const dom = stubDom(), saved = [];
  globalThis.document = dom.document; globalThis.requestAnimationFrame = () => 0;
  const fragment = { nodeType: 1, childNodes: [], matches: selector => selector === '.gloss-note-trigger', getAttribute: () => null, setAttribute() {}, getBoundingClientRect: () => ({ left: 0, top: 0, bottom: 0 }) };
  indexGlossaryTriggers({ childNodes: [fragment] }, text, version.glossary);
  const view = { readerStory: () => story, activeChapter: () => ({}), activeVersion: () => version };
  const tracking = createLearnerTracking(deps({ $: dom.$, state: {}, runtime: {}, ...view, sentenceContext: () => text,
    workspaceStorage: { load: path => ({ status: 'missing', value: path === USAGE_PATH ? emptyUsage() : emptySignals() }), save: (path, value) => saved.push(value), saveAsync: async (path, value) => saved.push(value) } }));
  const { showWordNote } = createWordNote(deps({ $: dom.$, state: {}, ...view, recordNoteLookup: tracking.recordNoteLookup }));
  const popover = dom.$('word-note-popover'); popover.hidden = true;
  const { glossaryForTrigger } = await import('../js/reader/reader-activation.js');
  showWordNote(fragment, glossaryForTrigger(fragment).notes, glossaryForTrigger(fragment).notes.length ? '東京大学' : '');
  assert.deepEqual(popover.children.map(item => item.children[0].children[0].textContent), ['東京大学', '東京']);
  await new Promise(resolve => setImmediate(resolve));
  const readings = Object.fromEntries(Object.values(saved.at(-1).languages.ja.items).map(item => [item.word, JSON.stringify(item.contexts[0].ruby)]));
  assert.ok(readings['東京'] && !readings['東京'].includes('だいがく') && readings['東京大学'].includes('だいがく'), JSON.stringify(saved.at(-1)));
  console.log('PASS grouped Define notes show their own wording and save their own reading');
}

// 17. Only the concurrency setting is in the way: the toast offers to turn it on and try again.
{
  const { toastBlocked } = await import('../js/reader/help-lanes.js');
  const shown = [], done = [];
  const toast = (message, options) => shown.push({ message, ...options });
  toastBlocked(toast, 'setting', () => done.push('enable'), () => done.push('retry'));
  toastBlocked(toast, 'chapter', () => {}, () => {});
  assert.ok(!/Settings/.test(shown[0].message)); assert.match(shown[0].message, /Try again when it is done/); assert.equal(shown[0].action.label, 'Enable and retry'); assert.equal(shown[1].action, undefined);
  shown[0].action.run(); assert.deepEqual(done, ['enable', 'retry']);
  console.log('PASS a request refused only by the setting offers to turn it on and retry');
}

// 18. The setting is offered only where turning it on is enough.
{
  const { helpAccess, takeLane } = await import('../js/reader/help-lanes.js');
  const state = { readerHelpBusy: false, concurrentRequests: false };
  takeLane(state, 'define');
  assert.equal(helpAccess(state, {}, 'explain').reason, 'setting');
  assert.equal(helpAccess(state, { pipeline: { busy: true, records: [{ kind: 'continue', earlyApplied: true }] } }, 'explain').reason, 'chapter');
  assert.equal(state.concurrentRequests, false);
  console.log('PASS the setting is not offered while something else is in the way too');
}
