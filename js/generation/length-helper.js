// The line under Reading level: once a level is chosen, the length the prompt asks for, or for a new story without one
// the length such stories usually have.
import { appLanguage, t } from '../core/i18n.js';
import { chapterLength, firstChapterLength } from './prompts.js';

// A wrapped line never splits the length: word joiners hold the numbers together (and to Japanese units, which have no
// space), and its spaces do not break.
const JOIN = '\u2060', whole = length => length.replaceAll(' ', '\u00a0');

export function lengthHelper({ language, difficulty, first = false }) {
  if (!difficulty) return '';
  const { range: limits, unit } = (first ? firstChapterLength : chapterLength)(language, difficulty);
  const range = JOIN + limits.map(number => number.toLocaleString(appLanguage())).join(`${JOIN}–${JOIN}`) + JOIN;
  return t('Length: {length}.', { length: whole(unit === 'characters' ? t('about {range} characters', { range }) : t('about {range} words', { range })) });
}
