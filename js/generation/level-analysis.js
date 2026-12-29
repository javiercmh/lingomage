import { baseLanguage } from '../core/locales.js';
import { frequencyMeasures, frequencyTokens, parseFrequencyList } from '../analysis/word-frequency.js';
import { parseWordLevels } from '../analysis/word-levels.js';
import { lineOfLevel, PUBLISHED_DISTANCE } from '../analysis/difficulty.js';
import { narrationDifficulty } from '../analysis/text-features.js';
import { analyzeText, compareWithRange, levelFindings, plainParts, sentencesOf } from '../analysis/level-check.js';

// Parts of a dictionary entry that its use in a story need not repeat: articles, reflexive pronouns, the infinitive
// particle and the usual placeholders for an object.
const ENTRY_PARTS = {
  de: 'der die das ein eine einen einem einer sich etwas etw jemand jemanden jemandem jdn jdm zu',
  en: 'the a an to something someone somebody sth sb',
  es: 'el la los las un una unos unas se algo alguien',
  ru: 'что-то кто-то кого-то что-либо',
  fr: 'le la les un une des du de d l à au aux se s quelqu\'un quelque chose qqn qqch'
};
const GERMAN_PREFIX = /^(ab|an|auf|aus|bei|ein|fest|fort|her|hin|los|mit|nach|vor|weg|weiter|zu|zurück|zusammen)(?=.{3})/;
const SPANISH_REFLEXIVE = /(?<=[aeií]r)se$/;
// Regular endings, for words the form lists lack (des Absenders).
const ENDINGS = { de: /^(?:e?s|e?n|e|er)$/, en: /^(?:e?s|e?d|ing)$/, es: /^e?s$/, fr: /^(?:e|es|s|x)$/ };
const GERMAN_VERB = /^(?:e|s?t|te(?:n|st|t)?|end)$/; // after the stem of a regular verb (miauen: miaut)
// What can follow a Japanese verb or adjective once its last kana is gone (買う: 買い, 買っ; 高い: 高く). A word that ends
// otherwise does not inflect, so 急に is not in 急いで.
const KANA_ROWS = { う: 'わいうえおっ', く: 'かきくけこいっ', ぐ: 'がぎぐげごい', す: 'さしすせそ', つ: 'たちつてとっ', ぬ: 'なにぬねのん', ぶ: 'ばびぶべぼん', む: 'まみむめもん', い: 'いかくけさ' };
function japaneseForm(word) {
  if (!/[\p{Script=Han}\p{Script=Katakana}ー][ぁ-ゖ]+$/u.test(word)) return null;
  const last = word.at(-1), stem = word.slice(0, -1), next = word.endsWith('する') ? 'さしすせ' : last === 'る' ? 'ぁ-ゖ' : KANA_ROWS[last];
  // Kanji before it would make another word (会社 is not 会う, 銀行 is not 行く).
  return next ? new RegExp(`(?<!\\p{Script=Han})${word.endsWith('する') ? word.slice(0, -2) : stem}[${next}]`, 'u') : null;
}
// The planned words (as the plan spells them) that the story uses in any form (PED-006). All parts of an entry must stand
// in one sentence. A form the word lists do not know is missed, never invented: the warm-up then leaves that word out.
export function wordsInStory(planned, { title = '', story = '' }, language, { words, frequency }) {
  const base = baseLanguage(language);
  if (base === 'ja') {
    const text = `${title}\n${story}`;
    return planned.filter(word => text.includes(word) || Boolean(japaneseForm(word)?.test(text)));
  }
  const skipped = new Set((ENTRY_PARTS[base] || '').split(' ')), tokensOf = text => frequencyTokens(text, base, frequency).map(token => token.text);
  const sentences = [title, ...sentencesOf(story, base).map(part => part.text)].map(text => ({ text, forms: new Set(tokensOf(text).flatMap(token => words.lemmasOf(token))) }));
  const uses = (sentence, part) => {
    const forms = words.lemmasOf(base === 'es' ? part.replace(SPANISH_REFLEXIVE, '') : part);
    return forms.some(form => sentence.forms.has(form))
      || forms.length === 1 && forms[0].length > 3 && [...sentence.forms].some(token => token.startsWith(forms[0]) && ENDINGS[base]?.test(token.slice(forms[0].length)))
      || base === 'de' && forms.length === 1 && /^.{3,}en$/.test(forms[0]) && [...sentence.forms].some(token => token.startsWith(forms[0].slice(0, -2)) && GERMAN_VERB.test(token.slice(forms[0].length - 2)));
  };
  return planned.filter(word => {
    const all = tokensOf(word), parts = all.filter(part => !skipped.has(part.toLocaleLowerCase(base)));
    return all.length > 0 && sentences.some(sentence => (parts.length ? parts : all).every(part => {
      if (uses(sentence, part)) return true;
      // A separable verb in two parts, its prefix closing the clause: einkaufen in "Sie kauft heute ein.", not in "Sie kauft ein Brot."
      const prefix = base === 'de' && part.toLocaleLowerCase('de').match(GERMAN_PREFIX)?.[1];
      return Boolean(prefix) && new RegExp(`(?<!\\p{L})${prefix}(?=\\P{L}*$|[^\\p{L}\\s]|\\s+(?:und|oder|aber|denn)(?!\\p{L}))`, 'iu').test(sentence.text) && uses(sentence, part.slice(prefix.length));
    }));
  });
}

// The packaged word lists of one language; throws when one is missing or unreadable.
export function loadWordLists(readFile, language) {
  const read = folder => readFile(`data/${folder}/${language}.txt`);
  const frequency = parseFrequencyList(read('word-frequency'), language);
  return { language, frequency, words: parseWordLevels({ levels: read('word-levels'), forms: read('word-forms'), frequency }, language) };
}
// The pipeline's level check (PED-004): reads the packaged lists of one language at a time and measures a draft on
// the device. `check` returns null whenever a list is missing or unreadable, so a story never depends on it.
// How far below its line an N1 draft may score and still be kept: half of what a published Japanese text typically lies off
// (PUBLISHED_DISTANCE). The edit takes a draft this close about as far past the line, and some models much further.
const NEAR_LINE = 0.35;
// How far above its line a C1 draft must score to be made easier, in typical distances of published texts. The hardest
// tenth of the published C1 texts starts 1.5 (English, Spanish) to 2 (French) above it (published-distances.json); the
// lowest of these serves every language.
const FAR_ABOVE = 1.5;
// How strongly a draft below its line is edited: slightly under one typical distance of published texts, far from two.
// Without this the edits moved every draft about as much, so near ones went past the line and far ones fell short.
const strengthOf = (below, language) => { const distance = below / PUBLISHED_DISTANCE[language]; return distance < 1 ? 'slight' : distance < 2 ? 'clear' : 'far'; };
export function createLevelAnalysis({ readFile }) {
  let cached = null, ranges = null;
  function listsFor(language) {
    if (cached?.language === language) return cached;
    cached = loadWordLists(readFile, language);
    return cached;
  }
  // reaches: whether the text scores at least the reference line of its level (at N1 nearly, NEAR_LINE); absent when it
  // cannot be scored, and at Japanese C2, where the only published texts behind the line are those of N2 and N1.
  // tooHard: a C1 draft far above its line (FAR_ABOVE); absent otherwise.
  // summary is saved with the story; findings go to the editor only and quote this draft.
  const check = (op, prose) => {
    try {
      const language = baseLanguage(op.language), level = op.input?.difficulty;
      ranges ||= JSON.parse(readFile('data/level-ranges.json'));
      const analysis = analyzeText(prose.story, language, level, listsFor(language), { title: prose.title, names: op.plan?.story?.names || [], planned: (op.plan?.vocabulary || []).map(item => item.word) });
      if (!analysis) return null;
      const difficulty = narrationDifficulty(prose.story, language, listsFor(language).frequency), line = lineOfLevel(language, level);
      const scored = difficulty !== null && line !== null, reaches = scored && !(language === 'ja' && level === 'C2') ? difficulty >= line - (level === 'N1' ? NEAR_LINE : 0) : null;
      const comparison = compareWithRange(analysis.measures, language, level, ranges);
      const enrich = reaches === false && plainParts(analysis.measures, frequencyMeasures(frequencyTokens(prose.story, language, listsFor(language).frequency)).windowContentZipf, comparison?.range);
      const tooHard = scored && level === 'C1' && difficulty >= line + FAR_ABOVE * PUBLISHED_DISTANCE[language], usual = comparison?.range?.middle?.sentenceWords, average = analysis.measures.sentenceWords;
      const found = levelFindings(analysis, comparison);
      const ease = tooHard && { ...(usual && average > usual ? { sentenceLength: { average: Math.round(average), atMost: Math.round(usual) } } : {}), wordsAboveLevel: found.wordsAboveLevel, hardestSentences: found.hardestSentences };
      return {
        summary: { reads: comparison?.reads || 'unknown', outside: comparison?.measures || [], measures: analysis.measures, ...(scored ? { difficulty } : {}), ...(reaches === null ? {} : { reaches }), ...(tooHard ? { tooHard } : {}) },
        findings: { ...found, ...(enrich ? { enrich: { ...enrich, strength: strengthOf(line - difficulty, language) } } : {}), ...(ease ? { ease } : {}) }
      };
    } catch { return null; }
  };
  // Without readable lists only words that stand in the story as planned are known to be there.
  check.plannedWordsUsed = (op, prose) => {
    const planned = (op.plan?.vocabulary || []).map(item => item.word);
    try { return wordsInStory(planned, prose, op.language, listsFor(baseLanguage(op.language))); }
    catch { return planned.filter(word => `${prose.title}\n${prose.story}`.includes(word)); }
  };
  return check;
}
