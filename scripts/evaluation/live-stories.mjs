// Live story requests for development scripts, through `dev_server.py --chatgpt` only.
import fs from 'node:fs';
import path from 'node:path';
import {decodePlan} from '../../js/generation/story-generation.js';
import {planInput, polishInput} from '../../js/generation/prompts.js';
import {parseContent, validatePolish, validateProse} from '../../js/generation/learning-validation.js';

export const write = (file, value) => { fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file + '.tmp', JSON.stringify(value, null, 2) + '\n'); fs.renameSync(file + '.tmp', file); };

export async function connect({model, effort, endpoint}) {
  if (!model || !effort) throw Error('Pass --model and --effort.');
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
export async function runAll(items, folder, work) {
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
        fs.appendFileSync(path.join(folder, 'failures.jsonl'), JSON.stringify({id: item.id, at: new Date().toISOString(), error: error.message, raw: trace.raw}) + '\n');
      }
    }
  };
  await Promise.all(Array.from({length: 4}, worker));
  if (failed) { console.log(`${failed} failed; run again to retry them.`); process.exitCode = 1; }
}

// The app's story requests: language plan, prose and, with `polish` instructions (advanced levels), the polish pass. `trace.raw` keeps the last reply for failure logs.
export async function writeStory(ask, planInstructions, {id, language, plan, instructions, polish, input}, trace) {
  const languagePlan = decodePlan(trace.raw = await ask(plan || planInstructions, planInput(input, 'create', id)), language);
  const {title, story} = validateProse(parseContent(trace.raw = await ask(instructions, {...input, kind: 'create', languagePlan})), language);
  if (!polish) return {languagePlan, title, story};
  const draft = {title, story};
  return {languagePlan, draft, ...validatePolish(parseContent(trace.raw = await ask(polish, polishInput(input, languagePlan, draft))), draft, language)};
}
