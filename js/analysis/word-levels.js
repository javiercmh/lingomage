// Learner level of a word: the graded lists of data/word-levels/<language>.txt (line i holds the words of level i,
// A1 or N5 first), joined with the inflected forms of data/word-forms/<language>.txt (fahre → fahren) and, for words
// the lists lack, word frequency. Licences and sources: the README in each folder. Pure: the caller reads the files.
import {normalizeWord, unelided} from './word-frequency.js';

// Fallback for a word without a graded level: the first level whose Zipf value all its forms reach together. It also
// lowers a listed level, because a textbook word list misses everyday words by chance (Spanish boleto). Assumption
// of 2026-12-12, checked against texts levelled by people (docs/research/level-indicators.md).
const FREQUENCY_LEVELS = {default: [5.3, 4.9, 4.4, 3.8, 3.3], ja: [5.3, 4.9, 4.4, 3.8, 3.3]};
export const UNKNOWN_LEVEL = 9;

// Spanish pronouns written onto a verb (buscarla, dándole, dímelo, hazlo): the level of the verb, but at least A2 for an
// object pronoun, as in the Instituto Cervantes curriculum; a lone me, te, se or nos can be reflexive, which is A1. Only shapes
// that other words rarely share: infinitives, gerunds, commands with a written accent, and the short irregular ones.
const PRONOUNS = '(?:(?:me|te|se|nos|os)(?:l[aeo]s?)?|l[aeo]s?)$';
const VERB_WITH_PRONOUNS = [`^(.*(?:[aeiáéí]r|ndo))${PRONOUNS}`, `^(?=.*[áéíóú])(.+?(?<!do))${PRONOUNS}`, `^(da|di|haz|pon|ten|ve(?=te$)|ven)(?:me|te|nos|l[aeo]s?)$`].map(shape => new RegExp(shape));
const OBJECT_PRONOUN = /l(?:[ao]s?|es?)$/, OBJECT_LEVEL = 1;
const withoutAccents = word => word.normalize('NFD').replace(/\u0301/g, '').normalize('NFC');

const baseOf = language => String(language || '').split('-')[0].toLowerCase();
export function parseWordLevels({levels, forms, frequency = null}, language) {
  const base = baseOf(language), fold = word => base === 'ru' ? word.replace(/ё/g, 'е') : base === 'fr' ? word.replace(/œ/g, 'oe') : word;
  const graded = new Map(), lemmas = new Map(), families = new Map();
  String(levels || '').split('\n').forEach((line, level) => { for (const word of line.split(' ')) if (word && !graded.has(word)) graded.set(word, level); });
  const listSizes = [];
  for (const level of graded.values()) listSizes[level] = (listSizes[level] || 0) + 1;
  if (!graded.size) throw new Error(`Empty word-level list for ${language}`);
  for (const line of String(forms || '').split('\n')) {
    const bar = line.indexOf('|');
    if (bar < 0) continue;
    const family = line.slice(bar + 1).split(' ').map(ending => line.slice(0, bar) + ending);
    families.set(family[0], family);
    for (const form of family) lemmas.set(form, [...(lemmas.get(form) || []), family[0]]);
  }
  const bands = FREQUENCY_LEVELS[base] || FREQUENCY_LEVELS.default;
  const zipf = word => frequency ? frequency.lookup(word) : null;
  const isVerb = lemma => (families.get(lemma) || []).some(form => form.endsWith('ndo'));
  // The verb under attached pronouns, or undefined. A graded word is left as it is (suerte is not suer + te).
  const spanishVerb = key => {
    if (base !== 'es' || graded.has(key)) return undefined;
    return VERB_WITH_PRONOUNS.map(shape => key.match(shape)?.[1]).filter(Boolean).flatMap(stem => [stem, withoutAccents(stem)])
      .find(form => (lemmas.get(form) || []).some(isVerb));
  };
  // The key a written form is looked up under: a French elided form the lists do not hold whole (l’homme) is its word.
  const keyOf = word => {
    const key = fold(normalizeWord(word, language));
    return base !== 'fr' || graded.has(key) || lemmas.has(key) ? key : unelided(key, base);
  };
  const cache = new Map();
  // {level, lemma, zipf, listed}: level UNKNOWN_LEVEL when neither the lists nor frequency know the word; listed when a graded list has it.
  const lookup = word => {
    const key = keyOf(word);
    if (cache.has(key)) return cache.get(key);
    let level = UNKNOWN_LEVEL, lemma = key, listed = false;
    for (const candidate of [key, ...(lemmas.get(key) || [])]) {
      const found = graded.get(candidate);
      if (found !== undefined) listed = true;
      if (found !== undefined && found < level) { level = found; lemma = candidate; }
    }
    const total = [...new Set([key, ...(families.get(lemma) || [])])].reduce((sum, form) => { const value = zipf(form); return value === null ? sum : sum + 10 ** value; }, 0);
    const common = total ? Math.round(Math.log10(total) * 100) / 100 : 0;
    const band = bands.findIndex(value => common >= value);
    if (band >= 0 && band < level) level = band;
    // here's, doesn't: a contraction is as easy as the word before its apostrophe.
    const apostrophe = key.indexOf("'");
    if (level && apostrophe > 0 && base !== 'fr') level = Math.min(level, lookup(key.slice(0, apostrophe).replace(/n$/, '')).level, lookup(key.slice(0, apostrophe)).level);
    const verb = spanishVerb(key), alone = verb && lookup(verb);
    const found = alone && OBJECT_PRONOUN.test(key) ? {...alone, level: Math.max(alone.level, OBJECT_LEVEL)} : alone;
    const result = found && (found.level <= level || found.level === OBJECT_LEVEL) ? found : {level, lemma, zipf: common || null, listed};
    cache.set(key, result);
    return result;
  };
  // Every dictionary form a written form can belong to, itself included.
  const lemmasOf = word => { const key = keyOf(word); return [key, ...(lemmas.get(key) || [])]; };
  // listedLevel is the list a dictionary form stands in, before frequency lowers it; listSizes counts the words of each list.
  return {language, size: graded.size, lookup, lemmasOf, listedLevel: lemma => graded.get(lemma), listSizes};
}
