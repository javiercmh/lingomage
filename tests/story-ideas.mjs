// Story ideas in Create (PED-011): the list, the choice of four, and how they share the story field with the learner.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadFactory, stubDom } from './support/factory-harness.mjs';
import { ideasFor, ideaWording, loadIdeaWordings, pickIdeas } from '../js/core/story-ideas.js';
import { IDEA_KANA } from '../js/core/idea-kana.js';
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
await Promise.all(['de', 'es', 'ja'].map(loadIdeaWordings));
function harness({ level = 'A1', language = 'de', stories = [], topic = '', kanaIdeas = false } = {}) {
  const { $, document } = stubDom(); globalThis.document = document; document.createElementNS ||= (namespace, tag) => document.createElement(tag);
  $('difficulty').value = level; $('language').value = language; $('topic').value = topic;
  const saved = [], state = { stories, wordsLine: '', kanaIdeas }, ideas = createStoryIdeas({ $, state, trySaveSettings: () => saved.push(state.kanaIdeas) }); ideas.renderStoryIdeas();
  const buttons = () => $('story-ideas-list').children, set = (id, value) => { $(id).value = value; ideas.renderStoryIdeas(); };
  return { $, ...ideas, saved, set, buttons, document, shown: () => buttons().map(button => button.dataset.idea), text: () => $('topic').value,
    tap: index => buttons()[index].dispatch('click'), undo: () => $('topic-undo').dispatch('click'), back: () => $('topic-back').dispatch('click'), replaced: () => !$('topic-undo').hidden,
    words: line => { state.wordsLine = line; $('topic').value = `${$('topic').value}\n${line}`; ideas.renderStoryIdeas(); }, pressed: () => buttons().filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.dataset.idea),
    more: () => $('story-ideas-more').dispatch('click'), type: value => { $('topic').value = value; return $('topic').dispatch('input'); },
    hidden: () => ['story-ideas', 'create-language-part', 'create-level-part', 'create-summary', 'topic-idea', 'topic-back'].map(id => $(id).hidden) };
}
const CLOSED = [false, false, false, true, true, true], OPEN = [true, true, true, false, false, false];
{ // A tap writes the idea in the language being learned and folds away everything else. The card keeps the meaning in the App language.
  const h = harness(), [first] = h.shown(); assert.deepEqual(h.hidden(), CLOSED); assert.equal(h.ideaOpen(), false); assert.equal(h.$('topic-label').textContent, 'Or write your own');
  await h.tap(0); assert.equal(h.text(), ideaWording('de', first)); assert.notEqual(h.text(), first); assert.deepEqual(h.hidden(), OPEN); assert.equal(h.ideaOpen(), true);
  assert.equal(h.$('topic').getAttribute('lang'), 'de'); assert.equal(h.$('topic-idea').children.at(-1).textContent, first);
  assert.equal(h.$('topic-label').textContent, 'Make it yours'); assert(h.$('story-form').classList.contains('idea-open')); assert.equal(h.document.activeElement, h.$('topic-back'));
  h.$('story-form').hidden = true; assert.equal(h.ideaOpen(), false, 'nothing for Back to close while a story is written');
}
{ // Language and level open again on request, and another language rewrites an idea that was not edited.
  const h = harness(), [first] = h.shown(); await h.tap(0); await h.$('create-change').dispatch('click');
  assert.deepEqual(h.hidden(), [true, false, false, false, false, false]); assert.equal(h.$('create-change').getAttribute('aria-expanded'), 'true');
  h.set('language', 'ja'); assert.equal(h.text(), ideaWording('ja', first)); h.set('language', 'en'); assert.equal(h.text(), first);
  h.set('difficulty', ''); await h.$('create-change').dispatch('click'); assert.equal(h.$('create-level-part').hidden, false, 'a missing level stays visible');
  h.set('difficulty', 'A1'); await h.type('My text'); h.set('language', 'es'); assert.equal(h.text(), 'My text'); assert.equal(h.$('topic').getAttribute('lang'), null);
}
{ // After a change of level, the picked idea is still in the row to go back to.
  const h = harness(), [first] = h.shown(); await h.tap(0); h.set('difficulty', 'C1'); await h.back();
  assert.deepEqual(h.pressed(), [first]); assert.equal(h.shown().length, 4); assert.equal(h.shown()[0], first);
}
{ // Going back keeps the text and the picked idea, edited or not; the same idea opens again as it was.
  const h = harness(), [first] = h.shown(); await h.tap(0); await h.type('Anna im Restaurant'); await h.back();
  assert.deepEqual(h.hidden(), CLOSED); assert.deepEqual(h.pressed(), [first]); assert.equal(h.text(), 'Anna im Restaurant'); assert.equal(h.document.activeElement, h.buttons()[0]);
  await h.tap(0); assert.equal(h.text(), 'Anna im Restaurant'); assert.deepEqual(h.hidden(), OPEN); assert.equal(h.replaced(), false);
  await h.type(''); assert.deepEqual(h.hidden(), OPEN, 'an empty field while writing stays open'); h.closeIdea(); assert.deepEqual(h.pressed(), []); assert.equal(h.$('topic-label').textContent, 'Or write your own');
}
{ // The learner's own text comes back with Undo, also after trying several ideas. An untouched idea is not worth keeping.
  const own = 'A cat\n\nIt bakes bread', h = harness(); await h.type(own); assert.deepEqual(h.hidden(), CLOSED); assert.deepEqual(h.pressed(), []);
  await h.tap(0); assert.equal(h.replaced(), true); await h.back(); await h.tap(1); assert.equal(h.text(), ideaWording('de', h.shown()[1]));
  await h.undo(); assert.equal(h.text(), own); assert.equal(h.replaced(), false); assert.deepEqual(h.hidden(), CLOSED); assert.deepEqual(h.pressed(), []);
  const fresh = harness(); await fresh.tap(0); await fresh.back(); await fresh.tap(1); assert.equal(fresh.replaced(), false);
}
{ // An edited idea comes back with its own card.
  const h = harness(), [first] = h.shown(); await h.tap(0); await h.type('Anna'); await h.back(); await h.tap(1); await h.undo();
  assert.equal(h.text(), 'Anna'); assert.deepEqual(h.pressed(), [first]); assert.equal(h.$('topic-idea').children.at(-1).textContent, first); assert.deepEqual(h.hidden(), OPEN);
  await h.back(); await h.tap(1); await h.type('Something else'); assert.equal(h.replaced(), false, 'typing settles it');
}
{ // The line of words from Profile stays, and never counts as the learner's text.
  const h = harness(), line = 'Words: das Tau'; await h.tap(0); h.words(line); assert.deepEqual(h.hidden(), OPEN);
  await h.back(); await h.tap(1); assert.equal(h.text(), `${ideaWording('de', h.shown()[1])}\n${line}`); assert.equal(h.replaced(), false);
}
{ // Text from elsewhere, such as a saved request, is not the picked idea.
  const h = harness(); await h.tap(0); h.set('topic', 'Ein Markt'); assert.deepEqual(h.hidden(), CLOSED); assert.deepEqual(h.pressed(), []); assert.equal(h.text(), 'Ein Markt');
}
{ // No level: no ideas. A locked form: nothing can be tapped. Another level: other ideas, with the field untouched.
  const h = harness({ level: '' }); assert.equal(h.$('story-ideas').hidden, true); assert.equal(h.$('topic-label').textContent, 'What’s your story about?');
  h.set('difficulty', 'C2'); assert.equal(h.$('story-ideas').hidden, false); assert.equal(h.shown().length, 4);
  const c2 = new Set(ideasFor('C2').map(idea => idea.text)); assert(h.shown().every(text => c2.has(text)));
  await h.type('A cat'); h.set('difficulty', 'A1'); assert.equal(h.text(), 'A cat');
  h.$('topic').disabled = true; h.renderStoryIdeas(); assert(h.buttons().every(button => button.disabled)); for (const id of ['topic-back', 'topic-undo', 'create-change']) assert(h.$(id).disabled, id);
}
{ // Other ideas goes through the whole list before any returns, and never repeats a round at once.
  const h = harness({ level: 'A2' }), seen = new Set(h.shown());
  for (let round = 1; round < 6; round++) { await h.more(); h.shown().forEach(text => { assert(!seen.has(text), text); seen.add(text); }); }
  assert.equal(seen.size, 24); const last = h.shown(); await h.more(); assert(h.shown().every(text => !last.includes(text)));
}
{ // Cards follow the App language. An idea already written is not offered again, whether saved in the language learned or, as before, in the App language.
  configureLanguage('es', (await import('../js/i18n/es.js')).default);
  const [one, two] = ideasFor('N5').map(idea => idea.text), h = harness({ level: 'N5', language: 'ja', stories: [{ topic: t(one) }, { topic: `${ideaWording('ja', two)}\nWords` }, {}] });
  assert.equal(h.buttons()[0].children.at(-1).textContent, t(h.shown()[0])); assert.notEqual(t(one), one);
  for (let round = 1; round < 11; round++) { if (round < 5) assert(!h.shown().includes(one) && !h.shown().includes(two)); await h.more(); }
  configureLanguage('en');
}
{ // Kana versions say what the kanji versions say: the same kana in the same order, and a reading wherever there is kanji.
  const all = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].flatMap(level => ideasFor(level).map(idea => idea.text)), han = /\p{Script=Han}/u;
  assert.deepEqual(Object.keys(IDEA_KANA), all.filter(text => han.test(ideaWording('ja', text))));
  for (const [text, kana] of Object.entries(IDEA_KANA)) {
    assert(/^[\p{Script=Hiragana}\p{Script=Katakana}ーA-Z ]+$/u.test(kana), kana);
    assert(new RegExp(`^${ideaWording('ja', text).replace(/\p{Script=Han}+/gu, '[ぁ-ん]+')}$`, 'u').test(kana.replaceAll(' ', '')), `${text}: ${kana}`);
  }
}
{ // Japanese starts in kanji at every level. The switch changes the idea's own words, is remembered, and never reaches the request.
  const pick = async options => { const h = harness({ level: 'N5', language: 'ja', ...options }); while (!IDEA_KANA[h.shown()[0]]) await h.more(); await h.tap(0); return { ...h, idea: h.shown()[0] }; };
  const script = h => h.$('topic-script').hidden ? '' : h.$('topic-kana').getAttribute('aria-pressed') === 'true' ? 'kana' : 'kanji';
  const h = await pick(), kanji = ideaWording('ja', h.idea), kana = IDEA_KANA[h.idea];
  assert.equal(h.text(), kanji); assert.equal(script(h), 'kanji');
  await h.$('topic-kana').dispatch('click'); assert.equal(h.text(), kana); assert.equal(script(h), 'kana'); assert.deepEqual(h.saved, [true]); assert.equal(h.storyTopic(), kanji);
  await h.type(`${kana}、京都で`); assert.equal(script(h), 'kana'); assert.equal(h.storyTopic(), `${kanji}、京都で`);
  await h.$('topic-kanji').dispatch('click'); assert.equal(h.text(), `${kanji}、京都で`); assert.deepEqual(h.saved, [true, false]);
  await h.type('京都で'); assert.equal(script(h), '', 'nothing left to switch'); assert.equal(h.storyTopic(), '京都で');
  const next = await pick({ kanaIdeas: true }); assert.equal(next.text(), IDEA_KANA[next.idea]); assert.equal(script(next), 'kana');
  next.set('language', 'de'); assert.equal(next.text(), ideaWording('de', next.idea)); assert.equal(script(next), ''); assert.deepEqual(next.saved, []);
  await next.back(); assert.equal(script(next), '');
}
{ // Drawings belong to an idea, use only plain shapes, and take every color from the card.
  const { IDEA_ART } = await import('../js/core/idea-art.js'), all = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].flatMap(level => ideasFor(level).map(idea => idea.text)));
  const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  for (const text of all) assert(IDEA_ART[text], `no drawing: ${text}`);
  const { drawingView } = await import('../js/screens/story-ideas.js');
  for (const [text, { hue, svg, box }] of Object.entries(IDEA_ART)) {
    const [, , , height] = drawingView(box).split(' ').map(Number), tall = box[3] / height * 56; // in a band of 56px
    assert(tall > 44 && tall < 51, `${text}: drawn ${tall}px tall`);
    assert(all.has(text), text); assert(css.includes(`:is(.story-idea, .topic-idea)[data-hue="${hue}"]`), hue);
    for (const [, tag] of svg.matchAll(/<(\w+)/g)) assert(/^(path|rect|circle|ellipse|line|polyline|polygon|g)$/.test(tag), `${text}: ${tag}`);
    for (const [, color] of svg.matchAll(/(?:fill|stroke)="([^"]*)"/g)) assert(/^(none|var\(--art-(main|deep|light|pop|ink)\))$/.test(color), `${text}: ${color}`);
  }
}
console.log('Story ideas passed.');
