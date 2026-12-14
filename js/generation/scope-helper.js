// The line under Reading scope: what the choice is and, once a level is chosen, the length the prompt asks for.
import { appLanguage, t } from '../core/i18n.js';
import { scopeLength } from './prompts.js';

// A wrapped line never splits the length: word joiners hold the numbers together (and to Japanese units, which have no
// space), and its spaces do not break.
const JOIN = '\u2060', whole = length => length.replaceAll(' ', '\u00a0');

// Without a level there is no length to name, so the general description stays.
export function scopeHelper({ description, scope, language, difficulty }) {
  if (!difficulty) return t(description);
  const { range: limits, unit, scenes } = scopeLength(scope, language, difficulty);
  const range = JOIN + limits.map(number => number.toLocaleString(appLanguage())).join(`${JOIN}–${JOIN}`) + JOIN;
  const length = whole(unit === 'characters' ? t('about {range} characters', { range }) : t('about {range} words', { range }));
  if (scope !== 'chapter') return t('One focused event in one place, {length}.', { length });
  return scenes === 3 ? t('3 linked scenes, {length}.', { length }) : t('3–5 linked scenes, {length}.', { length });
}
