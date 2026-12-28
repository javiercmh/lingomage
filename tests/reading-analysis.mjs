import assert from 'node:assert/strict';
import fs from 'node:fs';
import {textFeatures, narrationDifficulty, syllables, morae, spokenText, scriptRuns, segmentsIn} from '../js/analysis/text-features.js';
import {parseFrequencyList, normalizeWord, segmentJapanese, frequencyTokens, frequencyMeasures, windowZipf, MIN_WINDOW_TOKENS, WINDOW_TOKENS, ZIPF_FLOOR} from '../js/analysis/word-frequency.js';
import {overallDifficulty, DIFFICULTY_NORMS} from '../js/analysis/difficulty.js';
import {paragraphRows, chapterRows, languageRows, toCsv, loadFrequency} from '../scripts/reading-analysis/analyze.mjs';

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
  assert.equal(syllables('bake', 'en'), 1, 'English drops trailing silent e');
  assert.equal(syllables('table', 'en'), 2, 'English keeps syllabic -le');
  assert.equal(syllables('morning', 'en'), 2);
  assert.equal(syllables('the', 'en'), 1);
  const en = parseFrequencyList(fs.readFileSync(new URL('../data/word-frequency/en.txt', import.meta.url), 'utf8'), 'en');
  const told = 'The old woman walked slowly along the quiet river every morning. '.repeat(8);
  const spoken = `${told}${'“Yes.” '.repeat(30)}`;
  assert.ok(textFeatures(spoken, 'en', {frequency: en}).overallDifficulty < textFeatures(told, 'en', {frequency: en}).overallDifficulty - 1, 'speech shortens the average sentence');
  assert.ok(Math.abs(narrationDifficulty(spoken, 'en-US', en) - narrationDifficulty(told, 'en-US', en)) < .5, 'but not the narrated ones');
  assert.equal(narrationDifficulty('“Yes, I saw the river this morning.” '.repeat(20), 'en', en), null, 'a text told in speech has no narration to judge');
  assert.ok(en.lookup('morning') > 4 && en.lookup('the') > 7, 'committed English word-frequency list loads');
  const ru = parseFrequencyList(fs.readFileSync(new URL('../data/word-frequency/ru.txt', import.meta.url), 'utf8'), 'ru');
  assert.ok(ru.lookup('достаёт') > 3 && ru.lookup('всё') > 6, 'Russian ё falls back to е in wordfreq');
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
  assert.equal(de.flesch, undefined, 'no composite readability score; analyses weight the parts');
  assert.equal(de.syllablesPerWord, 1.125, 'Sie kauft heu-te Brot, Das Brot ist frisch: 9 of 8');
  const ru = textFeatures('Она пьёт молоко.', 'ru');
  assert.equal(ru.syllables, 2 + 1 + 3, 'о-на, пьёт, мо-ло-ко');
}

// --- Word frequency ------------------------------------------------------------------------------------
{
  // Line i = words at Zipf 9 - i/100.
  const lines = Array(600).fill('');
  lines[100] = 'die der'; lines[200] = 'sehr strasse'; lines[450] = 'brot'; lines[550] = 'bäcker'; lines[50] = '0000';
  const de = parseFrequencyList(lines.join('\n'), 'de');
  assert.equal(de.lookup('Die'), 8, 'case-folded');
  assert.equal(de.lookup('Straße'), 7, 'ß folds to ss as in wordfreq');
  assert.equal(normalizeWord('2026', 'de'), '0000', 'digits share one shape');
  assert.equal(de.lookup('Brot'), 4.5);
  assert.equal(de.lookup('Zwieback'), null);
  const tokens = frequencyTokens('Die Straße, 2026: sehr Brot! Zwieback.', 'de', de);
  assert.deepEqual(tokens.map(token => token.text), ['Die', 'Straße', 'sehr', 'Brot', 'Zwieback'], 'digit-only tokens are left out');
  assert.deepEqual(frequencyMeasures(tokens), {frequencyTokens: 5, meanZipf: round((8 + 7 + 7 + 4.5 + ZIPF_FLOOR) / 5), windowZipf: null, windowContentZipf: null, rareShare: 0.2, unlistedShare: 0.2});
  assert.deepEqual(frequencyMeasures([]), {frequencyTokens: 0, meanZipf: null, windowZipf: null, windowContentZipf: null, rareShare: null, unlistedShare: null});
  const stretch = Array.from({length: WINDOW_TOKENS}, (_, i) => i % 2 ? {text: 'Fahrkarte', zipf: 3.5} : {text: 'die', zipf: 7.5});
  assert.equal(windowZipf(stretch.slice(0, MIN_WINDOW_TOKENS - 1)), null, 'too short to measure');
  assert.equal(windowZipf(stretch.slice(0, MIN_WINDOW_TOKENS)), 5.5, 'a short beginner scene is one stretch');
  assert.equal(normalizeWord('I’m', 'en'), "i'm", 'the typographic apostrophe matches the list');
  assert.equal(windowZipf([...stretch.slice(2), {text: 'Die', zipf: 7.5}, {text: 'x', zipf: null}]), round((7.5 + 3.5 + ZIPF_FLOOR) / 3), 'each word once, case ignored, unlisted at the floor');
  assert.equal(windowZipf(stretch, 6), 3.5, 'very common words left out');
  assert.equal(windowZipf([...stretch, ...stretch]), windowZipf(stretch), 'length alone does not change it');
  const features = textFeatures('Die Straße ist sehr ruhig.', 'de', {frequency: de});
  assert.equal(features.frequencyTokens, 5); assert.equal(features.unlistedShare, 0.4);
}
function round(value) { return Math.round(value * 1000) / 1000; }

// --- Overall difficulty -------------------------------------------------------------------------------------
{
  const {windowContentZipf: zipf, wordsPerSentence: length} = DIFFICULTY_NORMS.es, at = (z, w) => ({windowContentZipf: zipf[0] + z * zipf[1], wordsPerSentence: length[0] + w * length[1]});
  assert.equal(overallDifficulty(at(0, 0), 'es-CL'), 0, 'an average benchmark story scores 0');
  assert.equal(overallDifficulty(at(-1, 1), 'es'), 1, 'rarer words and longer sentences are harder');
  assert.equal(overallDifficulty({wordsPerSentence: DIFFICULTY_NORMS.en.wordsPerSentence[0], windowContentZipf: DIFFICULTY_NORMS.en.windowContentZipf[0]}, 'en-GB'), 0, 'English norms resolve regional codes');
  assert.equal(overallDifficulty({wordsPerSentence: 9, windowContentZipf: null}, 'es'), null, 'no score without both parts');
}

// --- Japanese words from the frequency list (committed wordfreq data) -----------------------------------
{
  const ja = parseFrequencyList(fs.readFileSync(new URL('../data/word-frequency/ja.txt', import.meta.url), 'utf8'), 'ja');
  const split = text => segmentJapanese(text, ja).map(token => token.text).join(' ');
  assert.equal(split('おいしいラーメンを食べました。'), 'おいしい ラーメン を 食べ まし た', 'list units, not Intl.Segmenter pieces (食 べ ま した)');
  assert.equal(split('図書館で勉強していた。'), '図書館 で 勉強 し て い た');
  assert.equal(split('田中さんではありませんか。'), '田中 さん で は あり ませ ん か', 'a long hiragana run splits into its listed words');
  assert.ok(segmentJapanese('ハナコは来た。', ja)[0].text === 'ハナコ' && segmentJapanese('ハナコは来た。', ja)[0].zipf === null, 'an unlisted katakana run stays one token');
  const features = textFeatures('学校に行きます。', 'ja', {frequency: ja, segments: [{text: '学校', reading: 'がっこう'}, {text: 'に'}, {text: '行', reading: 'い'}, {text: 'きます。'}]});
  assert.equal(features.words, features.frequencyTokens, 'Japanese words use the frequency units');
  assert.ok(features.meanZipf > 5 && features.unlistedShare === 0);
  assert.equal(features.moraePerWord, round(9 / features.words));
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
  assert.deepEqual([rows[0].words, rows[0].firstMs, rows[0].silentWpm, rows[0].level, rows[0].probablyRead], [3, 1500, 60, 'A2', true]);
  assert.equal(rows[1].silentWpm, '', 'heard with chapter audio, so no speed');
  assert.deepEqual([rows[1].lookups, rows[1].lookup_note, rows[1].lookup_explain, rows[1].audioMs, rows[1].lookupsPer100Words], [3, 2, 1, 2000, 42.9]);
  const [chapter] = chapterRows(stories, signals);
  assert.deepEqual([chapter.paragraphs, chapter.paragraphsRead, chapter.silentMs, chapter.firstMs, chapter.lookups], [2, 2, 9000, 5000, 3]);
  assert.deepEqual([chapter.paragraphsTimed, chapter.silentWpm], [1, 60]);
  signals.languages.de.paragraphAudioTime = {};
  assert.equal(chapterRows(stories, signals)[0].silentWpm, 66.7, 'ratio of sums: 10 words in 9 s');
  const [language] = languageRows(stories, signals);
  assert.deepEqual([language.language, language.paragraphsReadTimed, language.wordsRead, language.pooledSilentWpm], ['de', 2, 10, 66.7]);
  const lists = loadFrequency(new URL('../data/word-frequency', import.meta.url).pathname, new Set(['de', 'es-CL', 'xx']));
  assert.deepEqual(Object.keys(lists), ['de', 'es-CL'], 'regional codes use the base list; languages without a list file are skipped');
  const [withFrequency] = paragraphRows(stories, signals, {frequency: lists});
  assert.ok(withFrequency.meanZipf > 4 && withFrequency.frequencyTokens === 3);
  assert.equal(rows[0].meanZipf, '', 'no list, empty frequency columns');
  const csv = toCsv([{a: 'x,y', b: 'say "hi"', c: 1}]);
  assert.equal(csv, 'a,b,c\n"x,y","say ""hi""",1\n');
}

console.log('PASS reading analysis: syllables, morae, script runs, word frequency and Japanese units, text features, story/signal joins and CSV');
