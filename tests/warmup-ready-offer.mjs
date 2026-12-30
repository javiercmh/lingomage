// PED-006: a chapter that becomes readable while the learner was shown the warm-up is offered on the warm-up card
// (ready message with Read beside it) instead of opening on its own; when the run ends the card moves to a host
// that stays until Read or Close. Without the warm-up the app opens the chapter as before.
import assert from 'node:assert/strict';
import { loadFactory, deps } from './support/factory-harness.mjs';

const createGenerationResults = await loadFactory('js/generation/generation-results.js', 'createGenerationResults');
const createGenerationStatusUi = await loadFactory('js/generation/generation-status-ui.js', 'createGenerationStatusUi');
const createVocabWarmup = await loadFactory('js/generation/vocab-warmup.js', 'createVocabWarmup');
const { warmupVisible } = await import('../js/generation/vocab-warmup.js');
const harnessDocument = globalThis.document;
const story = () => ({ id: 'story', operationId: 'op1', activePathId: 'original', paths: [{ id: 'original', name: 'Original', entries: [{ chapterId: 'c1', versionId: 'v1' }, { chapterId: 'chapter-op1', versionId: 'version-op1' }] }] });

function build({ shown, readerOpen = true }) {
  const calls = [], toasts = [], offers = [], notified = [], current = story(), runtime = { pipeline: null, readerGeneration: null };
  const elements = new Map(), $ = id => { if (!elements.has(id)) elements.set(id, { id, hidden: ['word-note-popover', 'selection-toolbar'].includes(id), open: id === 'reader-dialog' && readerOpen, scrollIntoView() {} }); return elements.get(id); };
  const loading = { openReadyButton: { hidden: true, textContent: '' } };
  globalThis.document = { activeElement: null, visibilityState: 'visible' };
  const results = createGenerationResults(deps({
    $, runtime, state: { stories: [current], readerId: 'story', readerChapter: 0, readerPositions: {}, activeChapterRequest: { storyId: 'story', loading, opened: false } },
    selectedPath: s => s.paths[0], readerPanel: () => ({ scrollTop: 0 }), elementInView: () => true, isViewingChapter: () => false,
    ensureReaderOpen: async s => { calls.push(`open:${s.id}`); }, generationAction: () => calls.push('genAction'),
    setReaderGeneration: value => { runtime.readerGeneration = value; }, renderReaderGeneration() {}, updateReader: () => calls.push('updateReader'),
    renderChapterNavigation() {}, renderReaderActions() {}, updateReaderNavigation() {}, queueBackgroundContext() {}, notifyResult: op => notified.push(op.kind),
    toast: message => toasts.push(message),
    vocabWarmup: { wasShown: id => shown && id === 'op1', offer: (opId, storyId, offer) => offers.push({ opId, storyId, ...offer }), keep: (opId, host) => { calls.push(`keep:${host.id}`); return true; } }
  }));
  return { results, calls, toasts, offers, notified, runtime, loading };
}
const continueOp = { id: 'op1', kind: 'continue', target: { storyId: 'story', pathId: 'original', entries: [{ chapterId: 'c1', versionId: 'v1' }] } };

// 0. The ready notification goes out once, when the chapter first becomes readable.
for (const op of [{ id: 'op1', kind: 'create' }, continueOp, { id: 'op1', kind: 'rewrite', target: { storyId: 'story', pathId: 'original', index: 0 } }]) {
  const early = build({ shown: false });
  early.results.showEarlyResult(op, true);
  assert.deepEqual(early.notified, [op.kind], 'sent while the notes are still being written');
  early.results.showEarlyResult({ ...op, earlyApplied: true }, false);
  early.results.showOperationResult({ ...op, earlyApplied: true });
  assert.deepEqual(early.notified, [op.kind], 'not sent again when more notes arrive or all are done');
  const whole = build({ shown: false });
  whole.results.showOperationResult(op);
  assert.deepEqual(whole.notified, [op.kind], 'a chapter that was not shown early notifies at the end');
}
// 1. Create: offered on the card and kept on the Create page, not opened, no toast; Read opens the story.
{
  const t = build({ shown: true });
  t.results.showOperationResult({ id: 'op1', kind: 'create' });
  assert.ok(!t.calls.includes('open:story'), 'the story does not open on its own');
  assert.deepEqual(t.toasts, []);
  assert.ok(t.calls.includes('keep:warmup-ready-create'));
  const offer = t.offers.at(-1);
  assert.equal(offer.storyId, 'story');
  await offer.onRead();
  assert.ok(t.calls.includes('open:story'));
}
// 1b. Notes finishing after the story became readable: the offer is kept on the Create page.
{
  const t = build({ shown: true, readerOpen: false });
  t.results.showOperationResult({ id: 'op1', kind: 'create', earlyApplied: true });
  assert.ok(t.calls.includes('keep:warmup-ready-create'));
  assert.deepEqual(t.toasts, []);
}
// 2. Create without the warm-up opens as before.
{
  const t = build({ shown: false });
  t.results.showOperationResult({ id: 'op1', kind: 'create' });
  assert.ok(t.calls.includes('open:story'));
  assert.deepEqual(t.offers, []);
}
// 3. Continue while watching the chapter card: offered on the card (and kept) instead of switching chapters.
{
  const t = build({ shown: true });
  t.results.showOperationResult(continueOp);
  assert.equal(t.runtime.readerGeneration.phase, 'ready');
  assert.ok(!t.calls.includes('updateReader'), 'the reader stays on its chapter');
  assert.ok(t.calls.includes('keep:warmup-ready-reader'));
  const offer = t.offers.at(-1);
  offer.onRead();
  assert.ok(t.calls.includes('genAction'), 'Read follows the status bar offer');
  t.runtime.readerGeneration = null; t.calls.length = 0;
  offer.onRead();
  assert.deepEqual(t.calls, [], 'Read does nothing once the offer has been taken (never cancels a run)');
}
// 4. Continue while watching, without the warm-up: opens as before.
{
  const t = build({ shown: false });
  t.results.showOperationResult(continueOp);
  assert.ok(t.calls.includes('updateReader'));
}
globalThis.document = harnessDocument;
// 5. The card: an offer shows the ready message with Read beside it and keeps the warm-up after the chapter became
// readable; keep moves it into a host; Read or Close releases it.
{
  const warmup = createVocabWarmup(deps({ SPEECH_LANGUAGES: { ja: 'ja-JP' }, state: { furigana: true } }));
  const plan = { vocabulary: [{ word: '朝', meaning: 'morning' }], grammar: [], guidance: '' };
  const op = { id: 'op1', kind: 'create', language: 'ja', stage: 'notes', plan };
  const root = warmup.createView(), { ready, readyText, read, close } = root.parts;
  assert.equal(warmup.wasShown('op1'), false);
  warmup.paint(root, op);
  assert.equal(warmup.wasShown('op1'), true);
  assert.equal(ready.hidden, true);
  assert.equal(warmupVisible({ ...op, earlyApplied: true }), false);
  let opened = 0;
  warmup.offer('op1', 'story', { message: 'Your story is ready', onRead: () => opened++ });
  assert.equal(ready.hidden, false);
  assert.match(readyText.textContent, /Your story is ready/);
  warmup.paint(root, { ...op, earlyApplied: true });
  assert.equal(root.hidden, false, 'offered: the warm-up stays');
  assert.ok(!read.hidden);
  // While notes are written the card counts their parts and offers Cancel; Close comes once they are done.
  const { bar, notesText, cancel } = root.parts, states = () => bar.children.map(segment => segment.dataset.state);
  warmup.paint(root, { ...op, stage: 'enrich', earlyApplied: true, parallel: { 'notes-1': { done: true }, 'notes-2': { done: false }, 'readings-1': { done: true } } });
  assert.match(notesText.textContent, /1 of 2/);
  assert.deepEqual([cancel.hidden, close.hidden], [false, true]);
  assert.deepEqual(states(), ['done', 'done', 'done', 'active']);
  for (const stage of ['ready', 'applied']) { warmup.paint(root, { ...op, stage, earlyApplied: true }); assert.equal(root.hidden, false, 'not hidden while the run ends'); }
  const host = document.createElement('div'); host.hidden = true;
  assert.equal(warmup.keep('op1', host), true);
  assert.equal(host.hidden, false);
  assert.equal(host.dataset.storyId, 'story');
  assert.deepEqual([cancel.hidden, close.hidden], [true, false]);
  assert.ok(states().every(state => state === 'done'));
  warmup.paint(root, null);
  assert.equal(root.hidden, false, 'a kept card is no longer painted by the progress card');
  warmup.release('other');
  assert.equal(host.hidden, false);
  await read.dispatch('click');
  assert.equal(opened, 1);
  assert.equal(host.hidden, true, 'Read releases the card');
  // Close releases without opening.
  const root2 = warmup.createView();
  warmup.paint(root2, { ...op, id: 'op2' });
  warmup.offer('op2', 'story', { message: 'Chapter 2 is ready', onRead: () => opened++ });
  await root2.parts.close.dispatch('click');
  assert.equal(opened, 1);
  warmup.paint(root2, { ...op, id: 'op2', earlyApplied: true });
  assert.equal(root2.hidden, true, 'closed: the warm-up ends');
}
// 5b. Cancel on the ready card stops only the notes: the card moves to its host with the step left unfinished.
{
  const warmup = createVocabWarmup(deps({ SPEECH_LANGUAGES: { de: 'de-DE' }, state: {} }));
  const op = { id: 'op1', kind: 'create', language: 'de', stage: 'enrich', earlyApplied: true, parallel: { 'notes-1': { done: true }, 'notes-2': { done: false } }, plan: { vocabulary: [{ word: 'Brot', meaning: 'bread' }] } };
  const root = warmup.createView(); let cancelled = 0;
  warmup.paint(root, { ...op, earlyApplied: false });
  warmup.offer('op1', 'story', { message: 'Your story is ready', title: 'Der Markt', onRead() {}, onCancel: () => cancelled++ });
  assert.equal(root.parts.readyTitle.textContent, 'Der Markt');
  await root.parts.cancel.dispatch('click');
  assert.equal(cancelled, 1);
  warmup.paint(root, { ...op, discardRequested: true });
  assert.equal(root.hidden, false, 'the card stays while the notes are cancelled');
  assert.equal(root.parts.cancel.hidden, true);
  const host = document.createElement('div');
  assert.equal(warmup.keep('op1', host, { stopped: true }), true);
  assert.deepEqual(root.parts.bar.children.map(segment => segment.dataset.state).at(-1), 'pending');
  assert.equal(root.parts.read.hidden, false);
}
// 6. Create: the ready card replaces the progress card, so the form stays hidden until the card is read or closed
// (its host hides then). The rule needs the host before the form among the same siblings.
{
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8'), css = await readFile(new URL('../css/style.css', import.meta.url), 'utf8');
  assert.match(css, /#warmup-ready-create:not\(\[hidden\]\) ~ #story-form, \.app-shell:has\(#warmup-ready-create:not\(\[hidden\]\)\) #import-story \{ display: none; \}/);
  assert.match(html, /<div id="warmup-ready-create"[^>]* hidden><\/div>\s*<form id="story-form"/);
}
// 7. Reused progress card (Create): keeping the first run's warm-up moves its element out into the ready host;
// a later run on the same progress card gets a fresh warm-up view and still shows its flashcards.
{
  const warmup = createVocabWarmup(deps({ SPEECH_LANGUAGES: { ja: 'ja-JP' }, state: { furigana: true } }));
  const statusUi = createGenerationStatusUi(deps({ generationLive: () => true, state: { stories: [], notifyWhenReady: false }, vocabWarmup: warmup }));
  const progress = statusUi.createProgressView();
  const plan1 = { vocabulary: [{ word: '朝', meaning: 'morning' }], grammar: [], guidance: '' };
  const plan2 = { vocabulary: [{ word: '夜', meaning: 'night' }], grammar: [], guidance: '' };
  const op1 = { id: 'create-1', kind: 'create', language: 'ja', stage: 'prose', plan: plan1 };
  const op2 = { id: 'create-2', kind: 'create', language: 'ja', stage: 'prose', plan: plan2 };
  statusUi.paintProgress(progress, op1);
  assert.equal(progress.warmupView.hidden, false, 'first run shows flashcards');
  const firstView = progress.warmupView;
  warmup.offer('create-1', 'story-1', { message: 'Your story is ready', onRead() {} });
  const host = document.createElement('div'); host.hidden = true;
  assert.equal(warmup.keep('create-1', host), true);
  warmup.release('story-1');
  statusUi.paintProgress(progress, op2);
  assert.notEqual(progress.warmupView, firstView, 'reused progress card replaces the kept warm-up view');
  assert.equal(progress.warmupView.hidden, false, 'second run shows flashcards');
  assert.equal(warmup.wasShown('create-2'), true);
  assert.equal(progress.warmupView.warmup.cards[0].front, '夜');
  assert.ok(progress.children.includes(progress.warmupView), 'fresh warm-up view is attached to the progress card');
}
console.log('PASS warm-up ready offer: offered on the card, kept after the run, no automatic opening, Read and Close');
