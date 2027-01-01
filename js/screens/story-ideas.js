// Create: a few ideas for the chosen story level (PED-011), before the story field. A tap writes the idea in the
// language being learned and opens it: the ideas, language and level fold away, and one card holds the drawing, the
// meaning in the App language and the text to edit. Going back keeps both the text and the picked idea. The line of
// words picked in Profile always stays, and the learner's own text comes back with Undo.
import { t } from '../core/i18n.js';
import { IDEA_ART } from '../core/idea-art.js';
import { IDEA_KANA } from '../core/idea-kana.js';
import { STORY_IDEAS, ideasFor, ideaWording, loadIdeaWordings, pickIdeas } from '../core/story-ideas.js';

// The part of the canvas to show, so that every drawing is equally tall, centered and on the same ground.
export function drawingView([x, y, width, height]) {
  const scale = Math.min(50 / height, 118 / width), round = value => Math.round(value * 10) / 10;
  return [x + width / 2 - 60 / scale, y + height - 53 / scale, 120 / scale, 56 / scale].map(round).join(' ');
}
// The drawing of an idea, in the colors of its card. The markup is the app's own.
function ideaDrawing(text, card) {
  const art = IDEA_ART[text];
  if (!art) return [];
  card.dataset.hue = art.hue;
  const drawing = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  drawing.setAttribute('viewBox', drawingView(art.box)); drawing.setAttribute('aria-hidden', 'true'); drawing.innerHTML = art.svg;
  return [drawing];
}
function ideaLabel(text) {
  const label = document.createElement('span'); label.textContent = t(text);
  return label;
}

export function createStoryIdeas({ $, state, trySaveSettings = () => {} }) {
  const topic = $('topic'), section = $('story-ideas'), list = $('story-ideas-list'), more = $('story-ideas-more'), card = $('topic-idea');
  const all = Object.values(STORY_IDEAS).flatMap(themes => Object.values(themes).flat());
  let level = '', language = '', seen = new Set(), shown = [];
  // The picked idea, its text as it was written into the field, and what it replaced ({ text, picked }).
  let picked = '', filled = '', replaced = null;
  let open = false, choosing = false, last = '';
  const isWords = line => Boolean(state.wordsLine) && line === state.wordsLine;
  const written = () => topic.value.split('\n').filter(line => !isWords(line)).join('\n').trim();
  const standard = text => ideaWording(language, text) || t(text);
  const kana = text => language === 'ja' && IDEA_KANA[text] || '';
  // In Japanese, the script the learner chose last; kanji until then.
  const wording = text => state.kanaIdeas && kana(text) || standard(text);
  // The picked idea's own words in the other script, wherever they stand in the text. The learner's words stay as typed.
  const inScript = (text, toKana) => !kana(picked) ? text : toKana ? text.replace(standard(picked), () => kana(picked)) : text.replace(kana(picked), () => standard(picked));
  function useScript(toKana) {
    state.kanaIdeas = toKana; trySaveSettings();
    topic.value = inScript(topic.value, toKana); filled = wording(picked); last = written(); sync();
  }
  // What is sent: the idea in its usual spelling, so that kana is never taken for a mistake to practice.
  const storyTopic = () => inScript(topic.value, false).trim();
  // A catalog that cannot be read leaves the idea in the App language.
  const load = () => loadIdeaWordings(language).catch(error => console.error('Could not load the ideas', error));
  function write(text) {
    topic.value = [text, ...topic.value.split('\n').filter(isWords)].join('\n'); last = written();
  }
  const fill = text => { picked = text; filled = wording(text); write(filled); };
  async function choose(text) {
    if (ideaWording(language, text) === null) { await load(); if (topic.disabled) return; }
    if (picked !== text) {
      const own = written();
      replaced = own && own !== wording(text) && !(picked && own === filled) ? { text: own, picked } : replaced;
      fill(text);
    }
    open = true; choosing = false; sync(); $('topic-back').focus();
  }
  function undo() {
    const { text, picked: before } = replaced;
    picked = before; filled = before ? wording(before) : ''; replaced = null; write(text);
    if (!picked) open = false;
    sync(); (open ? $('topic-back') : more).focus();
  }
  function closeIdea() {
    if (!open) return;
    open = false;
    if (!shown.includes(picked)) { shown = [picked, ...shown.slice(0, -1)]; paint(); } // after a change of level
    sync();
    ([...list.children].find(button => button.dataset.idea === picked) || more).focus();
  }
  function draw() {
    const known = new Map(all.flatMap(text => [[t(text), text], [standard(text), text]]));
    const used = new Set(state.stories.map(story => known.get(String(story.topic || '').split('\n')[0].trim())).filter(Boolean));
    // Once every idea was shown, they start again, without the ones on screen.
    if (ideasFor(level).every(({ text }) => seen.has(text) || used.has(text))) seen = new Set(shown);
    shown = pickIdeas(level, { seen, used });
    shown.forEach(text => seen.add(text));
    paint();
  }
  function paint() {
    list.replaceChildren(...shown.map(text => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'story-idea'; button.dataset.idea = text;
      button.append(...ideaDrawing(text, button), ideaLabel(text));
      button.addEventListener('click', () => choose(text));
      return button;
    }));
  }
  function sync() {
    if (!open && !written()) picked = '';
    if (!picked) open = false;
    const locked = topic.disabled;
    $('story-form').classList.toggle('idea-open', open);
    $('create-summary').hidden = !open;
    for (const id of ['create-language-part', 'create-level-part']) $(id).hidden = open && !choosing && Boolean(level);
    $('create-change').textContent = choosing ? t('Done') : t('Change'); $('create-change').setAttribute('aria-expanded', String(choosing));
    section.hidden = !level || open; more.disabled = locked;
    for (const button of list.children) { button.setAttribute('aria-pressed', String(button.dataset.idea === picked)); button.disabled = locked; }
    $('topic-label').textContent = picked ? t('Make it yours') : level ? t('Or write your own') : t('What’s your story about?');
    $('topic-undo').hidden = !replaced; $('topic-replaced').textContent = replaced ? t('Topic replaced') : '';
    $('topic-back').hidden = !open;
    for (const id of ['topic-undo', 'topic-back', 'create-change']) $(id).disabled = locked;
    card.hidden = !open;
    const inKana = Boolean(kana(picked)) && topic.value.includes(kana(picked));
    $('topic-script').hidden = !open || !kana(picked) || !inKana && !topic.value.includes(standard(picked));
    for (const [id, on] of [['topic-kanji', !inKana], ['topic-kana', inKana]]) { $(id).setAttribute('aria-pressed', String(on)); $(id).disabled = locked; }
    if (open && card.dataset.idea !== picked) { card.dataset.idea = picked; card.replaceChildren(...ideaDrawing(picked, card), ideaLabel(picked)); }
    if (picked && written() === filled && ideaWording(language, picked) !== null) topic.setAttribute('lang', language); else topic.removeAttribute('lang');
  }
  // After a change of language or level, or of the field from elsewhere. Another level brings other ideas and leaves
  // the field as it is; another language rewrites an idea the learner has not edited.
  function renderStoryIdeas() {
    if (written() !== last) { picked = ''; replaced = null; last = written(); }
    const code = $('language').value, chosen = $('difficulty').value;
    if (code !== language) {
      language = code;
      const arrived = () => { if (language === code && picked && written() === filled) fill(picked); };
      if (ideaWording(code, all[0]) === null) load().then(() => { arrived(); sync(); }); else arrived();
    }
    if (chosen !== level) {
      level = chosen; seen = new Set(); shown = [];
      if (level) draw(); else list.replaceChildren();
    }
    sync();
  }
  topic.addEventListener('input', () => { last = written(); replaced = null; sync(); });
  $('topic-undo').addEventListener('click', undo);
  $('topic-back').addEventListener('click', closeIdea);
  $('create-change').addEventListener('click', () => { choosing = !choosing; sync(); });
  $('topic-kanji').addEventListener('click', () => useScript(false));
  $('topic-kana').addEventListener('click', () => useScript(true));
  more.addEventListener('click', () => { draw(); sync(); });
  return { closeIdea, ideaOpen: () => open && !$('story-form').hidden, renderStoryIdeas, storyTopic };
}
