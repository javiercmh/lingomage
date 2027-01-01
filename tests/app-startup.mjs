import assert from 'node:assert/strict';
import {bootApp} from './support/app-harness.mjs';

// The real js/app.js, booted against a stub DOM and an in-memory file backend: start-up order, store
// states, Retry loading, settings rollback/Retry wiring and recovery-panel stability.
const base = {'data/stories.json': '[]', 'data/settings.json': '{"futureTop":{"a":1},"readingPreferences":{"followAlong":false,"futurePreference":7}}', 'data/generation-checkpoints.json': '[]'};
const findAll = (node, predicate, found = []) => { for (const child of node.children || []) { if (predicate(child)) found.push(child); findAll(child, predicate, found); } return found; };
const textOf = node => (node.textContent || '') + (node.children || []).map(textOf).join('');
const settingsFile = app => JSON.parse(app.file('data/settings.json'));

// Healthy and missing stores start normally.
let app = await bootApp({files: base});
assert.equal(app.el('settings-languages-link-summary').textContent, 'Add a language to start');
assert.equal(app.el('storage-recovery').hidden, true); assert.equal(app.el('generate').disabled, false);
for (const name of Object.keys(base)) {
  const files = {...base}; delete files[name];
  app = await bootApp({files});
  assert.equal(app.el('storage-recovery').hidden, true, `${name} missing starts normally`);
}

// The note beside Level says what the level means, and follows a change of language or level.
app = await bootApp({files: {...base, 'data/settings.json': '{"targetLanguages":{"de":"enabled","ja":"enabled"},"standardizedLevels":{"de":"A1","ja":"N5"}}'}});
{
  assert.equal(app.el('settings-languages-link-summary').textContent, 'German, Japanese');
  const note = () => app.el('create-level-note').textContent, levels = () => app.el('create-levels').children;
  const chosen = () => levels().filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.textContent);
  const choose = (id, value) => { app.el(id).value = value; app.dispatch(id, 'change'); };
  choose('language', 'de'); assert.equal(note(), 'Very simple sentences'); assert.deepEqual(chosen(), ['A1']);
  const notes = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map(level => { choose('difficulty', level); assert.deepEqual(chosen(), [level]); return note(); });
  assert.equal(new Set(notes).size, 6);
  choose('language', 'ja'); assert.deepEqual(levels().map(button => button.textContent), ['N5', 'N4', 'N3', 'N2', 'N1', 'N1+']);
  choose('difficulty', 'C2'); assert.deepEqual(chosen(), ['N1+']); assert.match(app.el('create-summary-text').textContent, /Japanese · N1\+$/, 'Japanese C2 is shown as N1+');
  assert.deepEqual(['N5', 'N4', 'N3', 'N2', 'N1', 'C2'].map(level => { choose('difficulty', level); return note(); }), notes);
  choose('difficulty', ''); assert.equal(note(), 'Choose a reading level'); assert.deepEqual(chosen(), []);
}

// Malformed and blank stores block work, name the file, preserve the bytes, and Retry loading reloads once nothing is in flight.
for (const name of Object.keys(base)) {
  for (const bad of ['{broken', '']) {
    app = await bootApp({files: {...base, [name]: bad}});
    assert.equal(app.el('storage-recovery').hidden, false, `${name} ${JSON.stringify(bad)}`);
    assert.match(app.el('storage-recovery-message').textContent, new RegExp(name.replace('.', '\\.')));
    assert.match(app.el('storage-recovery-message').textContent, /original file has been preserved/);
    assert.equal(app.el('generate').disabled, true);
    assert.equal(app.file(name), bad, 'bytes preserved');
    // Preference edits cannot overwrite an unreadable settings file.
    if (name === 'data/settings.json') { app.el('furigana-toggle').checked = false; app.dispatch('furigana-toggle', 'change'); assert.equal(app.file(name), bad); assert.equal(app.el('furigana-toggle').checked, true, 'control restored'); assert.equal(app.el('settings-write-error').hidden, false); assert.equal(findAll(app.el('settings-write-error'), node => node.textContent === 'Retry save').length, 0, 'an unreadable store offers no Retry save'); }
    app.dispatch('storage-retry', 'click'); assert.equal(app.control.reloads, 1, 'Retry loading reloads when no work is in flight');
  }
}

// A settings write failure restores every control, keeps the file untouched and offers a retry of the intended change.
app = await bootApp({files: base});
const before = app.file('data/settings.json');
app.failWrites('data/settings.json');
app.el('furigana-toggle').checked = false; app.dispatch('furigana-toggle', 'change');
app.el('reader-text-size').value = '27'; app.dispatch('reader-text-size', 'input'); app.dispatch('reader-text-size', 'change');
app.dispatch('player-speeds', 'click', {target: {closest: () => ({dataset: {rate: '1.5'}})}});
assert.equal(app.el('furigana-toggle').checked, true); assert.equal(app.el('reader-text-size').value, '19');
assert.equal(app.el('player-rate-value').textContent, '1×');
assert.equal(app.file('data/settings.json'), before, 'nothing was written');
const notice = app.el('settings-write-error');
assert.equal(notice.hidden, false); assert.match(textOf(notice), /Could not save data\/settings\.json/);
const retry = app.buttonWithText(notice, 'Retry save'); assert.ok(retry, 'write failures offer Retry save');
// Reloading would discard the unsaved change, so Retry loading refuses.
app.dispatch('storage-retry', 'click'); assert.equal(app.control.reloads, 0); assert.match(app.el('storage-retry-note').textContent, /Retry save/);
// Retry while the disk still fails keeps the notice and the intended change.
app.click(retry); assert.equal(notice.hidden, false); assert.equal(app.file('data/settings.json'), before);
app.failWrites('data/settings.json', false);
app.click(retry);
assert.equal(notice.hidden, true, 'the notice clears after a successful retry');
const saved = settingsFile(app);
assert.equal(saved.readingPreferences.furigana, false); assert.equal(saved.readingPreferences.fontSize, 27); assert.equal(saved.readingPreferences.speechRate, 1.5); assert.equal(saved.readingPreferences.followAlong, false, 'a retired preference stays in the file');
assert.equal(saved.readingPreferences.futurePreference, 7); assert.deepEqual(saved.futureTop, {a: 1});
assert.equal(app.el('furigana-toggle').checked, false); assert.equal(app.el('reader-text-size').value, '27'); assert.equal(app.el('player-rate-value').textContent, '1.5×');

// An unrelated settings save leaves a failed-generation recovery panel (and its focus and alert) untouched.
const checkpoint = {id: 'op-1', kind: 'create', stage: 'prose', language: 'de', config: {}, input: {topic: 'x'}, request: null, promptVersion: 'older', safeguardVersion: 'older', error: 'The AI response could not be used.', createdAt: 'then'};
app = await bootApp({files: {...base, 'data/generation-checkpoints.json': JSON.stringify([checkpoint])}});
const panel = app.el('checkpoint-recovery-create'), rendered = [...panel.children];
assert.equal(panel.hidden, false); assert.ok(rendered.length > 0);
const unchanged = () => panel.children.length === rendered.length && panel.children.every((child, index) => child === rendered[index]);
app.el('furigana-toggle').checked = false; app.dispatch('furigana-toggle', 'change'); assert.ok(unchanged(), 'successful unrelated save rebuilt the recovery panel');
app.failWrites('data/settings.json'); app.el('furigana-toggle').checked = true; app.dispatch('furigana-toggle', 'change'); assert.ok(unchanged(), 'failed unrelated save rebuilt the recovery panel');
assert.equal(app.file('data/generation-checkpoints.json'), JSON.stringify([checkpoint]), 'the checkpoint was not rewritten');

// Unknown and legacy nested settings survive ordinary saves; deliberate Stop learning / Add still apply.
const longProfile = 'y'.repeat(900);
const future = {futureTop: {a: 1}, targetLanguages: {de: 'enabled', pt: 'enabled'}, standardizedLevels: {de: 'A1', pt: 'B1', ja: 'N0'}, languageOrder: ['pt', 'de', 'en', 'ja', 'ru', 'es-CL', 'fr', 'xx'], learnerProfiles: {pt: 'future', de: longProfile}, languageExpectations: {pt: 'tu', de: 'Austrian'}, readingPreferences: {fontSize: 14, futurePreference: 7}};
app = await bootApp({files: {...base, 'data/settings.json': JSON.stringify(future)}});
app.el('furigana-toggle').checked = false; app.dispatch('furigana-toggle', 'change');
let result = settingsFile(app);
assert.deepEqual(result.futureTop, {a: 1}); assert.deepEqual(result.targetLanguages, {de: 'enabled', pt: 'enabled'});
assert.deepEqual(result.standardizedLevels, future.standardizedLevels); assert.equal(result.learnerProfiles.de, longProfile); assert.equal(result.learnerProfiles.pt, 'future');
assert.equal(result.languageExpectations.pt, 'tu'); assert.equal(result.languageOrder[0], 'pt'); assert.equal(result.languageOrder.at(-1), 'xx');
assert.equal(result.readingPreferences.fontSize, 14); assert.equal(result.readingPreferences.futurePreference, 7); assert.equal(result.readingPreferences.furigana, false);
const stop = findAll(app.el('target-language-options'), node => node.className === 'language-remove')[0];
assert.ok(stop, 'Stop learning is rendered for the enabled language'); app.click(stop);
result = settingsFile(app);
assert.deepEqual(result.targetLanguages, {pt: 'enabled'}, 'the removed known language is gone and the future one remains');
assert.equal(result.standardizedLevels.ja, 'N0'); assert.equal(result.languageExpectations.pt, 'tu');
const add = findAll(app.el('target-language-add'), node => node.className === 'language-add').find(node => node.dataset.code === 'ru');
assert.ok(add, 'Add is offered for a remaining language');
app.failWrites('data/settings.json'); app.click(add);
assert.deepEqual(settingsFile(app).targetLanguages, {pt: 'enabled'}, 'a failed Add is not written');
assert.ok(findAll(app.el('target-language-add'), node => node.className === 'language-add').some(node => node.dataset.code === 'ru'), 'a failed Add is rolled back in the list');
assert.equal(app.el('settings-write-error').hidden, false);
app.failWrites('data/settings.json', false); app.click(app.buttonWithText(app.el('settings-write-error'), 'Retry save'));
assert.equal(settingsFile(app).targetLanguages.ru, 'enabled', 'Retry repeats the Add'); assert.equal(settingsFile(app).targetLanguages.pt, 'enabled');
// Stopping a language with reading data asks first; the data goes only when ticked, and only that language's.
{
  const item = word => ({kind: 'note', word, meaning: 'm', counts: {note: 1}, days: ['2026-10-01'], first: '2026-10-01', last: '2026-10-01', contexts: []});
  const files = {...base, 'data/settings.json': JSON.stringify({targetLanguages: {de: 'enabled', ru: 'enabled'}, languageOrder: ['de', 'ru', 'en', 'ja', 'es-CL', 'fr']}),
    'data/learning-signals.json': JSON.stringify({version: 1, languages: {de: {items: {haus: item('Haus')}}, ru: {items: {дом: item('дом')}}}}),
    'data/usage.json': JSON.stringify({version: 1, days: {'2026-10-01': {app: 90000, languages: {de: {reading: 60000}, ru: {reading: 30000}}}}})};
  const open = async () => {
    const app = await bootApp({files}), read = name => JSON.parse(app.file(`data/${name}.json`));
    app.click(findAll(app.el('target-language-options'), node => node.className === 'language-remove')[0]);
    return {app, read, dialog: app.el('stop-learning-dialog'), tick: () => { app.el('stop-learning-erase').checked = true; app.dispatch('stop-learning-erase', 'change'); }};
  };
  let h = await open();
  assert.equal(h.dialog.open, true); assert.match(h.app.el('stop-learning-title').textContent, /German/);
  assert.equal(h.app.el('stop-learning-erase').checked, false); assert.match(h.app.el('stop-learning-data').textContent, /hidden and comes back/);
  app = h.app; app.dispatch('stop-learning-cancel', 'click');
  assert.equal(h.dialog.open, false); assert.equal(h.read('settings').targetLanguages.de, 'enabled');
  h = await open(); h.app.dispatch('stop-learning-confirm', 'click');
  assert.deepEqual(h.read('settings').targetLanguages, {ru: 'enabled'}); assert.ok(h.read('learning-signals').languages.de, 'kept unless ticked'); assert.ok(h.read('usage').days['2026-10-01'].languages.de);
  h = await open(); h.tick(); assert.equal(h.app.el('stop-learning-confirm').textContent, 'Stop and delete data'); assert.match(h.app.el('stop-learning-data').textContent, /can’t be undone/);
  h.app.failWrites('data/usage.json'); h.app.dispatch('stop-learning-confirm', 'click');
  assert.equal(h.dialog.open, true); assert.match(h.app.el('stop-learning-error').textContent, /still learning German/); assert.equal(h.read('settings').targetLanguages.de, 'enabled');
  h.app.failWrites('data/usage.json', false); h.app.dispatch('stop-learning-confirm', 'click');
  assert.equal(h.dialog.open, false); assert.deepEqual(h.read('settings').targetLanguages, {ru: 'enabled'});
  assert.deepEqual(Object.keys(h.read('learning-signals').languages), ['ru']); assert.deepEqual(h.read('usage').days['2026-10-01'], {app: 90000, reading: 60000, languages: {ru: {reading: 30000}}});
  h.app.click(findAll(h.app.el('target-language-add'), node => node.className === 'language-add').find(node => node.dataset.code === 'de'));
  assert.equal(h.read('settings').targetLanguages.de, 'enabled'); assert.equal(h.read('learning-signals').languages.de, undefined, 'added again after deletion, it starts afresh');
}
// Host failures render through the real app: accurate wording, the code in Technical details, and an explicit Retry (nothing resumes by itself).
{
  const {failureInfo} = await import('../js/generation/generation-errors.js'), {SAFEGUARD_VERSION} = await import('../js/generation/learning-validation.js');
  const {PROMPT_VERSION: promptVersion} = await import('../js/generation/prompts.js');
  const cases = {
    background_service: ['Android could not start background work (ForegroundServiceStartNotAllowedException).', /Android could not keep background work running\. Steps that finished earlier are saved\./],
    session_idle: ['The background session was released after a period without a running request.', /after a pause without a running step/],
    session_timeout: ['Background work stopped at a time limit.', /stopped at a time limit\. A step in progress was stopped\./],
    session_cancelled: ['Background work was cancelled.', /The request was canceled\./],
    not_found: ['Request not found.', /no longer available\. Earlier steps remain saved; Retry runs the unfinished step again\./],
    background_paused: ['This step did not start because LingoMage was in the background.', /LingoMage was in the background when the next step was due, so it did not start\./],
    response_too_large: ['The answer text exceeds the device limit.', /The answer text exceeds the device limit\./],
    incomplete: ['The model ended early: max_output_tokens.', /The model ended early: max_output_tokens\./],
    timeout: ['No streamed data arrived for 45 seconds.', /No streamed data arrived for 45 seconds\./],
  };
  for (const [code, [message, wording]] of Object.entries(cases)) {
    const failure = failureInfo(Object.assign(new Error(message), {code}), 'plan', 'wait');
    const op = {id: 'op-bg', kind: 'create', stage: 'plan', language: 'de', config: {}, input: {topic: 'x'}, request: null, promptVersion, safeguardVersion: SAFEGUARD_VERSION, error: failure.message, failure, createdAt: 'then'};
    const booted = await bootApp({files: {...base, 'data/generation-checkpoints.json': JSON.stringify([op])}});
    const box = booted.el('checkpoint-recovery-create'), text = textOf(box);
    assert.equal(box.hidden, false, code); assert.match(text, wording, code);
    assert.match(text, new RegExp(`Code: ${code}`), `${code}: technical details name the code`);
    assert.ok(booted.buttonWithText(box, 'Retry'), `${code}: explicit Retry`);
    assert.equal(booted.file('data/generation-checkpoints.json'), JSON.stringify([op]), `${code}: loading the panel changed nothing and started nothing`);
  }
}
console.log('PASS app start-up and settings wiring: store states, Retry loading guard, rollback of every reader control, retry of the intended change, stable recovery panels, nested settings preservation');
process.exit(0);

// The chapter record follows the stories at start-up and on every save, and never makes a save fail.
{
  const story = id => ({id, language: 'de', title: id, story: 'Eins.', glossary: [], createdAt: '2026-12-01T12:00:00.000Z'});
  app = await bootApp({files: {...base, 'data/stories.json': JSON.stringify([story('s1'), story('s2')])}});
  assert.deepEqual(Object.keys(JSON.parse(app.file('data/learning-signals.json')).languages.de.chapters), ['s1/chapter-s1', 's2/chapter-s2']);
  app.failWrites('data/learning-signals.json');
  app.click(app.buttonWithText(app.el('library-list'), 'Delete'));
  app.click(app.el('confirm-delete-stories'));
  assert.equal(JSON.parse(app.file('data/stories.json')).length, 1, 'the story is deleted although the record could not be written');
}
