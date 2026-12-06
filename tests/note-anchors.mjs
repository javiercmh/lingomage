// Occurrence anchors for generated vocabulary notes (PED-002): the notes request numbers every word, replies name
// occurrences as [id, ..., form], and the app saves chapter ranges. One occurrence gets at most one note; different
// occurrences of one spelling can carry different notes (homographs).
import assert from 'node:assert/strict';
import { wordTokens, numberedText, validateNotes, validateStory, mergeNoteParts, MAX_NOTE_OCCURRENCES } from '../js/generation/learning-validation.js';
import { findGlossaryMatches, firstGlossaryMatches, anchoredRanges } from '../js/reader/reader-text.js';
import { createPipeline } from '../js/generation/generation-pipeline.js';
import { MAX_NOTE_PARTS, parseContent } from '../js/generation/learning-validation.js';

const story = 'Jonas saß auf einer Bank. Mira arbeitete bei einer Bank. Sie drehte den Schlüssel um. Später drehte Mira den Schlüssel wieder um.';
const prose = { title: 'Der Schlüssel', story };
const whole = { start: 0, end: story.length };
const at = (text, n = 1) => { let index = -1; for (let i = 0; i < n; i++) index = story.indexOf(text, index + 1); return { start: index, end: index + text.length }; };
const glossaryRangesOf = (text, form) => [...text.matchAll(new RegExp(`\\b${form}\\b`, 'g'))].map(match => ({ start: match.index, end: match.index + form.length }));
const shownAt = (glossary, range, text = story) => findGlossaryMatches(text, glossary, { nested: true }).filter(match => match.start === range.start && match.end === range.end).flatMap(match => match.notes.map(note => note.meaning));

{ // Numbering: words count from 1 across the chapter; a part keeps the chapter numbers.
  assert.equal(numberedText('Er steht früh auf.', 'de'), '[1]Er [2]steht [3]früh [4]auf.');
  const tokens = wordTokens(story, 'de');
  assert.equal(story.slice(tokens[4].start, tokens[4].end), 'Bank');
  const second = story.indexOf('Mira');
  assert.ok(numberedText(story, 'de', second, story.length).startsWith('[6]Mira [7]arbeitete'));
  assert.equal(numberedText('駅で切符を買った。', 'ja').replace(/\[\d+\]/g, ''), '駅で切符を買った。', 'markers never change the text');
  assert.ok(numberedText('駅で切符を買った。', 'ja').startsWith('[1]駅'));
  assert.equal(numberedText('Hola, Chile.', 'es-CL'), '[1]Hola, [2]Chile.', 'regional language codes use the base language');
}

{ // Since prompt 2026-12-06.2 a note gives its one occurrence directly; a list from an earlier prompt is still read.
  const flat = validateNotes({ glossary: [{ word: 'die Bank', meaning: 'bench', at: [5, 'Bank'] }, { word: 'umdrehen', meaning: 'to turn over', at: [12, 15, 'drehte ... um'] }] }, prose, 'de', { anchor: whole }).glossary;
  assert.deepEqual(flat.map(note => note.at), [[at('Bank', 1)], [at('drehte', 1), { start: story.indexOf('um.'), end: story.indexOf('um.') + 2 }]]);
}

{ // A separated verb is one occurrence: both of its parts are underlined and open the same note.
  const text = 'Ich füge Salz hinzu. Später füge ich Pfeffer hinzu.';
  const glossary = validateNotes({ glossary: [{ word: 'hinzufügen', meaning: 'to add', at: [2, 4, 'füge ... hinzu'] }] }, { title: 'T', story: text }, 'de', { anchor: { start: 0, end: text.length } }).glossary;
  assert.deepEqual(firstGlossaryMatches(text, glossary, { nested: true }).map(match => text.slice(match.start, match.end)), ['füge', 'hinzu']);
  // A saved note with two occurrences still shows only its first one, on both parts.
  const two = [{ ...glossary[0], at: [...glossary[0].at, { start: text.lastIndexOf('füge'), end: text.lastIndexOf('füge') + 4 }, { start: text.lastIndexOf('hinzu'), end: text.lastIndexOf('hinzu') + 5 }] }];
  assert.deepEqual(firstGlossaryMatches(text, two, { nested: true }).map(match => match.start), [text.indexOf('füge'), text.indexOf('hinzu')]);
}

{ // Homographs: two notes for the same spelling stay on their own occurrences, in validation and in the reader.
  const reply = { glossary: [{ word: 'die Bank', meaning: 'bench', at: [[5, 'Bank']] }, { word: 'die Bank', meaning: 'bank (for money)', at: [[10, 'Bank']] }] };
  const { glossary } = validateNotes(reply, prose, 'de', { anchor: whole });
  assert.deepEqual(glossary.map(note => [note.meaning, note.at]), [['bench', [at('Bank', 1)]], ['bank (for money)', [at('Bank', 2)]]]);
  assert.deepEqual(shownAt(glossary, at('Bank', 1)), ['bench']);
  assert.deepEqual(shownAt(glossary, at('Bank', 2)), ['bank (for money)']);
  assert.equal(firstGlossaryMatches(story, glossary).length, 2, 'both senses are underlined');
}

{ // The drehte bug: two explanations of one occurrence keep only the first. One place per note: a note that lists
  // several places keeps the first, so it cannot spread to another word or sense; the later place stays free.
  const reply = { glossary: [
    { word: 'umdrehen', meaning: 'to turn something over', at: [[12, 15, 'drehte ... um'], [17, 22, 'drehte ... um']] },
    { word: 'umdrehen', meaning: 'to flip something over', at: [[12, 'drehte']] },
    { word: 'der Schlüssel', meaning: 'key', at: [[14, 'Schlüssel'], [20, 'Schlüssel']] },
    { word: 'wieder umdrehen', meaning: 'to turn something back again', at: [[17, 22, 'drehte ... um']] }
  ] };
  const { glossary } = validateNotes(reply, prose, 'de', { anchor: whole });
  assert.deepEqual(glossary.map(note => note.meaning), ['to turn something over', 'key', 'to turn something back again']);
  assert.deepEqual(glossary[0].forms, ['drehte', 'um'], 'a split verb is saved as its attested parts');
  const um = n => { const index = n === 1 ? story.indexOf('um.') : story.lastIndexOf('um.'); return { start: index, end: index + 2 }; };
  assert.deepEqual(glossary[0].at, [at('drehte', 1), um(1)], 'only the first listed place is kept');
  assert.deepEqual(glossary[1].at, [at('Schlüssel', 1)]);
  assert.deepEqual(glossary[2].at, [at('drehte', 2), um(2)], 'the later place gets its own note');
  assert.deepEqual(shownAt(glossary, at('drehte', 1)), ['to turn something over'], 'one tap, one explanation');
  assert.deepEqual(shownAt(glossary, at('drehte', 2)), ['to turn something back again']);
  // A listed place already claimed by an earlier note is skipped in favour of the note's next place.
  const next = validateNotes({ glossary: [{ word: 'die Bank', meaning: 'bench', at: [[5, 'Bank']] }, { word: 'die Bank', meaning: 'bank (for money)', at: [[5, 'Bank'], [10, 'Bank']] }] }, prose, 'de', { anchor: whole });
  assert.deepEqual(next.glossary.map(note => note.at), [[at('Bank', 1)], [at('Bank', 2)]]);
}

{ // Repairs: numbers that do not spell the form fall back to the form's nearest occurrence in the requested part.
  const reply = { glossary: [
    { word: 'die Bank', meaning: 'bank (for money)', at: [[11, 'Bank']] }, // 11 is "Sie": nearest Bank is the second
    { word: 'umdrehen', meaning: 'to turn over', at: [[12, 13, 14, 15, 'drehte ... um']] }, // words between the parts listed
    { word: 'arbeiten', meaning: 'to work', at: [[999, 'arbeitete']] }, // no usable number, form occurs once
    { word: 'später', meaning: 'later', at: [['x', 'Später']] },
    { word: 'Haus', meaning: 'house', at: [[3, 'Haus']] }, // not in the chapter: dropped
    { word: 'einer', meaning: 'a, one', at: [[999, 'einer']] } // no usable number and two occurrences: dropped
  ] };
  const { glossary } = validateNotes(reply, prose, 'de', { anchor: whole });
  assert.deepEqual(glossary.map(note => [note.word, note.at.length]), [['die Bank', 1], ['umdrehen', 2], ['arbeiten', 1], ['später', 1]]);
  assert.deepEqual(glossary[0].at, [at('Bank', 2)]);
  assert.deepEqual(glossary[1].at, [at('drehte', 1), { start: story.indexOf('um.'), end: story.indexOf('um.') + 2 }]);
}

{ // A part notes only its own text: occurrences elsewhere in the chapter are not accepted, even with valid numbers.
  const firstSentence = { start: 0, end: story.indexOf('Mira') };
  const reply = { glossary: [{ word: 'die Bank', meaning: 'bank (for money)', at: [[10, 'Bank']] }, { word: 'arbeiten', meaning: 'to work', at: [[7, 'arbeitete']] }] };
  const { glossary } = validateNotes(reply, prose, 'de', { anchor: firstSentence, requireNotes: false });
  assert.deepEqual(glossary.map(note => [note.meaning, note.at]), [['bank (for money)', [at('Bank', 1)]]], 'repaired to the occurrence inside the part');
  // A reply that lists forms instead of occurrences is anchored to the first unclaimed occurrence in its part.
  const legacy = validateNotes({ glossary: [{ word: 'die Bank', meaning: 'bench', forms: ['Bank'] }] }, prose, 'de', { anchor: firstSentence });
  assert.deepEqual(legacy.glossary[0].at, [at('Bank', 1)]);
}

{ // Bounds and malformed items.
  assert.throws(() => validateNotes({ glossary: [{ word: 'Bank', meaning: 'bench', at: [] }] }, prose, 'de', { anchor: whole }), /occurrences/);
  assert.throws(() => validateNotes({ glossary: [{ word: 'Bank', meaning: 'bench', at: Array(MAX_NOTE_OCCURRENCES + 1).fill([5, 'Bank']) }] }, prose, 'de', { anchor: whole }), /occurrences/);
  assert.throws(() => validateNotes({ glossary: [{ word: 'дом', meaning: 'house', at: [[1, 'dom']] }] }, { title: 'Дом', story: 'Дом стоит.' }, 'ru', { anchor: { start: 0, end: 10 } }), /target script/);
  assert.throws(() => validateNotes({ glossary: [{ word: 'Bank', meaning: 'bench', at: [[5]] }] }, prose, 'de', { anchor: whole }), /None of the AI vocabulary notes/);
}

{ // Russian stress on an anchored form is kept for that form.
  const ru = { title: 'Вход', story: 'Он стоял у входа.' };
  const { glossary } = validateNotes({ glossary: [{ word: 'вход', meaning: 'entrance', at: [[4, 'вхо́да']] }] }, ru, 'ru', { anchor: { start: 0, end: ru.story.length } });
  assert.deepEqual(glossary, [{ word: 'вход', meaning: 'entrance', forms: ['входа'], at: [{ start: 11, end: 16 }], formStress: { 'входа': [2] } }]);
  assert.deepEqual(validateStory(JSON.parse(JSON.stringify({ ...ru, glossary })), 'ru').glossary, glossary, 'saved notes revalidate unchanged');
}

{ // Saved anchored notes: revalidation is idempotent, merging joins occurrences, and broken ranges are dropped.
  const reply = { glossary: [{ word: 'der Schlüssel', meaning: 'key', at: [[14, 'Schlüssel']] }] };
  const saved = validateNotes(reply, prose, 'de', { anchor: whole }).glossary;
  assert.deepEqual(validateNotes({ glossary: saved }, prose, 'de').glossary, saved);
  const later = validateNotes({ glossary: [{ word: 'der Schlüssel', meaning: 'key', at: [[20, 'Schlüssel']] }] }, prose, 'de', { anchor: whole }).glossary;
  const merged = validateNotes({ glossary: mergeNoteParts([{ glossary: saved }, { glossary: later }]) }, prose, 'de').glossary;
  assert.deepEqual(merged, [{ word: 'der Schlüssel', meaning: 'key', forms: ['Schlüssel'], at: [at('Schlüssel', 1), at('Schlüssel', 2)] }]);
  const broken = [{ ...saved[0], at: [{ start: at('Schlüssel', 1).start + 1, end: at('Schlüssel', 1).end }, { start: 0, end: 100000 }] }];
  assert.deepEqual(validateNotes({ glossary: broken }, prose, 'de', { requireNotes: false }).glossary, [], 'ranges off whole words are dropped, and the note with them');
  // The reader ignores a range whose text is no longer one of the note's forms.
  assert.deepEqual(anchoredRanges(story.replace('Schlüssel', 'Schlosses'), saved[0]), []);
}

{ // Reader: the learner's Define note wins its occurrence; the generated note then shows at its next one.
  // A saved note with two places (notes before one place per note, or two parts merged).
  const generated = { word: 'der Schlüssel', meaning: 'key', forms: ['Schlüssel'], at: [at('Schlüssel', 1), at('Schlüssel', 2)] };
  const learner = { word: 'der Schlüssel', meaning: 'key (my note)', forms: ['Schlüssel'], addedBy: 'learner', at: at('Schlüssel', 1) };
  assert.deepEqual(shownAt([generated, learner], at('Schlüssel', 1)), ['key (my note)']);
  assert.deepEqual(firstGlossaryMatches(story, [generated, learner]).map(match => [match.start, match.notes[0].meaning]), [[at('Schlüssel', 1).start, 'key (my note)'], [at('Schlüssel', 2).start, 'key']]);
  const single = { ...generated, at: [at('Schlüssel', 1)] };
  assert.deepEqual(firstGlossaryMatches(story, [single, learner]).map(match => match.notes[0].meaning), ['key (my note)'], 'a one-place note is not shown elsewhere');
}

{ // Reader: an expression and a word inside it each keep their own note (nested display).
  const text = 'Sie ist auf jeden Fall pünktlich.';
  const glossary = validateNotes({ glossary: [{ word: 'auf jeden Fall', meaning: 'in any case', at: [[3, 4, 5, 'auf jeden Fall']] }, { word: 'der Fall', meaning: 'case', at: [[5, 'Fall']] }] }, { title: 'T', story: text }, 'de', { anchor: { start: 0, end: text.length } }).glossary;
  assert.equal(glossary.length, 2, 'a word inside an expression is a different occurrence');
  assert.deepEqual(firstGlossaryMatches(text, glossary, { nested: true }).map(match => [text.slice(match.start, match.end), Boolean(match.inner)]), [['auf jeden Fall', false], ['Fall', true]]);
}

{ // Spelling-matched (older) notes keep their behavior beside anchored ones.
  const old = { word: 'die Bank', meaning: 'bench', forms: ['Bank'] };
  assert.equal(findGlossaryMatches(story, [old]).length, 2);
  assert.deepEqual(anchoredRanges(story, old), []);
}

{ // Pipeline: each split part sends only its numbered text; replies name chapter numbers and merge in order.
  const paragraph = sense => `Am Morgen saß Mira lange auf der Bank im Park und las ein Buch über alte Städte. ${sense} Danach ging sie langsam nach Hause und dachte an den Tag.`;
  const text = [paragraph('Die Bank war kalt.'), paragraph('Die Bank war nass.'), paragraph('Die Bank war leer.')].map(item => `${item} ${item} ${item} ${item}`).join('\n\n');
  const started = [];
  const ai = {
    start: async args => { started.push(JSON.parse(args.input)); return `r${started.length}`; },
    wait: async id => {
      const input = started[Number(id.slice(1)) - 1];
      if (input.kind !== 'notes') return '{}';
      // One note per "Bank" this part was given, by its chapter number; the part number picks a paraphrase.
      const ids = [...input.chapter.story.matchAll(/\[(\d+)\]Bank/g)].map(match => [Number(match[1]), 'Bank']);
      return JSON.stringify({ glossary: ids.map(item => ({ word: 'die Bank', meaning: `bench (part ${input.focus.part})`, at: item })) });
    },
    acknowledge: async () => {}, cancel: async () => {}
  };
  let applied = null;
  const pipeline = createPipeline({ records: [], persist: () => {}, ai, parallel: true, apply: async op => { applied = op.result; } });
  const op = pipeline.create({ kind: 'notes', language: 'de', planned: false, input: {}, plan: { vocabulary: [], grammar: [], guidance: '' }, prose: { title: 'Park', story: text }, config: { providerId: 'p', model: 'm', notesParts: MAX_NOTE_PARTS }, target: { storyId: 's', chapterId: 'c', versionId: 'v', index: 0 } });
  await pipeline.run(op);
  const notes = started.filter(input => input.kind === 'notes');
  assert.ok(notes.length > 1, 'the chapter is split');
  assert.ok(notes.every(input => text.includes(input.chapter.story.replace(/\[\d+\]/g, '')) && input.chapter.story.replace(/\[\d+\]/g, '').length < text.length * 0.8), 'a part carries only its own text');
  const banks = glossaryRangesOf(text, 'Bank');
  assert.equal(applied.glossary.reduce((sum, note) => sum + note.at.length, 0), banks.length, 'every Bank has exactly one note');
  for (const range of banks) assert.equal(shownAt(applied.glossary, range, text).length, 1);
}

{ // Bracket slips in notes replies (seen live, about 1 in 100 requests) are repaired; cut-off replies are not.
  const missingCloser = '{"glossary":[{"word":"die Bank","meaning":"bench","at":[[5,"Bank"]}]}';
  assert.deepEqual(parseContent(missingCloser, { repairBrackets: true }).glossary[0].at, [[5, 'Bank']]);
  const strayCloser = '{"glossary":[{"word":"die Bank","meaning":"bench","context":"auf einer \\"Bank\\" }"}},{"word":"um","meaning":"around"}]}';
  assert.deepEqual(parseContent(strayCloser, { repairBrackets: true }).glossary.map(note => note.word), ["die Bank", "um"]);
  const valid = parseContent(missingCloser, { repairBrackets: true });
  assert.equal(validateNotes(valid, prose, 'de', { anchor: whole }).glossary.length, 1, 'a repaired reply still goes through note validation');
  for (const broken of ['{"glossary":[{"form":"Bank","meaning":"bench"', '{"glossary":[{"form":"Bank",]}', '{"glossary":[]]]]]}']) {
    assert.throws(() => parseContent(broken, { repairBrackets: true }), { code: 'invalid_json' });
  }
  assert.throws(() => parseContent(missingCloser), { code: 'invalid_json' }, 'other stages keep the strict parser');
}

console.log('SAFEGUARD LANG-010');
console.log('PASS note anchors: numbering, homographs, one note per occurrence, one place per note, repairs, part bounds, Russian stress, saved revalidation, reader display, separated verbs and bracket repair');
