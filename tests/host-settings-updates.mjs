import assert from 'node:assert/strict';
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

assert.equal(app2.el('services-summary').textContent, 'Gemini, DFKI Server · available');
assert.deepEqual(rows(app2.el('service-list')), [
  ['ChatGPT', 'Hidden'],
  ['Gemini', 'Active'],
  ['DFKI Server', 'Connected']
]);
assert.deepEqual(rows(app2.el('available-services')), [
  ['Claude', 'Connect with a Claude API key'],
  ['Custom endpoint', 'Use your own compatible server']
]);

assert.equal(app2.el('host-permissions').hidden, false, 'App² shows Permissions row when supported');
app2.dispatch('host-permissions', 'click');
assert.equal(hostCalls.findLast(call => call.action === 'permissions')?.action, 'permissions');

assert.equal(app2.el('host-updates').hidden, false, 'App² shows App updates section');
assert.equal(app2.el('host-updates-label').textContent, 'Update available');
assert.equal(app2.el('host-updates-detail').textContent, 'v2.1.0');

app2.dispatch('host-updates-open', 'click');
await Promise.resolve();
assert.ok(updateCalls.includes('open'));

updateStatus.availableVersion = null;
updateStatus.hostAvailableVersion = '1.17.0';
window.dispatchEvent(new Event('app2:updates'));
await new Promise(resolve => setTimeout(resolve, 0));
assert.equal(app2.el('host-updates-label').textContent, 'App² update available');
assert.equal(app2.el('host-updates-detail').textContent, 'v1.17.0');

updateStatus.hostAvailableVersion = null;
window.dispatchEvent(new Event('app2:updates'));
await new Promise(resolve => setTimeout(resolve, 0));
assert.equal(app2.el('host-updates-label').textContent, 'Check for updates');
assert.equal(app2.el('host-updates-detail').textContent, 'v2.0.0');

app2Status.providers = [
  { id: 'claude', name: 'Claude', connected: false, enabled: false }
];
window.app2SettingsRequested = true;
window.dispatchEvent(new Event('app2:open-settings'));
await new Promise(resolve => setTimeout(resolve, 0));
assert.equal(app2.el('services-summary').textContent, 'No services added');
assert.equal(app2.el('service-picker-dialog').open, true, 'app2:open-settings opens the service picker when none are added');
assert.equal(window.app2SettingsRequested, false, 'app2:open-settings clears the boot flag');

console.log('PASS host settings & updates: multi-provider status, picker sheet, permissions, AppUpdates and app2:open-settings');
