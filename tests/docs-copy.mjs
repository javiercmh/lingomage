// Docs describe interface text; they never paste it (DESIGN.md "Write guidelines, not copy"; AGENTS.md).
// Narrow on purpose: it flags sentence-like strings from the interface code and index.html (five or more words, two or more words
// ending in . ? !, or four or more ending in …) that appear verbatim, case-sensitive, in the docs. Control and section names (short,
// unpunctuated) are allowed by DESIGN.md and are not flagged. A test cannot tell a guideline from copy; the rule
// still does that work. Prompts (js/generation/prompts.js) are not interface copy, and research and evaluation docs
// may quote prompt and model text as evidence.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('../', import.meta.url).pathname;
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]);
// Strings that are protocol contracts rather than copy, quoted deliberately. Add one only with a reason.
const ALLOWED = new Set([
  'Unsupported AI command.', // host error message the bridge matches to detect old hosts (generation-pipeline.md)
]);

const normalize = text => text.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ');
const literal = /'((?:[^'\\\n]|\\.){8,400})'|"((?:[^"\\\n]|\\.){8,400})"|`((?:[^`\\]|\\.){8,400})`/g;
const copy = new Map();
const collect = (piece, file) => {
  const text = normalize(piece.replace(/\\(.)/g, '$1')).trim(), words = text.split(' ').length;
  if (!/[A-Za-z]{3}/.test(text) || /[{}<>=;|]/.test(text) || ALLOWED.has(text)) return;
  // Up to three words ending in … ("Import story…") read as a control name, which docs may use.
  if (words >= 5 || (words >= 2 && /[.?!]$/.test(text)) || (words >= 4 && text.endsWith('…'))) copy.set(text, relative(root, file));
};
for (const file of walk(join(root, 'js')).filter(file => file.endsWith('.js') && !file.endsWith('/prompts.js'))) {
  for (const match of readFileSync(file, 'utf8').matchAll(literal)) {
    // Template literals contribute their fixed text between ${…} parts.
    for (const piece of (match[1] ?? match[2] ?? match[3]).split(/\$\{[^}]*\}/)) collect(piece, file);
  }
}
// index.html holds static copy: text between tags and user-facing attributes.
const html = join(root, 'index.html'), markup = readFileSync(html, 'utf8').replace(/<(script|style)[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, '');
for (const match of markup.matchAll(/>([^<]+)</g)) collect(match[1].replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&'), html);
for (const match of markup.matchAll(/\b(?:placeholder|aria-label|title|alt)="([^"]+)"/g)) collect(match[1], html);

const docs = ['DESIGN.md', 'README.md', 'AGENTS.md', ...walk(join(root, 'docs')).map(file => relative(root, file))
  .filter(file => file.endsWith('.md') && !/^docs\/(research|evaluation)\//.test(file))];
const found = [];
for (const doc of docs) {
  const text = normalize(readFileSync(join(root, doc), 'utf8'));
  for (const [string, source] of copy) if (text.includes(string)) found.push(`${doc} quotes "${string}" from ${source}`);
}
assert.ok(copy.size > 100, 'the scan found interface strings');
assert.deepEqual(found, [], 'Describe interface text in docs instead of pasting it (DESIGN.md "Write guidelines, not copy"):\n' + found.join('\n'));
console.log(`PASS docs describe interface text without pasting it (${copy.size} interface strings, ${docs.length} docs)`);
