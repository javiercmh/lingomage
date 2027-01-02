import { baseLanguage, resolveLocale } from '../core/locales.js';
import { ENGLISH_NAMES } from '../core/i18n.js';

// Every AI prompt the app sends, except the story-memory prompts, which carry their own versions in
// js/generation/story-memory.js. Changing any prompt here, or the learning behavior it asks for, needs a new
// PROMPT_VERSION (see AGENTS.md); saved stories and help keep the version they were made with.
export const PROMPT_VERSION = '2027-01-02.5';

// Library → Import story → Photos: reads the text of photographed pages. It is not a learning prompt: the learner reads
// and edits the result before anything is saved, so it does not change PROMPT_VERSION. PHOTO_NO_TEXT and PHOTO_UNCLEAR
// are the two markers the reply may carry; js/screens/photo-import.js reads them.
export const PHOTO_NO_TEXT = 'NO_TEXT', PHOTO_UNCLEAR = '[?]';
export const PHOTO_INSTRUCTIONS = [
  'Transcribe the text printed or written on the page in the attached photo.',
  'Copy it exactly as written, in its own language and script, with its spelling, accents, punctuation and capitalization. Never translate, correct, summarize or explain it.',
  'Put each heading on its own line. Separate paragraphs with one blank line. Join the lines of one paragraph into a single line, and join a word that was hyphenated across a line break.',
  'Leave out page numbers, running headers and footers, captions of illustrations, and text that is not part of the page itself.',
  `Write ${PHOTO_UNCLEAR} in place of any word you cannot read. If the photo has no readable text, reply with ${PHOTO_NO_TEXT} only.`,
  'Reply with the transcription only: no comments, no code fences.'
].join('\n');

// Regional locale guidance for any language (docs/languages/README.md).
const NEUTRAL_LATIN_AMERICAN = ' Prefer words understood throughout Latin America; where countries differ, avoid terms that only some of them use. Exception: when the brief or earlier chapters set the story in a specific country or include people from one, let the narration or those people use that country’s everyday words and forms of address, enough for a reader from there to recognize them.';
// A country's own words are kept, those of one part of it are not. “Where the language is spoken”: a story in Paris is no reason for French words in German.
const NEUTRAL_COUNTRY = ' Prefer words understood throughout that country; where its regions differ, avoid terms that only some of them use. Exception: when the brief or earlier chapters set the story in another country where this language is spoken, or in a region with its own usage, or include people from there, let the narration or those people use the everyday words and forms of address of that place, enough for a reader from there to recognize them.';
const neutralWords = locale => locale === 'es-419' ? NEUTRAL_LATIN_AMERICAN : locale.includes('-') ? NEUTRAL_COUNTRY : '';
export const localeGuide = locale => `Write for the locale ${locale}. Where everyday words, spelling, forms of address or grammar differ between regions, use the ones usual in that locale; if the code names no region, use widely understood ones.${neutralWords(locale)} Keep the language natural and not overly informal: no heavy slang, fillers or phonetic spelling, also in dialogue, unless the learner’s preferences or the story brief ask for it. The locale sets the language, not the place: do not set the story there unless the brief asks for it.`;

export const localeInterpretGuide = locale => `Interpret vocabulary, spelling, forms of address and grammar according to the locale ${locale}, noting regional usage in the English explanation when helpful.`;

// Settings → My languages → Explanation language (PED-002): the language of notes, explanations, plan meanings and translations. English
// requests keep their exact wording (adding the monolingual rule when learning English); other languages replace it.
// The plan's guidance is for the writer and stays English.
const INTERNAL = 'a short English string';
export function inLanguage(instructions, explanation = 'en', locale = '') {
  const name = ENGLISH_NAMES[explanation];
  if (!name) return instructions;
  const same = baseLanguage(locale) === explanation ? ` The learner asked for explanations in the language they are learning: explain in simpler ${name} than the text itself, like a monolingual learner’s dictionary, and never just repeat the word. Where a translation is asked for, give a simpler ${name} paraphrase.` : '';
  if (explanation === 'en') return `${instructions}${same}`;
  const text = instructions.split(INTERNAL).map(part => part.replaceAll('English', name)).join(INTERNAL);
  return `${text} Write every meaning, explanation and translation for the learner in natural ${name}, including grammatical terms; quoted words and example sentences stay in the language being learned.${same}`;
}

// C2 (PED-004) is C1 plus these additions, never instead of a C1 rule: any voice and register, and a motive or feeling left unsaid.
// The evidence for each rule is in docs/research/level-descriptors.md (C1 and C2).
export const LITERARY_LEVELS = new Set(['C2']);
const LITERARY_WRITER = ' Give the narrator the distinct voice in languagePlan.guidance and keep it up, in any register an educated adult native reader enjoys without a dictionary; a casual, young or spoken narrator also has exact verbs, idioms, set phrases and vivid comparisons of their own. Let sentences match that voice, developed or deliberately elliptical. Make the speakers sound different from one another and from the narrator, and use a shift of register where it naturally sharpens what is going on between them. Leave the most important motive or feeling unsaid: let it show in what people avoid, answer instead, notice or call things, with enough concrete evidence for an attentive reader to work it out. Never state or explain it, in narration, thought, dialogue or the last lines. Only a motive or feeling is left unsaid: who people are, what happens and what is at stake are clear at first reading. Never use obscure words or stretch sentences for effect, and keep heavy slang and phonetic spelling out unless the learner asks for them. The learner’s wishes about style or tone come first.';

export const SIMPLIFY_LEVELS = new Set(['A1', 'A2', 'N5', 'N4']);
// Told how long their sentences run when the narration is over the limit; above B1 and N3 the ranges are too rough.
const LENGTH_LEVELS = new Set([...SIMPLIFY_LEVELS, 'B1', 'N3']);
const introductory = level => level === 'A1' || level === 'N5';
const beginnerGuide = level => (introductory(level)
  ? 'Write for someone who has just begun and knows hardly any words yet. Build each scene around one visible action or small choice. Prefer one idea per short sentence and direct speech. Tell everything in the present tense, lines of speech included, and leave out what happened before, unless topic or prompt asks to practice another tense. Use a tiny core of very common concrete words, and let the few that matter most come back at several moments of the story. Repeat names and nouns when a pronoun could be unclear. Avoid embedded clauses, idioms, figurative language and fixed expressions whose meaning does not follow from their single words. Choose one or two essential topic words per scene. Build the rest from basic everyday language. Use names instead of job titles after introducing people. Show a difference through what each person says or sees. Omit abstract summaries and unnecessary gestures.'
  : `Write for someone who has just finished ${level === 'N4' ? 'N5' : 'A1'}, not for someone about to leave this level. Connect a few everyday actions in clear time order. Use frequent words. Tell it in connected sentences, not a row of very short ones: often join two actions, or an action and its time, reason or contrast, with an everyday link, and keep each sentence easy to take in at one reading. Avoid nested clauses and opaque expressions.`)
  + ' Reuse key words instead of varying them for style. Cut incidental detail. Make the action clear without notes. Replace unfamiliar terms where possible. If one is essential, show its meaning immediately through a familiar action or simple phrase. Keep the language natural and age-appropriate. What the learner explicitly asks for in topic or prompt is kept, even where it is harder than this level; reading difficulty takes priority over language gaps and everything not asked for.';
const SIMPLE_EDIT = 'Even a short sentence can be hard. Put any past form the learner did not ask to practice into the present, or drop its detail. Find the hardest remaining words and expressions and actively try a simpler version of each. Replace avoidable topic vocabulary, including in the title. Prefer a repeated basic verb over a new precise one. Delete a summary when the dialogue already shows the facts.';
const FOCUS_PRACTICE = 'The exception is guidance that begins with “Priority focuses:”: shape narration and dialogue so that each construction or word listed occurs in about three natural sentences, spread over the text and with different verbs or nouns, never by repeating a sentence or a fact; the forms given are examples. Check this before answering.';
const KEEP_PAYOFF = 'Preserve the turn, its consequence and any detail whose return gives the ending its meaning. Simplify their wording before cutting other details.';
// The plan's facts are English notes; the prose is composed in the story's language, never translated (PED-004).
const USE_STORY_FACTS = language => `languagePlan.story, when present, holds the facts of this part as English notes: names, characters, goal, turn, payoff, events in order and the open thread. Tell them directly in ${language} as a native ${language} writer would from the start; never translate the notes or copy their wording. Leave out or simplify any fact that would need harder language than this level. The learner’s brief and the earlier story win over the notes. ${KEEP_PAYOFF}`;
// Spelling and script rules, sent only for the story's language.
const SCRIPT_RULES = {
  German: ['', ' Preserve noun capitalization, umlauts and ß.'],
  Spanish: ['', ' Preserve accents and ¿/¡ punctuation.'],
  French: ['', ' Preserve accents, the cedilla, œ and apostrophes, and use the quotation marks and punctuation spacing usual in the locale.'],
  Japanese: [' Assume the learner can already read hiragana and katakana; do not teach or transliterate these scripts.', ' Use kanji and kana without romaji, including names.'],
  Russian: [' Assume the learner can already read Cyrillic; do not teach or transliterate it.', ' Use Cyrillic without transliteration, including names; normal spelling defaults to no stress marks unless explicitly requested.']
};
const scriptAssumption = language => SCRIPT_RULES[language]?.[0] || '';
const scriptRule = language => SCRIPT_RULES[language]?.[1] || '';
// Story and chapter prose (PED-004).
export function storyInstructions(language, difficulty, description, locale = '') {
  const region = locale ? ` ${localeGuide(resolveLocale(locale))}` : '';
  const beginner = SIMPLIFY_LEVELS.has(difficulty);
  const scaffolding = beginner ? beginnerGuide(difficulty) : ADVANCED_LEVELS.has(difficulty)
    ? 'Write authentic native-adult prose without simplifying the surrounding narration or explaining unfamiliar words in context; let the reader infer meaning from the narrative.'
    : difficulty === 'B2' ? 'Use the natural range of words and constructions of this level; do not simplify the narration or explain words in the story. Keep everyday terms and expressions that naturally fit the scene, even when they are less frequent in general.'
    : 'Use familiar words and constructions for the surrounding narration. Keep everyday terms and expressions that naturally fit the scene, even when they are less frequent in general. Allow more precise vocabulary where the context is clear.';
  const plotClarity = CALIBRATE_LEVELS.has(difficulty) ? ' Keep the plot easy to follow at this level, with clear links between decisions and events.' : '';
  const rhythm = introductory(difficulty) ? '' : ' Vary the length of narrated sentences naturally — mix crisp short observations with longer connected sentences — instead of keeping every sentence the same length.';
  const upperFlow = difficulty === 'B2' || difficulty === 'N2' ? ' Let narrated sentences develop beyond short intermediate clauses with natural subordination and transitions, while keeping dialogue crisp.' : '';
  const richer = difficulty === 'C1' ? ' Make the language richer at this level, not the plot more tangled.' : '';
  const dialogueVoice = beginner ? '' : ' Include natural spoken exchanges where characters interact, and use first-person narration or natural pronouns when they fit the scene instead of repeating names in every sentence.';
  const guidanceVoice = LITERARY_LEVELS.has(difficulty) ? LITERARY_WRITER : (difficulty === 'B2' || difficulty === 'N2' || difficulty === 'C1' || difficulty === 'N1') ? ' Follow the perspective and tone in languagePlan.guidance when present, keeping contemporary standard language.' : '';
  return `You are LingoMage, a careful language-learning story writer. Write natural ${language} at the ${difficulty} level. Apply this level guide: ${description}${region} Use the self-selected level and languagePlan to guide vocabulary, grammar and reading support. Do not assume individual words are known. Follow scopeDescription, its structure first. ${USE_STORY_FACTS(language)} Prefer clear references and connected events.${beginner ? ' Keep people, objects and references easy to distinguish.' : ''} ${scaffolding}${plotClarity}${rhythm}${upperFlow}${richer}${dialogueVoice}${guidanceVoice} Planned vocabulary and grammar are optional practice focuses, not a whitelist; omit them when forced inclusion would harm natural prose. ${beginner ? 'Repeat a suitable focus only when natural. Skip any focus that makes the text harder.' : FOCUS_PRACTICE} Follow the meaning of topic and prompt but always write correctly: never copy their language mistakes or allude to them. Use languageExpectations as optional learner preferences for regional variety, register, spelling, or other language choices when relevant.${scriptAssumption(language)} Interpret topic as one freeform brief: it may contain the story premise, genre, tone or format, and also topics to explore such as a vocabulary domain, communication situations, grammar concepts, specific expressions, or a mixture. Use the practice text, when present on older stories, the same way. Something the learner asks in topic or prompt to practice is, unlike other focuses, not optional: honor it even where it is harder than the reading level, and keep the language around it within the level. Choose events, tenses and lines of speech in which it is the natural thing to say, and play out a situation they name. ${beginner ? 'Repeat a form or word they name only where natural.' : 'Aim for three varied uses of a form or word they name when the story allows.'} For a tense, tell that part of the story in it. Check this before answering. Do this without naming it or changing what the learner asked to happen. Use these useful details naturally when they fit this level; the brief is optional and may be empty. Prefer the requested difficulty for everything the learner did not ask for. Advance the narrative without forcing a cliffhanger. Give this part a satisfying ending as scopeDescription requires. Let the story finish naturally. Leave something open only when it matters to the story or the learner asks for it. End inside the moment unless the brief leads elsewhere. When a misunderstanding matters to the plot, give readers enough clues, appropriate to their level, to follow the beliefs that drive the scene and the actions they lead to. Let the misunderstanding carry forward if it serves the story. Keep established facts consistent across narration and dialogue, making changes clear. Return only one JSON object with canonical title and story. Do not supply glossary notes or reading annotations; the app requests contextual vocabulary notes and kanji readings separately. Preserve natural spelling, grammar and contextual usage.${scriptRule(language)}`;
}
// A chapter that follows others gets the learner's first story idea as one field of the story memory, not as its brief: as
// a brief of its own, the next chapter told that idea, and so the first chapter, again (PED-004).
export const followsChapters = op => op.kind === 'continue' || op.kind === 'rewrite' && op.target?.index > 0;
export function chapterInput({ topic, ...input }, follows) {
  if (!follows) return topic === undefined ? input : { topic, ...input };
  return { ...input, ...(topic || input.storyMemory ? { storyMemory: { ...(topic ? { originalIdea: topic } : {}), ...input.storyMemory } } : {}) };
}
const ORIGINAL_IDEA = 'storyMemory.originalIdea is what the learner asked for when the story began: background, except for its wishes about tone, format and practice.';
const NEXT_CHAPTER = 'prompt is the brief for this chapter; when it is empty, decide what happens next. Everything in storyMemory and recentProse has already happened: never tell it again. Unless prompt says otherwise, move on to a later time, another place or a new concern that grows out of it.';
// Every chapter that follows others, continued or rewritten.
const KEEP_MANNER = 'Keep the narrator, perspective, tense, tone, style and the way characters talk and address each other as the earlier chapters have them, unless prompt or the story itself calls for a change.';
export function chapterInstructions(language, difficulty, description, mode, locale = '') {
  return `${storyInstructions(language, difficulty, description, locale)} ${mode === 'continue' ? 'Write the next chapter after the supplied storyMemory and recentProse. ' + NEXT_CHAPTER : 'Rewrite only currentChapter as an alternate version; preserve continuity with preceding storyMemory and recentProse. CurrentChapter is the revision source, not preceding history. If prompt is empty, write a fresh telling that preserves the chapter’s main events and narrative role.'} ${KEEP_MANNER} ${ORIGINAL_IDEA} In storyMemory, arcs condense earlier events; events list later ones with importance, the characters involved (who), the earlier events that caused them (causes), the threads they touch and the characters who know about them (knownBy); beliefs are what characters think, and may be wrong. Keep major events, open threads and causes consistent, and let characters act only on what they know or believe. Honor narrative changes and closure requests in prompt.`;
}

// Explain, Explain further and More examples for selected text (PED-002).
export const helpInstructions = (action = 'initial', locale = '', explanation = 'en') => inLanguage(englishHelp(action, locale), explanation, locale);
function englishHelp(action, locale) {
  const resolved = locale ? resolveLocale(locale) : '';
  const common = 'Explain the exact selected passage in its original context. sourceText is canonical source text; start and end identify the selection using zero-based UTF-16 offsets, with end exclusive. Use the learner profile silently to adapt wording and examples. Use plain English and explain necessary grammatical terms. Do not restate the learner question or explain unrelated vocabulary. Assume Japanese kana and Russian Cyrillic are readable; do not teach character names or transliterate. Preserve Japanese script without romaji and Russian Cyrillic without Latin transliteration. Apply these rules to English, French, German, Japanese, Russian and Spanish, respecting regional preferences. State uncertainty when context is insufficient. followUp is a learner question about this selection.';
  if (action === 'detail') return `${common} Answer followUp about the same selection, building on previousExplanation without unnecessarily repeating it. If followUp is empty, add useful general detail. replacedAnswer, when present, is an earlier answer that the learner asked to replace. Answer again from another angle or with different examples, correct anything wrong in it, and never mention it or reuse its wording. Add a formation example or usage distinction when it helps. Use short English paragraphs without headings. Preserve Japanese in Japanese script without romaji. Return only the explanation text as paragraphs, optionally using **bold**, *italic*, or inline backtick code. Do not use headings, lists, links, images, HTML, or JSON.${resolved ? ` ${localeInterpretGuide(resolved)}` : ''}`;
  if (action === 'examples') return `${common} Return only one JSON object in this shape: {"examples":[{"sentence":"...","translation":"...","highlight":"..."}]}. Generate exactly three natural target-language sentences, each using the selection itself with the meaning or grammatical function it has here, not merely the same spelling. Each sentence must contain the selection itself: when it is a whole word, that same word (in any of its forms) in every sentence; a word showing a tense, mood, case or other grammatical form is shown as that same word in that form, never by other words with the same grammar; when it is a phrase or construction, that phrase or construction; never only a synonym or paraphrase. Make the three clearly different from each other and from the source sentence, never a copy of it with one word changed: a different situation and subject in each, unrelated to the story's, and different sentence patterns where the level allows (statement, question, negation, request, subordinate clause); never reuse one frame with only a word swapped. When the selection inflects, show it in a different natural form in at least two sentences (another person, number, tense, case or politeness level) as long as the meaning or function stays the same; keep the form of the source only where changing it would change that meaning or function. For a fixed phrase or idiom, keep its fixed words and vary only what the language lets change. When the selection is an ending, particle or other part of a word, demonstrate the function it has here, attached to different words, not another use of the same characters. Write for a reader at difficulty, following levelDescription when present, also where the profile names another level. Take sourceText as the measure of that level: each sentence is about as long as a typical sentence there, with words and structures as common or demanding as its own, neither simpler nor harder. At a beginner level that means one short, plain sentence of everyday words; at higher levels never fall back on bare beginner sentences, but give each one the detail, connectors or clauses usual at that level. When followUp is not empty, it says what the learner wants examples of, starting from the selection: all three sentences show exactly that, and it takes precedence over the rules above about containing the selection, its forms and variety. Change the part of the selection it asks to change, differently in each sentence, and keep the rest; the highlight is then the whole word, phrase or construction that shows what was asked. Never repeat a sentence already given in previousExplanation. translation is the meaning of the whole sentence in English, never a rewording in the language being learned. For highlight, copy from the sentence the selected word, phrase or construction as it appears there; for an ending, particle or other part of a word, copy the whole word that carries it. The highlighted text must occur exactly once in its sentence, also counting letters inside other words; check this and reword the sentence when it occurs twice. Before answering, check that every highlight is the selected word or phrase or a form of it (for part of a word, the whole word carrying it; with followUp, what it asks for) and occurs once, and replace any sentence that fails. Use canonical target-script sentence text without reading annotations or transliteration; the app requests Japanese kanji readings separately. Preserve natural spelling and grammar, and match the learner profile and language preferences. Russian stress marks are absent by default but allowed if explicitly requested.${resolved ? ` ${localeGuide(resolved)}` : ''}`;
  return `${common} Return only one JSON object in this shape: {"contextStart":0,"contextEnd":1,"contextTranslation":"","explanation":"..."}. Choose the contiguous source excerpt needed to understand the selection, usually a clause or sentence, containing the entire selection. Return its absolute UTF-16 boundaries in sourceText; do not rewrite or reproduce the excerpt. Include an English contextTranslation only when it adds understanding beyond the explanation; otherwise use an empty string. If followUp is non-empty, answer that specific learner question about the selection directly in one short paragraph. Otherwise explain directly what the selection means or does here in one short paragraph. Identify its containing word and underlying form when useful. A fragment may have no independent translation: explain its function rather than inventing a standalone meaning. Reserve expanded formation rules, grammatical terminology and usage distinctions for follow-ups unless followUp asks for them.${resolved ? ` ${localeInterpretGuide(resolved)}` : ''}`;
}

// Every editing mode shares a checkpoint and request kind (PED-004). Intermediate levels are edited only when the
// device's level check (js/generation/level-analysis.js) finds the draft outside their range. A2 and N4 are edited
// only when it reads harder: simplifying a draft that fits pushed it below the level or changed nothing, and an easy one
// suits readers who have just finished A1 or N5, while enriching it made it too hard. Without a check they are edited.
// B2, C1 and C2 drafts are enriched unless they already reach the reference line of their level: some models write short
// plain sentences whatever they are told, others reach the level at once, and enriching those took them far past it.
// A C1 draft far above its line is made easier instead (tooHard, js/generation/level-analysis.js).
// An N1 draft is also kept, and otherwise gets the general edit without naming what is plain.
const ADVANCED_LEVELS = new Set(['C1', 'C2', 'N1']);
export const POLISH_LEVELS = new Set([...ADVANCED_LEVELS, ...SIMPLIFY_LEVELS]);
export const CALIBRATE_LEVELS = new Set(['B1', 'B2', 'N3', 'N2']);
const easedC1 = (difficulty, findings) => difficulty === 'C1' && findings?.reads === 'harder';
// Whether a finished draft gets the editing request; `check` is the level check's result, or null without one.
const LINE_LEVELS = new Set(['B2', 'C1', 'C2', 'N1']);
const reachesLevel = (difficulty, check) => LINE_LEVELS.has(difficulty) && check?.summary?.reaches === true && !(difficulty === 'B2' && check.summary.reads === 'harder') && !check.summary.tooHard;
export const needsPolish = (difficulty, check = null) => !reachesLevel(difficulty, check) && (POLISH_LEVELS.has(difficulty) && !(SIMPLIFY_LEVELS.has(difficulty) && !introductory(difficulty) && ['inside', 'easier'].includes(check?.summary?.reads)) || CALIBRATE_LEVELS.has(difficulty) && (difficulty === 'B2' || ['harder', 'easier'].includes(check?.summary?.reads)));
// What the editor is told about the draft. At C2 it only learns which part of a draft below the reference line
// is too plain, because the measures say little about what makes a C2 text good; at C1 and N1 it also learns that a text
// reads too easy.
export function polishFindings(difficulty, check = null) {
  const findings = check?.findings;
  if (difficulty === 'C1' && findings?.ease) return {reads: 'harder', ...findings.ease};
  if (difficulty === 'B2' && findings?.reads !== 'harder' || ['C1', 'C2'].includes(difficulty) && findings?.enrich) return {reads: 'easier', ...findings?.enrich};
  if (!findings || LITERARY_LEVELS.has(difficulty)) return null;
  if (findings.reads === 'easier' && !SIMPLIFY_LEVELS.has(difficulty)) return {reads: 'easier'};
  if (ADVANCED_LEVELS.has(difficulty)) return null;
  const {wordsAboveLevel, hardestSentences} = findings, sentenceLength = LENGTH_LEVELS.has(difficulty) && findings.sentenceLength;
  return wordsAboveLevel.length || hardestSentences.length || sentenceLength ? {reads: CALIBRATE_LEVELS.has(difficulty) ? 'harder' : 'check', ...(sentenceLength ? {sentenceLength} : {}), wordsAboveLevel, hardestSentences} : null;
}
const USE_FINDINGS = difficulty => `findings comes from an automatic check of this draft against word lists: wordsAboveLevel are words it places above ${difficulty}, and hardestSentences the sentences most in need of work. It can be wrong: ignore names, and words any ${difficulty} reader surely knows. Work through the rest one by one. Replace each word with an easier one, or drop it together with its detail. Keep it only when the scene cannot do without it or it is marked planned; then use the same word each time, at least twice, and make its meaning clear from the action. Rework each listed sentence, and do not bring in other hard words.`;
// C1 prose stays adult prose: no word is repeated or explained for the reader's sake, unlike below C1.
const USE_FINDINGS_C1 = 'findings comes from an automatic check of this draft against word lists: wordsAboveLevel are its rarest words, and hardestSentences the sentences most in need of work. It can be wrong: ignore names. Where the narration piles up rare words, put the more usual word a native writer would also choose; keep a rare one that names exactly what the scene needs or is marked planned, and do not explain it. Rework each listed sentence, and do not bring in other rare words.';
const SHORTEN = difficulty => `sentenceLength says that sentences of the narration are too long for this level: how many words they average, and how many they should average at most. ${introductory(difficulty) ? 'Shorten most of them, not only those listed: one action each, and nothing the reader already knows or can do without.' : !SIMPLIFY_LEVELS.has(difficulty) ? 'Bring the average close to that, not far below it: go through the whole narration and divide every sentence that runs well past it, where a new thought begins. Keep sentences near it whole, with the links between their actions, so that the narration still flows and does not turn into a row of short statements.' : 'Bring the average down to that, not only in the sentences listed: split those that hold more than two parts, and drop what the reader already knows or can do without. Two short actions joined by an everyday link may stay together.'}`;
// An easier text must still tell the same scene: edits used to add lines of speech and turn one movement into another.
// A learner's own request outlives the edit (PED-004), whatever the level rules and check findings ask.
const KEEP_REQUESTS = 'What the learner explicitly asks for in topic or prompt survives this edit: every requested word, form, tense, situation, event and wish stays, even where it is harder than the level or another instruction here would change or drop it. Make the language around it easier or plainer instead.';
const SAME_SCENE = 'Tell exactly what the draft tells. Add no line of speech, action, object, feeling or explanation that is not in it; the only additions allowed are a few words that make a hard word clear and, where a reader could not tell who speaks, a short piece of narration that says so. Keep it a story: never put a speaker’s name in front of a line as in a play, unless the draft does. Let each person say the same things as before, in easier words; a long line may become two sentences. When you replace a verb, the new one must show the same movement or act: if no easier word does, keep the original.';
// Which part of a B2, C1 or C2 draft is too plain (plainParts, js/analysis/level-check.js): asking for the other one too
// brings showy words into a draft whose sentences are short. Without a check both are asked for.
const onlyPlain = (findings, part) => findings?.plain?.length === 1 && findings.plain[0] === part;
// How strongly (strengthOf, js/generation/level-analysis.js): the amount of work is named, because a model reads "slightly
// too plain" loosely. 'clear' and a missing strength keep the wording above.
const SLIGHT = ' The draft is already close to the level, so this is a light edit: choose the few places where the narration is plainest, about one sentence in five, change only those, and leave every other sentence exactly as it is, word for word.';
const FAR = findings => ` The draft is far below the level, so a few changes are not enough: rework nearly every sentence of the narration, always with what the draft already says.${findings.sentenceLength ? ' Before you answer, count the words of the narrated sentences; if they still average clearly fewer than usual, join more of them.' : ''}`;
const slight = findings => findings?.strength === 'slight';
const LENGTHEN_SLIGHTLY = ' sentenceLength says how many words the sentences of the narration average now, and how many they usually average in texts of this level. Move only a little toward the usual one: join two short sentences that belong together in those few places.';
const LENGTHEN = ' sentenceLength says how many words the sentences of the narration average now, and how many they usually average in texts of this level. Work through the whole narration and bring the average clearly closer to the usual one, but not past it: join actions and circumstances that belong together, and keep a short sentence where it carries weight.';
const KEEP_WORDS = ' The words of the draft already suit the level: keep them, and change one only where a joined sentence needs it.', KEEP_SENTENCES = ' The sentences of the draft are already long enough: do not make them longer.';
const NOTHING_NEW = ' Change only how the draft is told: add no thought, feeling, explanation, action, line of speech or closing sentence that is not in it, and never state what the scene already shows.';
const plainNote = findings => `${onlyPlain(findings, 'sentences') ? KEEP_WORDS : onlyPlain(findings, 'words') ? KEEP_SENTENCES : ''}${findings?.plain && findings.sentenceLength ? slight(findings) ? LENGTHEN_SLIGHTLY : LENGTHEN : ''}${slight(findings) ? SLIGHT : findings?.strength === 'far' ? FAR(findings) : ''}`;
const CALIBRATE = {
  harder: (difficulty, findings) => `The draft reads harder than texts written for ${difficulty}. Make only that easier: rarer words, long or nested sentences, unclear references. ${difficulty === 'C1' ? USE_FINDINGS_C1 : USE_FINDINGS(difficulty)}${findings?.sentenceLength ? ` ${SHORTEN(difficulty)}` : ''} ${SAME_SCENE} Leave everything else as it is, and do not make the story childish.${difficulty === 'C1' ? ' It stays fiction for adult readers: keep its idioms, irony and what it leaves unsaid.' : ''}`,
  easier: (difficulty, findings) => `${difficulty === 'B2' ? 'The language of the draft is plainer than that of' : 'The draft reads easier than'} texts written for ${difficulty}. Bring its language up to that level and no further: ${onlyPlain(findings, 'words') ? '' : `join choppy sentences of the narration with conjunctions, relative and other subordinate clauses that are usual at ${difficulty}, `}${onlyPlain(findings, 'sentences') ? 'and ' : ''}leave lines of speech as short as people say them${onlyPlain(findings, 'sentences') ? '' : ', and replace vague or over-repeated basic words with more exact everyday ones'}.${plainNote(findings)} Keep what happens as easy to follow as it is, with no rare words and no ornament.${difficulty === 'B2' ? NOTHING_NEW : ''}`
};
const KEEP_USED_FOCUSES = 'keep languagePlan words and grammar focuses the story uses', KEEP_NATURAL_FOCUSES = 'keep languagePlan words and grammar focuses where natural';
const STORY_FIRST = ' This rule comes before every other one here: change how the story is told, never what it tells. The edited story keeps every event of the draft, in the same order, time and place; every line of speech, with its speaker and meaning; and the same ending. Only a small descriptive detail that nothing else depends on may go. Add no event, action, line of speech or detail. If the level cannot be reached without breaking this rule, stay closer to the draft.';
// B1 and N3 only, so far: a draft-first story is told neither a length nor to stay in one place, because blind readers
// found stories told a length less engaging. The other steps need no scene text either: the plan holds no events, and the
// level edit keeps those of the draft (PED-004).
const FREE_DRAFT_LEVELS = new Set(['B1', 'N3']);
export const draftStepInput = input => FREE_DRAFT_LEVELS.has(input?.difficulty) ? { ...input, scopeDescription: undefined } : input;
const LITERARY_POLISH = ' Do this in the narrator’s own voice, which decides how long and how dense sentences are: sharpen it and each speaker’s own way of talking, so that a reader could tell them apart without names. Protect the motive or feeling the story leaves unsaid: never state it or hint at it more loudly, and cut or replace any sentence that names or explains what the scene already shows, above all near the end.';
// storyFirst: the level edit of a draft-first story, which must never change what the story tells.
export function polishInstructions(language, locale = '', difficulty = '', findings = null, { storyFirst = false } = {}) {
  if (storyFirst) {
    const edit = polishInstructions(language, locale, difficulty, findings).replace(KEEP_USED_FOCUSES, KEEP_NATURAL_FOCUSES);
    return (FREE_DRAFT_LEVELS.has(difficulty) ? edit.replace('Apply levelDescription and scopeDescription.', 'Apply levelDescription.') : edit) + STORY_FIRST;
  }
  const region = locale ? `${localeGuide(resolveLocale(locale))} ` : '', literary = LITERARY_LEVELS.has(difficulty);
  if (SIMPLIFY_LEVELS.has(difficulty)) return `Edit the title and story for a ${difficulty} reader of ${language}. ${region}Apply levelDescription and scopeDescription. ${beginnerGuide(difficulty)} Check every sentence for difficult words, grammar, unclear references and misspelled or malformed words. Split, replace, shorten or rearrange paragraphs as needed. ${introductory(difficulty) ? SIMPLE_EDIT : 'Keep already accessible wording, and do not go below the level: simple links, everyday past forms and sentences with two clear parts stay.'}${findings ? ` ${USE_FINDINGS(difficulty)}` : ''}${findings?.sentenceLength ? ` ${SHORTEN(difficulty)}` : ''} ${SAME_SCENE} ${KEEP_PAYOFF} ${KEEP_REQUESTS} Delete an unnecessary or incoherent detail instead of inventing a replacement. Keep the central event, names, order of events, continuity, outcome and any open thread. Preserve the learner’s intent and compatible languageExpectations. Keep suitable practice forms where natural. ${language === 'Japanese' ? 'Use kanji and kana without romaji or readings. ' : ''}Return only one JSON object with title and story.`;
  if (CALIBRATE_LEVELS.has(difficulty) || easedC1(difficulty, findings)) return `Edit the title and story for a ${difficulty} reader of ${language}, as a native writer of ${language}. ${region}Apply levelDescription and scopeDescription. ${(CALIBRATE[findings?.reads] || CALIBRATE.harder)(difficulty, findings)} ${KEEP_PAYOFF} ${KEEP_REQUESTS} Keep the plot, characters, names, perspective, tone, order of events, continuity, open thread and about the same length, and keep languagePlan words and grammar focuses the story uses. Follow languageExpectations and any wish about style or tone in topic or prompt. Correct any misspelled or malformed word. ${language === 'Japanese' ? 'Use kanji and kana without romaji or readings. ' : ''}Return only one JSON object with title and story.`;
  return `You are a literary editor and a native writer of ${language}. The supplied story was written for advanced learners and its ${onlyPlain(findings, 'sentences') ? 'sentences are' : 'language is'} ${slight(findings) ? 'a little ' : findings?.strength === 'far' ? 'much ' : ''}too plain. Revise the language so that it reads like fiction for adult native readers.${onlyPlain(findings, 'sentences') ? '' : ` In ${slight(findings) ? 'a few sentences of narration' : 'most sentences of narration and dialogue'}, find the plainest wording and replace it with what a skilled native author would write: an idiom, a set phrase, a figurative use, a more exact and less common verb or adjective, or a denser construction.`}${onlyPlain(findings, 'words') ? '' : ` Develop ${slight(findings) ? 'a few' : findings?.strength === 'far' ? 'nearly all' : 'most'} narrated sentences with ${difficulty === 'C1' || findings?.plain ? 'subordinate clauses or participles' : 'subordinate clauses, participles or natural asides'} where a skilled native writer would, varying sentence length and keeping short sentences for emphasis rather than stringing plain short statements together.`}${plainNote(findings)}${difficulty === 'C1' || findings?.plain ? NOTHING_NEW : ''}${literary && !slight(findings) ? LITERARY_POLISH : ''}${findings?.reads === 'easier' && !findings.plain ? ` An automatic check finds this draft easier than texts written for ${difficulty}, so go further than you otherwise would.` : ''} ${region}${KEEP_PAYOFF} ${KEEP_REQUESTS} Keep the plot, characters, names, perspective, tone, paragraph order, regional variety and about the same length, and keep languagePlan words and grammar focuses the story uses. Follow languageExpectations and any wish about style or tone in topic or prompt, even where that means changing less. Correct any misspelled or malformed word. Every change must be natural in its context: ${literary ? 'archaic, ornate, official or colloquial wording only where it belongs to that voice' : 'no archaic or ornate wording'}, no jargon, no pile-up of idioms. ${language === 'Japanese' ? 'Use kanji and kana without romaji or readings. ' : ''}Return only one JSON object with title and story.`;
}
export const polishInput = (input, languagePlan, prose, findings = null) => ({kind: 'polish', ...(SIMPLIFY_LEVELS.has(input.difficulty) || CALIBRATE_LEVELS.has(input.difficulty) || easedC1(input.difficulty, findings) ? {levelDescription:input.levelDescription, scopeDescription:input.scopeDescription} : {}), language: input.language, languageCode: input.languageCode, difficulty: input.difficulty, languageExpectations: input.languageExpectations || '', topic: input.topic || '', prompt: input.prompt || '', languagePlan, ...(findings ? {findings} : {}), title: prose.title, story: prose.story});

// Draft-first stories (PED-004, docs/architecture/generation-pipeline.md): at these levels a new story starts as a
// plain request that knows nothing of the language plan, which is made at the same time. A language edit then places the
// plan's words where the draft has room for them, and a level edit follows only when the level check finds the text outside
// its level. The core wording is the one compared in blind rounds (2026-12-19); the ending and the names were added after them. What only some learners set is sent only then.
export const DRAFT_FIRST = 'draft-first';
const DRAFT_FIRST_LEVELS = new Set(['A1', 'A2', 'B1', 'N5', 'N4', 'N3']);
export const storyMethod = (kind, difficulty) => kind === 'create' && DRAFT_FIRST_LEVELS.has(difficulty) ? DRAFT_FIRST : '';
// 'easier' concerns B1 and N3 only: the beginner editor simplifies, and an easy text suits A2 and N4. Without a check
// a beginner story is edited, as it is in the other method.
export function needsLevelEdit(difficulty, check = null) {
  const reads = check?.summary?.reads;
  if (!['inside', 'harder', 'easier'].includes(reads)) return SIMPLIFY_LEVELS.has(difficulty);
  return reads === 'harder' || (reads === 'easier' && !SIMPLIFY_LEVELS.has(difficulty));
}
export const DRAFT_INSTRUCTIONS = 'Reply only with a JSON object with the keys "title" (string), "story" (string) and "names" (every name used in the story, of people, animals and places, spelled as in the story, as an array of strings). The story holds the story text alone, without translations, readings, glossary or notes.';
const ANY_TENSE = 'Narrate in the present or in the past, whichever suits the story.';
const FRENCH_PAST = 'In the past, use the passé composé and the imparfait, never the passé simple.';
// At A2 only past forms that are easy to trace back to their verb (docs/languages/german.md). The A2 guide says the same.
const GERMAN_PAST = 'In the past, use the Präteritum only of sein, haben, modal verbs, regular verbs and the irregular kommen, gehen, geben, finden, sehen, stehen, bleiben and nehmen; tell the rest with these. Speakers use the Perfekt. Use words that show when things happen.';
// Without a region, Spanish came out as in Spain and English as in Britain, and the edits keep the draft's words.
const draftRegion = code => code?.includes('-') ? localeGuide(code) : '';
export function draftInput(input, recentNames = [], seed = '') {
  const { avoidNames } = planInput(input, 'create', '', recentNames), length = chapterLength(input.languageCode, input.difficulty);
  const pov = seed ? draftPerspective(input.difficulty, seed) : '';
  const past = input.language === 'French' && ['A2', 'B1'].includes(input.difficulty) ? FRENCH_PAST : input.language === 'German' && input.difficulty === 'A2' ? GERMAN_PAST : '';
  const tense = storyTense(input.language, input.difficulty, seed);
  return [`Write a story for a learner of ${input.language} at ${/^N[1-5]$/.test(input.difficulty) ? 'JLPT' : 'CEFR'} level ${input.difficulty}.`,
    input.topic ? `Prompt: ${input.topic}\nFollow the prompt, also where it differs from the lines below.` : '',
    input.languageExpectations ? `Wishes about language and style: ${input.languageExpectations}` : '',
    draftRegion(input.languageCode),
    pov ? `Tell the story in ${pov}, unless the prompt asks for another perspective.` : '',
    [tense ? `Tell the story in the ${tense}, unless the prompt asks for another tense.` : past && ANY_TENSE, past].filter(Boolean).join(' '),
    FREE_DRAFT_LEVELS.has(input.difficulty) ? '' : `Write a single scene: one place and one continuous stretch of time, with no time jumps, roughly ${length.range.join('–')} ${length.unit} in all.`,
    'Give the story an ending, even a partial one; other things may stay open.',
    'Choose fresh, varied everyday names rather than textbook defaults.',
    avoidNames ? `Do not use these names for people, animals or invented places: ${avoidNames.join(', ')}.` : ''].filter(Boolean).join('\n');
}
// The plan of a draft-first story has not seen the story, so its guidance counts only where it lists what to practice after
// gaps in the learner's own writing; other notes described a scene of their own.
export const languageGuidance = plan => /^\s*Priority focuses/i.test(plan?.guidance || '') ? plan.guidance : '';
export const editorPlan = plan => ({ vocabulary: plan.vocabulary, grammar: plan.grammar, ...(languageGuidance(plan) ? { guidance: plan.guidance } : {}) });
const PLACE_WORDS = 'Use a word, phrase or sentence in languagePlan.vocabulary only where it can replace or join something the draft already says; otherwise leave it out. Never add a sentence, action, event, character or remark to carry a word. Keep the draft’s tense, unless a simpler one is needed to reach the level.';
const PLACE_GRAMMAR = 'Use a construction in languagePlan.grammar only where something the draft already says can take it naturally; never add a sentence, action or remark for it.';
const FIX_CONTRADICTIONS = 'One exception to every rule above about keeping the draft or adding nothing: where the draft contradicts itself, or tells something that could not happen as told, change what is needed to make it consistent, in as few words as possible, and nothing else. A surprise, a joke, a motive left unsaid or a misunderstanding that makes sense in the scene is not a contradiction.';
const KEEP_FREE_TELLING = 'The draft was written for topic and may tell it freely: never change or add anything only to match topic more exactly.';
export const languageEditInstructions = (input, languagePlan, locale = '') => [
  `Edit the title and story as a native writer of ${input.language}. Do not make the language easier or harder: a later step adjusts its level. ${PLACE_WORDS} Keep the plot, characters, names, order of events, humor, voice, what people say, the ending and about the same length. Preserve the turn, its consequence and any detail whose return gives the ending its meaning. What the learner explicitly asks for in topic or prompt stays. Correct any misspelled or malformed word.`,
  locale ? localeGuide(resolveLocale(locale)) : '', input.languageExpectations ? 'Follow languageExpectations.' : '', input.language === 'Japanese' ? 'Use kanji and kana without romaji or readings.' : '',
  `Return only one JSON object with title and story. ${PLACE_GRAMMAR} ${FIX_CONTRADICTIONS} ${KEEP_FREE_TELLING}`,
  languageGuidance(languagePlan) ? `Follow languagePlan.guidance only as far as these rules allow. ${FOCUS_PRACTICE}` : ''].filter(Boolean).join(' ');
export const languageEditInput = (input, languagePlan, prose) => ({ kind: 'language-edit', language: input.language, languageCode: input.languageCode, topic: input.topic || '', ...(input.languageExpectations ? { languageExpectations: input.languageExpectations } : {}), languagePlan: editorPlan(languagePlan), title: prose.title, story: prose.story });

// Language plan before prose.
// PED-004: a plan is guidance, not proof of proficiency or a mandatory word list.
// Language gaps (PED-004): mistakes in a brief written in the target language choose the focuses. They are never shown or corrected:
// the model lists them first in `gaps`, so that it looks for them, and decodePlan drops that field.
// The planner chooses grammar from the list of the language and level (js/generation/grammar-topics.js); decodePlan drops
// any other focus. ASKED marks what the learner asked for, which may be outside the list.
export const ASKED = 'asked';
const GRAMMAR_TOPICS = `grammarTopics lists the grammar taught at this level. Choose every grammar focus from it: topic is the id of the entry, and focus names the part of that entry to practice, never anything beyond it. Choose entries whose use the situation, people and time of the brief call for anyway, and none that levelDescription rules out; when none fits, or there is no list, leave grammar empty. earlierGrammar lists the grammar of the levels below, which the learner should have mastered: choose from it only what a gap names. Only a construction the learner explicitly asks to practice may come from outside both lists: its topic is then “${ASKED}”. `;
// One goal for the story, chosen before the words and grammar so that these serve it (js/generation/grammar-topics.js). Only the
// planner knows it: where it plans the events, it lets one of them show the goal.
const COMMUNICATIVE_GOAL = ` communicativeGoals lists what people do with language at this level. Once gaps is filled, choose as communicativeGoal the one entry that the situation of the brief calls for most naturally: topic is its id, and focus says in a few English words what it is about here. If the learner explicitly asks to practice doing something of this kind, that is the goal, with “${ASKED}” as topic when no entry covers it. Then prefer the vocabulary and grammar that someone doing this needs, within all other rules for choosing them; explicit practice wishes and gaps still come first. When no entry fits, or there is no list, communicativeGoal is null. Never change the brief to suit a goal.`;
const SHOW_GOAL = ' When there is a communicativeGoal, let one of the events that matter show a character, or the narrator, doing it.';
const planStart = story => `Plan language for a reading story from the supplied reading level, language-specific guide, narrative brief, scope and context. The level is the learner’s own choice, not assessed proficiency: never assume which words are known. Return only JSON with, in this order, gaps (up to four {wrote, correct, topic} objects, usually none), communicativeGoal (one {topic, focus} object, or null), vocabulary (up to five {word, meaning} objects), grammar (up to two {topic, focus, explanation} objects), ${story ? 'guidance (a short English string), and story (an object described at the end)' : 'and guidance (a string, empty unless the rules below ask for “Priority focuses:”)'}. Headwords use the target language; each meaning is a short contextual English gloss, and each explanation one short English sentence. For Japanese only, give every headword that contains kanji a reading field with the hiragana reading of the whole headword, its kana included; omit reading for kana-only headwords. For Russian only, give every headword a reading field that repeats it with a combining acute (U+0301) after the stressed vowel of each polysyllabic word; the letter ё already indicates stress, and word itself stays unmarked. Omit reading for other languages. First fill gaps from the learner’s own writing: prompt when it is not empty, otherwise topic. If it is not written mainly in the story’s language, gaps is empty, whatever mistakes it contains. Otherwise compare it, word by word, with how a careful native writer would put it, and list each mistake in grammar that an entry of grammarTopics or earlierGrammar covers, with the id of that entry as topic. Leave out every other mistake, such as a wrong or misspelled word or grammar that no entry covers. One slip is enough. Do not count correct but simple wording, note form, punctuation, names or accepted regional usage.${COMMUNICATIVE_GOAL} ${GRAMMAR_TOPICS}`;
const FLAG_TERMS = ' Use guidance to flag any potentially unfamiliar scene terms that matter to understanding what happens and suggest a nearby clue in simpler language, such as an action or concrete detail, especially at beginner levels.';
const PLAN_PRACTICE = 'After anything the learner explicitly asks to practice, planned first, these gaps come before any other focus, the most useful first, always in the correct form and within the limits given: put each construction in grammar, named by the rule that was broken, no broader and no narrower (the auxiliary, case, particle, preposition or word order, not a broad topic such as past tense, and without the tense, modal or other details that merely stood beside it: for a verb wrongly placed after a conjunction, verb-final order in that clause, in whatever tense fits). Whenever there are gaps, guidance must begin with “Priority focuses:” and list every gap as the exact construction with two or three correct forms that suit this story, asking for each in about three natural sentences with different verbs or nouns, spread over the text, and, where a tense or form is commoner in speech, in dialogue. Without gaps, do not write “Priority focuses”. Never mention a mistake, a correction or the learner’s wording in any other field, and never let a gap change the plot or make a character speak wrongly. For the remaining places, choose useful focuses that fit the narrative; fewer or none are allowed, and the writer may omit any that would sound forced. Set no quotas of words or sentences.';
// Not for C1, C2 and N1, whose writer is told not to simplify or explain; B2 keeps only the clear references and everyday terms.
const PLAN_SUPPORT = ' Prefer familiar surrounding language and clear references. Keep everyday terms and expressions that naturally fit the scene, even when they are less frequent in general.';
export const PLAN_INSTRUCTIONS = planStart(true) + PLAN_PRACTICE + PLAN_SUPPORT + FLAG_TERMS;
const LITERARY_PLAN = ' After any “Priority focuses:”, use guidance to give the writer, in at most five short sentences: the narrative voice: that of the earlier prose when there is any, else one the learner asks for, else either the voice in suggestedVoices that fits the brief best or an equally distinctive voice you invent in suggestedPerspective that fits the brief even better (never fall back on a plain, neutral, or dry/wry default narrator); where natural, how speakers differ in register or where a shift of register adds nuance (optional — use only when the scene invites it); and the one important motive or feeling that nobody states, with two or three concrete details that together point a first-time reader to it and to nothing else. Who people are, what happens and what is at stake are never the unstated part. Choose vocabulary whose tone, register or connotation matters here, not rare words. The learner sees vocabulary and grammar before reading, so these must not give away what stays unstated.';
// The story plan (PED-004): facts only, in English for every language, so that invention and language are separate
// steps and nothing in it can be translated sentence by sentence. Limits keep easy levels to few people and events.
const STORY_LIMITS = {introductory: [2, 3, 5], beginner: [3, 4, 6], intermediate: [4, 6, 8], advanced: [5, 8, 10]};
// Every level: confusing stories began as events without a cause.
const STORY_LOGIC = ' Give every character who speaks a name, unless the brief wants them unnamed. Keep motives, knowledge and physical action consistent, with enough clues to understand consequential mistakes.';
const storyPlan = difficulty => {
  const [people, scene, chapter] = STORY_LIMITS[introductory(difficulty) ? 'introductory' : SIMPLIFY_LEVELS.has(difficulty) ? 'beginner' : ADVANCED_LEVELS.has(difficulty) ? 'advanced' : 'intermediate'];
  return ` story holds the facts of this part for the writer, always in English whatever the story’s language: names (a list of every name used, of people, animals and places, spelled exactly as in the story, in its own language and script; choose fresh, varied everyday names usual for the story’s language and locale rather than generic textbook defaults; when avoidNames is present, do not reuse those names for characters the learner’s brief does not name, and always keep any name the learner’s brief asks for, even in another grammatical form), characters (up to ${people} short notes: who they are), goal (what the main character wants now), turn (choose a development worth reading for its surprise, humor, tension or emotional consequence, in keeping with the brief: it changes what someone wants, believes, risks or can do, and grows from the situation), payoff (one small object, remark or detail introduced early that returns at the end with a new meaning, or an empty string${SIMPLIFY_LEVELS.has(difficulty) ? '; at this level, only when it needs no extra person, object or harder language' : ''}), events (up to ${scene} short notes in order for a scene, up to ${chapter} for a chapter), and openThread (something else that may stay unsaid, undecided or unknown after the ending, or an empty string; never a plan to meet or do it again another time, unless the brief is about one). The last event is the outcome of the turn, even a partial one. Spend events on what changes, not on the steps of one action; after the turn, let at least one event show what the new situation leads to. Write notes of a few words, never sentences to be translated, dialogue, description or wording for the story. Plan only events that can be told in the words and grammar of this level, with concrete actions and no more people or objects than needed.${SHOW_GOAL}${STORY_LOGIC} Follow the learner’s brief, storyMemory and recentProse exactly where they say what happens.`;
};
const PLAN_TENSE = ' When narrationTense is present, the story is told in that tense, unless the brief asks for another: choose no grammar that needs another one, unless the learner explicitly asks to practice it or a gap names it.';
const PLAN_ALONE = ' The story is written separately, from the same brief, and you do not see it: plan words and grammar only, never what happens.';
// PED-005: words from the learner's own lookup history; a lookup shows interest or difficulty, never that a word is unknown.
const LOOKED_UP = ' lookedUpWords are the words, phrases and sentences this learner has looked up most while reading, as they stood in the text, with a meaning where one is known. Choose vocabulary as you would without this list. Then, where one of these belongs just as naturally in a story on this topic at this level, let it take the place of a word you chose, never of an explicit practice wish or a gap, and within the same limit; give a word in its dictionary form and a phrase or sentence as it stands, with the meaning it would have there. Most of them usually have nothing to do with the topic: ignore every one that a story on it would not need anyway, and every one that would have to be forced in. An unfitting list is never a reason to plan fewer words or none, and vocabulary never holds more than five.';
const B2_VOICE_PLAN = ' When suggestedPerspective and suggestedTones are present, use guidance (one or two short sentences, after any Priority focuses) to set suggestedPerspective and the tone from suggestedTones that fits topic and languageExpectations most naturally; any wish about perspective, tone or format in topic or languageExpectations comes first, and never force a mismatch. Where the situation naturally has a formal and an informal side, note that plain contrast; never make the story depend on catching irony.';
const C1_VOICE_PLAN = ' When suggestedPerspective and suggestedTones are present, use guidance (one or two short sentences, after any Priority focuses) to set suggestedPerspective and the tone from suggestedTones that fits topic and languageExpectations most naturally; any wish about perspective, tone or format in topic or languageExpectations comes first, and never force a mismatch. Keep contemporary standard language rather than archaic or theatrical style; where the topic and chosen tone naturally invite it, you may also note one mild register shift or recoverable ironic or humorous moment, without making the plot depend on catching it.';
const upperVoicePlan = difficulty => difficulty === 'B2' || difficulty === 'N2' ? B2_VOICE_PLAN : difficulty === 'C1' || difficulty === 'N1' ? C1_VOICE_PLAN : '';
// A later chapter plans new words (PED-004): the warm-up shows them, and the words of earlier chapters were already there.
const PLANNED_BEFORE = ' plannedBefore lists the vocabulary already planned for earlier chapters: plan none of it again, unless the learner explicitly asks to practice it or it corrects a gap.';
// The storyline (PED-004): what a later chapter is a step in. Chapters planned without one were complete small stories
// after which nothing had changed. It is kept in the plan and handed to the next one; only the planner sees it.
const STORYLINE = ' For this chapter, story begins with one more field, storyline, an object of short English notes that only the planner of later chapters sees: question (what a reader of this story wants to find out next, as large or small as suits its genre and tone), change (what is different after this chapter, so that the next one could not have come before it), next (where this may lead) and pattern (in general words, without names: the mood of this chapter, what sets it going, who acts and how it turns out). Decide it first, and let goal, turn and events bring the change about. Pass over time in which nothing happens.';
const CARRY_STORYLINE = ' The storyline in the input was planned with the chapter before: follow it, or leave it for something better that has grown out of the story. When its question has been answered, find a new one. Without one, find the question in what originalIdea, storyMemory and recentProse leave unsettled. prompt always comes first.';
// Asked only to vary the chapters, the planner repeated one conflict; it needs to see what the earlier ones were like.
const VARY_PATTERN = ' earlierPatterns says what the chapters before were like, the newest last: give this one a clearly different pattern, in its mood, in what sets it going and in who acts, and never let the same person make the same move again. Different does not mean more dramatic: a chapter may be tense, funny, calm, strange or sad, as the story allows.';
const BRING_BACK = ' Prefer the people the story already has to new ones, and come back in time to those who matter and to what earlier chapters left open.';
const NAME_RETURNING = ' When someone who has had no name returns and matters again, let the story give the name in passing and use it from then on, unless being nameless is the point.';
// What the plan is for, when it is not a new story: its input does not say so itself.
const PLAN_PART = {
  continue: ` This plan is for the next chapter of a story already under way. ${NEXT_CHAPTER} ${KEEP_MANNER} ${ORIGINAL_IDEA} Prefer vocabulary that recentProse does not use.${STORYLINE}${CARRY_STORYLINE}${BRING_BACK}${NAME_RETURNING}`,
  rewrite: ` This plan is for another version of currentChapter, not for a new chapter. Follow prompt where it asks for a change; otherwise keep the chapter’s main events and its part in the story. Never retell what storyMemory or recentProse already told. ${KEEP_MANNER} ${ORIGINAL_IDEA}${STORYLINE}${CARRY_STORYLINE} Describe in change what currentChapter does as you plan it here.${NAME_RETURNING}`
};
// kind: the operation the plan is for. story: false for a draft-first story, whose plan holds language only; lookedUp: its input carries lookedUpWords;
// plannedBefore, earlierPatterns: its input carries them.
export const planInstructions = (locale = '', explanation = 'en', difficulty = '', { kind = 'create', story = true, lookedUp = false, plannedBefore = false, earlierPatterns = false } = {}) => {
  const base = SIMPLIFY_LEVELS.has(difficulty)
    ? planStart(story) + `Plan for ${difficulty}. ${beginnerGuide(difficulty)} ${introductory(difficulty) ? 'For vocabulary choose three or four everyday words that a beginner will need again and the story cannot do without' + (story ? ', and plan events in which each of them returns.' : '.') : 'Choose only a few useful words.'} Plan at most one simple grammar focus, or none. Always plan explicit practice wishes; then correct forms of gaps only when they fit this level. Never mention mistakes outside gaps. Leave harder focuses out. ${story ? 'In guidance suggest a simple action and words to reuse, with no repetition quota.' : 'Leave guidance empty.'}`
      : planStart(story) + (story ? PLAN_PRACTICE : PLAN_PRACTICE.replace('Without gaps, do not write “Priority focuses”.', 'Without gaps, leave guidance empty.'))
        + (LITERARY_LEVELS.has(difficulty) ? LITERARY_PLAN : (ADVANCED_LEVELS.has(difficulty) ? '' : difficulty === 'B2' ? PLAN_SUPPORT.replace('familiar surrounding language and ', '') : PLAN_SUPPORT + (story ? FLAG_TERMS : '')) + (story ? upperVoicePlan(difficulty) : ''));
  return inLanguage(`${base}${story ? '' : PLAN_ALONE + (difficulty === 'A2' && /^(de|en|es|fr|ru)\b/.test(locale) ? PLAN_TENSE : '')}${lookedUp ? LOOKED_UP : ''}${plannedBefore ? PLANNED_BEFORE : ''}${locale ? ` ${localeGuide(resolveLocale(locale))}` : ''}`, explanation, locale) + (story ? storyPlan(difficulty) : '') + (PLAN_PART[kind] || '') + (earlierPatterns ? VARY_PATTERN : '');
};
// Uniform deterministic hash (FNV-1a + avalanche) so seeded picks and shortlists have no low-bit bias.
function hashSeed(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
function pickItems(pool, count, seed) {
  const items = [...pool], picked = [];
  for (let i = 0; i < count && items.length; i++) picked.push(items.splice(hashSeed(`${seed}:${i}`) % items.length, 1)[0]);
  return picked;
}
// Perspective and tone seeding (PED-004): models default heavily to quiet third person even when offered a choice.
// Split follows the empirical range of our graded-reader corpus (25% 1st at A1/N5, 40% 1st from A2/N4 up; product assumption).
export const B2_PERSPECTIVES = [
  'third person, close to one character',
  'third person, following the action clearly',
  'third person, dialogue-led',
  'first person, telling what happens as it unfolds',
  'first person, looking back on the event'
];
export const C1_PERSPECTIVES = [
  'close third person, grounded in one character’s perceptions',
  'third person, close to someone whose first assumption is slightly off',
  'third person, crisp and dialogue-led, letting speech and small actions carry the scene',
  'first person, in the moment, reacting candidly',
  'first person, looking back with slight distance and self-awareness'
];
export const B2_TONES = [
  'light humor and small awkwardness',
  'mild urgency or time pressure',
  'quiet curiosity',
  'warmth and an unexpected small kindness',
  'mild embarrassment and trying to save face',
  'quiet determination',
  'relief after worrying about something worse',
  'calm, everyday reflection'
];
export const C1_TONES = [
  'dry comedy and escalating awkwardness',
  'stubbornness under polite manners',
  'quiet urgency or time pressure',
  'uncomfortable honesty or a sharp realization',
  'wary curiosity, reading between the lines',
  'wounded pride and trying to save face',
  'amused detachment and light irony',
  'reluctant generosity or an unexpected small concession',
  'low-key relief after bracing for something worse',
  'unhurried, understated reflection'
];
export const draftPerspective = (difficulty, seed) => (introductory(difficulty) ? hashSeed(`${seed}:pov`) % 4 === 0 : hashSeed(`${seed}:pov`) % 5 < 2) ? 'first person' : 'third person';
// Percentage of new A2 stories told in the past (PED-004). Left to choose, models nearly always take the same tense. The
// shares are teaching choices that fit published texts for A2: the past is the usual tense of a Russian story. Japanese
// mixes tenses and gets no pick (docs/research/grammar-by-level.md#present-or-past-at-a2).
const PAST_SHARE = { German: 20, French: 20, Spanish: 20, English: 20, Russian: 90 };
export const storyTense = (language, difficulty, seed) => !seed || difficulty !== 'A2' || !PAST_SHARE[language] ? '' : hashSeed(`${seed}:tense`) % 100 < PAST_SHARE[language] ? 'past' : 'present';
export const storyPerspective = (difficulty, seed) => {
  const pool = difficulty === 'B2' || difficulty === 'N2' ? B2_PERSPECTIVES : difficulty === 'C1' || difficulty === 'N1' ? C1_PERSPECTIVES : null;
  return pool ? pool[hashSeed(`${seed}:pov`) % pool.length] : '';
};
export const storyTones = (difficulty, seed, count = 3) => {
  const pool = difficulty === 'B2' || difficulty === 'N2' ? B2_TONES : difficulty === 'C1' || difficulty === 'N1' ? C1_TONES : null;
  return pool ? pickItems(pool, count, `${seed}:tone`) : [];
};
// The app pins C2 grammatical POV (60% third / 40% first, matching the graded-reader range) and offers a 3-voice
// shortlist with a bounded creative escape hatch, because left unseeded the model gave eight of eight stories the same voice.
export const C2_THIRD_VOICES = [
  'third person, close to the character who understands least of what is going on',
  'third person, slow and lyrical, attentive to light, sound and hands',
  'third person, mock-heroic and ceremonious about small matters',
  'third person, almost only dialogue, the narrator nearly silent',
  'third person, cool and precise, noting what people avoid saying',
  'third person, shifting quietly between two characters’ blind spots'
];
export const C2_FIRST_VOICES = [
  'first person plural, the “we” of bystanders or neighbors who talk about everyone',
  'first person, indignant and sure of being right',
  'first person, tender and not quite reliable, looking back after many years',
  'first person, a sharp young observer who notices everything and draws the wrong conclusions'
];
export const NARRATIVE_VOICES = [...C2_THIRD_VOICES, ...C2_FIRST_VOICES];
export const narrativeVoice = seed => NARRATIVE_VOICES[hashSeed(seed) % NARRATIVE_VOICES.length];
export function literaryVoices(seed) {
  const perspective = hashSeed(`${seed}:pov`) % 5 < 2 ? 'first person' : 'third person';
  return { perspective, voices: pickItems(perspective === 'first person' ? C2_FIRST_VOICES : C2_THIRD_VOICES, 3, `${seed}:c2`) };
}
export const MAX_AVOIDED_NAMES = 10;
// Collects up to `limit` recently planned character names from saved stories in the same language.
export function recentStoryNames(stories, languageCode, limit = MAX_AVOIDED_NAMES) {
  const target = baseLanguage(languageCode), seen = new Set(), names = [];
  const sorted = [...(Array.isArray(stories) ? stories : [])].filter(story => baseLanguage(story?.language) === target)
    .sort((a, b) => String(b?.updatedAt || b?.createdAt || '').localeCompare(String(a?.updatedAt || a?.createdAt || '')));
  for (const story of sorted) {
    for (const chapter of story.chapters || []) {
      for (const version of chapter.versions || []) {
        for (const raw of version?.languagePlan?.story?.names || []) {
          const name = String(raw || '').trim(), key = name.toLowerCase();
          if (!name || seen.has(key)) continue;
          seen.add(key); names.push(name);
          if (names.length >= limit) return names;
        }
      }
    }
  }
  return names;
}
export const plannedWordKey = word => String(word || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
export const MAX_PLANNED_BEFORE = 40;
// The planned headwords of the chapters a new one follows, newest chapter first. `entries` name one version of each.
export function plannedWordsBefore(chapters, entries, limit = MAX_PLANNED_BEFORE) {
  const words = new Map();
  for (const entry of [...(entries || [])].reverse()) {
    const version = chapters.find(chapter => chapter.id === entry.chapterId)?.versions?.find(item => item.id === entry.versionId);
    const vocabulary = version?.languagePlan?.vocabulary;
    for (const item of Array.isArray(vocabulary) ? vocabulary : []) {
      const word = typeof item?.word === 'string' ? item.word.trim() : '', key = plannedWordKey(word);
      if (key && !words.has(key)) words.set(key, word);
      if (words.size >= limit) return [...words.values()];
    }
  }
  return [...words.values()];
}
// The storyline planned with the chapter a new one follows, or null: an older one would leave out what happened since.
export function storylineBefore(chapters, entries) {
  const entry = (entries || []).at(-1);
  return chapters.find(chapter => chapter.id === entry?.chapterId)?.versions?.find(item => item.id === entry.versionId)?.languagePlan?.story?.storyline || null;
}
// What the last chapters before a new one were like, oldest first; a plan without a pattern gives its turn instead.
export const MAX_EARLIER_PATTERNS = 6;
export function patternsBefore(chapters, entries, limit = MAX_EARLIER_PATTERNS) {
  return (entries || []).map(entry => {
    const story = chapters.find(chapter => chapter.id === entry.chapterId)?.versions?.find(item => item.id === entry.versionId)?.languagePlan?.story;
    return story?.storyline?.pattern || story?.turn || '';
  }).filter(Boolean).slice(-limit);
}
// What the writer and the editor get of the plan: a storyline or goal they knew would be told instead of followed.
export function writerPlan(plan) {
  if (!plan?.communicativeGoal && !plan?.story?.storyline) return plan;
  const { communicativeGoal, ...rest } = plan;
  if (!rest.story) return rest;
  const { storyline, ...story } = rest.story;
  return { ...rest, story };
}
export function planInput(input, kind, seed, recentNames = [], grammarTopics = {}) {
  const brief = `${input?.topic || ''} ${input?.prompt || ''}`.toLowerCase();
  const seen = new Set(), avoidNames = [];
  if (kind === 'create' && Array.isArray(recentNames)) {
    for (const raw of recentNames) {
      const name = String(raw || '').trim(), key = name.toLowerCase();
      if (!name || seen.has(key) || brief.includes(key)) continue;
      seen.add(key); avoidNames.push(name);
      if (avoidNames.length >= MAX_AVOIDED_NAMES) break;
    }
  }
  const literary = kind === 'create' && LITERARY_LEVELS.has(input?.difficulty) ? literaryVoices(seed) : null;
  const perspective = literary ? literary.perspective : kind === 'create' && seed ? storyPerspective(input?.difficulty, seed) : '';
  const tones = kind === 'create' && seed ? storyTones(input?.difficulty, seed) : [];
  const narrationTense = kind === 'create' ? storyTense(input?.language, input?.difficulty, seed) : '';
  return {
    ...input, kind: 'language-plan',
    ...(narrationTense ? {narrationTense} : {}),
    ...(literary ? {suggestedVoices: literary.voices} : {}),
    ...(perspective ? {suggestedPerspective: perspective} : {}),
    ...(tones.length ? {suggestedTones: tones} : {}),
    ...(avoidNames.length ? {avoidNames} : {}),
    ...(grammarTopics.goals?.length ? {communicativeGoals: grammarTopics.goals} : {}),
    ...(grammarTopics.level?.length ? {grammarTopics: grammarTopics.level} : {}),
    ...(grammarTopics.below?.length ? {earlierGrammar: grammarTopics.below} : {})
  };
}

// Sent as scopeDescription (PED-004): a chapter is one scene, structure first, with a soft length range by level band.
// First chapters at B1 and N3 get neither (FREE_DRAFT_LEVELS).
// Beginner scenes end at the length of a typical published text of the level, with 2.7 Japanese characters to a word
// (scripts/evaluation/scene-lengths.mjs). Japanese counts characters. Guidance only: no length is validated.
const SCENE = 'Scene: one place and one continuous stretch of time, built around a single focused event. No scene breaks or time jumps.';
const LENGTHS = {
  introductory: { words: [80, 135], characters: [215, 365] },
  beginner: { words: [110, 185], characters: [300, 500] },
  B1: { words: [200, 320] },
  intermediate: { words: [250, 400], characters: [500, 900] },
  advanced: { words: [400, 600], characters: [900, 1400] }
};
// Saved with every version. Until 2026-12-31 a learner could also choose 'chapter' (three to five scenes; once 'longer'),
// so older versions carry those and their timings are kept apart (generation-timing.js).
export const CHAPTER_SCOPE = 'scene';
export const levelBand = difficulty => /^(A1|A2|N5|N4)$/.test(difficulty) ? 'beginner' : /^(B1|B2|N3|N2)$/.test(difficulty) ? 'intermediate' : 'advanced';
// Every part has an end, though not everything has to close (PED-004).
const ENDING = 'Give it an ending: by the last lines, what the turn set going reaches an outcome, even a partial one. Other things may stay open, unless the learner’s brief says how it should end.';
// Also shown to the learner under Reading level when continuing or rewriting (length-helper.js), so both name the same
// length. A first chapter at B1 or N3 is told none.
export function chapterLength(languageCode, difficulty) {
  const ranges = LENGTHS[introductory(difficulty) ? 'introductory' : difficulty === 'B1' ? 'B1' : levelBand(difficulty)];
  const unit = baseLanguage(languageCode) === 'ja' && ranges.characters ? 'characters' : 'words';
  return { range: ranges[unit], unit };
}
export function scopeGuide(languageCode, difficulty) {
  const { range, unit } = chapterLength(languageCode, difficulty);
  return `${SCENE} ${ENDING} Aim for roughly ${range.map(number => number.toLocaleString('en-US')).join('–')} ${unit}; this is a soft guide, not a quota.`;
}

// Vocabulary notes after prose.
// PED-002: note density is a learner setting and a product preference, not known-word assessment.
// Shared by chapter notes and Define (PED-002): a note defines the word, not the scene around it.
const OWN_MEANING = 'Use context to choose the sense, not to add to it: give the word’s own meaning, core idea first, without details that come only from the scene or neighboring words.';
const notesBody = rule => `Add contextual vocabulary support to chapter.story, a fixed canonical chapter or, when focus is present, one part of it. chapter.story carries a marker [n] before every word; the markers number the words of the whole chapter, so a part may start at any number, and they are not part of the text. Return only JSON {"glossary":[{"word":"canonical target-language headword","meaning":"concise contextual English explanation","at":[n,"exact written form"]}]}. Do not return or rewrite title or story. ${rule}Skip routine proper names. Each form is a single word or a fixed multi-word expression (an idiom, set phrase, collocation, or a separable or particle verb). Never note a free combination of ordinary words just because they occur together: not a verb with its regular object, adverb or prepositional phrase, not a noun with its article, adjective or preposition when each word keeps its usual meaning, not a whole clause or quoted sentence. Note the difficult word inside such a phrase instead, or nothing. For inflected forms, explain the contextual meaning and briefly identify relevant grammar when helpful. Explain the meaning used here, not a list of dictionary senses. ${OWN_MEANING} Keep explanations brief and suitable for the selected reading target; distinguish different meanings when needed. Planned focuses are optional, not a limit on the glossary. Include useful notes even when practice is blank. at is the one occurrence in chapter.story that the note explains: the markers of its words, read from chapter.story and never counted, followed by its form as the last element. Give one marker for a single word and every marker of a fixed multi-word expression. When a separable or particle verb is split in the sentence, give the marker of the verb and the marker of its particle, join the two parts in the form with " ... ", so that at is [verb marker,particle marker,"verb ... particle"] with both parts exactly as written, never include the free words between them, and explain the whole verb in the meaning. Write the headword, meaning and grammar for that occurrence from its own sentence. A word or expression that occurs several times gets its own note at each occurrence worth noting, even when the meaning is the same. Never list one occurrence in two notes. Construct each note by first selecting its occurrence in chapter.story, then derive its headword and explanation from that sentence. The form is source evidence, not an inflection table: never add a lemma, plural, case form or conjugation that is not written at that occurrence. Copy every form exactly from chapter.story without the markers, including capitalization, accents and Russian е/ё (Russian stress marks aside); never invent forms or copy them from the title, languagePlan or earlier chapters. Headwords and forms use the target script without transliteration. For Russian only, put a combining acute (U+0301) after the stressed vowel of each polysyllabic word in the dictionary headword and in each form, using the sense and inflection in context. The letter ё already indicates stress. Apart from these stress marks, copy forms exactly as written in chapter.story; the app removes the marks before matching. For other languages, omit all reading annotations. English explanations only. At least one useful note is required; do not pad a quota. There is no fixed note-count quota or cap. Technical maxima: headword/form 500 UTF-16 units, explanation 4000. These bounds are not pedagogical targets. When focus is present, the chapter is noted in several parts at once: chapter.story is only part focus.part of focus.of, the other parts are noted separately and are not supplied, and a part may return an empty glossary only when it has nothing worth noting.`;
// Learner setting Settings → Vocabulary notes (PED-002): how many words get a note. Only the selection rule differs.
// fewer: likely difficult words only (prompt 2026-11-26.2 behavior). standard (default): near-complete support that
// tapers with level. more: every content word. The skip list applies to standard and more.
const NOTES_SKIP = 'Do not note these closed-class items on their own: articles and determiners; personal and demonstrative pronouns; auxiliary uses of English be, have and do, German sein, haben and werden, Spanish haber, and French avoir and être; basic negation and yes/no words; numerals; common prepositions and conjunctions; Japanese case and topic particles, the copula だ/です and polite ます endings; routine proper names. When one of these matters to a noted word, explain its role inside that note. ';
const NOTES_RULES = {
  fewer: 'Note only words and expressions likely to be difficult for a learner reading at the selected reading target: less frequent or topic-specific vocabulary, words used in a sense different from their usual one, irregular or opaque forms, and idioms, fixed phrases, collocations and constructions whose meaning is not clear from their parts. Assume the learner may have just started the selected reading target: vocabulary and constructions that belong to this target itself may still be unfamiliar, so note them. Skip only basic words the learner has almost certainly met at the level below, such as common pronouns, articles, auxiliaries and the most frequent everyday verbs, nouns and adjectives. When in doubt whether a word is difficult, note it. ',
  standard: 'Aim for near-complete support: with these notes, a learner who has just started the selected reading target should understand about 49 of every 50 running words without guessing. Note every content word (noun, verb, adjective, adverb) and fixed expression such a learner might not recognize instantly in this sense, including vocabulary of the selected target itself, and idioms, set phrases, collocations and constructions whose meaning is not clear from their parts. At the lowest level of a scale (A1, N5), treat only the closed-class items below as known. At higher levels, also skip core vocabulary of lower levels used in its most common sense. When in doubt, note it. Also note possessive determiners whose reference or form may confuse a beginner and grammatical constructions whose meaning is not clear from their words, noting the construction as one fixed expression. ' + NOTES_SKIP,
  more: 'Note every content word (noun, verb, adjective, adverb) and every fixed expression in the chapter (idioms, set phrases, collocations and constructions whose meaning is not clear from their parts), including the most frequent everyday words, whatever the selected reading target. Skip only the closed-class items below. Also note possessive determiners whose reference or form may confuse a beginner and grammatical constructions whose meaning is not clear from their words, noting the construction as one fixed expression. ' + NOTES_SKIP
};
export const NOTE_DENSITIES = Object.keys(NOTES_RULES);
export const DEFAULT_NOTE_DENSITY = 'standard';
const LITERARY_NOTES = ' At this level, when the tone, register, irony or connotation of a word or expression is why it was chosen here, say so in its meaning. Explain the wording only: never reveal what the story leaves unstated, even where languagePlan.guidance describes it.';
export const notesInstructions = (density = DEFAULT_NOTE_DENSITY, locale = '', explanation = 'en', difficulty = '') => {
  const base = notesBody(NOTES_RULES[density] || NOTES_RULES[DEFAULT_NOTE_DENSITY]) + (LITERARY_LEVELS.has(difficulty) ? LITERARY_NOTES : '');
  return inLanguage(locale ? `${base} ${localeInterpretGuide(resolveLocale(locale))}` : base, explanation, locale);
};
export const NOTES_INSTRUCTIONS = notesInstructions();

// Japanese kanji readings.
// Define: one vocabulary note on request for the learner's selection (PED-002). The same form rules as NOTES_INSTRUCTIONS,
// with forms instead of numbered occurrences: the selection offsets anchor the note.
export const DEFINE_INSTRUCTIONS = `Write one contextual vocabulary note for the learner's selection in the fixed canonical chapter. chapter.story is the canonical text; start and end locate the selection with zero-based UTF-16 offsets, end exclusive; passage is the selected text and sentence its sentence. Return only JSON {"glossary":[{"word":"canonical target-language headword","meaning":"concise contextual English explanation","forms":["exact written form from this chapter"]}]} with exactly one note. Note the word or fixed expression the learner selected. When the selection is part of a word, note the whole word containing it. When the selection is a fixed multi-word expression (an idiom, set phrase, collocation, or a separable or particle verb whose parts stand together), note the expression; when it is a free combination of ordinary words, note its least familiar word. When a separable or particle verb is split in the sentence, note the attested verb form and explain the whole verb with its particle in the meaning. The headword is the dictionary form. The meaning explains the sense used here, not a list of dictionary senses, in one or two short sentences suitable for the selected reading target, and briefly identifies relevant grammar of the selected form when helpful. ${OWN_MEANING} Use the learner profile silently. forms must include the exact form at the selection, copied from chapter.story; add another form only after locating its own exact occurrence in chapter.story with the same contextual meaning. Never invent forms. Headwords and forms use the target script without transliteration. For Russian only, put a combining acute (U+0301) after the stressed vowel of each polysyllabic word in the headword and in each form; the letter ё already indicates stress; apart from these marks copy forms exactly. For other languages, omit reading annotations. English explanations only. Technical maxima: 20 forms, headword/form 500 UTF-16 units, explanation 4000.`;
export const defineInstructions = (locale = '', explanation = 'en') => inLanguage(locale ? `${DEFINE_INSTRUCTIONS} ${localeInterpretGuide(resolveLocale(locale))}` : DEFINE_INSTRUCTIONS, explanation, locale);
// Check yourself (PED-007): asked about the finished chapter, so it can never shape the story.
const QUESTION_INSTRUCTIONS = `Write one question about what happens in a finished chapter, for the learner to answer in one or two sentences after reading it, with help for answering it. Return only JSON {"question":"...","translation":"...","answer":[1],"sample":"...","words":[{"word":"...","meaning":"...","form":"..."}]}.
question is one short, natural question in the language of the chapter that asks one thing only, sticking strictly to the grammar and vocabulary of difficulty and levelDescription and never harder than the chapter. chapter.sentences is the whole chapter, each sentence with its number, and the chapter itself must answer the question. Ask how, why or what someone does, never about grammar, vocabulary or the learner’s opinion, and never with a yes or no answer. Be concrete: call the people and things in it what the story calls them, never in general terms such as a character, a problem or an event, so that the question fits this story and no other. Do not give away the answer, and do not ask about what the story leaves open. asked lists the questions the learner already has: ask about another moment of the chapter, never the same thing in other words. Without any, ask about something that only a reader of most of the chapter can answer.
translation is a short, plain English translation of question.
When the input has a question, the learner already has that one: return it unchanged (and return "" for translation if it is already in English) and write its answer, sample and words.
answer lists the numbers of the fewest sentences, at most four, from which a reader can give the full answer.
sample is the full answer as a good learner at the level in difficulty would give it: one or two natural, correct sentences in the language of the chapter, about the people of the story in the third person, not copied from the chapter. Strictly stick to the grammar and vocabulary of difficulty and levelDescription: use only structures, tenses, cases, clauses and everyday words appropriate for this level, prefer vocabulary already used in the chapter over harder synonyms, and never use grammar or words harder than the chapter.
words are two to four words or expressions that carry the answer and that sample really uses, in its order. noted holds the vocabulary notes of the chapter, which the learner is studying: prefer fitting ones, used in the meaning noted there, and return their word and meaning unchanged. Never list names. For any other word, word is the dictionary form and meaning a short English meaning in this context. form is the word exactly as it stands in sample, one unbroken piece of it.`;
const QUESTION_READINGS = ' Each item of words also has reading, the kana of word. Also return questionReadings and readings, each [{"text":"...","reading":"..."}]: every unbroken run of kanji in question (for questionReadings) and in sample (for readings), in order and repeated when it repeats, with its contextual kana reading, without the kana around it.';
const questionLevelGuide = difficulty => !SIMPLIFY_LEVELS.has(difficulty) ? '' : introductory(difficulty)
  ? ' For this beginner level, keep both question and sample in the present tense with short, simple single-clause sentences and basic everyday words only; avoid subordinate clauses, idioms and rare words.'
  : ' For this beginner level, keep both question and sample in simple everyday structures and frequent words; avoid nested clauses, advanced verb forms and rare vocabulary.';
export const questionInstructions = (locale = '', explanation = 'en', difficulty = '') => inLanguage(`${QUESTION_INSTRUCTIONS}${locale.startsWith('ja') ? QUESTION_READINGS : ''}${questionLevelGuide(difficulty)}${locale ? ` For question and sample: ${localeGuide(resolveLocale(locale))}` : ''}`, explanation, locale);
// Check yourself → Check (PED-007): feedback on the learner's own answer, shown and never saved.
const CHECK_INSTRUCTIONS = `Give short, encouraging feedback on a learner's answer to a question about a chapter they have just read. Return only JSON {"verdict":"...","note":"...","fixes":[{"quote":"...","fix":"...","why":"..."}]}.
chapter.sentences is the whole chapter, each sentence with its number; answerSentences are the numbers of the sentences that answer question; sample is one possible good answer.
verdict judges only the meaning of answer against the chapter, never its wording, its language or how close it is to sample: "right" when it gives what the chapter says in reply to question, also briefly, in other words or with language mistakes; "partly" when it gives only part of that, or adds something the chapter contradicts; "wrong" when it does not answer question or the chapter says otherwise. An answer that gives a different fact than the chapter is "wrong", even when it names the right person, place or topic; naming those alone is never part of the answer. Never call an answer wrong for something the chapter leaves open.
note is one or two short sentences in English addressed to the learner: first what the answer gets right, but only something true that helps answer question, and nothing when there is no such thing; never praise a false or beside-the-point detail. Then, unless verdict is "right", what the chapter says instead, naming the moment in the story without copying its sentences. Only when answer is written in another language than the chapter, judge its meaning anyway and suggest answering in that language next time.
fixes lists at most two clear mistakes in the language of the chapter that matter most for being understood (word form, agreement, word choice, word order, spelling), never matters of style and never anything correct in the locale. quote is the wrong part copied exactly from answer, as short as possible; fix is the corrected wording of only that part, in the language of the chapter, sticking to the grammar and vocabulary of difficulty and levelDescription; why is a short English explanation at that level. Return an empty fixes list when there is no clear mistake or answer is not in the language of the chapter. Never rewrite the whole answer and never correct its meaning in fixes.`;
export const checkInstructions = (locale = '', explanation = 'en', difficulty = '') => inLanguage(`${CHECK_INSTRUCTIONS}${locale ? ` For the fixes: ${localeInterpretGuide(resolveLocale(locale))}` : ''}`, explanation, locale);
export const READING_INSTRUCTIONS = 'Return only {"readings":[{"id":0,"reading":"かな"}]}. Supply one contextual kana pronunciation for every supplied kanji-span ID. Do not return rewritten text or annotation boundaries. Preserve compounds. IDs are occurrence-specific; repeated spellings may have different contextual readings.';
