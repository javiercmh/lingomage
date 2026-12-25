// Photos waiting for a connection are saved, restored with what was already read, and removed again.
import assert from 'node:assert/strict';
const { createPhotoDraft, PHOTO_DRAFT_PATH, photoDraftImagePath } = await (await import('./support/factory-harness.mjs'), import('../js/screens/photo-draft.js'));

const files = new Map();
const draft = createPhotoDraft({ read: name => files.get(name) ?? '', write: async (name, text) => (files.set(name, text), true), remove: name => files.delete(name) });
assert.equal(draft.load(), null);
const images = [{ mimeType: 'image/jpeg', data: 'AAAA', name: 'a.jpg' }, { mimeType: 'image/jpeg', data: 'BBBB', name: 'b.jpg' }];
assert.equal(await draft.save({ images, results: [{ status: 'done', text: 'Eins.' }, { status: 'failed', failure: { category: 'connection' } }] }), true);
const restored = draft.load();
assert.deepEqual([restored.images, restored.results, restored.saved], [images, [{ status: 'done', text: 'Eins.' }, { status: 'waiting' }], true]);
assert.deepEqual([files.get(photoDraftImagePath(0)), files.get(photoDraftImagePath(1)), files.get(PHOTO_DRAFT_PATH).includes('AAAA')], ['AAAA', 'BBBB', false]);
files.delete(photoDraftImagePath(1)); assert.equal(draft.load(), null, 'a draft missing a photo is not restored');
await draft.save({ images: images.slice(0, 1), results: [{ status: 'waiting' }] });
assert.equal(files.has(photoDraftImagePath(1)), false);
draft.clear(); assert.equal(files.size, 0);
const full = createPhotoDraft({ read: name => files.get(name) ?? '', write: async name => name !== photoDraftImagePath(1), remove: name => files.delete(name) });
assert.equal(await full.save({ images, results: [{ status: 'waiting' }, { status: 'waiting' }] }), false);
files.set(PHOTO_DRAFT_PATH, '{broken'); assert.equal(draft.load(), null); assert.equal(files.has(PHOTO_DRAFT_PATH), true);
console.log('photo draft: ok');
