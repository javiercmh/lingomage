// Reader → Check yourself (PED-007): a button beside New chapter opens a question about what happened in the chapter.
// The question is written on request from the finished text, so it cannot shape the story, and is saved with the
// version; Another question asks for a new one. With it come a few words to use, the
// sentences that answer it (Hint) and a sample answer. Check sends a typed answer to the AI, which says whether it fits
// the story and points out up to two language mistakes; with nothing typed it only shows the sample answer. The answer
// and its feedback stay in memory until the app closes and are never saved.
import { onConnectionChange } from '../core/connection.js';
import { explanationLanguage, t } from '../core/i18n.js';
import { checkInstructions, PROMPT_VERSION, questionInstructions } from '../generation/prompts.js';
import { failureInfo, recoverySummary } from '../generation/generation-errors.js';
import { baseLanguage, frenchSpacing, languageKey, languageName, resolveLocale } from '../core/locales.js';
import { lightTaskConfig } from '../core/light-model.js';
import { helpAccess, helpBlockedMessage, otherLaneRunning, takeLane } from './help-lanes.js';
import { markStoryActivity } from '../screens/library-activity.js';
import { japaneseSegments, stripRussianStress } from './reader-text.js';
import { canonicalRange, sentenceRanges } from './reader-player.js';

const MAX_WORDS = 4, MAX_ANSWER = 6, MAX_QUESTION = 300, MAX_SAMPLE = 1000, MAX_NOTED = 80, MAX_FIXES = 2, MAX_REMARK = 600;
export const VERDICTS = ['right', 'partly', 'wrong'];
const fold = text => stripRussianStress(String(text || '')).trim().toLocaleLowerCase();
const string = (value, limit) => typeof value === 'string' && value.trim().length <= limit ? value.trim() : '';
const list = value => Array.isArray(value) ? value : [];

// [{text, translation, questionSegments, answer, words, sample, sampleSegments}] with only what can be shown. Chapters made with prompt 2026-12-13.16
// hold one question from their plan; it stays the first one. It and those of 2026-12-13.17 are only a question until
// the learner opens its help, which is then written and saved in `questions`.
export function savedQuestions(version) {
  const length = version?.story?.length || 0, asked = list(version?.questions), planned = string(version?.languagePlan?.question, MAX_QUESTION);
  return [...(asked.some(item => string(item?.text, MAX_QUESTION) === planned) ? [] : [{ text: planned }]), ...asked].filter(item => string(item?.text, MAX_QUESTION)).map(item => ({
    text: item.text.trim(), translation: string(item.translation, MAX_QUESTION), questionSegments: item.questionSegments,
    words: list(item.words).filter(word => string(word?.word, 200) && typeof word.form === 'string'), sample: string(item.sample, MAX_SAMPLE), sampleSegments: item.sampleSegments,
    answer: list(item.answer).filter(range => Number.isInteger(range?.start) && Number.isInteger(range?.end) && range.start >= 0 && range.start < range.end && range.end <= length)
  }));
}

// The sentences of a chapter, as the model sees them: it names the ones that answer its question by number.
const numbered = (story, sentences) => sentences.map(([start, end], index) => `[${index + 1}] ${story.slice(start, end).replace(/\s+/gu, ' ').trim()}`);

// Furigana for Japanese question or sample: the reply lists its kanji runs with their readings in order. One that does not match is
// left out, and its kanji stay plain.
function kanjiSegments(text, readings) {
  let next = 0;
  return (text.match(/\p{Script=Han}+|[^\p{Script=Han}]+/gu) || []).map(part => {
    const found = /\p{Script=Han}/u.test(part) ? readings.findIndex((item, index) => index >= next && item?.text === part) : -1;
    if (found < 0) return { text: part };
    next = found + 1;
    const reading = string(readings[found].reading, 100);
    return /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(reading) ? { text: part, reading } : { text: part };
  });
}

// The reply as it is saved. A question the learner already has is refused, and one that names no sentence that answers
// it, as the story may not; so is one without a sample answer that uses its words, or without a translation when the
// explanation language differs from the chapter's language. The learner can then ask again.
// A word the chapter has a note for gets that note's meaning, so that it reads, and counts as looked up, as one word.
export function decodeQuestion(raw, { asked = [], sentences = [], locale = '', notes = [], explaining = 'en', requireTranslation = true } = {}) {
  let value;
  try { value = JSON.parse(String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')); }
  catch { throw new Error('The AI response was not valid JSON.'); }
  const written = (string_, max) => frenchSpacing(stripRussianStress(string(string_, max)), locale);
  const text = written(value?.question, MAX_QUESTION), sample = written(value?.sample, MAX_SAMPLE);
  const sameLanguage = Boolean(locale) && baseLanguage(locale) === explaining;
  const rawTranslation = string(value?.translation, MAX_QUESTION);
  const translation = sameLanguage || fold(rawTranslation) === fold(text) ? '' : frenchSpacing(rawTranslation, explaining);
  const answer = [...new Set(list(value?.answer))].filter(n => Number.isInteger(n) && sentences[n - 1]).sort((a, b) => a - b);
  const noted = (word, meaning) => { const same = notes.filter(note => note?.meaning && fold(note.word) === fold(word)); return same.find(note => fold(note.meaning) === fold(meaning)) || same[0]; };
  const described = (word, meaning) => {
    const note = noted(word, meaning);
    return note ? { word: note.word, meaning: note.meaning, ...Object.fromEntries(['lang', 'stress', 'formStress'].filter(key => note[key]).map(key => [key, note[key]])) } : { word, meaning, ...(explaining !== 'en' ? { lang: explaining } : {}) };
  };
  const words = list(value?.words).map(item => ({ ...described(string(item?.word, 200), frenchSpacing(string(item?.meaning, 500), explaining)), form: written(item?.form, 200), ...(locale.startsWith('ja') && string(item?.reading, 200) && item.reading !== item.word ? { reading: string(item.reading, 200) } : {}) }))
    .filter(item => item.word && item.meaning && item.form && sample.includes(item.form)).slice(0, MAX_WORDS);
  if (!text || (requireTranslation && !sameLanguage && !translation) || !sample || !words.length || !answer.length || answer.length > MAX_ANSWER || asked.some(item => fold(item) === fold(text))) throw new Error('The AI response was incomplete or invalid.');
  return {
    text, ...(translation ? { translation } : {}), answer: answer.map(n => ({ start: sentences[n - 1][0], end: sentences[n - 1][1] })), words, sample,
    ...(locale.startsWith('ja') ? { questionSegments: kanjiSegments(text, list(value.questionReadings)), sampleSegments: kanjiSegments(sample, list(value.readings)) } : {})
  };
}

// Feedback on the learner's answer as it is shown: a known verdict and a remark are required. A fix is kept only when it
// quotes the answer exactly and changes it, so that it always points at what the learner wrote.
export function decodeCheck(raw, answer = '', explaining = '') {
  let value;
  try { value = JSON.parse(String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')); }
  catch { throw new Error('The AI response was not valid JSON.'); }
  const verdict = VERDICTS.includes(value?.verdict) ? value.verdict : '', remark = frenchSpacing(string(value?.note, MAX_REMARK), explaining);
  if (!verdict || !remark) throw new Error('The AI response was incomplete or invalid.');
  const fixes = list(value?.fixes).map(item => ({ quote: string(item?.quote, 200), fix: stripRussianStress(string(item?.fix, 200)), why: frenchSpacing(string(item?.why, 300), explaining) }))
    .filter(item => item.quote && item.fix && answer.includes(item.quote) && fold(item.quote) !== fold(item.fix)).slice(0, MAX_FIXES);
  return { verdict, remark, fixes };
}

// The answering sentences as passages: neighbours are one passage, so that speech keeps its quotation marks.
export function answerPassages(story, answer) {
  const passages = [];
  for (const { start, end } of answer) {
    const last = passages.at(-1);
    if (last && !story.slice(last.end, start).trim()) last.end = end; else passages.push({ start, end });
  }
  return passages;
}

// Where the sample uses the words, for marking them.
export function wordRanges(sample, words) {
  return words.map(({ form }) => [sample.indexOf(form), sample.indexOf(form) + form.length]).filter(([start]) => start >= 0).sort((a, b) => a[0] - b[0]);
}

// Appends part of a text with some words marked and, for Japanese, its readings.
function appendText(line, text, segments, { start = 0, end = text.length, ranges = [] }, locale) {
  const parts = locale.startsWith('ja') ? japaneseSegments(text, segments) : [{ text }];
  let offset = 0;
  for (const part of parts) {
    const from = Math.max(start, offset), to = Math.min(end, offset + part.text.length), whole = to - from === part.text.length;
    const host = part.reading && whole ? document.createElement('ruby') : line;
    for (let at = from; at < to;) {
      const range = ranges.find(([a, b]) => at >= a && at < b);
      const stop = range ? Math.min(range[1], to) : Math.min(to, ...ranges.map(([a]) => a).filter(a => a > at));
      const piece = text.slice(at, stop).replace(/\s*\n\s*/gu, ' ');
      if (range) { const mark = document.createElement('mark'); mark.textContent = piece; host.append(mark); } else host.append(document.createTextNode(piece));
      at = stop;
    }
    if (host !== line) { const reading = document.createElement('rt'); reading.textContent = part.reading; host.append(reading); line.append(host); }
    offset += part.text.length;
  }
}

function textNode(text, segments, options, locale) {
  const line = document.createElement('p'); line.lang = locale;
  appendText(line, text, segments, options, locale);
  return line;
}

export function createStoryQuestion({
  $, activeChapter, activeVersion, createInlineListenButton, enableConcurrentRequests, guideFor, LANGUAGES, normalizeChapters, persistReaderStory, readerAi, readerPanel, readerStory,
  releaseInvalidReaderResponse, releaseSavedInference, renderPendingReaderResult, renderReaderGeneration, runtime, showBlockingRecovery,
  savePendingReaderResult, showWordNote, state, stopBackgroundContext, toast
}) {
  const drafts = new Map(); // version id and question → typed text, for this session only
  const checks = new Map(); // version id and question → {answer, verdict, remark, fixes}: the latest feedback, for this session only
  let shown = null, open = false, at = 0, painted = '';
  let translating = false, hinting = false, sampling = false; // what the learner opened for this question; sampling: the result is shown
  let writing = null, failed = null; // {id, help, check}: a question, the help for a saved one or a check, for this version id; failed adds its text
  const questions = () => savedQuestions(shown?.version);
  const draftKey = () => `${shown.version.id}:${questions()[at]?.text || ''}`;

  // The message of a stop follows the connection, so it says when trying again can work.
  function keepText(stopped, kind, error) {
    const failure = failureInfo(error, kind);
    Object.defineProperty(stopped, 'text', { get: () => recoverySummary({ kind, error: error.message, failure }) });
  }
  onConnectionChange(() => { if (failed) paint(); });
  // A tap opens the same note popover as a noted word in the story.
  function wordButton(item) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'story-question-word'; button.lang = shown.locale; button.textContent = item.word; button.setAttribute('aria-haspopup', 'dialog');
    // A press outside an open note closes it before the click, so a second tap on the word must not open it again.
    let closing = false;
    button.addEventListener('pointerdown', () => { closing = button.getAttribute('aria-expanded') === 'true'; });
    button.addEventListener('click', () => { if (!closing) showWordNote(button, [item]); closing = false; });
    return button;
  }
  // Built once per question, so that a repaint never replaces the Listen button of audio that is playing.
  function build(current) {
    const { version, locale } = shown, question = current?.text || '', translation = current?.translation || '', words = current?.words || [], sample = current?.sample || '';
    const explaining = explanationLanguage(state, locale);
    const targetQuestion = Boolean(question) && (Boolean(translation) || baseLanguage(locale) === explaining);
    const heading = $('story-question-text');
    heading.lang = targetQuestion ? locale : '';
    if (targetQuestion && locale.startsWith('ja') && current?.questionSegments) { heading.replaceChildren(); appendText(heading, question, current.questionSegments, {}, locale); }
    else { heading.replaceChildren(); heading.textContent = question; }
    $('story-question-text-listen').replaceChildren(...(targetQuestion ? [createInlineListenButton(question, locale)] : []));
    $('story-question-translation').textContent = translation;
    $('story-question-words').replaceChildren(...words.map(wordButton));
    $('story-question-passages').replaceChildren(...answerPassages(version.story, current?.answer || []).map(range => textNode(version.story, version.storySegments, range, locale)));
    $('story-question-sample-text').replaceChildren(...(sample ? [textNode(sample, current.sampleSegments, { ranges: wordRanges(sample, words) }, locale)] : []));
    $('story-question-listen').replaceChildren(...(sample ? [createInlineListenButton(sample, locale)] : []));
  }
  const VERDICT_LABELS = { right: () => t('Fits the story'), partly: () => t('Partly right'), wrong: () => t('Not what the story says') };
  function paintFeedback(check, stale) {
    $('story-question-feedback').hidden = !check;
    $('story-question-stale').hidden = !check || !stale;
    if (!check) return;
    const { locale } = shown;
    $('story-question-verdict').dataset.verdict = check.verdict;
    $('story-question-verdict').textContent = VERDICT_LABELS[check.verdict]();
    $('story-question-remark').lang = explanationLanguage(state, locale);
    $('story-question-remark').textContent = check.remark;
    $('story-question-fixes').hidden = !check.fixes.length;
    $('story-question-fixes').replaceChildren(...check.fixes.map(({ quote, fix, why }) => {
      const item = document.createElement('li'), change = document.createElement('p'), before = document.createElement('s'), after = document.createElement('b');
      before.lang = after.lang = locale; before.textContent = quote; after.textContent = fix;
      change.append(before, document.createTextNode(' → '), after); item.append(change);
      if (why) { const reason = document.createElement('small'); reason.lang = explanationLanguage(state, locale); reason.textContent = why; item.append(reason); }
      return item;
    }));
  }
  function paint() {
    const current = shown ? questions()[at] : null, question = current?.text || '', hasTranslation = Boolean(current?.translation);
    const busy = Boolean(shown) && writing?.id === shown.version.id, helping = busy && Boolean(writing.help || writing.check), failure = shown && failed?.id === shown.version.id ? failed.text : '';
    const typed = $('story-question-answer').value.trim(), check = shown && question ? checks.get(draftKey()) : null, stale = Boolean(check) && check.answer !== typed;
    const key = shown ? JSON.stringify([shown.version.id, shown.locale, current, Boolean(shown.version.storySegments)]) : '';
    if (shown && key !== painted) { painted = key; build(current); }
    $('story-question-open').hidden = !shown;
    $('story-question-open').setAttribute('aria-expanded', String(Boolean(shown) && open));
    $('story-question').hidden = !shown || !open;
    $('story-question').setAttribute('aria-busy', String(busy));
    $('story-question-body').hidden = !question || (busy && !helping);
    $('story-question-translate').hidden = !hasTranslation;
    $('story-question-translate').setAttribute('aria-expanded', String(hasTranslation && translating));
    $('story-question-translate-label').textContent = translating ? t('Hide translation') : t('Show translation');
    $('story-question-translation').hidden = !translating || !hasTranslation;
    $('story-question-tip').hidden = $('story-question-words').hidden = !current?.words.length;
    $('story-question-nav').hidden = questions().length < 2;
    $('story-question-count').textContent = t('Question {n} of {total}', { n: at + 1, total: questions().length });
    $('story-question-previous').disabled = at < 1; $('story-question-next').disabled = at + 1 >= questions().length;
    $('story-question-help').hidden = busy && Boolean(writing.help); $('story-question-hint').setAttribute('aria-expanded', String(hinting));
    $('story-question-passage').hidden = !hinting || !current?.answer.length;
    $('story-question-result').hidden = !sampling || !current?.sample;
    paintFeedback(sampling && current?.sample ? check : null, stale);
    // Check is needed only while something is left to show: the sample, or feedback on what is typed now.
    $('story-question-check').hidden = busy || !question || (typed ? Boolean(check) && !stale : sampling && Boolean(current?.sample));
    $('story-question-check').textContent = !typed ? t('Show sample answer') : check ? t('Check again') : t('Check my answer');
    $('story-question-progress').hidden = !busy;
    $('story-question-status').textContent = writing?.check ? t('Checking your answer…') : helping ? t('Writing the hint and sample answer…') : busy ? t('Writing a question…') : '';
    $('story-question-error').hidden = !failure || busy; $('story-question-error').textContent = failure;
    $('story-question-more').hidden = busy;
    $('story-question-enable').hidden = busy || !failure || !failed.enable;
    $('story-question-more').textContent = failure && !failed.check ? t('Retry') : question ? t('Another question') : t('Write a question');
  }
  function showQuestion(index) {
    at = index; failed = null; translating = hinting = false; leavePassage();
    $('story-question-answer').value = drafts.get(draftKey()) || ''; sampling = checks.has(draftKey()); paint();
  }
  // Repainted with the chapter, also when its notes arrive: an open card and what is open in it stay.
  function renderStoryQuestion(version, locale) {
    if (!version?.story) { shown = null; leavePassage(); paint(); return; }
    const another = shown?.version.id !== version.id;
    shown = { version, locale };
    $('story-question-answer').lang = locale;
    if (another) { open = false; showQuestion(0); } else { leavePassage(); paint(); }
  }
  // Show in text: the passages are marked in the story until the learner goes back to the question.
  const highlights = () => typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight === 'function' ? CSS.highlights : null;
  const behavior = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  function leavePassage() { highlights()?.delete('question-answer'); $('story-question-return').hidden = true; }
  function showPassage() {
    const root = $('reader-story'), { story } = shown.version;
    const ranges = answerPassages(story, questions()[at]?.answer || []).map(({ start, end }) => canonicalRange(root, start, start + story.slice(start, end).trimEnd().length)).filter(Boolean);
    if (!ranges.length) return;
    highlights()?.set('question-answer', new Highlight(...ranges));
    $('story-question-return').hidden = false;
    const panel = readerPanel(), box = panel.getBoundingClientRect();
    panel.scrollTo({ top: panel.scrollTop + ranges[0].getBoundingClientRect().top - box.top - box.height * .35, behavior: behavior() });
    $('story-question-back').focus({ preventScroll: true });
  }
  // Scrolls only as far as needed to show the whole card, and never so far that the navigation row covers its question.
  // Focus goes to the question, not the text field, so that no keyboard covers it.
  const NAVIGATION_ROW = 90;
  function reveal() {
    $(questions()[at] ? 'story-question-text' : 'story-question').focus({ preventScroll: true });
    const panel = readerPanel(), view = panel.getBoundingClientRect(), card = $('story-question').getBoundingClientRect();
    const move = Math.min(Math.max(0, card.bottom + 12 - view.bottom), card.top - view.top - NAVIGATION_ROW);
    if (move) panel.scrollTo({ top: panel.scrollTop + move, behavior: behavior() });
  }

  // Shows the result below Check: as much of it as fits, with focus on it rather than the text field.
  function revealResult() {
    const result = $('story-question-result'); result.focus({ preventScroll: true });
    const panel = readerPanel(), view = panel.getBoundingClientRect(), box = result.getBoundingClientRect();
    const move = Math.min(Math.max(0, box.bottom + 12 - view.bottom), box.top - view.top - NAVIGATION_ROW);
    if (move > 0) panel.scrollTo({ top: panel.scrollTop + move, behavior: behavior() });
  }

  // The chapter the card shows, or null while something is in the way that Check yourself cannot run next to; the card
  // then says what it is. Like Define, it may run next to Explain and to a running generation (alongside).
  async function requestContext(attempt = {}) {
    const story = readerStory(), chapterId = activeChapter().id, versionId = activeVersion().id;
    const version = normalizeChapters(story).find(item => item.id === chapterId)?.versions.find(item => item.id === versionId);
    if (!version) return null;
    if (runtime.backgroundRun) await stopBackgroundContext();
    const { blocked, alongside, reason } = helpAccess(state, runtime, 'question');
    if (blocked) { failed = { id: versionId, ...attempt, blocked: true, enable: reason === 'setting', waits: !['unfinished', 'storage'].includes(reason), text: helpBlockedMessage(reason) }; paint(); if (reason === 'unfinished') failed.shown = showBlockingRecovery(); return null; }
    const locale = resolveLocale(story.language);
    return { story, chapterId, versionId, version, alongside, locale, explaining: explanationLanguage(state, locale), levelDescription: guideFor?.(story.language, story.difficulty) || '',
      ranges: sentenceRanges(version.story, locale).filter(([from, to]) => version.story.slice(from, to).trim()), sameView: () => state.readerId === story.id && activeVersion().id === versionId };
  }

  // Writes a new question or, with `help` ({question, row}), the words, hint and sample answer of a saved one that has none.
  // True once it is saved.
  async function writeQuestion(help = null) {
    const context = await requestContext({ help });
    if (!context) return false;
    const { story, chapterId, versionId, version, alongside } = context;
    const quiet = () => alongside || otherLaneRunning(state, 'question');
    const config = { ...lightTaskConfig(state, 'notes'), alongside: true };
    const { sameView, locale, explaining, ranges, levelDescription } = context;
    let done = false;
    const freeLane = takeLane(state, 'question');
    try {
      try { persistReaderStory(story); await releaseSavedInference(); }
      catch (error) { toast(error.message, { error: true }); renderPendingReaderResult(); return false; }
      writing = { id: versionId, help }; failed = null; paint(); renderReaderGeneration();
      try {
        const asked = savedQuestions(version).map(item => item.text);
        const input = { language: LANGUAGES[languageKey(story.language)] || languageName(story.language), languageCode: locale, difficulty: story.difficulty, ...(levelDescription ? { levelDescription } : {}), chapter: { title: version.title || story.title, sentences: numbered(version.story, ranges) }, noted: list(version.glossary).slice(0, MAX_NOTED).map(({ word, meaning }) => ({ word, meaning })), ...(help ? { question: help.question } : { asked }) };
        const question = decodeQuestion(await readerAi('question', input, questionInstructions(locale, explaining, story.difficulty), $('story-question-progress'), config), { asked: help ? [] : asked, sentences: ranges, locale, notes: list(version.glossary), explaining, requireTranslation: !help });
        if (help) question.text = help.question;
        const item = { ...question, createdAt: new Date().toISOString(), providerId: config.providerId, model: config.model, promptVersion: PROMPT_VERSION };
        let target = version;
        state.pendingReaderResult = { story, saved: false, alongsideNotes: quiet(), preview: [question.text, question.sample].join('\n\n'), readerLocation: { chapterId, versionId, helpId: '' }, apply() {
          // Found again: a generation saving meanwhile (Examples, rebuilt notes) replaces the story's chapter objects.
          target = normalizeChapters(story).find(entry => entry.id === chapterId)?.versions.find(entry => entry.id === versionId) || version;
          const undoActivity = markStoryActivity(story), before = target.questions;
          const saved = list(before), same = help ? saved.findIndex(entry => string(entry?.text, MAX_QUESTION) === help.question) : -1;
          // The help of a plan's question puts that question first, where it was.
          target.questions = same >= 0 ? saved.with(same, item) : help ? [item, ...saved] : [...saved, item];
          return () => { if (before === undefined) delete target.questions; else target.questions = before; undoActivity(); };
        } };
        try { await savePendingReaderResult(); }
        catch { if (sameView()) renderPendingReaderResult(); return false; }
        writing = null; done = true;
        if (sameView()) {
          shown = { ...shown, version: target };
          if (help?.row === 'hint') { hinting = true; paint(); if (open) reveal(); $('story-question-hint').focus({ preventScroll: true }); }
          else if (help) { sampling = true; paint(); if (open) revealResult(); }
          else { showQuestion(questions().length - 1); if (open) reveal(); }
        }
      } catch (error) {
        const cancelled = error.message === 'Request cancelled.' || error.code === 'generation_cancelled';
        if (!error.released) try { await releaseInvalidReaderResponse(); } catch { /* the next request releases it first */ }
        if (sameView() && open) $('story-question').focus({ preventScroll: true }); // its Cancel button goes away
        if (!cancelled) { failed = { id: versionId, help }; keepText(failed, 'question', error); }
      }
    } finally { writing = null; freeLane(); paint(); renderReaderGeneration(); }
    return done;
  }

  // Feedback on the typed answer. It is shown, never saved: the finished request is released as soon as it is decoded.
  async function checkAnswer(answer) {
    const current = questions()[at], key = draftKey(), context = await requestContext({ check: true });
    if (!context || !current?.sample) return;
    const { story, versionId, locale, explaining, ranges, levelDescription, sameView } = context;
    const config = { ...lightTaskConfig(state, 'explanations'), alongside: true };
    const freeLane = takeLane(state, 'question');
    try {
      try { persistReaderStory(story); await releaseSavedInference(); }
      catch (error) { toast(error.message, { error: true }); renderPendingReaderResult(); return; }
      writing = { id: versionId, check: true }; failed = null; paint(); renderReaderGeneration();
      try {
        const answerSentences = ranges.map(([start], index) => current.answer.some(range => range.start === start) ? index + 1 : 0).filter(Boolean);
        const input = { language: LANGUAGES[languageKey(story.language)] || languageName(story.language), languageCode: locale, difficulty: story.difficulty, ...(levelDescription ? { levelDescription } : {}), chapter: { title: context.version.title || story.title, sentences: numbered(context.version.story, ranges) }, question: current.text, answerSentences, sample: current.sample, answer };
        const feedback = decodeCheck(await readerAi('check', input, checkInstructions(locale, explaining, story.difficulty), $('story-question-progress'), config), answer, explaining);
        checks.set(key, { answer, ...feedback });
        try { await releaseInvalidReaderResponse(); } catch { /* the next request releases it first */ }
        writing = null;
        if (sameView() && draftKey() === key) { sampling = true; paint(); if (open) revealResult(); }
      } catch (error) {
        const cancelled = error.message === 'Request cancelled.' || error.code === 'generation_cancelled';
        if (!error.released) try { await releaseInvalidReaderResponse(); } catch { /* the next request releases it first */ }
        if (sameView() && open) $('story-question').focus({ preventScroll: true });
        if (!cancelled) { failed = { id: versionId, check: true }; keepText(failed, 'check', error); }
      }
    } finally { writing = null; freeLane(); paint(); renderReaderGeneration(); }
  }

  $('story-question-open').addEventListener('click', () => {
    if (!shown) return;
    open = !open; if (!open && (questions().length || failed?.blocked)) failed = null;
    paint();
    if (!open) return;
    reveal();
    if (!questions().length && !writing && !failed) return writeQuestion();
  });
  // Tries the refused step again: a refused answer check checks the typed answer instead of writing a new question.
  async function retry() {
    const refused = Boolean(failed?.blocked);
    if (failed?.check || failed?.help?.row === 'sample') { failed = null; paint(); await runCheck(); }
    else await writeQuestion(failed?.help);
    // Refused again: the card looks the same, so say that the tap was noticed.
    if (refused && failed?.blocked && !failed.shown) toast(failed.waits ? t('Another AI request is still running. Wait for it to finish.') : failed.text);
  }
  $('story-question-more').addEventListener('click', () => {
    if (!shown || writing) return;
    return failed && !failed.check ? retry() : writeQuestion();
  });
  $('story-question-enable').addEventListener('click', () => {
    if (!shown || writing) return;
    enableConcurrentRequests();
    return retry();
  });
  for (const [id, step] of [['previous', -1], ['next', 1]]) $(`story-question-${id}`).addEventListener('click', () => { if (shown && !writing && questions()[at + step]) { showQuestion(at + step); reveal(); } });
  $('story-question-answer').addEventListener('input', () => { if (!shown) return; drafts.set(draftKey(), $('story-question-answer').value); if (failed?.check) failed = null; paint(); });
  $('story-question-hint').addEventListener('click', () => {
    if (!shown || writing) return;
    const current = questions()[at];
    if (!current?.sample) return writeQuestion({ question: current.text, row: 'hint' });
    hinting = !hinting; paint();
  });
  // With nothing typed (an answer said aloud), Check only shows the sample answer and asks the AI nothing.
  async function runCheck() {
    if (!shown || writing) return;
    const current = questions()[at], answer = $('story-question-answer').value.trim();
    if (!current) return;
    if (!current.sample && !await writeQuestion({ question: current.text, row: 'sample' })) return;
    if (!answer) { sampling = true; paint(); revealResult(); return; }
    return checkAnswer(answer);
  }
  $('story-question-check').addEventListener('click', runCheck);
  $('story-question-translate').addEventListener('click', () => { if (!shown || !questions()[at]?.translation) return; translating = !translating; paint(); });
  $('story-question-show').addEventListener('click', () => { if (shown) showPassage(); });
  $('story-question-back').addEventListener('click', () => { leavePassage(); reveal(); });
  return { renderStoryQuestion };
}
