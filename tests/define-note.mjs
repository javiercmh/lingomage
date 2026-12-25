// Define (PED-002): an on-demand vocabulary note must pass chapter-note repair and cover the selection.
import assert from 'node:assert/strict';
import { validateDefinedNote } from '../js/generation/learning-validation.js';
import { findGlossaryMatches, firstGlossaryMatches } from '../js/reader/reader-text.js';
import { DEFINE_INSTRUCTIONS, NOTE_DENSITIES, notesInstructions } from '../js/generation/prompts.js';

const prose = { title: 'Der Markt', story: 'Am Morgen geht Lena zum Markt. Sie kauft frische Äpfel. Der Markt ist voll.' };
const at = text => { const start = prose.story.indexOf(text); return { start, end: start + text.length }; };

// Whole-word selection: the note keeps the chapter forms, is marked as added by the learner and is anchored to
// the selected occurrence.
const note = validateDefinedNote({ glossary: [{ word: 'frisch', meaning: 'fresh', forms: ['frische'] }] }, prose, 'de', at('frische'));
assert.deepEqual(note, { word: 'frisch', meaning: 'fresh', forms: ['frische'], addedBy: 'learner', at: at('frische') });

// A later occurrence gets its own anchor, not the form's first occurrence.
const second = prose.story.lastIndexOf('Markt');
assert.deepEqual(validateDefinedNote({ glossary: [{ word: 'der Markt', meaning: 'market', forms: ['Markt'] }] }, prose, 'de', { start: second, end: second + 5 }).at, { start: second, end: second + 5 });

// An anchored note attaches only at its occurrence: the first "Markt" keeps the generated note, the second shows
// only the learner's note, and identical wording at another place is not merged away.
const generated = { word: 'der Markt', meaning: 'market', forms: ['Markt'] };
const learner = { word: 'der Markt', meaning: 'the market square here', forms: ['Markt'], addedBy: 'learner', at: { start: second, end: second + 5 } };
const shown = firstGlossaryMatches(prose.story, [generated, learner], { nested: true });
assert.deepEqual(shown.map(match => [match.start, match.notes.map(item => item.meaning)]), [[prose.story.indexOf('Markt'), ['market']], [second, ['the market square here']]]);
assert.equal(firstGlossaryMatches(prose.story, [generated, { ...generated, addedBy: 'learner', at: learner.at }]).length, 2);
// Overlapping Define notes are all kept and share one match, newest first; a generated note on the narrower
// Define range does not take that word over.
{
  const span = text => ({ start: prose.story.indexOf(text), end: prose.story.indexOf(text) + text.length });
  const own = (word, text) => ({ word, meaning: word, forms: [text], addedBy: 'learner', at: span(text) });
  const auto = { word: 'auto', meaning: 'auto', forms: ['frische'], at: [span('frische')] };
  for (const pair of [[own('narrow', 'frische'), own('wide', 'kauft frische Äpfel')], [own('wide', 'kauft frische Äpfel'), own('narrow', 'frische')], [own('left', 'kauft frische'), own('right', 'frische Äpfel')]]) {
    const matches = findGlossaryMatches(prose.story, [...(pair[0].word === 'left' ? [] : [auto]), ...pair], { nested: true });
    assert.deepEqual(matches.map(match => [prose.story.slice(match.start, match.end), match.notes.map(item => item.word)]), [['kauft frische Äpfel', [pair[1].word, pair[0].word]]]);
  }
}
// A generated note on a word strictly inside a Define phrase still opens on that word, as before.
assert.deepEqual(findGlossaryMatches(prose.story, [{ word: 'frisch', meaning: 'fresh', forms: ['frische'], at: [at('frische')] }, { word: 'wide', meaning: 'wide', forms: ['kauft frische Äpfel'], addedBy: 'learner', at: at('kauft frische Äpfel') }], { nested: true }).map(match => Boolean(match.inner)), [false, true]);
// A stale anchor that no longer points at one of the note's forms is ignored rather than misplaced.
assert.equal(findGlossaryMatches(prose.story, [{ ...learner, at: { start: 0, end: 2 } }]).length, 0);

// A selection inside a word is covered by a note on the whole word.
const partial = at('Äpfel'); partial.end -= 2;
assert.equal(validateDefinedNote({ glossary: [{ word: 'der Apfel', meaning: 'apple', forms: ['Äpfel'] }] }, prose, 'de', partial).word, 'der Apfel');

// The note covering the selection is chosen when the model returns more than one.
assert.equal(validateDefinedNote({ glossary: [{ word: 'voll', meaning: 'full', forms: ['voll'] }, { word: 'der Markt', meaning: 'market', forms: ['Markt'] }] }, prose, 'de', at('Markt')).word, 'der Markt');

// A note elsewhere in the chapter, an invented form or an empty reply is rejected for the learner to retry.
assert.throws(() => validateDefinedNote({ glossary: [{ word: 'voll', meaning: 'full', forms: ['voll'] }] }, prose, 'de', at('frische')), /did not match the selected text/);
assert.throws(() => validateDefinedNote({ glossary: [{ word: 'frisch', meaning: 'fresh', forms: ['frisches'] }] }, prose, 'de', at('frische')), /did not match the selected text/);
assert.throws(() => validateDefinedNote({ glossary: [] }, prose, 'de', at('frische')), /did not match the selected text/);
assert.throws(() => validateDefinedNote({ glossary: [{ word: 'frisch', meaning: 'fresh', forms: ['frische'] }], story: 'x' }, prose, 'de', at('frische')), /only a glossary/);

// Russian stress marks on the model's forms are removed before matching and kept as stress positions.
const ru = { title: 'Рынок', story: 'Утром Лена идёт на рынок.' };
const start = ru.story.indexOf('рынок');
const russian = validateDefinedNote({ glossary: [{ word: 'ры́нок', meaning: 'market', forms: ['ры́нок'] }] }, ru, 'ru', { start, end: start + 5 });
assert.equal(russian.word, 'рынок'); assert.deepEqual(russian.stress, [1]); assert.deepEqual(russian.forms, ['рынок']);

// The prompt asks for exactly one note in the chapter-note shape, with forms copied from the chapter.
assert.match(DEFINE_INSTRUCTIONS, /exactly one note/);
assert.match(DEFINE_INSTRUCTIONS, /"glossary":\[\{"word"/);
assert.match(DEFINE_INSTRUCTIONS, /forms must include the exact form at the selection/);
// PED-002: notes define the word itself; context only selects the sense.
for (const prompt of [DEFINE_INSTRUCTIONS, ...NOTE_DENSITIES.map(density => notesInstructions(density))]) assert.match(prompt, /Use context to choose the sense, not to add to it/);
console.log('PASS Define note validation, occurrence anchors, selection coverage, Russian stress and prompt contract');
