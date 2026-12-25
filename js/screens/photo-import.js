// Library → Import story → Photos: reads the text of photographed pages with the Photo import model, one request per photo,
// or with the device's own text recognition where the host offers it (js/core/photo-model.js). Photos that found no connection
// are saved until read (photo-draft.js). The result is plain text
// the learner checks and edits (js/screens/import-dialog.js) before it becomes a story, so the text is not saved and a
// request is acknowledged as soon as its text is held in memory. Photos leave the device only as downscaled JPEGs sent
// to the learner's own AI provider; the device's recognition keeps them on the device.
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

// The device's recognizer returns lines, not paragraphs: [{text, box: {x, y, width, height}}] in reading order, boxes as
// fractions of the photo with the origin at the top left. Lines are joined into paragraphs by fixed rules, measured in
// the median line height: a paragraph starts after a gap taller than most lines, at an indented line, or after a short
// line that ends a sentence. A word split by a hyphen at a line end is joined (the hyphen stays
// before a capital or a digit, as in a compound); Chinese and Japanese lines join without a
// space. Columns, vertical text and headings are not detected: the learner checks the text before it is imported.
const SPACELESS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\uff00-\uffef]/u;
const ENDS_SENTENCE = /[.!?…:;"'»”’)\u3002\uff01\uff1f\u300d\u300f]$/u;
export function linesText(lines) {
  const items = (lines || []).filter(line => typeof line?.text === 'string' && /[\p{L}\p{N}]/u.test(line.text) && line.box);
  if (!items.length) return '';
  const middle = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
  const height = middle(items.map(line => line.box.height)) || 0.02;
  const left = middle(items.map(line => line.box.x)), right = middle(items.map(line => line.box.x + line.box.width));
  const paragraphs = [];
  let current = '', previous = null;
  for (const line of items) {
    const text = line.text.trim();
    let starts = !previous;
    if (previous) {
      const gap = line.box.y - (previous.box.y + previous.box.height);
      const indented = line.box.x - left > height * 0.8 && !SPACELESS.test(text[0]);
      const short = previous.box.x + previous.box.width < right - height * 1.5 && ENDS_SENTENCE.test(previous.text.trim());
      starts = gap > height * 0.9 || gap < -height * 2 || indented || short;
    }
    if (starts) { if (current) paragraphs.push(current); current = text; }
    else if (/\p{L}[-\u00ad]$/u.test(current) && /^\p{Ll}/u.test(text)) current = current.slice(0, -1) + text;
    else if (/\p{L}-$/u.test(current) && /^[\p{Lu}\p{N}]/u.test(text)) current += text;
    else current += SPACELESS.test(current.at(-1)) || SPACELESS.test(text[0]) ? text : ` ${text}`;
    previous = line;
  }
  paragraphs.push(current);
  return paragraphs.join('\n\n').normalize('NFC');
}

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
// done, at most PHOTO_PARALLEL at once (one when concurrent requests are off or the device reads), and reports each change. A failure never
// restarts by itself: the learner chooses Retry. cancel() stops the requests that run and leaves their photos waiting.
export function createPhotoReader({ ai, aiSession, state, textRecognition }) {
  let live = null;
  async function readOne(photo, choice, run) {
    if (choice.device) return linesText((await textRecognition.recognize({ image: { mimeType: photo.mimeType, data: photo.data } }))?.lines);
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
          if (STOPS.has(error?.code) || (choice.device && error?.code === 'unavailable')) run.stopped = true;
        }
        onChange();
      }
    };
    // The device reads one photo at a time, outside any AI session; its requests cannot be cancelled, so a cancelled
    // read leaves the rest waiting and the one in progress finishes.
    try {
      if (choice.device) await worker();
      else await aiSession.run(() => Promise.all(Array.from({ length: state.concurrentRequests === false ? 1 : PHOTO_PARALLEL }, worker)));
    }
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
