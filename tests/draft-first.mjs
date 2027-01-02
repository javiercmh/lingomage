// Draft-first stories (PED-004): the plan and a plain first draft side by side, a language edit, and a level edit only
// when the level check finds the text outside its level.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createPipeline, parallelLimitFor, stageModel } from '../js/generation/generation-pipeline.js';
import { DRAFT_FIRST, DRAFT_INSTRUCTIONS, draftInput, draftPerspective, editorPlan, languageEditInput, languageEditInstructions, localeGuide, needsLevelEdit, planInput, planInstructions, polishInstructions, recentStoryNames, storyMethod, storyTense } from '../js/generation/prompts.js';
import { createLevelAnalysis } from '../js/generation/level-analysis.js';
import { createGenerationController } from '../js/generation/generation-controller.js';
import { progressSteps } from '../js/generation/generation-progress.js';
import { estimateGeneration, plannedSteps, stepStats, summarizeTimings, timingSamples } from '../js/generation/generation-timing.js';
import { recoverySummary } from '../js/generation/generation-errors.js';
import { validCheckpoints } from '../js/core/workspace-storage.js';
import { aiNotification } from '../js/core/ai-notification.js';
import { editEffort } from '../js/core/model-suggestions.js';
import './support/factory-harness.mjs';
const { warmupVisible } = await import('../js/generation/vocab-warmup.js');

const plan = { vocabulary: [{ word: 'warten', meaning: 'to wait' }, { word: 'Koffer', meaning: 'suitcase' }], grammar: [], guidance: 'Keep it short.' };
const draft = { title: 'Der Zug', story: 'Anna steht am Bahnhof. Der Zug kommt nicht.', names: ['Anna', ' ', 3] };
const edited = { title: 'Der Zug', story: 'Anna wartet am Bahnhof. Der Zug kommt nicht.' };
const levelled = { title: 'Der Zug', story: 'Anna wartet. Der Zug kommt heute nicht.' };
const kindOf = input => { try { return JSON.parse(input).kind; } catch { return 'draft'; } };

// reads: what the level check says about the language edit. fail: {kind: times} start failures. answers: replies by kind.
function harness({ difficulty = 'A2', reads = 'harder', config = {}, fail = {}, answers = {}, input = {}, recentNames, lookedUpWords, hold } = {}) {
  const h = { starts: [], acks: [], cancels: [], result: null, durable: [], records: [], open: 0, most: 0, resent: [] };
  const replies = { 'language-plan': plan, draft, 'language-edit': edited, polish: levelled, notes: { glossary: [{ word: 'Zug', meaning: 'train', at: [5, 'Zug'] }] }, ...answers };
  const summary = value => ({ reads: value, outside: [], measures: { words: 9 } });
  let time = 0, n = 0;
  h.io = {
    persist: value => { h.durable = structuredClone(value); assert.ok(validCheckpoints(h.durable)); }, now: () => time += 1000,
    levelCheck: (op, prose) => { h.checked = op.plan.story.names; return reads && { summary: summary(prose.story === edited.story ? reads : 'inside'), findings: { reads, wordsAboveLevel: [], hardestSentences: [] } }; },
    plannedWordsUsed: (op, prose) => op.plan.vocabulary.map(item => item.word).filter(word => prose.story.includes(word.slice(0, 4))),
    onResend: (op, name) => h.resent.push(name),
    ai: {
      async start(args) {
        const kind = kindOf(args.input);
        if (fail[kind]) { fail[kind]--; throw Object.assign(Error('offline'), { code: 'network' }); }
        h.starts.push({ kind, ...args }); h.open++; h.most = Math.max(h.most, h.open);
        return `${kind}#${++n}`;
      },
      async wait(id) { await new Promise(resolve => setTimeout(resolve, 2)); const kind = id.split('#')[0]; if (hold === kind) return new Promise(() => {}); h.open--; return typeof replies[kind] === 'string' ? replies[kind] : JSON.stringify(replies[kind]); },
      async acknowledge(id) { h.acks.push(id.split('#')[0]); }, async cancel(id) { h.cancels.push(id.split('#')[0]); }
    },
    apply(op) { h.result = op.result; h.applied = structuredClone(op); }
  };
  h.pipeline = createPipeline({ ...h.io, records: h.records });
  h.op = h.pipeline.create({ planned: true, kind: 'create', method: DRAFT_FIRST, language: 'de-DE', ...(recentNames ? { recentNames } : {}), ...(lookedUpWords ? { lookedUpWords } : {}), promptVersion: 'p',
    input: { language: 'German', languageCode: 'de-DE', difficulty, scope: 'scene', levelDescription: 'Level guide', scopeDescription: 'Scene: guide', topic: 'a late train', languageExpectations: '', practice: '', ...input },
    config: { providerId: 'p', model: 'main', reasoning: 'low', editReasoning: 'high', light: { model: 'fast', reasoning: 'minimal' }, parallelLimit: 6, ...config } });
  h.kinds = () => h.starts.map(item => item.kind);
  h.started = kind => h.starts.find(item => item.kind === kind);
  return h;
}

// Which stories use it.
assert.deepEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'N5', 'N4', 'N3', 'N2', 'N1'].filter(level => storyMethod('create', level)), ['A1', 'A2', 'B1', 'N5', 'N4', 'N3']);
for (const kind of ['continue', 'rewrite', 'examples', 'notes']) assert.equal(storyMethod(kind, 'A1'), '', kind);

{ // The whole path: what each request holds, its effort, and what is kept.
  const h = harness(); await h.pipeline.run(h.op);
  assert.deepEqual(h.kinds(), ['language-plan', 'draft', 'language-edit', 'polish', 'notes']);
  assert.equal(h.most, 2, 'the plan and the draft run side by side');
  assert.deepEqual(h.starts.map(item => [item.model, item.reasoningEffort]), [['main', 'low'], ['main', 'low'], ['main', 'high'], ['main', 'high'], ['fast', 'minimal']]);
  const [first, , edit, level, notes] = h.starts;
  assert.equal(first.instructions, planInstructions('de-DE', undefined, 'A2', { story: false }));
  assert.doesNotMatch(first.instructions, /story holds the facts|an object described at the end/);
  assert.equal(h.started('draft').input, ['Write a story for a learner of German at CEFR level A2.', 'Prompt: a late train', 'Follow the prompt, also where it differs from the lines below.',
    localeGuide('de-DE'),
    `Tell the story in ${draftPerspective('A2', h.applied.id)}, unless the prompt asks for another perspective.`,
    `Tell the story in the ${storyTense('German', 'A2', h.applied.id)}, unless the prompt asks for another tense. ` + 'In the past, use the Präteritum only of sein, haben, modal verbs, regular verbs and the irregular kommen, gehen, geben, finden, sehen, stehen, bleiben and nehmen; tell the rest with these. Speakers use the Perfekt. Use words that show when things happen.',
    'Write a single scene: one place and one continuous stretch of time, with no time jumps, roughly 110–185 words in all.',
    'Give the story an ending, even a partial one; other things may stay open.',
    'Choose fresh, varied everyday names rather than textbook defaults.'].join('\n'), 'a plain request that does not mention the plan');
  assert.equal(h.started('draft').instructions, DRAFT_INSTRUCTIONS);
  const asked = JSON.parse(edit.input);
  const words = { vocabulary: plan.vocabulary, grammar: plan.grammar };
  assert.deepEqual(asked.languagePlan, words, 'the editor gets the words, not the names or a note about a story the plan never saw'); assert.equal(asked.story, draft.story); assert.equal(asked.difficulty, undefined, 'the language edit does not know the level');
  assert.equal(JSON.parse(level.input).story, edited.story); assert.deepEqual(JSON.parse(level.input).languagePlan, words);
  assert.equal(JSON.parse(first.input).lookedUpWords, undefined); assert.doesNotMatch(first.instructions, /lookedUpWords|In guidance suggest|plan events/);
  assert.equal(level.instructions, polishInstructions('German', 'de-DE', 'A2', h.applied.levelFindings, { storyFirst: true }));
  assert.ok(notes.input.includes('heute'), 'notes explain the final text');
  assert.equal(h.result.story, levelled.story);
  assert.deepEqual(h.applied.plan, { ...plan, guidance: '', story: { names: ['Anna'] } }); assert.deepEqual(h.checked, ['Anna'], 'the level check knows the names');
  assert.deepEqual([h.applied.levelCheck.draft.reads, h.applied.levelCheck.final.reads], ['harder', 'inside']);
  assert.deepEqual(h.applied.usedWords, ['warten'], 'only the planned words in the text reach the warm-up');
  assert.deepEqual(h.acks.sort(), ['draft', 'language-edit', 'language-plan', 'notes', 'polish'], 'every request is released');
  const { operationProvenance } = createGenerationController({ state: {}, normalizeChapters: () => [], ensureStoryPaths: () => {}, persistReaderStory: () => {}, savedFollowUps: () => [] });
  const saved = operationProvenance(h.applied);
  assert.equal(saved.method, DRAFT_FIRST);
  assert.deepEqual(recentStoryNames([{ language: 'de', chapters: [{ versions: [saved] }] }], 'de'), ['Anna'], 'later stories avoid these names');
}
{ // The level edit is decided by the check alone.
  for (const difficulty of ['A1', 'A2', 'B1', 'N5']) {
    const h = harness({ difficulty, reads: 'inside' }); await h.pipeline.run(h.op);
    assert.deepEqual(h.kinds(), ['language-plan', 'draft', 'language-edit', 'notes'], `${difficulty} inside its level`); assert.equal(h.result.story, edited.story);
  }
  const check = reads => ({ summary: { reads } });
  assert.deepEqual(['A1', 'A2', 'B1', 'N5', 'N4', 'N3'].map(level => needsLevelEdit(level, check('harder'))), Array(6).fill(true));
  assert.deepEqual(['A2', 'B1', 'N4', 'N3'].map(level => needsLevelEdit(level, check('easier'))), [false, true, false, true], 'the beginner editor only simplifies');
  assert.deepEqual(['A1', 'A2', 'B1', 'N3'].map(level => needsLevelEdit(level, null)), [true, true, false, false], 'without a check only beginner stories are edited');
}
{ // B1 and N3: no step is told a length or a scene; the beginner levels still send the scene guide to every step.
  for (const [difficulty, guide] of [['B1', undefined], ['N3', undefined], ['A2', 'Scene: guide'], ['N4', 'Scene: guide']]) {
    const h = harness({ difficulty }); await h.pipeline.run(h.op);
    for (const kind of ['language-plan', 'polish']) assert.equal(JSON.parse(h.started(kind).input).scopeDescription, guide, `${difficulty} ${kind}`);
    assert.equal(/scopeDescription/.test(h.started('polish').instructions), Boolean(guide), `${difficulty} level edit`);
  }
}
{ // Requests one at a time when the learner turned concurrent ones off.
  const h = harness({ config: { parallelLimit: parallelLimitFor(false) } }); await h.pipeline.run(h.op);
  assert.equal(h.most, 1); assert.deepEqual(h.kinds().slice(0, 3), ['language-plan', 'draft', 'language-edit']);
}
{ // A failed half keeps the finished one; Resume after a reload asks only for what is missing.
  for (const [kind, rest] of [['draft', ['draft', 'language-edit', 'polish', 'notes']], ['language-plan', ['language-plan', 'language-edit', 'polish', 'notes']], ['language-edit', ['language-edit', 'polish', 'notes']], ['polish', ['polish', 'notes']]]) {
    const h = harness({ fail: { [kind]: 1 } });
    await assert.rejects(h.pipeline.run(h.op), /offline/);
    const saved = h.durable[0];
    assert.equal(saved.stage, { draft: 'draft', 'language-plan': 'draft', 'language-edit': 'edit', polish: 'polish' }[kind]);
    assert.match(recoverySummary(saved), kind === 'language-plan' || kind === 'draft' || kind === 'language-edit' || kind === 'polish' ? /stopped during writing/ : /./);
    if (kind === 'polish') assert.equal(saved.prose.story, edited.story);
    const before = h.starts.length, records = structuredClone(h.durable), reloaded = createPipeline({ ...h.io, records });
    await reloaded.run(records[0]);
    assert.deepEqual(h.kinds().slice(before), rest, `resumed after a failed ${kind}`); assert.equal(h.result.story, levelled.story);
  }
}
{ // An unreadable or unfit reply is asked for again, and only that one.
  const h = harness({ config: { retryBroken: true }, answers: { draft: 'no json' } });
  await assert.rejects(h.pipeline.run(h.op)); assert.equal(h.kinds().filter(kind => kind === 'draft').length, 4); assert.equal(h.kinds().filter(kind => kind === 'language-plan').length, 1);
  assert.deepEqual(new Set(h.resent), new Set(['draft']));
  const cut = harness({ answers: { 'language-edit': { title: 'x', story: 'Kurz.' } } });
  await assert.rejects(cut.pipeline.run(cut.op), /about the same length/); assert.equal(cut.durable[0].prose.story, draft.story, 'an edit that lost the story never replaces it');
  const script = harness({ answers: { draft: { title: 'Der Zug', story: '' } } }); await assert.rejects(script.pipeline.run(script.op));
}
{ // Cancelling while both halves run stops and releases both.
  const h = harness({ hold: 'draft' }), run = h.pipeline.run(h.op);
  await new Promise(resolve => setTimeout(resolve, 15)); await h.pipeline.cancel();
  await assert.rejects(run, error => error.code === 'generation_cancelled');
  assert.ok(h.cancels.includes('draft')); assert.ok(h.acks.includes('draft')); assert.deepEqual(h.durable, []); assert.equal(h.result, null);
}

{ // What only some learners set is added to the plain request, and nothing else is.
  const base = { language: 'Japanese', languageCode: 'ja-JP', difficulty: 'N4', topic: '', scope: 'scene', scopeDescription: 'Scene: guide' };
  assert.match(draftInput(base), /^Write a story for a learner of Japanese at JLPT level N4\.\nWrite for the locale ja-JP\. [^\n]+\nWrite a single scene: one place and one continuous stretch of time, with no time jumps, roughly 300–500 characters in all\.\nGive the story an ending/, 'no topic, no empty label');
  assert.match(draftInput(base), /fresh, varied everyday names/); assert.doesNotMatch(draftInput(base), /Do not use these names/);
  assert.match(DRAFT_INSTRUCTIONS, /people, animals and places/, 'the saved names cover all that a plan with story facts lists');
  const full = draftInput({ ...base, topic: 'Mia at sea', languageExpectations: 'polite speech' }, ['Mia', 'Ken']);
  assert.ok(full.includes('Prompt: Mia at sea') && full.includes('polite speech'));
  assert.doesNotMatch(full, /Scene: guide/, 'one line instead of the outline'); assert.match(full, /Give the story an ending/);
  for (const [languageCode, difficulty, length] of [['de-DE', 'A1', '80–135 words'], ['ja-JP', 'N5', '215–365 characters'], ['fr-FR', 'A2', '110–185 words']]) assert.ok(draftInput({ ...base, languageCode, difficulty }).includes(`Write a single scene: one place and one continuous stretch of time, with no time jumps, roughly ${length} in all.`), difficulty);
  for (const [languageCode, difficulty] of [['de-DE', 'B1'], ['ja-JP', 'N3']]) assert.doesNotMatch(draftInput({ ...base, languageCode, difficulty }), /scene|one place|time jumps|roughly|\d+–\d+/, `${difficulty}: no length and no place`);
  assert.match(full, /: Ken\.$/, 'recent names are avoided, except one the learner asks for');
  // Seeded POV distribution: ~25% first person at A1/N5, ~40% at A2-B1/N4-N3.
  const firstRate = level => Array.from({ length: 400 }, (_, i) => draftPerspective(level, `seed-${i}`)).filter(v => v === 'first person').length / 400;
  assert.ok(firstRate('A1') > 0.18 && firstRate('A1') < 0.32, 'A1 ~25% first person');
  assert.ok(firstRate('A2') > 0.33 && firstRate('A2') < 0.47, 'A2 ~40% first person');
  // Seeded tense: 20% of new A2 stories in four languages and 90% in Russian are told in the past; the plan is told the same tense.
  const pastRate = language => Array.from({ length: 1000 }, (_, i) => storyTense(language, 'A2', `seed-${i}`)).filter(v => v === 'past').length / 1000;
  for (const [language, languageCode, next, share = 0.2] of [['German', 'de-DE', ' In the past, use the Präteritum only'], ['French', 'fr-FR', ' In the past, use the passé composé'], ['Spanish', 'es-419', '\n'], ['English', 'en-US', '\n'], ['Russian', 'ru-RU', '\n', 0.9]]) for (const tense of ['past', 'present']) {
    const input = { ...base, language, languageCode, difficulty: 'A2' }, seed = Array.from({ length: 200 }, (_, i) => `s${i}`).find(value => storyTense(language, 'A2', value) === tense);
    assert.ok(Math.abs(pastRate(language) - share) < 0.04, `${language} A2 ~${share * 100}% past`);
    assert.ok(draftInput(input, [], seed).includes(`Tell the story in the ${tense}, unless the prompt asks for another tense.${next}`), `${language} ${tense}`);
    assert.equal(planInput(input, 'create', seed).narrationTense, tense); assert.match(planInstructions(languageCode, 'en', 'A2', { story: false }), /narrationTense/);
    for (const kind of ['continue', 'rewrite']) assert.equal(planInput(input, kind, seed).narrationTense, undefined, `${kind} keeps the tense of the story`);
  }
  for (const [language, languageCode, difficulty] of [['French', 'fr-FR', 'B1'], ['German', 'de-DE', 'B1'], ['German', 'de-DE', 'A1'], ['Spanish', 'es-419', 'A1'], ['English', 'en-US', 'B1'], ['Russian', 'ru-RU', 'B1'], ['Japanese', 'ja-JP', 'N4']]) {
    assert.equal(storyTense(language, difficulty, 'seed-1'), ''); assert.doesNotMatch(draftInput({ ...base, language, languageCode, difficulty }, [], 'seed-1'), /Tell the story in the (past|present)/);
    assert.doesNotMatch(planInstructions(languageCode, 'en', difficulty, { story: false }), /narrationTense/);
  }
  for (const code of ['es-419', 'es-MX', 'en-US', 'de-DE', 'fr-CA', 'ja-JP', 'ru-RU']) assert.ok(draftInput({ ...base, languageCode: code }).includes(localeGuide(code)), `the draft names ${code}`);
  for (const code of ['es', undefined]) assert.doesNotMatch(draftInput({ ...base, languageCode: code }), /Write for the locale/, `no region in a ${code} draft`);
  assert.match(draftInput(base, [], 'seed-1'), /Tell the story in (first|third) person, unless the prompt asks for another perspective\./);
}
{ // Looked-up words (PED-005) reach the planner only: the draft and both editors never see where a word comes from.
  const lookedUpWords = [{ word: 'verspätet', meaning: 'late' }], h = harness({ lookedUpWords }); await h.pipeline.run(h.op);
  const [first, ...others] = h.starts;
  assert.deepEqual(JSON.parse(first.input).lookedUpWords, lookedUpWords); assert.match(first.instructions, /lookedUpWords are the words, phrases and sentences this learner has looked up most.*a phrase or sentence as it stands.*ignore every one that a story on it would not need anyway.*never a reason to plan fewer words or none/);
  for (const item of others) assert.doesNotMatch(item.input + item.instructions, /lookedUpWords|verspätet/);
  for (const level of ['A1', 'B1']) assert.match(planInstructions('', 'en', level, { story: false, lookedUp: true }), /within the same limit/);
  assert.doesNotMatch(planInstructions('', 'en', 'B1'), /lookedUpWords|you do not see it/, 'plan-first requests stay as they were');
  // What to practice after gaps in the learner's own writing is the one note that counts.
  assert.deepEqual(editorPlan({ vocabulary: [], grammar: [], guidance: 'Priority focuses: x' }), { vocabulary: [], grammar: [], guidance: 'Priority focuses: x' });
  assert.match(planInstructions('', 'en', 'B1', { story: false }), /guidance must begin with “Priority focuses:”.*Without gaps, leave guidance empty/); assert.doesNotMatch(planInstructions('', 'en', 'B1', { story: false }), /Use guidance to flag/);
}
{ // The language edit: learner wishes and gaps in the learner's own writing outlive the rule that nothing is added.
  const input = { language: 'German', languageCode: 'de-DE', topic: 't', languageExpectations: '' }, text = languageEditInstructions(input, plan, 'de-DE');
  assert.ok(text.includes(localeGuide('de-DE')));
  for (const rule of [/Never add a sentence, action, event, character or remark to carry a word/, /What the learner explicitly asks for in topic or prompt stays/, /where the draft contradicts itself/, /only to match topic more exactly/]) assert.match(text, rule);
  assert.doesNotMatch(text, /Priority focuses|languageExpectations|romaji/);
  assert.match(languageEditInstructions(input, { guidance: 'Priority focuses: x' }), /guidance that begins with “Priority focuses:”: shape narration/);
  assert.match(languageEditInstructions({ ...input, languageExpectations: 'formal' }, plan), /Follow languageExpectations/);
  assert.equal(languageEditInput({ ...input, languageExpectations: 'formal' }, plan, draft).languageExpectations, 'formal');
  assert.match(languageEditInstructions({ ...input, language: 'Japanese' }, plan), /without romaji/);
  for (const level of ['A1', 'A2', 'B1', 'N5', 'N3']) {
    const levelEdit = polishInstructions('German', '', level, { reads: 'harder' }, { storyFirst: true });
    assert.match(levelEdit, /change how the story is told, never what it tells/); assert.match(levelEdit, /where natural/); assert.doesNotMatch(levelEdit, /focuses the story uses/);
  }
  for (const level of ['B1', 'N3']) {
    for (const reads of ['harder', 'easier']) assert.match(polishInstructions('German', '', level, { reads }, { storyFirst: true }), /about the same length/, `${level} ${reads}: the edit keeps the length`);
    assert.match(polishInstructions('German', '', level, { reads: 'harder' }), /scopeDescription[\s\S]*about the same length/, 'later chapters are edited as before');
  }
}

{ // Waiting screen: the plan and the writing show as two running steps, then one writing step to the end.
  const op = { kind: 'create', method: DRAFT_FIRST, language: 'de', stage: 'draft', config: { parallelLimit: 6 }, parallel: { plan: { done: false }, draft: { done: false } } };
  const states = value => progressSteps(value).map(step => `${step.key} ${step.state}`);
  assert.deepEqual(states(op), ['plan active', 'prose active', 'notes pending']);
  assert.deepEqual(states({ ...op, parallel: { plan: { done: true }, draft: { done: false } } }), ['plan done', 'prose active', 'notes pending']);
  assert.deepEqual(states({ ...op, parallel: { plan: { done: false }, draft: { done: true } } }), ['plan active', 'prose active', 'notes pending'], 'writing goes on until the edits are done');
  assert.deepEqual(states({ ...op, config: { parallelLimit: 1 } }), ['plan active', 'prose pending', 'notes pending']);
  for (const stage of ['edit', 'polish']) assert.deepEqual(states({ ...op, stage, parallel: null }), ['plan done', 'prose active', 'notes pending']);
  assert.match(progressSteps({ ...op, stage: 'edit', parallel: null, retried: { edit: 2 } })[1].label, /retry 2 of 3/);
  for (const stage of ['draft', 'edit']) assert.equal(aiNotification('create', stage).title, aiNotification('create', 'prose').title);
  // The warm-up waits for the language edit, and shows nothing when no planned word fitted.
  const ready = { ...op, id: 'x', stage: 'polish', parallel: null, plan };
  assert.equal(warmupVisible(ready), false); assert.equal(warmupVisible({ ...ready, usedWords: [] }), false); assert.equal(warmupVisible({ ...ready, usedWords: ['warten'] }), true);
}
{ // Estimates: the plan costs no extra time beside the draft, and times of the two methods never mix.
  const entry = (stage, startedAt, completedAt, reasoning = 'low') => ({ stage, model: 'm', reasoning, startedAt, completedAt, outcome: 'ok' });
  const timing = summarizeTimings({ method: DRAFT_FIRST, timings: [entry('plan', 0, 8000), entry('draft', 0, 10000), entry('edit', 10000, 25000, 'high'), entry('polish', 25000, 40000, 'high'), { ...entry('notes', 40000, 50000), part: 'notes' }] });
  assert.deepEqual(timing.steps.prose, { ms: 40000, attempts: 3, model: 'm', reasoning: 'high', method: DRAFT_FIRST }); assert.equal(timing.totalMs, 50000);
  const stories = Array.from({ length: 3 }, (_, i) => ({ language: 'de', chapters: [{ versions: [{ scope: 'scene', createdAt: `2026-12-0${i + 1}`, timing }] }] })), samples = timingSamples(stories);
  const request = { kind: 'create', language: 'de', scope: 'scene', notesParts: 1, model: 'm', reasoning: 'low', editReasoning: 'high', method: DRAFT_FIRST, parallelLimit: 6 };
  assert.deepEqual(plannedSteps(request).map(step => step.key), ['prose', 'notes']);
  assert.deepEqual(plannedSteps({ ...request, parallelLimit: 1 }).map(step => step.key), ['plan', 'prose', 'notes']);
  assert.equal(estimateGeneration(request, samples).total, 50000);
  assert.equal(estimateGeneration({ ...request, method: undefined }, samples), null, 'a plan-first story has no samples yet');
  assert.ok(stepStats(samples, { key: 'plan', model: 'm', reasoning: 'low' }));
}
{ // Efforts come from the model: high for the edits, the nearest lower one or none where it is not offered.
  const state = levels => ({ model: 'm', models: [{ id: 'm', reasoningLevels: levels }] });
  assert.deepEqual([['low', 'high'], ['low', 'medium'], ['low'], undefined].map(levels => editEffort(state(levels))), ['high', 'medium', '', '']);
  const neon = { model: 'gemini-4-neon', providerId: 'gemini', models: [{ id: 'gemini-4-neon', name: 'gemini-4-neon', reasoningLevels: ['low', 'medium', 'high'] }] };
  assert.equal(editEffort(neon), 'medium', 'Neon edits at medium');
  assert.equal(stageModel({ method: DRAFT_FIRST, config: { model: 'm', reasoning: 'low', editReasoning: '' } }, 'edit').reasoningEffort, undefined);
  assert.equal(stageModel({ config: { model: 'm', reasoning: 'low', editReasoning: 'high' } }, 'polish').reasoningEffort, 'low', 'the other method keeps one effort');
}
{ // Planned words found in the story in any form; a word the story lacks is never claimed (PED-006).
  const analysis = createLevelAnalysis({ readFile: file => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8') });
  const used = (language, words, story) => analysis.plannedWordsUsed({ language, plan: { vocabulary: words.map(word => ({ word })) } }, { title: '', story });
  assert.deepEqual(used('de-DE', ['einkaufen', 'das Fahrrad', 'sich freuen auf', 'der Absender', 'Schlüssel'], 'Anna kauft heute im Laden ein. Sie hat zwei Fahrräder und freut sich auf den Abend. Der Name des Absenders fehlt.'), ['einkaufen', 'das Fahrrad', 'sich freuen auf', 'der Absender']);
  assert.deepEqual(used('de-DE', ['einkaufen', 'ansehen'], 'Anna kauft ein Brot. Sie sieht es und geht an den Tisch.'), [], 'an article or a preposition is not a verb prefix');
  assert.deepEqual(used('es-CL', ['buscar', 'el paraguas', 'darse cuenta', 'la llave'], 'Ana lo busca. Los paraguas son rojos. Ella se dio cuenta tarde.'), ['buscar', 'el paraguas', 'darse cuenta']);
  assert.deepEqual(used('ru-RU', ['рынок', 'купить', 'хлеб'], 'Она была на рынке. Он купил рыбу.'), ['рынок', 'купить']);
  assert.deepEqual(used('en-GB', ['to pick up', 'umbrella'], 'She picked the box up.'), ['to pick up']);
  assert.deepEqual(used('ja-JP', ['買う', '食べる', '友達'], '公園でパンを買いました。食べません。'), ['買う', '食べる']);
  assert.deepEqual(used('ja-JP', ['会う', '行く', '食べる'], '銀行と会社で働きます。食事は楽しいです。'), [], 'a shared kanji inside another word is not the verb');
  assert.deepEqual(used('ja-JP', ['会う', '行く'], '会社に行きました。'), ['行く']);
  assert.deepEqual(used('ja-JP', ['急に', '落とす', '気がつく', '安心する', '高い', '濡れる'], '急いで歩いて、かぎを落としました。気がついて、安心しました。'), ['落とす', '気がつく', '安心する'], '急に does not inflect');
  assert.deepEqual(used('ja-JP', ['急に', '高い', '見る', '安心する'], '急に高くなった山を見た。安心が大切。'), ['急に', '高い', '見る']);
  assert.deepEqual(used('de-DE', ['miauen'], 'Die Katze miaut.'), ['miauen']);
  assert.deepEqual(used('de-DE', ['Er kommt nie, sagt sie.'], 'Anna wartet. Er kommt nie, sagt sie.'), ['Er kommt nie, sagt sie.'], 'a planned sentence is found too');
  assert.deepEqual(used('ja-JP', ['道がわかりません。'], '駅にいます。道がわかりません。'), ['道がわかりません。']);
  const broken = createLevelAnalysis({ readFile: () => { throw Error('missing'); } });
  assert.deepEqual(broken.plannedWordsUsed({ language: 'de', plan }, { title: '', story: 'Der Koffer ist weg.' }), ['Koffer']);
}
console.log('PASS draft-first stories: side-by-side plan and draft, edits, level decision, recovery, cancellation, waiting screen, estimates and warm-up words');
