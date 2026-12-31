// Word levels, the level check and its ranges (PED-004, docs/research/level-indicators.md), with the packaged lists.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseWordLevels, UNKNOWN_LEVEL} from '../js/analysis/word-levels.js';
import {analyzeText, compareWithRange, levelFindings, levelRank, plainParts, LEVEL_CHECK_VERSION} from '../js/analysis/level-check.js';
import {createLevelAnalysis} from '../js/generation/level-analysis.js';
import {parseFrequencyList} from '../js/analysis/word-frequency.js';
import {polishFindings, polishInstructions, needsPolish} from '../js/generation/prompts.js';

const readFile = name => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const LANGUAGES = ['de', 'en', 'es', 'fr', 'ja', 'ru'];
const lists = Object.fromEntries(LANGUAGES.map(language => {
  const frequency = parseFrequencyList(readFile(`data/word-frequency/${language}.txt`), language);
  return [language, {frequency, words: parseWordLevels({levels: readFile(`data/word-levels/${language}.txt`), forms: readFile(`data/word-forms/${language}.txt`), frequency}, language)}];
}));

// Lists without frequency: forms reach their dictionary word, and the easiest reading wins.
{
  const words = parseWordLevels({levels: 'fahren sein\nziel\nerleichtern', forms: 'f|ahren ahre uhr\n|sein ist war\nerleichter|n t te'}, 'de');
  assert.equal(words.lookup('Fahre').level, 0); assert.equal(words.lookup('fuhr').lemma, 'fahren'); assert.equal(words.lookup('ist').level, 0);
  assert.equal(words.lookup('Erleichterte').level, 2); assert.equal(words.lookup('Zwieback').level, UNKNOWN_LEVEL);
  assert.throws(() => parseWordLevels({levels: '', forms: ''}, 'de'), /Empty word-level list/);
}
// Packaged lists: everyday words in inflected forms sit low, and the words that made beginner stories hard do not.
for (const [language, easy, hard] of [
  ['de', ['fahre', 'ging', 'Fahrkarten', 'Straße'], ['Karton', 'erleichtert']],
  ['en', ['went', 'children', 'I’m', 'don’t', 'here’s'], ['parcel', 'shopkeeper', 'counter']],
  ['es', ['dijeron', 'tengo', 'cuántos'], ['etiqueta', 'mostrador']],
  ['ru', ['пошёл', 'моего', 'друзья', 'сказала'], ['перепутал', 'прилавке']],
  ['ja', ['食べ', '買い', '友達', 'は', '歩き', '洗い', '友だち', 'こんにちは'], ['受け取り', '行き先']]
]) {
  for (const word of easy) assert.ok(lists[language].words.lookup(word).level === 0, `${word} is a first-level word`);
  for (const word of hard) assert.ok(lists[language].words.lookup(word).level > 0, `${word} is above the first level`);
}
// Spanish object pronouns written onto a verb are A2 at least; one that can be reflexive leaves the verb's level, and
// words that only look like it keep their own.
for (const word of ['buscarla', 'dándole', 'dímelo', 'hazlo', 'dale', 'hacerlo']) assert.equal(lists.es.words.lookup(word).level, 1, word);
assert.equal(lists.es.words.lookup('etiquetarlo').level, lists.es.words.lookup('etiquetar').level, 'never easier than the verb'); assert.equal(lists.es.words.lookup('hola').level, 0);
for (const word of ['ayúdame', 'vete', 'levantarse']) assert.equal(lists.es.words.lookup(word).level, 0, word);
for (const [word, lemma] of [['suerte', 'suerte'], ['velas', 'vela'], ['ídolo', 'ídolo'], ['corrales', 'corral'], ['escaparate', 'escaparate'], ['caminante', 'caminante']]) assert.equal(lists.es.words.lookup(word).lemma, lemma);
// Everyday words that are rare in the frequency list still have a level.
for (const [language, words] of [['de', ['Stadtplan', 'Reisebüro', 'Jugendherberge']], ['es', ['esquiar', 'bañador']]]) for (const word of words) assert.ok(lists[language].words.lookup(word).level < 3, word);
// Names never count as vocabulary: from the plan in every language, by their capitals where nouns have none.
{
  const de = analyzeText('Özdemir wartet. Özdemirs Karton ist da.', 'de', 'A1', lists.de, {names: ['Özdemir']});
  assert.deepEqual(de.hardWords.map(item => item.word), ['Karton']);
  const en = analyzeText('Then Maya looks at the parcel. Maya smiles.', 'en', 'A1', lists.en);
  assert.deepEqual(en.hardWords.map(item => item.word), ['parcel']);
  const ru = analyzeText('Вот билет Бориславы.', 'ru', 'A1', lists.ru, {names: ['Борислава']});
  assert.deepEqual(ru.hardWords, []);
  assert.equal(analyzeText('Text.', 'de', 'unknown', lists.de), null); assert.equal(analyzeText('…', 'de', 'A1', lists.de), null);
}
// Japanese names the plan left out: an ungraded word with a title is a name everywhere, a trade is not.
{
  const hard = text => analyzeText(text, 'ja', 'N5', lists.ja).hardWords.map(item => item.word);
  assert.ok(hard('中村は箱を見ます。').includes('中村'));
  assert.ok(!hard('中村は箱を見ます。「中村さん、どうぞ」').includes('中村'));
  assert.ok(hard('店主は箱を見ます。「店主さん、どうぞ」').includes('店主'));
}
// German der/die/das after a comma: a relative clause counts, a demonstrative that opens a main clause does not.
{
  // Three plain sentences more, because fewer than four are not judged.
  const clauses = text => analyzeText(`${text} Es ist spät. Sie isst Brot. Er geht.`, 'de', 'A1', lists.de).measures.clauses * 4;
  for (const text of ['Ja, das ist mein Paket.', 'Oh, das kann ich nicht lesen.', 'Nein, der kommt heute nicht.']) assert.equal(clauses(text), 0, text);
  for (const text of ['Das ist der Mann, der heute kommt.', 'Dort ist das Kind, das schläft.', 'Ich sehe das Haus, das mein Vater kauft.']) assert.equal(clauses(text), 1, text);
  assert.equal(clauses('Das Kind, das das Buch liest, lacht.'), 1, 'only the word after the comma counts');
}
// Findings quote this draft: the hardest sentence first, planned words marked.
const ranges = JSON.parse(readFile('data/level-ranges.json'));
{
  const text = 'Ana mira su boleto. El dependiente examina la etiqueta descolorida del paquete sobre el mostrador. Luis está aquí.';
  const analysis = analyzeText(text, 'es', 'A1', lists.es, {names: ['Ana', 'Luis'], planned: ['etiquetas']}), comparison = compareWithRange(analysis.measures, 'es-CL', 'A1', ranges);
  assert.equal(comparison.reads, 'harder'); assert.ok(comparison.measures.includes('above'));
  const findings = levelFindings(analysis, comparison);
  assert.match(findings.hardestSentences[0].text, /mostrador/);
  assert.equal(findings.wordsAboveLevel.find(item => item.word === 'etiqueta').planned, true);
  for (const item of findings.wordsAboveLevel) assert.ok(text.includes(item.word), 'every finding is quoted from the draft');
}
{ // A planned topic word is meant to be repeated, so only its first use counts as difficult.
  const text = 'Das ist ein Karton. Der Karton ist rot.', above = planned => analyzeText(text, 'de', 'A1', lists.de, {planned}).measures.above;
  assert.equal(above([]), 0.25); assert.equal(above(['Karton']), 0.125);
}
// Ranges exist for every offered level and grow with it; a text is too easy only when words and sentences agree.
assert.equal(ranges.version, LEVEL_CHECK_VERSION, 'rebuild data/level-ranges.json after changing the check');
for (const language of LANGUAGES) {
  assert.equal(ranges.languages[language].length, 6);
  ranges.languages[language].forEach((range, rank, all) => {
    for (const key of ['above', 'atLevel', 'sentenceWords', 'longSentence']) assert.ok(range[key][0] <= range[key][1], `${language} ${rank} ${key}`);
    if (rank) assert.ok(range.sentenceWords[1] >= all[rank - 1].sentenceWords[1]);
  });
}
const plain = {above: 0, atLevel: 0, sentenceWords: 4, longSentence: 6, clauses: 0, variety: 0.6};
assert.equal(compareWithRange(plain, 'de', 'B2', ranges).reads, 'easier');
assert.equal(compareWithRange({...plain, sentenceWords: 12}, 'de', 'B2', ranges).reads, 'inside', 'one plain measure is a style');
assert.equal(compareWithRange(plain, 'de', 'A1', ranges).reads, 'inside', 'the first level cannot be too easy');
// A plain B2, C1 or C2 draft is told which part is plainer than the middle published text; the other levels have no such middle.
{ const range = {middle: {sentenceWords: 17, contentZipf: 4.6}}, plainOf = (sentenceWords, zipf) => plainParts({sentenceWords}, zipf, range);
  assert.deepEqual(plainOf(12.2, 4.5), {plain: ['sentences'], sentenceLength: {average: 12, usual: 17}}); assert.deepEqual(plainOf(18, 4.7), {plain: ['words']});
  assert.deepEqual(plainOf(12, 4.7).plain, ['sentences', 'words']); assert.deepEqual(plainOf(null, 4.5), {plain: ['sentences', 'words']}); assert.equal(plainParts({sentenceWords: 5}, 5, {}), null);
  const c2 = {middle: {...range.middle, plainZipf: 4.7}}, plainAtC2 = (sentenceWords, zipf) => plainParts({sentenceWords}, zipf, c2).plain;
  assert.deepEqual([plainAtC2(12, 4.65), plainAtC2(12, 4.75), plainAtC2(18, 4.65)], [['sentences'], ['sentences', 'words'], ['words']], 'short sentences explain a C2 draft unless its words are clearly plain');
  for (const levels of Object.values(ranges.languages)) for (const [rank, level] of levels.entries()) if (level.middle) assert.equal(level.middle.plainZipf > level.middle.contentZipf, rank === 5);
  for (const [language, levels] of Object.entries(ranges.languages)) assert.deepEqual(levels.map(level => Boolean(level.middle)), [0, 1, 2, 3, 4, 5].map(rank => language !== 'ja' && rank >= 3)); }
// Only narration is measured as sentences: not speech, not the title. A story told in speech is not judged by length.
assert.equal(compareWithRange({...plain, sentenceWords: null, longSentence: null, clauses: null}, 'de', 'B2', ranges).reads, 'inside');
for (const [language, text, length] of [
  ['de', 'Er kommt heute sehr spät. „Ja!“, sagt sie. Sie liest ein Buch. Er geht wieder weg. „Nein.“ Es regnet hier oft.', 4.25],
  // Both directions of guillemets, and the narration between two quotes stays narration.
  ['de', 'Er kommt heute sehr spät. »Ja!«, sagt sie. Sie liest ein Buch. Er geht wieder weg. »Nein.« Es regnet hier oft.', 4.25],
  ['de', 'Er kommt heute sehr spät. «Ja!», sagt sie. Sie liest ein Buch. Er geht wieder weg. «Nein.» Es regnet hier oft.', 4.25],
  ['es', 'Ana llega a casa.\n—Hola —dice Ana. Está cansada.\nLuis lee un libro.\nEl perro duerme aquí.\nLa puerta está abierta.', 4],
  ['en', 'He walks very slowly home. “Yes,” she says. “Come in!” She reads a book. They eat some bread. It rains here often.', 4.25],
  // British single quotes, curly or straight, beside apostrophes and a quoted term.
  ['en', 'He walks very slowly home. ‘Yes, it’s late,’ she says. ‘Come in!’ She reads a book. They eat some bread. It rains here often.', 4.25],
  ['en', "He takes the girls' money. 'Yes, it's late,' she says. 'Come in!' She reads the word 'cups' twice. They eat some bread. It rains here often.", 4.75],
  ['en', 'He comes. “Yes,” she says.', null]
]) assert.equal(analyzeText(text, language, 'A2', lists[language]).measures.sentenceWords, length, text);
{
  const story = 'Anna kommt nach Hause. Sie ist heute müde. „Hallo“, sagt der Vater. Er kocht eine Suppe. Dann essen sie zusammen.', long = `${story} „Ich glaube, dass du müde bist, weil du heute so lange in der Schule warst“, sagt er.`;
  const of = (text, options) => analyzeText(text, 'de', 'A1', lists.de, options).measures, sentence = ({sentenceWords, longSentence, clauses}) => ({sentenceWords, longSentence, clauses});
  assert.deepEqual(sentence(of(long)), sentence(of(story)), 'long speech leaves the sentence measures alone');
  assert.deepEqual(sentence(of(story, {title: 'Ja'})), sentence(of(story)), 'so does the title'); assert.equal(of(story, {title: 'Ja'}).words, of(story).words + 1);
}
{ // Where every sentence holds a quote, what is told around the quotes is measured: it can be too hard, never too easy.
  const long = '田中さんは「はい」と言って、テーブルの上から大きい箱を取って、店の前で待っている山田さんに渡しました。', told = analyzeText(long.repeat(4), 'ja', 'N4', lists.ja).measures;
  assert.ok(told.aroundSpeech && told.sentenceWords > 15 && told.clauses === null); assert.equal(compareWithRange(told, 'ja', 'N4', ranges).reads, 'harder');
  const tags = analyzeText('„Ja“, sagt Anna. „Nein“, sagt Ben. „Gut“, sagt Anna. „Bis dann“, sagt Ben.', 'de', 'B1', lists.de, {names: ['Anna', 'Ben']}).measures;
  assert.equal(tags.sentenceWords, 2); assert.equal(compareWithRange({...tags, atLevel: 0}, 'de', 'B1', ranges).reads, 'inside');
}
assert.equal(compareWithRange(plain, 'it', 'A1', ranges), null);
// Russian is measured at every level, C2 on 12 whole texts only.
assert.ok(ranges.languages.ru.every(item => !item.assumed));
// Spanish is measured at every level. Its A1 limits hold back a draft with short sentences but too many hard words.
assert.ok(ranges.languages.es.every(item => item.texts >= 15 && !item.assumed));
assert.deepEqual(ranges.languages.ja.map(item => Boolean(item.assumed)), [true, true, false, false, false, true], 'Japanese vocabulary is measured from N3 to N1');
assert.ok(ranges.languages.ja[5].above[1] > ranges.languages.ja[4].above[1] && ranges.languages.ja[5].above[1] < 0.06, 'C2 counts the same words as N1, so its limit stays near');
assert.equal(lists.ja.words.lookup('強い').lemma, '強い', 'an adjective is no stem of 強いる');
assert.deepEqual(compareWithRange({...plain, above: 0.06}, 'es', 'A1', ranges).measures, ['above']);
// Japanese sentence lengths come from graded readers: nine words a sentence is usual at N4 and long at N5.
const japanese = {above: 0.03, atLevel: 0.05, sentenceWords: 9, longSentence: 13, variety: 0.6};
{
  // Labels, exclamations and speech without quotation marks are no narration; a name in hiragana counts as one word.
  const told = 'ゆいとけんは駅にいます。ゆいは切符を見ます。けんも切符を見ます。はなは駅で話します。', measure = (text, names) => analyzeText(text, 'ja', 'N5', lists.ja, {names}).measures;
  assert.equal(measure(told, ['ゆい', 'けん', 'はな']).sentenceWords, 6.5);
  assert.equal(measure(`にんじん\nおなかすいたね\n${told}\nおいしいよ。`, ['ゆい', 'けん', 'はな']).sentenceWords, 6.5);
  assert.equal(measure('母は友達とはなします。'.repeat(4), ['はな']).words, measure('母は友達とはなします。'.repeat(4), []).words, 'a name is not cut out of a verb');
}
assert.equal(compareWithRange(japanese, 'ja', 'N4', ranges).reads, 'inside');
assert.deepEqual(compareWithRange(japanese, 'ja', 'N5', ranges).measures, ['sentenceWords', 'longSentence']);
// A1 and N5 start from zero: their limit is the middle published text, far below that of the next level.
assert.equal(compareWithRange({...plain, sentenceWords: 7}, 'de', 'A1', ranges).reads, 'harder'); assert.equal(compareWithRange({...plain, sentenceWords: 7}, 'de', 'A2', ranges).reads, 'inside');
{
  const n5 = {...japanese, sentenceWords: 9}, limit = ranges.languages.ja[0].sentenceWords[1];
  assert.equal(levelFindings({measures: n5, hardWords: [], sentences: []}, compareWithRange(n5, 'ja', 'N5', ranges)).sentenceLength.atMost, Math.floor(limit), 'the target never lies above the limit');
  const findings = {wordsAboveLevel: [], hardestSentences: [], sentenceLength: {average: 10, atMost: 6}};
  assert.deepEqual(polishFindings('N5', {findings}).sentenceLength, {average: 10, atMost: 6}); assert.deepEqual(polishFindings('N4', {findings}).sentenceLength, {average: 10, atMost: 6}); for (const level of ['N3', 'B1']) assert.deepEqual(polishFindings(level, {findings}).sentenceLength, {average: 10, atMost: 6}); assert.equal(polishFindings('N2', {findings}), null, 'higher levels are not shortened by length');
  assert.match(polishInstructions('Japanese', '', 'N3', {reads: 'harder', ...findings}), /Bring the average close to that/); assert.doesNotMatch(polishInstructions('Japanese', '', 'N3', {reads: 'harder', wordsAboveLevel: [], hardestSentences: []}), /Bring the average close/);
  for (const level of ['A1', 'A2', 'B1', 'B2']) assert.match(polishInstructions('English', '', level, {reads: 'harder', ...findings}), /Tell exactly what the draft tells/); assert.doesNotMatch(polishInstructions('English', '', 'B1', {reads: 'easier'}), /Tell exactly/);
  assert.match(polishInstructions('Japanese', '', 'N5', findings), /never put a speaker’s name in front of a line as in a play/);
  assert.match(polishInstructions('Japanese', '', 'N5', findings), /Shorten most of them/);
  assert.match(polishInstructions('Japanese', '', 'N4', findings), /joined by an everyday link may stay/); assert.doesNotMatch(polishInstructions('Japanese', '', 'N4', findings), /one action each/);
  assert.doesNotMatch(polishInstructions('Japanese', '', 'N5', {wordsAboveLevel: [], hardestSentences: []}), /Shorten most of them/);
}
{ // Narration far over the N4 limit is brought to the middle of the level, not just under its upper end.
  const measures = {...japanese, sentenceWords: 15}, comparison = compareWithRange(measures, 'ja', 'N4', ranges);
  assert.deepEqual(levelFindings({measures, hardWords: [], sentences: []}, comparison).sentenceLength, {average: 15, atMost: Math.round(ranges.languages.ja[1].sentenceAim)});
  for (const levels of Object.values(ranges.languages)) assert.ok(levels[1].sentenceAim > levels[1].sentenceWords[0] && levels[1].sentenceAim < levels[1].sentenceWords[1]);
}
assert.deepEqual(['A1', 'N5', 'C2', 'x'].map(levelRank), [0, 0, 5, null]);
// What each level does with the result.
assert.equal(needsPolish('B1'), false); assert.equal(needsPolish('B1', {summary: {reads: 'unknown'}}), false); assert.equal(needsPolish('A1'), true);
// A2 and N4 keep a draft that fits or reads easier; A1 and N5 are always edited.
for (const level of ['A2', 'N4']) {
  const edited = (reads, above) => needsPolish(level, {summary: {reads, measures: {above}}});
  assert.equal(edited('inside', 0.02), false); assert.equal(edited('easier', 0), false, 'an easy draft is kept');
  assert.equal(edited('inside', 0.03), false); assert.equal(edited('harder', 0.01), true); assert.equal(edited('unknown', 0), true);
  assert.equal(needsPolish(level), true, 'without a check it is edited');
}
assert.equal(needsPolish('N5', {summary: {reads: 'inside', measures: {above: 0}}}), true);
assert.equal(polishFindings('C2', {findings: {reads: 'easier'}}), null);
assert.deepEqual(polishFindings('B1', {findings: {reads: 'easier'}}), {reads: 'easier'});
// The app's check: summary and findings from packaged files, and null instead of an error when a list is missing.
{
  const op = {language: 'de', input: {difficulty: 'A1'}, plan: {vocabulary: [{word: 'Karton'}], story: {names: ['Mia']}}}, prose = {title: 'Der Karton', story: 'Mia sieht einen Karton. Der Karton ist rot.'};
  const result = createLevelAnalysis({readFile})(op, prose);
  assert.ok(result.summary.measures.words > 8); assert.equal(result.findings.wordsAboveLevel[0].planned, true); assert.equal(result.findings.wordsAboveLevel[0].times, 3);
  assert.ok(!JSON.stringify(result.summary).includes('Karton'), 'the saved summary holds numbers only');
  // Just below the line that N2 and N1 share, a draft reaches N1 only; Japanese C2 is never judged against it.
  const reaches = (level, short) => createLevelAnalysis({readFile})({language: 'ja', input: {difficulty: level}}, {title: '', story: '彼は窓の外を静かに眺めていた。'.repeat(short) + '長い会議が終わったあと、彼は誰もいない廊下を歩きながら、昨日の約束を思い出していた。'.repeat(2) + '古い商店街の角にある小さな喫茶店で、彼女は冷めかけた珈琲を前にしたまま、届かなかった手紙の意味を長いあいだ考え続けていた。'}).summary.reaches;
  assert.deepEqual([reaches('N1', 2), reaches('N2', 2), reaches('C2', 2), reaches('N1', 3)], [true, false, undefined, false]);
  // The further a draft lies below its line, the stronger the edit it asks for.
  const strength = (level, story) => createLevelAnalysis({readFile})({language: 'de', input: {difficulty: level}}, {title: '', story}).findings.enrich?.strength;
  const plainStory = 'Mia sieht einen Karton und nimmt ihn mit nach Hause. '.repeat(6), richer = 'Die Verkäuferin legte den Karton auf den Tisch, weil sie wusste, dass der alte Nachbar noch einmal zurückkommen würde. '.repeat(4);
  assert.deepEqual([strength('C1', plainStory), strength('A2', plainStory)], ['far', undefined]);
  assert.ok(['slight', 'clear', undefined].includes(strength('B2', richer)));
  // Only a C1 text far above its line is too hard; its findings then carry the usual sentence length.
  const dense = 'Ungeachtet der unverkennbaren Zerknirschung, die sich in den verhärmten Gesichtszügen des Nachlassverwalters abzeichnete, beharrte die betagte Antiquarin, deren Langmut sprichwörtlich war, auf der unverzüglichen Rückerstattung der veruntreuten Kostbarkeiten. '.repeat(4);
  const hard = (level, story) => createLevelAnalysis({readFile})({language: 'de', input: {difficulty: level}}, {title: '', story});
  assert.equal(hard('C1', dense).summary.tooHard, true); assert.ok(hard('C1', dense).findings.ease.sentenceLength.atMost < 20); assert.ok(hard('C1', dense).findings.ease.wordsAboveLevel.length);
  for (const other of [hard('C2', dense), hard('B2', dense), hard('C1', 'Mia sieht einen Karton und nimmt ihn mit nach Hause. '.repeat(6))]) { assert.equal(other.summary.tooHard, undefined); assert.equal(other.findings.ease, undefined); }
  assert.equal(createLevelAnalysis({readFile: () => ''})(op, prose), null);
  assert.equal(createLevelAnalysis({readFile() { throw Error('missing'); }})(op, prose), null);
}
// Packaged with their licenses and refreshed by updates.
const manifest = JSON.parse(readFile('manifest.json'));
for (const name of ['data/level-ranges.json', ...['word-frequency', 'word-levels', 'word-forms'].flatMap(folder => [`data/${folder}/README.md`, ...LANGUAGES.map(language => `data/${folder}/${language}.txt`)])]) {
  assert.ok(manifest.files.includes(name) && manifest.app2Update.managedFiles.includes(name), name);
}
console.log('PASS level check: word levels, names, findings, ranges, per-level use and missing lists');
