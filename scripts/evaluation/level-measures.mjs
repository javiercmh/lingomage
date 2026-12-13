// Step 1 of the comparison of level measures: measures every levelled text with the app's own level check and writes the
// result, with its sentences of narration, for level-measures.py. Development only; the texts and the output stay local.
// Run after scripts/word-levels/ranges.mjs has downloaded the texts:
//   node scripts/evaluation/level-measures.mjs .reference-texts/levelled .reference-texts/level-measures.json
import fs from 'node:fs';
import path from 'node:path';
import {analyzeText, sentencesOf} from '../../js/analysis/level-check.js';
import {CEFR, JLPT, levelledTexts, loadLists} from '../word-levels/levelled-texts.mjs';

const [folder, output] = process.argv.slice(2);
if (!output) throw Error('Usage: level-measures.mjs <levelled folder> <output.json>');
const lists = {}, rows = [];
for (const {language, source, rank, text, names, group} of await levelledTexts(folder)) {
  const levels = language === 'ja' ? JLPT : CEFR;
  // Hard words are counted against every level, so that a text's own label never leaks into its measures.
  const measures = levels.map(level => analyzeText(text, language, level, lists[language] ??= loadLists(language), {names})?.measures);
  if (!measures[0] || measures[0].words < 40 || measures[0].sentenceWords === null || measures[0].aroundSpeech) continue;
  const {sentenceWords, longSentence, clauses, variety} = measures[0];
  rows.push({language, source, rank, ...(group ? {group} : {}), sentenceWords, longSentence, clauses, variety, above: measures.map(item => item.above), narration: sentencesOf(text, language).filter(item => !item.dialogue).map(item => item.text)});
}
fs.mkdirSync(path.dirname(output), {recursive: true});
fs.writeFileSync(output, JSON.stringify(rows));
console.log(`${rows.length} texts`);
