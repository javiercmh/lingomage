import assert from 'node:assert/strict';
import {textFeatures, syllables, morae, spokenText, scriptRuns, segmentsIn, FLESCH} from '../scripts/reading-analysis/text-features.mjs';
import {paragraphRows, chapterRows, languageRows, toCsv} from '../scripts/reading-analysis/analyze.mjs';

// --- Syllables -------------------------------------------------------------------------------------------
{
  assert.equal(syllables('молоко', 'ru'), 3, 'Russian: one syllable per vowel letter');
  assert.equal(syllables('здравствуйте', 'ru'), 3);
  assert.equal(syllables('casa', 'es'), 2);
  assert.equal(syllables('ciudad', 'es'), 2, 'Spanish diphthong iu');
  assert.equal(syllables('día', 'es'), 2, 'accented weak vowel breaks the diphthong');
  assert.equal(syllables('poeta', 'es'), 3, 'two strong vowels split');
  assert.equal(syllables('queso', 'es'), 2, 'silent u after q');
  assert.equal(syllables('guitarra', 'es'), 3, 'silent u in gui');
  assert.equal(syllables('hoy', 'es'), 1, 'final y after a vowel joins it');
  assert.equal(syllables('y', 'es'), 1);
  assert.equal(syllables('Haus', 'de'), 1, 'German diphthong counts once');
  assert.equal(syllables('Brötchen', 'de'), 2);
  assert.equal(syllables('Liebe', 'de'), 2);
  assert.deepEqual(['de', 'es', 'ru'].map(lang => FLESCH[lang].status), ['secondary', 'disputed', 'secondary'], 'no original publication seen; Spanish common form departs from the original');
  assert.equal(FLESCH.de.score(10, 1.5), 82.25, 'Amstad: 180 - ASL - 58.5 ASW');
  assert.equal(Math.round(FLESCH.ru.score(10, 2) * 1000) / 1000, 73.635, 'Oborneva: 206.835 - 1.3 ASL - 60.1 ASW');
}

// --- Japanese: morae from readings, script runs --------------------------------------------------------
{
  assert.equal(morae('がっこう'), 4, 'small tsu is a mora');
  assert.equal(morae('きょう'), 2, 'small yo joins the kana before it');
  assert.equal(morae('コーヒー'), 4, 'long vowel mark is a mora');
  assert.equal(morae('ほん'), 2, 'n is a mora');
  const segments = [{text: '学校', reading: 'がっこう'}, {text: 'に'}, {text: '行', reading: 'い'}, {text: 'きます。'}];
  assert.equal(spokenText(segments), 'がっこうにいきます。');
  const runs = scriptRuns('学校にコーヒーを飲みに行きます。');
  assert.equal(runs.kanji.runs, 3); assert.equal(runs.katakana.runs, 1); assert.equal(runs.hiragana.runs, 4);
  assert.equal(runs.katakana.meanLength, 4);
  const features = textFeatures('学校に行きます。', 'ja', {segments});
  assert.equal(features.morae, 9, 'がっこう(4) に(1) い(1) きます(3)');
  assert.ok(features.words >= 3 && features.moraePerWord > 0);
  assert.equal(features.kanjiShare, 0.429, '3 kanji of 7 script characters');
  assert.equal(textFeatures('学校に行きます。', 'ja', {segments: [{text: '学校に行きます。'}]}).morae, null, 'morae need readings for every kanji');
  assert.deepEqual(segmentsIn(segments, 2, 5).map(s => s.text), ['に', '行', 'き'], 'segments are clipped to the span (offsets 2–5)');
}

// --- Features for alphabetic languages ---------------------------------------------------------------
{
  const de = textFeatures('Sie kauft heute Brot. Das Brot ist frisch.', 'de');
  assert.equal(de.words, 8); assert.equal(de.sentences, 2); assert.equal(de.wordsPerSentence, 4);
  assert.equal(de.flesch.name, 'Flesch-Amstad');
  assert.ok(Number.isFinite(de.flesch.score));
  const ru = textFeatures('Она пьёт молоко.', 'ru');
  assert.equal(ru.syllables, 2 + 1 + 3, 'о-на, пьёт, мо-ло-ко');
}

// --- Joining stories and signals ----------------------------------------------------------------------
{
  const stories = [{id: 's1', language: 'de', difficulty: 'A2', chapters: [{id: 'c1', versions: [
    {id: 'v1', difficulty: 'A2', framework: 'cefr', story: 'Sie kauft Brot.\nDas Brot ist sehr frisch und warm.'},
    {id: 'v2', story: 'Nie gelesen.'}]}]}];
  const signals = {version: 1, languages: {de: {
    readMarks: {'s1/v1': {0: '2026-12-06', 1: '2026-12-06'}},
    readStarted: {'s1/v1': '2026-12-06'},
    paragraphTime: {'s1/v1': {0: 3000, 1: 6000}}, paragraphFirstTime: {'s1/v1': {0: 1500, 1: 3500}},
    paragraphAudioTime: {'s1/v1': {1: 2000}},
    paragraphLookups: {'s1/v1': {1: {note: 2, explain: 1}}}
  }}};
  const rows = paragraphRows(stories, signals);
  assert.equal(rows.length, 2, 'versions without data are skipped');
  assert.equal(paragraphRows(stories, signals, {all: true}).length, 3, '--all keeps them');
  assert.deepEqual([rows[0].words, rows[0].firstMs, rows[0].firstReadWpm, rows[0].level, rows[0].probablyRead], [3, 1500, 120, 'A2', true]);
  assert.deepEqual([rows[1].lookups, rows[1].lookup_note, rows[1].lookup_explain, rows[1].audioMs, rows[1].lookupsPer100Words], [3, 2, 1, 2000, 42.9]);
  const [chapter] = chapterRows(stories, signals);
  assert.deepEqual([chapter.paragraphs, chapter.paragraphsRead, chapter.silentMs, chapter.firstMs, chapter.lookups], [2, 2, 9000, 5000, 3]);
  assert.equal(chapter.firstReadWpm, 120, 'ratio of sums: 10 words in 5 s');
  const [language] = languageRows(stories, signals);
  assert.deepEqual([language.language, language.paragraphsReadTimed, language.wordsRead, language.pooledFirstReadWpm], ['de', 2, 10, 120]);
  const csv = toCsv([{a: 'x,y', b: 'say "hi"', c: 1}]);
  assert.equal(csv, 'a,b,c\n"x,y","say ""hi""",1\n');
}

console.log('PASS reading analysis: syllables, morae, script runs, text features, story/signal joins and CSV');
