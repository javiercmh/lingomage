import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createPipeline,pendingRequests} from '../js/generation/generation-pipeline.js';
import {failureInfo,recoverySummary,operationLabel} from '../js/generation/generation-errors.js';
import {createAiSession} from '../js/core/ai-session.js';
import {PROMPT_VERSION} from '../js/generation/prompts.js';
import {SAFEGUARD_VERSION} from '../js/generation/learning-validation.js';
const {loadFactory,deps,stubDom}=await import('./support/factory-harness.mjs');
const createCheckpointRecovery=await loadFactory('js/generation/checkpoint-recovery.js','createCheckpointRecovery');
globalThis.requestAnimationFrame=fn=>fn();
// The production recovery factory; runtime holds the shared bindings (pipeline, status) app.js would pass.
function recovery(pipeline,{state={},...given}={}){
  const runtime={pipeline,readerGeneration:null,backgroundRun:null};
  const api=createCheckpointRecovery(deps({$:stubDom().$,LANGUAGES:{},state:{readerEditDraft:null,stories:[],...state},runtime,
    setReaderGeneration(value){runtime.readerGeneration=value;},...given}));
  return Object.assign(api,{runtime});
}
const prose={title:'Brot',story:'Mia kauft Brot.'};
const notes={glossary:[{word:'Brot',meaning:'bread',forms:['Brot']}]};
const examples={examples:Array.from({length:3},()=>({sentence:'Brot',translation:'Bread',highlight:'Brot'}))};
// Labels identify the saved destination, including continuation from an earlier viewed chapter.
const paths=[{id:'original',name:'Original',entries:[{chapterId:'c1',versionId:'v1'},{chapterId:'c2',versionId:'v2'}]}, {id:'alt',name:'Alternate 1',entries:[{chapterId:'c1',versionId:'v1'},{chapterId:'c3',versionId:'v3'}]}];
const labelStories=[{id:'story',title:'Der Markt',paths,chapters:[{id:'c1'},{id:'c2'},{id:'c3'}]}];
const target={storyId:'story',pathId:'alt',entries:paths[1].entries,index:0};
assert.equal(operationLabel({kind:'continue',target},labelStories),'Continuing “Der Markt” · Chapter 3 · Storyline 2');
assert.equal(operationLabel({kind:'rewrite',target:{...target,index:1}},labelStories),'Rewriting “Der Markt” · Chapter 2 · Storyline 2');
assert.equal(operationLabel({kind:'examples',target:{storyId:'story',chapterId:'c3',versionId:'v3'}},labelStories),'Examples for “Der Markt” · Chapter 2 · Storyline 2');
assert.equal(operationLabel({kind:'create',language:'es-CL',input:{difficulty:'A1'}},[],'Spanish'),'New Spanish story · A1');
assert.equal(operationLabel({kind:'create',language:'ja-JP',input:{difficulty:'C2'}},[],'Japanese'),'New Japanese story · N1+');
assert.equal(operationLabel({kind:'continue',target},[]),'Continuing a saved story · Chapter 3');
assert.equal(operationLabel({kind:'rewrite',target:{storyId:'missing'}},[]),'Rewriting a saved story');
for (const kind of ['create','continue','rewrite','examples']) {
  for (const failure of ['start','wait','invalid','save','release']) {
    let failing=true,starts=0,applied=0,durable=[],stage='';
    const pipeline=createPipeline({records:[],persist(records){if(failure==='save' && failing && records[0]?.stage==='ready'){failing=false;throw Error('Could not save content');}durable=structuredClone(records);},ai:{
      async start(args){starts++;stage=JSON.parse(args.input).kind;if(failure==='start'&&failing){failing=false;throw Object.assign(Error('Service failed'),{code:'service'});}return 'fixture';},
      async wait(){if(failure==='wait'&&failing){failing=false;throw Object.assign(Error('Service failed'),{code:'service'});}if(failure==='invalid'&&failing){failing=false;return '{}';}return JSON.stringify(stage==='notes'?notes:kind==='examples'?examples:prose);},
      async acknowledge(){if(failure==='release'&&failing){failing=false;throw Error('Release failed');}},async cancel(){}
    },apply(){applied++;}});
    const op=pipeline.create({kind,language:'de',input:{},config:{},instructions:'fixture'});
    await assert.rejects(pipeline.run(op));assert.equal(pipeline.busy,false);assert.equal(applied,0);assert.ok(op.failure);assert.equal(durable[0].error,op.error);
    const before=starts;
    if(failure==='release') {await pipeline.finishRequest(op);assert.equal(starts,before);assert.equal(op.request,null);}
    await pipeline.run(op);assert.equal(applied,1);assert.equal(pipeline.records.length,0);
    if(failure==='save') assert.equal(starts,before);
    if(['wait','start'].includes(failure)) assert.equal(op.failure,undefined);
    await assert.rejects(pipeline.run(op),/no longer pending/);
    await pipeline.discard(op);assert.equal(pipeline.records.length,0);
  }
}
const op={kind:'create',stage:'prose',promptVersion:PROMPT_VERSION,safeguardVersion:SAFEGUARD_VERSION,error:'service'};
let runs=0,results=0,resolve;
const aiSession=createAiSession({ai:{}});
const context=recovery({records:[op],busy:false,async run(){runs++;this.busy=true;await new Promise(r=>resolve=r);this.records=[];this.busy=false;}},{aiSession,showOperationResult(){results++;}});
const retry=context.resumeCheckpoint(op);assert.equal(runs,1);await context.resumeCheckpoint(op);assert.equal(runs,1);resolve();await retry;assert.equal(results,1);await context.resumeCheckpoint(op);assert.equal(runs,1);
assert.match(recoverySummary({kind:'create',stage:'notes',prose,error:'service',failure:failureInfo(Object.assign(Error('Service failed'),{code:'service'}),'notes')}),/vocabulary notes.*The text written so far is saved/);
assert.equal(failureInfo(Error('Cannot set properties of null'),'prose').category,'internal');
assert.equal(failureInfo(Error('Release failed'),'ready','release').category,'release');
assert.ok(!failureInfo(Error('https://example.test/callback?token=secret Bearer secret api_key=secret request_id=abc'),'prose').message.includes('secret'));
assert.ok(!failureInfo(Error('session_id=secret sessionId: secret'),'prose').message.includes('secret'),'session ids are redacted like request and account ids');
// Resume obeys the same status rules: only explicit in-app cancellation clears it; external interruptions point to recovery, Create has no story id.
for (const [message, kind, expected] of [['Request canceled. Resume to explicitly retry, or discard this attempt.','continue','error'],['Service failed','continue','error'],['Request canceled.','create','error'],['Service failed','create','error'],['Generation canceled.','create',null]]) {
  const failing={kind,stage:'prose',promptVersion:PROMPT_VERSION,safeguardVersion:SAFEGUARD_VERSION,error:'',target:kind==='create'?undefined:{storyId:'story'}};
  const ctx=recovery({records:[failing],busy:false,async run(){throw Object.assign(new Error(message),message==='Generation canceled.'?{code:'generation_cancelled'}:{});}},{aiSession});
  await ctx.resumeCheckpoint(failing);
  assert.equal(ctx.runtime.readerGeneration?.phase ?? null,expected,`${kind} resume failure "${message}"`);
}
// invalid_request surfaces the real cause (including missing model on legacy checkpoints) instead of blaming the AI service.
{
  const legacyBlank = { kind: 'continue', stage: 'plan', config: { providerId: 'chatgpt', model: '' }, error: 'Invalid request.', failure: failureInfo(Object.assign(new Error('Invalid request.'), { code: 'invalid_request' }), 'plan', 'start') };
  const legacySummary = recoverySummary(legacyBlank);
  assert.match(legacySummary, /No AI model is selected\. Open Settings and choose an AI model/);
  assert.doesNotMatch(legacySummary, /The AI service could not complete the request/);

  const hostSpecific = { kind: 'continue', stage: 'plan', config: { providerId: 'chatgpt', model: 'm' }, error: 'Request input or instructions are too large.', failure: failureInfo(Object.assign(new Error('Request input or instructions are too large.'), { code: 'invalid_request' }), 'plan', 'start') };
  assert.match(recoverySummary(hostSpecific), /Request input or instructions are too large\./);
  assert.doesNotMatch(recoverySummary(hostSpecific), /The AI service could not complete the request/);

  const genericOther = { kind: 'continue', stage: 'plan', config: { providerId: 'chatgpt', model: 'm' }, error: 'Invalid request.', failure: failureInfo(Object.assign(new Error('Invalid request.'), { code: 'invalid_request' }), 'plan', 'start') };
  assert.match(recoverySummary(genericOther), /The AI request was rejected as invalid\./);
  assert.doesNotMatch(recoverySummary(genericOther), /The AI service could not complete the request/);

  // runContentOperation refuses blank model before creating a checkpoint.
  let created = 0;
  const runCtx = recovery({ records: [], create() { created++; return {}; }, async run() {} }, { aiSession: { run: fn => fn() }, PROFILE_DEFINITIONS: { version: 1 }, workspaceStorage: { assertWritable() {} } });
  await assert.rejects(runCtx.runContentOperation({ kind: 'continue', config: { providerId: 'chatgpt', model: '' } }), /No AI model is selected/);
  assert.equal(created, 0, 'No checkpoint is created when no AI model is selected');

  // resumeCheckpoint adopts the newly selected Settings model if an older checkpoint had a blank model.
  const blankOp = { kind: 'continue', stage: 'plan', config: { providerId: 'chatgpt', model: '', reasoning: '' }, promptVersion: PROMPT_VERSION, safeguardVersion: SAFEGUARD_VERSION, error: 'Invalid request.' };
  let resumedModel = '';
  const resumeCtx = recovery({ records: [blankOp], busy: false, async run(o) { resumedModel = o.config.model; this.records = []; } }, { aiSession, state: { providerId: 'chatgpt', model: 'gpt-5', reasoning: 'medium' } });
  await resumeCtx.resumeCheckpoint(blankOp);
  assert.equal(resumedModel, 'gpt-5', 'Resume adopts the selected model when a saved checkpoint had none');
}
// A generation refused because of an idle unfinished one takes the learner to it; a running one is waited for.
{
  const waiting = { kind: 'create', stage: 'prose', error: 'service' };
  const go = (pipeline, target) => {
    const shown = [], toasts = [], closed = [];
    const before = document.querySelectorAll;
    document.querySelectorAll = () => [{ close: () => closed.push('sheet') }];
    const dom = stubDom();
    const ctx = recovery(pipeline, { $: dom.$, setView: view => shown.push(view), closeReader: async () => {}, ensureReaderOpen: async story => shown.push(story.id),
      toast: message => toasts.push(message), state: { stories: [{ id: 'story' }], readerId: 'other' }, LANGUAGES: {} });
    const result = ctx.showBlockingRecovery();
    document.querySelectorAll = before;
    return { $: dom.$, result, shown, toasts, closed };
  };
  const idle = go({ records: [waiting], busy: false });
  assert.equal(idle.result, true); await new Promise(r => setTimeout(r));
  assert.deepEqual(idle.shown, ['create']); assert.deepEqual(idle.closed, ['sheet']);
  assert.deepEqual(idle.toasts, [], 'the panel says it; a toast would cover its actions');
  assert.ok(idle.$('checkpoint-recovery-create').classList.contains('recovery-pointed'));
  const owned = go({ records: [{ ...waiting, kind: 'continue', target: { storyId: 'story' } }], busy: false });
  await new Promise(r => setTimeout(r)); assert.deepEqual(owned.shown, ['story']);
  for (const pipeline of [{ records: [waiting], busy: true }, { records: [], busy: false }]) {
    const none = go(pipeline); assert.equal(none.result, false); assert.deepEqual([none.shown, none.toasts, none.closed], [[], [], []]);
  }
}
// Review follows what its status is about: a failed explanation beside a stopped chapter of the same story is not sent
// to that chapter's recovery, and a failed chapter is not sent to an older explanation's Retry.
{
  const createGenerationBar = await loadFactory('js/generation/generation-bar.js', 'createGenerationBar');
  const story = { id: 'story' };
  for (const [kind, visits] of [['explain', 0], ['define', 0], [undefined, 1]]) {
    const dom = stubDom(); dom.$('reader-dialog').open = true; dom.$('reader-panel').scrollBy = () => {};
    const before = { one: document.querySelector, all: document.querySelectorAll };
    document.querySelector = selector => selector === '.help-request-recovery' ? dom.$('help-retry') : null;
    globalThis.getComputedStyle ??= () => ({});
    document.querySelectorAll = () => [];
    let visited = 0;
    const runtime = { pipeline: { busy: false, records: [{ kind: 'continue', target: { storyId: 'story' } }] },
      readerGeneration: { storyId: 'story', phase: 'error', kind, message: 'Request stopped.' } };
    createGenerationBar(deps({ $: dom.$, runtime, state: { stories: [story], readerId: 'story' }, readerPanel: () => dom.$('reader-panel'), revealRecovery: () => visited++ }));
    await dom.$('reader-generation-action').dispatch('click');
    Object.assign(document, { querySelector: before.one, querySelectorAll: before.all });
    assert.equal(visited, visits, `${kind || 'chapter'} status`);
  }
}
console.log('PASS all content kinds: inference/validation/save/release failures, explicit recovery, release-only no inference, stale/double Retry, Create null draft and bounded redacted diagnostics');
