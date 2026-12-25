// The language buttons on Create name each language's saved reading level, including after it changes in My languages.
import assert from 'node:assert/strict';
import { bootApp } from './support/app-harness.mjs';

const app = await bootApp({ files: { 'data/settings.json': JSON.stringify({ targetLanguages: { en: 'enabled', fr: 'enabled' }, standardizedLevels: {} }) } });
const find = (node, match) => match(node) ? node : (node.children || []).reduce((found, child) => found || find(child, match), null);
const chip = code => app.el('create-language-chips').children.find(button => button.dataset.code === code);
const chipLevel = code => find(chip(code), node => node.className === 'create-chip-level')?.textContent;
// French is the language not selected on Create, then the selected one.
for (const [selected, level] of [['en', 'A2'], ['fr', 'B1']]) {
  app.el('language').value = selected;
  const select = find(app.el('target-language-options'), node => node.id === 'starting-point-fr');
  select.value = level;
  app.click({ handlers: { click: select.handlers.change } });
  assert.equal(chipLevel('fr'), level);
}
console.log('language chips tests passed');
