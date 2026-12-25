// Learner tracking wiring: time tracking (usage, tracked speech), lookup history and reading exposure (PED-005).
// All of it is optional data and never blocks reading. See docs/architecture/learner-tracking.md.
// The code is the former app.js section, moved verbatim; app.js calls createLearnerTracking where it used to be.
import { SAMPLE_MS, TIME_FLUSH_MS, createExposureTracker, trackSpeechActivity, chapterParagraphs, paragraphIndexAt, visibleFraction, wordCount } from './reading-exposure.js';
import { SIGNALS_PATH, USAGE_PATH } from '../core/workspace-storage.js';
import { canonicalRange } from '../reader/reader-player.js';
import { createSignalsTracker } from './consultation-signals.js';
import { createUsageTracker } from './usage-tracker.js';
import { findGlossaryMatches, rubyRange } from '../reader/reader-text.js';
import { speech } from '../bridge.js';
import { baseLanguage, languageKey, resolveLocale } from '../core/locales.js';

// Reading time pauses while something covers or replaces the story: a vocabulary note (or Define) popover,
// another dialog over the reader (the Continue sheet included), the story actions menu, or the chapter or text-size panel.
export const COVERING_ELEMENTS = ['word-note-popover', 'reader-actions-menu', 'reader-navigation-panel', 'reader-preferences-panel'];
export function readerCovered($, document) {
  return COVERING_ELEMENTS.some(id => !$(id).hidden) || Boolean(document.querySelector?.('dialog[open]:not(#reader-dialog)'));
}

export function createLearnerTracking({
  $, activeChapter, activeVersion, readerPanel, readerStory, renderLookupStatus, renderUsageStatus, runtime,
  sentenceContext, SPEECH_LANGUAGES, state, workspaceStorage
}) {
  // Time tracking is optional data: an unreadable usage file never blocks stories, settings or generation.
  const usage = createUsageTracker({persistence:{load:() => workspaceStorage.load(USAGE_PATH), save:value => workspaceStorage.save(USAGE_PATH, value)}, onStatus:status => renderUsageStatus(status)});
  // Chapter audio keeps the story it started with (runtime.playbackContext), even if the reader changes while Stop is pending.
  // Chapter audio in flight counts as activity for reading exposure (following along is not idle).
  const {speech:trackedSpeech, inFlight:chapterAudioPlaying} = trackSpeechActivity(usage.trackSpeech(speech, () => runtime.playbackContext));
  // Lookup history and reading exposure (PED-005) are optional data like usage: recording never blocks reading.
  const signals = createSignalsTracker({persistence:{load:() => workspaceStorage.load(SIGNALS_PATH), save:value => workspaceStorage.save(SIGNALS_PATH, value),
    // A hidden page may be stopped at any moment, so it finishes the write before returning.
    saveAsync:async value => document.visibilityState === 'hidden' ? workspaceStorage.save(SIGNALS_PATH, value) : workspaceStorage.saveAsync(SIGNALS_PATH, value)
  }, onStatus:status => renderLookupStatus(status)});
  function recordLookup(entry) { try { signals.record(entry); } catch (error) { console.error('Could not record lookup', error); } }
  function recordNoteLookup(notes, info, action) {
    const story = readerStory(), version = story && activeVersion(activeChapter(story)); if (!version) return;
    // The offsets of a title lookup do not match the story.
    const inStory = Boolean(info) && version.story.slice(info.start, info.end) === info.surface;
    for (const note of notes) if (note?.word && note.meaning) {
      // Define notes that share a popover each cover their own wording.
      const at = inStory && note.addedBy === 'learner' && note.at ? note.at : info;
      const sentence = at && Number.isInteger(at.start) ? sentenceContext(version.story, at.start, at.end) : '';
      const paragraphIndex = paragraphIndexAt(version.story, at?.start);
      // The reading of the word as it stands there.
      const ruby = inStory ? rubyRange(version.story, version.storySegments, at.start, at.end) : undefined;
      recordLookup({language:languageKey(story.language), kind:'note', word:note.word, meaning:note.meaning, ...(note.lang ? {lang:note.lang} : {}), action, sentence, where:`${story.id}/${version.id}`, paragraphIndex, ruby});
    }
  }
  // Paragraphs on screen long enough to read count as exposure for tracked items (PED-005).
  const exposure = createExposureTracker({onRead:(paragraph, context) => {
    try { signals.recordExposure({...context, paragraphIndex:paragraph.index, text:paragraph.text, words:paragraph.words, notes:paragraph.notes}); }
    catch (error) { console.error('Could not record reading', error); }
  }, onTime:(times, context) => {
    try { signals.recordReadingTime({...context, ...times}); }
    catch (error) { console.error('Could not record reading time', error); }
  }});
  let exposureTimer = null, exposureListening = false, exposureTicks = 0;
  const flushReadingTime = () => { try { exposure.flush(); } catch (error) { console.error('Could not save reading time', error); } };
  function listenForReading() {
    if (exposureListening) return; exposureListening = true;
    const interacted = () => exposure.interacted();
    // Paragraph reading time is written every TIME_FLUSH_MS and whenever the page may go away.
    document.addEventListener?.('visibilitychange', () => { if (document.visibilityState !== 'visible') flushReadingTime(); });
    window.addEventListener?.('pagehide', flushReadingTime);
    for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart']) $('reader-dialog').addEventListener(type, interacted, { passive: true });
    const panel = readerPanel(); panel.addEventListener('scroll', interacted, { passive: true });
  }
  function startExposure(story, version) {
    listenForReading();
    const root = $('reader-story'), language = resolveLocale(story.language) || SPEECH_LANGUAGES[story.language] || story.language, key = languageKey(story.language);
    const matches = findGlossaryMatches(version.story, version.glossary || []);
    let alreadyRead = new Set();
    try { alreadyRead = signals.readParagraphs(key, story.id, version.id); } catch (error) { console.error('Could not read reading marks', error); }
    const {chapterId, paragraphs:ranges} = chapterParagraphs(story, version);
    const paragraphs = ranges.map(paragraph => ({...paragraph, words:wordCount(paragraph.text, language), previouslyRead:alreadyRead.has(paragraph.index),
      notes:matches.filter(match => match.start >= paragraph.start && match.end <= paragraph.end).flatMap(match => match.notes.map(note => ({word:note.word, meaning:note.meaning, count:1})))}));
    exposure.start({paragraphs, context:{language:key, storyId:story.id, chapterId, versionId:version.id, paragraphWords:paragraphs.map(paragraph => paragraph.words)}, measure:paragraph => {
      const box = canonicalRange(root, paragraph.start, paragraph.end)?.getBoundingClientRect(), panel = readerPanel().getBoundingClientRect();
      return visibleFraction(box, {top:Math.max(0, panel.top), bottom:Math.min(window.innerHeight, panel.bottom)});
    }});
    if (!exposureTimer) {
      exposureTimer = setInterval(() => {
        try { if ($('reader-dialog').open) { const listening = chapterAudioPlaying(); if (listening) exposure.interacted(); exposure.sample(document.visibilityState === 'visible', readerCovered($, document), listening, baseLanguage(readerStory()?.language) === 'ja' && Boolean(state.furigana)); } } catch (error) { console.error('Could not measure reading', error); }
        if (++exposureTicks % (TIME_FLUSH_MS / SAMPLE_MS) === 0) flushReadingTime();
      }, SAMPLE_MS);
      if (typeof exposureTimer === 'object') exposureTimer?.unref?.();
    }
  }
  function stopExposure() { exposure.stop(); if (exposureTimer) clearInterval(exposureTimer); exposureTimer = null; }
  function recordSelectionLookup(passage, action) {
    if (!passage || passage.kind === 'title' || !passage.text?.trim()) return;
    const story = state.stories.find(item => item.id === passage.storyId) || readerStory();
    const version = story?.chapters?.find(item => item.id === passage.chapterId)?.versions.find(item => item.id === passage.versionId);
    const sentence = passage.sentence || (version && Number.isInteger(passage.start) ? sentenceContext(version.story, passage.start, passage.end) : '');
    const paragraphIndex = version ? paragraphIndexAt(version.story, passage.start) : undefined;
    const ruby = version && version.story.slice(passage.start, passage.end) === passage.text ? rubyRange(version.story, version.storySegments, passage.start, passage.end) : undefined;
    recordLookup({language:languageKey(passage.language || story?.language), kind:'selection', word:passage.text, action, sentence, where:`${passage.storyId}/${passage.versionId}`, paragraphIndex, ruby});
  }
  return {
    recordNoteLookup, recordSelectionLookup, signals, startExposure, stopExposure, trackedSpeech, usage
  };
}
