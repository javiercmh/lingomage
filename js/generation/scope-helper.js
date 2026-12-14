// The line under Reading scope: what the choice is and, once a level is chosen, the length the prompt asks for.
import { appLanguage, t } from '../core/i18n.js';
import { scopeLength } from './prompts.js';

// Without a level there is no length to name, so the general description stays.
export function scopeHelper({ description, scope, language, difficulty }) {
  if (!difficulty) return t(description);
  const { range, unit, scenes } = scopeLength(scope, language, difficulty);
  const numbers = range.map(number => number.toLocaleString(appLanguage())).join('–');
  const length = unit === 'characters' ? t('about {range} characters', { range: numbers }) : t('about {range} words', { range: numbers });
  if (scope !== 'chapter') return t('One focused event in one place, {length}.', { length });
  return scenes === 3 ? t('3 linked scenes, {length}.', { length }) : t('3–5 linked scenes, {length}.', { length });
}
