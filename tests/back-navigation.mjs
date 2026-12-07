import assert from 'node:assert/strict';
import { cancelDialog, createBackNavigation } from '../js/core/back-navigation.js';

const settle = () => new Promise(resolve => setTimeout(resolve, 10));
function setup() {
  const listeners = [], entries = [{}];
  globalThis.window = { addEventListener: (type, handler) => listeners.push(handler) };
  globalThis.history = {
    get state() { return entries.at(-1); }, pushState(entry) { entries.push(entry); }, replaceState(entry) { entries[entries.length - 1] = entry; },
    back() { if (entries.length > 1) setTimeout(() => { entries.pop(); listeners.forEach(handler => handler({})); }, 0); }
  };
  const layers = [], page = { reader: false, steps: 0 };
  const nav = createBackNavigation({ isOpen: () => layers.length > 0, readerOpen: () => page.reader, currentView: () => 'library', closeTop: () => { if (page.steps) page.steps--; else layers.pop(); } });
  return { entries, layers, nav, page, async change(action) { action(); nav.schedule(); await settle(); }, async back() { history.back(); await settle(); } };
}
{ // Back closes one layer at a time, then no entry is left and App² closes the app.
  const s = setup();
  await s.change(() => s.layers.push('settings')); await s.change(() => s.layers.push('sheet'));
  assert.equal(s.entries.length, 2);
  await s.back(); assert.deepEqual(s.layers, ['settings']); assert.equal(s.entries.length, 2);
  await s.back(); assert.deepEqual(s.layers, []); assert.equal(s.entries.length, 1);
}
{ // A sheet with steps goes back a step and stays open.
  const s = setup(); s.page.steps = 2;
  await s.change(() => s.layers.push('sheet'));
  await s.back(); await s.back(); assert.deepEqual(s.layers, ['sheet']); assert.equal(s.entries.length, 2);
  await s.back(); assert.deepEqual(s.layers, []); assert.equal(s.entries.length, 1);
}
{ // Closing with its own button leaves no dead Back behind; a sheet opened meanwhile is guarded again.
  const s = setup();
  await s.change(() => s.layers.push('sheet')); await s.change(() => s.layers.pop()); assert.equal(s.entries.length, 1);
  await s.change(() => s.layers.push('sheet')); s.layers.pop(); s.nav.sync(); s.layers.push('other'); s.nav.schedule(); await settle();
  assert.equal(s.entries.length, 2); assert.deepEqual(s.layers, ['other']);
}
{ // A sheet that opens the reader hands its entry over.
  const s = setup();
  await s.change(() => s.layers.push('sheet'));
  await s.change(() => { s.layers.pop(); s.page.reader = true; assert.equal(s.nav.adopt(), true); });
  assert.equal(s.entries.length, 2); assert.equal(s.nav.adopt(), false);
}
{ // Back on a dialog respects its cancel handler.
  let closed = 0; const dialog = new EventTarget(); dialog.close = () => closed++;
  cancelDialog(dialog); assert.equal(closed, 1);
  dialog.addEventListener('cancel', event => event.preventDefault()); cancelDialog(dialog); assert.equal(closed, 1);
}
console.log('PASS back navigation: layers and sheet steps close one at a time, no dead Back, reader handover');
