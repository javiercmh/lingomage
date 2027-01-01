// The language buttons on Create: one for each language in My languages, the chosen one marked. Each language brings its
// saved level, and a level picked on Create is for that story only.
import assert from 'node:assert/strict';
import { bootApp } from './support/app-harness.mjs';

const boot = targetLanguages => bootApp({ files: { 'data/settings.json': JSON.stringify({ targetLanguages, standardizedLevels: { en: 'A2', fr: 'B1' } }) } });
const chips = app => app.el('create-language-chips').children;
const chosen = app => chips(app).filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.dataset.code);
const find = (node, id) => { for (const child of node.children || []) { const found = child.id === id ? child : find(child, id); if (found) return found; } return null; };
const level = app => app.el('create-levels').children.filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.textContent).join();

{
  const app = await boot({ en: 'enabled', fr: 'enabled' });
  assert.deepEqual(chips(app).map(button => button.dataset.code).sort(), ['en', 'fr']);
  const choose = (id, value) => { app.el(id).value = value; app.dispatch(id, 'change'); };
  choose('language', 'fr'); assert.deepEqual(chosen(app), ['fr']); assert.equal(level(app), 'B1');
  choose('difficulty', 'C1'); assert.equal(level(app), 'C1');
  choose('language', 'en'); assert.deepEqual(chosen(app), ['en']); assert.equal(level(app), 'A2');
  choose('language', 'fr'); assert.equal(app.el('difficulty').value, 'B1', 'the saved level did not change');
  choose('difficulty', ''); assert.equal(level(app), '', 'no level yet');
}
assert.deepEqual(chosen(await boot({ fr: 'enabled' })), ['fr'], 'a single language is shown too');
assert.equal(chips(await boot({})).length, 6, 'without My languages, every language can be chosen');
{
  // While a story is unfinished, Create stays locked on its level, also when My languages changes the saved one.
  const op = { id: 'op-1', kind: 'create', stage: 'prose', language: 'fr', config: {}, input: { topic: 'x', difficulty: 'B1' }, request: null, promptVersion: 'older', safeguardVersion: 'older', error: 'Stopped.', createdAt: 'then' };
  const app = await bootApp({ files: { 'data/settings.json': JSON.stringify({ targetLanguages: { en: 'enabled', fr: 'enabled' }, standardizedLevels: { en: 'A2', fr: 'B1' } }), 'data/generation-checkpoints.json': JSON.stringify([op]) } });
  assert.equal(app.el('difficulty').disabled, true);
  const saved = find(app.el('target-language-options'), 'starting-point-fr'); saved.value = 'A2'; saved.handlers.change.forEach(handler => handler());
  assert.equal(JSON.parse(app.file('data/settings.json')).standardizedLevels.fr, 'A2', 'the new level is saved');
  assert.equal(level(app), 'B1', 'Create keeps the level of the unfinished story');
  assert.ok(app.el('create-levels').children.every(button => button.disabled), 'the level buttons stay locked');
}
console.log('language chips tests passed');
