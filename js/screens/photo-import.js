// Library → Import story → Photos: reads the text of photographed pages with the Photo import model, one request per photo.
// The result is plain text the learner checks and edits (js/screens/import-dialog.js) before it becomes a story, so
// nothing here is saved and a request is acknowledged as soon as its text is held in memory. Photos leave the device
// only as downscaled JPEGs sent to the learner's own AI provider.
import { t } from '../core/i18n.js';
import { aiNotification } from '../core/ai-notification.js';
import { failureInfo } from '../generation/generation-errors.js';
import { PHOTO_INSTRUCTIONS, PHOTO_NO_TEXT, PHOTO_UNCLEAR } from '../generation/prompts.js';

export const PHOTO_MAX_COUNT = 12, PHOTO_MAX_SIDE = 2048, PHOTO_QUALITY = 0.85, PHOTO_PARALLEL = 3;
// Errors that every remaining photo would meet too: the rest wait for the learner instead of failing one by one.
const STOPS = new Set(['permission', 'usage_limit', 'unsupported', 'authentication', 'background_service', 'background_paused']);

// The text of one reply: code fences removed, and nothing at all when the model found no text.
export function photoText(reply) {
  let text = String(reply ?? '').replace(/\r\n?/g, '\n').trim();
  const fenced = /^```[^\n]*\n([\s\S]*?)\n?```$/.exec(text);
  if (fenced) text = fenced[1].trim();
  if (text === PHOTO_NO_TEXT || !/\p{L}/u.test(text)) return '';
  return text.normalize('NFC');
}
export const unclearCount = text => text.split(PHOTO_UNCLEAR).length - 1;
// Photos follow each other as paragraphs, in the order they were chosen.
export const joinPhotoTexts = texts => texts.filter(Boolean).join('\n\n');

// A photo as a JPEG whose long side is at most PHOTO_MAX_SIDE: phone photos are far larger than the host accepts and
// than reading needs. A transparent PNG gets a white background. `bitmap` and `canvas` are replaced in tests.
export async function preparePhoto(file, { bitmap = (...args) => createImageBitmap(...args), canvas = () => document.createElement('canvas') } = {}) {
  let image;
  try { image = await bitmap(file, { imageOrientation: 'from-image' }); }
  catch { throw Object.assign(new Error('unreadable'), { userMessage: t('Could not read this photo.') }); }
  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale)), height = Math.max(1, Math.round(image.height * scale));
  const surface = canvas(); surface.width = width; surface.height = height;
  const context = surface.getContext('2d');
  context.fillStyle = '#fff'; context.fillRect(0, 0, width, height); context.drawImage(image, 0, 0, width, height);
  image.close?.();
  const url = surface.toDataURL('image/jpeg', PHOTO_QUALITY);
  if (!url.startsWith('data:image/jpeg;base64,')) throw Object.assign(new Error('encode'), { userMessage: t('Could not read this photo.') });
  return { mimeType: 'image/jpeg', data: url.slice(url.indexOf(',') + 1), name: String(file.name || '') };
}

// results[i] = {status: 'waiting' | 'reading' | 'done' | 'failed', text, failure}. read() runs every photo that is not
// done, at most PHOTO_PARALLEL at once (one when concurrent requests are off), and reports each change. A failure never
// restarts by itself: the learner chooses Retry. cancel() stops the requests that run and leaves their photos waiting.
export function createPhotoReader({ ai, aiSession, state }) {
  let live = null;
  async function readOne(photo, choice, run) {
    const id = await aiSession.start({
      providerId: choice.providerId, model: choice.model.id, instructions: PHOTO_INSTRUCTIONS, input: '',
      images: [{ mimeType: photo.mimeType, data: photo.data }], reasoningEffort: choice.reasoning || undefined, ...aiNotification('photo')
    });
    run.ids.add(id);
    try { return photoText(await ai.wait(id)); }
    finally {
      run.ids.delete(id);
      // The text is held by the caller now; a request the host still keeps is released.
      await ai.acknowledge(id).catch(() => {});
    }
  }
  async function read(photos, results, choice, onChange = () => {}) {
    const run = live = { ids: new Set(), cancelled: false, stopped: false };
    const queue = results.flatMap((result, index) => result.status === 'done' ? [] : [index]);
    for (const index of queue) results[index] = { status: 'waiting' };
    onChange();
    const worker = async () => {
      while (queue.length && !run.cancelled && !run.stopped) {
        const index = queue.shift();
        results[index] = { status: 'reading' }; onChange();
        try { results[index] = { status: 'done', text: await readOne(photos[index], choice, run) }; }
        catch (error) {
          results[index] = run.cancelled ? { status: 'waiting' } : { status: 'failed', failure: failureInfo(error, 'photo') };
          if (STOPS.has(error?.code)) run.stopped = true;
        }
        onChange();
      }
    };
    try { await aiSession.run(() => Promise.all(Array.from({ length: state.concurrentRequests === false ? 1 : PHOTO_PARALLEL }, worker))); }
    finally { if (live === run) live = null; }
    return results;
  }
  async function cancel() {
    if (!live) return;
    live.cancelled = true;
    await Promise.all([...live.ids].map(id => ai.cancel(id).catch(() => {})));
  }
  return { read, cancel, get busy() { return Boolean(live); } };
}
