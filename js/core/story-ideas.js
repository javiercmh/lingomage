// Story ideas offered in Create, by reading level (PED-011). Up to B2 the themes follow published curricula and exam
// specifications (docs/research/topics-by-level.md); at C1 and C2, where these name few topics or none, they are ours.
// The English wording is the key of its translations (js/i18n/), and the idea is sent as the story's topic.
export const STORY_IDEAS = {
  A1: {
    food: ['Ordering food at a restaurant', 'Breakfast at a café', 'A favorite dish'],
    shopping: ['Buying new clothes', 'Buying fruit at the market', 'Looking for a gift'],
    town: ['Asking for directions', 'A ride on the bus', 'A walk through town'],
    home: ['A new apartment', 'Lost keys at home'],
    people: ['Meeting a new neighbor', 'A Sunday with the family'],
    daily: ['A normal morning', 'Plans for the weekend'],
    leisure: ['A day at the park', 'A new hobby'],
    travel: ['Arriving at a hotel', 'Packing a suitcase'],
    services: ['At the pharmacy', 'A package at the post office'],
    class: ['First day in a language class'],
    work: ['First day at a new job'],
    weather: ['A rainy day']
  },
  A2: {
    health: ['A visit to the doctor', 'Sick on the day of a party'],
    phone: ['A call from a wrong number', 'A message to the wrong person'],
    celebrations: ['A surprise party', 'An invitation to a wedding', 'A local festival'],
    travel: ['A weekend trip', 'A missed train', 'Lost luggage'],
    food: ['Cooking dinner for friends', 'A family recipe', 'A mix-up at a restaurant'],
    home: ['Moving to a new home', 'Sharing chores with a roommate', 'Something breaks at home'],
    shopping: ['Returning a purchase', 'A find at the flea market'],
    work: ['A job interview'],
    culture: ['A visit to a museum', 'A night at the theater'],
    learning: ['Learning a language with a friend'],
    nature: ['A hike in the mountains'],
    people: ['An old friend from school']
  },
  B1: {
    travel: ['A trip that goes wrong', 'A conversation with a stranger on a train'],
    work: ['A change of career', 'A difficult customer'],
    relationships: ['An argument between friends', 'A family secret', 'Love at the wrong moment'],
    housing: ['Trouble with the neighbors', 'The search for an apartment'],
    media: ['A surprising story in the local news', 'A rumor on social media'],
    culture: ['A band’s first concert', 'A movie shoot in a small town', 'A tradition someone wants to change'],
    environment: ['The fight for an old tree', 'A storm in the village', 'A garden for the whole neighborhood'],
    places: ['From the big city to the countryside'],
    education: ['An exam that decides everything', 'A teacher nobody forgets'],
    technology: ['A day without a phone'],
    life: ['A very lucky day', 'A small accident with big consequences', 'A wallet full of money on the street']
  },
  B2: {
    society: ['A conflict between generations', 'Starting over in another culture', 'A town divided by a construction project'],
    work: ['A choice between career and family', 'A start-up in trouble', 'An unfair decision at work'],
    environment: ['A factory that pollutes the river', 'A village that runs out of water'],
    media: ['A journalist on a risky story', 'Fake news with real consequences'],
    science: ['A robot in the family', 'An experiment with an unexpected result'],
    arts: ['A forged painting', 'A return to the stage after many years'],
    consumption: ['A year without buying anything new'],
    health: ['A hard decision at the hospital'],
    history: ['Letters from another time'],
    politics: ['An unlikely candidate for mayor']
  },
  C1: {
    justice: ['A lawyer who doubts a client', 'A witness who changes the story'],
    ethics: ['A promise that should be broken', 'The price of telling the truth'],
    science: ['A discovery nobody wants to hear about'],
    arts: ['A novel based on someone else’s life', 'An honest review of a friend’s work'],
    power: ['A politician’s last day in office', 'A company that hides its mistake'],
    society: ['What an inheritance does to a family', 'Coming home to a place that has changed', 'A privilege someone starts to question'],
    memory: ['One event remembered in two ways'],
    belief: ['A crisis of faith', 'A ritual that has lost its meaning']
  },
  C2: {
    chance: ['A life shaped by a coincidence'],
    language: ['The last speaker of a language', 'A word that cannot be translated'],
    identity: ['Living under someone else’s name'],
    truth: ['A lie everyone needs to believe'],
    conscience: ['Guilt without a crime', 'The conscience of someone who only obeyed'],
    freedom: ['The freedom to disappear'],
    time: ['A conversation that comes years too late'],
    art: ['A masterpiece left unfinished'],
    history: ['A revolution told by the losing side', 'A city that would rather forget'],
    progress: ['A craft that is dying out', 'The price of a perfect society'],
    solitude: ['Silence as a way of life']
  }
};
// Japanese levels share the list of the CEFR level their stories are written like (docs/research/level-descriptors.md).
const JLPT = { N5: 'A1', N4: 'A2', N3: 'B1', N2: 'B2', N1: 'C1' };
export const cefrLevel = level => JLPT[level] || level;
// How a level is written on screen. Japanese C2 reads N1+; its saved and prompted ID stays C2 (docs/languages/japanese.md).
export const levelName = (language, level) => level === 'C2' && String(language || '').startsWith('ja') ? 'N1+' : level || '';

// The ideas in the languages that can be learned: the same wordings as in the interface catalogs, loaded when needed.
const catalogs = { en: {} };
const baseOf = language => String(language || '').split('-')[0];
export async function loadIdeaWordings(language) {
  const code = baseOf(language);
  if (code && !catalogs[code]) catalogs[code] = (await import(`../i18n/${code}.js`)).default;
}
// An idea in a loaded language, else null.
export const ideaWording = (language, text) => catalogs[baseOf(language)] ? catalogs[baseOf(language)][text] || text : null;

export function ideasFor(level) {
  return Object.entries(STORY_IDEAS[cefrLevel(level)] || {}).flatMap(([theme, ideas]) => ideas.map(text => ({ theme, text })));
}

// A few ideas for a level, each from another theme where possible. Ideas in `seen` (shown before) come last, and those
// in `used` (already the learner's stories) only when nothing else is left.
export function pickIdeas(level, { count = 3, seen = new Set(), used = new Set(), random = Math.random } = {}) {
  const rank = ({ text }) => used.has(text) ? 2 : seen.has(text) ? 1 : 0;
  const left = ideasFor(level).map(idea => ({ idea, order: rank(idea) + random() })).sort((a, b) => a.order - b.order).map(entry => entry.idea);
  const picked = [];
  while (picked.length < count && left.length) {
    const next = left.findIndex(idea => rank(idea) === rank(left[0]) && !picked.some(other => other.theme === idea.theme));
    picked.push(...left.splice(Math.max(next, 0), 1));
  }
  return picked.map(idea => idea.text);
}
