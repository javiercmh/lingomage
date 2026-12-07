// Entry point: loads the chosen display language, then the app. A missing or broken catalog means English.
import { readFile } from './bridge.js';
import { configureLanguage, resolveAppLanguage, translatePage } from './core/i18n.js';

let setting = 'auto'; // the phone's language when settings are unreadable
try { setting = JSON.parse(readFile('data/settings.json'))?.appLanguage; }
catch { /* app.js reports unreadable settings */ }
const code = resolveAppLanguage(setting);
if (code !== 'en') {
  try { configureLanguage(code, (await import(`./i18n/${code}.js`)).default); translatePage(document); }
  catch (error) { console.error('Could not load the display language', error); configureLanguage('en'); }
}
await import('./app.js');
