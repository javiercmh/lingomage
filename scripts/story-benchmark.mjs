// Story benchmark (development only). See docs/evaluation/generation-tests/story-benchmark/README.md.
//   node scripts/story-benchmark.mjs status
//   node scripts/story-benchmark.mjs score [--run <folder name>]
//   node scripts/story-benchmark.mjs generate|readings --model <id> --effort <level> [--endpoint http://localhost:8889]
// Live through `dev_server.py --chatgpt`: generate sends two requests per missing story (language plan, prose),
// readings sends one per Japanese story of that model without saved readings.
// Each story is saved as soon as it validates; a rerun requests only missing ones. Failed attempts are kept in
// failures.jsonl beside the stories, because how often a model's reply is unusable is part of the result.
import fs from 'node:fs';
import path from 'node:path';
import {RUNS, MEASURES, currentPrompts, matchesCurrent, readingPrompt, loadRuns, latestRun, scoreStories, orderedPairs} from './evaluation/story-benchmark.mjs';
import {decodePlan} from '../js/generation/story-generation.js';
import {parseContent, validateProse, readingPlan, attachReadings} from '../js/generation/learning-validation.js';

const [command, ...args] = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
const write = (file, value) => { fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file + '.tmp', JSON.stringify(value, null, 2) + '\n'); fs.renameSync(file + '.tmp', file); };
const groups = stories => Map.groupBy(stories, story => `${story.model} ${story.effort}`);

function status() {
  const current = currentPrompts();
  for (const run of loadRuns()) {
    console.log(`${path.basename(run.dir)}: ${matchesCurrent(run.prompts, current) ? 'matches the current story prompts' : 'older story prompts'}`);
    for (const [name, stories] of groups(run.stories)) console.log(`  ${name}: ${stories.length} of ${run.prompts.cases.length} stories`);
  }
  if (!loadRuns().some(run => matchesCurrent(run.prompts, current))) console.log(`No stories yet for the current story prompts (${current.promptVersion}).`);
}

function score() {
  const name = option('--run'), run = name ? loadRuns().find(item => path.basename(item.dir) === name) : latestRun();
  if (!run) throw Error('No saved run.');
  console.log(`Run ${path.basename(run.dir)}`);
  for (const [group, stories] of groups(run.stories)) {
    const scored = scoreStories(stories);
    console.log(`\n${group}`);
    console.table(Object.fromEntries(scored.sort((a, b) => run.prompts.cases.findIndex(c => c.id === a.id) - run.prompts.cases.findIndex(c => c.id === b.id)).map(story => [story.id, Object.fromEntries(Object.keys(MEASURES).map(m => [m, story.features[m] ?? '']))])));
    console.log('Higher level measured as harder: ' + Object.keys(MEASURES).map(m => { const {correct, total} = orderedPairs(scored, m); return `${m} ${correct}/${total}`; }).join(', '));
  }
}

async function connect() {
  const model = option('--model'), effort = option('--effort'), endpoint = option('--endpoint', 'http://localhost:8889');
  if (!model || !effort) throw Error('generate needs --model and --effort.');
  if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(endpoint)) throw Error('Use the local development bridge only.');
  const bridge = async body => {
    const value = await (await fetch(endpoint + '/__bridge/ai', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)})).json();
    if (value?.error) throw Object.assign(Error(value.error.message), {code: value.error.code});
    return value;
  };
  if (!(await (await fetch(endpoint + '/__bridge/info')).json()).liveAi) throw Error('Start the server with --chatgpt.');
  const found = (await bridge({action: 'models', providerId: 'chatgpt'})).models.find(item => item.id === model);
  if (!found?.reasoningLevels.includes(effort)) throw Error(`Unavailable: ${model} ${effort}`);
  const ask = async (instructions, input) => {
    const requestId = await bridge({action: 'start', data: {providerId: 'chatgpt', model, reasoningEffort: effort, instructions, input: JSON.stringify(input)}});
    const deadline = Date.now() + 600000;
    while (Date.now() < deadline) {
      const raw = await bridge({action: 'result', requestId});
      if (raw !== null) { await bridge({action: 'acknowledge', requestId}); return raw; }
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    await bridge({action: 'cancel', requestId});
    throw Error('Timed out.');
  };
  return {model, effort, ask};
}

// Runs `work` for every item, four at a time. A failed one is logged and the rest continue.
async function runAll(items, folder, work) {
  const queue = [...items];
  let failed = 0;
  const worker = async () => {
    for (let item; (item = queue.shift());) {
      const trace = {raw: null};
      try { console.log(`${item.id}: ${await work(item, trace)}`); }
      catch (error) {
        failed++;
        console.log(`${item.id}: failed: ${error.message}`);
        fs.mkdirSync(folder, {recursive: true});
        fs.appendFileSync(path.join(folder, 'failures.jsonl'), JSON.stringify({command, id: item.id, at: new Date().toISOString(), error: error.message, raw: trace.raw}) + '\n');
      }
    }
  };
  await Promise.all(Array.from({length: 4}, worker));
  if (failed) { console.log(`${failed} failed; run again to retry them.`); process.exitCode = 1; }
}

async function generate() {
  const {model, effort, ask} = await connect(), current = currentPrompts();
  const saved = loadRuns().findLast(run => matchesCurrent(run.prompts, current));
  const dir = saved?.dir || path.join(RUNS, current.promptVersion);
  if (!saved && fs.existsSync(dir)) throw Error(`${current.promptVersion} already has stories from different prompts; raise PROMPT_VERSION.`);
  // Cases added since the run started join it; the run keeps its hash.
  const prompts = {...(saved ? saved.prompts : {...current, createdAt: new Date().toISOString()}), cases: current.cases};
  write(path.join(dir, 'prompts.json'), prompts);
  const folder = path.join(dir, `${model}-${effort}`), file = item => path.join(folder, `${item.id}.json`);
  await runAll(current.cases.filter(item => !fs.existsSync(file(item))), folder, async (item, trace) => {
    const started = Date.now();
    const languagePlan = decodePlan(trace.raw = await ask(current.plan, {...item.input, kind: 'language-plan'}), item.language);
    const {title, story} = validateProse(parseContent(trace.raw = await ask(item.instructions, {...item.input, kind: 'create', languagePlan})), item.language);
    write(file(item), {id: item.id, language: item.language, level: item.level, model, effort, promptVersion: current.promptVersion, storyPromptHash: prompts.storyPromptHash, createdAt: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 1000), languagePlan, title, story});
    return `saved (${story.length} characters)`;
  });
}

async function readings() {
  const {model, effort, ask} = await connect(), run = latestRun();
  if (!run) throw Error('No saved run.');
  const folder = path.join(run.dir, `${model}-${effort}`), file = item => path.join(folder, 'readings', `${item.id}.json`);
  const stories = run.stories.filter(item => item.language === 'ja' && item.model === model && item.effort === effort && !fs.existsSync(file(item)));
  await runAll(stories, folder, async (item, trace) => {
    const content = {title: item.title, story: item.story}, plan = readingPlan(content);
    const {titleSegments, storySegments} = attachReadings(content, plan, parseContent(trace.raw = await ask(readingPrompt, {kind: 'readings', languageCode: 'ja', spans: plan.spans})));
    write(file(item), {id: item.id, model, effort, instructions: readingPrompt, createdAt: new Date().toISOString(), titleSegments, storySegments});
    return `${plan.spans.length} readings saved`;
  });
}

const commands = {status, score, generate, readings};
if (!commands[command]) throw Error('Expected status, score, generate or readings.');
await commands[command]();
