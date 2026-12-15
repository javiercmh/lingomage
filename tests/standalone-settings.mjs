import assert from 'node:assert/strict';
import { bootApp } from './support/app-harness.mjs';

const calls = [];
const status = {
  providers: [
    { id: 'chatgpt', connected: false },
    { id: 'openrouter', connected: true },
    { id: 'custom', connected: true }
  ],
  active: 'openrouter'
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
const disclosure = app.el('add-service');
const rows = container => container.children.map(row => row.children.map(label => label.textContent));

assert.deepEqual(lastCall('theme'), { provider: '', theme: 'light' }, 'the saved theme reaches the host on startup');
app.dispatch('open-settings', 'click');
await Promise.resolve();
assert.equal(disclosure.hidden, false);
assert.deepEqual(rows(connected), [['OpenRouter', 'Active'], ['Custom endpoint', 'Connected']]);
assert.deepEqual(rows(available), [['ChatGPT']]);

app.el('app-theme').value = 'dark';
app.dispatch('app-theme', 'change');
assert.deepEqual(lastCall('theme'), { provider: '', theme: 'dark' }, 'manual theme changes reach the host');

window.dispatchEvent(new Event('lingomage:services'));
await Promise.resolve();
assert.equal(disclosure.open, true, 'the host shortcut opens the disclosure');
app.click(available.children[0]);
assert.deepEqual(lastCall('provider'), { provider: 'chatgpt', theme: 'dark' }, 'the provider dialog receives the current theme');

app.el('app-theme').value = 'system';
app.dispatch('app-theme', 'change');
assert.equal(lastCall('theme').followSystem, true, 'Phone theme clears the native override');

status.providers[0].connected = true;
app.dispatch('open-settings', 'click');
await Promise.resolve();
assert.deepEqual(rows(connected), [['ChatGPT', 'Connected'], ['OpenRouter', 'Active'], ['Custom endpoint', 'Connected']]);
assert.deepEqual(rows(available), []);
assert.equal(disclosure.hidden, true, 'the disclosure is hidden once every service is connected');
assert.equal(disclosure.open, false, 'hiding the disclosure also closes it');

console.log('PASS standalone settings: provider grouping, connection labels, host shortcut and resolved theme payloads');
