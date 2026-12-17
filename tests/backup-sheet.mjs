import assert from 'node:assert/strict';
import { bootApp } from './support/app-harness.mjs';

// App² level 14: LingoMage draws Backup & restore and calls the host's file operations.
const calls = [];
const replies = {};   // action -> queue of {value} | {error} | null (no reply: the page reloads)
const status = { providers: [], active: '', notifications: false, backup: true, dataBackup: true, permissions: false };
const hostSettings = {
  postMessage(message) {
    const { id, action, options } = JSON.parse(message);
    calls.push({ action, options });
    const reply = action === 'status' ? { value: status } : replies[action]?.length ? replies[action].shift() : { value: true };
    if (reply) this.onmessage({ data: JSON.stringify({ id, ...reply }) });
  }
};
const settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

replies.restoreResult = [{ value: { restored: true } }];
const app = await bootApp({
  hostSettings,
  session: { 'lingomage:restore-pending': '1' },
  files: { 'data/stories.json': '[]', 'data/settings.json': JSON.stringify({ theme: 'light' }), 'data/generation-checkpoints.json': '[]' }
});
await settle();
assert.ok(calls.some(call => call.action === 'restoreResult'), 'a page reloaded by a restore asks how it went');
assert.equal(app.el('toast').textContent, 'Data restored');
assert.equal(app.control.session.has('lingomage:restore-pending'), false, 'the restore is reported once');

app.dispatch('open-settings', 'click');
await settle();
const sheet = app.el('backup-dialog'), confirm = app.el('backup-replace-dialog'), error = app.el('backup-error');
app.dispatch('host-backup', 'click');
assert.equal(sheet.open, true, 'LingoMage opens its own sheet');
assert.equal(calls.some(call => call.action === 'backup'), false, 'App²’s backup screen stays closed');

replies.exportData = [{ value: { cancelled: true } }, { value: { saved: true, name: 'LingoMage-backup.json' } }];
app.dispatch('backup-export', 'click');
await settle();
assert.equal(sheet.open, true, 'cancelling the save picker keeps the sheet');
assert.equal(error.hidden, true);
app.dispatch('backup-export', 'click');
await settle();
assert.equal(sheet.open, false, 'a saved export closes the sheet');
assert.equal(app.el('toast').textContent, 'Data saved to LingoMage-backup.json');

app.dispatch('host-backup', 'click');
replies.chooseRestore = [{ error: { code: 'wrong_app', message: 'x' } }, { value: { token: 'tok-1', files: 4 } }];
app.dispatch('backup-restore', 'click');
await settle();
assert.equal(error.hidden, false);
assert.equal(error.textContent, 'This backup is from a different app.', 'host codes become LingoMage messages');
assert.equal(confirm.open, false);
app.dispatch('backup-restore', 'click');
await settle();
assert.equal(error.hidden, true);
assert.equal(confirm.open, true, 'a checked file asks before replacing anything');

replies.applyRestore = [{ error: { code: 'expired', message: 'x' } }, null];
app.dispatch('backup-replace-confirm', 'click');
await settle();
assert.equal(calls.findLast(call => call.action === 'applyRestore').options.token, 'tok-1');
assert.equal(app.el('backup-replace-error').textContent, 'Choose the backup file again.');
assert.equal(app.control.session.has('lingomage:restore-pending'), false, 'a refused restore leaves no mark');

replies.chooseRestore = [{ value: { token: 'tok-2', files: 4 } }];
app.dispatch('backup-restore', 'click');
await settle();
app.dispatch('backup-replace-confirm', 'click');
await settle();
assert.equal(app.control.session.get('lingomage:restore-pending'), '1', 'the mark survives the reload App² starts');
assert.equal(app.el('backup-replace-confirm').disabled, true, 'nothing can be pressed while the files are replaced');

// Hosts before level 14 keep their own screen.
status.dataBackup = false;
app.dispatch('open-settings', 'click');
await settle();
app.dispatch('host-backup', 'click');
await settle();
assert.ok(calls.some(call => call.action === 'backup'), 'older hosts open App²’s backup screen');
process.exit(0);
