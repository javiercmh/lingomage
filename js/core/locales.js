// Shared language and regional locale registry.
// Adding a regional locale for any language means adding one { code, label } entry to LANGUAGE_LOCALES.

import { t } from './i18n.js';
export const DEFAULT_LOCALES = {
  de: 'de-DE',
  en: 'en-US',
  es: 'es-419',
  fr: 'fr-FR',
  ja: 'ja-JP',
  ru: 'ru-RU'
};

export const LANGUAGE_LOCALES = {
  de: [
    { code: 'de-AT', label: 'Austria' },
    { code: 'de-DE', label: 'Germany' },
    { code: 'de-CH', label: 'Switzerland' }
  ],
  en: [
    { code: 'en-AU', label: 'Australia' },
    { code: 'en-CA', label: 'Canada' },
    { code: 'en-IN', label: 'India' },
    { code: 'en-IE', label: 'Ireland' },
    { code: 'en-GB', label: 'United Kingdom' },
    { code: 'en-US', label: 'United States' }
  ],
  es: [
    { code: 'es-AR', label: 'Argentina' },
    { code: 'es-CL', label: 'Chile' },
    { code: 'es-CO', label: 'Colombia' },
    { code: 'es-419', label: 'Latin America' },
    { code: 'es-MX', label: 'Mexico' },
    { code: 'es-ES', label: 'Spain' }
  ],
  fr: [
    { code: 'fr-BE', label: 'Belgium' },
    { code: 'fr-CA', label: 'Canada' },
    { code: 'fr-FR', label: 'France' },
    { code: 'fr-CH', label: 'Switzerland' }
  ],
  ja: [
    { code: 'ja-JP', label: 'Japan' }
  ],
  ru: [
    { code: 'ru-RU', label: 'Russia' }
  ]
};

// Existing saved stores (settings.json pre-existing maps, usage.json, learning-signals.json,
// learning-profiles.json) key Spanish under 'es-CL'. Map the 2-letter base language back to
// that storage key at the boundary so saved learner data stays readable without migration.
const STORAGE_KEYS = { de: 'de', en: 'en', es: 'es-CL', fr: 'fr', ja: 'ja', ru: 'ru' };
const NAMES = { de: 'German', en: 'English', es: 'Spanish', fr: 'French', ja: 'Japanese', ru: 'Russian' };

export function baseLanguage(code) {
  return String(code || '').trim().split('-')[0].toLowerCase();
}

export function languageKey(code) {
  const base = baseLanguage(code);
  return STORAGE_KEYS[base] || String(code || '').trim();
}

// The languages being learned, in the learner's order; all of them until one is chosen, as in Create.
export function learningLanguages({ languageOrder = [], targetLanguages = {} }) {
  const chosen = languageOrder.filter(code => targetLanguages[code]);
  return chosen.length ? chosen : [...languageOrder];
}

export function languageName(code) {
  const base = baseLanguage(code);
  return NAMES[base] || String(code || '');
}

export function localesFor(code) {
  return LANGUAGE_LOCALES[baseLanguage(code)] || [];
}

export function hasMultipleLocales(code) {
  return localesFor(code).length > 1;
}

export function defaultLocaleFor(code) {
  const base = baseLanguage(code);
  return DEFAULT_LOCALES[base] || String(code || '').trim();
}

export function validLocaleFor(code, locale) {
  return typeof locale === 'string' && localesFor(code).some(item => item.code === locale);
}

// Resolves a story or operation language code to a BCP-47 locale.
// French puts a space before ? ! ; : and inside « ». A non-breaking one keeps a line from starting with the mark. One
// character replaces one, so saved offsets (notes, explanations, positions) stay valid.
export function frenchSpacing(text, language) {
  if (baseLanguage(language) !== 'fr') return text;
  return String(text).replace(/ (?=[?!;])/g, '\u202F').replace(/ (?=[:»])/g, '\u00A0').replace(/« /g, '«\u00A0');
}

// Full locale codes (e.g. 'es-MX', 'es-CL', 'de-AT') stay as-is; bare legacy codes ('de', 'ja', 'ru', 'es')
// resolve to their default locale ('de-DE', 'ja-JP', 'ru-RU', 'es-419').
export function resolveLocale(code) {
  const trimmed = String(code || '').trim();
  if (!trimmed) return '';
  if (trimmed.includes('-')) return trimmed;
  return defaultLocaleFor(trimmed);
}

// Resolves the learner's configured locale for a language from settings.languageLocales (keyed by 2-letter base language).
export function selectedLocale(code, languageLocales = {}) {
  const base = baseLanguage(code);
  const chosen = languageLocales?.[base];
  return validLocaleFor(base, chosen) ? chosen : defaultLocaleFor(base);
}

export function localeLabel(locale) {
  const resolved = resolveLocale(locale);
  return localesFor(resolved).find(item => item.code === resolved)?.label ? t(localesFor(resolved).find(item => item.code === resolved).label) : '';
}
