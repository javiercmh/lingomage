// Profile → revisit cards (PED-009): the help under a card that was not remembered. It shows the sentence the word was
// looked up in, with a way back to that place in the story, and asks on request for an
// explanation or examples of the word there. Answers are saved with the word in data/learning-signals.json, so each is requested once.
import { explanationField, explanationLanguage, t } from '../core/i18n.js';
import { PROMPT_VERSION, READING_INSTRUCTIONS, helpInstructions } from '../generation/prompts.js';
import { attachReadings, parseContent, readingPlan, validateExamples } from '../generation/learning-validation.js';
import { failureInfo, recoverySummary } from '../generation/generation-errors.js';
import { lightTaskConfig } from '../core/light-model.js';
import { baseLanguage, languageKey, languageName, resolveLocale, selectedLocale } from '../core/locales.js';
import { exampleHighlightRange, renderDetailText, renderHighlightedText } from '../reader/help-context.js';
import { stripRussianStress, withRussianStress } from '../reader/reader-text.js';

// Where `form` stands in `text`, as a whole word where the script separates words.
export function findForm(text, form, language) {
  const fold = value => baseLanguage(language) === 'ru' ? stripRussianStress(value) : value;
  const wanted = fold(String(form || '')).trim();
  if (!wanted) return null;
  const escaped = wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = baseLanguage(language) === 'ja' ? escaped : `(?<![\\p{L}\\p{M}])${escaped}(?![\\p{L}\\p{M}])`;
  const found = new RegExp(pattern, 'iu').exec(text);
  return found ? [found.index, found.index + found[0].length] : null;
}

// The saved sentence of a looked-up word, and the story place it came from when a saved story still holds it: the
// chapter version saved with the lookup, else (older records) the first one with that sentence. The chapter's note
// gives the forms to mark.
export function lookupPlace(entry, language, stories, normalizeChapters) {
  const meant = entry.meanings?.find(item => item.text === entry.meaning)?.sentence;
  const sentences = [...new Set([meant, ...(entry.contexts || []).map(item => item.sentence), ...(entry.meanings || []).map(item => item.sentence)].filter(Boolean))];
  const fold = value => baseLanguage(language) === 'ru' ? stripRussianStress(value) : value;
  const mark = (sentence, forms) => [entry.word, ...forms].map(form => findForm(sentence, form, language)).find(Boolean) || null;
  const versions = stories.filter(story => languageKey(story.language) === language)
    .flatMap(story => normalizeChapters(story).flatMap(chapter => chapter.versions.map(version => ({ story, chapter, version }))));
  const saved = [...(entry.meanings || []), ...(entry.contexts || [])];
  const at = (sentence, { story, chapter, version }) => {
    const offset = String(version.story || '').indexOf(sentence);
    if (offset < 0) return null;
    const forms = (version.glossary || []).filter(note => fold(String(note.word || '')).toLocaleLowerCase() === fold(entry.word).toLocaleLowerCase()).flatMap(note => note.forms || []);
    return { sentence, range: mark(sentence, forms), story, chapter, version, offset };
  };
  for (const sentence of sentences) {
    for (const { where } of saved.filter(item => item.sentence === sentence && item.where)) {
      const found = versions.find(item => `${item.story.id}/${item.version.id}` === where);
      const place = found && at(sentence, found);
      if (place) return place;
    }
  }
  for (const sentence of sentences) {
    for (const item of versions) {
      const place = at(sentence, item);
      if (place) return place;
    }
  }
  return sentences.length ? { sentence: sentences[0], range: mark(sentences[0], []) } : null;
}

function stressedForm(form, word, glossary = []) {
  const same = (a, b) => stripRussianStress(String(a || '')).toLocaleLowerCase() === stripRussianStress(b).toLocaleLowerCase();
  for (const note of glossary.filter(item => same(item.word, word))) {
    const saved = Object.entries(note.formStress || {}).find(([key]) => same(key, form))?.[1] || (same(note.word, form) ? note.stress : null);
    if (saved?.length) return withRussianStress(stripRussianStress(form), saved);
  }
  return '';
}

// The sentence a revisit card asks about: the one the shown meaning was saved with, with the word marked in it. Null
// when it was not saved, when the word's form cannot be found in it, or when the word is the whole sentence.
export function cardSentence(entry, language, stories, normalizeChapters) {
  const meaning = entry.meanings?.find(item => item.text === entry.meaning);
  if (!meaning?.sentence) return null;
  const place = lookupPlace({ word: entry.word, meaning: entry.meaning, meanings: [meaning] }, language, stories, normalizeChapters);
  const range = place.range || findForm(place.sentence, meaning.ruby?.map(part => part.text).join(''), language);
  if (!range || !/[\p{L}\p{N}]/u.test(place.sentence.slice(0, range[0]) + place.sentence.slice(range[1]))) return null;
  const { story, version, offset = 0 } = place;
  // Russian: the marked form with its stress, from the chapter's note, for the answer side.
  const form = place.sentence.slice(...range), stressed = baseLanguage(language) === 'ru' ? stressedForm(form, entry.word, version?.glossary) : '';
  return { text: place.sentence, range, title: story?.title || '', ...(stressed ? { stressed } : {}), ...(version ? { source: version.story, segments: version.storySegments, offset } : {}) };
}

// The part of a chapter shown around a sentence: a short sentence before it and some of what follows.
export function excerptBounds(text, start, end) {
  const before = text.slice(0, start).match(/[^.!?。！？\n]+[.!?。！？]+[\s»”」』"']*$/u)?.[0] || '';
  const to = Math.min(text.length, end + 160), splits = to < text.length && /[\uD800-\uDBFF]/u.test(text[to - 1]);
  return [before.length <= 80 ? start - before.length : start, splits ? to + 1 : to];
}

export function createWordHelp({
  createHelpLoading, createInlineListenButton, decodeHelp, ensureStoryPaths, guideFor, LANGUAGES, normalizeChapters, openStory,
  profileSnapshot, readerAi, releaseInvalidReaderResponse, releaseSavedInference, runtime, signals, state,
  stopBackgroundContext
}) {
  const element = (tag, className, value) => Object.assign(document.createElement(tag), { className, textContent: value ?? '' });
  const running = new Map(), failures = new Map(); // language, word and kind → loading panel / message
  const BUSY = 'Another AI request is still running. Wait for it to finish.';
  const localeOf = (language, place) => resolveLocale(place?.story?.language || selectedLocale(language, state.languageLocales) || language);

  // A saved answer is used while it still fits: the same meaning and the same explanation language.
  function saved(entry, language, kind, locale) {
    const value = signals.help(language, entry.word)?.[kind];
    if (!value || value.meaning !== entry.meaning || (value.explanationLanguage || 'en') !== explanationLanguage(state, locale)) return null;
    return (kind === 'examples' ? Array.isArray(value.list) : typeof value.text === 'string') ? value : null;
  }

  // The passage is the word where it stands; a form that is not found is explained beside the word itself.
  function helpInput(entry, language, place, locale, action) {
    const sentence = place?.sentence || '';
    const sourceText = place?.range ? sentence : sentence ? `${entry.word}\n${sentence}` : entry.word;
    const [start, end] = place?.range || [0, entry.word.length];
    const level = state.standardizedLevels?.[language] || 'beginner';
    const difficulty = action === 'examples' && place?.version?.difficulty || place?.story?.difficulty || level, levelDescription = action === 'examples' && guideFor?.(language, difficulty);
    return {
      action, language: LANGUAGES[language] || languageName(locale), languageCode: locale, difficulty, ...(levelDescription ? { levelDescription } : {}),
      sourceText, start, end, passage: sourceText.slice(start, end),
      profile: place?.story ? profileSnapshot(place.story) : { language: locale, readingStartingPoint: level, languageExpectations: state.languageExpectations?.[language] || '' },
      previousExplanation: JSON.stringify({ explanation: entry.meaning, followUps: [] })
    };
  }

  async function ask(entry, language, kind, place, key) {
    const locale = localeOf(language, place), explaining = explanationLanguage(state, locale);
    const action = kind === 'explanation' ? 'detail' : 'examples';
    const note = t('It will be saved with this word.');
    const loading = createHelpLoading(kind === 'examples' ? 'examples' : 'initial', '', {
      title: kind === 'examples' ? t('Generating examples…') : t('Preparing an explanation…'), note });
    running.set(key, loading); failures.delete(key);
    try {
      if (runtime.backgroundRun) await stopBackgroundContext();
      if (state.checkpointBlocked || runtime.pipeline?.busy || state.readerHelpBusy || state.readerEditBusy || state.requestId) throw new Error(BUSY);
      state.readerHelpBusy = true;
      try {
        await releaseSavedInference();
        const config = lightTaskConfig(state, kind === 'examples' ? 'examples' : 'explanations');
        const raw = await readerAi(kind === 'examples' ? 'examples' : 'explain', helpInput(entry, language, place, locale, action), helpInstructions(action, locale, explaining), loading, config);
        const value = { meaning: entry.meaning, ...explanationField(state, locale), providerId: config.providerId, model: config.model, promptVersion: PROMPT_VERSION, createdAt: new Date().toISOString() };
        try {
          if (kind === 'explanation') value.text = decodeHelp(raw, 'detail', explaining).explanation;
          else value.list = validateExamples(parseContent(raw), locale, { requireHighlight: true, explaining }).examples;
        } catch { throw new Error('The AI response was incomplete or invalid.'); }
        // Saved before the request is released; after a failed write it stays pending and in memory.
        if (signals.saveHelp(language, entry.word, kind, value)) await releaseInvalidReaderResponse();
        if (kind === 'examples' && baseLanguage(locale) === 'ja') await addReadings(entry, language, value, loading, config);
      } finally { state.readerHelpBusy = false; }
    } catch (error) {
      try { await releaseInvalidReaderResponse(); } catch { /* the next request releases it first */ }
      if (error.message.startsWith('Another AI request')) failures.set(key, t(BUSY));
      else if (error.message !== 'Request cancelled.') failures.set(key, recoverySummary({ kind: action, error: error.message, failure: failureInfo(error, action) }));
    } finally { running.delete(key); }
  }

  // Japanese examples get their kanji readings from a second request; without them they stay as they are.
  async function addReadings(entry, language, value, loading, config) {
    try {
      await releaseSavedInference();
      const content = { examples: value.list }, plan = readingPlan(content, 'examples');
      if (!plan.spans.length) return;
      const raw = await readerAi('examples', { kind: 'readings', languageCode: 'ja', spans: plan.spans }, READING_INSTRUCTIONS, loading, config);
      const list = attachReadings(content, plan, parseContent(raw), 'examples').examples;
      if (signals.saveHelp(language, entry.word, 'examples', { ...value, list })) await releaseInvalidReaderResponse();
    } catch (error) {
      console.error('Could not add readings to examples', error);
      try { await releaseInvalidReaderResponse(); } catch { /* the next request releases it first */ }
    }
  }

  function readFrom(place) {
    const { story, chapter, version, offset, range } = place;
    ensureStoryPaths(story);
    const holds = path => path.entries.some(item => item.chapterId === chapter.id && item.versionId === version.id);
    const path = story.paths.find(item => item.id === story.activePathId && holds(item)) || story.paths.find(holds);
    if (path) {
      story.activePathId = path.id;
      state.readerPositions[`${story.id}:${path.id}`] = { chapterId: chapter.id, versionId: version.id, textOffset: offset + (range?.[0] || 0), scrollTop: 0 };
    }
    openStory(story);
  }

  // Where the story is still saved, the sentence is shown as a piece of its page: the sentence before it and the text
  // that follows, muted, with the way to read on over its end. Its words can be selected, so only the button opens the story.
  function storyPanel(body, entry, language, place) {
    const [start, end] = place.range || [0, 0], lang = localeOf(language, place);
    if (!place.story) {
      const quote = element('blockquote', 'help-quote help-text-selectable'); quote.lang = lang;
      renderHighlightedText(quote, place.sentence, null, start, end);
      body.append(quote); return;
    }
    const { story, chapter, version, offset } = place, text = version.story, close = offset + place.sentence.length;
    const chapters = normalizeChapters(story), number = chapters.indexOf(chapters.find(item => item.id === chapter.id)) + 1;
    const [from, to] = excerptBounds(text, offset, close);
    const page = element('div', 'word-help-page'), passage = element('p', 'word-help-passage help-text-selectable'); passage.lang = lang;
    const piece = (className, left, right, mark = [0, 0]) => {
      if (right <= left) return;
      const span = element('span', className);
      // From the chapter itself, so Japanese keeps its readings.
      renderHighlightedText(span, text, version.storySegments, mark[0], mark[1], left, right, { hideFurigana: !state.furigana });
      passage.append(span);
    };
    piece('word-help-around', from, offset);
    piece('word-help-sentence', offset, close, [offset + start, offset + end]);
    piece('word-help-around', close, to);
    const read = element('button', 'word-help-read'); read.type = 'button';
    read.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6c-2-1.5-5-2-8-1v13c3-1 6-.5 8 1 2-1.5 5-2 8-1V5c-3-1-6-.5-8 1zM12 6v13"/></svg>';
    read.append(element('span', '', t('Read from here')));
    const foot = element('div', to - close > 40 ? 'word-help-foot is-over' : 'word-help-foot'); foot.append(read);
    page.append(element('p', 'word-help-where', `${story.title} · ${t('Chapter {n}', { n: number })}`), passage, foot);
    read.addEventListener('click', () => readFrom(place));
    body.append(page);
  }

  function savedPanel(body, entry, language, kind, value, locale) {
    const explaining = explanationLanguage(state, locale);
    if (kind === 'explanation') {
      const text = element('div', 'word-help-text help-text-selectable'); text.lang = explaining;
      renderDetailText(text, value.text); body.append(text); return;
    }
    const list = element('ol', 'word-help-examples');
    for (const example of value.list) {
      const row = document.createElement('li'), line = element('div', 'help-example-line');
      const sentence = element('p', 'help-example-sentence story-text help-text-selectable'); sentence.lang = locale;
      const [start, end] = exampleHighlightRange(example, entry.word);
      renderHighlightedText(sentence, example.sentence, example.segments, start, end, 0, example.sentence.length, { hideFurigana: !state.furigana });
      const translation = element('p', 'help-context-translation help-text-selectable', example.translation); translation.lang = explaining;
      line.append(sentence, createInlineListenButton(example.sentence, locale));
      row.append(line, translation); list.append(row);
    }
    body.append(list);
  }

  // The tabs under a card. The sentence is shown at once; the others ask only when first opened.
  function panel({ language, word }) {
    const entry = signals.ranked(language).find(item => item.word === word);
    const root = element('div', 'word-help');
    if (!entry) return root;
    const place = lookupPlace(entry, language, state.stories, normalizeChapters);
    const tabs = element('div', 'word-help-tabs'), body = element('div', 'word-help-body');
    body.setAttribute('aria-live', 'polite');
    let current = place ? 'story' : '';
    const buttons = [...(place ? [['story', t('In the story')]] : []), ['examples', t('Examples')], ['explanation', t('Explain')]].map(([kind, label]) => {
      const button = element('button', 'word-help-tab', label); button.type = 'button'; button.dataset.help = kind;
      button.addEventListener('click', () => { current = kind; failures.delete(keyFor(kind)); paint(kind); });
      tabs.append(button); return button;
    });
    const keyFor = kind => `${language}\u0000${entry.word}\u0000${kind}`;
    // A saved answer, the running request, or (when `wanted`) a new one; otherwise a button that asks.
    function answer(kind, wanted) {
      const key = keyFor(kind), locale = localeOf(language, place), value = saved(entry, language, kind, locale);
      if (running.has(key)) return body.append(running.get(key));
      if (value) return savedPanel(body, entry, language, kind, value, locale);
      if (wanted && !failures.has(key)) {
        const done = ask(entry, language, kind, place, key).then(() => { if (current === kind) paint(); });
        root.done = done;
        if (running.has(key)) body.append(running.get(key));
        return;
      }
      const button = element('button', 'small-btn word-help-action', t('Retry')); button.type = 'button';
      button.addEventListener('click', () => { failures.delete(key); paint(kind); });
      if (failures.has(key)) body.append(element('p', 'helper', failures.get(key)));
      body.append(button);
    }
    // `asked` names what the learner has just asked for.
    function paint(asked = '') {
      for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.help === current));
      body.textContent = '';
      if (current === 'story') return storyPanel(body, entry, language, place);
      const kind = current;
      if (kind) answer(kind, asked === kind);
    }
    root.append(tabs, body); paint();
    return root;
  }
  return { panel, sentence: (entry, language) => cardSentence(entry, language, state.stories, normalizeChapters) };
}
