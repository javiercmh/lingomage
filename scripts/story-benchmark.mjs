// Story benchmark (development only). See docs/evaluation/generation-tests/story-benchmark/README.md.
//   node scripts/story-benchmark.mjs status
//   node scripts/story-benchmark.mjs score [--run <folder name>]
//   node scripts/story-benchmark.mjs style [--run <folder name>]
//   node scripts/story-benchmark.mjs readers --texts .reference-texts/readers.json
//   node scripts/story-benchmark.mjs plot --out <file.html> [--run <folder name>]
//   node scripts/story-benchmark.mjs generate|readings --model <id> --effort <level> [--language es-CL] [--levels C1,N1] [--scope chapter] [--set validation] [--topics letter,room] [--copies 2] [--endpoint http://localhost:8889]
// style reads the newest saved version of every case, or one run: sentences, connections, speech and what repeats between stories.
// readers measures downloaded graded readers (scripts/evaluation/published-readers.py) again; style shows their medians.
// --language <code>, --levels C1,N1 and --scope scene|chapter limit generate to the cases a prompt change affects.
// --set validation (default), test, stress or all: what generate writes and what score and style read. --topics picks some of them.
// --copies 2 writes each case twice.
// Live through `dev_server.py --chatgpt`: generate sends two requests per missing story (language plan, prose) and a third where the level or its check asks for an edit,
// readings sends one per Japanese story of that model without saved readings.
// Each story is saved as soon as it validates; a rerun requests only missing ones. Failed attempts are kept in
// failures.jsonl beside the stories, because how often a model's reply is unusable is part of the result.
import fs from 'node:fs';
import path from 'node:path';
import {RUNS, MEASURES, currentPrompts, matchesCurrent, readingPrompt, loadRuns, latestRun, SETS, setOf, topicOf, fileOf, scoreStories, orderedPairs, newestStories, loadReference, styleTable, repetitionOf, loadReaders, measureReaders} from './evaluation/story-benchmark.mjs';
import {plotPage} from './evaluation/story-plots.mjs';
import {connect as connectTo, runAll, write, writeStory} from './evaluation/live-stories.mjs';
import {parseContent, readingPlan, attachReadings} from '../js/generation/learning-validation.js';

const [command, ...args] = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
const connect = () => connectTo({model: option('--model'), effort: option('--effort'), endpoint: option('--endpoint', 'http://localhost:8889')});
const set = option('--set', 'validation'), topics = option('--topics')?.split(',');
if (set !== 'all' && !SETS.includes(set)) throw Error(`Unknown set: ${set}`);
const inSet = item => (set === 'all' || setOf(item) === set) && (!topics || topics.includes(topicOf(item)));
const groups = stories => Map.groupBy(stories, story => `${story.model} ${story.effort}`);

function status() {
  const current = currentPrompts();
  for (const run of loadRuns()) {
    console.log(`${path.basename(run.dir)}: ${matchesCurrent(run.prompts, current) ? 'matches the current story prompts' : 'older story prompts'}`);
    for (const [name, stories] of groups(run.stories)) console.log(`  ${name}: ${SETS.map(name => [name, stories.filter(story => setOf(story) === name).length]).filter(([, count]) => count).map(([name, count]) => `${count} ${name}`).join(', ')}`);
  }
  if (!loadRuns().some(run => matchesCurrent(run.prompts, current))) console.log(`No stories yet for the current story prompts (${current.promptVersion}).`);
}

function score() {
  const name = option('--run'), run = name ? loadRuns().find(item => path.basename(item.dir) === name) : latestRun();
  if (!run) throw Error('No saved run.');
  console.log(`Run ${path.basename(run.dir)}, set ${set}`);
  for (const [group, stories] of groups(run.stories.filter(inSet))) {
    const scored = scoreStories(stories);
    console.log(`\n${group}`);
    console.table(Object.fromEntries(scored.sort((a, b) => run.prompts.cases.findIndex(c => c.id === a.id) - run.prompts.cases.findIndex(c => c.id === b.id)).map(story => [story.id + (story.copy > 1 ? ` (${story.copy})` : ''), Object.fromEntries(Object.keys(MEASURES).map(m => [m, story.features[m] ?? '']))])));
    const pairs = Object.keys(MEASURES).map(m => [m, orderedPairs(scored, m)]), list = pick => pairs.map(([m, counts]) => { const {correct, total} = pick(counts); return `${m} ${correct}/${total}`; }).join(', ');
    console.log('Higher level measured as harder, without C1 against C2: ' + list(counts => counts));
    console.log('C2 measured as harder than C1 (N1): ' + list(counts => counts.c1c2));
  }
}

function style() {
  const name = option('--run'), run = name && loadRuns().find(item => path.basename(item.dir) === name);
  if (name && !run) throw Error(`No saved run ${name}.`);
  for (const [group, stories] of groups((run ? run.stories : newestStories()).filter(inSet))) {
    console.log(`\n${group}: ${stories.length} stories of set ${set}, prompts ${[...new Set(stories.map(story => story.promptVersion))].sort().join(', ')}. Medians; chapters left out.`);
    console.table(styleTable(stories, loadReference(), loadReaders()));
    for (const [language, found] of Object.entries(repetitionOf(stories))) {
      const show = items => items.slice(0, 8).map(item => `${item.text} ${item.stories}`).join(', ') || 'none';
      console.log(`${language}, ${found.stories} stories. Names in several: ${show(found.names)}. Phrases in three or more, across topics: ${show(found.phrases)}.`);
    }
  }
}

function readers() {
  if (!option('--texts')) throw Error('Give --texts <file.json>.');
  console.table(Object.fromEntries(Object.entries(measureReaders(option('--texts'))).map(([name, row]) => [name, Object.fromEntries(Object.entries(row).map(([key, value]) => [key, Array.isArray(value) ? value.join(' / ') : value]))])));
}

function plot() {
  const name = option('--run'), out = option('--out');
  const run = loadRuns().findLast(item => (!name || path.basename(item.dir) === name) && fs.existsSync(path.join(item.dir, 'judgements.json')));
  if (!run) throw Error('No saved run with judgements.');
  if (!out) throw Error('Give --out <file.html>.');
  fs.writeFileSync(out, plotPage(run));
  console.log(`Run ${path.basename(run.dir)} plotted in ${out}`);
}

async function generate() {
  const only = option('--language'), levels = option('--levels')?.split(','), scope = option('--scope');
  if (only && !currentPrompts().cases.some(item => item.language === only)) throw Error(`Unknown language: ${only}`);
  const copies = Number(option('--copies', 1));
  if (!Number.isInteger(copies) || copies < 1) throw Error('--copies needs a whole number.');
  const {model, effort, ask} = await connect(), current = currentPrompts();
  const saved = loadRuns().findLast(run => matchesCurrent(run.prompts, current));
  const dir = saved?.dir || path.join(RUNS, current.promptVersion);
  if (!saved && fs.existsSync(dir)) throw Error(`${current.promptVersion} already has stories from different prompts; raise PROMPT_VERSION.`);
  const wanted = current.cases.filter(item => inSet(item) && (!only || item.language === only) && (!levels || levels.includes(item.level)) && (!scope || item.input.scope === scope));
  // Only the cases a run writes are saved with it; later ones join it, and the run keeps its hash.
  const kept = new Set([...(saved?.prompts.cases || []), ...wanted].map(item => item.id));
  const prompts = {...(saved ? saved.prompts : {...current, createdAt: new Date().toISOString()}), cases: current.cases.filter(item => kept.has(item.id))};
  write(path.join(dir, 'prompts.json'), prompts);
  const folder = path.join(dir, `${model}-${effort}`), file = item => path.join(folder, fileOf(item.id, item.copy));
  const stories = wanted.flatMap(item => Array.from({length: copies}, (_, i) => ({...item, ...(i ? {copy: i + 1} : {})})));
  await runAll(stories.filter(item => !fs.existsSync(file(item))), folder, async (item, trace) => {
    const started = Date.now();
    const {languagePlan, draft, findings, title, story, levelCheck} = await writeStory(ask, item, trace);
    write(file(item), {id: item.id, ...(item.copy ? {copy: item.copy} : {}), language: item.language, level: item.level, scope: item.input.scope, model, effort, promptVersion: current.promptVersion, storyPromptHash: prompts.storyPromptHash, createdAt: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 1000), languagePlan, ...(draft ? {draft} : {}), ...(findings ? {findings} : {}), title, story, levelCheck});
    return `saved (${story.length} characters)`;
  });
}

async function readings() {
  const {model, effort, ask} = await connect(), run = latestRun();
  if (!run) throw Error('No saved run.');
  const folder = path.join(run.dir, `${model}-${effort}`), file = item => path.join(folder, 'readings', fileOf(item.id, item.copy));
  const stories = run.stories.filter(item => item.language === 'ja' && item.model === model && item.effort === effort && !fs.existsSync(file(item)));
  await runAll(stories, folder, async (item, trace) => {
    const content = {title: item.title, story: item.story}, plan = readingPlan(content);
    const {titleSegments, storySegments} = attachReadings(content, plan, parseContent(trace.raw = await ask(readingPrompt, {kind: 'readings', languageCode: 'ja', spans: plan.spans})));
    write(file(item), {id: item.id, model, effort, instructions: readingPrompt, createdAt: new Date().toISOString(), titleSegments, storySegments});
    return `${plan.spans.length} readings saved`;
  });
}

const commands = {status, score, style, readers, plot, generate, readings};
if (!commands[command]) throw Error('Expected status, score, style, readers, plot, generate or readings.');
await commands[command]();
