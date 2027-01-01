import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootApp } from './support/app-harness.mjs';

const hostCalls = [];
const updateCalls = [];
const app2Status = {
  providers: [
    { id: 'chatgpt', name: 'ChatGPT', connected: true, enabled: false },
    { id: 'gemini', name: 'Gemini', connected: true, enabled: true },
    { id: 'claude', name: 'Claude', connected: false, enabled: false },
    { id: 'custom:dfki', name: 'DFKI Server', connected: true, enabled: true },
    { id: 'custom:new', name: 'Custom endpoint', connected: false, enabled: false, canAdd: true }
  ],
  active: 'gemini',
  notifications: true,
  backup: true,
  permissions: true
};
const updateStatus = {
  supported: true,
  version: '2.0.0',
  availableVersion: '2.1.0',
  hostAvailableVersion: null,
  autoCheck: true,
  linked: true,
  source: 'test/lingomage (dev)'
};
const hostSettings = {
  postMessage(message) {
    const { id, action, options } = JSON.parse(message);
    hostCalls.push({ action, options });
    const value = action === 'status' ? app2Status : true;
    this.onmessage({ data: JSON.stringify({ id, value }) });
  }
};
const hostUpdates = {
  postMessage(message) {
    const { id, action } = JSON.parse(message);
    updateCalls.push(action);
    if (action === 'status') {
      this.onmessage({ data: JSON.stringify({ id, value: updateStatus }) });
    } else if (action === 'open') {
      this.onmessage({ data: JSON.stringify({ id, opened: true }) });
    }
  }
};

const app2 = await bootApp({
  hostSettings,
  hostUpdates,
  files: {
    'data/stories.json': '[]',
    'data/settings.json': JSON.stringify({ theme: 'light' }),
    'data/generation-checkpoints.json': '[]'
  }
});

const rows = container => container.children.map(row => row.children[1].children.map(label => label.textContent));

app2.dispatch('open-settings', 'click');
await Promise.resolve();
await Promise.resolve();

assert.equal(app2.el('services-summary').textContent, 'Gemini, DFKI Server · available to apps');
assert.deepEqual(rows(app2.el('service-list')), [
  ['ChatGPT', 'Hidden'],
  ['Gemini', 'Active'],
  ['DFKI Server', 'Connected']
]);
assert.deepEqual(rows(app2.el('available-services')), [
  ['Claude', 'Connect with a Claude API key'],
  ['Custom endpoint', 'Use your own compatible server']
]);

assert.equal(app2.el('host-backup').hidden, false, 'App² exposes Backup & restore directly');
app2.dispatch('host-backup', 'click');
assert.equal(hostCalls.findLast(call => call.action === 'backup')?.action, 'backup');
assert.ok(!readFileSync(new URL('../index.html', import.meta.url), 'utf8').includes('id="host-permissions"'), 'Generic grants stay in the host library');
assert.ok(!hostCalls.some(call => call.action === 'permissions'));
assert.equal(app2.el('settings-ai-link-summary').textContent, 'Gemini, DFKI Server · available to apps');

assert.equal(app2.el('host-updates').hidden, false, 'App² shows App updates section');
assert.equal(app2.el('host-updates-label').textContent, 'LingoMage update available');
assert.equal(app2.el('host-updates-detail').textContent, 'v2.1.0');
assert.equal(app2.el('settings-updates-link-summary').textContent, 'Current version: v2.0.0 · LingoMage v2.1.0 available');
assert.ok(app2.el('settings-updates-link-summary').classList.contains('is-update'));

app2.dispatch('host-updates-open', 'click');
await Promise.resolve();
assert.ok(updateCalls.includes('open'));

updateStatus.availableVersion = null;
updateStatus.hostAvailableVersion = '1.17.0';
window.dispatchEvent(new Event('app2:updates'));
await new Promise(resolve => setTimeout(resolve, 0));
assert.equal(app2.el('host-updates-label').textContent, 'App² update available');
assert.equal(app2.el('host-updates-detail').textContent, 'v1.17.0');
assert.equal(app2.el('settings-updates-link-summary').textContent, 'Current version: v2.0.0 · App² v1.17.0 available');

updateStatus.hostAvailableVersion = null;
window.dispatchEvent(new Event('app2:updates'));
await new Promise(resolve => setTimeout(resolve, 0));
assert.equal(app2.el('host-updates-label').textContent, 'Check for updates');
assert.equal(app2.el('host-updates-detail').textContent, 'v2.0.0');
assert.equal(app2.el('settings-updates-link-summary').textContent, 'Current version: v2.0.0');
assert.equal(app2.el('settings-updates-link-summary').classList.contains('is-update'), false);

app2Status.providers = [
  { id: 'claude', name: 'Claude', connected: false, enabled: false }
];
window.app2SettingsRequested = true;
window.dispatchEvent(new Event('app2:open-settings'));
await new Promise(resolve => setTimeout(resolve, 0));
assert.equal(app2.el('services-summary').textContent, 'No services added');
assert.equal(app2.el('service-picker-dialog').open, true, 'app2:open-settings opens the service picker when none are added');
assert.equal(window.app2SettingsRequested, false, 'app2:open-settings clears the boot flag');
assert.equal(window.app2OpenSettingsRequested, false, 'the host flag for a cold start is cleared too');

const create = app2.el('view-create');
app2.el('view-settings').classList.remove('active');
create.classList.add('active');
window.scrollY = 0;
const checkbox = app2.el('pull-to-check-updates');
const openCount = () => updateCalls.filter(action => action === 'open').length;
const touch = (type, y) => app2.dispatch('view-create', type, {
  target: { closest: () => null }, cancelable: true, touches: [{ clientX: 100, clientY: y }]
});
const pull = (distance, end = 'touchend') => {
  touch('touchstart', 100);
  touch('touchmove', 100 + distance);
  touch(end);
};
assert.equal(checkbox.checked, true);
const beforePull = openCount();
pull(40);
pull(90, 'touchcancel');
assert.equal(openCount(), beforePull);
touch('touchstart', 100);
touch('touchmove', 190);
assert.equal(app2.el('pull-update-indicator').hidden, false);
assert.equal(openCount(), beforePull);
touch('touchend');
assert.equal(app2.el('pull-update-indicator').hidden, true);
assert.equal(openCount(), beforePull + 1);
await Promise.resolve();
window.scrollY = 50;
pull(90);
window.scrollY = 0;
assert.equal(openCount(), beforePull + 1);

// A pull may start on the story text box, unless the keyboard is open or its text can scroll.
const pullFrom = async field => {
  const before = openCount();
  app2.dispatch('view-create', 'touchstart', {
    target: { closest: () => field }, cancelable: true, touches: [{ clientX: 100, clientY: 100 }]
  });
  touch('touchmove', 190);
  touch('touchend');
  await Promise.resolve();
  return openCount() - before;
};
const textBox = { tagName: 'TEXTAREA', scrollHeight: 120, clientHeight: 120 };
assert.equal(await pullFrom(textBox), 1, 'a text box that cannot scroll lets the pull through');
assert.equal(await pullFrom({ ...textBox, scrollHeight: 300 }), 0, 'long text scrolls instead');
assert.equal(await pullFrom({ ...textBox, tagName: 'INPUT' }), 0);
document.body.classList.add('kb');
assert.equal(await pullFrom(textBox), 0, 'typing is never interrupted');
document.body.classList.remove('kb');
const afterFields = openCount();
checkbox.checked = false;
app2.dispatch('pull-to-check-updates', 'change');
assert.equal(JSON.parse(app2.file('data/settings.json')).pullToCheckUpdates, false);
pull(90);
assert.equal(openCount(), afterFields);


// A failed save of the pull preference is rolled back and reported, never thrown out of the listener.
app2.failWrites('data/settings.json');
checkbox.checked = true;
assert.doesNotThrow(() => app2.dispatch('pull-to-check-updates', 'change'));
assert.equal(JSON.parse(app2.file('data/settings.json')).pullToCheckUpdates, false);
assert.equal(checkbox.checked, false, 'the checkbox returns to the saved value');
app2.failWrites('data/settings.json', false);

// Notes per chapter radios save the choice; a failed save keeps the saved value.
app2.dispatch('note-density', 'change', {target: {value: 'more'}});
assert.equal(JSON.parse(app2.file('data/settings.json')).noteDensity, 'more');
app2.failWrites('data/settings.json');
assert.doesNotThrow(() => app2.dispatch('note-density', 'change', {target: {value: 'fewer'}}));
assert.equal(JSON.parse(app2.file('data/settings.json')).noteDensity, 'more');
app2.failWrites('data/settings.json', false);

// Settings sub-pages: the overview links open one page at a time, Back returns to the link that opened it.
create.classList.remove('active');
app2.dispatch('open-settings', 'click');
assert.equal(app2.el('settings-back-label').textContent, 'Back to Profile');
assert.equal(app2.document.activeElement, app2.el('settings-back'));
for (const page of ['ai', 'updates']) {
  app2.dispatch(`settings-${page}-link`, 'click');
  assert.equal(app2.el(`settings-${page}`).hidden, false, page);
  assert.equal(app2.el('settings-overview').hidden, true, page);
  assert.equal(app2.el('settings-back-label').textContent, 'Back to Settings');
  app2.dispatch('settings-back', 'click');
  assert.equal(app2.el('settings-overview').hidden, false);
  assert.equal(app2.el(`settings-${page}`).hidden, true);
  assert.equal(app2.document.activeElement, app2.el(`settings-${page}-link`), `Back focuses the ${page} link`);
  assert.equal(app2.el('settings-back-label').textContent, 'Back to Profile');
}
app2.dispatch('settings-back', 'click');
assert.equal(app2.document.activeElement, app2.el('open-settings'), 'Back from the overview returns to the gear');

console.log('PASS host settings & updates: multi-provider status, picker sheet, backup, AppUpdates and app2:open-settings');
process.exit(0); // Profile's Stats refresh interval would keep the process alive
