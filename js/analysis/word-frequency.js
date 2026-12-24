// Word frequency from wordfreq's small lists (data/word-frequency/<language>.txt, CC BY-SA 4.0; see
// that folder's README). Pure: the caller reads the file and passes its text. Line i holds the words
// at -i centibels, so Zipf = 9 - i / 100; the small lists stop at Zipf 3 (once per million words).
//
// Words are normalized the way wordfreq stores them: NFC (NFKC for Japanese), case-folded, with
// digits counted as one shape ('2026' looks up '0000') and the typographic apostrophe as the plain one
// (I’m → i'm). JavaScript has no full case folding; the one fold that matters for these languages is German ß → ss.
//
// Japanese has no spaces and Intl.Segmenter cuts inflected verbs into pieces that match unrelated
// entries (食べました → 食 べ ま した). `segment` instead picks the most probable split under the list
// itself (each word costs its -log frequency), so tokens are the list's own MeCab/IPADIC-style units
// (食べ まし た). Text the list does not cover falls back to one token per script run.
export const ZIPF_FLOOR = 3;
export const RARE_ZIPF = 4;
export const WINDOW_TOKENS = 80;
// A beginner scene can be shorter than one stretch; from this length on the whole text counts as one.
export const MIN_WINDOW_TOKENS = 40;
export const COMMON_ZIPF = 6;

const LETTER = /[\p{L}\p{N}]/u;
// Intl.Segmenter's sentences as {segment, index}. French spaces its closing quote (« Viens ! »), so Unicode rules cut
// before it: the mark goes back to the sentence it closes.
export function sentenceParts(text, language) {
  const parts = [...new Intl.Segmenter(language, {granularity: 'sentence'}).segment(String(text || ''))].map(({segment, index}) => ({segment, index}));
  if (String(language || '').split('-')[0].toLowerCase() !== 'fr') return parts;
  for (let i = 1; i < parts.length; i++) {
    const closing = parts[i].segment.match(/^»\s*/u)?.[0];
    if (closing) { parts[i - 1].segment += closing; parts[i].segment = parts[i].segment.slice(closing.length); parts[i].index += closing.length; }
  }
  return parts.filter(part => part.segment);
}
// French writes a clipped article, pronoun or conjunction onto the next word (l’homme, j’ai, qu’il). The pattern is
// anchored, so words that merely contain an apostrophe (aujourd’hui, quelqu’un) are left whole.
export const FRENCH_ELISION = /^(?:[cdjlmnst]|qu|lorsqu|puisqu|quoiqu|jusqu)['’](?=\p{L})/iu;
export const unelided = (word, language) => String(language || '').split('-')[0].toLowerCase() === 'fr' ? String(word || '').replace(FRENCH_ELISION, '') : String(word || '');
export function normalizeWord(word, language) {
  const form = String(language || '').split('-')[0].toLowerCase() === 'ja' ? 'NFKC' : 'NFC';
  return String(word || '').normalize(form).toLocaleLowerCase(language).replace(/ß/g, 'ss').replace(/’/g, "'").replace(/\p{Nd}/gu, '0');
}

export function parseFrequencyList(text, language) {
  const zipf = new Map();
  let longest = 0;
  String(text || '').split('\n').forEach((line, index) => {
    if (!line) return;
    for (const word of line.split(' ')) if (word && !zipf.has(word)) {
      zipf.set(word, Math.round((9 - index / 100) * 100) / 100);
      longest = Math.max(longest, [...word].length);
    }
  });
  if (!zipf.size) throw new Error(`Empty word-frequency list for ${language}`);
  // Russian web/subtitle corpora in wordfreq usually write е instead of ё; fall back to the ё→е form
  // (taking the higher Zipf) so proper ё spelling is not penalized or dropped below the list floor.
  // French lists hold both cœur and coeur, and no elided forms: l’homme is looked up as homme.
  const base = String(language || '').split('-')[0].toLowerCase();
  const spellings = base === 'ru' ? key => [key, key.replace(/ё/g, 'е')]
    : base === 'fr' ? key => [key, key.replace(/œ/g, 'oe'), key.replace(/oe/g, 'œ')] : key => [key];
  const best = key => {
    const found = spellings(key).map(form => zipf.get(form)).filter(value => value !== undefined);
    return found.length ? Math.max(...found) : null;
  };
  const lookup = word => {
    const key = normalizeWord(word, language);
    return best(key) ?? (base === 'fr' && FRENCH_ELISION.test(key) ? best(unelided(key, base)) : null);
  };
  return {language, size: zipf.size, longest, lookup, zipf};
}

const scriptOf = c => /\p{Script=Han}/u.test(c) ? 'han' : /\p{Script=Hiragana}/u.test(c) ? 'hiragana'
  : /[\p{Script=Katakana}ー]/u.test(c) ? 'katakana' : LETTER.test(c) ? 'other' : null;

// Most probable split of a Japanese span. Listed words cost (9 - Zipf) per word; an unlisted run of one
// script costs UNLISTED + 1 per extra character, so a loanword missing from the list stays one token
// instead of breaking into short listed kana. Hiragana costs more per character: its long runs are mostly
// listed particles and endings (さん で は あり ませ ん か), not one unknown word. Returns [{text, zipf}] with punctuation dropped.
const UNLISTED = 7, HIRAGANA_EXTRA = 3;
export function segmentJapanese(text, list) {
  const chars = [...String(text || '').normalize('NFKC')], n = chars.length;
  const best = new Float64Array(n + 1).fill(Infinity), back = new Int32Array(n + 1), listed = new Array(n + 1).fill(false);
  best[0] = 0;
  for (let i = 0; i < n; i++) {
    if (best[i] === Infinity) continue;
    const script = scriptOf(chars[i]);
    if (!script) { if (best[i] < best[i + 1]) { best[i + 1] = best[i]; back[i + 1] = i; listed[i + 1] = false; } continue; }
    let word = '';
    for (let length = 1; length <= Math.min(list.longest, n - i); length++) {
      word += chars[i + length - 1];
      const zipf = list.zipf.get(normalizeWord(word, 'ja'));
      if (zipf !== undefined && best[i] + 9 - zipf < best[i + length]) { best[i + length] = best[i] + 9 - zipf; back[i + length] = i; listed[i + length] = true; }
    }
    // Unlisted fallback: kanji one at a time; kana, katakana and Latin as a whole same-script run.
    let end = i + 1;
    if (script !== 'han') while (end < n && scriptOf(chars[end]) === script) end++;
    for (let stop = i + 1; stop <= end; stop++) {
      const cost = best[i] + UNLISTED + (stop - i - 1) * (script === 'hiragana' ? HIRAGANA_EXTRA : 1);
      if (cost < best[stop]) { best[stop] = cost; back[stop] = i; listed[stop] = false; }
    }
  }
  const tokens = [];
  for (let j = n; j > 0; j = back[j]) {
    const piece = chars.slice(back[j], j).join('');
    if (LETTER.test(piece)) tokens.unshift({text: piece, zipf: listed[j] ? list.zipf.get(normalizeWord(piece, 'ja')) : null});
  }
  return tokens;
}

// Word tokens of a span with their Zipf values (null: not in the list, so below ZIPF_FLOOR).
// Tokens made only of digits are left out: their frequency says nothing about vocabulary.
export function frequencyTokens(text, language, list) {
  const tokens = String(language || '').split('-')[0].toLowerCase() === 'ja' ? segmentJapanese(text, list)
    : [...new Intl.Segmenter(language, {granularity: 'word'}).segment(String(text || ''))].filter(part => part.isWordLike)
      .map(part => ({text: part.segment, zipf: list.lookup(part.segment)}));
  return tokens.filter(token => /\p{L}/u.test(token.text));
}

const round = (value, places = 3) => Number.isFinite(value) ? Math.round(value * 10 ** places) / 10 ** places : null;
// Mean Zipf of the different words in each stretch of WINDOW_TOKENS tokens, averaged over every stretch.
// Counting a word once per stretch stops a repeated topic word from making an easy text look rare, and the
// fixed stretch makes texts of different lengths comparable. A shorter text is one stretch of its own, and null
// below MIN_WINDOW_TOKENS. `below` leaves out words at or above that Zipf: very common words fill much of any
// text and hide differences between higher levels.
export function windowZipf(tokens, below = Infinity) {
  if (tokens.length < MIN_WINDOW_TOKENS) return null;
  const size = Math.min(WINDOW_TOKENS, tokens.length), stretches = tokens.length - size + 1;
  const words = tokens.map(token => token.text.toLowerCase()), values = tokens.map(token => token.zipf ?? ZIPF_FLOOR);
  let total = 0;
  for (let start = 0; start < stretches; start++) {
    const seen = new Set();
    let sum = 0, count = 0;
    for (let i = start; i < start + size; i++) if (!seen.has(words[i])) {
      seen.add(words[i]);
      if (values[i] < below) { sum += values[i]; count++; }
    }
    total += count ? sum / count : below;
  }
  return round(total / stretches);
}

// Frequency measures shared by every language. Unlisted tokens count at ZIPF_FLOOR in the mean (the
// list cannot say how rare they are) and are also reported on their own.
export function frequencyMeasures(tokens) {
  const count = tokens.length;
  if (!count) return {frequencyTokens: 0, meanZipf: null, windowZipf: null, windowContentZipf: null, rareShare: null, unlistedShare: null};
  const values = tokens.map(token => token.zipf ?? ZIPF_FLOOR);
  return {
    frequencyTokens: count,
    meanZipf: round(values.reduce((sum, value) => sum + value, 0) / count),
    windowZipf: windowZipf(tokens),
    windowContentZipf: windowZipf(tokens, COMMON_ZIPF),
    rareShare: round(values.filter(value => value < RARE_ZIPF).length / count),
    unlistedShare: round(tokens.filter(token => token.zipf === null).length / count)
  };
}
