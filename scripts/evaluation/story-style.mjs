// Descriptive measures of a set of stories: how sentences vary and connect, how much is speech, and what repeats from
// story to story. Development only and pure: the caller passes the lists. None of them is a quality score, and none has
// a target: they are read against earlier runs and published fiction. Evidence and limits: docs/research/story-measures.md.
import {frequencyTokens, COMMON_ZIPF} from '../../js/analysis/word-frequency.js';
import {sentencesOf, speechSpans, analyzeText, levelRank} from '../../js/analysis/level-check.js';

const list = text => new Set(text.split(' '));
// Connecting words by what they signal. A rough count by form: the most ambiguous ones (English since and as, Spanish
// como, French comme, German da, Russian а, Japanese が and て) are left out, while others, such as Japanese から, keep a second meaning.
const CONNECTIVES = {
  de: {cause: list('weil denn deshalb deswegen darum daher also sodass'), contrast: list('aber doch jedoch obwohl trotzdem sondern dennoch allerdings'), addition: list('und auch außerdem')},
  en: {cause: list('because so therefore thus'), contrast: list('but although though however yet instead unless'), addition: list('and also besides moreover')},
  es: {cause: list('porque pues entonces'), contrast: list('pero aunque sino embargo'), addition: list('y e también además tampoco')},
  fr: {cause: list('parce puisque car donc'), contrast: list('mais pourtant cependant toutefois'), addition: list('et aussi également')},
  ru: {cause: list('потому поэтому чтобы ведь'), contrast: list('но однако хотя зато'), addition: list('и также тоже')},
  ja: {cause: list('ので だから から ため'), contrast: list('けど けれど けれども しかし でも のに ところが'), addition: list('そして それから また も')}
};
// Subject forms and others that cannot be read as an article. Spanish, Russian and Japanese often leave the subject
// out, so shares compare within one language only.
const PRONOUNS = {
  de: list('ich du er es wir mich dich mir dir ihm ihn uns euch'), en: list('i you he she it we they me him them us'),
  es: list('yo tú él ella usted nosotros nosotras ellos ellas ustedes mí ti me te nos'),
  fr: list('je j tu il elle on nous vous ils elles me m te t moi toi lui eux'),
  ru: list('я ты он она оно мы вы они меня тебя его её ее нас вас их мне тебе ему ей нам вам им мной тобой'), ja: list('私 わたし 僕 ぼく 俺 おれ 彼 彼女 あなた 君 きみ 私たち 彼ら')
};
export const MIN_NARRATED = 8;
const FEWEST = 4;
const round = (value, places = 1) => Number.isFinite(value) ? Math.round(value * 10 ** places) / 10 ** places : null;
const baseOf = language => String(language || '').split('-')[0].toLowerCase();
const sum = values => values.reduce((total, value) => total + value, 0);

export function styleMeasures(text, language, {words, frequency}) {
  // Books in German often quote as »…«, which the speech rule reads the other way round.
  const base = baseOf(language), source = base === 'de' ? String(text || '').replace(/»([^«»]*)«/g, '„$1“') : String(text || '');
  const tokensOf = part => frequencyTokens(part, base, frequency).map(token => token.text.toLocaleLowerCase(language));
  const sentences = sentencesOf(source, language).map(({text: sentence, dialogue}) => ({dialogue, tokens: tokensOf(sentence)})).filter(sentence => sentence.tokens.length);
  const all = sentences.flatMap(sentence => sentence.tokens);
  if (!all.length) return null;
  const narrated = sentences.filter(sentence => !sentence.dialogue).map(sentence => sentence.tokens.length), mean = sum(narrated) / narrated.length;
  const spoken = sentences.filter(sentence => sentence.dialogue).map(sentence => sentence.tokens.length);
  const content = sentences.map(({tokens}) => new Set(tokens.map(words.lookup).filter(({zipf}) => zipf === null || zipf < COMMON_ZIPF).map(({lemma}) => lemma)));
  const linked = content.filter((found, index) => index && [...found].some(lemma => content[index - 1].has(lemma))).length;
  const per100 = wanted => round(all.filter(token => wanted?.has(token)).length / all.length * 100);
  return {
    words: all.length,
    // Narration and speech apart: lines of speech are shorter, so a joint mean would mostly tell how much speech there is.
    narrationWords: narrated.length >= FEWEST ? round(mean) : null,
    narrationLong: narrated.length >= FEWEST ? narrated.sort((a, b) => a - b)[Math.ceil(0.9 * narrated.length) - 1] : null,
    speechWords: spoken.length >= FEWEST ? round(sum(spoken) / spoken.length) : null,
    // Standard deviation over mean, of narrated sentences: 0 means that all are equally long.
    sentenceVariation: narrated.length >= MIN_NARRATED ? round(Math.sqrt(sum(narrated.map(length => (length - mean) ** 2)) / (narrated.length - 1)) / mean, 2) : null,
    speechShare: round(Math.min(1, sum(speechSpans(source).map(([start, end]) => tokensOf(source.slice(start, end)).length)) / all.length) * 100),
    linkedSentences: sentences.length > 1 ? round(linked / (sentences.length - 1) * 100) : null,
    cause: per100(CONNECTIVES[base]?.cause), contrast: per100(CONNECTIVES[base]?.contrast), addition: per100(CONNECTIVES[base]?.addition),
    pronouns: per100(PRONOUNS[base])
  };
}
export const STYLE_MEASURES = ['narrationWords', 'narrationLong', 'speechWords', 'sentenceVariation', 'speechShare', 'linkedSentences', 'cause', 'contrast', 'addition', 'pronouns'];

// How often words above the level come back (recycling), in the first RECYCLING_WINDOW words, so that longer texts do
// not recycle more by length alone. Words above the level are counted by lemma, and only if a graded word list has them:
// names are in no list, and graded readers come without a list of their names (German capitalizes every noun, so case
// cannot tell them apart), so without this rule their names would count as recycled words. planned: the plan's topic
// words, which the plan repeats on purpose; the Unplanned counts leave them out. Returns counts, not shares: stories at a
// level hold only a few such words each, so pooledRecycling sums them over a group. Null for an unknown level or a
// shorter text. Evidence and limits: docs/evaluation/generation-tests/text-quality-measures.md (C2).
export const RECYCLING_WINDOW = 100;
export const RECYCLING_MEASURES = ['hardTypes', 'recycled', 'recycledUnplanned', 'returns'];
export function recycling(text, language, level, {words, frequency}, {names = [], planned = []} = {}) {
  if (levelRank(level) === null) return null;
  const analysis = analyzeText(text, language, level, {words, frequency}, {names, planned});
  if (!analysis) return null;
  const hard = [];
  let seen = 0;
  for (const sentence of analysis.sentences) {
    if (seen >= RECYCLING_WINDOW) break;
    // The window ends inside a sentence: keep the share of its hard words that falls within it.
    const room = Math.min(sentence.words, RECYCLING_WINDOW - seen);
    hard.push(...sentence.hard.slice(0, Math.round(sentence.hard.length * room / sentence.words)));
    seen += room;
  }
  if (seen < RECYCLING_WINDOW) return null;
  const base = baseOf(language), own = new Set(planned.flatMap(word => frequencyTokens(word, base, frequency)).map(token => words.lookup(token.text).lemma));
  const counts = lemmas => {
    const times = new Map();
    for (const lemma of lemmas) times.set(lemma, (times.get(lemma) || 0) + 1);
    return {types: times.size, recurring: [...times.values()].filter(count => count > 1).length, tokens: lemmas.length};
  };
  const lemmas = hard.map(text => words.lookup(text)).filter(found => found.listed).map(found => found.lemma);
  return {all: counts(lemmas), unplanned: counts(lemmas.filter(lemma => !own.has(lemma)))};
}
// A group's recycling: hardTypes, words above the level summed over its texts; recycled, the share of them that come back
// within their text (%); returns, mean occurrences of each. Null shares below FEWEST_HARD words, too few to read.
const FEWEST_HARD = 10;
export function pooledRecycling(found) {
  const items = found.filter(Boolean), total = (part, key) => sum(items.map(item => item[part][key]));
  const share = part => total(part, 'types') >= FEWEST_HARD ? round(total(part, 'recurring') / total(part, 'types') * 100) : null;
  return {hardTypes: total('all', 'types'), recycled: share('all'), recycledUnplanned: share('unplanned'),
    returns: total('all', 'types') >= FEWEST_HARD ? round(total('all', 'tokens') / total('all', 'types'), 2) : null};
}

export function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b), last = sorted.length - 1;
  return sorted.length ? round((sorted[Math.floor(last / 2)] + sorted[Math.ceil(last / 2)]) / 2, 2) : null;
}

// Who is in a story, by its plan: the part before the colon of each character (ゆい: friend with a ticket).
export const peopleOf = story => [...new Set((story.languagePlan?.story?.characters || []).map(item => String(item).split(/[:：(（,]/)[0].trim()).filter(name => name && story.story.includes(name)))];

// What comes back in the stories of one language. A name counts once per story. A phrase is PHRASE words in a row within
// one sentence, without names, found in at least three stories that do not all share a topic, so the topic cannot explain it.
const PHRASE = {default: 4, ja: 6};
export function repetition(stories, language, {frequency}, topicOf = story => story.id) {
  const base = baseOf(language), size = PHRASE[base] || PHRASE.default, names = new Map(), phrases = new Map();
  const count = (map, key, story) => map.set(key, (map.get(key) || new Set()).add(story));
  for (const story of stories) {
    const people = new Set((story.languagePlan?.story?.names || []).concat(peopleOf(story)).flatMap(name => frequencyTokens(name, base, frequency).map(token => token.text.toLocaleLowerCase(language))));
    for (const name of peopleOf(story)) count(names, name, story);
    for (const {text} of sentencesOf(story.story, language)) {
      const tokens = frequencyTokens(text, base, frequency).map(token => token.text.toLocaleLowerCase(language));
      for (let start = 0; start + size <= tokens.length; start++) {
        const part = tokens.slice(start, start + size);
        if (!part.some(token => people.has(token))) count(phrases, part.join(base === 'ja' ? '' : ' '), story);
      }
    }
  }
  const ranked = map => [...map].map(([text, found]) => ({text, stories: found.size, topics: new Set([...found].map(topicOf)).size})).sort((a, b) => b.stories - a.stories || a.text.localeCompare(b.text));
  return {stories: stories.length, names: ranked(names).filter(item => item.stories > 1), phrases: ranked(phrases).filter(item => item.stories >= 3 && item.topics > 1)};
}
