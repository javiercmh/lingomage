// What the language plan chooses from (PED-004), by level: the grammar topics of data/grammar-topics/<language>.json and the
// communicative goals of data/communicative-goals/goals.json, one list for all languages. Compiled from curricula and exam
// specifications and not reviewed by teachers (docs/research/grammar-by-level.md, docs/research/communicative-goals.md).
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

// The goals are listed by CEFR level; the Japan Foundation links N5 to A1, N4 to A2, N3 to A2 or B1, N2 to B1 or B2 and N1 to B2 or C1.
const GOAL_LEVEL = { N5: 'A1', N4: 'A2', N3: 'B1', N2: 'B2', N1: 'C1' };
export const goalsOfLevel = (list, level) => (list?.levels?.[GOAL_LEVEL[level] || level] || []).map(({ id, goal }) => ({ id, goal }));

// Returns (locale, level) => {level: topics, below: topics, goals}. What cannot be read is empty: the plan then has no grammar
// or goal of its own choice, and generation goes on.
export function createGrammarTopics({ readFile }) {
  const lists = {};
  const read = name => { try { return lists[name] ||= JSON.parse(readFile(name)); } catch { return null; } };
  return (locale, level) => {
    const list = read(`data/grammar-topics/${baseLanguage(locale)}.json`);
    return { level: topicsOfLevel(list, locale, level), below: topicsBelow(list, locale, level), goals: goalsOfLevel(read('data/communicative-goals/goals.json'), level) };
  };
}
