// Explain and Define requests without a connection stay on their chapter version until answered or discarded.
import assert from 'node:assert/strict';
import { addWaiting, removeWaiting, waitingRequests } from '../js/reader/waiting-help.js';
import { storyForExport } from '../js/screens/story-share.js';
import { validStories } from '../js/core/workspace-storage.js';

const version = { id: 'v1', title: 'Eins', story: 'Anna wartet am Bahnhof.' };
const chapter = { id: 'c1', versions: [version], help: [{ id: 'h1', versionId: 'v1' }] };
const explain = { kind: 'explain', action: 'initial', passage: 'Bahnhof', start: 15, end: 22, createdAt: '2026-12-25T10:00:00.000Z', failure: { category: 'connection', message: 'x' } };
const define = { ...explain, kind: 'define' };
const detail = { ...explain, action: 'detail', helpId: 'h1', followUp: 'Why am?' };

addWaiting(version, explain); addWaiting(version, define); addWaiting(version, detail);
addWaiting(version, { ...explain, followUp: 'again' });
assert.equal(version.waiting.length, 3, 'the same request is kept once');
assert.equal(waitingRequests(chapter, version).length, 3);
assert.equal(waitingRequests({ ...chapter, help: [] }, version).length, 2, 'a follow-up goes with its explanation');
assert.equal(waitingRequests(chapter, { ...version, story: 'Anna ist weg.' }).length, 0, 'text that changed cannot be asked about');
assert.ok(validStories([{ id: 's', language: 'de', chapters: [chapter] }]));
const exported = storyForExport({ id: 's', language: 'de', chapters: [chapter] });
assert.equal(exported.chapters[0].versions[0].waiting, undefined, 'what a learner asked is not shared');

const restore = removeWaiting(version, define);
assert.equal(version.waiting.length, 2);
restore(); assert.equal(version.waiting.length, 3, 'a failed save puts it back');
for (const entry of [explain, define, detail]) removeWaiting(version, entry);
assert.equal(Object.hasOwn(version, 'waiting'), false);
console.log('waiting help: ok');
