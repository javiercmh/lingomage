// Live story requests for development scripts, through `dev_server.py --chatgpt` only.
import fs from 'node:fs';
import path from 'node:path';
import {decodePlan} from '../../js/generation/story-generation.js';
import {needsPolish, planInput, planInstructions, polishFindings, polishInput, polishInstructions} from '../../js/generation/prompts.js';
import {levelCheck} from './level-check.mjs';
import {parseProseContent, validatePolish, validateProse} from '../../js/generation/learning-validation.js';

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
    const requestId = await bridge({action: 'start', data: {providerId: 'chatgpt', model, reasoningEffort: effort, instructions, input: typeof input === 'string' ? input : JSON.stringify(input)}});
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

// The app's story requests: language plan, prose and, where the level or its check asks for it, the edit. The check runs
// on this computer and is saved with the story, as in the app. `trace.raw` keeps the last reply for failure logs.
export async function writeStory(ask, {id, language, plan, instructions, input}, trace) {
  const level = input.difficulty, languagePlan = decodePlan(trace.raw = await ask(plan || planInstructions('', 'en', level), planInput(input, 'create', id)), language);
  const draft = validateProse(parseProseContent(trace.raw = await ask(instructions, {...input, kind: 'create', languagePlan})), language);
  const check = prose => levelCheck({language, input, plan: languagePlan}, prose);
  const before = check(draft), first = {title: draft.title, story: draft.story};
  if (!needsPolish(level, before)) return {languagePlan, ...first, levelCheck: {draft: before?.summary}};
  const findings = polishFindings(level, before);
  const final = validatePolish(parseProseContent(trace.raw = await ask(polishInstructions(input.language, '', level, findings), polishInput(input, languagePlan, first, findings))), first, language, level);
  return {languagePlan, draft: first, findings, title: final.title, story: final.story, levelCheck: {draft: before?.summary, final: check(final)?.summary}};
}

// The one-prompt control (story-benchmark.mjs, baselineCases): one request, no plan and no edit. The script check
// still applies, and the level check is saved, with the names from the reply, so that both methods are judged alike.
export async function writeBaseline(ask, {language, level, instructions, request}, trace) {
  const reply = parseProseContent(trace.raw = await ask(instructions, request)), {title, story} = validateProse(reply, language);
  const names = Array.isArray(reply.names) ? reply.names.filter(name => typeof name === 'string' && name.trim()) : [];
  return {title, story, names, levelCheck: {draft: levelCheck({language, input: {difficulty: level}, plan: {story: {names}}}, {title, story})?.summary}};
}
