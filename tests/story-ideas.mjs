// Story ideas in Create (PED-011): the list, the choice of four, and how they share the story field with the learner.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadFactory, stubDom } from './support/factory-harness.mjs';
import { ideasFor, pickIdeas } from '../js/core/story-ideas.js';
import { configureLanguage, t } from '../js/core/i18n.js';

const createStoryIdeas = await loadFactory('js/screens/story-ideas.js', 'createStoryIdeas');
const levels = Object.values(JSON.parse(readFileSync(new URL('../data/learning-profiles.json', import.meta.url), 'utf8')).standardizedLevels).flatMap(group => group.levels.map(level => level.id));

{ // Every level of every language offers at least three full rounds of four; no idea is listed twice.
  for (const level of new Set(levels)) assert(ideasFor(level).length >= 12, level);
  const all = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].flatMap(level => ideasFor(level).map(idea => idea.text));
  assert.equal(new Set(all).size, all.length);
  for (const text of all) assert(text.length <= 45, text);
  assert.deepEqual(ideasFor('N5'), ideasFor('A1')); assert.deepEqual(ideasFor('N1'), ideasFor('C1')); assert.deepEqual(ideasFor(''), []);
}
{ // Four ideas from four themes; new ones before those shown, and the learner's stories last.
  const theme = Object.fromEntries(ideasFor('B1').map(idea => [idea.text, idea.theme])), texts = Object.keys(theme);
  for (let i = 0; i < 50; i++) { const picked = pickIdeas('B1'); assert.equal(new Set(picked.map(text => theme[text])).size, 4); }
  const fresh = texts.slice(0, 2), used = texts[5], seen = new Set(texts.filter(text => !fresh.includes(text) && text !== used));
  for (let i = 0; i < 50; i++) { const picked = pickIdeas('B1', { seen, used: new Set([used]) }); assert(fresh.every(text => picked.includes(text)) && !picked.includes(used)); }
}
function harness({ level = 'A1', stories = [], topic = '' } = {}) {
  const { $, document } = stubDom(); globalThis.document = document; document.createElementNS ||= (namespace, tag) => document.createElement(tag);
  $('difficulty').value = level; $('topic').value = topic;
  const state = { stories, wordsLine: '' }, { renderStoryIdeas } = createStoryIdeas({ $, state }); renderStoryIdeas();
  return { $, renderStoryIdeas, buttons: () => $('story-ideas-list').children, shown: () => $('story-ideas-list').children.map(button => button.dataset.idea),
    hidden: () => $('story-ideas').hidden, undo: () => $('topic-undo').dispatch('click'), replaced: () => !$('topic-undo').hidden,
    words: line => { state.wordsLine = line; $('topic').value = `${$('topic').value}\n${line}`; renderStoryIdeas(); }, pressed: () => $('story-ideas-list').children.filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.dataset.idea), more: () => $('story-ideas-more').dispatch('click'), type: value => { $('topic').value = value; return $('topic').dispatch('input'); } };
}
{ // A tap fills the field, another idea replaces it, and a second tap empties it. The line of words from Profile stays.
  const h = harness(), [first, second] = h.buttons(), topic = h.$('topic');
  await first.dispatch('click'); assert.equal(topic.value, first.dataset.idea); assert.deepEqual(h.pressed(), [first.dataset.idea]); assert.equal(h.replaced(), false);
  h.words('Words: das Tau'); await second.dispatch('click');
  assert.equal(topic.value, `${second.dataset.idea}\nWords: das Tau`); assert.deepEqual(h.pressed(), [second.dataset.idea]);
  await second.dispatch('click'); assert.equal(topic.value, '\nWords: das Tau'); assert.deepEqual(h.pressed(), []);
}
{ // The learner's own text never hides the ideas. An idea replaces all of it, and Undo or a second tap brings it back, also after trying several.
  const own = 'A cat\n\nIt bakes bread', h = harness(), [first, second] = h.buttons(), topic = h.$('topic');
  await h.type(own); assert.equal(h.hidden(), false); assert.deepEqual(h.pressed(), []);
  await first.dispatch('click'); assert.equal(topic.value, first.dataset.idea); assert.equal(h.replaced(), true);
  await second.dispatch('click'); await h.undo(); assert.equal(topic.value, own); assert.equal(h.replaced(), false); assert.deepEqual(h.pressed(), []);
  await first.dispatch('click'); await second.dispatch('click'); await second.dispatch('click'); assert.equal(topic.value, own);
  h.words('Words: das Tau'); await first.dispatch('click'); assert.equal(topic.value, `${first.dataset.idea}\nWords: das Tau`);
  await h.undo(); assert.equal(topic.value, `${own}\nWords: das Tau`);
}
{ // An edited idea is the learner's own text. So is an idea they typed themselves: a tap then marks it and keeps it.
  const h = harness(), [first, second] = h.buttons(), topic = h.$('topic');
  await h.type('A cat'); await first.dispatch('click'); await h.type(`${first.dataset.idea} with a cat`);
  assert.deepEqual(h.pressed(), []); assert.equal(h.replaced(), false);
  await second.dispatch('click'); await h.undo(); assert.equal(topic.value, `${first.dataset.idea} with a cat`);
  await h.type(first.dataset.idea); assert.deepEqual(h.pressed(), []); await first.dispatch('click');
  assert.equal(topic.value, first.dataset.idea); assert.equal(h.replaced(), false);
}
{ // Another level or other ideas leave the field as it is, and the learner's own text can still come back.
  const h = harness(), topic = h.$('topic'); await h.type('A cat'); const idea = h.shown()[0]; await h.buttons()[0].dispatch('click');
  h.$('difficulty').value = 'C1'; h.renderStoryIdeas(); assert.equal(topic.value, idea); assert.deepEqual(h.pressed(), []); assert.equal(h.replaced(), true);
  await h.more(); assert.equal(topic.value, idea); await h.buttons()[1].dispatch('click'); await h.undo(); assert.equal(topic.value, 'A cat');
}
{ // No level: no ideas. A locked form: they cannot be tapped. Another level: other ideas, with the field untouched.
  const h = harness({ level: '' }); assert.equal(h.hidden(), true);
  h.$('difficulty').value = 'C2'; h.renderStoryIdeas(); assert.equal(h.hidden(), false); assert.equal(h.shown().length, 4);
  const c2 = new Set(ideasFor('C2').map(idea => idea.text)); assert(h.shown().every(text => c2.has(text)));
  h.$('topic').disabled = true; h.renderStoryIdeas(); assert.equal(h.hidden(), false); assert(h.buttons().every(button => button.disabled));
}
{ // Other ideas goes through the whole list before any returns, and never repeats a round at once.
  const h = harness({ level: 'A2' }), seen = new Set(h.shown());
  for (let round = 1; round < 6; round++) { await h.more(); h.shown().forEach(text => { assert(!seen.has(text), text); seen.add(text); }); }
  assert.equal(seen.size, 24); const last = h.shown(); await h.more(); assert(h.shown().every(text => !last.includes(text)));
}
{ // Ideas follow the App language, and one already written is not offered again.
  configureLanguage('es', (await import('../js/i18n/es.js')).default);
  const done = t(ideasFor('N5')[0].text), h = harness({ level: 'N5', stories: [{ topic: done }, {}] });
  assert.notEqual(done, ideasFor('N5')[0].text);
  for (let round = 1; round < 12; round++) { assert(!h.shown().includes(done)); await h.more(); }
  configureLanguage('en');
}
{ // Drawings belong to an idea, use only plain shapes, and take every color from the card.
  const { IDEA_ART } = await import('../js/core/idea-art.js'), all = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].flatMap(level => ideasFor(level).map(idea => idea.text)));
  const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  for (const text of all) assert(IDEA_ART[text], `no drawing: ${text}`);
  for (const [text, { hue, svg }] of Object.entries(IDEA_ART)) {
    assert(all.has(text), text); assert(css.includes(`.story-idea[data-hue="${hue}"]`), hue);
    for (const [, tag] of svg.matchAll(/<(\w+)/g)) assert(/^(path|rect|circle|ellipse|line|polyline|polygon|g)$/.test(tag), `${text}: ${tag}`);
    for (const [, color] of svg.matchAll(/(?:fill|stroke)="([^"]*)"/g)) assert(/^(none|var\(--art-(main|deep|light|pop|ink)\))$/.test(color), `${text}: ${color}`);
  }
}
console.log('Story ideas passed.');
