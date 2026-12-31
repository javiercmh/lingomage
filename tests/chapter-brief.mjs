// Chapter brief: the goal and request chips under the reader title, the read-only brief sheet and its actions, the
// learning goal older chapters keep, and practice wishes in the idea or request.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bridge, loadFactory, deps, stubDom } from './support/factory-harness.mjs';
import { chapterDirection, chapterGoal, createStoryModel, withoutStoryIdea } from '../js/core/story-model.js';
import { createStoryMemory } from '../js/generation/story-memory.js';
import { createGenerationController } from '../js/generation/generation-controller.js';
import { chapterInstructions, PLAN_INSTRUCTIONS, polishInstructions, storyInstructions } from '../js/generation/prompts.js';
import { validStories } from '../js/core/workspace-storage.js';

const root = new URL('../', import.meta.url);
const css = fs.readFileSync(new URL('css/style.css', root), 'utf8');
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
const createChapterBrief = await loadFactory('js/reader/chapter-brief.js', 'createChapterBrief');
const createContinueFlow = await loadFactory('js/reader/continue-flow.js', 'createContinueFlow');
const createHelpCards = await loadFactory('js/reader/help-cards.js', 'createHelpCards');
const createReaderRequests = await loadFactory('js/reader/reader-requests.js', 'createReaderRequests');

// 1. Goal and direction: a version's own goal wins (even an empty one); older versions use the story's; the first
// chapter without a prompt shows its story idea, later chapters without one show nothing.
{
  const story = { topic: ' A bookshop mystery ', goal: 'Past tenses' };
  assert.equal(chapterGoal(story, { goal: ' Dative ' }), 'Dative');
  assert.equal(chapterGoal(story, { goal: '' }), '');
  assert.equal(chapterGoal(story, {}), 'Past tenses');
  assert.equal(chapterGoal({}, {}), '');
  assert.deepEqual(chapterDirection(story, { prompt: ' Add humor ' }, 2), { kind: 'prompt', text: 'Add humor' });
  assert.deepEqual(chapterDirection(story, { prompt: '' }, 0), { kind: 'idea', text: 'A bookshop mystery' });
  assert.deepEqual(chapterDirection(story, { prompt: '' }, 1), { kind: 'none', text: '' });
  assert.deepEqual(chapterDirection({ topic: '' }, {}, 0), { kind: 'none', text: '' });
  console.log('PASS chapter goal falls back to the story goal; direction is the prompt, else the first chapter’s story idea');
}

// 2. Chips: one line each with an ellipsis; hidden when empty; the whole row hides when both are empty.
{
  const rule = selector => css.match(new RegExp(`(^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[2] || '';
  const text = rule('.reader-brief-text');
  for (const declaration of ['white-space: nowrap', 'text-overflow: ellipsis', 'overflow: hidden', 'min-width: 0']) assert.ok(text.includes(declaration), declaration);
  assert.ok(rule('.reader-brief-chip').includes('min-height: 44px'));
  assert.ok(html.indexOf('id="reader-brief"') > html.indexOf('id="reader-title"') && html.indexOf('id="reader-brief"') < html.indexOf('id="reader-navigation-bar"'), 'brief sits between the title and the navigation row');

  const dom = stubDom();
  const chapters = [{ id: 'c1' }, { id: 'c2' }];
  const story = { id: 'S', topic: 'A bookshop mystery', goal: 'Past tenses' };
  const edits = [];
  const brief = createChapterBrief(deps({
    $: dom.$, state: {}, readerStory: () => story, pathChapters: () => chapters,
    showEditPanel: (...args) => edits.push(args)
  }, { strict: true }));

  brief.renderChapterBrief(story, chapters[0], { goal: 'Past tenses', prompt: '', difficulty: 'B1', scope: 'scene' });
  assert.equal(dom.$('reader-brief').hidden, false);
  assert.equal(dom.$('reader-brief-goal-text').textContent, 'Past tenses');
  assert.equal(dom.$('reader-brief-direction-text').textContent, 'A bookshop mystery');
  assert.equal(dom.$('reader-brief-direction-label').textContent, 'Story idea:');

  brief.renderChapterBrief(story, chapters[1], { goal: '', prompt: 'Marta finds the writer' });
  assert.equal(dom.$('reader-brief-goal').hidden, true);
  assert.equal(dom.$('reader-brief-direction').hidden, false);
  assert.equal(dom.$('reader-brief-direction-label').textContent, 'Story direction:');

  brief.renderChapterBrief({ id: 'T', topic: '' }, chapters[0], { prompt: '' });
  assert.equal(dom.$('reader-brief').hidden, true, 'imported text without idea or goal shows no brief');
  console.log('PASS brief chips: one line with ellipsis, goal and direction shown only when present, hidden for imported text');

  // 3. Sheet: read-only full text; Rewrite with these opens the panel filled in with what the sheet shows, which for
  // a first chapter without a request of its own includes the story idea.
  brief.renderChapterBrief(story, chapters[1], { goal: 'Dative', prompt: 'Marta finds the writer', difficulty: 'B1', scope: 'chapter' });
  await dom.$('reader-brief-direction').dispatch('click');
  assert.equal(dom.$('reader-brief-dialog').open, true);
  assert.equal(dom.$('reader-brief-title').textContent, 'Chapter 2');
  assert.equal(dom.$('reader-brief-subtitle').textContent, 'B1', 'the level alone, whatever length an older version was written in');
  assert.equal(dom.$('reader-brief-goal-full').textContent, 'Dative');
  assert.equal(dom.$('reader-brief-direction-heading').textContent, 'Story direction');
  assert.equal(dom.$('reader-brief-direction-full').textContent, 'Marta finds the writer');
  await dom.$('reader-brief-rewrite').dispatch('click');
  assert.equal(dom.$('reader-brief-dialog').open, false);
  assert.deepEqual(edits.at(-1), ['rewrite', 'append', { prompt: 'Marta finds the writer\nDative' }]);

  brief.renderChapterBrief(story, chapters[0], { goal: 'Past tenses', prompt: '' });
  await dom.$('reader-brief-goal').dispatch('click');
  assert.equal(dom.$('reader-brief-direction-heading').textContent, 'Story idea');
  assert.ok(!html.includes('reader-brief-continue') && !html.includes('id="rewrite-chapter"'), 'Rewrite lives in the brief sheet and the story menu; Continue is the one button below the story');
  assert.ok(rule('.reader-primary-actions').includes('justify-content: flex-end') && rule('.reader-primary-actions button').includes('width: auto'), 'Continue sits on the right below the story, sized to its label');
  await dom.$('reader-brief-rewrite').dispatch('click');
  assert.deepEqual(edits.at(-1), ['rewrite', 'append', { prompt: 'A bookshop mystery\nPast tenses' }], 'the first chapter\'s story idea fills the prompt with its goal');
  brief.renderChapterBrief(story, chapters[0], { goal: '', prompt: '' });
  await dom.$('reader-brief-direction').dispatch('click');
  await dom.$('reader-brief-rewrite').dispatch('click');
  assert.deepEqual(edits.at(-1), ['rewrite', 'append', { prompt: 'A bookshop mystery' }], 'an idea-only chapter fills the prompt with the idea: the sheet says it is filled in');
  console.log('PASS brief sheet shows the full goal and direction; Rewrite with these prefills the edit panel');
}

// 3b. The story idea in a first chapter's Rewrite box is left out of the request only while it is unchanged.
{
  const story = { topic: 'A bookshop mystery' };
  assert.equal(withoutStoryIdea(story, 'A bookshop mystery'), '');
  assert.equal(withoutStoryIdea(story, '  A bookshop mystery\nPast tenses '), 'Past tenses');
  assert.equal(withoutStoryIdea(story, 'A bookshop mystery in Berlin'), 'A bookshop mystery in Berlin', 'an edited idea stays');
  assert.equal(withoutStoryIdea(story, 'Make it rainy'), 'Make it rainy');
  assert.equal(withoutStoryIdea({ topic: '' }, 'Make it rainy'), 'Make it rainy');
  console.log('PASS the story idea is left out of a first chapter\u2019s request only while the box still starts with it unchanged');
}

// 4. Continue and Rewrite have no goal; Rewrite of an older chapter moves its goal into the request.
{
  const dom = stubDom();
  const origCreate = dom.document.createElement.bind(dom.document);
  dom.document.createElement = tag => {
    const node = origCreate(tag);
    Object.defineProperty(node, 'textContent', { configurable: true,
      get() { return (this.children || []).map(c => c.textContent ?? c.nodeValue ?? '').join(''); },
      set(value) { this.children = value ? [{ nodeType: 3, nodeValue: String(value), textContent: String(value) }] : []; } });
    node.querySelector = () => ({ textContent: '' });
    return node;
  };
  globalThis.document = dom.document;
  bridge.ai.available = true; bridge.ai.acknowledge = async () => {};
  const chapter = (id, extra = {}) => ({ id, activeVersionId: id + 'v', versions: [{ id: id + 'v', title: id, story: 'Text ' + id, ...extra }], help: [] });
  const story = { id: 'S', language: 'de', topic: 'A bookshop mystery', goal: 'Past tenses', chapters: [chapter('one'), chapter('two', { goal: 'Dative', prompt: 'Add humor' })] };
  const state = { stories: [story], readerId: 'S', readerChapter: 1, model: 'mock', providerId: 'mock', languageExpectations: {} };
  let requested;
  const readerAi = async (kind, input) => {
    if (kind === 'summary') { state.pendingReaderRequestId = 'r'; return JSON.stringify({ newEvents: [] }); }
    requested = input; state.pendingReaderRequestId = 'r';
    return JSON.stringify({ title: 'new', story: 'Text new', glossary: [{ word: 'new', meaning: 'new', forms: ['new'] }] });
  };
  const model = createStoryModel({ state, readerStory: () => story });
  const memory = createStoryMemory({ state, normalizeChapters: model.normalizeChapters, readerAi, savePendingReaderResult: () => req.savePendingReaderResult() });
  const controller = createGenerationController({ state, normalizeChapters: model.normalizeChapters, ensureStoryPaths: model.ensureStoryPaths, persistReaderStory() {}, savedFollowUps: () => [] });
  const cards = createHelpCards(deps({ $: dom.$, state, SPEECH_LANGUAGES: { de: 'de-DE' } }));
  const req = createReaderRequests(deps({ $: dom.$, state, runtime: {}, LANGUAGES: { de: 'German' } }));
  const flow = createContinueFlow(deps({
    $: dom.$, state, runtime: {}, LANGUAGES: { de: 'German' }, LEVELS: { de: { framework: 'CEFR' } },
    readerStory: () => story, normalizeChapters: model.normalizeChapters, pathChapters: model.pathChapters,
    activeVersion: model.activeVersion, selectedPath: model.selectedPath, prepareStoryMemory: memory.prepareStoryMemory,
    recentProse: memory.recentProse, storyContextReady: memory.storyContextReady, pendingSummaryCount: memory.pendingSummaryCount,
    createChapterLoading: cards.createChapterLoading, releaseSavedInference: req.releaseSavedInference,
    releaseInvalidReaderResponse: req.releaseInvalidReaderResponse, levelDefinition: () => ({ id: 'B1' }), guideFor: () => 'Guide',
    readingDescription: () => 'Reading', profileSnapshot: () => ({}), estimateFor: () => null, operationPlan: () => ({}),
    fillLevelOptions: select => { select.value = 'B1'; }, describeLength: () => {},
    aiSession: { run: fn => fn() },
    runContentOperation: async spec => {
      const op = { ...spec, result: JSON.parse(await readerAi(spec.kind, spec.input)), id: 'op-' + Math.random(), promptVersion: 'test', createdAt: 'test' };
      controller.applyContentOperation(op); return op;
    }
  }));

  await dom.$('reader-menu-rewrite').dispatch('click');
  assert.equal(dom.$('reader-prompt').value, 'Add humor\nDative', 'Rewrite starts from this chapter’s request and its old goal');

  state.readerChapter = 0;
  await dom.$('continue-story').dispatch('click');
  assert.equal(dom.$('continue-choice-dialog').open, true, 'continuing from an earlier chapter asks where first');
  await dom.$('continue-choice-append').dispatch('click');
  assert.equal(dom.$('reader-prompt').value, '', 'an old goal is not carried over to a new chapter');

  state.readerChapter = 1;
  await dom.$('continue-story').dispatch('click');
  dom.$('reader-prompt').value = 'A twist';
  await dom.$('reader-edit-submit').dispatch('click');
  assert.ok(!('goal' in requested));
  assert.equal(requested.topic, 'A bookshop mystery');
  const added = story.chapters.at(-1).versions[0];
  assert.equal(added.goal, '', 'an empty goal, so the story’s old one is not inherited');
  assert.equal(added.prompt, 'A twist');
  assert.equal(story.goal, 'Past tenses', 'the story keeps the goal it was created with');

  state.readerChapter = 0;
  flow.showEditPanel('rewrite');
  assert.equal(dom.$('reader-prompt').value, 'A bookshop mystery\nPast tenses', 'a first chapter without a request starts from the story idea, and an older version without its own goal uses the story’s');
  await dom.$('reader-edit-submit').dispatch('click');
  assert.equal(story.chapters[0].versions.at(-1).goal, '', 'the old goal now lives in the request');
  assert.equal(requested.prompt, 'Past tenses', 'the unchanged story idea is sent once, as the topic, not again in the request');
  assert.equal(requested.topic, 'A bookshop mystery');
  assert.equal(story.chapters[0].versions.at(-1).prompt, 'Past tenses', 'and it is not saved as the chapter\u2019s own request, so the chip still shows it as the story idea');
  const order = ['id="reader-edit-dialog"', 'id="reader-prompt"', 'id="reader-edit-options"', 'id="reader-level"', 'id="reader-edit-submit"'].map(part => html.indexOf(part));
  assert.ok(order.every((at, i) => at > (order[i - 1] ?? 0)), 'the sheet asks for the request first and folds the level into one row');
  assert.ok(html.indexOf('id="reader-edit-dialog"') < html.indexOf('id="continue-choice-dialog"'), 'Back closes the last open dialog in the page, and the choice can open above the request sheet');
  console.log('PASS Continue and Rewrite send no goal; Rewrite moves an old one into the request');
}

// 5. A request started before the goal was removed still saves it; storage accepts only string goals.
{
  const state = { stories: [] };
  const model = createStoryModel({ state, readerStory: () => null });
  const controller = createGenerationController({ state, normalizeChapters: model.normalizeChapters, ensureStoryPaths: model.ensureStoryPaths, persistReaderStory: story => state.stories.push(story), savedFollowUps: () => [] });
  controller.applyContentOperation({ id: 'c', kind: 'create', language: 'de', input: { topic: 'Idea', goal: 'Past tenses', difficulty: 'B1' }, result: { title: 'T', story: 'Text', glossary: [] }, config: { providerId: 'p', model: 'm' }, createdAt: '2026-12-12T00:00:00Z' });
  const created = state.stories[0];
  assert.equal(created.goal, 'Past tenses');
  assert.equal(created.chapters[0].versions[0].goal, 'Past tenses');
  assert.equal(created.topic, 'Idea');
  assert.equal(validStories([created]), true);
  assert.equal(validStories([{ ...created, goal: 5 }]), false);
  assert.equal(validStories([{ ...created, chapters: [{ ...created.chapters[0], versions: [{ ...created.chapters[0].versions[0], goal: [] }] }] }]), false);
  assert.ok(!html.includes('id="goal"') && !html.includes('id="reader-goal"'), 'no goal field');
  console.log('PASS a request started with a goal still saves it; storage rejects non-string goals');
}

// 6. Prompt contract: a practice wish in the idea or request is not optional. A live A2 story for a Perfekt wish had no
// Perfekt, because beginner levels treat planned focuses as optional.
{
  for (const level of ['A1', 'B1', 'C2']) {
    assert.ok(storyInstructions('German', level, 'Guide').includes('asks in topic or prompt to practice is, unlike other focuses, not optional'), level);
    assert.ok(chapterInstructions('German', level, 'Guide', 'continue').includes('without naming it or changing what the learner asked to happen'), level);
  }
  assert.ok(PLAN_INSTRUCTIONS.includes('After anything the learner explicitly asks to practice, planned first'));
  for (const level of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'N5', 'N3', 'N1']) assert.ok(polishInstructions('German', 'de-DE', level).includes('every requested word, form, tense, situation, event and wish stays, even where it is harder than the level'), level);
  console.log('PASS a practice wish in the idea or request reaches the story at every level');
}
