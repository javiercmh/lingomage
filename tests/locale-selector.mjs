import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DEFAULT_LOCALES, LANGUAGE_LOCALES, baseLanguage, defaultLocaleFor, hasMultipleLocales,
  languageKey, languageName, localeLabel, localesFor, resolveLocale, selectedLocale, validLocaleFor
} from '../js/core/locales.js';
import {
  chapterInstructions, defineInstructions, helpInstructions, localeGuide, localeInterpretGuide,
  notesInstructions, planInstructions, polishInstructions, scopeGuide, storyInstructions
} from '../js/generation/prompts.js';
import { createPipeline } from '../js/generation/generation-pipeline.js';
import { validateNotes, validateProse } from '../js/generation/learning-validation.js';
import { createWorkspaceStorage, mergeSettings, settingsSnapshot, validSettings } from '../js/core/workspace-storage.js';
import { chooseVoice, prepareSpeechOptions } from '../js/reader/reader-speech.js';
import { planLibrary } from '../js/screens/library-activity.js';

// 1. Shared locale registry, baseLanguage, languageKey, resolveLocale, selectedLocale.
assert.equal(baseLanguage('es-CL'), 'es');
assert.equal(baseLanguage('es-MX'), 'es');
assert.equal(baseLanguage('es-419'), 'es');
assert.equal(baseLanguage('de-AT'), 'de');
assert.equal(baseLanguage('de'), 'de');
assert.equal(baseLanguage('en-GB'), 'en');
assert.equal(baseLanguage('en'), 'en');
assert.equal(baseLanguage('ja-JP'), 'ja');
assert.equal(baseLanguage('ru-RU'), 'ru');

assert.equal(languageKey('es-MX'), 'es-CL');
assert.equal(languageKey('es-CL'), 'es-CL');
assert.equal(languageKey('es'), 'es-CL');
assert.equal(languageKey('de-AT'), 'de');
assert.equal(languageKey('en-GB'), 'en');
assert.equal(languageKey('en'), 'en');
assert.equal(languageKey('ja-JP'), 'ja');
assert.equal(languageKey('ru-RU'), 'ru');

assert.equal(languageName('es-MX'), 'Spanish');
assert.equal(languageName('de-CH'), 'German');
assert.equal(languageName('en-AU'), 'English');
assert.equal(languageName('ja-JP'), 'Japanese');
assert.equal(languageName('ru-RU'), 'Russian');

assert.equal(resolveLocale('de'), 'de-DE');
assert.equal(resolveLocale('en'), 'en-US');
assert.equal(resolveLocale('en-GB'), 'en-GB');
assert.equal(resolveLocale('ja'), 'ja-JP');
assert.equal(resolveLocale('ru'), 'ru-RU');
assert.equal(resolveLocale('es'), 'es-419');
assert.equal(resolveLocale('es-CL'), 'es-CL');
assert.equal(resolveLocale('es-MX'), 'es-MX');
assert.equal(resolveLocale('de-AT'), 'de-AT');
assert.equal(resolveLocale('es-419'), 'es-419');

assert.equal(defaultLocaleFor('es'), 'es-419');
assert.equal(defaultLocaleFor('de'), 'de-DE');
assert.equal(defaultLocaleFor('en'), 'en-US');
assert.equal(defaultLocaleFor('ja'), 'ja-JP');
assert.equal(defaultLocaleFor('ru'), 'ru-RU');

assert.equal(selectedLocale('es-CL', {}), 'es-419');
assert.equal(selectedLocale('es-CL', { es: 'es-MX' }), 'es-MX');
assert.equal(selectedLocale('es-CL', { es: 'invalid' }), 'es-419');
assert.equal(selectedLocale('de', { de: 'de-AT' }), 'de-AT');
assert.equal(selectedLocale('en', {}), 'en-US');
assert.equal(selectedLocale('en', { en: 'en-GB' }), 'en-GB');
assert.equal(selectedLocale('ja', {}), 'ja-JP');
assert.equal(selectedLocale('ru', {}), 'ru-RU');

assert.equal(hasMultipleLocales('es-CL'), true);
assert.equal(hasMultipleLocales('de'), true);
assert.equal(hasMultipleLocales('en'), true);
assert.equal(hasMultipleLocales('ja'), false);
assert.equal(hasMultipleLocales('ru'), false);

// Plain-language labels, sorted alphabetically per language.
assert.deepEqual(localesFor('es').map(item => item.label), ['Argentina', 'Chile', 'Colombia', 'Latin America', 'Mexico', 'Spain']);
assert.deepEqual(localesFor('de').map(item => item.label), ['Austria', 'Germany', 'Switzerland']);
assert.deepEqual(localesFor('en').map(item => item.label), ['Australia', 'Canada', 'India', 'Ireland', 'United Kingdom', 'United States']);
assert.equal(localeLabel('en-GB'), 'United Kingdom');
assert.equal(localeLabel('en-US'), 'United States');
assert.equal(validLocaleFor('en', 'en-AU'), true);
assert.equal(validLocaleFor('en', 'de-AT'), false);
assert.equal(localeLabel('es-419'), 'Latin America');
assert.equal(localeLabel('es-CL'), 'Chile');
assert.equal(localeLabel('de-AT'), 'Austria');
assert.equal(validLocaleFor('es', 'es-MX'), true);
assert.equal(validLocaleFor('es', 'de-AT'), false);

// 2. Every prompt type receives the locale; no conflicting neutral-Spanish rule; preferences keep priority.
const profiles = JSON.parse(fs.readFileSync(new URL('../data/learning-profiles.json', import.meta.url), 'utf8'));
for (const level of profiles.standardizedLevels['es-CL'].levels) {
  assert.doesNotMatch(level.guide, /neutral Latin American Spanish/i, `Spanish ${level.id} guide should not hardcode neutral Spanish`);
}
for (const locale of ['es-CL', 'es-MX', 'es-419', 'de-AT', 'de-CH', 'en-US', 'en-GB', 'en-AU', 'ja-JP', 'ru-RU']) {
  assert.ok(planInstructions(locale).includes(localeGuide(locale)), `plan prompt includes localeGuide for ${locale}`);
  assert.ok(storyInstructions('Spanish', 'B1', 'Guide.', locale).includes(localeGuide(locale)), `story prompt includes localeGuide for ${locale}`);
  assert.ok(chapterInstructions('Spanish', 'B1', 'Guide.', 'continue', locale).includes(localeGuide(locale)), `continue prompt includes localeGuide for ${locale}`);
  assert.ok(chapterInstructions('Spanish', 'B1', 'Guide.', 'rewrite', locale).includes(localeGuide(locale)), `rewrite prompt includes localeGuide for ${locale}`);
  assert.ok(polishInstructions('Spanish', locale).includes(localeGuide(locale)), `polish prompt includes localeGuide for ${locale}`);
  assert.doesNotMatch(polishInstructions('Spanish', locale), /neutral Latin American Spanish/i);
  assert.ok(helpInstructions('examples', locale).includes(localeGuide(locale)), `examples prompt includes localeGuide for ${locale}`);
  assert.ok(notesInstructions('standard', locale).includes(localeInterpretGuide(locale)), `notes prompt includes localeInterpretGuide for ${locale}`);
  assert.ok(defineInstructions(locale).includes(localeInterpretGuide(locale)), `define prompt includes localeInterpretGuide for ${locale}`);
  assert.ok(helpInstructions('initial', locale).includes(localeInterpretGuide(locale)), `explain prompt includes localeInterpretGuide for ${locale}`);
  assert.ok(helpInstructions('detail', locale).includes(localeInterpretGuide(locale)), `detail prompt includes localeInterpretGuide for ${locale}`);
}
// Learner preferences & story brief priority.
assert.match(localeGuide('es-419'), /understood throughout Latin America/);
assert.match(localeGuide('es-419'), /Exception: when the brief or earlier chapters set the story in a specific country or include people from one, let the narration or those people use that country’s everyday words/);
for (const locale of Object.values(LANGUAGE_LOCALES).flat().map(item => item.code).filter(code => code !== 'es-419')) {
  assert.doesNotMatch(localeGuide(locale), /throughout Latin America/, `${locale} keeps its own words`);
  assert.match(localeGuide(locale), /understood throughout that country.*Exception: when the brief or earlier chapters set the story in another country where this language is spoken, or in a region/, `${locale} asks for words of the whole country`);
}
assert.doesNotMatch(localeGuide('de'), /throughout/, 'no country, no country rule');
assert.match(localeGuide('es-MX'), /unless the learner’s preferences or the story brief ask for it/);
assert.match(localeGuide('es-MX'), /do not set the story there unless the brief asks for it/);
assert.match(storyInstructions('Spanish', 'B1', 'Guide.', 'es-MX'), /Use languageExpectations as optional learner preferences/);
assert.match(polishInstructions('Spanish', 'es-MX'), /Follow languageExpectations and any wish about style or tone/);
// Japanese scope guide still uses character counts for 'ja-JP'.
assert.match(scopeGuide('ja-JP', 'N3'), /characters/);
assert.match(scopeGuide('es-MX', 'B1'), /words/);

// 3. Pipeline routes locale to plan, prose, polish, notes, and still runs Japanese readings / Russian script checks for full locale codes.
{
  const started = [];
  const draft = { title: 'El autobús', story: 'Ana compra aguacate en el mercado.' };
  const polished = { title: 'El autobús', story: 'Ana escoge un aguacate maduro en el mercado.' };
  const replies = {
    'language-plan': { vocabulary: [{ word: 'aguacate', meaning: 'avocado' }], grammar: [], guidance: '' },
    create: draft,
    polish: polished,
    notes: { glossary: [{ word: 'aguacate', meaning: 'avocado (Mexican Spanish)', at: [4, 'aguacate'] }] }
  };
  const records = [];
  let applied = null;
  const pipeline = createPipeline({
    records, persist: () => {},
    ai: {
      async start(args) { started.push(args); return JSON.parse(args.input).kind; },
      async wait(id) { return JSON.stringify(replies[id]); },
      async acknowledge() {}, async cancel() {}
    },
    apply: op => { applied = op; }
  });
  const op = pipeline.create({
    planned: true, kind: 'create', language: 'es-MX',
    input: { language: 'Spanish', languageCode: 'es-MX', difficulty: 'C1', languageExpectations: 'Formal tone' },
    instructions: storyInstructions('Spanish', 'C1', 'Guide.', 'es-MX'),
    config: { providerId: 'p', model: 'main', reasoning: 'low' }
  });
  await pipeline.run(op);
  assert.deepEqual(started.map(s => JSON.parse(s.input).kind), ['language-plan', 'create', 'polish', 'notes']);
  assert.ok(started[0].instructions.includes('Write for the locale es-MX.'));
  assert.ok(started[1].instructions.includes('Write for the locale es-MX.'));
  assert.ok(started[2].instructions.includes('Write for the locale es-MX.'));
  assert.ok(started[3].instructions.includes('according to the locale es-MX'));
  assert.equal(applied.language, 'es-MX');
}
// Japanese & Russian script validation with full locale codes.
assert.throws(() => validateProse({ title: '駅', story: 'eki de matsu' }, 'ja-JP'), /Japanese text must use its target script/);
assert.throws(() => validateProse({ title: 'Дом', story: 'privet' }, 'ru-RU'), /Russian text must use its target script/);
const ruNotes = validateNotes({ glossary: [{ word: 'молоко\u0301', meaning: 'milk', at: [1, 'молоко\u0301'] }] }, { title: 'Дом', story: 'молоко' }, 'ru-RU', { anchor: { start: 0, end: 6 } });
assert.equal(ruNotes.glossary[0].word, 'молоко');
assert.deepEqual(ruNotes.glossary[0].stress, [5]);

// 4. Settings persistence & backwards compatibility + Library grouping.
assert.equal(validSettings({ languageLocales: { es: 'es-MX', de: 'de-AT' } }), true);
assert.equal(validSettings({ languageLocales: 'es-MX' }), false);
const snap = settingsSnapshot({
  providerId: '', model: '', reasoning: '', lightModel: '', lightReasoning: '', lightTasks: ['notes'],
  splitNotes: true, concurrentRequests: true, noteDensity: 'standard', retryBrokenReplies: true,
  notifyWhenReady: false, targetLanguages: { 'es-CL': 'enabled' }, languageOrder: ['es-CL'],
  learnerProfiles: {}, languageExpectations: {}, languageLocales: { es: 'es-MX' },
  languageSetupDismissed: false, backgroundStoryContext: true, shareVocabularyNotes: false,
  standardizedLevels: { 'es-CL': 'B1' }, furigana: true, readerFontSize: 19, speechRate: 1
});
assert.deepEqual(snap.languageLocales, { es: 'es-MX' });
const merged = mergeSettings(
  { languageLocales: { pt: 'pt-BR', es: 'es-CL' } },
  snap,
  { ...snap, languageLocales: {} },
  { languageLocales: (code, locale) => Object.hasOwn(LANGUAGE_LOCALES, code) && validLocaleFor(code, locale) }
);
assert.deepEqual(merged.languageLocales, { pt: 'pt-BR', es: 'es-MX' }, 'unknown languageLocales entries are preserved');

const stories = [
  { id: 's1', language: 'es-CL', title: 'Chilean', story: 'Hola', createdAt: '2026-12-01T00:00:00Z' },
  { id: 's2', language: 'es-MX', title: 'Mexican', story: 'Hola', createdAt: '2026-12-02T00:00:00Z' },
  { id: 's3', language: 'de', title: 'Legacy German', story: 'Hallo', createdAt: '2026-12-03T00:00:00Z' },
  { id: 's4', language: 'de-AT', title: 'Austrian', story: 'Servus', createdAt: '2026-12-04T00:00:00Z' }
];
assert.equal(planLibrary(stories, { language: 'es-CL' }).count, 2, 'es-CL and es-MX group together under Spanish');
assert.equal(planLibrary(stories, { language: 'de' }).count, 2, 'legacy de and de-AT group together under German');

// 5. Text-to-speech voice selection and fallback.
const voices = [
  { id: 'es-es-local', language: 'es-ES', requiresNetwork: false },
  { id: 'es-mx-net', language: 'es-MX', requiresNetwork: true },
  { id: 'es-mx-local', language: 'es-MX', requiresNetwork: false },
  { id: 'es-cl-local', language: 'es-CL', requiresNetwork: false },
  { id: 'de-de-local', language: 'de-DE', requiresNetwork: false },
  { id: 'de-at-local', language: 'de-AT', requiresNetwork: false }
];
assert.equal(chooseVoice(voices, 'es-MX')?.id, 'es-mx-local', 'prefers exact region and offline voice');
assert.equal(chooseVoice(voices, 'es-ES')?.id, 'es-es-local', 'exact Spain voice for es-ES');
assert.equal(chooseVoice(voices, 'es-CO')?.id, 'es-cl-local', 'LatAm fallback before Spain for es-CO');
assert.equal(chooseVoice(voices, 'de-AT')?.id, 'de-at-local', 'exact Austrian voice for de-AT');
assert.equal(chooseVoice(voices, 'de-CH')?.id, 'de-de-local', 'falls back to German voice when Swiss voice is absent');
assert.equal(chooseVoice(voices, 'ja-JP'), null);

const spainAndUs = [{ id: 'es-es-local', language: 'es-ES' }, { id: 'es-us-local', language: 'es-US' }];
assert.equal(chooseVoice(spainAndUs, 'es-419')?.id, 'es-us-local', 'US Spanish counts as Latin American, ahead of Spain');

const fallbackSpeech = { voices: async () => ({ voices: [] }) };
const jaOpts = await prepareSpeechOptions(fallbackSpeech, 'こんにちは', 'ja');
assert.deepEqual(jaOpts.options, { text: 'こんにちは', language: 'ja-JP' }, 'falls back cleanly without voiceId when no voice matches');
const atOpts = await prepareSpeechOptions({ voices: async () => ({ voices }) }, 'Grüß Gott', 'de-AT');
assert.deepEqual(atOpts.options, { text: 'Grüß Gott', language: 'de-AT', voiceId: 'de-at-local' });

console.log('PASS locale selector: registry, prompts, pipeline, storage, Library grouping and TTS voice selection');
