// What the people in a story say, measured apart from the narration: how much, in how long sentences and with how many
// harder words. Development only, pure and descriptive: no target, no verdict, and no part in the level check. One story
// holds about ten spoken sentences, too few to place it, so figures are pooled over a group of texts.
// Evidence and limits: docs/research/story-measures.md#dialogue.
import {frequencyTokens, sentenceParts} from '../../js/analysis/word-frequency.js';
import {speechSpans, narratedSentences} from '../../js/analysis/level-check.js';

export const FEWEST_SPOKEN = 30;
// Words above A2 or N4, the same line at every level, so that levels compare with each other.
const EASY = 1;
const DASH = /^[ \t]*[—–-]/u, QUOTED = /^\s*[„“"«»‘'「『]/u;
// In a line that opens with a dash the narrator can cut in without quotation marks (—Ven —dijo Ana—. Es tarde.).
const INSERTS = {
  es: /\s?[—–-](?=[\p{L}¿¡])[^—–]*?(?:[—–-](?=[.,;:!?\s]|$)[.,;:]?|$)/gu,
  ru: /(?<=[,.!?…»])\s*[—–-]\s+(?=\p{L})[^—–]*?(?:[.,!?…]\s*[—–-]\s|$)/gu,
  fr: /(?<=[,!?…])\s*(?:\p{Ll}+(?:-t)?-(?:il|elle|ils|elles|on|je)|(?:dit|répond|demande|demanda|répondit|crie|cria|ajoute|ajouta|explique|murmure|murmura|dis|s[’']exclame|s[’']écrie)\s+\p{L}+)[^.!?…]*(?:[.!?…]|$)/gu
};
const baseOf = language => String(language || '').split('-')[0].toLowerCase();
const sum = values => values.reduce((total, value) => total + value, 0);

// The words the people say, one string per quote or dash line. Quoted titles and terms are left out: a quote counts as
// speech when it holds a sentence mark or stands where speech stands (after a colon, before a comma or と).
export function spokenLines(text, language) {
  const source = String(text || ''), base = baseOf(language);
  return speechSpans(source, language).flatMap(([start, end]) => {
    const raw = source.slice(start, end);
    if (DASH.test(raw) && !QUOTED.test(raw)) {
      const line = raw.replace(/^[ \t]*[—–-]+\s*/u, '');
      return [INSERTS[base] ? line.replace(INSERTS[base], ' ') : line];
    }
    const inner = raw.trim().slice(1, -1).trim(), lineEnd = source.indexOf('\n', end);
    const before = source.slice(source.lastIndexOf('\n', start - 1) + 1, start).trim(), after = source.slice(end, lineEnd < 0 ? undefined : lineEnd).trim();
    const spoken = base === 'ja' ? /[。！？!?…]/u.test(inner) || /^(?:と(?!い)|って)/u.test(after) || !before && !after
      : /[.!?…,]/u.test(inner) || /:$/.test(before) || !before && /^,/.test(after) && /^[¿¡]?\p{Lu}\S*\s/u.test(inner);
    return spoken ? [inner] : [];
  }).map(line => line.trim()).filter(line => /\p{L}/u.test(line));
}

// Counts of one text. hard: spoken words above A2 or N4 that a graded word list has. Published texts come without a list
// of their names, and names are in no graded list, so this keeps them out on both sides (rare ungraded words too).
export function dialogueCounts(text, language, {words, frequency}) {
  const base = baseOf(language), tokensOf = part => frequencyTokens(part, base, frequency);
  const spoken = spokenLines(text, language).flatMap(line => sentenceParts(line, base)).map(part => tokensOf(part.segment)).filter(tokens => tokens.length);
  const narrated = narratedSentences(text, language).map(sentence => tokensOf(sentence).length).filter(Boolean);
  return {
    words: tokensOf(String(text || '')).length, spoken: spoken.length, spokenWords: spoken.flat().length,
    narrated: narrated.length, narratedWords: sum(narrated),
    hard: spoken.flat().map(token => words.lookup(token.text)).filter(({level, listed}) => listed && level > EASY).length
  };
}

// One group of texts. speechShare and hardSpeech in %, the sentence lengths in words. Under FEWEST_SPOKEN spoken
// sentences what is said about speech is chance, so it stays null.
export function pooledDialogue(counts) {
  const total = key => sum(counts.map(item => item[key])), enough = total('spoken') >= FEWEST_SPOKEN;
  const ratio = (part, whole, scale = 1) => whole ? Math.round(part / whole * scale * 10) / 10 : null;
  return {
    texts: counts.length, spoken: total('spoken'), speechShare: ratio(total('spokenWords'), total('words'), 100),
    speechSentence: enough ? ratio(total('spokenWords'), total('spoken')) : null,
    narrationSentence: total('narrated') >= FEWEST_SPOKEN ? ratio(total('narratedWords'), total('narrated')) : null,
    hardSpeech: enough ? ratio(total('hard'), total('spokenWords'), 100) : null
  };
}
