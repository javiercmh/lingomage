// Settings → Appearance: System, Dark, or Light (prefers-color-scheme).
// Applies immediately without reloading, updates <meta name="theme-color"> and color-scheme,
// and listens for OS theme changes while set to 'system'.
import { t } from './i18n.js';

export const THEMES = ['system', 'dark', 'light'];
export const THEME_COLORS = { dark: '#090d16', light: '#f4f7fb' };

export const isTheme = value => THEMES.includes(value);
export const normalizeTheme = value => isTheme(value) ? value : 'dark';

export function resolveTheme(setting, prefersLight = false) {
  if (setting === 'light') return 'light';
  if (setting === 'system') return prefersLight ? 'light' : 'dark';
  return 'dark';
}

export function applyTheme(resolved, { document: doc = globalThis.document, preference = resolved } = {}) {
  const mode = resolved === 'light' ? 'light' : 'dark';
  if (doc?.documentElement) {
    doc.documentElement.dataset.themePreference = normalizeTheme(preference);
    doc.documentElement.dataset.theme = mode;
    doc.documentElement.style.colorScheme = mode;
  }
  const meta = doc?.querySelector?.('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_COLORS[mode]);
  doc?.defaultView?.dispatchEvent(new Event('lingomage:theme'));
  return mode;
}

export function createThemeControl({ $, state, trySaveSettings, document: doc = globalThis.document, window: win = globalThis.window }) {
  const group = $('app-theme');
  const media = typeof win?.matchMedia === 'function' ? win.matchMedia('(prefers-color-scheme: light)') : null;
  const prefersLight = () => Boolean(media?.matches);
  const apply = () => applyTheme(resolveTheme(state.theme, prefersLight()), { document: doc, preference: state.theme });
  const options = [
    { id: 'system', label: t('System') },
    { id: 'dark', label: t('Dark') },
    { id: 'light', label: t('Light') }
  ];
  const buttons = [];

  function syncTheme(focus = false) {
    const value = normalizeTheme(state.theme);
    if (group?.dataset) group.dataset.value = value;
    for (const button of buttons) {
      const on = button.dataset.value === value;
      button.setAttribute('aria-checked', String(on));
      button.tabIndex = on ? 0 : -1;
      if (on && focus) button.focus();
    }
    apply();
  }

  function choose(next, focus = false) {
    const value = normalizeTheme(next);
    if (state.theme === value) {
      if (focus) buttons.find(button => button.dataset.value === value)?.focus();
      return;
    }
    state.theme = value;
    syncTheme(focus);
    trySaveSettings();
  }

  if (group && typeof doc?.createElement === 'function') {
    group.textContent = '';
    options.forEach(({ id, label }, index) => {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'segment';
      button.setAttribute('role', 'radio');
      button.dataset.value = id;
      button.textContent = label;
      button.addEventListener('click', () => choose(id));
      button.addEventListener('keydown', event => {
        const step = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0;
        if (!step) return;
        event.preventDefault();
        choose(options[(index + step + options.length) % options.length].id, true);
      });
      group.append(button);
      buttons.push(button);
    });
  }

  const onMediaChange = () => { if (state.theme === 'system') apply(); };
  media?.addEventListener?.('change', onMediaChange);

  return {
    syncTheme,
    destroy: () => media?.removeEventListener?.('change', onMediaChange)
  };
}
