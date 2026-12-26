// First launch (js/screens/onboarding.js): who sees it, what it saves, and that every translation of the tutorial keeps
// the words, cards and gaps the story depends on.
import assert from 'node:assert/strict';
import { DISPLAY_LANGUAGES } from '../js/core/i18n.js';
import { mergeSettings, settingsSnapshot, validSettings } from '../js/core/workspace-storage.js';
import { needsOnboarding } from '../js/screens/onboarding.js';
import { bootApp } from './support/app-harness.mjs';
import { readFileSync } from 'node:fs';

// Only an unused install; an interrupted tutorial comes back, a finished or skipped one does not.
assert.equal(needsOnboarding({ appLanguage: 'auto' }, []), true);
assert.equal(needsOnboarding({ onboarding: 'story', targetLanguages: { de: 'enabled' } }, []), true);
assert.equal(needsOnboarding({ onboarding: 'done' }, []), false);
assert.equal(needsOnboarding({}, [{ id: 'a' }]), false, 'someone with stories');
assert.equal(needsOnboarding({ targetLanguages: { de: 'enabled' } }, []), false, 'someone with languages');
assert.equal(needsOnboarding({ languageSetupDismissed: true }, []), false, 'someone who dismissed the setup');

// The state is saved with the settings.
assert.equal(validSettings({ onboarding: 'done' }), true); assert.equal(validSettings({ onboarding: true }), false);
const snapshot = settingsSnapshot({ onboarding: 'done' });
assert.equal(mergeSettings({}, snapshot, settingsSnapshot({})).onboarding, 'done');

// At start-up: opens on a fresh install, never over existing work or an unreadable store.
const boot = files => bootApp({ files: { 'data/stories.json': '[]', 'data/settings.json': '{"appLanguage":"auto"}', 'data/generation-checkpoints.json': '[]', ...files } });
assert.equal((await boot({})).el('onboarding-dialog').open, true);
assert.equal((await boot({ 'data/settings.json': '{"targetLanguages":{"de":"enabled"}}' })).el('onboarding-dialog').open, false);
assert.equal((await boot({ 'data/settings.json': '{"onboarding":"done"}' })).el('onboarding-dialog').open, false);
assert.equal((await boot({ 'data/stories.json': '{broken' })).el('onboarding-dialog').open, false);

// The same markers in every language: [word|note], {phrase|card}, *held words|action*, <gap>.
const source = readFileSync(new URL('../js/screens/onboarding.js', import.meta.url), 'utf8');
const markers = text => [...text.matchAll(/\|(\w+)[\]}*]|<(language|level)>/g)].map(match => match[1] || match[2]).sort();
const texts = [...source.matchAll(/(?<![\w.$])t\('([^'\n]+)'/g)].map(match => match[1]).filter(text => markers(text).length);
assert.deepEqual(texts.flatMap(markers).sort(), ['book', 'connect', 'define', 'explain', 'ink', 'key', 'language', 'level', 'level', 'service'], 'each marker once, and the level for one language and for several');
for (const code of Object.keys(DISPLAY_LANGUAGES).filter(code => code !== 'en')) {
  const catalog = (await import(`../js/i18n/${code}.js`)).default;
  for (const text of texts) assert.deepEqual(markers(catalog[text]), markers(text), `${code}: ${text}`);
}
// Several languages: resumed at the choice, confirmed together, then one level each.
{
  const app = await boot({ 'data/settings.json': JSON.stringify({ onboarding: 'story', targetLanguages: { ja: 'enabled' }, languageOrder: ['ja', 'de', 'es'] }) });
  const saved = () => JSON.parse(app.store.get('file:data/settings.json'));
  const controls = () => app.el('onboarding-below').children;
  const press = async node => { node.handlers.click.forEach(run => run({})); await new Promise(resolve => setTimeout(resolve, 460)); };
  const chip = code => controls()[1].children.find(node => node.dataset.choice === code);
  assert.equal(chip('ja').attributes['aria-pressed'], 'true');
  await press(chip('ru')); await press(chip('de')); await press(chip('ru'));
  assert.deepEqual(Object.keys(saved().targetLanguages), ['ja', 'de'], 'a second tap takes a language back');
  assert.deepEqual(saved().languageOrder.filter(code => saved().targetLanguages[code]), ['ja', 'de'], 'in the order they were chosen');
  await press(controls()[2]);
  assert.equal(app.el('onboarding-story').children.length, 5, 'one level sentence at a time');
  await press(controls().at(-1).children[1]);
  assert.equal(app.el('onboarding-story').children.length, 6);
  await press(controls().at(-1).children[2]);
  assert.deepEqual(saved().standardizedLevels, { ja: 'N4', de: 'B1' });
  assert.equal(app.el('onboarding-story').children.length, 7, 'then the AI service');
}
// A replay can change what was set up before it: remove a language and pick another level.
{
  const app = await boot({ 'data/settings.json': JSON.stringify({ onboarding: 'done', targetLanguages: { ja: 'enabled', de: 'enabled' }, languageOrder: ['ja', 'de'], standardizedLevels: { ja: 'N4', de: 'B1' } }) });
  const saved = () => JSON.parse(app.store.get('file:data/settings.json'));
  const below = () => app.el('onboarding-below').children, paragraphs = () => app.el('onboarding-story').children;
  const press = async node => { node.handlers.click.forEach(run => run({})); await new Promise(resolve => setTimeout(resolve, 460)); };
  const gapIn = paragraph => paragraph.children.flatMap(node => node.children || []).find(node => node.dataset?.gap);
  await press(app.el('settings-tutorial'));
  assert.equal(app.el('onboarding-dialog').open, true);
  assert.equal(paragraphs().length, 1, 'starts with the reading part');
  await press(paragraphs()[0].children.find(node => node.dataset?.card === 'ink'));
  await press(app.el('onboarding-help').children[1].children[0].children[1].children[0]);
  await press(below()[1]);
  assert.equal(paragraphs().length, 7, 'both levels are known');
  await press(gapIn(paragraphs()[5]));
  assert.equal(saved().standardizedLevels.de, 'B1', 'kept until another is chosen');
  const marked = below().at(-1).children.filter(node => node.attributes['aria-pressed'] === 'true').map(node => node.dataset.choice);
  assert.deepEqual(marked, ['B1']);
  await press(below().at(-1).children[3]);
  assert.deepEqual(saved().standardizedLevels, { ja: 'N4', de: 'B2' });
  await press(gapIn(paragraphs()[3]));
  await press(below()[1].children.find(node => node.dataset.choice === 'ja'));
  assert.deepEqual(Object.keys(saved().targetLanguages), ['de']);
  await press(below()[2]);
  assert.equal(paragraphs().length, 6, 'one language, one level');
  assert.equal(saved().standardizedLevels.ja, 'N4', 'a removed language keeps its level, as in My languages');
}
console.log('PASS onboarding: fresh installs only, resumable, saved, and complete tutorial markers in every language');
