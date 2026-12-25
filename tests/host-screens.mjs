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
dom.document.createElementNS = (_, tag) => dom.document.createElement(tag);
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
  // A saved endpoint can be renamed without typing its key; a new address needs it.
  replies.length = 0;
  sheet.open({ id: 'custom-1', kind: 'custom', name: 'Lab', url: 'https://example.com/v1', connected: true });
  const editForm = find(sheet.root, node => node.tagName === 'FORM');
  const before = saved.length;
  find(sheet.root, node => node.id === 'key-name').value = 'Lab 2';
  await editForm.dispatch('submit');
  assert.deepEqual(saved.at(-1), { id: 'custom-1', fields: { key: '', url: 'https://example.com/v1', name: 'Lab 2' } });
  sheet.open({ id: 'custom-1', kind: 'custom', name: 'Lab', url: 'https://example.com/v1', connected: true });
  find(sheet.root, node => node.id === 'key-url').value = 'https://other.example/v1';
  await find(sheet.root, node => node.tagName === 'FORM').dispatch('submit');
  assert.equal(saved.length, before + 1);
  assert.equal(byClass(sheet.root, 'form-error').textContent, 'Enter the API key.');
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
  let reloads = 0;
  const reload = () => { reloads++; };
  const sheet = createUpdateSheet({ updates, storage, reload, blockedReason: () => blocked, toast: (message, options) => toasts.push([message, !!options?.error]) });
  sheet.open();
  await settle();
  const root = dom.document.body.children.find(node => node.id === 'update-dialog');
  assert.equal(root.open, true, 'LingoMage draws the review');
  assert.ok(byText(root, 'LingoMage 2.1.0'));
  assert.ok(byText(root, '1 update ready'));
  assert.ok(byText(root, 'Version 2.0.0 · checked just now'));
  assert.ok(byText(root, 'Faster stories'), 'the publisher’s release notes are shown');
  assert.ok(byText(root, 'From owner/lingomage · main · Changed files: 2'));
  const installButton = byText(root, 'Update');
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

  const latest = () => dom.document.body.children.filter(node => node.id === 'update-dialog').at(-1);
  const boxes = node => walk(node).filter(item => item.type === 'checkbox');
  const open = async () => {
    const next = createUpdateSheet({ updates, storage, reload, blockedReason: () => '', toast: (message, options) => toasts.push([message, !!options?.error]) });
    next.open();
    await settle();
    return latest();
  };

  // Risky updates warn and ask to install anyway; the app’s own update is a second row.
  review = () => Promise.resolve({ ...available, direction: 'older', goesBack: true, identityChange: { sourceFrom: 'a/b', sourceTo: 'c/d' } });
  host = { available: true, version: '1.41.0', installed: '1.40.0', size: 6 * 1024 * 1024, notes: [{ heading: false, text: 'Bug fixes' }] };
  const risky = await open();
  assert.ok(byText(risky, '2 updates ready'));
  assert.ok(byText(risky, 'Install anyway'));
  assert.ok(byText(risky, 'Source: a/b → c/d'));
  assert.ok(byText(risky, 'App² 1.41.0'));
  assert.ok(byText(risky, 'App² 1.41.0 is available. This update may rely on it, so update App² first.'));
  assert.ok(byText(risky, '6 MB · installed by Android'));
  assert.ok(byText(risky, 'Bug fixes'));
  boxes(risky)[0].checked = false;
  await boxes(risky)[0].dispatch('change');
  const appOnly = byText(risky, 'Update');
  assert.ok(appOnly, 'without the files there is nothing risky to confirm');
  calls.length = 0;
  await appOnly.dispatch('click');
  await settle();
  assert.deepEqual(calls, ['installHost'], 'App²’s update downloads and hands over to Android’s installer');
  boxes(risky)[1].checked = false;
  await boxes(risky)[1].dispatch('change');
  assert.equal(appOnly.disabled, true, 'nothing checked, nothing to update');

  // Both checked: the files, a reload, then the app. The old page never starts the app download itself.
  review = () => Promise.resolve(available);
  host = { available: true, name: 'LingoMage', version: '2.1.0', installed: '2.0.0' };
  install = () => Promise.resolve({ updated: true, version: '2.1.0' });
  const both = await open();
  assert.ok(byText(both, 'App 2.1.0'), 'a standalone app calls its own package the app');
  assert.equal(byClass(both, 'update-warning'), undefined, 'a standalone app has no App² to update first');
  calls.length = 0;
  reloads = 0;
  await byText(both, 'Update').dispatch('click');
  await settle();
  assert.deepEqual(calls, ['install:tok-1']);
  assert.equal(reloads, 1, 'a standalone host does not reload the page by itself');
  assert.equal(session.get('lingomage:update-pending'), 'both');

  updates.result = () => { calls.push('result'); return Promise.resolve({ updated: true, version: '2.1.0' }); };
  review = () => Promise.resolve({ status: 'up_to_date', version: '2.1.0' });
  const nextLoad = () => createUpdateSheet({ updates, storage, reload, blockedReason: () => '', toast: message => toasts.push([message, false]) });
  calls.length = 0;
  await nextLoad().reportInstall();
  await settle();
  assert.equal(calls.filter(call => call === 'installHost').length, 1);
  assert.equal(session.has('lingomage:update-pending'), false, 'a second reload does not download again');

  session.set('lingomage:update-pending', 'both');
  updates.result = () => Promise.resolve({ none: true });
  calls.length = 0;
  await nextLoad().reportInstall();
  assert.deepEqual(calls, [], 'without a finished file update nothing is resumed');

  // A failed app check is not “up to date”.
  const hostReview = updates.hostReview;
  updates.hostReview = () => Promise.reject(Object.assign(new Error('x'), { code: 'rate_limited' }));
  const unchecked = await open();
  assert.ok(byText(unchecked, 'GitHub is limiting update checks right now. Try again later.'));
  assert.equal(byText(unchecked, '✓ Up to date'), undefined);
  assert.equal(byText(unchecked, 'Version 2.1.0 · checked just now'), undefined);
  updates.hostReview = hostReview;

  host = { available: false };
  const current = await open();
  assert.ok(byText(current, '✓ Up to date'));
  assert.ok(byText(current, 'Done'));

  assert.equal(boxes(current).length, 0, 'a host that reports no setting offers none');

  // Nothing to install: the automatic check can be changed here, and a refused change is undone.
  const saved = [];
  updates.status = () => Promise.resolve({ version: '2.1.0', autoCheck: false });
  updates.setAutoCheck = async enabled => { saved.push(enabled); };
  const settable = await open();
  const [auto] = boxes(settable);
  assert.ok(byText(settable, 'Check for updates automatically'));
  assert.equal(auto.checked, false);
  auto.checked = true;
  await auto.dispatch('change');
  assert.deepEqual(saved, [true]);
  updates.setAutoCheck = () => Promise.reject(new Error('x'));
  auto.checked = false;
  await auto.dispatch('change');
  assert.equal(auto.checked, true);
  assert.deepEqual(toasts.at(-1), ['Couldn’t change this setting. Try again.', true]);
  delete updates.status;
  delete updates.setAutoCheck;

  review = () => Promise.reject(Object.assign(new Error('x'), { code: 'offline' }));
  const offline = await open();
  assert.ok(byText(offline, 'Couldn’t reach the update server. Check your connection.'));
  assert.equal(byText(offline, '✓ Up to date'), undefined);

  // The banner: once per set of versions, "Later" remembered.
  const createUpdateBanner = await loadFactory('js/screens/update-sheet.js', 'createUpdateBanner');
  const stored = new Map();
  let reviews = 0;
  const banners = () => dom.document.body.children.filter(node => node.className === 'update-banner' && !node.removed);
  const append = dom.document.body.append.bind(dom.document.body);
  dom.document.body.append = node => { node.remove = () => { node.removed = true; }; append(node); };
  const make = () => createUpdateBanner({ updates, onReview: () => { reviews++; }, storage: { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) } });
  const first = make();
  await first.show({});
  assert.equal(banners().length, 0);
  await first.show({ availableVersion: '2.1.0' });
  await first.show({ availableVersion: '2.1.0' });
  assert.equal(banners().length, 1);
  assert.ok(byText(banners()[0], 'Update available for LingoMage'));
  await byText(banners()[0], 'Review').dispatch('click');
  assert.equal(reviews, 1);
  await first.show({ availableVersion: '2.2.0' });
  assert.equal(banners().length, 0, 'silent until the next load once the sheet was opened');
  const next = make();
  await next.show({ availableVersion: '2.1.0' });
  await byText(banners()[0], 'Later').dispatch('click');
  await make().show({ availableVersion: '2.1.0' });
  assert.equal(banners().length, 0, '“Later” is remembered');
  host = { available: true, version: '1.41.0' };
  const opened = make();
  opened.silence();
  await opened.show({ hostAvailableVersion: '1.41.0' });
  assert.equal(banners().length, 0, 'opening the sheet from Settings silences it too');
  await make().show({ hostAvailableVersion: '1.41.0' });
  assert.ok(byText(banners()[0], 'Update available for App²'));
}

// --- A file update that needs the newer App² first ----------------------------------------------------------------
{
  const createUpdateSheet = await loadFactory('js/screens/update-sheet.js', 'createUpdateSheet');
  const calls = [];
  const memory = () => {
    const map = new Map();
    return { map, getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key) };
  };
  const storage = memory(), lasting = memory();
  const needsHost = () => Promise.reject(Object.assign(new Error('x'), { code: 'needs_host' }));
  const available = { status: 'available', token: 'tok-9', version: '3.0.0', installedVersion: '2.0.0', source: {}, releaseNotes: [], files: { added: [], changed: [], removed: [] }, editedFiles: [] };
  let review = needsHost, host = { available: true, version: '2.0.0', installed: '1.0.0', size: 1024 * 1024, notes: [] };
  const updates = {
    review: () => { calls.push('review'); return review(); },
    hostReview: () => Promise.resolve(host),
    install: token => { calls.push(`install:${token}`); return Promise.resolve({ updated: true, version: '3.0.0' }); },
    installHost: () => { calls.push('installHost'); return Promise.resolve({ installing: true }); },
    result: () => Promise.resolve({ none: true }),
  };
  const next = () => createUpdateSheet({ updates, storage, lasting, reload: () => {}, toast: () => {} });
  const dialogs = () => dom.document.body.children.filter(node => node.id === 'update-dialog');

  const sheet = next();
  sheet.open();
  await settle();
  await byText(dialogs().at(-1), 'Update').dispatch('click');
  await settle();
  assert.ok(calls.includes('installHost'));
  assert.equal(lasting.map.has('lingomage:update-after-app'), true, 'the files are remembered across App²’s restart');

  // The installer was cancelled: the next start stays quiet and keeps waiting.
  let shown = dialogs().length;
  await next().reportInstall();
  assert.equal(dialogs().length, shown);
  assert.equal(lasting.map.has('lingomage:update-after-app'), true);

  review = () => Promise.resolve(available);
  host = { available: false, installed: '2.0.0' };
  calls.length = 0;
  await next().reportInstall();
  await settle();
  assert.ok(calls.includes('install:tok-9'), 'once App² is new enough the files follow');
  assert.equal(lasting.map.has('lingomage:update-after-app'), false);

  storage.map.clear(); // the reload after that install consumes its mark

  // The app half survives being closed during its download, and is not repeated once the installer opened.
  storage.setItem('lingomage:update-pending', 'app');
  host = { available: true, version: '2.0.0', installed: '1.0.0', size: 1024 * 1024, notes: [] };
  review = () => Promise.resolve({ status: 'up_to_date', version: '3.0.0' });
  calls.length = 0;
  await next().reportInstall();
  await settle();
  assert.deepEqual(calls.filter(call => call === 'installHost'), ['installHost']);
  await next().reportInstall();
  await settle();
  assert.equal(calls.filter(call => call === 'installHost').length, 1);
  assert.equal(storage.map.has('lingomage:update-tries'), false, 'a finished resume does not use up the next one');
  storage.map.clear();
  // Files then app, where the app restarted before the outcome was read: the installed version tells.
  storage.setItem('lingomage:update-pending', 'both');
  storage.setItem('lingomage:update-target', '3.0.0');
  updates.status = () => Promise.resolve({ version: '3.0.0' });
  calls.length = 0;
  await next().reportInstall();
  await settle();
  assert.ok(calls.includes('installHost'));
  delete updates.status;
  storage.map.clear();
  // Files that would replace your own edits are shown, not installed.
  lasting.setItem('lingomage:update-after-app', '1');
  review = () => Promise.resolve({ ...available, editedFiles: ['js/app.js'] });
  calls.length = 0;
  shown = dialogs().length;
  await next().reportInstall();
  await settle();
  assert.equal(dialogs().length, shown + 1);
  assert.ok(!calls.some(call => call.startsWith('install')));
}

console.log('PASS host screens: key form and update review');
