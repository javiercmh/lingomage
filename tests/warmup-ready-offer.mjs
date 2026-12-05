// PED-006: a chapter that becomes readable while the learner was shown the warm-up is offered with a toast that
// stays until tapped, instead of opening on its own; without the warm-up the app opens it as before.
import assert from 'node:assert/strict';
import { loadFactory, deps } from './support/factory-harness.mjs';

const createGenerationResults = await loadFactory('js/generation/generation-results.js', 'createGenerationResults');
const createVocabWarmup = await loadFactory('js/generation/vocab-warmup.js', 'createVocabWarmup');
const { warmupVisible } = await import('../js/generation/vocab-warmup.js');
const harnessDocument = globalThis.document;
const story = () => ({ id: 'story', operationId: 'op1', activePathId: 'original', paths: [{ id: 'original', name: 'Original', entries: [{ chapterId: 'c1', versionId: 'v1' }, { chapterId: 'chapter-op1', versionId: 'version-op1' }] }] });

function build({ shown, readerOpen = true }) {
  const calls = [], toasts = [], current = story(), runtime = { pipeline: null, readerGeneration: null };
  const elements = new Map(), $ = id => { if (!elements.has(id)) elements.set(id, { id, hidden: ['word-note-popover', 'selection-toolbar'].includes(id), open: id === 'reader-dialog' && readerOpen, scrollIntoView() {} }); return elements.get(id); };
  globalThis.document = { activeElement: null, visibilityState: 'visible' };
  const results = createGenerationResults(deps({
    $, runtime, state: { stories: [current], readerId: 'story', readerChapter: 0, readerPositions: {}, activeChapterRequest: { storyId: 'story', loading: {}, opened: false } },
    selectedPath: s => s.paths[0], readerPanel: () => ({ scrollTop: 0 }), elementInView: () => true, isViewingChapter: () => false,
    ensureReaderOpen: async s => { calls.push(`open:${s.id}`); }, generationAction: () => calls.push('genAction'),
    setReaderGeneration: value => { runtime.readerGeneration = value; }, renderReaderGeneration() {}, updateReader: () => calls.push('updateReader'),
    renderChapterNavigation() {}, renderReaderActions() {}, updateReaderNavigation() {}, queueBackgroundContext() {}, notifyResult() {},
    toast: (message, options) => toasts.push({ message, options }),
    vocabWarmup: { wasShown: id => shown && id === 'op1', hold: (...args) => calls.push(`hold:${args.join(':')}`) }
  }));
  return { results, calls, toasts, runtime };
}
const continueOp = { id: 'op1', kind: 'continue', target: { storyId: 'story', pathId: 'original', entries: [{ chapterId: 'c1', versionId: 'v1' }] } };

// 1. Create: offered, not opened; Read opens the story.
{
  const t = build({ shown: true });
  t.results.showOperationResult({ id: 'op1', kind: 'create' });
  assert.ok(!t.calls.includes('open:story'), 'the story does not open on its own');
  const offer = t.toasts.at(-1);
  assert.equal(offer.options?.key, 'story');
  assert.equal(offer.options.action.label, 'Read');
  await offer.options.action.run();
  assert.ok(t.calls.includes('open:story'));
}
// 1b. Notes finishing after an offered story: the offer is renewed without saying notes are on their way.
{
  const t = build({ shown: true, readerOpen: false });
  t.results.showOperationResult({ id: 'op1', kind: 'create', earlyApplied: true });
  assert.equal(t.toasts.at(-1).message, 'Your story is ready.');
  assert.equal(t.toasts.at(-1).options.action.label, 'Read');
}
// 2. Create without the warm-up opens as before.
{
  const t = build({ shown: false });
  t.results.showOperationResult({ id: 'op1', kind: 'create' });
  assert.ok(t.calls.includes('open:story'));
}
// 3. Continue while watching the chapter card: offered (ready bar plus toast) instead of switching chapters.
{
  const t = build({ shown: true });
  t.results.showOperationResult(continueOp);
  assert.equal(t.runtime.readerGeneration.phase, 'ready');
  assert.ok(!t.calls.includes('updateReader'), 'the reader stays on its chapter');
  const offer = t.toasts.at(-1);
  assert.equal(offer.options.action.label, 'Read');
  offer.options.action.run();
  assert.ok(t.calls.includes('genAction'), 'Read follows the status bar offer');
  t.runtime.readerGeneration = null; t.calls.length = 0;
  offer.options.action.run();
  assert.deepEqual(t.calls, [], 'Read does nothing once the offer has been taken (never cancels a run)');
}
// 4. Continue while watching, without the warm-up: opens as before.
{
  const t = build({ shown: false });
  t.results.showOperationResult(continueOp);
  assert.ok(t.calls.includes('updateReader'));
}
globalThis.document = harnessDocument;
// 5. Held runs keep the warm-up after the chapter became readable, until released.
{
  const warmup = createVocabWarmup(deps({ SPEECH_LANGUAGES: { ja: 'ja-JP' }, state: { furigana: true } }));
  const plan = { vocabulary: [{ word: '朝', meaning: 'morning' }], grammar: [], guidance: '' };
  const op = { id: 'op1', kind: 'create', language: 'ja', stage: 'notes', plan };
  const root = warmup.createView();
  assert.equal(warmup.wasShown('op1'), false);
  warmup.paint(root, op);
  assert.equal(warmup.wasShown('op1'), true);
  assert.equal(warmupVisible({ ...op, earlyApplied: true }), false);
  warmup.hold('op1', 'story');
  warmup.paint(root, { ...op, earlyApplied: true });
  assert.equal(root.hidden, false, 'held: the warm-up stays');
  warmup.release('other');
  warmup.paint(root, { ...op, earlyApplied: true });
  assert.equal(root.hidden, false);
  warmup.release('story');
  warmup.paint(root, { ...op, earlyApplied: true });
  assert.equal(root.hidden, true, 'released once the story opens');
}
console.log('PASS warm-up ready offer: no automatic opening after the warm-up, sticky Read toast, held warm-up');
