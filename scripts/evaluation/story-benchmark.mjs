// The story benchmark's fixed cases, saved runs and scores. Pure apart from reading saved files; the live
// runner is scripts/story-benchmark.mjs. Saved runs: docs/evaluation/generation-tests/story-benchmark/.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {PROMPT_VERSION, PLAN_INSTRUCTIONS, storyInstructions, scopeGuide} from '../../js/generation/prompts.js';
import {textFeatures} from '../../js/analysis/text-features.js';
import {parseFrequencyList} from '../../js/analysis/word-frequency.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const RUNS = path.join(ROOT, 'docs/evaluation/generation-tests/story-benchmark/runs');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));

// Fixed: changing a case makes scores incomparable with earlier runs. Add cases instead.
const LANGUAGES = {de: 'German', ja: 'Japanese', ru: 'Russian', 'es-CL': 'Spanish'};
const BRIEF = 'Two friends at a railway station discover their tickets are for different destinations.';
const LEVELS = language => language === 'ja' ? ['N5', 'N3', 'N1'] : ['A1', 'B1', 'C1'];
export const rankOf = level => ({N5: 0, A1: 0, N3: 1, B1: 1, N1: 2, C1: 2})[level];

// The requests the app sends for a new Scene with that topic and no other preferences (storyInput in js/app.js).
export function benchmarkCases() {
  const profiles = read(path.join(ROOT, 'data/learning-profiles.json'));
  return Object.keys(LANGUAGES).flatMap(language => LEVELS(language).map(level => {
    const {framework, levels} = profiles.standardizedLevels[language], guide = levels.find(item => item.id === level);
    return {
      id: `${language}-${level}`, language, level,
      instructions: storyInstructions(LANGUAGES[language], level, guide.guide),
      input: {language: LANGUAGES[language], languageCode: language, difficulty: level, framework, levelDescription: guide.guide, readingStartingPoint: level, readingSelfReport: guide.description, languageExpectations: '', scope: 'scene', scopeDescription: scopeGuide('scene', language, level), profileVersion: profiles.version, topic: BRIEF, practice: ''}
    };
  }));
}

// Everything that shapes a benchmark story. PROMPT_VERSION also changes for notes or help prompts, so this
// hash, not the version, tells whether saved stories still match the current story prompts.
export function currentPrompts() {
  const prompts = {plan: PLAN_INSTRUCTIONS, cases: benchmarkCases()};
  return {promptVersion: PROMPT_VERSION, storyPromptHash: crypto.createHash('sha256').update(JSON.stringify(prompts)).digest('hex').slice(0, 16), ...prompts};
}

// Saved runs, oldest first: [{dir, prompts, stories}].
export function loadRuns(dir = RUNS) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(name => fs.existsSync(path.join(dir, name, 'prompts.json'))).map(name => {
    const base = path.join(dir, name);
    const stories = fs.readdirSync(base, {withFileTypes: true}).filter(entry => entry.isDirectory())
      .flatMap(entry => fs.readdirSync(path.join(base, entry.name)).filter(file => file.endsWith('.json')).map(file => read(path.join(base, entry.name, file))));
    return {dir: base, prompts: read(path.join(base, 'prompts.json')), stories};
  }).sort((a, b) => a.prompts.createdAt.localeCompare(b.prompts.createdAt));
}
export const latestRun = (dir = RUNS) => loadRuns(dir).at(-1) || null;

export const MEASURES = {wordsPerSentence: 1, syllablesPerWord: 1, windowZipf: -1, words: 1};
export function scoreStories(stories) {
  const lists = {};
  return stories.map(story => {
    const base = story.language.slice(0, 2);
    lists[base] ??= parseFrequencyList(fs.readFileSync(path.join(ROOT, `data/word-frequency/${base}.txt`), 'utf8'), base);
    return {...story, features: textFeatures(story.story, story.language, {frequency: lists[base]})};
  });
}
// Pairs at different levels, within one language and one group, where the higher level measures as harder.
export function orderedPairs(scored, measure) {
  let correct = 0, total = 0;
  for (const low of scored) for (const high of scored) {
    if (low.language !== high.language || rankOf(low.level) >= rankOf(high.level)) continue;
    const a = low.features[measure], b = high.features[measure];
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    total++;
    if ((b - a) * MEASURES[measure] > 0) correct++;
  }
  return {correct, total};
}
