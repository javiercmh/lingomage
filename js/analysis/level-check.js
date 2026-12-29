// Local level check of a story draft: which words sit above the chosen level, which sentences are hardest, and
// whether the text lies inside the range of texts that people gave that level (data/level-ranges.json). Pure: the
// caller passes the lists. It orients one edit and never blocks a story; it does not certify a CEFR or JLPT level.
// Evidence, sources and limits: docs/research/level-indicators.md.
import {frequencyTokens, sentenceParts, unelided} from './word-frequency.js';
import {UNKNOWN_LEVEL} from './word-levels.js';

export const LEVEL_CHECK_VERSION = '2026-12-29.12';
const RANKS = new Map([...['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].entries(), ...['N5', 'N4', 'N3', 'N2', 'N1'].entries()].map(([rank, level]) => [level, rank]));
export const levelRank = level => RANKS.get(level) ?? null;
const baseOf = language => String(language || '').split('-')[0].toLowerCase();

// Words that open a subordinate clause: a rough count, because form alone cannot tell every use apart (that, que).
const SUBORDINATORS = {
  de: 'dass weil wenn ob obwohl als während nachdem bevor damit sodass falls sobald solange indem seit bis nachdem der die das den dem deren dessen'.split(' '),
  en: 'that because if when while although though since until unless before after whether which who whom whose where why as'.split(' '),
  es: 'que porque si cuando mientras aunque como donde quien quienes cuyo cuya pues'.split(' '),
  fr: 'que qui quand lorsque si comme puisque quoique dont où'.split(' '),
  ru: 'что чтобы потому если когда пока хотя как где который которая которое которые которого которой которых которому которым которую котором которыми'.split(' '),
  ja: 'ので のに から けれど けど なら たら ば ながら と'.split(' ')
};
// German articles double as relative pronouns: they count only right after a comma.
const AFTER_COMMA = new Set('der die das den dem deren dessen als bis seit as that que как что'.split(' '));
// Even there they can be demonstratives that start a main clause (Ja, das ist mein Paket): the verb then comes
// second, while a relative clause ends with it. A verb that closes its clause is still relative (der Mann, der schläft).
const GERMAN_RELATIVES = new Set('der die das den dem deren dessen'.split(' '));
const opensMainClause = (next, rest, words) => {
  if (!next || next !== next.toLocaleLowerCase('de') || /^sein(e[mnrs]?)?$/.test(next)) return false;
  const {lemma} = words.lookup(next);
  return /(?:[^i]en|[lr]n|^sein|^tun)$/.test(lemma) && /^\s+\p{L}/u.test(rest);
};

// Speech: quoted text, and whole lines that open with a dash (Spanish, Russian). A sentence that touches it is dialogue.
const SPEECH = /[„“"«「『][^„“”"«»「」『』]*[”“"»」』]|^[ \t]*[—–-].*$/gmu;
// German books often turn the guillemets inwards (»Ja«). A German text whose first guillemet is » is read that way;
// «Ja», as in Switzerland, stays as it is.
const INWARD_SPEECH = /[„“"»「『][^„“”"«»「」『』]*[”“"«」』]|^[ \t]*[—–-].*$/gmu;
// British books put speech in single quotes (‘Yes,’ or 'Yes,'). Punctuation before the closing one tells speech from an
// apostrophe (the girls' money) and from a quoted term (the word ‘cups’).
const SINGLE_SPEECH = /(?<![^\s([—–"“-])(?:‘|'(?!(?:em|cause|til|tis|twas|n)\b))(?=[\p{L}\p{N}…])[^\n]*?[.,!?…:;—–-][’'](?![\p{L}\p{N}])/giu;
export function speechSpans(text, language) {
  const source = String(text || ''), inward = baseOf(language) === 'de' && source.match(/[«»]/)?.[0] === '»';
  const found = [...source.matchAll(inward ? INWARD_SPEECH : SPEECH), ...(baseOf(language) === 'en' ? source.matchAll(SINGLE_SPEECH) : [])];
  // A quote inside a quote counts once.
  return found.map(match => [match.index, match.index + match[0].length]).sort((x, y) => x[0] - y[0] || y[1] - x[1])
    .reduce((spans, span) => { if (!(span[1] <= spans.at(-1)?.[1])) spans.push(span); return spans; }, []);
}
export function sentencesOf(text, language) {
  const source = String(text || ''), speech = speechSpans(source, language);
  return sentenceParts(source, language).filter(part => /[\p{L}\p{N}]/u.test(part.segment))
    .map(({segment, index}) => {
      const end = index + segment.trimEnd().length, inside = speech.filter(span => index < span[1] && span[0] < end);
      // around: what the sentence tells outside its quotes.
      let around = '', at = index;
      for (const [from, to] of inside) { around += `${source.slice(at, Math.max(at, from))} `; at = Math.max(at, to); }
      return {text: segment.trim(), dialogue: inside.length > 0, ...(inside.length ? {around: around + source.slice(Math.min(at, end), end)} : {})};
    });
}

// Names say nothing about vocabulary. Known ones come from the story plan; elsewhere a word that is always written
// with a capital, also inside a sentence, is a name (not in German, which capitalizes every noun, or Japanese).
// In Japanese it is an ungraded word that a title follows anywhere in the text (中村さん), unless its last character
// marks a role or a trade (駅員さん).
const JAPANESE_TITLES = new Set('さん さま 様 くん 君 ちゃん 氏'.split(' '));
const JAPANESE_ROLE = /[員師者屋主手長家婦官客]$/u;
function nameTest(tokens, language, names, words) {
  const listed = new Set(names.flatMap(name => String(name).toLocaleLowerCase(language).split(/[\s・]+/)).filter(Boolean));
  const inside = new Set(), lower = new Set();
  if (!['de', 'ja'].includes(baseOf(language))) for (const {text: written, first} of tokens) {
    // d’Anna is the name Anna.
    const text = unelided(written, language), key = text.toLocaleLowerCase(language);
    if (text === key) lower.add(key); else if (!first && text !== text.toLocaleUpperCase(language)) inside.add(key);
  }
  if (baseOf(language) === 'ja') tokens.forEach(({text, first}, index) => {
    const name = tokens[index - 1]?.text;
    if (!first && JAPANESE_TITLES.has(text) && name && !JAPANESE_ROLE.test(name) && /[\p{Script=Han}\p{Script=Katakana}]/u.test(name) && !words.lookup(name).listed) listed.add(name);
  });
  return text => {
    const key = unelided(text, language).toLocaleLowerCase(language), stem = key.replace(/['’]?s$/, '');
    if (listed.has(key) || listed.has(stem)) return true;
    // Russian names change their endings: Анна, Анны, Анне.
    if (baseOf(language) === 'ru' && [...listed].some(name => name.length > 2 && key.startsWith(name.slice(0, -1)) && key.length <= name.length + 2)) return true;
    return inside.has(key) && !lower.has(key);
  };
}

// Japanese readers print labels, exclamations and speech without quotation marks (にんじん, おなかすいたね). Only a sentence
// that closes with 。 after a verb, an adjective or です/だ is narration there; nearly all narration of the app's stories is.
const JAPANESE_STATEMENT = /[うくすつぬぶむぐるただいん][。．]$/u;
const isNarration = (part, base) => !part.dialogue && (base !== 'ja' || JAPANESE_STATEMENT.test(part.text));
export const narratedSentences = (text, language) => sentencesOf(text, language).filter(part => isNarration(part, baseOf(language))).map(part => part.text);
// The word list cuts a name in hiragana wherever it looks like other words (ゆい|とけ|ん for ゆいとけん). Names from the plan
// stay whole where a particle, a title or punctuation follows, so that はな is not cut out of はなします.
const NAME_FOLLOWED = '(?=[はがをにへともでのや、。！？!?」』\\s]|さん|くん|ちゃん|さま|から|まで|より|です|だ|$)', NAME_PRECEDED = '(?<![ぁ-ゖ])|(?<=[はがをにへともでのや])';
function tokenizer(language, names, frequency) {
  const plain = text => frequencyTokens(text, language, frequency);
  const kana = language === 'ja' ? names.flatMap(name => String(name).split(/[\s・]+/)).filter(name => /^[ぁ-ゖー]{2,}$/u.test(name)).sort((a, b) => b.length - a.length) : [];
  if (!kana.length) return plain;
  const pattern = new RegExp(`(?:${NAME_PRECEDED})(${kana.join('|')})${NAME_FOLLOWED}`, 'u');
  return text => text.split(pattern).flatMap((part, index) => index % 2 ? [{text: part, zipf: null}] : plain(part));
}

const round = (value, places = 3) => Number.isFinite(value) ? Math.round(value * 10 ** places) / 10 ** places : null;
const percentile = (values, share) => { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] : null; };
const VARIETY_WINDOW = 50;
export const MIN_NARRATION = 4;
function variety(words) {
  const size = Math.min(VARIETY_WINDOW, words.length);
  let total = 0, count = 0;
  for (let start = 0; start + size <= words.length; start++) { total += new Set(words.slice(start, start + size)).size / size; count++; }
  return count ? round(total / count) : null;
}

// title: the story's title, measured for its words but not as a sentence. names: people and places; planned: the plan's topic words, which are meant to be repeated and so count once.
// lists: {words: parseWordLevels(…), frequency: parseFrequencyList(…)}. Returns null for an unknown level or a text without words.
export function analyzeText(story, language, level, {words, frequency}, {title = '', names = [], planned = []} = {}) {
  const rank = levelRank(level);
  if (rank === null || !words || !frequency) return null;
  const base = baseOf(language), parts = [...sentencesOf(title, language).map(part => ({...part, narrated: false})), ...sentencesOf(story, language).map(part => ({...part, narrated: isNarration(part, base)}))];
  const tokensOf = tokenizer(base, names, frequency);
  const sentences = parts.map(({text: sentence, narrated, around = ''}) => ({
    text: sentence, narrated, around: tokensOf(around).length, tokens: tokensOf(sentence).map((token, index) => ({text: token.text, first: index === 0}))
  })).filter(sentence => sentence.tokens.length);
  const all = sentences.flatMap(sentence => sentence.tokens);
  if (!all.length) return null;
  const isName = nameTest(all, language, names, words), subordinators = new Set(SUBORDINATORS[base] || []);
  const topic = new Set(planned.flatMap(word => frequencyTokens(word, base, frequency)).map(token => words.lookup(token.text).lemma)), hard = new Map();
  for (const sentence of sentences) {
    sentence.hard = []; sentence.clauses = 0;
    let end = 0;
    for (const [index, token] of sentence.tokens.entries()) {
      const found = isName(token.text) ? {level: 0, lemma: token.text, zipf: null} : words.lookup(token.text);
      token.level = found.level; token.lemma = found.lemma;
      let key = token.text.toLocaleLowerCase(language);
      // qu’il, lorsqu’elle and s’il open a clause by their clipped first part.
      if (base === 'fr') key = key.replace(/^(qu|lorsqu|puisqu|quoiqu)['’].*$/u, '$1e').replace(/^s['’]ils?$/u, 'si');
      // The est-ce que of a question opens no clause.
      const before = (offset) => sentence.tokens[index - offset]?.text.toLocaleLowerCase(language) || '';
      const question = base === 'fr' && (/^(que|qui)$/.test(key) && before(1) === 'ce' && before(2).endsWith('est')
        || /^qu['’]est$/iu.test(token.text) && sentence.tokens[index + 1]?.text.toLocaleLowerCase(language) === 'ce');
      const start = Math.max(end, sentence.text.indexOf(token.text, end));
      end = start + token.text.length;
      if (!question && subordinators.has(key) && (base === 'fr' || !AFTER_COMMA.has(key) || /[,;]\s*$/.test(sentence.text.slice(0, start)))) {
        const next = sentence.tokens[index + 1]?.text;
        if (base !== 'de' || !GERMAN_RELATIVES.has(key) || !opensMainClause(next, sentence.text.slice(end).trimStart().slice(next?.length), words)) sentence.clauses++;
      }
      if (found.level <= rank) continue;
      const shown = unelided(token.text, base);
      sentence.hard.push(shown);
      if (topic.has(found.lemma) && hard.has(found.lemma)) token.repeated = true;
      const entry = hard.get(found.lemma) || {word: shown, level: found.level, zipf: found.zipf ?? 0, times: 0, ...(topic.has(found.lemma) ? {planned: true} : {})};
      entry.times++; hard.set(found.lemma, entry);
    }
  }
  // Sentences are judged by the narration alone: lines of speech are short at every level, so they would hide long
  // narration or make a story look too easy. Where nearly every sentence holds a quote, what is told around the quotes
  // counts too (aroundSpeech). Null when a story is told almost only in speech.
  const narration = sentences.filter(sentence => sentence.narrated), enough = narration.length >= MIN_NARRATION;
  const lengths = [...narration.map(sentence => sentence.tokens.length), ...(enough ? [] : sentences.map(sentence => sentence.around).filter(Boolean))];
  const aroundSpeech = !enough && lengths.length >= MIN_NARRATION, mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
  return {
    measures: {
      words: all.length,
      // Share of running words above the level (the token miss rate of Jin et al.), and of words at the level or above.
      above: round(all.filter(token => token.level > rank && !token.repeated).length / all.length),
      atLevel: round(all.filter(token => token.level >= rank).length / all.length),
      sentenceWords: enough || aroundSpeech ? round(mean(lengths), 2) : null,
      longSentence: enough || aroundSpeech ? percentile(lengths, 0.9) : null,
      clauses: enough ? round(mean(narration.map(sentence => sentence.clauses))) : null,
      variety: variety(all.map(token => token.lemma)),
      ...(aroundSpeech ? {aroundSpeech} : {})
    },
    hardWords: [...hard.values()].sort((a, b) => b.level - a.level || a.zipf - b.zipf),
    sentences: sentences.map(sentence => ({text: sentence.text, words: sentence.tokens.length, hard: sentence.hard}))
  };
}

// ranges: data/level-ranges.json. 'harder', 'easier' or 'inside', with the measures that decided it.
export function compareWithRange(measures, language, level, ranges) {
  const range = ranges?.languages?.[baseOf(language)]?.[levelRank(level)];
  if (!range) return null;
  const over = ['above', 'sentenceWords', 'longSentence', 'clauses'].filter(key => range[key]?.[1] !== undefined && measures[key] > range[key][1]);
  // One short or plain measure is a style; a text is too easy only when words and sentences agree. What stands around
  // quotes is often just who speaks, so its length can show a text as too hard but never as too easy.
  const under = levelRank(level) && !measures.aroundSpeech ? ['atLevel', 'sentenceWords'].filter(key => range[key] && measures[key] !== null && measures[key] < range[key][0]) : [];
  const easy = under.length === 2;
  return {reads: over.length ? 'harder' : easy ? 'easier' : 'inside', measures: over.length ? over : easy ? under : [], range};
}

// What makes a draft plainer than the middle published text of its level (range.middle, B2 to C2): its 'sentences', its
// 'words' (contentZipf: how common they are) or both, with the sentence length to move towards. Null without a middle.
// Where the middle has plainZipf (C2), short sentences explain a draft unless its words are also plainer than those of three
// quarters of the published texts: told so of nearly fitting words, an editor swapped good plain ones for showy ones.
export function plainParts(measures, contentZipf, range) {
  if (!range?.middle) return null;
  const {sentenceWords, contentZipf: usual, plainZipf = usual} = range.middle, short = measures.sentenceWords !== null && measures.sentenceWords < sentenceWords;
  const plain = [...(short ? ['sentences'] : []), ...(contentZipf > (short ? plainZipf : usual) ? ['words'] : [])];
  return {plain: plain.length ? plain : ['sentences', 'words'], ...(short ? {sentenceLength: {average: Math.round(measures.sentenceWords), usual: Math.round(sentenceWords)}} : {})};
}

const MAX_WORDS = 15, MAX_SENTENCES = 4;
// What the editor receives: nothing here is fixed text, every item is quoted from this draft.
export function levelFindings(analysis, comparison) {
  const {measures, hardWords, sentences} = analysis;
  const limit = comparison?.range?.sentenceWords?.[1] || measures.sentenceWords || 1;
  const hardest = sentences.map(sentence => ({...sentence, score: sentence.hard.length + Math.max(0, sentence.words / limit - 1) * 2}))
    .filter(sentence => sentence.score > 0).sort((a, b) => b.score - a.score).slice(0, MAX_SENTENCES);
  return {
    reads: comparison?.reads || 'unknown',
    // Only when the narration is longer than its level: what it averages and what it should not exceed, in words.
    // From A2 to B1 and at N4 and N3 that is the middle published text: edits towards the upper limit stay above it.
    // A limit is rounded down, or the target itself would lie above it.
    ...(comparison?.measures.includes('sentenceWords') && comparison.reads === 'harder' ? {sentenceLength: {average: Math.round(measures.sentenceWords), atMost: comparison.range.sentenceAim ? Math.round(comparison.range.sentenceAim) : Math.floor(limit)}} : {}),
    wordsAboveLevel: hardWords.slice(0, MAX_WORDS).map(({word, level, times, planned}) => ({word, times, ...(level === UNKNOWN_LEVEL ? {rare: true} : {}), ...(planned ? {planned: true} : {})})),
    hardestSentences: hardest.map(({text, words, hard}) => ({text, words, ...(hard.length ? {wordsAboveLevel: [...new Set(hard)]} : {})}))
  };
}
