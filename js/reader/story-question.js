// Reader → Check yourself (PED-007): a button beside New chapter opens a question about what happened in the chapter.
// The question is written on request from the finished text, so it cannot shape the story, and is saved with the
// version; Another question shows the next saved one or asks for a new one. The learner answers in their own words with
// a few words from the story, then compares with the story's own sentences. Never scored or corrected: what is typed
// stays in memory until the app closes.
import { explanationLanguage, t } from '../core/i18n.js';
import { PROMPT_VERSION, questionInstructions } from '../generation/prompts.js';
import { failureInfo, recoverySummary } from '../generation/generation-errors.js';
import { languageKey, languageName, resolveLocale } from '../core/locales.js';
import { lightTaskConfig } from '../core/light-model.js';
import { markStoryActivity } from '../screens/library-activity.js';
import { japaneseSegments, findGlossaryMatches, stripRussianStress } from './reader-text.js';
import { sentenceRanges } from './reader-player.js';

const WORDS = 4;
// Chapters made with prompt 2026-12-13.16 hold one question from their plan; it stays the first one.
export function savedQuestions(version) {
  return [version?.languagePlan?.question, ...(Array.isArray(version?.questions) ? version.questions.map(item => item?.text) : [])].map(text => typeof text === 'string' ? text.trim() : '').filter(Boolean);
}
const fold = text => stripRussianStress(String(text || '')).trim().toLocaleLowerCase();
const MAX_QUESTION = 300;
// The reply's question; a repeated one is refused, so that the learner can ask again.
export function decodeQuestion(raw, asked = []) {
  let value;
  try { value = JSON.parse(String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')); }
  catch { throw new Error('The AI response was not valid JSON.'); }
  const text = typeof value?.question === 'string' ? value.question.trim() : '';
  if (!text || text.length > MAX_QUESTION || asked.some(item => fold(item) === fold(text))) throw new Error('The AI response was incomplete or invalid.');
  return text;
}

// Words to use: planned words that the finished text really has, then other noted words,
// from as many different sentences as possible. Returns [{word, start, end, ranges}] in story order.
export function questionWords(version, locale) {
  const text = version?.story || '', sentences = sentenceRanges(text, locale);
  const planned = new Set((version?.languagePlan?.vocabulary || []).map(item => fold(item.word)));
  const byWord = new Map();
  for (const match of findGlossaryMatches(text, version?.glossary || [])) {
    const note = match.notes[0], key = fold(note?.word), sentence = sentences.find(([from, to]) => match.start >= from && match.start < to);
    if (!key || !sentence) continue;
    const item = byWord.get(key);
    // Both parts of a split verb, and repeats, count when they stand in the same sentence.
    if (item) { if (item.start === sentence[0]) item.ranges.push([match.start, match.end]); continue; }
    byWord.set(key, { word: note.word, start: sentence[0], end: sentence[1], ranges: [[match.start, match.end]], rank: planned.has(key) ? 0 : 1 });
  }
  const chosen = [], left = [...byWord.values()].sort((a, b) => a.rank - b.rank);
  while (chosen.length < WORDS && left.length) {
    const rank = left[0].rank;
    const index = Math.max(0, left.findIndex(item => item.rank === rank && !chosen.some(other => other.start === item.start)));
    chosen.push(...left.splice(index, 1));
  }
  return chosen.sort((a, b) => a.ranges[0][0] - b.ranges[0][0]);
}

// The story's sentences that hold those words, each once, with the words' places in them.
export function questionSentences(words) {
  const found = new Map();
  for (const { start, end, ranges } of words) {
    if (!found.has(start)) found.set(start, { start, end, ranges: [] });
    found.get(start).ranges.push(...ranges);
  }
  return [...found.values()].sort((a, b) => a.start - b.start);
}

// One sentence with its words marked and, for Japanese, the readings saved with the chapter.
function sentenceNode(version, { start, end, ranges }, locale) {
  const line = document.createElement('p'); line.lang = locale;
  const parts = locale.startsWith('ja') ? japaneseSegments(version.story, version.storySegments) : [{ text: version.story }];
  let offset = 0;
  for (const part of parts) {
    const from = Math.max(start, offset), to = Math.min(end, offset + part.text.length), whole = to - from === part.text.length;
    const host = part.reading && whole ? document.createElement('ruby') : line;
    for (let at = from; at < to;) {
      const range = ranges.find(([a, b]) => at >= a && at < b);
      const stop = range ? Math.min(range[1], to) : Math.min(to, ...ranges.map(([a]) => a).filter(a => a > at));
      const text = version.story.slice(at, stop).replace(/\s*\n\s*/gu, ' ');
      if (range) { const mark = document.createElement('mark'); mark.textContent = text; host.append(mark); } else host.append(document.createTextNode(text));
      at = stop;
    }
    if (host !== line) { const reading = document.createElement('rt'); reading.textContent = part.reading; host.append(reading); line.append(host); }
    offset += part.text.length;
  }
  return line;
}

export function createStoryQuestion({
  $, activeChapter, activeVersion, LANGUAGES, normalizeChapters, persistReaderStory, readerAi, readerStory,
  releaseInvalidReaderResponse, releaseSavedInference, renderPendingReaderResult, renderReaderGeneration, runtime,
  savePendingReaderResult, state, stopBackgroundContext, toast
}) {
  const drafts = new Map(); // version id and question → typed text, for this session only
  let shown = null, words = [], open = false, comparing = false, at = 0;
  let writing = '', failed = null; // the version id a question is being written for, or {id, text} after a failure
  const questions = () => savedQuestions(shown?.version);
  const draftKey = () => `${shown.version.id}:${questions()[at] || ''}`;

  function paint() {
    const question = shown ? questions()[at] || '' : '', busy = Boolean(shown) && writing === shown.version.id, failure = shown && failed?.id === shown.version.id ? failed.text : '';
    $('story-question-open').hidden = !shown;
    $('story-question-open').setAttribute('aria-expanded', String(Boolean(shown) && open));
    $('story-question').hidden = !shown || !open;
    $('story-question').setAttribute('aria-busy', String(busy));
    $('story-question-body').hidden = !question || busy;
    if ($('story-question-text').textContent !== question) $('story-question-text').textContent = question;
    $('story-question-hint').hidden = $('story-question-words').hidden = !words.length;
    $('story-question-compare').hidden = !words.length;
    $('story-question-compare').setAttribute('aria-expanded', String(comparing));
    $('story-question-sentences').hidden = !comparing || !words.length;
    $('story-question-sentences').replaceChildren(...(shown && comparing ? questionSentences(words).map(item => sentenceNode(shown.version, item, shown.locale)) : []));
    $('story-question-progress').hidden = !busy;
    $('story-question-status').textContent = busy ? t('Writing a question…') : '';
    $('story-question-error').hidden = !failure || busy; $('story-question-error').textContent = failure;
    $('story-question-more').hidden = busy;
    $('story-question-more').textContent = failure ? t('Retry') : question ? t('Another question') : t('Write a question');
  }
  function showQuestion(index) {
    at = index; comparing = false; $('story-question-answer').value = drafts.get(draftKey()) || ''; paint();
  }
  // Repainted with the chapter, also when its notes arrive: an open card, its text and the comparison stay.
  function renderStoryQuestion(version, locale) {
    if (!version?.story) { shown = null; words = []; paint(); return; }
    const another = shown?.version.id !== version.id;
    shown = { version, locale };
    words = questionWords(version, locale);
    $('story-question-answer').lang = locale;
    $('story-question-words').replaceChildren(...words.map(item => { const chip = document.createElement('span'); chip.className = 'story-question-word'; chip.lang = locale; chip.setAttribute('role', 'listitem'); chip.textContent = item.word; return chip; }));
    if (another) { open = false; failed = null; showQuestion(0); } else paint();
  }
  // Focus goes to the question, not the text field, so that no keyboard covers it; scroll only as far as needed.
  function reveal() { $(questions()[at] ? 'story-question-text' : 'story-question').focus({ preventScroll: true }); $('story-question').scrollIntoView({ block: 'nearest' }); }

  async function writeQuestion() {
    const story = readerStory(), chapterId = activeChapter().id, versionId = activeVersion().id;
    const version = normalizeChapters(story).find(item => item.id === chapterId)?.versions.find(item => item.id === versionId);
    if (!version) return;
    if (runtime.backgroundRun) await stopBackgroundContext();
    // Like Define, it may run while a shown chapter's vocabulary notes are still arriving.
    const alongside = Boolean(runtime.pipeline?.busy && runtime.pipeline.records.some(op => op.earlyApplied));
    if (state.checkpointBlocked || (runtime.pipeline?.records.length && !alongside) || state.readerHelpBusy || state.readerEditBusy || (state.requestId && !alongside)) { toast(t('Another AI request is still running. Wait for it to finish.')); return; }
    const config = { ...lightTaskConfig(state, 'notes'), ...(alongside ? { alongsideNotes: true } : {}) };
    const sameView = () => state.readerId === story.id && activeVersion().id === versionId;
    state.readerHelpBusy = true;
    try {
      try { persistReaderStory(story); await releaseSavedInference(); }
      catch (error) { toast(error.message); renderPendingReaderResult(); return; }
      writing = versionId; failed = null; paint(); renderReaderGeneration();
      try {
        const asked = savedQuestions(version), locale = resolveLocale(story.language);
        const input = { language: LANGUAGES[languageKey(story.language)] || languageName(story.language), languageCode: locale, chapter: { title: version.title || story.title, story: version.story }, asked };
        const text = decodeQuestion(await readerAi('question', input, questionInstructions(locale, explanationLanguage(state, locale)), $('story-question-progress'), config), asked);
        const item = { text, createdAt: new Date().toISOString(), providerId: config.providerId, model: config.model, promptVersion: PROMPT_VERSION };
        state.pendingReaderResult = { story, saved: false, alongsideNotes: alongside, preview: text, readerLocation: { chapterId, versionId, helpId: '' }, apply() {
          const undoActivity = markStoryActivity(story), before = version.questions;
          version.questions = [...(before || []), item];
          return () => { if (before === undefined) delete version.questions; else version.questions = before; undoActivity(); };
        } };
        try { await savePendingReaderResult(); }
        catch { if (sameView()) renderPendingReaderResult(); return; }
        writing = '';
        if (sameView()) { shown = { ...shown, version }; showQuestion(questions().length - 1); if (open) reveal(); }
      } catch (error) {
        const cancelled = error.message === 'Request cancelled.' || error.code === 'generation_cancelled';
        try { await releaseInvalidReaderResponse(); } catch { /* the next request releases it first */ }
        if (sameView() && open) $('story-question').focus({ preventScroll: true }); // its Cancel button goes away
        if (!cancelled) failed = { id: versionId, text: recoverySummary({ kind: 'question', error: error.message, failure: failureInfo(error, 'question') }) };
      }
    } finally { writing = ''; state.readerHelpBusy = false; paint(); renderReaderGeneration(); }
  }

  $('story-question-open').addEventListener('click', () => {
    if (!shown) return;
    open = !open; paint();
    if (!open) return;
    reveal();
    if (!questions().length && !writing && !failed) return writeQuestion();
  });
  $('story-question-more').addEventListener('click', () => {
    if (!shown || writing) return;
    if (!failed && at + 1 < questions().length) { showQuestion(at + 1); reveal(); return; }
    return writeQuestion();
  });
  $('story-question-answer').addEventListener('input', () => { if (shown) drafts.set(draftKey(), $('story-question-answer').value); });
  $('story-question-compare').addEventListener('click', () => { if (shown) { comparing = !comparing; paint(); } });
  return { renderStoryQuestion };
}
