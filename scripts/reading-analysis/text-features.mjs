// Text features for reading-time analysis (development only; not packaged). Computed from saved chapter
// text at analysis time, never stored, so a formula can change and be recomputed. Evidence and limits:
// docs/research/reading-time-difficulty.md. No dependencies: words and sentences come from Intl.Segmenter.
//
// Adapted Flesch formulas, checked on 2026-12-06 (docs/research/reading-time-difficulty.md#adapted-flesch-formulas).
// None of the original publications was accessible, so every constant rests on secondary sources:
//   'secondary': independent secondary sources agree on the constants.
//   'disputed':  the widely used form departs from the original definition (Spanish, see below).
// asl = words per sentence, asw = syllables per word. Analyses should rely on wordsPerSentence and
// syllablesPerWord, which every formula only combines linearly.
export const FLESCH = {
  // Amstad (1978, Zurich dissertation), via Sprachspiegel (2015) and German readability guides.
  de: {name: 'Flesch-Amstad', status: 'secondary', score: (asl, asw) => 180 - asl - 58.5 * asw},
  // Fernández Huerta (1959) defined L = 206.84 - 0.60 P - 1.02 F with P syllables and F *sentences* per 100
  // words (Ríos Hernández 2009; Law 2011). The common per-word form used here reads F as words per sentence,
  // which keeps longer sentences harder but is not the original; the original per word is
  // 206.84 - 60 asw - 102 / asl, where longer sentences raise the score.
  es: {name: 'Fernández-Huerta (common form)', status: 'disputed', score: (asl, asw) => 206.84 - 60 * asw - 1.02 * asl},
  // Oborneva (2006), via Kupriyanov, Solnyshkina & Lekhnitskaya (2023), who note it was built on fiction
  // and overrates the readability of other text types.
  ru: {name: 'Oborneva', status: 'secondary', score: (asl, asw) => 206.835 - 1.3 * asl - 60.1 * asw}
};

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
// final y after a vowel. German: runs of vowel letters (diphthongs and long vowels count once; hiatus such
// as "Theater" is undercounted).
const RU_VOWELS = /[аеёиоуыэюя]/giu;
const ES_STRONG = new Set([...'aeoáéóíú']), ES_VOWEL = new Set([...'aeiouáéíóúü']);
export function syllables(word, language) {
  const w = word.toLocaleLowerCase(language);
  if (language === 'ru') return (w.match(RU_VOWELS) || []).length;
  if (language === 'es') {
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

// Features of one text span. `segments` (Japanese only) are its {text, reading} annotations.
export function textFeatures(text, language, {segments = null} = {}) {
  const lang = String(language || '').slice(0, 2), list = words(text, language), sentences = sentenceCount(text, language);
  const characters = list.reduce((sum, word) => sum + letters(word), 0);
  const features = {
    words: list.length, characters, sentences,
    wordsPerSentence: round(list.length / sentences), charactersPerWord: round(characters / list.length)
  };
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
  if (FLESCH[lang]) {
    const total = list.reduce((sum, word) => sum + syllables(word, lang), 0);
    const asl = list.length / sentences, asw = total / list.length;
    Object.assign(features, {
      syllables: total, syllablesPerWord: round(asw),
      flesch: {name: FLESCH[lang].name, status: FLESCH[lang].status, score: round(FLESCH[lang].score(asl, asw), 1)}
    });
  }
  return features;
}
