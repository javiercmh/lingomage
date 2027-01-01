// The line under Reading level when continuing or rewriting: the length the prompt asks for.
import { appLanguage, t } from '../core/i18n.js';
import { chapterLength } from './prompts.js';

// A wrapped line never splits the length: word joiners hold the numbers together (and to Japanese units, which have no
// space), and its spaces do not break.
const JOIN = '\u2060', whole = length => length.replaceAll(' ', '\u00a0');

export function lengthHelper({ language, difficulty }) {
  if (!difficulty) return '';
  const { range: limits, unit } = chapterLength(language, difficulty);
  const range = JOIN + limits.map(number => number.toLocaleString(appLanguage())).join(`${JOIN}–${JOIN}`) + JOIN;
  return t('Length: {length}.', { length: whole(unit === 'characters' ? t('about {range} characters', { range }) : t('about {range} words', { range })) });
}
