// Library → Import story → Photos: reading replies, preparing photos, the Photo import model choice and the request loop.
import assert from 'node:assert/strict';
import { PHOTO_INSTRUCTIONS, PHOTO_NO_TEXT, PHOTO_UNCLEAR } from '../js/generation/prompts.js';
import { photoModelChoice, readsPhotos } from '../js/core/photo-model.js';
import { resolveEffort } from '../js/core/model-suggestions.js';

const { PHOTO_MAX_SIDE, createPhotoReader, joinPhotoTexts, linesText, photoText, preparePhoto, unclearCount } = await import('../js/screens/photo-import.js');

// A reply is the text, without a code fence, and nothing at all when the model found no text.
assert.equal(photoText('  Erste Zeile.\r\n\r\nZweite.  '), 'Erste Zeile.\n\nZweite.');
assert.equal(photoText('```\nTitel\n\nText.\n```'), 'Titel\n\nText.');
assert.equal(photoText('```text\nTitel\n```'), 'Titel');
assert.equal(photoText(PHOTO_NO_TEXT), '');
assert.equal(photoText('   '), '');
assert.equal(photoText('12 34'), '', 'a reply without letters holds no text');
assert.equal(photoText(null), '');
assert.equal(photoText('Café'), 'Café', 'text is normalized like every import');
assert.equal(unclearCount(`a ${PHOTO_UNCLEAR} b ${PHOTO_UNCLEAR}`), 2);
assert.equal(unclearCount('none'), 0);
assert.equal(joinPhotoTexts(['A.', '', 'B.']), 'A.\n\nB.', 'photos without text leave no gap');
assert.match(PHOTO_INSTRUCTIONS, new RegExp(`${PHOTO_NO_TEXT}`));
assert.ok(PHOTO_INSTRUCTIONS.includes(PHOTO_UNCLEAR));
console.log('PASS photo replies are cleaned, counted and joined');

// The device's recognizer gives lines with boxes; they become paragraphs by layout.
{
  // y, height and x in fractions of the photo; a full line runs to x + width = 0.9.
  const line = (text, y, { x = 0.1, width = 0.8, height = 0.03 } = {}) => ({ text, confidence: 1, box: { x, y, width, height } });
  assert.equal(linesText([]), '');
  assert.equal(linesText(undefined), '');
  assert.equal(linesText([line('12 34', 0.1), line('—', 0.14)]), '12 34', 'lines without letters or digits are dropped');
  assert.equal(linesText([line('Der Hund lief', 0.1), line('über die Straße.', 0.14)]), 'Der Hund lief über die Straße.', 'lines of one paragraph join with a space');
  assert.equal(linesText([line('Ein Absatz endet hier.', 0.1), line('Ein neuer beginnt', 0.2)]), 'Ein Absatz endet hier.\n\nEin neuer beginnt', 'a tall gap starts a paragraph');
  assert.equal(linesText([line('Er sagte nichts.', 0.1, { width: 0.4 }), line('Dann ging er nach Hause', 0.14), line('und schlief.', 0.18)]),
    'Er sagte nichts.\n\nDann ging er nach Hause und schlief.', 'a short line ending a sentence ends its paragraph');
  assert.equal(linesText([line('erste Zeile ohne Ende', 0.1), line('zweite Zeile', 0.14), line('Eingerückt beginnt etwas', 0.18, { x: 0.16, width: 0.74 }), line('und geht weiter', 0.22)]),
    'erste Zeile ohne Ende zweite Zeile\n\nEingerückt beginnt etwas und geht weiter', 'an indented line starts a paragraph');
  assert.equal(linesText([line('Das Wetter war wunder-', 0.1), line('bar heute', 0.14)]), 'Das Wetter war wunderbar heute', 'a word split at the line end is joined');
  assert.equal(linesText([line('Ein Nord-', 0.1), line('Süd-Gefälle', 0.14)]), 'Ein Nord-Süd-Gefälle', 'a hyphen before a capital stays, without a space');
  assert.equal(linesText([line('今日はいい天気です', 0.1), line('ね。散歩に行こう', 0.14)]), '今日はいい天気ですね。散歩に行こう', 'Japanese lines join without a space');
  assert.equal(linesText([line('Café', 0.1)]), 'Café', 'text is normalized like every import');
}
console.log('PASS device text recognition lines become paragraphs');

// preparePhoto: a large photo is scaled to the maximum side and sent as plain base64 JPEG; a small one keeps its size.
{
  const drawn = [];
  const make = (width, height) => {
    const surface = { getContext: () => ({ fillRect() {}, drawImage: (...args) => drawn.push(args) }), toDataURL: (type, quality) => { surface.type = type; surface.quality = quality; return 'data:image/jpeg;base64,QUJD'; } };
    return { surface, bitmap: async () => ({ width, height, close() { surface.closed = true; } }) };
  };
  const big = make(4000, 3000), photo = await preparePhoto({ name: 'page.jpg' }, { bitmap: big.bitmap, canvas: () => big.surface });
  assert.deepEqual([big.surface.width, big.surface.height], [PHOTO_MAX_SIDE, 1536]);
  assert.deepEqual(photo, { mimeType: 'image/jpeg', data: 'QUJD', name: 'page.jpg' });
  assert.equal(big.surface.type, 'image/jpeg');
  assert.ok(big.surface.closed, 'the decoded bitmap is released');
  const small = make(800, 600);
  await preparePhoto({ name: 's.png' }, { bitmap: small.bitmap, canvas: () => small.surface });
  assert.deepEqual([small.surface.width, small.surface.height], [800, 600]);
  await assert.rejects(() => preparePhoto({ name: 'x' }, { bitmap: async () => { throw new Error('bad'); } }), error => error.userMessage && !/bad/.test(error.userMessage));
  await assert.rejects(() => preparePhoto({ name: 'x' }, { bitmap: big.bitmap, canvas: () => ({ ...big.surface, toDataURL: () => 'data:image/png;base64,AA' }) }), /encode/);
}
console.log('PASS photos are scaled to JPEG and unreadable ones are refused');

// The Photo import model: its own choice, else the story model; never a model known to be text only.
{
  const models = [
    { id: 'story', name: 'Story', reasoningLevels: ['low', 'high'] },
    { id: 'eye', name: 'Eye', reasoningLevels: ['minimal', 'medium'], images: true },
    { id: 'text', name: 'Text', reasoningLevels: [], images: false },
    { id: 'plain', name: 'Plain', reasoningLevels: ['medium', 'high'] }
  ];
  const base = { providerId: 'p', models, model: 'story', photoModel: '', photoReasoning: '' };
  assert.equal(readsPhotos(models[0]), true, 'a model that does not say is tried');
  assert.equal(readsPhotos(models[2]), false);
  assert.deepEqual(photoModelChoice({ ...base }), { providerId: 'p', model: models[0], reasoning: 'low' }, 'no Photo import model: the story model at the lowest effort');
  assert.equal(photoModelChoice({ ...base, photoModel: 'eye' }).reasoning, 'minimal', 'the lowest offered effort is the default');
  assert.equal(photoModelChoice({ ...base, photoModel: 'eye', photoReasoning: 'medium' }).reasoning, 'medium', 'the learner\'s effort wins');
  assert.equal(photoModelChoice({ ...base, photoModel: 'plain' }).reasoning, '', 'no low effort offered: the provider default');
  assert.equal(photoModelChoice({ ...base, photoModel: 'eye', photoReasoning: 'xhigh' }).reasoning, 'minimal', 'an effort the model lacks is ignored');
  assert.deepEqual(photoModelChoice({ ...base, photoModel: 'text' }), { problem: 'text-only' });
  assert.deepEqual(photoModelChoice({ ...base, model: 'text' }), { problem: 'story-text-only' });
  assert.deepEqual(photoModelChoice({ ...base, models: [] }), { problem: 'none' });
  assert.equal(photoModelChoice({ ...base, photoModel: 'gone' }).model, models[0], 'a model no longer offered means the story model');
  assert.equal(resolveEffort(models[1], '', 'story', 'p'), '', 'the story role keeps the provider default');
  // Where the device reads photos itself, it is the empty choice: the default, before the story model and its problems.
  assert.deepEqual(photoModelChoice({ ...base, deviceTextRecognition: true }), { device: true });
  assert.deepEqual(photoModelChoice({ ...base, models: [], deviceTextRecognition: true }), { device: true }, 'no AI service needed');
  assert.deepEqual(photoModelChoice({ ...base, model: 'text', deviceTextRecognition: true }), { device: true });
  assert.equal(photoModelChoice({ ...base, photoModel: 'eye', deviceTextRecognition: true }).model, models[1], 'a picked AI model still wins');
}
console.log('PASS the Photo import model falls back to the story model and refuses text-only models');

// The request loop.
{
  const fake = (replies = {}) => {
    const calls = [], ai = {
      started: [], acknowledged: [], cancelled: [], inflight: 0, peak: 0,
      start: async args => { const id = `r${ai.started.length}`; ai.started.push({ id, ...args }); return id; },
      wait: async id => {
        ai.inflight++; ai.peak = Math.max(ai.peak, ai.inflight);
        await new Promise(resolve => setTimeout(resolve, 5));
        ai.inflight--;
        const reply = replies[id];
        if (reply instanceof Error) throw reply;
        return reply ?? `Text of ${id}.`;
      },
      acknowledge: async id => { ai.acknowledged.push(id); },
      cancel: async id => { ai.cancelled.push(id); }
    };
    return { ai, aiSession: { start: args => ai.start(args), run: fn => fn() }, calls };
  };
  const photos = n => Array.from({ length: n }, (_, i) => ({ mimeType: 'image/jpeg', data: `D${i}`, name: `p${i}` }));
  const choice = { providerId: 'p', model: { id: 'eye' }, reasoning: 'low' };
  const waiting = n => Array.from({ length: n }, () => ({ status: 'waiting' }));

  // Every photo is one request with the photo and the instructions, acknowledged once its text is held.
  {
    const { ai, aiSession } = fake(), reader = createPhotoReader({ ai, aiSession, state: { concurrentRequests: true } });
    const results = waiting(5), changes = [];
    await reader.read(photos(5), results, choice, () => changes.push(results.map(item => item.status).join()));
    assert.equal(ai.started.length, 5);
    assert.deepEqual(ai.started[0].images, [{ mimeType: 'image/jpeg', data: 'D0' }]);
    assert.equal(ai.started[0].instructions, PHOTO_INSTRUCTIONS);
    assert.equal(ai.started[0].input, '');
    assert.deepEqual([ai.started[0].providerId, ai.started[0].model, ai.started[0].reasoningEffort], ['p', 'eye', 'low']);
    assert.ok(ai.started[0].title && ai.started[0].body, 'the request carries its notification text');
    assert.deepEqual(results.map(item => item.text), ['r0', 'r1', 'r2', 'r3', 'r4'].map(id => `Text of ${id}.`));
    assert.deepEqual(ai.acknowledged.sort(), ['r0', 'r1', 'r2', 'r3', 'r4']);
    assert.ok(ai.peak <= 3 && ai.peak > 1, `at most three at once, got ${ai.peak}`);
    assert.ok(changes.length >= 10, 'each photo reports reading and done');
    assert.equal(reader.busy, false);
  }
  // Concurrent requests off: one at a time, in order. A reasoning-less model sends no effort.
  {
    const { ai, aiSession } = fake(), reader = createPhotoReader({ ai, aiSession, state: { concurrentRequests: false } });
    const results = waiting(3);
    await reader.read(photos(3), results, { ...choice, reasoning: '' });
    assert.equal(ai.peak, 1);
    assert.deepEqual(ai.started.map(item => item.images[0].data), ['D0', 'D1', 'D2']);
    assert.equal(ai.started[0].reasoningEffort, undefined);
  }
  // A failed photo is reported, never resent by itself; Retry reads only the photos that are not done.
  {
    const { ai, aiSession } = fake({ r1: Object.assign(new Error('The provider is busy.'), { code: 'service' }) });
    const reader = createPhotoReader({ ai, aiSession, state: { concurrentRequests: false } }), results = waiting(3);
    await reader.read(photos(3), results, choice);
    assert.deepEqual(results.map(item => item.status), ['done', 'failed', 'done']);
    assert.equal(results[1].failure.code, 'service');
    assert.match(results[1].failure.message, /busy/);
    assert.equal(ai.started.length, 3, 'no silent resend');
    await reader.read(photos(3), results, choice);
    assert.equal(ai.started.length, 4, 'only the failed photo is read again');
    assert.equal(ai.started[3].images[0].data, 'D1');
    assert.deepEqual(results.map(item => item.status), ['done', 'done', 'done']);
  }
  // An error every photo would meet stops the rest, which wait for the learner.
  {
    const { ai, aiSession } = fake({ r0: Object.assign(new Error('Over the limit.'), { code: 'usage_limit' }) });
    const reader = createPhotoReader({ ai, aiSession, state: { concurrentRequests: false } }), results = waiting(4);
    await reader.read(photos(4), results, choice);
    assert.deepEqual(results.map(item => item.status), ['failed', 'waiting', 'waiting', 'waiting']);
    assert.equal(ai.started.length, 1);
  }
  // Cancel cancels the requests that run and leaves their photos waiting, not failed.
  {
    const { ai, aiSession } = fake();
    ai.wait = async id => { await new Promise(resolve => setTimeout(resolve, 20)); if (ai.cancelled.includes(id)) throw Object.assign(new Error('cancelled'), { code: 'not_found' }); return 'late'; };
    const reader = createPhotoReader({ ai, aiSession, state: { concurrentRequests: true } }), results = waiting(6);
    const done = reader.read(photos(6), results, choice);
    await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(reader.busy, true);
    await reader.cancel();
    await done;
    assert.deepEqual([...ai.cancelled].sort(), ['r0', 'r1', 'r2']);
    assert.ok(results.every(item => item.status === 'waiting'), JSON.stringify(results));
    assert.equal(ai.started.length, 3, 'nothing new starts after Cancel');
    assert.equal(reader.busy, false);
  }
}
console.log('PASS photos are read one request each, retried only when asked and cancelled cleanly');

// The device reads one photo at a time, outside any AI session, and its lines become the photo's text.
{
  const seen = [], ai = { start: async () => { throw new Error('no AI request'); } };
  const aiSession = { start: ai.start, run: () => { throw new Error('no AI session'); } };
  const textRecognition = { recognize: async ({ image }) => {
    seen.push(image.data);
    if (image.data === 'D1') throw Object.assign(new Error('Text recognition failed.'), { code: 'recognition' });
    return { width: 10, height: 10, lines: image.data === 'D2' ? [] : [{ text: `Seite ${image.data}`, confidence: 1, box: { x: 0.1, y: 0.1, width: 0.8, height: 0.03 } }] };
  } };
  const reader = createPhotoReader({ ai, aiSession, state: { concurrentRequests: true }, textRecognition });
  const photos = ['D0', 'D1', 'D2'].map(data => ({ mimeType: 'image/jpeg', data, name: data }));
  const results = photos.map(() => ({ status: 'waiting' }));
  await reader.read(photos, results, { device: true });
  assert.deepEqual(seen, ['D0', 'D1', 'D2'], 'in order, one at a time');
  assert.deepEqual(results.map(item => item.status), ['done', 'failed', 'done']);
  assert.deepEqual([results[0].text, results[2].text], ['Seite D0', ''], 'a photo without text has none');
  textRecognition.recognize = async () => { throw Object.assign(new Error('Not available.'), { code: 'unavailable' }); };
  const again = photos.map(() => ({ status: 'waiting' }));
  await reader.read(photos, again, { device: true });
  assert.deepEqual(again.map(item => item.status), ['failed', 'waiting', 'waiting'], 'an unavailable recognizer stops the rest');
}
console.log('PASS the device reads photos without AI requests');
