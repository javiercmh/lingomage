// Story benchmark (development only). See docs/evaluation/generation-tests/story-benchmark/README.md.
//   node scripts/story-benchmark.mjs status
//   node scripts/story-benchmark.mjs score [--run <folder name>]
//   node scripts/story-benchmark.mjs generate --model <id> --effort <level> [--endpoint http://localhost:8889]
// generate is live: two requests per missing story (language plan, prose) through `dev_server.py --chatgpt`.
// Each story is saved as soon as it validates; a rerun requests only missing ones. Failed attempts are kept in
// failures.jsonl beside the stories, because how often a model's reply is unusable is part of the result.
import fs from 'node:fs';
import path from 'node:path';
import {RUNS, MEASURES, currentPrompts, loadRuns, latestRun, scoreStories, orderedPairs} from './evaluation/story-benchmark.mjs';
import {decodePlan} from '../js/generation/story-generation.js';
import {parseContent, validateProse} from '../js/generation/learning-validation.js';

const [command, ...args] = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
const write = (file, value) => { fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file + '.tmp', JSON.stringify(value, null, 2) + '\n'); fs.renameSync(file + '.tmp', file); };
const groups = stories => Map.groupBy(stories, story => `${story.model} ${story.effort}`);

function status() {
  const current = currentPrompts();
  for (const run of loadRuns()) {
    console.log(`${path.basename(run.dir)}: ${run.prompts.storyPromptHash === current.storyPromptHash ? 'matches the current story prompts' : 'older story prompts'}`);
    for (const [name, stories] of groups(run.stories)) console.log(`  ${name}: ${stories.length} of ${run.prompts.cases.length} stories`);
  }
  if (!loadRuns().some(run => run.prompts.storyPromptHash === current.storyPromptHash)) console.log(`No stories yet for the current story prompts (${current.promptVersion}).`);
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

async function generate() {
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
  const current = currentPrompts();
  const saved = loadRuns().find(run => run.prompts.storyPromptHash === current.storyPromptHash);
  const dir = saved?.dir || path.join(RUNS, current.promptVersion);
  if (!saved) {
    if (fs.existsSync(dir)) throw Error(`${current.promptVersion} already has stories from different prompts; raise PROMPT_VERSION.`);
    write(path.join(dir, 'prompts.json'), {...current, createdAt: new Date().toISOString()});
  }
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
  const file = item => path.join(dir, `${model}-${effort}`, `${item.id}.json`);
  const queue = current.cases.filter(item => !fs.existsSync(file(item)));
  let failed = 0;
  const worker = async () => {
    for (let item; (item = queue.shift());) {
      const started = Date.now();
      let raw = null;
      try {
        const languagePlan = decodePlan(raw = await ask(current.plan, {...item.input, kind: 'language-plan'}), item.language);
        const {title, story} = validateProse(parseContent(raw = await ask(item.instructions, {...item.input, kind: 'create', languagePlan})), item.language);
        write(file(item), {id: item.id, language: item.language, level: item.level, model, effort, promptVersion: current.promptVersion, storyPromptHash: current.storyPromptHash, createdAt: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 1000), languagePlan, title, story});
        console.log(`${item.id}: saved (${story.length} characters)`);
      } catch (error) {
        failed++;
        console.log(`${item.id}: failed: ${error.message}`);
        const log = path.join(path.dirname(file(item)), 'failures.jsonl');
        fs.mkdirSync(path.dirname(log), {recursive: true});
        fs.appendFileSync(log, JSON.stringify({id: item.id, at: new Date().toISOString(), error: error.message, raw}) + '\n');
      }
    }
  };
  await Promise.all(Array.from({length: 4}, worker));
  if (failed) { console.log(`${failed} failed; run again to retry them.`); process.exitCode = 1; }
}

const commands = {status, score, generate};
if (!commands[command]) throw Error('Expected status, score or generate.');
await commands[command]();
