// Create: a few ideas for the chosen story level (PED-011). They stay visible while the learner writes. A tap replaces
// the text in the story field, except the line of words picked in Profile; the learner's own text comes back with Undo
// or a second tap.
import { t } from '../core/i18n.js';
import { IDEA_ART } from '../core/idea-art.js';
import { STORY_IDEAS, ideasFor, pickIdeas } from '../core/story-ideas.js';

// The drawing of an idea, in the colors of its card. The markup is the app's own.
function ideaDrawing(text, card) {
  const art = IDEA_ART[text];
  if (!art) return [];
  card.dataset.hue = art.hue;
  const drawing = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  drawing.setAttribute('viewBox', '0 0 108 56'); drawing.setAttribute('aria-hidden', 'true'); drawing.innerHTML = art.svg;
  return [drawing];
}

export function createStoryIdeas({ $, state }) {
  const topic = $('topic'), section = $('story-ideas'), list = $('story-ideas-list'), more = $('story-ideas-more');
  const wordings = new Map(Object.values(STORY_IDEAS).flatMap(themes => Object.values(themes).flat()).map(text => [t(text), text]));
  let level = '', seen = new Set(), shown = [];
  // The idea in the field, and the learner's own text it replaced.
  let picked = '', draft = '';
  const isWords = line => Boolean(state.wordsLine) && line === state.wordsLine;
  const written = () => topic.value.split('\n').filter(line => !isWords(line)).join('\n').trim();
  function write(text) {
    topic.value = [text, ...topic.value.split('\n').filter(isWords)].join('\n');
  }
  function restore() {
    write(draft); picked = draft = ''; sync();
  }
  function choose(text) {
    sync();
    if (picked === text) { restore(); return; }
    const own = picked ? '' : written();
    if (own && own !== text) draft = own;
    picked = text; write(text); sync();
  }
  function draw() {
    const used = new Set(state.stories.map(story => wordings.get(String(story.topic || '').split('\n')[0].trim())).filter(Boolean));
    // Once every idea was shown, they start again, without the ones on screen.
    if (ideasFor(level).every(({ text }) => seen.has(text) || used.has(text))) seen = new Set(shown);
    shown = pickIdeas(level, { seen, used });
    shown.forEach(text => seen.add(text));
    list.replaceChildren(...shown.map(text => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'story-idea';
      const label = document.createElement('span'); label.textContent = t(text);
      button.dataset.idea = t(text); button.append(...ideaDrawing(text, button), label);
      button.addEventListener('click', () => choose(t(text)));
      return button;
    }));
  }
  // An idea the learner edits becomes their own text.
  function sync() {
    if (picked && written() !== picked) picked = draft = '';
    $('topic-undo').hidden = !draft; $('topic-replaced').textContent = draft ? t('Topic replaced') : '';
    section.hidden = !level; more.disabled = topic.disabled;
    for (const button of list.children) { button.setAttribute('aria-pressed', String(button.dataset.idea === picked)); button.disabled = topic.disabled; }
  }
  // After a change of level, or of the field from elsewhere. Another level brings other ideas and leaves the field as it is.
  function renderStoryIdeas() {
    const chosen = $('difficulty').value;
    if (chosen !== level) {
      level = chosen; seen = new Set(); shown = [];
      if (level) draw(); else list.replaceChildren();
    }
    sync();
  }
  topic.addEventListener('input', sync);
  $('topic-undo').addEventListener('click', () => {
    const button = [...list.children].find(item => item.getAttribute('aria-pressed') === 'true');
    restore(); (button || more).focus();
  });
  more.addEventListener('click', () => { draw(); sync(); });
  return { renderStoryIdeas };
}
