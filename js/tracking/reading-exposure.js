// Reading exposure (PED-005): infers which paragraphs the learner probably read from on-screen time.
//
// A paragraph counts as probably read once its accumulated on-screen time reaches its word count at
// READ_WPM (never less than MIN_DWELL_MS). Time accrues only between samples while the page is visible,
// the learner interacted within IDLE_MS, and at least VISIBLE_FRACTION of the paragraph (or of the
// viewport, for a paragraph taller than it) is visible. Thresholds are product assumptions; reading speed
// evidence is in docs/research/consultation-signals.md. It means "probably read", never "understood".
// After a pause as long as a reading session (SESSION_GAP_MS), a chapter left open can be read again.
//
// Reading time per paragraph uses the same accrual conditions, but each sample's time is shared among the
// visible paragraphs (read or not) in proportion to their visible words, so paragraph times add up to the
// time spent on the chapter rather than counting several on-screen paragraphs at once. It pauses while
// `timePaused` is passed to sample() (a note, dialog, menu or the Continue form is open), which leaves
// probable reading alone. Whole milliseconds
// are handed to `onTime` on flush(), start() and stop(); the fractional rest waits for the next flush.
// Time while chapter audio plays (`listening`) is kept apart as audio time: the voice sets the pace, so it
// says nothing about silent reading speed. First-read time is the part of silent time a paragraph got before
// it was first marked probably read (now, or on an earlier day: `previouslyRead`), so rereading never slows
// the first read. With `furigana` passed to sample() (Japanese readings shown), silent and first-read time
// also go to `shown` and `firstShown`, so time with and without readings can be told apart.
import { SESSION_GAP_MS } from './consultation-signals.js';

export const READ_WPM = 400;
export const MIN_DWELL_MS = 1500;
export const IDLE_MS = 60000;
export const VISIBLE_FRACTION = 0.5;
export const SAMPLE_MS = 1000;
export const MAX_SAMPLE_GAP_MS = 5 * SAMPLE_MS;
export const TIME_FLUSH_MS = 30000;

// Paragraphs are runs of text between line breaks, with canonical offsets.
export function paragraphRanges(text) {
  const ranges = [];
  const pattern = /[^\n]+/g;
  for (let match; (match = pattern.exec(text));) {
    if (!match[0].trim()) continue;
    ranges.push({index:ranges.length, start:match.index, end:match.index + match[0].length, text:match[0]});
  }
  return ranges;
}

// Which chapter of the story a version belongs to, and its paragraphs. Stories saved before chapters existed have the single derived chapter.
export function chapterParagraphs(story, version) {
  const chapterId = story.chapters?.find(chapter => chapter.versions.some(item => item.id === version.id))?.id || `chapter-${story.id}`;
  return {chapterId, paragraphs:paragraphRanges(version.story)};
}

// Index of the paragraph containing canonical offset `start`, or undefined (title, line breaks, no offset).
export function paragraphIndexAt(text, start) {
  if (!Number.isInteger(start)) return undefined;
  return paragraphRanges(text).find(range => start >= range.start && start < range.end)?.index;
}

// Word count with Intl.Segmenter where available (handles Japanese without spaces); otherwise whitespace
// tokens, or characters / 2 for Japanese, as an approximation.
export function wordCount(text, language = '') {
  const value = String(text || '');
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    try {
      let total = 0;
      for (const part of new Intl.Segmenter(language || undefined, {granularity:'word'}).segment(value)) if (part.isWordLike) total++;
      return total;
    } catch { /* fall through */ }
  }
  if (language.startsWith('ja')) return Math.ceil(value.replace(/\s/g, '').length / 2);
  return value.split(/\s+/).filter(Boolean).length;
}
// The pieces `wordCount` counts, to show an example; none where it can only estimate.
export function wordPieces(text, language) {
  if (typeof Intl === 'undefined' || !Intl.Segmenter) return [];
  return [...new Intl.Segmenter(language, {granularity:'word'}).segment(text)].filter(part => part.isWordLike).map(part => part.segment);
}
export const requiredDwellMs = words => Math.max(MIN_DWELL_MS, words / READ_WPM * 60000);

// Visible share of a box within a viewport, relative to the smaller of the two heights.
export function visibleFraction(box, viewport) {
  if (!box || !viewport) return 0;
  const height = box.bottom - box.top, room = viewport.bottom - viewport.top;
  if (height <= 0 || room <= 0) return 0;
  const shown = Math.min(box.bottom, viewport.bottom) - Math.max(box.top, viewport.top);
  return shown <= 0 ? 0 : shown / Math.min(height, room);
}

// Wraps a speech object to report whether any utterance is in flight.
export function trackSpeechActivity(speech) {
  let count = 0;
  return {speech:{...speech, speak: async options => { count++; try { return await speech.speak(options); } finally { count--; } }}, inFlight: () => count > 0};
}

export function createExposureTracker({clock = {monotonic: () => performance.now(), now: () => Date.now()}, onRead = () => {}, onTime = () => {}}) {
  const wallTime = () => clock.now ? clock.now() : clock.monotonic();
  let session = null, lastSample = 0, lastInteraction = -Infinity, lastActive = 0;
  // Hands whole milliseconds per paragraph to onTime as {silent, audio, first, shown, firstShown} (each {index: ms}, omitted when
  // empty) and keeps the fractional rest.
  function flush() {
    if (!session) return null;
    const times = {};
    for (const kind of ['silent', 'audio', 'first', 'shown', 'firstShown']) {
      for (const paragraph of session.paragraphs) {
        const whole = Math.floor(paragraph[kind]);
        if (whole > 0) { (times[kind] ||= {})[paragraph.index] = whole; paragraph[kind] -= whole; }
      }
    }
    if (!Object.keys(times).length) return null;
    onTime(times, session.context);
    return times;
  }
  return {
    // `paragraphs` come from paragraphRanges plus `words`; `measure(paragraph)` returns its visible fraction.
    // Re-rendering the same chapter version (notes arriving, settings) keeps dwell, unsaved time and the idle clock.
    start({paragraphs, measure, context}) {
      const same = session && session.context?.storyId === context?.storyId && session.context?.versionId === context?.versionId
        && session.paragraphs.length === paragraphs.length;
      if (same) { session = {...session, context, measure, paragraphs:paragraphs.map((item, i) => ({...session.paragraphs[i], ...item}))}; return; }
      flush();
      session = {context, measure, paragraphs:paragraphs.map(item => ({...item, dwell:0, silent:0, audio:0, first:0, shown:0, firstShown:0, firstOpen:!item.previouslyRead, done:false}))};
      lastSample = clock.monotonic(); lastInteraction = lastSample; lastActive = wallTime();
    },
    stop() { flush(); session = null; },
    flush,
    interacted() { lastInteraction = clock.monotonic(); },
    sample(pageVisible = true, timePaused = false, listening = false, furigana = false) {
      const now = clock.monotonic(), delta = now - lastSample;
      lastSample = now;
      if (!session || !pageVisible || delta <= 0 || delta > MAX_SAMPLE_GAP_MS || now - lastInteraction > IDLE_MS) return [];
      // Wall clock: a monotonic clock may stand still while the device sleeps.
      const wall = wallTime();
      if (wall - lastActive >= SESSION_GAP_MS) for (const paragraph of session.paragraphs) { paragraph.done = false; paragraph.dwell = 0; }
      lastActive = wall;
      const read = [], shown = [];
      for (const paragraph of session.paragraphs) {
        const fraction = session.measure(paragraph);
        if (fraction < VISIBLE_FRACTION) continue;
        shown.push({paragraph, weight:Math.max(1, paragraph.words || 0) * Math.min(1, fraction), first:paragraph.firstOpen});
        if (paragraph.done) continue;
        paragraph.dwell += delta;
        if (paragraph.dwell >= requiredDwellMs(paragraph.words)) { paragraph.done = true; paragraph.firstOpen = false; read.push(paragraph); onRead(paragraph, session.context); }
      }
      if (timePaused) return read;
      const total = shown.reduce((sum, item) => sum + item.weight, 0);
      const kind = listening ? 'audio' : 'silent';
      for (const {paragraph, weight, first} of shown) {
        const share = delta * weight / total;
        paragraph[kind] += share;
        if (listening) continue;
        if (first) paragraph.first += share;
        if (furigana) { paragraph.shown += share; if (first) paragraph.firstShown += share; }
      }
      return read;
    },
    get active() { return Boolean(session); }
  };
}
