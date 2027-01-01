// Display languages (docs/architecture/display-languages.md): catalog completeness, lookup, and the language of AI-written help.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DISPLAY_LANGUAGES, configureLanguage, explanationField, explanationLanguage, localize, resolveAppLanguage, t, tn } from '../js/core/i18n.js';
import { defineInstructions, helpInstructions, notesInstructions, planInstructions } from '../js/generation/prompts.js';
import { validateDefinedNote, validateNotes } from '../js/generation/learning-validation.js';
import { mergeSettings, settingsChanges, settingsSnapshot, validSettings } from '../js/core/workspace-storage.js';
import { ideasFor } from '../js/core/story-ideas.js';
import { recoverySummary } from '../js/generation/generation-errors.js';

const root = new URL('../', import.meta.url).pathname;
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]);
const codes = Object.keys(DISPLAY_LANGUAGES).filter(code => code !== 'en');
const catalogs = Object.fromEntries(await Promise.all(codes.map(async code => [code, (await import(`../js/i18n/${code}.js`)).default])));
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
for (const code of codes) assert(manifest.files.includes(`js/i18n/${code}.js`));

// Every catalog has the same keys, the same placeholders, and the plural forms its language needs.
const keys = Object.keys(catalogs.de).sort();
const holes = text => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]))].sort().join();
for (const code of codes) {
  assert.deepEqual(Object.keys(catalogs[code]).sort(), keys, `${code}: same keys as German`);
  const categories = new Intl.PluralRules(code).resolvedOptions().pluralCategories;
  for (const [key, entry] of Object.entries(catalogs[code])) {
    const forms = typeof entry === 'string' ? [entry] : Object.values(entry);
    // Spanish also lists "many" (millions), which falls back to "other".
    if (typeof entry !== 'string') for (const category of categories) assert(entry[category] || (['es', 'fr'].includes(code) && category === 'many'), `${code}: ${key} lacks ${category}`);
    for (const form of forms) { assert(form.trim(), `${code}: ${key} is empty`); assert.equal(holes(form), holes(key), `${code}: placeholders of ${key}`); }
  }
}

// Every English wording the interface looks up is translated.
const SAME = /^(LingoMage|Aa|N[1-5]|N1\+|TORFL-.*|ChatGPT is not connected in Codex.*|Using the offline development response\.)$/;
const wanted = new Set();
const unquote = text => text.replace(/\\(.)/g, '$1');
for (const file of walk(join(root, 'js')).filter(file => file.endsWith('.js') && !file.includes('/i18n'))) {
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(/(?<![\w.$])t\('((?:[^'\\\n]|\\.)+)'/g)) wanted.add(unquote(match[1]));
  for (const match of source.matchAll(/(?<![\w.$])t\("((?:[^"\\\n]|\\.)+)"/g)) wanted.add(unquote(match[1]));
  for (const match of source.matchAll(/(?<![\w.$])tn\([^,]+, *'[^']+', *'([^']+)'/g)) wanted.add(match[1]);
}
const markup = readFileSync(join(root, 'index.html'), 'utf8').replace(/<(script|style)[\s\S]*?<\/\1>|<!--[\s\S]*?-->|<head>[\s\S]*?<\/head>/g, '');
const clean = text => text.replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
for (const match of markup.matchAll(/>([^<]+)</g)) if (/[A-Za-z]{2}/.test(match[1])) wanted.add(clean(match[1]));
for (const match of markup.matchAll(/\b(?:aria-label|title|placeholder|alt)="([^"]+)"/g)) wanted.add(clean(match[1]));
const profiles = JSON.parse(readFileSync(join(root, 'data/learning-profiles.json'), 'utf8'));
for (const item of Object.values(profiles.standardizedLevels).flatMap(group => group.levels)) { wanted.add(item.label); wanted.add(item.description); }
for (const { text } of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].flatMap(ideasFor)) wanted.add(text);
for (const unit of ['minutes', 'hours', 'times', 'days']) wanted.add(`{n} ${unit}`);
assert(wanted.size > 400);
assert.deepEqual([...wanted].filter(key => !SAME.test(key) && !Object.hasOwn(catalogs.de, key)), [], 'interface wording without translations');

// Which language: the saved choice, the phone for 'auto', English for settings from before the preference.
assert.equal(resolveAppLanguage('ja', ['de-DE']), 'ja');
assert.equal(resolveAppLanguage('auto', ['pt-PT', 'es-CL', 'de']), 'es');
assert.equal(resolveAppLanguage('auto', ['pt']), 'en');
assert.equal(resolveAppLanguage('auto', ['pt-BR', 'fr-CA']), 'fr');
for (const old of [undefined, null, '', 'xx']) assert.equal(resolveAppLanguage(old, ['de-DE']), 'en');

// English is the untouched wording; unknown wording falls back to it.
configureLanguage('en', { Cancel: 'no' });
assert.equal(t('Cancel'), 'Cancel'); assert.equal(tn(1, '{n} story', '{n} stories'), '1 story'); assert.equal(localize('Request canceled.'), 'Request canceled.');
configureLanguage('de', catalogs.de);
assert.equal(t('Cancel'), catalogs.de.Cancel); assert.equal(t('Not translated {n}', { n: 2 }), 'Not translated 2');
configureLanguage('ru', catalogs.ru);
assert.deepEqual([1, 3, 5, 21].map(n => tn(n, '{n} story', '{n} stories')), ['1 история', '3 истории', '5 историй', '21 история']);

// French counts zero and one as singular.
configureLanguage('fr', catalogs.fr);
assert.deepEqual([0, 1, 2].map(n => tn(n, '{n} story', '{n} stories')), ['0 histoire', '1 histoire', '2 histoires']);

// Finished English messages are recognized where they are shown; names inside them are kept.
for (const code of codes) {
  configureLanguage(code, catalogs[code]);
  assert.equal(localize('Chapter 12'), t('Chapter {n}', { n: 12 }));
  assert.equal(localize('Could not play audio: Request canceled.').endsWith(catalogs[code]['Request canceled.']), true);
  assert(localize('Delete “Cancel” and all its chapters, versions and explanations? This cannot be undone.').includes('Cancel'));
  const failure = code_ => ({ kind: 'create', stage: 'notes', error: 'x', failure: { category: code_, code: '', message: 'x' }, prose: 'text', retried: {} });
  for (const category of ['background', 'unavailable', 'service', 'validation', 'storage', 'release', 'cancelled', 'internal'])
    assert.doesNotMatch(recoverySummary(failure(category)), /\b(the|The|stopped|is|was|are)\b/, `${code}: ${category}`);
}

// Explanations follow their own preference, else the App language; English is saved as the absent value.
configureLanguage('es', catalogs.es);
assert.equal(explanationLanguage({ explanationLanguage: 'ja' }, 'de'), 'ja');
assert.equal(explanationLanguage({ explanationLanguage: 'app' }, 'de'), 'es');
assert.deepEqual(explanationField({ explanationLanguage: 'app' }, 'de'), { explanationLanguage: 'es' });
assert.deepEqual(explanationField({ explanationLanguage: 'en' }, 'de'), {});
// A language's own choice comes first, for every region of it; an unknown one falls back.
const own = { explanationLanguage: 'ja', explanationLanguages: { es: 'ru', de: 'en', ru: 'xx' } };
assert.deepEqual(['es', 'es-MX', 'de-AT', 'ru', 'ja-JP'].map(code => explanationLanguage(own, code)), ['ru', 'ru', 'en', 'ja', 'ja']);
assert.deepEqual(explanationField(own, 'de-AT'), {});
assert.deepEqual(explanationField(own, 'es-MX'), { explanationLanguage: 'ru' });
assert.throws(() => explanationLanguage(own), /being learned/);
assert.throws(() => explanationField(own), /being learned/);
// Every request passes the language being learned, and the default lives beside the languages, not in Settings.
for (const file of walk(join(root, 'js')).filter(file => !file.endsWith('core/i18n.js')))
  assert.doesNotMatch(readFileSync(file, 'utf8'), /explanation(Language|Field)\(state\)/, file);
const page = readFileSync(join(root, 'index.html'), 'utf8');
assert(page.indexOf('id="explanation-language"') > page.indexOf('id="settings-languages"') && page.indexOf('id="explanation-language"') < page.indexOf('id="settings-ai"'));
// The choices persist; entries this version does not know survive a save, and a removed one goes.
assert.equal(validSettings({ explanationLanguages: { de: 'en' } }), true);
assert.equal(validSettings({ explanationLanguages: 'en' }), false);
const before = settingsSnapshot({ explanationLanguages: { de: 'en', ja: 'ru' } }), after = settingsSnapshot({ explanationLanguages: { de: 'es' } });
assert.deepEqual(mergeSettings({ explanationLanguages: { pt: 'en', de: 'en', ja: 'ru' } }, after, before, { explanationLanguages: code => code !== 'pt' }).explanationLanguages, { pt: 'en', de: 'es' });
assert.deepEqual(settingsChanges(before, after).map(change => change.path.join('.')), ['explanationLanguages.de', 'explanationLanguages.ja']);
configureLanguage('en');

// English requests keep their wording; other languages never ask for English, except the writer's own plan guidance and story facts.
for (const build of [x => notesInstructions(undefined, 'de', x), x => defineInstructions('de', x), x => planInstructions('de', x), x => helpInstructions('initial', 'de', x), x => helpInstructions('detail', 'de', x), x => helpInstructions('examples', 'de', x)]) {
  assert.equal(build('en'), build(undefined)); assert.match(build('en'), /English/);
  const spanish = build('es');
  assert.match(spanish, /natural Spanish/); assert.doesNotMatch(spanish.replaceAll('a short English string', '').replace(/ story holds the facts of this part for the writer, always in English.*$/s, ''), /English/);
}
assert.match(notesInstructions(undefined, 'de', 'de'), /monolingual/); assert.doesNotMatch(notesInstructions(undefined, 'de', 'es'), /monolingual/);
assert.match(notesInstructions(undefined, 'en-GB', 'en'), /monolingual/); assert.match(notesInstructions(undefined, 'en', undefined), /monolingual/);
assert.doesNotMatch(notesInstructions(undefined, 'en', 'es'), /monolingual/); assert.doesNotMatch(notesInstructions(undefined, 'de', 'en'), /monolingual/);

// Notes record the language they were asked for; a reply entirely in the wrong script is refused.
const PROSE = { title: 'Haus', story: 'Das Haus.' };
const note = meaning => ({ glossary: [{ word: 'Haus', meaning, forms: ['Haus'] }] });
assert.equal(validateNotes(note('дом'), PROSE, 'de', { explanationLanguage: 'ru' }).glossary[0].lang, 'ru');
assert.equal(validateNotes(note('casa'), PROSE, 'de', { explanationLanguage: 'es' }).glossary[0].lang, 'es');
assert(!('lang' in validateNotes(note('house'), PROSE, 'de').glossary[0]));
assert.throws(() => validateNotes(note('house'), PROSE, 'de', { explanationLanguage: 'ja' }), /explanation language/);
assert.throws(() => validateNotes(note('дом'), PROSE, 'de'), /explanation/);
assert.throws(() => validateDefinedNote(note('house'), PROSE, 'de', 'Haus', 'ru'), /explanation language/);
// Saved notes revalidate from their own lang.
assert.equal(validateNotes({ glossary: [{ ...note('дом').glossary[0], lang: 'ru' }] }, PROSE, 'de').glossary[0].lang, 'ru');

console.log('PASS display languages: complete catalogs, plurals, lookup and fallback, recognized messages, explanation language in prompts and notes');
