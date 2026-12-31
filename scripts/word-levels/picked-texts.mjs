// Adds graded texts that were picked by hand, for levels where the other sources show no clear step (development only).
//   node scripts/word-levels/picked-texts.mjs .reference-texts
// Reads .reference-texts/<language>/<levels>-candidates/candidates.json, where each text names its publisher, address,
// evidence of its level and license, and writes .reference-texts/levelled/picked-exams.json: [{language, level, source,
// group, text}]. The texts stay local and are never committed: only numbers measured on them are kept. Texts of one
// group come from the same paper.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// left out: the start of a source or a title, and why.
export const PICKED = [
  {language: 'fr', folder: 'fr/a1-a2-candidates', out: [
    'DFP', // workplace emails and product texts, unlike general reading; AI may have helped to write them
    'Bonjour de France', // A2 only, the level comes from the site's category and names no grader; reproduction needs permission
    'Lettre à Peter', 'Zidane candidat', 'Les végétaliens' // the paper names only the "basic level" certificate
  ]},
  {language: 'de', folder: 'de/c1-c2-candidates', out: [
    'ÖSD', // its terms forbid processing without written consent
    'EOI Balears', 'EOI Euskadi', 'Universität Warschau' // C1 only, so a difference between sources could pass for one between levels
  ]},
  {language: 'es', folder: 'es/b2-c1-candidates', out: [
    'El cambio climático', 'EE. UU. vuelve' // only the file name gives the level
  ]},
  {language: 'ru', folder: 'ru/c1-c2-candidates', out: [
    'warsaw', 'ECL', 'spbu-trki' // not decided yet
  ]}
];

export const pick = (texts, {language, out}) => texts.filter(({source, title}) => !out.some(start => source.startsWith(start) || title.startsWith(start)))
  .map(({level, source, group, text}) => ({language, level, source: `picked: ${source}`, group, text}));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] || '.reference-texts';
  const texts = PICKED.flatMap(item => pick(JSON.parse(fs.readFileSync(path.join(root, item.folder, 'candidates.json'), 'utf8')), item));
  fs.writeFileSync(path.join(root, 'levelled/picked-exams.json'), JSON.stringify(texts));
  for (const [name, own] of Map.groupBy(texts, item => `${item.language} ${item.level}`)) console.log(name, own.length, 'texts');
}
