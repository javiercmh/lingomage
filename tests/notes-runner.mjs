import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'notes-runner-'));
const manifest=JSON.parse(fs.readFileSync('docs/evaluation/generation-tests/notes-prompt-experiment/corpus.json'));
manifest.cases=manifest.cases.slice(0,1);manifest.focused=[];
// The runner invokes today's validator. Keep the published experimental corpus frozen.
for (const file of Object.keys(manifest.validatorSources)) manifest.validatorSources[file]=fs.readFileSync(file,'utf8');
fs.writeFileSync(path.join(directory,'corpus.json'),JSON.stringify(manifest));
let starts=0,failRelease=true,valid=false;const requests=new Map();
const endpoint = 'http://127.0.0.1:8889';
const originalFetch = globalThis.fetch;
const originalArgv = process.argv;
let invocation = 0;

async function mockFetch(url, options) {
  if (url === endpoint + '/__bridge/info') return Response.json({liveAi: false});
  assert.equal(url, endpoint + '/__bridge/ai');
  assert.equal(options.method, 'POST');
  const command = JSON.parse(options.body);
  switch (command.action) {
    case 'models':
      return Response.json({models: [{id: 'development-mock', reasoningLevels: []}]});
    case 'start': {
      const input = JSON.parse(command.data.input);
      const word = valid ? input.chapter.story.match(/\p{L}+/u)[0] : 'UnattestedFixture';
      const id = 'request-' + (++starts);
      const raw = JSON.stringify({glossary: [{word, meaning: 'English contextual note', forms: [word]}]});
      requests.set(id, {polls: 0, raw});
      return Response.json(id);
    }
    case 'result': {
      const request = requests.get(command.requestId);
      return Response.json(request.polls++ ? request.raw : null);
    }
    case 'acknowledge':
      if (failRelease) {
        failRelease = false;
        return Response.json({error: {code: 'fixture_release', message: 'fixture release failure'}});
      }
      return Response.json({});
    default:
      assert.fail('Unexpected bridge action: ' + command.action);
  }
}

async function run(...args) {
  process.argv = [process.execPath, 'scripts/compare-notes.mjs', '--output', directory, '--endpoint', endpoint, ...args];
  // A fresh module URL reruns the CLI entry point with the next set of arguments.
  await import(`../scripts/compare-notes.mjs?invocation=${++invocation}`);
}

try {
 globalThis.fetch = mockFetch;
 await assert.rejects(run('--run','--mock','--limit','1'), {code: 'fixture_release'});
 assert.equal(starts,1);
 const currentFile=path.join(directory,manifest.cases[0].id+'-current.json');let record=JSON.parse(fs.readFileSync(currentFile));assert.ok(record.raw);assert.equal(record.delivery.droppedNotes,1);assert.equal(record.released,false);
 await run('--run','--mock','--retry','--limit','1');assert.equal(starts,1);record=JSON.parse(fs.readFileSync(currentFile));assert.equal(record.released,true);
 await run('--run','--mock','--limit','0');assert.equal(starts,1);
 valid=true;await run('--run','--mock','--retry','--limit','2','--review-pack','--report');assert.equal(starts,3);
 record=JSON.parse(fs.readFileSync(currentFile));assert.equal(record.completed,true);assert.equal(record.attempts.find(a=>a.kind==='failed attempt').delivery.droppedNotes,1);assert.equal(record.released,true);
 await run('--run','--mock');assert.equal(starts,3);
 const review=JSON.parse(fs.readFileSync(path.join(directory,'reviews',manifest.cases[0].id+'.json')));assert.equal(review.mapping,undefined);assert.equal(review.input.samples.length,2);assert.equal(JSON.parse(fs.readFileSync(path.join(directory,'acceptance.json'))).status,'not accepted');
 console.log('PASS notes runner: polling, durable raw/repair, release recovery without inference, explicit retry history, completed reuse and anonymous review packs');
} finally {
  process.argv = originalArgv;
  globalThis.fetch = originalFetch;
  fs.rmSync(directory, {recursive: true, force: true});
}
