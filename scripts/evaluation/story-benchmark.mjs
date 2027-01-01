// The story benchmark's fixed cases, saved runs and scores. Pure apart from reading saved files; the live
// runner is scripts/story-benchmark.mjs. Saved runs: docs/evaluation/generation-tests/story-benchmark/.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {grammarTopics} from './level-check.mjs';
import {DRAFT_FIRST, DRAFT_INSTRUCTIONS, languageEditInstructions, storyMethod, PROMPT_VERSION, READING_INSTRUCTIONS, CALIBRATE_LEVELS, levelBand, CHAPTER_SCOPE, planInstructions, polishInstructions, storyInstructions, scopeGuide} from '../../js/generation/prompts.js';
import {textFeatures} from '../../js/analysis/text-features.js';
import {DEFAULT_LOCALES, languageKey} from '../../js/core/locales.js';
import {parseFrequencyList} from '../../js/analysis/word-frequency.js';
import {parseWordLevels} from '../../js/analysis/word-levels.js';
import {dialogueCounts, pooledDialogue} from './dialogue.mjs';
import {STYLE_MEASURES, RECYCLING_MEASURES, styleMeasures, recycling, pooledRecycling, median, repetition} from './story-style.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const RUNS = path.join(ROOT, 'docs/evaluation/generation-tests/story-benchmark/runs');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));

// Fixed: changing a case makes scores incomparable with earlier runs. Add cases instead.
// Ids carry the bare language; every request names the app's default region (es-419, en-US …), except the one-prompt control. Stories saved before 2026-12-31 name none.
const LANGUAGES = {de: 'German', en: 'English', ja: 'Japanese', ru: 'Russian', es: 'Spanish', fr: 'French'};
// Prompts are tuned on the validation topics and judged on the test topics (story-benchmark/README.md). The stress topics
// are watched but never averaged.
const TOPIC_SETS = {
  validation: {
    '': 'Two friends at a railway station discover their tickets are for different destinations.',
    '-letter': 'A woman comes home and finds a letter under her door.',
    '-room': 'A girl shows her grandfather her new room.',
    '-breakfast': 'A mother and her son make breakfast together.',
    '-dog': 'A girl meets her neighbor’s dog in the park.',
    '-cafe': 'A man orders something new in a café.',
    '-work': 'Two colleagues have lunch on the first day of work.'
  },
  stress: {
    '-parcel': 'A customer and a shopkeeper misunderstand which parcel belongs to whom.',
    '-tree': 'A boy plants a tree with his grandmother.'
  },
  test: {
    '-rain': 'It starts to rain and two friends have only one umbrella.',
    '-school': 'A new student looks for her classroom.',
    '-birthday': 'Two brothers buy a present for their grandmother.',
    '-phone': 'A woman cannot find her phone at home.',
    '-fishing': 'A grandfather and his grandchild go fishing.',
    '-bus': 'A tourist asks which bus goes to the museum.'
  }
};
export const SETS = Object.keys(TOPIC_SETS);
const CEFR = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], JLPT = ['N5', 'N4', 'N3', 'N2', 'N1', 'C2'];
export const rankOf = level => Math.max(CEFR.indexOf(level), JLPT.indexOf(level));

const suffixOf = id => id.replace(/^.*-(?:[A-C][12]|N[1-5])/, '');
export const topicOf = item => suffixOf(item.id).slice(1) || 'tickets';
// A case's set follows from its id, so that a saved case stays equal to the current one.
export const setOf = item => SETS.find(set => suffixOf(item.id) in TOPIC_SETS[set]) || 'validation';
// A case can be written several times: <case>.json, <case>.2.json …
export const fileOf = (id, copy = 1) => `${id}${copy > 1 ? `.${copy}` : ''}.json`;

// The requests the app sends for a new story with each topic, with no other preferences (storyInput in js/app.js).
export function benchmarkCases() {
  const profiles = read(path.join(ROOT, 'data/learning-profiles.json'));
  return Object.keys(LANGUAGES).flatMap(language => (language === 'ja' ? JLPT : CEFR).flatMap(level => {
    const locale = DEFAULT_LOCALES[language]; // the region the app asks for when the learner chose none
    const {framework, levels} = profiles.standardizedLevels[languageKey(language)], guide = levels.find(item => item.id === level);
    const stories = Object.values(TOPIC_SETS).flatMap(Object.entries);
    const method = storyMethod('create', level), drafted = method === DRAFT_FIRST;
    return stories.map(([suffix, topic]) => ({
      id: `${language}-${level}${suffix}`, language, level,
      ...(drafted ? {method, draft: DRAFT_INSTRUCTIONS, languageEdit: languageEditInstructions({language: LANGUAGES[language]}, {}, locale)} : {instructions: storyInstructions(LANGUAGES[language], level, guide.guide, locale)}),
      plan: planInstructions(locale, 'en', level, {story: !drafted}),
      // The list itself is in data/grammar-topics/; a changed list makes a run outdated, as a changed prompt does.
      grammarTopics: crypto.createHash('sha256').update(JSON.stringify(grammarTopics(locale, level))).digest('hex').slice(0, 16),
      // Recorded to tell whether a run is current; the request itself depends on the draft's level check (live-stories.mjs).
      polish: [null, {reads: CALIBRATE_LEVELS.has(level) ? 'harder' : 'check'}, {reads: 'easier'}, ...(rankOf(level) <= 2 ? [{reads: CALIBRATE_LEVELS.has(level) ? 'harder' : 'check', sentenceLength: {average: 2, atMost: 1}}] : [])].map(findings => polishInstructions(LANGUAGES[language], locale, level, findings, {storyFirst: drafted})),
      input: {language: LANGUAGES[language], languageCode: locale, difficulty: level, framework, levelDescription: guide.guide, readingStartingPoint: level, readingSelfReport: guide.description, languageExpectations: '', scope: CHAPTER_SCOPE, scopeDescription: scopeGuide(language, level), profileVersion: profiles.version, topic, practice: ''}
    }));
  }));
}

// Everything that shapes a benchmark story. The hash names a run; matchesCurrent tells whether it is current.
export function currentPrompts() {
  const prompts = {plan: planInstructions(), cases: benchmarkCases()};
  return {promptVersion: PROMPT_VERSION, storyPromptHash: crypto.createHash('sha256').update(JSON.stringify(prompts)).digest('hex').slice(0, 16), ...prompts};
}

// A run is current while the plan prompt and every saved case's prompt and input are unchanged. PROMPT_VERSION
// also changes for notes or help prompts, and added cases must not make earlier stories look outdated. Runs until
// 2026-12-31 also hold chapters of several scenes (<case>-chapter), which the app no longer writes; those do not count.
export function matchesCurrent(prompts, current = currentPrompts()) {
  const cases = new Map(current.cases.map(item => [item.id, JSON.stringify(item)]));
  return prompts.plan === current.plan && prompts.cases.every(item => item.input?.scope === 'chapter' || cases.get(item.id) === JSON.stringify(item));
}

// The one-prompt control: the same scenes asked for in one request that names only the language, the level and the
// topic, as a learner might ask any chat model. It shows what the app's pipeline (plan, guide, prose, level edit) adds.
// Fixed like the topics: never change BASELINE_PROMPT or BASELINE_FORMAT; add another variant with its own version.
// Its runs live in baselines/, never in runs/, so that they cannot replace pipeline stories of the same case.
export const BASELINES = path.join(RUNS, '../baselines');
export const BASELINE_VERSION = 'one-prompt-1';
// The only instruction besides the request: a reply the scripts can read, the story text alone (so that readings or
// translations are not measured as story), and the people's names, which the level check leaves out as it does with the plan's names.
export const BASELINE_FORMAT = 'Reply only with a JSON object with the keys "title" (string), "story" (string) and "names" (the names of the people in the story, as an array of strings). The story holds the story text alone, without translations, readings, glossary or notes.';
// What a learner would type: Japanese levels as JLPT, the others, Russian included, as CEFR. Japanese C2 is CEFR too.
export const baselineRequest = (language, level, topic) => `Write a story for a learner of ${language} at ${/^N[1-5]$/.test(level) ? 'JLPT' : 'CEFR'} level ${level}. Topic: ${topic}`;
// One per case, with the same id.
export const baselineCases = () => benchmarkCases().map(({id, language, level, input}) => ({
  id, language, level, instructions: BASELINE_FORMAT, request: baselineRequest(LANGUAGES[language], level, input.topic)
}));
export function currentBaseline() {
  const cases = baselineCases();
  return {method: 'one-prompt', promptVersion: BASELINE_VERSION, storyPromptHash: crypto.createHash('sha256').update(JSON.stringify({version: BASELINE_VERSION, cases})).digest('hex').slice(0, 16), cases};
}
// A baseline story carries the names from its reply where pipeline stories carry their plan's.
export const loadBaselines = () => loadRuns(BASELINES).map(run => ({...run, stories: run.stories.map(story => ({...story, languagePlan: {story: {names: story.names || [], characters: story.names || []}}}))}));

// Japanese readings (furigana) are saved apart from the story, as <model>-<effort>/readings/<case>.json.
export const readingPrompt = READING_INSTRUCTIONS;
const withReadings = (folder, file, story) => {
  const readings = path.join(folder, 'readings', file);
  return fs.existsSync(readings) ? {...story, storySegments: read(readings).storySegments} : story;
};

// Saved runs, oldest first: [{dir, prompts, stories}].
export function loadRuns(dir = RUNS) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(name => fs.existsSync(path.join(dir, name, 'prompts.json'))).map(name => {
    const base = path.join(dir, name);
    const stories = fs.readdirSync(base, {withFileTypes: true}).filter(entry => entry.isDirectory())
      .flatMap(entry => fs.readdirSync(path.join(base, entry.name)).filter(file => file.endsWith('.json')).map(file => withReadings(path.join(base, entry.name), file, read(path.join(base, entry.name, file)))));
    return {dir: base, prompts: read(path.join(base, 'prompts.json')), stories};
  }).sort((a, b) => a.prompts.createdAt.localeCompare(b.prompts.createdAt));
}
export const latestRun = (dir = RUNS) => loadRuns(dir).at(-1) || null;

export const MEASURES = {overallDifficulty: 1, wordsPerSentence: 1, syllablesPerWord: 1, windowZipf: -1, windowContentZipf: -1, words: 1, moraePerWord: 1};
export function scoreStories(stories) {
  const lists = {};
  return stories.map(story => {
    const base = story.language.slice(0, 2);
    lists[base] ??= parseFrequencyList(fs.readFileSync(path.join(ROOT, `data/word-frequency/${base}.txt`), 'utf8'), base);
    return {...story, features: textFeatures(story.story, story.language, {segments: story.storySegments || null, frequency: lists[base]})};
  });
}
// Pairs at different levels, within one language and one group, where the higher level measures as harder.
// Chapters are left out, since their length would count as difficulty. C1 (N1) against C2 is counted apart: C2 is not necessarily harder by these measures.
export function orderedPairs(scored, measure) {
  const main = {correct: 0, total: 0}, c1c2 = {correct: 0, total: 0};
  const scenes = scored.filter(story => story.scope !== 'chapter');
  for (const low of scenes) for (const high of scenes) {
    if (low.language !== high.language || rankOf(low.level) >= rankOf(high.level)) continue;
    const a = low.features[measure], b = high.features[measure];
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    const count = rankOf(low.level) === CEFR.indexOf('C1') ? c1c2 : main;
    count.total++;
    if ((b - a) * MEASURES[measure] > 0) count.correct++;
  }
  return {...main, c1c2};
}

// The newest saved version of each case and copy per model and effort: after a prompt change only some cases are generated again.
export function newestStories(dir = RUNS) {
  const newest = new Map();
  for (const run of loadRuns(dir)) for (const story of run.stories) newest.set(`${story.model} ${story.effort} ${story.id} ${story.copy || 1}`, story);
  return [...newest.values()];
}
const REFERENCE = path.join(RUNS, '../reference');
export const loadReference = () => fs.readdirSync(REFERENCE).filter(name => name.endsWith('.json') && !['judgements.json', 'readers.json'].includes(name)).map(name => read(path.join(REFERENCE, name)));
const loaded = new Map();
export function listsOf(language) {
  const base = language.slice(0, 2), text = folder => fs.readFileSync(path.join(ROOT, `data/${folder}/${base}.txt`), 'utf8');
  if (!loaded.has(base)) { const frequency = parseFrequencyList(text('word-frequency'), base); loaded.set(base, {frequency, words: parseWordLevels({levels: text('word-levels'), forms: text('word-forms'), frequency}, base)}); }
  return loaded.get(base);
}
// Style and recycling of one text. Recycling needs a level: the story's own, or a reader's (readerLevel). Stories leave out
// their plan's names and count its topic words apart; readers and the published excerpts have no plan.
const measuresOf = (text, language, level, plan = {}) => ({
  ...styleMeasures(text, language, listsOf(language)),
  recycling: recycling(text, language, level, listsOf(language), {names: plan.story?.names || [], planned: (plan.vocabulary || []).map(item => item.word)})
});
// A reader group's level for recycling: its first CEFR or JLPT level ("A2-B1" is read as A2); null for publishers' own levels.
export const readerLevel = level => String(level).match(/^(A[12]|B[12]|C[12]|N[1-5])\b/)?.[1] || null;
// Median of each measure by language and level band, with the published excerpts as their own row.
export function styleTable(stories, reference = [], readers = {}) {
  const rows = [...stories.filter(story => story.scope !== 'chapter').map(story => ({...story, group: levelBand(story.level)})), ...reference.map(story => ({...story, group: 'published'}))];
  const order = ['beginner', 'intermediate', 'advanced', 'published'];
  return Object.fromEntries(Object.keys(LANGUAGES).flatMap(language => [...order.flatMap(group => {
    const found = rows.filter(row => row.language.slice(0, 2) === language.slice(0, 2) && row.group === group).map(row => measuresOf(row.story, row.language, row.level, row.languagePlan)).filter(item => item.words);
    return found.length ? [[`${language.slice(0, 2)} ${group}`, {stories: found.length, ...Object.fromEntries(STYLE_MEASURES.map(key => [key, median(found.map(item => item[key]))])), ...pooledRecycling(found.map(item => item.recycling))}]] : [];
  }), ...Object.entries(readers).filter(([name]) => name.startsWith(language.slice(0, 2) + ' ')).map(([name, row]) => [`${name.slice(0, 2)} readers ${name.slice(3)}`, {stories: row.texts, ...Object.fromEntries(STYLE_MEASURES.map(key => [key, row[key]?.[1] ?? null])), ...Object.fromEntries(RECYCLING_MEASURES.map(key => [key, row[key] ?? null]))}])]));
}
export const repetitionOf = stories => Object.fromEntries(Object.keys(LANGUAGES).filter(language => stories.some(story => story.language === language)).map(language => [language, repetition(stories.filter(story => story.language === language), language, listsOf(language), topicOf)]));

// Graded readers by other people, measured like the stories. The texts stay in .reference-texts/, so only numbers are kept:
// the 10th percentile, median and 90th percentile of each style measure, and recycling pooled over the group's texts, by
// language, source and the source's own level.
const READERS = path.join(REFERENCE, 'readers.json');
const FEWEST_READERS = 2;
export const spread = values => {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b), at = share => { const place = share * (sorted.length - 1), low = Math.floor(place); return sorted[low] + (sorted[Math.ceil(place)] - sorted[low]) * (place - low); };
  return sorted.length ? [0.1, 0.5, 0.9].map(share => Math.round(at(share) * 100) / 100) : null;
};
export function measureReaders(file) {
  const groups = Map.groupBy(read(file), item => `${item.language} ${item.source} ${item.level}`);
  const rows = Object.fromEntries([...groups].sort().flatMap(([name, items]) => {
    const found = items.map(item => measuresOf(item.text, item.language, readerLevel(item.level))).filter(item => item.words >= 40);
    return found.length < FEWEST_READERS ? [] : [[name, {texts: found.length, ...Object.fromEntries(STYLE_MEASURES.map(key => [key, spread(found.map(item => item[key]))])), ...(readerLevel(items[0].level) ? pooledRecycling(found.map(item => item.recycling)) : {}), dialogue: pooledDialogue(items.map(item => dialogueCounts(item.text, item.language, listsOf(item.language))))}]];
  }));
  fs.writeFileSync(READERS, `{\n${Object.entries(rows).map(([name, row]) => `  ${JSON.stringify(name)}: ${JSON.stringify(row)}`).join(',\n')}\n}\n`);
  return rows;
}
export const loadReaders = () => fs.existsSync(READERS) ? read(READERS) : {};
// What people say in the stories, by language and level, with the graded readers of the language below. Descriptive only.
export function dialogueTable(stories, readers = {}) {
  const scenes = stories.filter(story => story.scope !== 'chapter');
  return Object.fromEntries(Object.keys(LANGUAGES).flatMap(language => {
    const own = Map.groupBy(scenes.filter(story => story.language === language), story => story.level), base = language.slice(0, 2);
    const rows = [...own].sort(([a], [b]) => rankOf(a) - rankOf(b)).map(([level, found]) => [`${base} ${level}`, pooledDialogue(found.map(story => dialogueCounts(story.story, language, listsOf(language))))]);
    return rows.length ? [...rows, ...Object.entries(readers).filter(([name, row]) => name.startsWith(base + ' ') && row.dialogue).map(([name, row]) => [`${base} readers ${name.slice(3)}`, row.dialogue])] : [];
  }));
}
