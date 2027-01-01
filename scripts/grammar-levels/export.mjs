// Writes the levelled texts of one language as JSON, with copies removed, for the grammar checks (development only).
//   node scripts/grammar-levels/export.mjs es /tmp/es.json [--readers]
// --readers adds the graded readers (.reference-texts/readers.json) that carry one level, and marks every text that is a
// story of such a reader with story: true.
import fs from 'node:fs';
import {CEFR, JLPT, levelledTexts, textKey} from '../word-levels/levelled-texts.mjs';

const args = process.argv.slice(2), readers = args.includes('--readers'), [language, output] = args.filter(arg => !arg.startsWith('--'));
if (!language || !output) throw Error('Usage: export.mjs <language> <output.json> [--readers]');
const STORIES = new Set(['readers', 'easyreaders']); // levelled sources that are themselves graded readers
const texts = (await levelledTexts('.reference-texts/levelled', {names: false})).filter(text => text.language === language).map(text => readers && STORIES.has(text.source) ? {...text, story: true} : text);
if (readers) {
  const seen = new Set(texts.map(textKey));
  for (const item of JSON.parse(fs.readFileSync('.reference-texts/readers.json', 'utf8'))) {
    const rank = (language === 'ja' ? JLPT : CEFR).indexOf(item.level), key = textKey(item);
    if (item.language !== language || rank < 0 || seen.has(key)) continue;
    seen.add(key); texts.push({language, source: item.source, rank, text: item.text, story: true});
  }
}
fs.writeFileSync(output, JSON.stringify(texts));
console.log(`${texts.length} texts, ${texts.filter(text => text.story).length} of them stories`);
