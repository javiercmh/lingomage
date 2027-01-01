// The language buttons on Create: one for each language in My languages, the chosen one marked. Each language brings its
// saved level, and a level picked on Create is for that story only.
import assert from 'node:assert/strict';
import { bootApp } from './support/app-harness.mjs';

const boot = targetLanguages => bootApp({ files: { 'data/settings.json': JSON.stringify({ targetLanguages, standardizedLevels: { en: 'A2', fr: 'B1' } }) } });
const chips = app => app.el('create-language-chips').children;
const chosen = app => chips(app).filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.dataset.code);
const label = app => app.el('generate-label').textContent;

{
  const app = await boot({ en: 'enabled', fr: 'enabled' });
  assert.deepEqual(chips(app).map(button => button.dataset.code).sort(), ['en', 'fr']);
  const choose = (id, value) => { app.el(id).value = value; app.dispatch(id, 'change'); };
  choose('language', 'fr'); assert.deepEqual(chosen(app), ['fr']); assert.equal(label(app), 'Generate story · French B1');
  choose('difficulty', 'C1'); assert.equal(label(app), 'Generate story · French C1');
  choose('language', 'en'); assert.deepEqual(chosen(app), ['en']); assert.equal(label(app), 'Generate story · English A2');
  choose('language', 'fr'); assert.equal(app.el('difficulty').value, 'B1', 'the saved level did not change');
  choose('difficulty', ''); assert.equal(label(app), 'Generate story');
}
assert.deepEqual(chosen(await boot({ fr: 'enabled' })), ['fr'], 'a single language is shown too');
assert.equal(chips(await boot({})).length, 6, 'without My languages, every language can be chosen');
console.log('language chips tests passed');
