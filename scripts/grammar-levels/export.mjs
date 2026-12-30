// Writes the levelled texts of one language as JSON, with copies removed, for the grammar check (development only).
//   node scripts/grammar-levels/export.mjs es /tmp/es.json
import fs from 'node:fs';
import {levelledTexts} from '../word-levels/levelled-texts.mjs';

const [language, output] = process.argv.slice(2);
if (!language || !output) throw Error('Usage: export.mjs <language> <output.json>');
const texts = (await levelledTexts('.reference-texts/levelled', {names: false})).filter(text => text.language === language);
fs.writeFileSync(output, JSON.stringify(texts));
console.log(`${texts.length} texts`);
