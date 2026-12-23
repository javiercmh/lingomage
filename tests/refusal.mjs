// A provider's refusal: recognized on old and new hosts, never resent automatically, and open to editing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { failureInfo, recoverySummary, editableRequest, REFUSED_MESSAGE } = await import('../js/generation/generation-errors.js');
const { resendable } = await import('../js/generation/generation-pipeline.js');

const bridge = fs.readFileSync(new URL('../js/bridge.js', import.meta.url), 'utf8');
const aiErrorCode = new Function(`${bridge.match(/^const aiErrorCode = .*$/m)[0]}\nreturn aiErrorCode;`)();
for (const source of ['Claude', 'Gemini', 'OpenRouter', 'The custom endpoint', 'ChatGPT'])
  assert.equal(aiErrorCode('invalid_response', `${source} declined this request.`), 'refused');
assert.equal(aiErrorCode('invalid_response', 'The service returned an unexpected response.'), 'invalid_response');
assert.equal(aiErrorCode('service', 'declined this request'), 'service');

assert.equal(resendable({ code: 'refused' }), false, 'a refusal is never resent automatically');
// A provider's words about models or writing do not turn a refusal into a setup or storage problem.
const failure = failureInfo({ code: 'refused', message: 'The model declined to write this.' }, 'prose');
assert.equal(failure.category, 'refused');
assert.ok(recoverySummary({ kind: 'create', stage: 'prose', error: failure.message, failure }).includes(REFUSED_MESSAGE));

const op = { kind: 'continue', stage: 'prose' };
assert.equal(editableRequest(op, failure), true);
assert.equal(editableRequest({ ...op, stage: 'draft' }, { category: 'validation' }), true, 'an unreadable reply may be a refusal in prose');
assert.equal(editableRequest({ ...op, stage: 'notes' }, failure), false, 'finished prose is not thrown away');
assert.equal(editableRequest({ ...op, earlyApplied: true }, failure), false);
assert.equal(editableRequest({ kind: 'examples', stage: 'prose' }, failure), false);
assert.equal(editableRequest(op, { category: 'service', code: 'timeout' }), false);
// A polled result (after the page is recreated) rejects instead of completing with an error.
assert.match(bridge, /error\.code = aiErrorCode\(response\.data\?\.code \|\| 'service', error\.message\);/);
// Every surface that reports through the summary: the change-it wording only where something typed can be changed.
for (const kind of ['explain', 'define', 'question', 'check', 'detail', 'notes', 'examples']) {
  const text = recoverySummary({ kind, error: 'x', stage: kind, failure: { category: 'refused', code: 'refused', message: 'x' } });
  assert.match(text, /declined this request\. Try again/);
  assert.equal(text.includes('change the request'), kind === 'check' || kind === 'detail', kind);
}
console.log('PASS refusals: recognized, not resent, explained and editable');
