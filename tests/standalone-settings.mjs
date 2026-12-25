import assert from 'node:assert/strict';
import { bootApp } from './support/app-harness.mjs';

const calls = [];
const status = {
  providers: [
    { id: 'chatgpt', connected: false },
    { id: 'openrouter', connected: true },
    { id: 'custom', connected: true }
  ],
  active: 'openrouter',
  notifications: true,
  backup: true,
  permissions: false
};
const hostSettings = {
  postMessage(message) {
    const { id, action, options } = JSON.parse(message);
    calls.push({ action, options });
    const value = action === 'status' ? status : true;
    this.onmessage({ data: JSON.stringify({ id, value }) });
  }
};

const app = await bootApp({
  hostSettings,
  files: {
    'data/stories.json': '[]',
    'data/settings.json': JSON.stringify({ theme: 'light' }),
    'data/generation-checkpoints.json': '[]'
  }
});
const lastCall = action => calls.findLast(call => call.action === action)?.options;
const connected = app.el('service-list');
const available = app.el('available-services');
const addBtn = app.el('add-service');
const picker = app.el('service-picker-dialog');
const header = app.el('services-header');
const body = app.el('services-body');
const rows = container => container.children.map(row => row.children[1].children.map(label => label.textContent));

assert.deepEqual(lastCall('theme'), { provider: '', theme: 'light' }, 'the saved theme reaches the host on startup');
app.dispatch('open-settings', 'click');
await Promise.resolve();
await Promise.resolve();

assert.equal(app.el('services-summary').textContent, 'OpenRouter, Custom endpoint · available to apps');
assert.equal(body.hidden, true, 'starts collapsed with connected services');
assert.equal(addBtn.hidden, false);
assert.deepEqual(rows(connected), [['OpenRouter', 'Active'], ['Custom endpoint', 'Connected']]);
assert.deepEqual(rows(available), [['ChatGPT', 'Sign in with your ChatGPT account']]);
assert.equal(app.el('host-backup').hidden, false, 'Chimera exposes Backup & restore directly');
assert.equal(app.el('host-updates').hidden, true, 'Chimera keeps App updates hidden');

app.dispatch('services-header', 'click');
assert.equal(body.hidden, false, 'header expands AI services list');
assert.equal(header.getAttribute('aria-expanded'), 'true');

assert.deepEqual(app.el('app-theme').children.map(btn => btn.textContent), ['System', 'Dark', 'Light']);
app.click(app.buttonWithText(app.el('app-theme'), 'Dark'));
assert.deepEqual(lastCall('theme'), { provider: '', theme: 'dark' }, 'manual theme changes reach the host');

window.dispatchEvent(new Event('lingomage:services'));
await Promise.resolve();
await Promise.resolve();
assert.equal(body.hidden, false, 'the host shortcut expands AI services');
app.dispatch('add-service', 'click');
assert.equal(picker.open, true, 'Add another service opens the provider picker sheet');
app.click(available.children[0]);
assert.equal(picker.open, false, 'choosing a provider closes the sheet');
assert.deepEqual(lastCall('provider'), { provider: 'chatgpt', theme: 'dark' }, 'the provider dialog receives the current theme');

app.click(app.buttonWithText(app.el('app-theme'), 'System'));
assert.equal(lastCall('theme').followSystem, true, 'System clears the native override');

// Back returns to Create only for a visit from Create, not for the launcher's Settings shortcut.
const query = app.document.querySelector;
app.document.querySelector = selector => selector === '.view.active' ? { id: 'view-create' } : query(selector);
for (const [event, label] of [['lingomage:services', 'Back to Create'], ['app2:open-settings', 'Back to Settings']]) {
  window.dispatchEvent(new Event(event));
  await Promise.resolve();
  assert.equal(app.el('settings-back-label').textContent, label, event);
  picker.close();
}
app.document.querySelector = query;

status.providers[0].connected = true;
app.dispatch('open-settings', 'click');
await Promise.resolve();
await Promise.resolve();
assert.deepEqual(rows(connected), [['ChatGPT', 'Connected'], ['OpenRouter', 'Active'], ['Custom endpoint', 'Connected']]);
assert.deepEqual(rows(available), []);
assert.equal(addBtn.hidden, true, 'Add another service hides once every service is connected');
assert.equal(picker.open, false, 'picker sheet closes when nothing remains to add');

console.log('PASS standalone settings: App²-style service card, picker sheet, connection labels, host shortcut and resolved theme payloads');
