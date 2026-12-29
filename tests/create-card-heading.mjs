// The Create waiting card is reused between runs. Its heading says so when a story can be read, and a new run must
// not show that while providers and models are still being looked up, before its operation is saved.
import assert from 'node:assert/strict';
import { bridge, deps, loadFactory, stubDom } from './support/factory-harness.mjs';

const createCreateFlow = await loadFactory('js/screens/create-flow.js', 'createCreateFlow');
const dom = stubDom(), { $ } = dom;
let answer; const asked = new Promise(resolve => { bridge.ai.providers = () => { resolve(); return new Promise(done => { answer = done; }); }; });
bridge.ai.available = true;
$('difficulty').value = 'A1';
$('loading-card').hidden = true;
$('loading-card-title').textContent = 'Your story is ready'; // left by the run before
createCreateFlow(deps({ $, state: { stories: [] }, runtime: {}, createProgressRoot: () => ({ dataset: {} }) }));
const run = $('story-form').listeners.submit[0]({ preventDefault() {} });
await asked;
assert.equal($('loading-card').hidden, false, 'the card answers the tap at once');
assert.equal($('loading-card-title').textContent, 'Creating your story');
answer({ providers: [] });
await run;
console.log('PASS a new story starts with its own heading on the reused waiting card');
