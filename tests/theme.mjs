// Theme (Settings → Appearance): System, Dark and Light segmented control, live OS updates, persistence and rollback.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { applyTheme, createThemeControl, isTheme, normalizeTheme, resolveTheme, THEME_COLORS } from '../js/core/theme.js';
import { bootApp } from './support/app-harness.mjs';

function makeElement(doc) {
  const listeners = new Map();
  const attributes = new Map();
  const node = {
    children: [],
    dataset: {},
    textContent: '',
    tabIndex: -1,
    append(...items) { this.children.push(...items); },
    setAttribute(name, value) { attributes.set(name, String(value)); },
    getAttribute(name) { return attributes.get(name) ?? null; },
    addEventListener(type, fn) { (listeners.get(type) ?? listeners.set(type, []).get(type)).push(fn); },
    dispatch(type, event = {}) { for (const fn of listeners.get(type) || []) fn({ preventDefault() {}, ...event }); },
    focus() { doc.activeElement = node; }
  };
  return node;
}

const checkedTheme = group => group.children.find(btn => btn.getAttribute('aria-checked') === 'true')?.dataset.value;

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

// js/theme-start.js, run in <head> before the first paint, gives the same result as applyTheme for every setting.
{
  const source = readFileSync(new URL('../js/theme-start.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const tag = html.indexOf('<script src="js/theme-start.js"></script>');
  assert.ok(tag > html.indexOf('<meta name="theme-color"') && tag < html.indexOf('</head>'), 'theme-start.js runs in <head>, after the meta it updates');
  const page = () => {
    const meta = { content: '', setAttribute(name, value) { if (name === 'content') this.content = value; } };
    return { meta, documentElement: { dataset: {}, style: {} }, querySelector: () => meta };
  };
  const files = ['light', 'dark', 'system', 'sepia', undefined].map(theme => [JSON.stringify({ theme }), theme]);
  for (const [file, theme] of [...files, ['', undefined], ['{broken', undefined], ['null', undefined]]) {
    for (const light of [true, false]) for (const native of [true, false]) {
      const early = page(), late = page();
      runInNewContext(source, {
        document: early,
        localStorage: { getItem: name => name === 'file:data/settings.json' ? file : null },
        window: { matchMedia: () => ({ matches: light }), ...(native ? { AndroidStorage: { readFile: name => name === 'data/settings.json' ? file : '' } } : {}) }
      });
      applyTheme(resolveTheme(theme, light), { document: late });
      const label = `${file} light=${light} native=${native}`;
      assert.equal(early.documentElement.dataset.theme, late.documentElement.dataset.theme, label);
      assert.equal(early.documentElement.style.colorScheme, late.documentElement.style.colorScheme, label);
      assert.equal(early.meta.content, late.meta.content, label);
    }
  }
}

// createThemeControl renders System, Dark, Light buttons, handles click/arrow keys and OS changes on 'system'.
{
  let mediaListener = null;
  const media = {
    matches: false,
    addEventListener(type, fn) { if (type === 'change') mediaListener = fn; },
    removeEventListener(type, fn) { if (type === 'change' && mediaListener === fn) mediaListener = null; }
  };
  const meta = { content: THEME_COLORS.dark, setAttribute(name, value) { if (name === 'content') this.content = value; } };
  const doc = {
    activeElement: null,
    documentElement: { dataset: {}, style: {} },
    querySelector: selector => selector === 'meta[name="theme-color"]' ? meta : null,
    createElement: () => makeElement(doc)
  };
  const group = makeElement(doc);
  const win = { matchMedia: query => query === '(prefers-color-scheme: light)' ? media : null };
  const state = { theme: 'system' };
  let saves = 0;
  const control = createThemeControl({
    $: id => id === 'app-theme' ? group : null,
    state, trySaveSettings: () => { saves += 1; return true; },
    document: doc, window: win
  });

  assert.deepEqual(group.children.map(btn => [btn.dataset.value, btn.textContent]), [
    ['system', 'System'],
    ['dark', 'Dark'],
    ['light', 'Light']
  ]);

  control.syncTheme();
  assert.equal(checkedTheme(group), 'system');
  assert.deepEqual(group.children.map(btn => btn.tabIndex), [0, -1, -1]);
  assert.equal(doc.documentElement.dataset.theme, 'dark');

  media.matches = true;
  mediaListener();
  assert.equal(doc.documentElement.dataset.theme, 'light', 'system follows OS switch to light');
  assert.equal(meta.content, THEME_COLORS.light);

  group.children[1].dispatch('click');
  assert.equal(state.theme, 'dark');
  assert.equal(checkedTheme(group), 'dark');
  assert.deepEqual(group.children.map(btn => btn.tabIndex), [-1, 0, -1]);
  assert.equal(saves, 1);
  assert.equal(doc.documentElement.dataset.theme, 'dark');

  // Arrow key navigation cycles through System → Dark → Light → System and focuses the selected radio button.
  group.children[1].dispatch('keydown', { key: 'ArrowRight' });
  assert.equal(state.theme, 'light');
  assert.equal(checkedTheme(group), 'light');
  assert.equal(doc.activeElement, group.children[2]);
  assert.equal(saves, 2);

  group.children[2].dispatch('keydown', { key: 'ArrowRight' });
  assert.equal(state.theme, 'system');
  assert.equal(checkedTheme(group), 'system');
  assert.equal(doc.activeElement, group.children[0]);
  assert.equal(saves, 3);

  group.children[0].dispatch('keydown', { key: 'ArrowLeft' });
  assert.equal(state.theme, 'light');
  assert.equal(doc.activeElement, group.children[2]);

  // OS changes do not override an explicit choice.
  group.children[1].dispatch('click');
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
  const group = app.el('app-theme');
  assert.deepEqual(group.children.map(btn => btn.textContent), ['System', 'Dark', 'Light']);
  assert.equal(checkedTheme(group), 'light');
  assert.equal(app.document.documentElement.dataset.theme, 'light');
  assert.equal(app.document.documentElement.style.colorScheme, 'light');

  // Failed save rolls back both the control and the applied theme; Retry save reapplies it.
  app.failWrites('data/settings.json');
  app.click(app.buttonWithText(group, 'Dark'));
  assert.equal(checkedTheme(group), 'light', 'control rolled back on write failure');
  assert.equal(app.document.documentElement.dataset.theme, 'light', 'applied theme rolled back on write failure');
  assert.equal(app.el('settings-write-error').hidden, false);

  app.failWrites('data/settings.json', false);
  app.click(app.buttonWithText(app.el('settings-write-error'), 'Retry save'));
  assert.equal(checkedTheme(group), 'dark');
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
  assert.equal(checkedTheme(app.el('app-theme')), 'dark');
  assert.equal(app.document.documentElement.dataset.theme, 'dark');
  app.el('furigana-toggle').checked = false;
  app.dispatch('furigana-toggle', 'change');
  assert.equal(JSON.parse(app.file('data/settings.json')).theme, 'sepia');
}

console.log('PASS theme: segmented control order, resolution, OS sync, app wiring, rollback and unknown-value preservation');
