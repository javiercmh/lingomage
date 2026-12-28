// Text features for reading-time analysis. Pure and dependency-free, so the app can compute them on the
// device and scripts/reading-analysis can compute them on a computer from the same code. Computed from
// saved chapter text at analysis time and never stored, so a feature can change and be recomputed.
// Evidence and limits: docs/research/reading-time-difficulty.md.
//
// No Flesch score: its adaptations fix weights fitted on other readers. `overallDifficulty` (difficulty.js) is a
// simple equal-weight summary; a study of real readers should fit its own weights on the parts.
import {frequencyTokens, frequencyMeasures} from './word-frequency.js';
import {overallDifficulty} from './difficulty.js';
import {MIN_NARRATION, narratedSentences} from './level-check.js';

const segmenter = (language, granularity) => new Intl.Segmenter(language, {granularity});
export function words(text, language) {
  return [...segmenter(language, 'word').segment(String(text || ''))].filter(part => part.isWordLike).map(part => part.segment);
}
export function sentenceCount(text, language) {
  return [...segmenter(language, 'sentence').segment(String(text || ''))].filter(part => /[\p{L}\p{N}]/u.test(part.segment)).length;
}
const letters = word => (word.match(/[\p{L}\p{N}]/gu) || []).length;

// Syllables per word. Russian: one per vowel letter (exact). Spanish: vowel nuclei with diphthongs (a weak
// unaccented i/u next to another vowel joins it; two strong vowels split), silent u in que/qui/gue/gui, and
// final y after a vowel. English: vowel runs with a trailing silent e dropped (except consonant + le).
// French: runs of vowel letters, without a silent final e or es (the silent verb ending -ent cannot be told apart).
// German: runs of vowel letters (diphthongs and long vowels count once; hiatus such as "Theater" is undercounted).
const SYLLABLES = new Set(['de', 'en', 'es', 'fr', 'ru']);
const RU_VOWELS = /[аеёиоуыэюя]/giu;
const ES_STRONG = new Set([...'aeoáéóíú']), ES_VOWEL = new Set([...'aeiouáéíóúü']);
export function syllables(word, language) {
  const w = word.toLocaleLowerCase(language);
  const base = String(language || '').split('-')[0].toLowerCase();
  if (base === 'ru') return (w.match(RU_VOWELS) || []).length;
  if (base === 'es') {
    let count = 0, previous = '';
    for (let i = 0; i < w.length; i++) {
      const c = w[i];
      if (c === 'u' && (w[i - 1] === 'q' || w[i - 1] === 'g') && 'eéií'.includes(w[i + 1] || '')) { previous = ''; continue; }
      const vowel = ES_VOWEL.has(c) || (c === 'y' && i === w.length - 1 && ES_VOWEL.has(previous));
      if (!vowel) { previous = ''; continue; }
      if (!previous || (ES_STRONG.has(previous) && ES_STRONG.has(c))) count++;
      previous = c;
    }
    return Math.max(count, /\p{L}/u.test(w) ? 1 : 0);
  }
  if (base === 'en') {
    const clean = w.replace(/[^a-z]/g, '');
    if (!clean) return 0;
    const trimmed = clean.length > 2 && clean.endsWith('e') && !/[bcdfghjklmnpqrstvwxz]le$/.test(clean) ? clean.slice(0, -1) : clean;
    return Math.max((trimmed.match(/[aeiouy]+/g) || []).length, 1);
  }
  if (base === 'fr') {
    const runs = w.match(/[aeiouyàâäéèêëîïôöùûüœæ]+/g) || [];
    const silent = runs.length > 1 && /[^aeiouyàâäéèêëîïôöùûüœæ]es?$/.test(w) ? 1 : 0;
    return Math.max(runs.length - silent, /\p{L}/u.test(w) ? 1 : 0);
  }
  const runs = w.match(/[aeiouäöüy]+/g) || [];
  return Math.max(runs.length, /\p{L}/u.test(w) ? 1 : 0);
}

// Japanese: morae from the stored kana readings (storySegments), and script features after Tateisi et al.
// (1988). Small ゃゅょ/ぁぃぅぇぉ (and katakana) join the preceding kana; っ, ん and ー count as morae.
const SMALL = new Set([...'ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ']);
export function morae(kana) {
  let count = 0;
  for (const c of kana) if (/[\p{Script=Hiragana}\p{Script=Katakana}ー]/u.test(c) && !SMALL.has(c)) count++;
  return count;
}
// Spoken form of a span: each segment's reading where it has one, otherwise its text.
export function spokenText(segments) {
  return (segments || []).map(segment => segment.reading || segment.text || '').join('');
}
const scriptOf = c => /\p{Script=Han}/u.test(c) ? 'kanji' : /[\p{Script=Hiragana}]/u.test(c) ? 'hiragana'
  : /[\p{Script=Katakana}ー]/u.test(c) ? 'katakana' : /[A-Za-zＡ-Ｚａ-ｚ0-9０-９]/.test(c) ? 'latin' : null;
export function scriptRuns(text) {
  const stats = {kanji: [], hiragana: [], katakana: [], latin: []};
  let current = null, length = 0;
  const close = () => { if (current) stats[current].push(length); current = null; length = 0; };
  for (const c of String(text || '')) {
    const script = scriptOf(c);
    if (script !== current) close();
    if (script) { current = script; length++; }
  }
  close();
  const total = Object.values(stats).reduce((sum, runs) => sum + runs.length, 0);
  return Object.fromEntries(Object.entries(stats).map(([script, runs]) => [script, {
    runs: runs.length, share: total ? runs.length / total : 0, meanLength: runs.length ? runs.reduce((a, b) => a + b, 0) / runs.length : 0
  }]));
}

// Segments that fall inside [start, end) of the canonical text, clipped at the edges.
export function segmentsIn(segments, start, end) {
  const result = [];
  let offset = 0;
  for (const segment of segments || []) {
    const text = segment.text || '', from = offset, to = offset + text.length;
    offset = to;
    if (to <= start || from >= end) continue;
    if (from >= start && to <= end) result.push(segment);
    else result.push({text: text.slice(Math.max(0, start - from), Math.min(text.length, end - from))});
  }
  return result;
}

const round = (value, places = 3) => Number.isFinite(value) ? Math.round(value * 10 ** places) / 10 ** places : null;

// Features of one text span. `segments` (Japanese only) are its {text, reading} annotations; `frequency`
// is the language's parsed list (word-frequency.js). With a list, Japanese words are the list's own units
// (segmentJapanese), so words, words per sentence and morae per word use the same units as frequency.
export function textFeatures(text, language, {segments = null, frequency = null} = {}) {
  const lang = String(language || '').slice(0, 2), sentences = sentenceCount(text, language);
  const tokens = frequency ? frequencyTokens(text, lang, frequency) : null;
  const list = lang === 'ja' && tokens ? tokens.map(token => token.text) : words(text, language);
  const characters = list.reduce((sum, word) => sum + letters(word), 0);
  const features = {
    words: list.length, characters, sentences,
    wordsPerSentence: round(list.length / sentences), charactersPerWord: round(characters / list.length),
    ...(tokens ? frequencyMeasures(tokens) : {})
  };
  if (tokens) features.overallDifficulty = overallDifficulty(features, lang);
  if (lang === 'ja') {
    const glyphs = [...String(text || '')].filter(c => scriptOf(c)).length;
    const kanji = [...String(text || '')].filter(c => scriptOf(c) === 'kanji').length;
    const spoken = segments ? spokenText(segments) : null;
    const complete = spoken !== null && !/\p{Script=Han}/u.test(spoken);
    const count = complete ? morae(spoken) : null;
    Object.assign(features, {
      charactersPerSentence: round(glyphs / sentences), kanjiShare: round(glyphs ? kanji / glyphs : 0),
      morae: count, moraePerWord: count === null ? null : round(count / list.length),
      commaPeriodRatio: round((String(text).match(/、/g) || []).length / Math.max(1, (String(text).match(/。/g) || []).length)),
      scripts: scriptRuns(text)
    });
    return features;
  }
  if (SYLLABLES.has(lang)) {
    const total = list.reduce((sum, word) => sum + syllables(word, lang), 0);
    Object.assign(features, {syllables: total, syllablesPerWord: round(total / list.length)});
  }
  return features;
}

// overallDifficulty with the length of the narrated sentences only, as in the level check: lines of speech are short at
// every level, and stories hold far more of them than the graded texts that set LEVEL_LINES. Vocabulary counts all
// words. null for a text told almost only in speech.
export function narrationDifficulty(text, language, frequency) {
  const lang = String(language || '').slice(0, 2), lengths = narratedSentences(text, lang).map(sentence => frequencyTokens(sentence, lang, frequency).length).filter(Boolean);
  if (lengths.length < MIN_NARRATION) return null;
  const {windowContentZipf} = frequencyMeasures(frequencyTokens(text, lang, frequency));
  return overallDifficulty({windowContentZipf, wordsPerSentence: lengths.reduce((sum, length) => sum + length, 0) / lengths.length}, lang);
}
