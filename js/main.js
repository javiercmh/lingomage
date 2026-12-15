// Entry point: applies the saved theme and display language, then loads the app. A missing or broken catalog means English.
import { readFile } from './bridge.js';
import { configureLanguage, resolveAppLanguage, translatePage } from './core/i18n.js';
import { applyTheme, resolveTheme } from './core/theme.js';

let setting = 'auto'; // the phone's language when settings are unreadable
let savedTheme = 'dark';
try {
  const parsed = JSON.parse(readFile('data/settings.json'));
  setting = parsed?.appLanguage;
  savedTheme = parsed?.theme;
} catch { /* app.js reports unreadable settings */ }
const prefersLight = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: light)').matches;
applyTheme(resolveTheme(savedTheme, prefersLight), { preference: savedTheme });
const code = resolveAppLanguage(setting);
if (code !== 'en') {
  try { configureLanguage(code, (await import(`./i18n/${code}.js`)).default); translatePage(document); }
  catch (error) { console.error('Could not load the display language', error); configureLanguage('en'); }
}
await import('./app.js');
