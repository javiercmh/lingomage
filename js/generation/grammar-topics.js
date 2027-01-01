// The grammar topics the language plan chooses from (PED-004): data/grammar-topics/<language>.json, by level. Compiled
// from curricula and exam specifications and not reviewed by teachers (docs/research/grammar-by-level.md).
import { baseLanguage } from '../core/locales.js';

const ORDER = { ja: ['N5', 'N4', 'N3', 'N2', 'N1'] }, CEFR = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
// Japanese C2 (N1+) has no list of its own: no source describes grammar above N1.
const listLevel = (language, level) => language === 'ja' && level === 'C2' ? 'N1' : level;

// What the planner is told of each topic; sources and doubts about its level stay in the file. A topic with `regions`
// is offered only to learners of those regions.
export function topicsOfLevel(list, locale, level) {
  return (list?.levels?.[listLevel(baseLanguage(locale), level)] || [])
    .filter(item => !item.regions || item.regions.includes(locale))
    .map(({ id, topic, use }) => ({ id, topic, use }));
}

// The levels below, which the learner should have mastered: only a mistake in the learner's own writing brings one of their
// topics back. `use` is left out, since nothing is chosen from them for the story's sake.
export function topicsBelow(list, locale, level) {
  const language = baseLanguage(locale), order = ORDER[language] || CEFR;
  return order.slice(0, Math.max(order.indexOf(listLevel(language, level)), 0)).flatMap(lower => topicsOfLevel(list, locale, lower)).map(({ id, topic }) => ({ id, topic }));
}

// Returns (locale, level) => {level: topics, below: topics}. Without a readable list both are empty: the plan then has no
// grammar of its own choice, and generation goes on.
export function createGrammarTopics({ readFile }) {
  const lists = {};
  return (locale, level) => {
    const language = baseLanguage(locale);
    try {
      const list = lists[language] ||= JSON.parse(readFile(`data/grammar-topics/${language}.json`));
      return { level: topicsOfLevel(list, locale, level), below: topicsBelow(list, locale, level) };
    } catch { return { level: [], below: [] }; }
  };
}
