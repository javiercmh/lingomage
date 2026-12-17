import assert from 'node:assert/strict';
import { bootApp } from './support/app-harness.mjs';

// The host implements ai.services: LingoMage draws the list itself and the host keeps credentials.
const calls = [];
let services = [
  { id: 'chatgpt', name: 'ChatGPT', kind: 'chatgpt', status: 'signin_required', connected: false, enabled: false },
  { id: 'openrouter', name: 'OpenRouter', kind: 'openrouter', status: 'connected', connected: true, enabled: true, allowPaid: false },
  { id: 'gemini', name: 'Gemini', kind: 'gemini', status: 'not_connected', connected: false, enabled: false },
  { id: 'claude', name: 'Claude', kind: 'claude', status: 'not_connected', connected: false, enabled: false },
  { id: 'custom:a1', name: 'Lab server', kind: 'custom', status: 'connected', connected: true, enabled: true, url: 'https://lab.example/v1' }
];
const hostAi = {
  postMessage(message) {
    const { id, action, data } = JSON.parse(message);
    calls.push({ action, data });
    const reply = value => this.onmessage({ data: JSON.stringify({ id, type: 'result', data: value }) });
    if (action === 'capabilities') return reply({ sessions: 1, idle: 'visible', maxOutputUnits: 1000, services: 1 });
    if (action === 'servicesList') return reply({ services, maxCustomEndpoints: 4 });
    if (action === 'providers') return reply({ providers: [] });
    if (action === 'models') return reply({ models: [] });
    reply(true);
  }
};
const hostSettings = {
  postMessage(message) {
    const { id, action } = JSON.parse(message);
    const value = action === 'status' ? { providers: [], notifications: true, backup: true, permissions: true } : true;
    this.onmessage({ data: JSON.stringify({ id, value }) });
  }
};

const app = await bootApp({
  hostSettings, hostAi,
  files: { 'data/stories.json': '[]', 'data/settings.json': JSON.stringify({ theme: 'light' }), 'data/generation-checkpoints.json': '[]' }
});
const rows = container => container.children.map(row => row.children[1].children.map(label => label.textContent));
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

app.dispatch('open-settings', 'click');
for (let i = 0; i < 6; i++) await settle();

assert.deepEqual(rows(app.el('service-list')), [
  ['ChatGPT', 'Sign-in needed'],
  ['OpenRouter', 'Connected'],
  ['Lab server', 'Connected']
], 'every service the host lists is shown, with its own status');
assert.deepEqual(rows(app.el('available-services')).map(row => row[0]), ['Gemini', 'Claude', 'Custom endpoint'], 'unconnected services and a new custom endpoint are offered');
assert.ok(calls.some(call => call.action === 'servicesList'));

// Picking an unconnected service asks the host to connect it; the page never handles a key.
app.el('available-services').children[0].handlers.click?.[0]?.();
await settle();
const connect = calls.findLast(call => call.action === 'servicesConnect');
assert.deepEqual(connect.data, { providerId: 'gemini' });
assert.ok(!JSON.stringify(calls).match(/apiKey|"key"/i), 'no call carries a credential');

app.el('available-services').children[2].handlers.click?.[0]?.();
await settle();
assert.deepEqual(calls.findLast(call => call.action === 'servicesConnect').data, { providerId: 'custom:new' });

// The first service ever added is preceded by one notice about what gets sent.
services = services.map(service => ({ ...service, status: 'not_connected', connected: false, enabled: false }));
const fresh = await bootApp({
  hostSettings, hostAi,
  files: { 'data/stories.json': '[]', 'data/settings.json': '{}', 'data/generation-checkpoints.json': '[]' }
});
const notice = fresh.el('ai-notice-dialog');
const connects = () => calls.filter(call => call.action === 'servicesConnect').length;
fresh.dispatch('open-settings', 'click');
for (let i = 0; i < 6; i++) await settle();
const pick = async answer => {
  fresh.el('available-services').children[0].handlers.click?.[0]?.();
  await settle();
  if (!answer) return;
  notice.returnValue = answer;
  notice.close();
  // The fake dialog does not fire close by itself.
  notice.handlers.close.at(-1)();
  await settle();
};
const before = connects();
await pick('cancel');
assert.equal(connects(), before, 'cancelling the notice adds nothing');
await pick('continue');
assert.equal(connects(), before + 1);
await pick();
assert.equal(notice.open, false, 'the notice is shown once');
assert.equal(connects(), before + 2);

console.log('PASS AI services UI: list and picker from ai.services, connect goes to the host, no credentials in calls');
