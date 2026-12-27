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
assert.deepEqual(texts.flatMap(markers).sort(), ['book', 'connect', 'define', 'explain', 'key', 'key', 'language', 'level', 'level', 'service', 'service'], 'each marker once, except where the story has two versions: one or several languages, and an AI service missing or connected');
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
// A replay asks everything again, and any answer can be changed without losing the rest of the story.
{
  const app = await boot({ 'data/settings.json': JSON.stringify({ onboarding: 'done', targetLanguages: { ja: 'enabled', de: 'enabled' }, languageOrder: ['ja', 'de'], standardizedLevels: { ja: 'N4', de: 'B1' } }) });
  const saved = () => JSON.parse(app.store.get('file:data/settings.json'));
  const below = () => app.el('onboarding-below').children, paragraphs = () => app.el('onboarding-story').children;
  const press = async node => { node.handlers.click.forEach(run => run({})); await new Promise(resolve => setTimeout(resolve, 460)); };
  const gapIn = paragraph => paragraph.children.flatMap(node => node.children || []).find(node => node.dataset?.gap);
  await press(app.el('settings-tutorial'));
  assert.equal(app.el('onboarding-dialog').open, true);
  assert.equal(paragraphs().length, 1, 'starts with the reading part');
  await press(paragraphs()[0].children.find(node => node.dataset?.note === 'book'));
  assert.equal(paragraphs().length, 2, 'reading the word note continues the story');
  // Skip step skips one exercise, not both.
  await press(below()[0].children.at(-1));
  assert.equal(paragraphs().length, 3, 'defining skipped, explaining still to try');
  await press(below()[0].children.at(-1));
  const chosen = panel => panel.children.filter(node => node.attributes['aria-pressed'] === 'true').map(node => node.dataset.choice);
  const panel = () => paragraphs().find(node => node.className.includes('onboarding-editing'));
  // Nothing is skipped: the languages are asked with the present ones selected, then each level.
  assert.equal(paragraphs().length, 4);
  assert.deepEqual(chosen(below()[1]).sort(), ['de', 'ja']);
  await press(below()[2]);
  assert.equal(paragraphs().length, 5); assert.deepEqual(chosen(below().at(-1)), ['N4']);
  await press(below().at(-1).children[1]);
  assert.equal(paragraphs().length, 6); assert.deepEqual(chosen(below().at(-1)), ['B1']);
  await press(below().at(-1).children[2]);
  assert.equal(paragraphs().length, 7, 'the AI service part');
  // Changing an answer opens the choices below its sentence and keeps the rest of the story.
  await press(gapIn(paragraphs()[5]));
  assert.equal(paragraphs().indexOf(panel()), 6); assert.equal(paragraphs().length, 8);
  assert.equal(saved().standardizedLevels.de, 'B1', 'kept until another is chosen');
  await press(panel().children.at(-1).children[3]);
  assert.deepEqual(saved().standardizedLevels, { ja: 'N4', de: 'B2' });
  assert.equal(panel(), undefined); assert.equal(paragraphs().length, 7);
  await press(gapIn(paragraphs()[3]));
  assert.equal(paragraphs().indexOf(panel()), 4);
  await press(panel().children[1].children.find(node => node.dataset.choice === 'ja'));
  await press(panel().children[1].children.find(node => node.dataset.choice === 'fr'));
  assert.deepEqual(Object.keys(saved().targetLanguages).sort(), ['de', 'fr']);
  assert.equal(saved().standardizedLevels.ja, 'N4', 'a removed language keeps its level, as in My languages');
  await press(panel().children[2]);
  assert.equal(paragraphs().indexOf(panel()), 6, 'the added language is asked for its level in place');
  await press(panel().children.at(-1).children[0]);
  assert.equal(saved().standardizedLevels.fr, 'A1'); assert.equal(panel(), undefined); assert.equal(paragraphs().length, 7);
}
// Putting the AI service off still finishes the story, and the service can be opened again from there.
{
  const app = await boot({ 'data/settings.json': JSON.stringify({ onboarding: 'story', targetLanguages: { de: 'enabled' }, languageOrder: ['de'], standardizedLevels: { de: 'B1' } }) });
  const paragraphs = () => app.el('onboarding-story').children, below = () => app.el('onboarding-below').children;
  const press = async node => { node.handlers.click.forEach(run => run({})); await new Promise(resolve => setTimeout(resolve, 20)); };
  const connect = () => paragraphs()[5].children.find(node => node.dataset?.card === 'connect');
  const later = () => app.el('onboarding-help').children.at(-1).children.at(-1);
  assert.equal(paragraphs().length, 6);
  await press(connect()); await press(later());
  assert.equal(paragraphs().length, 7, 'the ending'); assert.equal(app.el('onboarding-dialog').open, true);
  await press(connect());
  assert.equal(paragraphs().length, 6, 'choosing a service again');
  await press(later()); await press(below().at(-1));
  assert.equal(app.el('onboarding-dialog').open, false);
}
console.log('PASS onboarding: fresh installs only, resumable, saved, and complete tutorial markers in every language');
