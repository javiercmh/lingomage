// Grammar topics by language and level (PED-004): the packaged lists, what the planner is sent, and what it may plan.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGrammarTopics, goalsOfLevel, topicsOfLevel } from '../js/generation/grammar-topics.js';
import { createPipeline } from '../js/generation/generation-pipeline.js';
import { decodePlan } from '../js/generation/story-generation.js';
import { ASKED, DRAFT_FIRST, draftInput, planInput, planInstructions, writerPlan } from '../js/generation/prompts.js';
import { DEFAULT_LOCALES } from '../js/core/locales.js';

const readFile = name => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const CEFR = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], JLPT = ['N5', 'N4', 'N3', 'N2', 'N1'];
const LANGUAGES = ['de', 'en', 'es', 'fr', 'ja', 'ru'];
const topics = createGrammarTopics({ readFile });

{ // The lists: every level filled, each topic complete, its sources named and doubt about its level recorded.
  const manifest = JSON.parse(readFile('manifest.json'));
  for (const language of LANGUAGES) {
    const file = `data/grammar-topics/${language}.json`, list = JSON.parse(readFile(file)), ids = new Set();
    for (const owned of [manifest.files, manifest.app2Update.managedFiles]) assert.ok(owned.includes(file), file);
    assert.equal(list.language, language); assert.equal(list.status, 'unreviewed', 'until teachers have reviewed it');
    assert.deepEqual(Object.keys(list.levels), language === 'ja' ? JLPT : CEFR);
    for (const [level, items] of Object.entries(list.levels)) {
      for (const item of items) {
        const where = `${language} ${item.id}`;
        assert.match(item.id, /^[a-z0-9-]+$/, where); assert.ok(item.id.startsWith(`${level.toLowerCase()}-`), where);
        assert.ok(!ids.has(item.id) && item.id !== ASKED, where); ids.add(item.id);
        assert.ok(item.topic.trim() && item.topic.length <= 90 && item.use.trim() && item.use.length <= 80, where);
        assert.ok(['agree', 'single', 'disagree'].includes(item.agreement), where);
        if (item.agreement === 'disagree') assert.match(item.range || '', /^[ABCN]\d-[ABCN]\d$/, where);
        assert.ok(item.sources.length, `${where}: no topic without a source`);
        for (const source of item.sources) assert.ok(Object.keys(list.sources).some(key => source.startsWith(key)), `${where}: unknown source ${source}`);
      }
      assert.ok(topics(DEFAULT_LOCALES[language], level).level.length, `${language} ${level}`);
    }
  }
}
{ // What the planner is sent.
  assert.deepEqual(Object.keys(topics('de-DE', 'B1').level[0]), ['id', 'topic', 'use'], 'sources and doubts stay in the file');
  const below = (locale, level) => [...new Set(topics(locale, level).below.map(item => item.id.slice(0, 2)))];
  assert.deepEqual([below('de-DE', 'A1'), below('de-DE', 'B1'), below('ja-JP', 'N3'), below('ja-JP', 'C2')], [[], ['a1', 'a2'], ['n5', 'n4'], ['n5', 'n4', 'n3', 'n2']]);
  assert.deepEqual(Object.keys(topics('de-DE', 'B1').below[0]), ['id', 'topic']);
  for (const part of ['level', 'below']) assert.deepEqual(topics('ja-JP', 'C2')[part], topics('ja-JP', 'N1')[part], 'Japanese C2 has no grammar list of its own');
  const voseo = locale => topics(locale, 'A1').level.some(item => item.id === 'a1-voseo-present');
  assert.deepEqual(['es-AR', 'es-CO', 'es-419', 'es-ES', 'es-CL', 'es-MX'].map(voseo), [true, true, false, false, false, false]);
  assert.deepEqual(topics('de-DE', undefined), { level: [], below: [], goals: [] }); assert.deepEqual(topicsOfLevel(null, 'de-DE', 'A1'), []);
  assert.deepEqual(createGrammarTopics({ readFile: () => { throw Error('missing'); } })('de-DE', 'A1'), { level: [], below: [], goals: [] }, 'an unreadable list never stops a story');
  assert.equal('grammarTopics' in planInput({}, 'create', 'x'), false);
}
{ // Communicative goals: one list by CEFR level for every language, one of its own for N5 to N1; every level filled, every source named.
  const manifest = JSON.parse(readFile('manifest.json')), ids = new Set();
  for (const [file, levels] of [['data/communicative-goals/goals.json', CEFR], ['data/communicative-goals/ja.json', JLPT]]) {
    const list = JSON.parse(readFile(file));
    for (const owned of [manifest.files, manifest.app2Update.managedFiles]) assert.ok(owned.includes(file));
    assert.equal(list.status, 'unreviewed'); assert.deepEqual(Object.keys(list.levels), levels);
    for (const [level, items] of Object.entries(list.levels)) {
      assert.ok(items.length >= 10, level);
      for (const item of items) {
        assert.match(item.id, /^[a-z0-9-]+$/); assert.ok(item.id.startsWith(`${level.toLowerCase()}-`) && !ids.has(item.id), item.id); ids.add(item.id);
        assert.ok(item.goal.trim() && item.goal.length <= 90 && item.sources.length, item.id);
        for (const source of item.sources) assert.ok(list.sources[source.split(' ')[0]], `${item.id}: unknown source ${source}`);
      }
    }
  }
  assert.deepEqual(Object.keys(topics('de-DE', 'B1').goals[0]), ['id', 'goal']);
  assert.deepEqual(['N5', 'N4', 'N3', 'N2', 'N1', 'C2'].map(level => topics('ja-JP', level).goals[0].id.slice(0, 2)), ['n5', 'n4', 'n3', 'n2', 'n1', 'c2'], 'the JLPT levels are not read as CEFR levels');
  assert.deepEqual(goalsOfLevel(null, 'A1'), []);
  const noGrammar = createGrammarTopics({ readFile: name => { if (name.includes('grammar')) throw Error('missing'); return readFile(name); } })('de-DE', 'A1');
  assert.ok(!noGrammar.level.length && noGrammar.goals.length, 'one unreadable list does not empty the other');

  const goalOf = value => decodePlan(JSON.stringify({ communicativeGoal: value, vocabulary: [], grammar: [], guidance: '' }), 'de', topics('de-DE', 'B1')).communicativeGoal;
  assert.deepEqual(goalOf({ topic: 'b1-complain', focus: ' a broken heater ', extra: 1 }), { topic: 'b1-complain', focus: 'a broken heater' });
  assert.deepEqual(goalOf({ topic: ASKED, focus: 'f' }), { topic: ASKED, focus: 'f' });
  for (const wrong of [null, undefined, 'text', {}, { topic: 'b1-complain' }, { topic: 'b1-complain', focus: 3 }, { topic: 'c1-hint', focus: 'f' }]) assert.equal(goalOf(wrong), undefined, 'left out, and the plan stays valid');
  // The writer would tell a goal instead of letting it happen.
  const plan = { communicativeGoal: { topic: 'x', focus: 'f' }, vocabulary: [], grammar: [], guidance: '', story: { storyline: {}, events: ['e'] } };
  assert.deepEqual(writerPlan(plan), { vocabulary: [], grammar: [], guidance: '', story: { events: ['e'] } });
  assert.deepEqual(writerPlan({ communicativeGoal: { topic: 'x', focus: 'f' }, grammar: [] }), { grammar: [] });
}
{ // The rule, at every level and in both methods.
  for (const level of [...CEFR, ...JLPT]) for (const story of [true, false]) {
    const text = planInstructions('', 'en', level, { story });
    for (const rule of ['Choose every grammar focus from it', 'none that levelDescription rules out', `its topic is then “${ASKED}”`, 'an entry of grammarTopics or earlierGrammar covers', 'choose from it only what a gap names', 'choose as communicativeGoal the one entry that the situation of the brief calls for', 'explicit practice wishes and gaps still come first', 'Never change the brief to suit a goal', 'Leave out every other mistake']) assert.ok(text.includes(rule), `${level}: ${rule}`);
    assert.equal(text.includes('let one of the events that matter show'), story, 'only a plan that holds the events can show the goal');
    assert.doesNotMatch(text, /a word borrowed from another language|each word, with the preposition/, 'mistakes in words no longer choose focuses');
  }
}
{ // A focus from outside the list is dropped; what the learner asked for stays.
  const focus = topic => ({ topic, focus: 'f', explanation: 'e' }), kept = (...items) => decodePlan(JSON.stringify({ vocabulary: [], grammar: items, guidance: '' }), 'de', topics('de-DE', 'A2')).grammar.map(item => item.topic);
  assert.deepEqual(kept(focus('a2-dass'), focus('c1-sein-zu')), ['a2-dass']);
  assert.deepEqual(kept(focus(ASKED), focus(undefined)), [ASKED]);
  // A level below counts only through a mistake the learner made.
  const withGap = topic => decodePlan(JSON.stringify({ gaps: [{ wrote: 'x', correct: 'y', topic }], vocabulary: [], grammar: [focus('a1-accusative')], guidance: '' }), 'de', topics('de-DE', 'B1')).grammar.length;
  assert.deepEqual([withGap('a1-accusative'), withGap('a1-nicht')], [1, 0]);
  assert.deepEqual(kept(focus('a1-accusative')), []);
}
for (const [kind, method, difficulty] of [['create', DRAFT_FIRST, 'A2'], ['create', '', 'B2'], ['continue', '', 'A2']]) {
  const seen = [];
  const pipeline = createPipeline({ records: [], persist() {}, grammarTopics: topics, apply() {}, ai: {
    async start({ input }) { let value; try { value = JSON.parse(input); } catch { value = { kind: 'draft' }; } seen.push(value); return value.kind; },
    async wait(id) {
      if (id !== 'language-plan') throw Error('enough');
      const { grammarTopics, communicativeGoals } = seen.find(item => item.kind === id), own = grammarTopics[0].id;
      return JSON.stringify({ communicativeGoal: { topic: communicativeGoals[0].id, focus: 'f' }, vocabulary: [], grammar: [{ topic: own, focus: 'f', explanation: 'e' }, { topic: 'invented', focus: 'g', explanation: 'e' }], guidance: '' });
    },
    async acknowledge() {}, async cancel() {}
  } });
  const op = pipeline.create({ planned: true, kind, ...(method ? { method } : {}), ...(kind === 'create' ? {} : { target: {} }), language: 'de-DE', instructions: 'Write.', promptVersion: 'p',
    input: { language: 'German', languageCode: 'de-DE', difficulty, scope: 'scene', topic: 'x' }, config: { providerId: 'p', model: 'm', parallelLimit: 6 } });
  await pipeline.run(op).catch(() => {});
  const sent = seen.find(item => item.kind === 'language-plan'), plan = op.plan || op.parallel.plan.content;
  assert.deepEqual(sent.grammarTopics, topics('de-DE', difficulty).level, `${kind} ${difficulty}`);
  assert.deepEqual(plan.grammar.map(item => item.topic), [sent.grammarTopics[0].id], `${kind} ${difficulty}`);
  assert.deepEqual(sent.earlierGrammar, topics('de-DE', difficulty).below);
  assert.deepEqual(sent.communicativeGoals, topics('de-DE', difficulty).goals); assert.equal(plan.communicativeGoal.topic, sent.communicativeGoals[0].id, 'kept with the plan');
  for (const other of seen.filter(item => item !== sent)) assert.equal(other.grammarTopics ?? other.earlierGrammar ?? other.communicativeGoals ?? other.languagePlan?.communicativeGoal, undefined, 'only the planner gets the lists and the goal');
}
{ // German A2 may narrate in the present or the past, in the past only with forms that are easy to trace back to their verb: in the draft request, the level guide and the list.
  const draft = (language, difficulty) => draftInput({ language, difficulty, scope: 'scene' });
  for (const text of [draft('German', 'A2'), readFile('data/learning-profiles.json')]) assert.match(text, /regular verbs and the irregular kommen, gehen, geben, finden, sehen, stehen, bleiben and nehmen/);
  for (const other of [draft('German', 'A1'), draft('German', 'B1'), draft('French', 'A2')]) assert.doesNotMatch(other, /Präteritum/);
  assert.match(topics('de-DE', 'A2').level.find(item => item.id === 'a2-praeteritum-frequent').topic, /kommen, gehen, geben, finden, sehen, stehen, bleiben, nehmen/);
}
console.log('PASS grammar topics and communicative goals: lists for every language and level, sent to the planner only, focuses from outside dropped');
