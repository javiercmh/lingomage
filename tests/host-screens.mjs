import assert from 'node:assert/strict';
import { loadFactory, stubDom } from './support/factory-harness.mjs';

// App² level 14: LingoMage draws the key form, the update review and its own permissions; App² only verifies,
// downloads, installs and stores. These run the real factories on a stub DOM.
const dom = stubDom();
globalThis.document = dom.document;
const windowListeners = {};
globalThis.window = {
  addEventListener(type, fn) { (windowListeners[type] ||= []).push(fn); },
  removeEventListener(type, fn) { windowListeners[type] = (windowListeners[type] || []).filter(item => item !== fn); },
  matchMedia: () => ({ matches: false }), innerWidth: 360, innerHeight: 800,
};
const createElement = dom.document.createElement;
dom.document.createElement = tag => Object.assign(createElement(tag), {
  prepend(...nodes) { this.children.unshift(...nodes); },
  replaceWith(node) { this.replacedWith = node; },
});
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const walk = (node, found = []) => { if (node && typeof node === 'object') { found.push(node); (node.children || []).forEach(child => walk(child, found)); } return found; };
const find = (root, test) => walk(root).find(test);
const byText = (root, text) => find(root, node => node.textContent === text);
const byClass = (root, name) => find(root, node => node.className?.split?.(' ').includes(name));
const { t } = await import('../js/core/i18n.js');

// --- Key form ---------------------------------------------------------------------------------------------------
{
  const createKeySheet = await loadFactory('js/screens/key-sheet.js', 'createKeySheet');
  const saved = [], toasts = [], replies = [];
  const ai = { services: { saveKey: async (id, fields) => { saved.push({ id, fields }); const reply = replies.shift(); if (reply?.code) throw Object.assign(new Error('x'), reply); return { providerId: id }; } } };
  let onSaved = 0;
  const sheet = createKeySheet({ ai, t, toast: message => toasts.push(message), onSaved: () => { onSaved++; } });
  const gemini = { id: 'gemini', name: 'Gemini', kind: 'gemini', connected: false, keyUrl: 'https://aistudio.google.com/apikey' };
  sheet.open(gemini);
  const root = sheet.root;
  assert.equal(root.open, true, 'LingoMage opens its own key form');
  assert.equal(byText(root, 'Connect Gemini')?.tagName, 'H2');
  const link = byClass(root, 'key-link');
  assert.equal(link.href, gemini.keyUrl, 'the key page opens as a plain link');
  const form = find(root, node => node.tagName === 'FORM');
  const key = find(root, node => node.id === 'key-value');
  assert.equal(key.type, 'password', 'the key is hidden while typed');
  await byClass(root, 'key-reveal').dispatch('click');
  assert.equal(key.type, 'text');
  const error = byClass(root, 'form-error');

  await form.dispatch('submit');
  assert.equal(saved.length, 0, 'an empty key is caught before anything is sent');
  assert.equal(error.textContent, 'Enter the API key.');

  key.value = '  bad-key ';
  replies.push({ code: 'authentication' });
  await form.dispatch('submit');
  assert.deepEqual(saved.at(-1), { id: 'gemini', fields: { key: 'bad-key', url: undefined, name: undefined } });
  assert.equal(error.hidden, false);
  assert.equal(error.textContent, 'Gemini didn’t accept this key. Check it and try again.', 'host codes become LingoMage messages');
  assert.equal(root.open, true);
  assert.equal(byText(root, 'Check and save')?.disabled, false, 'the button is usable again after a refusal');

  key.value = 'good-key';
  await form.dispatch('submit');
  assert.equal(root.open, false, 'a saved key closes the form');
  assert.equal(key.value, '', 'LingoMage forgets the key once App² has it');
  assert.deepEqual(toasts, ['Gemini connected']);
  assert.equal(onSaved, 1);

  sheet.open({ id: 'custom:new', kind: 'custom', name: '' });
  const customForm = find(sheet.root, node => node.tagName === 'FORM');
  assert.ok(byText(sheet.root, 'Custom endpoint'), 'a new endpoint has its own title');
  find(sheet.root, node => node.id === 'key-value').value = 'k';
  await customForm.dispatch('submit');
  assert.equal(byClass(sheet.root, 'form-error').textContent, 'Enter the server address, ending in /v1.');
  find(sheet.root, node => node.id === 'key-url').value = 'https://example.com/v1';
  find(sheet.root, node => node.id === 'key-name').value = 'Lab';
  replies.push({ code: 'too_many' });
  await customForm.dispatch('submit');
  assert.deepEqual(saved.at(-1), { id: 'custom:new', fields: { key: 'k', url: 'https://example.com/v1', name: 'Lab' } });
  assert.equal(byClass(sheet.root, 'form-error').textContent, 'No more custom endpoints can be added.');
}

// --- Update review ----------------------------------------------------------------------------------------------
{
  const createUpdateSheet = await loadFactory('js/screens/update-sheet.js', 'createUpdateSheet');
  const calls = [], toasts = [];
  const session = new Map();
  const storage = { getItem: key => session.get(key) ?? null, setItem: (key, value) => session.set(key, value), removeItem: key => session.delete(key) };
  const available = {
    status: 'available', token: 'tok-1', version: '2.1.0', installedVersion: '2.0.0', direction: 'newer', goesBack: false,
    source: { owner: 'owner', repository: 'lingomage', branch: 'main' }, releaseNotes: [{ version: '2.1.0', lines: ['Faster stories'] }],
    files: { added: ['a.js'], changed: ['b.js'], removed: [] }, editedFiles: [], permissions: [], autoCheck: true,
  };
  let review = () => Promise.resolve(available), install = () => Promise.resolve({ updated: true, version: '2.1.0' });
  let host = { available: false, installed: '1.40.0' };
  const updates = {
    review: () => { calls.push('review'); return review(); },
    hostReview: () => { calls.push('hostReview'); return Promise.resolve(host); },
    install: token => { calls.push(`install:${token}`); return install(); },
    installHost: () => { calls.push('installHost'); return Promise.resolve({ installing: true }); },
    result: () => { calls.push('result'); return Promise.resolve({ error: { code: 'install_failed', message: 'x' } }); },
  };
  let blocked = '';
  const sheet = createUpdateSheet({ updates, storage, blockedReason: () => blocked, toast: (message, options) => toasts.push([message, !!options?.error]) });
  sheet.open();
  await settle();
  const root = dom.document.body.children.find(node => node.id === 'update-dialog');
  assert.equal(root.open, true, 'LingoMage draws the review');
  assert.ok(byText(root, 'LingoMage v2.1.0'));
  assert.ok(byText(root, 'Installed: v2.0.0'));
  assert.ok(byText(root, 'Faster stories'), 'the publisher’s release notes are shown');
  assert.ok(byText(root, 'From owner/lingomage · main · Changed files: 2'));
  const installButton = byText(root, 'Install update');
  assert.ok(installButton);

  blocked = 'saving';
  await installButton.dispatch('click');
  assert.ok(!calls.includes('install:tok-1'), 'unsaved work holds the install back');
  blocked = '';

  install = () => Promise.reject(Object.assign(new Error('x'), { code: 'ai_active' }));
  await installButton.dispatch('click');
  await settle();
  assert.ok(calls.includes('install:tok-1'));
  assert.ok(byText(root, 'Wait until the AI request in progress finishes, then try again.'));
  assert.equal(session.has('lingomage:update-pending'), false, 'a refused install leaves no mark');

  // The page usually reloads before install() answers; the mark lets the next load ask for the outcome.
  install = () => new Promise(() => {});
  installButton.dispatch('click');
  await settle();
  assert.equal(session.get('lingomage:update-pending'), '1');
  const listeners = windowListeners['app2:update-progress'];
  assert.equal(listeners.length, 1, 'progress events are followed while installing');

  await sheet.reportInstall();
  assert.deepEqual(toasts.at(-1), ['The update couldn’t be installed. LingoMage kept the version you have.', true]);
  assert.equal(session.has('lingomage:update-pending'), false, 'the outcome is reported once');
  await sheet.reportInstall();
  assert.equal(calls.filter(call => call === 'result').length, 1);

  // Risky updates warn and ask to install anyway; App²’s own update follows below.
  review = () => Promise.resolve({ ...available, direction: 'older', goesBack: true, identityChange: { sourceFrom: 'a/b', sourceTo: 'c/d' } });
  host = { available: true, version: '1.41.0', installed: '1.40.0', notes: [{ heading: false, text: 'Bug fixes' }] };
  const second = createUpdateSheet({ updates, storage, blockedReason: () => '', toast: () => {} });
  second.open();
  await settle();
  const roots = dom.document.body.children.filter(node => node.id === 'update-dialog');
  const risky = roots.at(-1);
  assert.ok(byText(risky, 'Install anyway'));
  assert.ok(byText(risky, 'Source: a/b → c/d'));
  assert.ok(byText(risky, 'App² v1.41.0'));
  assert.ok(byText(risky, 'Bug fixes'));
  await byText(risky, 'Update App²').dispatch('click');
  await settle();
  assert.ok(calls.includes('installHost'), 'App²’s update downloads and hands over to Android’s installer');

  review = () => Promise.reject(Object.assign(new Error('x'), { code: 'offline' }));
  host = { available: false };
  const third = createUpdateSheet({ updates, storage, blockedReason: () => '', toast: () => {} });
  third.open();
  await settle();
  const offline = dom.document.body.children.filter(node => node.id === 'update-dialog').at(-1);
  assert.ok(byText(offline, 'Couldn’t reach the update server. Check your connection.'));
  assert.ok(byText(offline, 'Check again'));
}

// --- Permissions LingoMage sets itself ---------------------------------------------------------------------------
{
  const createHostPermissions = await loadFactory('js/host-permissions.js', 'createHostPermissions');
  const sets = [];
  let state = { network: false, ai: false, notifications: false, androidNotifications: true };
  const permissions = {
    state: async () => ({ ...state }),
    set: async (capability, allowed) => { sets.push([capability, allowed]); state = { ...state, [capability]: allowed }; return { ...state, reload: false }; },
  };
  const older = createHostPermissions({ permissions });
  assert.equal(await older.init({ permissions: true }), false, 'hosts without selfPermissions keep their own prompts');
  assert.equal(older.allowed('ai'), true, 'there App² decides');
  assert.equal(await older.set('ai', true), false);
  assert.deepEqual(sets, []);

  const own = createHostPermissions({ permissions });
  assert.equal(await own.init({ selfPermissions: true }), true);
  assert.deepEqual(sets, [['ai', false]], 'the first call claims consent without changing the answer');
  assert.equal(own.allowed('ai'), false);
  await own.set('ai', true);
  assert.equal(own.allowed('ai'), true);
  assert.equal(createHostPermissions({ permissions: null }).active, false);
}
console.log('PASS host screens: LingoMage’s key form, update review and permissions call App² without App² screens');
