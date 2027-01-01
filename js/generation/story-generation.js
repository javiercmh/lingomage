
import { baseLanguage } from '../core/locales.js';
import { ASKED } from './prompts.js';
import { russianStressPositions, stripRussianStress } from '../reader/reader-text.js';

function canonicalScript(text, language) {
  const allowed = baseLanguage(language) === 'ru' ? /\p{Script=Cyrillic}/u : /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々〆]/u;
  return Array.from(text).every(char => !/\p{L}/u.test(char) || allowed.test(char));
}

// The plan's story facts (PED-004). They only help the writer, so a missing or misshapen part is dropped, never an error.
function decodeStory(value) {
  const note = item => (typeof item === 'string' ? item : item && typeof item === 'object' ? Object.values(item).filter(part => typeof part === 'string').join(': ') : '').trim().slice(0, 400);
  const notes = (items, maximum) => (Array.isArray(items) ? items : []).map(note).filter(Boolean).slice(0, maximum);
  const story = { names: notes(value?.names, 20), characters: notes(value?.characters, 8), goal: note(value?.goal), turn: note(value?.turn), payoff: note(value?.payoff), events: notes(value?.events, 12), openThread: note(value?.openThread) };
  const line = Object.fromEntries(['question', 'change', 'next', 'pattern'].map(key => [key, note(value?.storyline?.[key])]));
  if (line.question) story.storyline = line;
  return story.events.length ? story : null;
}

// topics: the grammar topics the planner could choose from (js/generation/grammar-topics.js). A focus is dropped unless it is
// one of the level, one of a level below that the plan lists as a gap, or what the plan says the learner asked for.
// A communicative goal must be on its list or asked for too; a missing or misshapen one is left out, never an error.
export function decodePlan(text, language, topics = {}) {
  const base = baseLanguage(language);
  let plan;
  try { plan = JSON.parse(String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')); }
  catch { throw Object.assign(new Error('The language plan was not valid JSON. Discard this attempt to plan again.'), { code: 'invalid_json' }); }
  const fields = (items, maximum, keys) => Array.isArray(items) && items.length <= maximum && items.every(item => item && keys.every(key => typeof item[key] === 'string' && item[key].trim() && item[key].length <= 600));
  // A model told to leave guidance empty may leave the field out; that is the same plan.
  if (plan && plan.guidance === undefined) plan.guidance = '';
  if (!plan || !fields(plan.vocabulary, 5, ['word', 'meaning']) || !fields(plan.grammar, 2, ['focus', 'explanation']) || typeof plan.guidance !== 'string' || plan.guidance.length > 3000) throw new Error('The language plan was incomplete or invalid. Discard this attempt to plan again.');
  if (['ja', 'ru'].includes(base) && plan.vocabulary.some(item => !canonicalScript(item.word, base))) throw new Error('Planned headwords must use canonical target-language script. Discard this attempt to plan again.');
  // PED-006: a Japanese headword may carry a kana reading for the warm-up's furigana. It is display support only, so an
  // unusable reading is dropped instead of failing the plan; the warm-up then shows the headword without furigana.
  // A Russian headword's reading is the word with its stress marked. It is kept as positions, as in vocabulary notes, and
  // only when it is otherwise the same word; the headword itself is always saved unmarked.
  const vocabulary = plan.vocabulary.map(item => {
    const entry = { word: item.word, meaning: item.meaning };
    const reading = typeof item.reading === 'string' ? item.reading.trim() : '';
    if (base === 'ja' && reading && reading.length <= 600 && /\p{Script=Han}/u.test(item.word) && /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(reading)) entry.reading = reading;
    if (base === 'ru') {
      entry.word = stripRussianStress(item.word).trim();
      const same = stripRussianStress(reading).toLowerCase() === entry.word.toLowerCase();
      const stress = russianStressPositions(same ? reading : item.word.trim());
      if (stress.length) entry.stress = stress;
    }
    return entry;
  });
  const story = decodeStory(plan.story);
  const has = (items, id) => (items || []).some(item => item?.id === id), gaps = (Array.isArray(plan.gaps) ? plan.gaps : []).map(gap => ({ id: gap?.topic }));
  const allowed = id => id === ASKED || has(topics.level, id) || has(topics.below, id) && has(gaps, id);
  const goal = plan.communicativeGoal, goalFocus = typeof goal?.focus === 'string' ? goal.focus.trim().slice(0, 300) : '';
  const communicativeGoal = goalFocus && (goal.topic === ASKED || has(topics.goals, goal.topic)) ? { topic: goal.topic, focus: goalFocus } : null;
  return { ...(communicativeGoal ? { communicativeGoal } : {}), vocabulary, grammar: plan.grammar.filter(item => allowed(item.topic)).map(item => ({ topic: item.topic, focus: item.focus, explanation: item.explanation })), guidance: plan.guidance, ...(story ? { story } : {}) };
}
