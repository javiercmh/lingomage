import { baseLanguage, defaultLocaleFor, resolveLocale } from '../core/locales.js';

const LATIN_AMERICAN_SPANISH = new Set(['AR','BO','CL','CO','CR','CU','DO','EC','GT','HN','MX','NI','PA','PE','PR','PY','SV','US','UY','VE','419']);

function localeParts(value) {
  try {
    const locale = new Intl.Locale(value);
    return { language: locale.language.toLowerCase(), region: (locale.region || '').toUpperCase() };
  } catch {
    const parts = String(value || '').split('-');
    const region = parts.slice(1).find(part => /^[A-Za-z]{2}$/.test(part) || /^\d{3}$/.test(part)) || '';
    return { language: (parts[0] || '').toLowerCase(), region: region.toUpperCase() };
  }
}

export function chooseVoice(voices = [], locale = '') {
  const target = localeParts(resolveLocale(locale));
  if (!target.language) return null;
  const matching = voices.filter(voice => localeParts(voice.language).language === target.language);
  const latam = target.language === 'es' && LATIN_AMERICAN_SPANISH.has(target.region);
  const defaultRegion = localeParts(defaultLocaleFor(target.language)).region;
  const tier = voice => {
    const { region } = localeParts(voice.language);
    if (target.region && region === target.region) return 0;
    if (latam && LATIN_AMERICAN_SPANISH.has(region)) return 1;
    if (defaultRegion && region === defaultRegion) return 1;
    return 2;
  };
  return matching.sort((a, b) => tier(a) - tier(b) || Number(Boolean(a.requiresNetwork)) - Number(Boolean(b.requiresNetwork)) || String(a.id).localeCompare(String(b.id)))[0] || null;
}

export function chooseSpanishVoice(voices = [], locale = 'es-419') {
  return chooseVoice(voices, locale);
}

export async function prepareSpeechOptions(speech, text, language) {
  const targetLocale = resolveLocale(language) || language;
  let options = { text, language: targetLocale };
  let voice = null;
  const isSpanish = baseLanguage(targetLocale) === 'es';
  if (typeof speech?.voices === 'function') {
    const result = await speech.voices();
    voice = chooseVoice(result?.voices || [], targetLocale);
    if (voice) options = { ...options, voiceId: voice.id };
    else if (isSpanish) throw new Error('No Spanish voice is available. Install Spanish voice data in Android text-to-speech settings.');
  }
  return { options, voice };
}

export async function speakSelection(speech, text, language) {
  const { options } = await prepareSpeechOptions(speech, text, language);
  return speech.speak(options);
}

// Keep whole-chapter playback below Android's per-utterance input limit.
export async function speakChapter(speech, text, language, isCurrent = () => true) {
  const { options } = await prepareSpeechOptions(speech, text, language);
  let remaining = text;
  while (remaining && isCurrent()) {
    let end = Math.min(2000, remaining.length);
    if (end < remaining.length) {
      const boundary = remaining.lastIndexOf(' ', end);
      if (boundary > end / 2) end = boundary + 1;
      if (/[\uD800-\uDBFF]/u.test(remaining[end - 1])) end--;
    }
    const result = await speech.speak({ ...options, text: remaining.slice(0, end) });
    if (result?.status === 'cancelled') return result;
    remaining = remaining.slice(end);
  }
  return { status: isCurrent() ? 'completed' : 'cancelled' };
}

// Speech includes the displayed canonical title without changing stored story offsets.
export function chapterSpeechText(version, fallbackTitle = '') {
  const title = version.title || fallbackTitle;
  return title ? `${title}\n\n${version.story}` : version.story;
}
