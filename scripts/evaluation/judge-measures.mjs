// Measures computed from a judge's answers (docs/evaluation/generation-tests/text-quality-measures.md, C9 to C12).
// Pure functions: the judge finds what is in a story, this code counts it. Development only.
const share = (part, whole) => whole > 0 ? part / whole : null;
const fold = value => String(value ?? '').trim().toLowerCase();

// C10, from J1: events = [{n, dependsOn: [n]}] in story order. Only links to an earlier listed event count.
export function causalStructure(events) {
  const list = Array.isArray(events) ? events : [];
  const position = new Map(list.map((event, index) => [String(event?.n), index]));
  const parents = list.map((event, index) => [...new Set((Array.isArray(event?.dependsOn) ? event.dependsOn : [])
    .map(n => position.get(String(n))).filter(other => other !== undefined && other < index))]);
  const children = list.map(() => []);
  parents.forEach((from, to) => from.forEach(index => children[index].push(to)));
  // Everything reachable from `start` along the links, the start included.
  const reach = (start, next) => {
    const seen = new Set([start]), queue = [start];
    for (let item; (item = queue.shift()) !== undefined;) for (const other of next[item]) if (!seen.has(other)) { seen.add(other); queue.push(other); }
    return seen;
  };
  let chain = 0;
  if (list.length > 1) {
    const fromFirst = reach(0, children), toLast = reach(list.length - 1, parents);
    chain = [...fromFirst].filter(index => toLast.has(index)).length;
  }
  return {
    events: list.length,
    linked: share(parents.slice(1).filter(from => from.length).length, list.length - 1),
    chain: list.length > 1 ? chain / list.length : null,
    isolated: list.filter((_, index) => !parents[index].length && !children[index].length).length
  };
}

export const EPISODE_ELEMENTS = ['setting', 'initiatingEvent', 'initiatingState', 'goal', 'attempt', 'outcome', 'reactingState'];
// C11, from J2.
export function episodeStructure(elements) {
  const present = key => Boolean(elements?.[key]?.present);
  return {present: EPISODE_ELEMENTS.filter(present).length, complete: ['goal', 'attempt', 'outcome'].every(present)};
}

// C12, from J7: one feeling list per story. Feelings are free words, so `distinct` counts wordings, not emotions.
export function emotionalRange(stories) {
  const all = stories.flat();
  const holding = test => share(stories.filter(feelings => feelings.some(item => test(fold(item?.valence)))).length, stories.length);
  return {
    stories: stories.length,
    feelings: all.length,
    distinct: new Set(all.map(item => fold(item?.feeling)).filter(Boolean)).size,
    negative: holding(value => value === 'negative'),
    negativeOrMixed: holding(value => value === 'negative' || value === 'mixed')
  };
}

// C9, from J5 and J10, for stories on one topic: the size of the largest group of stories that share a value, and the
// number of different values. Turn type and ending have fixed answers. Object and relationship are free words, so they
// count only after a judge has given equal ones the same label.
export function sameness(stories, keys = ['turn', 'ending', 'object', 'relationship']) {
  return Object.fromEntries(keys.map(key => {
    const counts = new Map();
    for (const story of stories) { const value = fold(story?.[key]); if (value) counts.set(value, (counts.get(value) || 0) + 1); }
    const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
    return [key, {stories: total, shared: total ? Math.max(...counts.values()) : 0, distinct: counts.size}];
  }));
}
