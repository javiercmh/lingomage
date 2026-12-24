// Display languages. The English wording in the code and index.html is the key: t('Retry save') looks it up in the
// chosen language's catalog (js/i18n/<code>.js) and falls back to English. js/main.js loads the catalog before
// js/app.js, so module-level t() calls see it too; tests import modules without a catalog and get English.
// Error messages stay English where they are thrown (code compares and classifies them) and go through
// localize() where they are shown. See docs/architecture/display-languages.md.
export const DISPLAY_LANGUAGES = { en: 'English', de: 'Deutsch', es: 'Español', fr: 'Français', ja: '日本語', ru: 'Русский' };
export const ENGLISH_NAMES = { en: 'English', de: 'German', es: 'Spanish', fr: 'French', ja: 'Japanese', ru: 'Russian' };
export const isDisplayLanguage = code => Object.hasOwn(DISPLAY_LANGUAGES, code);

let current = 'en', catalog = {}, patterns = [], plurals = null;
export const appLanguage = () => current;

// A saved App language; 'auto' follows the phone. Absent (settings from before this preference) stays English.
export function resolveAppLanguage(setting, preferred = globalThis.navigator?.languages || []) {
  if (isDisplayLanguage(setting)) return setting;
  if (setting !== 'auto') return 'en';
  for (const tag of preferred) { const base = String(tag).split('-')[0].toLowerCase(); if (isDisplayLanguage(base)) return base; }
  return 'en';
}

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function configureLanguage(code, entries = {}) {
  current = isDisplayLanguage(code) ? code : 'en';
  catalog = current === 'en' ? {} : entries;
  plurals = new Intl.PluralRules(current);
  // Keys with placeholders, so a finished English message can be recognized again. Most specific first.
  // {n} {m} {k} are whole numbers; {name_} is itself localized, {name__} also stays inside one sentence; other
  // placeholders hold names and learner text, which are kept as they are.
  const part = name => /^[nmk]$/.test(name) ? '(\\d+)' : name.endsWith('__') ? '([^.!?]+?)' : '([\\s\\S]+?)';
  patterns = Object.keys(catalog).filter(key => /\{\w+\}/.test(key))
    .map(key => ({ key, names: [...key.matchAll(/\{(\w+)\}/g)].map(match => match[1]), size: key.replace(/\{\w+\}/g, '').length,
      pattern: new RegExp(`^${key.split(/\{(\w+)\}/).map((piece, index) => index % 2 ? part(piece) : escape(piece)).join('')}$`) }))
    .sort((a, b) => b.size - a.size);
}

const fill = (text, values) => text.replace(/\{(\w+)\}/g, (whole, name) => values && Object.hasOwn(values, name) ? String(values[name] ?? '') : whole);
const choose = (entry, count) => typeof entry === 'string' ? entry : entry?.[plurals.select(count)] ?? entry?.other;

export function t(text, values) {
  const found = Object.hasOwn(catalog, text) ? choose(catalog[text], Number(values?.n)) : undefined;
  return fill(found ?? text, values);
}
// Counted text: tn(3, '{n} story', '{n} stories'). Catalogs list the forms their language needs under the second key.
export function tn(n, one, other, values = {}) {
  const found = Object.hasOwn(catalog, other) ? choose(catalog[other], n) : undefined;
  return fill(found ?? (n === 1 ? one : other), { n, ...values });
}

// An English message made elsewhere (thrown errors): the whole text, then the longest run of sentences that is known.
export function localize(message, depth = 0) {
  const text = String(message ?? '');
  if (current === 'en' || !text.trim()) return text;
  const parts = text.split(/((?<=[.!?…])\s+)/);
  for (let end = parts.length; end > 0; end -= 2) {
    const head = known(parts.slice(0, end).join(''), depth);
    if (head === null) continue;
    return end === parts.length ? head : head + (current === 'ja' ? '' : parts[end]) + localize(parts.slice(end + 1).join(''), depth);
  }
  return parts.length < 2 ? text : parts[0] + parts[1] + localize(parts.slice(2).join(''), depth);
}
function known(text, depth) {
  if (typeof catalog[text] === 'string') return catalog[text];
  if (depth > 3) return null;
  for (const { key, names, pattern } of patterns) {
    const match = pattern.exec(text);
    if (!match) continue;
    const values = Object.fromEntries(names.map((name, index) => [name, name.endsWith('_') ? localize(match[index + 1], depth + 1) : match[index + 1]]));
    return t(key, Number.isFinite(Number(values.n)) ? { ...values, n: Number(values.n) } : values);
  }
  return null;
}

// Static copy in index.html: text nodes and user-facing attributes, matched by their English wording.
const ATTRIBUTES = ['aria-label', 'title', 'placeholder', 'alt'];
export function translatePage(root) {
  root.documentElement.lang = current;
  if (current === 'en') return;
  const translated = text => { const key = text.replace(/\s+/g, ' ').trim(); return key && typeof catalog[key] === 'string' ? text.replace(/^(\s*)[\s\S]*?(\s*)$/, (whole, before, after) => before + catalog[key] + after) : null; };
  const walker = root.createTreeWalker(root.body, 4 /* NodeFilter.SHOW_TEXT */);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) { const text = translated(node.nodeValue); if (text !== null) node.nodeValue = text; }
  for (const name of ATTRIBUTES) for (const node of root.querySelectorAll(`[${name}]`)) { const text = translated(node.getAttribute(name)); if (text !== null) node.setAttribute(name, text); }
}

// Language of notes, explanations and translations: the choice for the language being learned, else the default for
// all languages, else the App language. `learning` is required, so a caller cannot silently skip the first.
export function explanationLanguage(state, learning) {
  if (!learning) throw new Error('explanationLanguage needs the language being learned.');
  const own = state?.explanationLanguages?.[String(learning).split('-')[0].toLowerCase()];
  return isDisplayLanguage(own) ? own : defaultExplanationLanguage(state);
}
export const defaultExplanationLanguage = state => isDisplayLanguage(state?.explanationLanguage) ? state.explanationLanguage : current;
// Saved with operations and content. English is the absent value, as in everything saved before this preference.
export const explanationField = (state, learning) => { const code = explanationLanguage(state, learning); return code === 'en' ? {} : { explanationLanguage: code }; };
