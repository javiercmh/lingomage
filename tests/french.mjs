// French-specific behavior: elided words, the œ ligature, punctuation spacing, detection of imported text and the
// lists packaged for the level check (docs/languages/french.md).
import assert from 'node:assert/strict';
import { decodePlan } from '../js/generation/story-generation.js';
import fs from 'node:fs';
import {sentenceRanges} from '../js/reader/reader-player.js';
import {frequencyTokens, parseFrequencyList, sentenceParts, unelided} from '../js/analysis/word-frequency.js';
import {parseWordLevels} from '../js/analysis/word-levels.js';
import {analyzeText} from '../js/analysis/level-check.js';
import {syllables} from '../js/analysis/text-features.js';
import {wordsInStory} from '../js/generation/level-analysis.js';
import {numberedText, validateNotes, wordTokens} from '../js/generation/learning-validation.js';
import {draftInput, storyInstructions, notesInstructions} from '../js/generation/prompts.js';
import {frenchSpacing, languageKey, languageName, localesFor, resolveLocale, selectedLocale} from '../js/core/locales.js';
import {detectLanguage, importedStory, readSource, textBlocks} from '../js/screens/text-import.js';
import {itemKey} from '../js/tracking/consultation-signals.js';
import {chooseVoice} from '../js/reader/reader-speech.js';
import {decodeCheck} from '../js/reader/story-question.js';

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const frequency = parseFrequencyList(read('data/word-frequency/fr.txt'), 'fr');
const words = parseWordLevels({levels: read('data/word-levels/fr.txt'), forms: read('data/word-forms/fr.txt'), frequency}, 'fr');

assert.equal(languageName('fr-CA'), 'French'); assert.equal(languageKey('fr-CH'), 'fr');
assert.equal(resolveLocale('fr'), 'fr-FR'); assert.equal(selectedLocale('fr', {fr: 'fr-BE'}), 'fr-BE');
assert.deepEqual(localesFor('fr').map(item => item.code), ['fr-BE', 'fr-CA', 'fr-FR', 'fr-CH']);

// Clipped articles, pronouns and conjunctions come off; words that merely hold an apostrophe stay whole.
for (const [written, word] of [['l’homme', 'homme'], ['j\'ai', 'ai'], ['qu’il', 'il'], ['Lorsqu’elle', 'elle'], ['d’abord', 'abord'],
  ['aujourd’hui', 'aujourd’hui'], ['quelqu’un', 'quelqu’un'], ['presqu’île', 'presqu’île']]) assert.equal(unelided(written, 'fr-FR'), word);
assert.equal(unelided('l’homme', 'en'), 'l’homme');
assert.equal(frequency.lookup('l’homme'), frequency.lookup('homme'));
assert.ok(frequency.lookup('aujourd’hui') > 0);
assert.equal(words.lookup('l’homme').lemma, 'homme');
assert.equal(words.lookup('l’homme').level, words.lookup('homme').level);
assert.ok(words.lookup('l’ornithorynque').level > 5, 'an article never lends its level to a rare word');
// Both spellings of the ligature are one word.
for (const [a, b] of [['cœur', 'coeur'], ['sœur', 'soeur'], ['œil', 'oeil']]) {
  assert.equal(frequency.lookup(a), frequency.lookup(b)); assert.equal(words.lookup(a).level, words.lookup(b).level);
  assert.ok(words.lookup(a).level <= 1, a);
}
// Everyday forms and grammar words are A1, and verbs lead to their own infinitive.
for (const word of ['le', 'du', 'des', 'au', 'aux', 'je', 'c’est', 'qu’il', 'suis', 'êtes', 'treize', 'quarante', 'ont', 'vais', 'faisons', 'peux', 'yeux', 'chevaux']) assert.equal(words.lookup(word).level, 0, word);
for (const [form, lemma] of [['mangeait', 'manger'], ['prenons', 'prendre'], ['viennent', 'venir']]) assert.ok(words.lemmasOf(form).includes(lemma), form);
// The source list files these verbs as forms of others; the build drops them.
for (const [verb, other] of [['apprendre', 'avoir'], ['arriver', 'avoir'], ['regretter', 'rester'], ['passer', 'prendre']]) assert.ok(!words.lemmasOf(verb).includes(other), `${verb} is not ${other}`);

assert.deepEqual(frequencyTokens('L’homme n’a pas d’argent.', 'fr', frequency).map(token => token.zipf !== null), [true, true, true, true]);
assert.equal(syllables('table', 'fr'), 1); assert.equal(syllables('boulangerie', 'fr'), 4); assert.equal(syllables('le', 'fr'), 1);

// Level check: elided openers count as clauses, que needs no comma, and names lose their article.
{
  const clauses = text => analyzeText(`${text} Il est tard. Elle mange du pain. Il part.`, 'fr', 'B1', {words, frequency}).measures.clauses * 4;
  assert.equal(clauses('Je pense qu’il vient.'), 1); assert.equal(clauses('Elle dit que tu viens.'), 1);
  assert.equal(clauses('Il rit lorsqu’elle arrive.'), 1); assert.equal(clauses('Je viens s’il pleut.'), 1);
  assert.equal(clauses('Il ne vient pas.'), 0);
  assert.equal(clauses('Est-ce que tu viens ?'), 0); assert.equal(clauses('Qu’est-ce que tu veux ?'), 0);
  assert.equal(clauses('Elle lit tandis que tu dors.'), 1);
  const result = analyzeText('Je vois le sac d’Anaïs. Le chat d’Anaïs dort. Il regarde l’ornithorynque.', 'fr', 'A1', {words, frequency});
  assert.deepEqual(result.hardWords.map(item => item.word), ['ornithorynque']);
}
assert.deepEqual(wordsInStory(['l’arbre', 'se lever', 'la sœur', 'le bateau'], {story: 'Sa soeur se lève et regarde les arbres.'}, 'fr-FR', {words, frequency}), ['l’arbre', 'se lever', 'la sœur']);

// Notes: an elided word is two units, so a note can name the noun alone.
{
  const story = 'L’homme dort.';
  assert.deepEqual(wordTokens(story, 'fr').map(token => story.slice(token.start, token.end)), ['L’', 'homme', 'dort']);
  assert.equal(numberedText(story, 'fr'), '[1]L’[2]homme [3]dort.');
  assert.deepEqual(wordTokens(story, 'en').length, 2);
  const [note] = validateNotes({glossary: [{word: 'l’homme', meaning: 'the man', at: [2, 'homme']}]}, {title: 'T', story}, 'fr', {anchor: {start: 0, end: story.length}}).glossary;
  assert.deepEqual(note.at, [{start: 2, end: 7}]);
}
// Lookups: the article does not make a second word.
assert.equal(itemKey('l’homme', 'fr'), itemKey('Homme', 'fr')); assert.equal(itemKey('d’homme', 'fr'), 'homme');

// The closing quote stays with the sentence it closes, for the level check and follow-along audio.
assert.deepEqual(sentenceParts('« Viens ! » Hugo court. « Où ? » Elle part.', 'fr-FR').map(part => part.segment.trim()), ['« Viens ! »', 'Hugo court.', '« Où ? »', 'Elle part.']);
assert.deepEqual(sentenceRanges('« Viens ! » Hugo court.', 'fr-FR'), [[0, 12], [12, 23]]);
assert.equal(itemKey('d’accord', 'fr'), 'd’accord');

// Spaces before two-part punctuation do not break; one character replaces one.
const plain = 'Tu viens ? « Oui ! » Voilà : fini ; bien.', spaced = frenchSpacing(plain, 'fr-FR');
assert.equal(spaced, 'Tu viens\u202F? «\u00A0Oui\u202F!\u00A0» Voilà\u00A0: fini\u202F; bien.');
assert.equal(spaced.length, plain.length); assert.equal(frenchSpacing(spaced, 'fr'), spaced); assert.equal(frenchSpacing(plain, 'de'), plain);

// Imported text.
const french = 'Chapitre 1\n\nLe matin, la petite fille va au marché avec sa mère. Elle ne veut pas de pommes, elle est fatiguée.\n\nChapitre 2\n\nIl pleut sur la ville et les passants courent dans la rue pour rentrer.';
assert.equal(detectLanguage(french), 'fr');
assert.equal(detectLanguage('El niño de la casa que mira por la ventana es el hijo del panadero, pero no come pan.'), 'es-CL');
{
  const source = readSource(textBlocks(french), {name: 'x.txt'});
  assert.equal(source.blocks.filter(block => /^Chapitre/.test(block.text)).length, 2);
  const story = importedStory({title: 'Test', chapters: [{title: '', include: true, blocks: [{text: 'Tu viens ?'}]}], language: 'fr-FR', difficulty: 'A1', framework: 'CEFR'});
  assert.equal(story.story, 'Tu viens\u202F?');
}

// Prompts.
assert.match(storyInstructions('French', 'B1', 'guide', 'fr-CA'), /punctuation spacing usual in the locale/);
assert.doesNotMatch(draftInput({language: 'French', difficulty: 'A1', scope: 'scene'}), /passé/);
assert.match(draftInput({language: 'French', difficulty: 'A2', scope: 'scene'}), /Narrate in the present or in the past, whichever suits the story\. In the past, use the passé composé and the imparfait, never the passé simple/);
assert.doesNotMatch(draftInput({language: 'German', difficulty: 'A2', scope: 'scene'}), /passé/);
assert.match(notesInstructions('standard', 'fr-FR'), /French avoir and être/);
const profiles = JSON.parse(read('data/learning-profiles.json'));
for (const level of profiles.standardizedLevels.fr.levels) {
  assert.match(level.guide, /agreement/);
  assert.equal(/not the passé simple/.test(level.guide), ['A2', 'B1', 'B2'].includes(level.id), level.id);
}
for (const key of ['languages', 'generationGuides', 'settingsDescriptions']) assert.ok(profiles[key].fr, key);
assert.equal(decodePlan('{"vocabulary":[],"grammar":[]}', 'fr').guidance, '', 'an empty guidance field may be left out');

{
  const story = 'Ce matin-là, il pleut.';
  const note = validateNotes({ glossary: [{ word: 'matin', meaning: 'morning', at: [2, 'matin-'] }] }, { title: 'Un matin', story }, 'fr', { anchor: { start: 0, end: story.length } }).glossary[0];
  assert.deepEqual(note.forms, ['matin'], 'a note on the first half of a compound has no stray hyphen');
}

// French explanations of another language are spaced the same way.
assert.equal(validateNotes({glossary: [{word: 'Schlüssel', meaning: 'clé : « objet »', at: [2, 'Schlüssel']}]}, {title: 'T', story: 'Der Schlüssel.'}, 'de', {explanationLanguage: 'fr', anchor: {start: 0, end: 14}}).glossary[0].meaning, 'clé\u00A0: «\u00A0objet\u00A0»');
assert.equal(decodeCheck(JSON.stringify({verdict: 'right', note: 'Oui !'}), 'a', 'fr').remark, 'Oui\u202F!');

// A learner of another French region still hears the story when the device has only a France voice.
const voices = [{id: 'de', language: 'de-DE'}, {id: 'fr', language: 'fr-FR'}, {id: 'be', language: 'fr-BE'}];
assert.equal(chooseVoice(voices, 'fr-BE').id, 'be');
for (const locale of ['fr-CA', 'fr-CH']) assert.equal(chooseVoice(voices, locale).id, 'fr');

console.log('PASS French: elision, œ, verb lemmas, level check, note units, lookups, spacing, import and prompts');
