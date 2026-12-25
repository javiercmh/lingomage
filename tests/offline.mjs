// Offline generation: the request is saved and waits for the learner, without using up the automatic resends.
import assert from 'node:assert/strict';
import { connectionError, onConnectionChange } from '../js/core/connection.js';
import { failureInfo, recoverySummary, stoppedStatus } from '../js/generation/generation-errors.js';
import { createPipeline } from '../js/generation/generation-pipeline.js';
import { validCheckpoints } from '../js/core/workspace-storage.js';

const listeners = { window: {}, document: {} };
const target = name => ({ addEventListener: (type, fn) => (listeners[name][type] ||= new Set()).add(fn), removeEventListener: (type, fn) => listeners[name][type]?.delete(fn) });
globalThis.window = target('window'); globalThis.document = target('document');
let online = true;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { get onLine() { return online; } } });
const emit = type => listeners.window[type]?.forEach(fn => fn({ type }));

const lost = () => Object.assign(Error('The connection failed. Check your internet connection and try again.'), { code: 'network' });
const prose = { title: 'Der Zug', story: 'Anna wartet am Bahnhof.' };
function harness(breakAt) {
  const h = { starts: 0, resent: 0, saved: [], result: null, broken: true };
  h.io = {
    persist: value => { h.saved = structuredClone(value); assert.ok(validCheckpoints(h.saved)); }, onResend: () => h.resent++,
    apply: op => { h.result = op.result; },
    ai: {
      async start(args) { if (h.broken && breakAt === 'start') throw lost(); h.starts++; return `${JSON.parse(args.input).kind || 'story'}#${h.starts}`; },
      async wait(id) { if (h.broken && breakAt === 'wait') throw lost(); return JSON.stringify(id.startsWith('notes') ? { glossary: [{ word: 'Bahnhof', meaning: 'station', at: [4, 'Bahnhof'] }] } : prose); },
      async acknowledge() {}, async cancel() {}
    }
  };
  h.pipeline = createPipeline({ ...h.io, records: [] });
  h.op = h.pipeline.create({ kind: 'create', language: 'de-DE', promptVersion: 'p', instructions: 'Write.', input: { language: 'German', difficulty: 'B2' }, config: { providerId: 'p', model: 'm', retryBroken: true } });
  return h;
}

for (const breakAt of ['start', 'wait']) {
  online = false;
  const h = harness(breakAt);
  await assert.rejects(h.pipeline.run(h.op));
  assert.equal(h.resent, 0, 'offline uses no resend');
  const saved = h.saved[0];
  assert.deepEqual([saved.failure.category, saved.failure.offline, saved.request], ['connection', true, null]);
  assert.match(recoverySummary(saved), /^You’re offline\..*Your request is saved\./);
  assert.doesNotMatch(recoverySummary(saved), /stopped/);
  // Reconnecting changes only what is said: nothing is sent until Retry.
  const before = h.starts; online = true; emit('online');
  assert.equal(h.starts, before);
  assert.match(recoverySummary(saved), /^You’re back online\./);
  h.broken = false;
  const records = structuredClone(h.saved);
  await createPipeline({ ...h.io, records }).run(records[0]);
  assert.equal(h.result.story, prose.story, `Retry after a reload, failed at ${breakAt}`);
}

{ // Online but unreachable: the usual announced resends, then a stop that names the step.
  online = true;
  const h = harness('wait');
  await assert.rejects(h.pipeline.run(h.op));
  assert.equal(h.resent, 3);
  assert.equal(h.saved[0].failure.category, 'connection');
  assert.match(recoverySummary(h.saved[0]), /stopped during writing\. The AI service could not be reached/);
}
{ // Which failures count, and the states told apart.
  online = true;
  assert.equal(connectionError({ code: 'timeout' }), false);
  assert.equal(failureInfo(lost(), 'prose', 'release').category, 'release', 'an unreleased reply stays a release problem');
  assert.equal(stoppedStatus(Error('x'), 'Stopped.').connection, false);
  online = false;
  assert.equal(connectionError({ code: 'timeout' }), true);
  assert.equal(connectionError({ code: 'usage_limit' }), false);
  const seen = [], stop = onConnectionChange(value => seen.push(value));
  online = true; emit('online'); emit('online'); online = false; emit('offline'); stop(); online = true; emit('online');
  assert.deepEqual(seen, [true, true, false], 'every online event, each change once, and nothing after unsubscribing');
}
console.log('offline generation: ok');
