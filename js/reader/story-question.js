// Reader → Check yourself (PED-007): a button beside New chapter opens one question about what happened in the
// chapter. The learner answers in their own words with a few words from the story, then compares with the story's own
// sentences. Optional, never scored or corrected, and no AI request: what is typed stays in memory until the app closes.
import { japaneseSegments, findGlossaryMatches, stripRussianStress } from './reader-text.js';
import { sentenceRanges } from './reader-player.js';

const WORDS = 4;
export const storyQuestion = version => String(version?.languagePlan?.question || '').trim();
const fold = text => stripRussianStress(String(text || '')).trim().toLocaleLowerCase();

// Words to use: planned words that the finished text really has, then other noted words,
// from as many different sentences as possible. Returns [{word, start, end, ranges}] in story order.
export function questionWords(version, locale) {
  const text = version?.story || '', sentences = sentenceRanges(text, locale);
  const planned = new Set((version?.languagePlan?.vocabulary || []).map(item => fold(item.word)));
  const byWord = new Map();
  for (const match of findGlossaryMatches(text, version?.glossary || [])) {
    const note = match.notes[0], key = fold(note?.word), sentence = sentences.find(([from, to]) => match.start >= from && match.start < to);
    if (!key || !sentence) continue;
    const item = byWord.get(key);
    // Both parts of a split verb, and repeats, count when they stand in the same sentence.
    if (item) { if (item.start === sentence[0]) item.ranges.push([match.start, match.end]); continue; }
    byWord.set(key, { word: note.word, start: sentence[0], end: sentence[1], ranges: [[match.start, match.end]], rank: planned.has(key) ? 0 : 1 });
  }
  const chosen = [], left = [...byWord.values()].sort((a, b) => a.rank - b.rank);
  while (chosen.length < WORDS && left.length) {
    const rank = left[0].rank;
    const index = Math.max(0, left.findIndex(item => item.rank === rank && !chosen.some(other => other.start === item.start)));
    chosen.push(...left.splice(index, 1));
  }
  return chosen.sort((a, b) => a.ranges[0][0] - b.ranges[0][0]);
}

// The story's sentences that hold those words, each once, with the words' places in them.
export function questionSentences(words) {
  const found = new Map();
  for (const { start, end, ranges } of words) {
    if (!found.has(start)) found.set(start, { start, end, ranges: [] });
    found.get(start).ranges.push(...ranges);
  }
  return [...found.values()].sort((a, b) => a.start - b.start);
}

// One sentence with its words marked and, for Japanese, the readings saved with the chapter.
function sentenceNode(version, { start, end, ranges }, locale) {
  const line = document.createElement('p'); line.lang = locale;
  const parts = locale.startsWith('ja') ? japaneseSegments(version.story, version.storySegments) : [{ text: version.story }];
  let offset = 0;
  for (const part of parts) {
    const from = Math.max(start, offset), to = Math.min(end, offset + part.text.length), whole = to - from === part.text.length;
    const host = part.reading && whole ? document.createElement('ruby') : line;
    for (let at = from; at < to;) {
      const range = ranges.find(([a, b]) => at >= a && at < b);
      const stop = range ? Math.min(range[1], to) : Math.min(to, ...ranges.map(([a]) => a).filter(a => a > at));
      const text = version.story.slice(at, stop).replace(/\s*\n\s*/gu, ' ');
      if (range) { const mark = document.createElement('mark'); mark.textContent = text; host.append(mark); } else host.append(document.createTextNode(text));
      at = stop;
    }
    if (host !== line) { const reading = document.createElement('rt'); reading.textContent = part.reading; host.append(reading); line.append(host); }
    offset += part.text.length;
  }
  return line;
}

export function createStoryQuestion({ $ }) {
  const drafts = new Map(); // version id → typed text, for this session only
  let shown = null, words = [], open = false, comparing = false;

  function paint() {
    $('story-question-open').hidden = !shown;
    $('story-question-open').setAttribute('aria-expanded', String(Boolean(shown) && open));
    $('story-question').hidden = !shown || !open;
    $('story-question-compare').hidden = !words.length;
    $('story-question-compare').setAttribute('aria-expanded', String(comparing));
    $('story-question-sentences').hidden = !comparing || !words.length;
    $('story-question-sentences').replaceChildren(...(shown && comparing ? questionSentences(words).map(item => sentenceNode(shown.version, item, shown.locale)) : []));
  }
  // Repainted with the chapter, also when its notes arrive: an open card, its text and the comparison stay.
  function renderStoryQuestion(version, locale) {
    const question = storyQuestion(version);
    if (!question) { shown = null; words = []; paint(); return; }
    if (shown?.version.id !== version.id) { open = comparing = false; $('story-question-answer').value = drafts.get(version.id) || ''; }
    shown = { version, locale };
    $('story-question-text').textContent = question;
    $('story-question-answer').lang = locale;
    words = questionWords(version, locale);
    $('story-question-hint').hidden = !words.length;
    $('story-question-words').hidden = !words.length;
    $('story-question-words').replaceChildren(...words.map(item => { const chip = document.createElement('span'); chip.className = 'story-question-word'; chip.lang = locale; chip.setAttribute('role', 'listitem'); chip.textContent = item.word; return chip; }));
    paint();
  }
  $('story-question-open').addEventListener('click', () => {
    if (!shown) return;
    open = !open; paint();
    // Focus goes to the question, not the text field, so that no keyboard covers it; scroll only as far as needed.
    if (open) { $('story-question-text').focus({ preventScroll: true }); $('story-question').scrollIntoView({ block: 'nearest' }); }
  });
  $('story-question-answer').addEventListener('input', () => { if (shown) drafts.set(shown.version.id, $('story-question-answer').value); });
  $('story-question-compare').addEventListener('click', () => { if (shown) { comparing = !comparing; paint(); } });
  return { renderStoryQuestion };
}
