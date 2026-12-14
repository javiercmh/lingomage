// Theme (Settings → Appearance): dark, light and phone-theme resolution, live OS updates, persistence and rollback.
import assert from 'node:assert/strict';
import { applyTheme, createThemeControl, isTheme, normalizeTheme, resolveTheme, THEME_COLORS } from '../js/core/theme.js';
import { bootApp } from './support/app-harness.mjs';

// Resolution and normalization.
assert.equal(isTheme('dark'), true);
assert.equal(isTheme('light'), true);
assert.equal(isTheme('system'), true);
assert.equal(isTheme('sepia'), false);
assert.equal(normalizeTheme('light'), 'light');
assert.equal(normalizeTheme('system'), 'system');
assert.equal(normalizeTheme('sepia'), 'dark');
assert.equal(normalizeTheme(undefined), 'dark');

assert.equal(resolveTheme('dark', true), 'dark');
assert.equal(resolveTheme('light', false), 'light');
assert.equal(resolveTheme('system', true), 'light');
assert.equal(resolveTheme('system', false), 'dark');
assert.equal(resolveTheme('unknown', true), 'dark');

// applyTheme updates dataset.theme, colorScheme and <meta name="theme-color">.
{
  const meta = { content: THEME_COLORS.dark, setAttribute(name, value) { if (name === 'content') this.content = value; } };
  const doc = {
    documentElement: { dataset: {}, style: {} },
    querySelector: selector => selector === 'meta[name="theme-color"]' ? meta : null
  };
  assert.equal(applyTheme('light', { document: doc }), 'light');
  assert.equal(doc.documentElement.dataset.theme, 'light');
  assert.equal(doc.documentElement.style.colorScheme, 'light');
  assert.equal(meta.content, THEME_COLORS.light);
  assert.equal(applyTheme('dark', { document: doc }), 'dark');
  assert.equal(doc.documentElement.dataset.theme, 'dark');
  assert.equal(doc.documentElement.style.colorScheme, 'dark');
  assert.equal(meta.content, THEME_COLORS.dark);
}

// createThemeControl responds to select changes and OS prefers-color-scheme changes when set to 'system'.
{
  const listeners = new Map();
  const select = {
    value: 'dark',
    addEventListener(type, fn) { listeners.set(type, fn); }
  };
  let mediaListener = null;
  const media = {
    matches: false,
    addEventListener(type, fn) { if (type === 'change') mediaListener = fn; },
    removeEventListener(type, fn) { if (type === 'change' && mediaListener === fn) mediaListener = null; }
  };
  const meta = { content: THEME_COLORS.dark, setAttribute(name, value) { if (name === 'content') this.content = value; } };
  const doc = {
    documentElement: { dataset: {}, style: {} },
    querySelector: selector => selector === 'meta[name="theme-color"]' ? meta : null
  };
  const win = { matchMedia: query => query === '(prefers-color-scheme: light)' ? media : null };
  const state = { theme: 'system' };
  let saves = 0;
  const control = createThemeControl({
    $: id => id === 'app-theme' ? select : null,
    state, trySaveSettings: () => { saves += 1; return true; },
    document: doc, window: win
  });

  control.syncTheme();
  assert.equal(select.value, 'system');
  assert.equal(doc.documentElement.dataset.theme, 'dark');

  media.matches = true;
  mediaListener();
  assert.equal(doc.documentElement.dataset.theme, 'light', 'system follows OS switch to light');
  assert.equal(meta.content, THEME_COLORS.light);

  select.value = 'dark';
  listeners.get('change')();
  assert.equal(state.theme, 'dark');
  assert.equal(saves, 1);
  assert.equal(doc.documentElement.dataset.theme, 'dark');

  // OS changes do not override an explicit dark choice.
  media.matches = true;
  mediaListener();
  assert.equal(doc.documentElement.dataset.theme, 'dark');

  control.destroy();
  assert.equal(mediaListener, null);
}

// Full app wiring: startup load, save, write-failure rollback and Retry save, and preserving unknown themes.
{
  const base = {
    'data/stories.json': '[]',
    'data/settings.json': JSON.stringify({ theme: 'light' }),
    'data/generation-checkpoints.json': '[]'
  };
  const app = await bootApp({ files: base });
  assert.equal(app.el('app-theme').value, 'light');
  assert.equal(app.document.documentElement.dataset.theme, 'light');
  assert.equal(app.document.documentElement.style.colorScheme, 'light');

  // Failed save rolls back both the control and the applied theme; Retry save reapplies it.
  app.failWrites('data/settings.json');
  app.el('app-theme').value = 'dark';
  app.dispatch('app-theme', 'change');
  assert.equal(app.el('app-theme').value, 'light', 'control rolled back on write failure');
  assert.equal(app.document.documentElement.dataset.theme, 'light', 'applied theme rolled back on write failure');
  assert.equal(app.el('settings-write-error').hidden, false);

  app.failWrites('data/settings.json', false);
  app.click(app.buttonWithText(app.el('settings-write-error'), 'Retry save'));
  assert.equal(app.el('app-theme').value, 'dark');
  assert.equal(app.document.documentElement.dataset.theme, 'dark');
  assert.equal(JSON.parse(app.file('data/settings.json')).theme, 'dark');
}

{
  // Unknown future theme falls back to dark at runtime and survives an unrelated save untouched.
  const app = await bootApp({
    files: {
      'data/stories.json': '[]',
      'data/settings.json': JSON.stringify({ theme: 'sepia' }),
      'data/generation-checkpoints.json': '[]'
    }
  });
  assert.equal(app.el('app-theme').value, 'dark');
  assert.equal(app.document.documentElement.dataset.theme, 'dark');
  app.el('furigana-toggle').checked = false;
  app.dispatch('furigana-toggle', 'change');
  assert.equal(JSON.parse(app.file('data/settings.json')).theme, 'sepia');
}

console.log('PASS theme: resolution, OS sync, app wiring, rollback and unknown-value preservation');
