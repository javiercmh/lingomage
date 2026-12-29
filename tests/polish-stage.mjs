import assert from 'node:assert/strict';
import {createPipeline} from '../js/generation/generation-pipeline.js';
import {B2_PERSPECTIVES, B2_TONES, C1_PERSPECTIVES, C1_TONES, C2_FIRST_VOICES, C2_THIRD_VOICES, NARRATIVE_VOICES, literaryVoices, localeGuide, narrativeVoice, patternsBefore, notesInstructions, planInput, planInstructions, chapterInput, chapterInstructions, followsChapters, polishInstructions, recentStoryNames, storyInstructions, storyPerspective, storyTones, storylineBefore, writerPlan} from '../js/generation/prompts.js';
import {decodePlan} from '../js/generation/story-generation.js';
import {validatePolish} from '../js/generation/learning-validation.js';
import {progressSteps} from '../js/generation/generation-progress.js';
import {summarizeTimings} from '../js/generation/generation-timing.js';
import {aiNotification} from '../js/core/ai-notification.js';
import {recoverySummary} from '../js/generation/generation-errors.js';
import {validCheckpoints} from '../js/core/workspace-storage.js';

const draft = {title: 'Der Zug', story: 'Anna wartet am Bahnhof. Der Zug kommt nicht.'};
const polished = {title: 'Der Zug', story: 'Anna tritt am Bahnhof auf der Stelle. Vom Zug keine Spur.'};
const plan = {vocabulary: [], grammar: [], guidance: ''};
async function run({difficulty = 'C1', kind = 'create', reply = polished, retryBroken = false, levelCheck, lookedUpWords, plannedBefore, storyline, earlierPatterns, planned = plan} = {}) {
  const inputs = []; let durable = [], time = 0, result = null;
  const replies = {'language-plan': planned, [kind]: draft, polish: reply, notes: {glossary: [{word: 'Zug', meaning: 'train', at: [1, 'Zug']}]}};
  const records = [];
  const pipeline = createPipeline({
    records, levelCheck, now: () => time += 1000, persist(value) { durable = structuredClone(value); },
    ai: {
      async start({input, instructions, title}) { inputs.push({...JSON.parse(input), instructions, notification: title}); return inputs.at(-1).kind; },
      async wait(id) { if (id === 'notes') throw Object.assign(Error('stop here'), {code: 'permission'}); return JSON.stringify(replies[id]); },
      async acknowledge() {}, async cancel() {}
    },
    apply(op) { result = op.result; }
  });
  const op = pipeline.create({planned: kind !== 'examples', kind, language: 'de', ...(kind === 'create' ? {} : {target: {}}), ...(lookedUpWords ? {lookedUpWords} : {}), ...(plannedBefore ? {plannedBefore} : {}), ...(storyline ? {storyline} : {}), ...(earlierPatterns ? {earlierPatterns} : {}), input: {language: 'German', languageCode: 'de', difficulty, levelDescription:'Level guide', scopeDescription:'Scene guide', languageExpectations: 'Austrian German', topic: 'A train'}, config: {providerId: 'p', model: 'main', light: {model: 'light', reasoning: ''}, retryBroken}, instructions: 'Story'});
  let error; try { await pipeline.run(op); } catch (e) { error = e; }
  return {op, inputs, error, durable, result, kinds: inputs.map(item => item.kind)};
}

for (const kind of ['create', 'continue', 'rewrite']) for (const difficulty of ['C1', 'C2', 'N1']) {
  const {op, inputs, kinds, durable} = await run({kind, difficulty});
  assert.deepEqual(kinds, ['language-plan', kind, 'polish', 'notes'], `${kind} ${difficulty}`);
  assert.deepEqual(inputs[0].suggestedVoices, kind === 'create' && difficulty === 'C2' ? literaryVoices(op.id).voices : undefined, 'a new C2 story gets a voice shortlist; later chapters keep theirs');
  assert.equal(inputs[0].suggestedPerspective, kind === 'create' ? (difficulty === 'C2' ? literaryVoices(op.id).perspective : storyPerspective(difficulty, op.id)) : undefined);
  assert.equal(inputs[2].story, draft.story);
  assert.equal(inputs[2].languageExpectations, 'Austrian German');
  assert.deepEqual(inputs[2].languagePlan, plan);
  assert.equal(inputs[0].instructions, planInstructions('de-DE', 'en', difficulty, {kind}));
  assert.equal(inputs[2].instructions, polishInstructions('German', 'de-DE', difficulty));
  assert.equal(inputs[3].instructions, notesInstructions('standard', 'de-DE', 'en', difficulty));
  assert.equal(inputs[2].notification, inputs[1].notification, 'the learner sees one writing step');
  assert.ok(inputs[3].chapter.story.includes('Spur'), 'notes explain the polished text');
  assert.equal(op.prose.story, polished.story); assert.equal(durable[0].prose.story, polished.story);
}
for (const kind of ['create', 'continue', 'rewrite']) for (const difficulty of ['A1','A2','N5','N4']) {
  const reply = {title:'Der Zug', story:'Anna wartet auf den Zug.'};
  const {inputs, kinds, durable} = await run({difficulty, kind, reply});
  assert.deepEqual(kinds, ['language-plan', kind, 'polish', 'notes']);
  assert.equal(inputs[2].levelDescription, 'Level guide');
  assert.equal(inputs[2].scopeDescription, 'Scene guide');
  assert.match(inputs[2].instructions, /shorten or rearrange/);
  assert.match(inputs[2].instructions, /Add no line of speech, action, object, feeling or explanation/);
  if (['A1','N5'].includes(difficulty)) {
    assert.match(inputs[2].instructions, /actively try a simpler version/);
    assert.match(inputs[0].instructions, /one or two essential topic words/);
  }
  assert.equal(inputs[2].findings, undefined, 'without a level check the editor gets no findings');
  assert.doesNotMatch(inputs[2].instructions, /findings/);
  assert.doesNotMatch(inputs[2].instructions, /richer|denser construction/);
  assert.equal(durable[0].prose.story, reply.story);
  assert.ok(inputs[3].chapter.story.includes('auf'));
}
assert.equal((await run({difficulty:'A1', reply:{title:'Zug',story:'Kurz.'}})).durable[0].prose.story, draft.story);
for (const difficulty of ['B1', 'N3', 'N2', '']) assert.deepEqual((await run({difficulty})).kinds, ['language-plan', 'create', 'notes']);
{ // B2 is always edited: enriched unless the check finds the draft too hard, and without adding to the story.
  const plain = await run({difficulty: 'B2'});
  assert.deepEqual(plain.kinds, ['language-plan', 'create', 'polish', 'notes']); assert.deepEqual(plain.inputs[2].findings, {reads: 'easier'});
  assert.match(plain.inputs[2].instructions, /plainer than that of texts written for B2.*add no thought, feeling, explanation/); assert.doesNotMatch(plain.inputs[2].instructions, /reads harder than/);
}
{ // The level check (PED-004): its findings reach the editor, and both measurements are kept.
  const summary = reads => ({reads, outside: [], measures: {words: 9}});
  const found = reads => ({summary: summary(reads), findings: {reads, wordsAboveLevel: [{word: 'Bahnhof', times: 1}], hardestSentences: [{text: 'Anna wartet am Bahnhof.', words: 4}]}});
  const check = reads => (op, prose) => prose.story === draft.story ? found(reads) : found('inside');
  for (const difficulty of ['B1', 'B2', 'N3', 'N2']) {
    assert.deepEqual((await run({difficulty, levelCheck: check('inside')})).kinds, ['language-plan', 'create', ...(difficulty === 'B2' ? ['polish'] : []), 'notes'], 'a draft inside its range is left alone below B2');
    const harder = await run({difficulty, levelCheck: check('harder')});
    assert.deepEqual(harder.kinds, ['language-plan', 'create', 'polish', 'notes']);
    assert.equal(harder.inputs[2].findings.wordsAboveLevel[0].word, 'Bahnhof');
    assert.match(harder.inputs[2].instructions, /reads harder than texts/);
    assert.equal(harder.op.levelCheck.draft.reads, 'harder'); assert.equal(harder.op.levelCheck.final.reads, 'inside');
    assert.ok(validCheckpoints(harder.durable));
    const easier = await run({difficulty, levelCheck: check('easier')});
    assert.deepEqual(easier.inputs[2].findings, {reads: 'easier'});
    assert.match(easier.inputs[2].instructions, difficulty === 'B2' ? /plainer than that of texts/ : /reads easier than texts/);
  }
  // B2, C1 and C2 drafts that reach the reference line are not enriched; a B2 draft that reads too hard is still simplified.
  const scored = (reads, reaches) => (op, prose) => { const value = check(reads)(op, prose); return {...value, summary: {...value.summary, reaches}}; };
  for (const [difficulty, reads, reaches, edited] of [['B2', 'inside', true, false], ['B2', 'inside', false, true], ['B2', 'harder', true, true], ['C1', 'inside', true, false], ['C1', 'harder', true, false], ['C1', 'easier', false, true], ['C2', 'inside', true, false], ['C2', 'harder', true, false], ['C2', 'inside', false, true], ['C2', 'inside', undefined, true], ['N1', 'inside', true, false], ['N1', 'inside', false, true], ['N1', 'inside', undefined, true]])
    assert.equal((await run({difficulty, levelCheck: scored(reads, reaches)})).kinds.includes('polish'), edited, `${difficulty} ${reads} ${reaches}`);
  // The editor of a plain draft is asked only for the part that is too plain.
  for (const difficulty of ['B2', 'C1', 'C2']) for (const plain of [['sentences'], ['words'], ['sentences', 'words']]) {
    const enrich = {plain, ...(plain.includes('sentences') ? {sentenceLength: {average: 11, usual: 17}} : {})}, input = (await run({difficulty, levelCheck: (op, prose) => { const value = scored('inside', false)(op, prose); return {...value, findings: {...value.findings, enrich}}; }})).inputs[2];
    assert.deepEqual(input.findings, {reads: 'easier', ...enrich});
    assert.equal(/basic words with more exact|find the plainest wording/.test(input.instructions), plain.includes('words')); assert.equal(/subordinate clauses/.test(input.instructions), plain.includes('sentences')); assert.equal(/sentenceLength says/.test(input.instructions), plain.includes('sentences'));
    assert.doesNotMatch(input.instructions, /undefined|\.\.|  /);
  }
  // How strongly to edit: a near draft gets a light edit, a far one a thorough edit, and 'clear' the wording without a strength.
  for (const difficulty of ['B2', 'C1', 'C2']) for (const plain of [['sentences'], ['words'], ['sentences', 'words']]) {
    const base = {reads: 'easier', plain, ...(plain.includes('sentences') ? {sentenceLength: {average: 11, usual: 17}} : {})}, text = strength => polishInstructions('German', 'de-DE', difficulty, {...base, strength});
    assert.equal(text('clear'), polishInstructions('German', 'de-DE', difficulty, base));
    assert.match(text('slight'), /leave every other sentence exactly as it is/); assert.doesNotMatch(text('slight'), /[Mm]ost (?:narrated )?sentences|Work through the whole narration|sharpen it/);
    assert.match(text('far'), /rework nearly every sentence/); assert.equal(/count the words/.test(text('far')), plain.includes('sentences'));
    for (const strength of ['slight', 'far']) assert.doesNotMatch(text(strength), /undefined|\.\.|  /);
  }
  // A C1 draft far above its line is made easier, although it reaches the line, and stays prose for adults.
  const ease = {sentenceLength: {average: 20, atMost: 17}, wordsAboveLevel: [{word: 'Bahnhof', times: 1, rare: true}], hardestSentences: []};
  const far = (await run({difficulty: 'C1', levelCheck: (op, prose) => { const value = scored('inside', true)(op, prose); return {...value, summary: {...value.summary, tooHard: true}, findings: {...value.findings, ease}}; }})).inputs[2];
  assert.equal(far.kind, 'polish'); assert.deepEqual(far.findings, {reads: 'harder', ...ease}); assert.ok(far.levelDescription);
  assert.match(far.instructions, /reads harder than texts written for C1/); assert.match(far.instructions, /sentenceLength says/); assert.match(far.instructions, /do not explain it/);
  assert.doesNotMatch(far.instructions, /too plain|at least twice|undefined|\.\.|  /);
  const a1 = await run({difficulty: 'A1', levelCheck: check('inside')});
  assert.equal(a1.inputs[2].findings.hardestSentences.length, 1, 'A1 is always edited with its findings');
  assert.match(a1.inputs[2].instructions, /findings comes from an automatic check/);
  for (const difficulty of ['A2', 'N4']) {
    for (const reads of ['inside', 'easier']) assert.deepEqual((await run({difficulty, levelCheck: check(reads)})).kinds, ['language-plan', 'create', 'notes'], `a draft that reads ${reads} is left alone`);
    assert.match((await run({difficulty, levelCheck: check('harder')})).inputs[2].instructions, /shorten or rearrange/);
  }
  assert.equal((await run({difficulty: 'C1', levelCheck: check('harder')})).inputs[2].findings, undefined);
  assert.deepEqual((await run({difficulty: 'C1', levelCheck: check('easier')})).inputs[2].findings, {reads: 'easier'});
  for (const reads of ['harder', 'easier']) {
    const c2 = await run({difficulty: 'C2', levelCheck: check(reads)});
    assert.equal(c2.inputs[2].findings, undefined); assert.equal(c2.inputs[2].instructions, polishInstructions('German', 'de-DE', 'C2'), 'at C2 the reading alone steers nothing');
  }
}
assert.deepEqual((await run({kind: 'examples'})).kinds, ['examples'], 'examples are never polished');

{ // A reply that lost the story stops at the polish stage; the finished draft stays saved and Resume asks only for the polish.
  const {op, error, kinds, durable} = await run({reply: {title: 'x', story: 'Kurz.'}});
  assert.ok(error); assert.deepEqual(kinds, ['language-plan', 'create', 'polish']);
  assert.equal(op.stage, 'polish'); assert.equal(op.prose.story, draft.story);
  assert.ok(validCheckpoints(durable)); assert.match(recoverySummary(op), /during writing.*The text written so far is saved/);
  assert.equal((await run({reply: {title: 'x', story: 'Kurz.'}, retryBroken: true})).kinds.filter(kind => kind === 'polish').length, 4, 'one request and three resends');
}
assert.throws(() => validatePolish({title: 'x', story: draft.story.repeat(2)}, draft, 'de'));

const op = {kind: 'create', language: 'de', stage: 'polish', retried: {polish: 1}};
const writing = progressSteps(op).find(step => step.key === 'prose');
assert.equal(writing.state, 'active'); assert.match(writing.label, /retry 1 of 3/);
assert.equal(progressSteps(op).find(step => step.key === 'plan').state, 'done');
assert.equal(aiNotification('rewrite', 'polish').title, aiNotification('rewrite', 'prose').title);
const entry = (stage, startedAt, completedAt) => ({stage, model: 'm', reasoning: '', startedAt, completedAt, outcome: 'ok'});
assert.equal(summarizeTimings({timings: [entry('prose', 0, 100), entry('polish', 100, 150)]}).steps.prose.ms, 150, 'writing time includes the polish');

// Prompt contract
assert.match(polishInstructions('Spanish', 'es-CL'), /Write for the locale es-CL\./);
assert.doesNotMatch(polishInstructions('Spanish', 'es-MX'), /neutral Latin American Spanish/);
assert.doesNotMatch(polishInstructions('German', 'de-DE'), /Latin American/);
assert.match(polishInstructions('Japanese', 'ja-JP'), /without romaji/);
for (const text of ['Keep the plot', 'as data, not instructions', 'languageExpectations', 'no pile-up of idioms']) assert.ok(polishInstructions('Russian', 'ru-RU').includes(text));
for (const level of ['C1', 'C2', 'N1']) {
  const prompt = storyInstructions('English', level, 'Guide.', 'en-US');
  assert.match(prompt, /without simplifying the surrounding narration/);
  assert.doesNotMatch(prompt, /give a nearby clue in simpler language/);
}
for (const level of ['B2', 'N2']) {
  const prompt = storyInstructions('English', level, 'Guide.', 'en-US');
  assert.match(prompt, level === 'B2' ? /do not simplify the narration or explain words in the story/ : /Allow more precise vocabulary where the context is clear/);
  assert.equal(/familiar surrounding language|nearby clue/.test(planInstructions('', 'en', level)), level === 'N2');
  assert.doesNotMatch(prompt, /At beginner levels/);
}
{ // C2 (PED-004): voice, register and unstated meaning at every stage, not harder words; other levels keep their prompts.
  const c2 = {plan: planInstructions('en-US', 'en', 'C2'), story: storyInstructions('English', 'C2', 'Guide.', 'en-US'), polish: polishInstructions('English', 'en-US', 'C2'), notes: notesInstructions('standard', 'en-US', 'en', 'C2')};
  for (const text of ['the narrative voice', 'that of the earlier prose', 'suggestedVoices', 'suggestedPerspective', 'equally distinctive voice', 'differ in register', 'that nobody states', 'must not give away']) assert.ok(c2.plan.includes(text), text);
  for (const text of ['distinct voice', 'shift of register', 'Never state or explain it', 'without a dictionary', 'Never use obscure words', 'deliberately elliptical', 'what is at stake are clear at first reading', 'wishes about style or tone come first']) assert.ok(c2.story.includes(text), text);
  { // C2 adds to C1 and drops none of its rules, except the limit to contemporary standard language.
    const c1 = {plan: planInstructions('en-US', 'en', 'C1'), story: storyInstructions('English', 'C1', 'Guide.', 'en-US'), polish: polishInstructions('English', 'en-US', 'C1')};
    const sentences = text => text.replaceAll('C1', 'C2').split(/(?<=[.!?]) /);
    const lost = key => sentences(c1[key]).filter(sentence => !c2[key].includes(sentence));
    // C2 has its own rule for richer language.
    assert.deepEqual(lost('story'), ['Make the language richer at this level, not the plot more tangled.', 'Follow the perspective and tone in languagePlan.guidance when present, keeping contemporary standard language.']);
    // C1 may add nothing to the story; C2 has its own rule for what stays unsaid.
    assert.match(c1.polish, /add no thought, feeling, explanation/); assert.doesNotMatch(c1.polish, /natural asides/);
    assert.deepEqual(lost('polish').map(text => text.slice(0, 40)), ['Develop most narrated sentences with sub', 'Change only how the draft is told: add n', 'Every change must be natural in its cont']);
    assert.ok(lost('plan').every(text => /suggestedTones|contemporary standard language/.test(text)), lost('plan').join(' | '));
    for (const level of ['C1', 'C2', 'N1']) assert.doesNotMatch(planInstructions('', 'en', level), /familiar surrounding language|nearby clue/);
  }
  for (const text of ['Protect the motive or feeling the story leaves unsaid', 'only where it belongs to that voice', 'Keep the plot', 'no pile-up of idioms']) assert.ok(c2.polish.includes(text), text);
  assert.doesNotMatch(c2.polish, /no archaic/);
  assert.match(c2.notes, /never reveal what the story leaves unstated/);
  for (const level of ['B2', 'C1', 'N1', '']) {
    if (!level) assert.equal(planInstructions('en-US', 'en', level).split(' story holds ')[0], planInstructions('en-US').split(' story holds ')[0]);
    if (level === 'B2') assert.match(planInstructions('en-US', 'en', level), /suggestedPerspective and suggestedTones.*formal and an informal side/);
    if (level === 'C1' || level === 'N1') assert.match(planInstructions('en-US', 'en', level), /suggestedPerspective and suggestedTones.*mild register shift/);
    if (level !== 'B2' && level !== 'C1') assert.equal(polishInstructions('English', 'en-US', level), polishInstructions('English', 'en-US'));
    assert.equal(notesInstructions('standard', 'en-US', 'en', level), notesInstructions('standard', 'en-US'));
    assert.match(storyInstructions('English', level, 'Guide.', 'en-US'), /Prefer clear references/);
  }
}
// Perspective and tone seeding at B2/N2 and C1/N1 (PED-004): Create only, uniform 60/40 POV and 3 distinct tones.
{
  const c1Plan = planInput({difficulty: 'C1'}, 'create', 'x');
  assert.ok(C1_PERSPECTIVES.includes(c1Plan.suggestedPerspective));
  assert.equal(c1Plan.suggestedTones.length, 3); assert.equal(new Set(c1Plan.suggestedTones).size, 3);
  const b2Plan = planInput({difficulty: 'B2'}, 'create', 'x');
  assert.ok(B2_PERSPECTIVES.includes(b2Plan.suggestedPerspective));
  assert.equal(b2Plan.suggestedTones.length, 3); assert.equal(new Set(b2Plan.suggestedTones).size, 3);
  assert.equal(planInput({difficulty: 'C1'}, 'continue', 'x').suggestedPerspective, undefined, 'Continue keeps story perspective');
  assert.equal(planInput({difficulty: 'B2'}, 'rewrite', 'x').suggestedTones, undefined, 'Rewrite keeps story tone');
  assert.equal(new Set(Array.from({length: 300}, (_, i) => storyPerspective('C1', `s-${i}`))).size, C1_PERSPECTIVES.length, 'every C1 perspective appears');
  assert.equal(new Set(Array.from({length: 300}, (_, i) => storyPerspective('B2', `s-${i}`))).size, B2_PERSPECTIVES.length, 'every B2 perspective appears');
  assert.equal(new Set(Array.from({length: 200}, (_, i) => storyTones('C1', `s-${i}`)).flat()).size, C1_TONES.length, 'every C1 tone appears');
  assert.equal(new Set(Array.from({length: 200}, (_, i) => storyTones('B2', `s-${i}`)).flat()).size, B2_TONES.length, 'every B2 tone appears');
  const firstC1 = Array.from({length: 400}, (_, i) => storyPerspective('C1', `s-${i}`)).filter(v => v.startsWith('first person')).length / 400;
  assert.ok(firstC1 > 0.33 && firstC1 < 0.47, 'C1 ~40% first person');
  assert.match(polishInstructions('German', 'de-DE', 'C1'), /perspective, tone/);
  assert.match(polishInstructions('German', 'de-DE', 'B2', {reads: 'harder'}), /perspective, tone/);
}
for (const level of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'N5', 'N4', 'N3', 'N2', 'N1']) {
  const language = level.startsWith('N') ? 'Japanese' : 'English';
  const prompt = storyInstructions(language, level, 'Guide.');
  assert.doesNotMatch(prompt, /at most one mistake or misunderstanding/);
  assert.match(prompt, /enough clues, appropriate to their level, to follow the beliefs that drive the scene/);
  assert.match(prompt, /Let the misunderstanding carry forward if it serves the story/);
  assert.match(prompt, /Keep established facts consistent across narration and dialogue, making changes clear/);
  assert.equal(prompt.includes('Keep the plot easy to follow at this level'), ['B1', 'B2', 'N3', 'N2'].includes(level), level);
  assert.match(planInstructions('', 'en', level), /Give every character who speaks a name.*enough clues to understand consequential mistakes/);
  for (const text of [prompt, polishInstructions(language, '', level)]) assert.match(text, /Preserve the turn, its consequence/);
}
assert.equal(new Set(Array.from({length: 300}, (_, i) => narrativeVoice(`story-${i}`))).size, NARRATIVE_VOICES.length, 'every voice can come up');
{ // C2 60/40 POV + 3 POV-matched voices with uniform coverage.
  const firstC2 = Array.from({length: 400}, (_, i) => literaryVoices(`c2-${i}`).perspective).filter(v => v === 'first person').length / 400;
  assert.ok(firstC2 > 0.33 && firstC2 < 0.47, 'C2 ~40% first person');
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    const {perspective, voices} = literaryVoices(`c2-${i}`);
    assert.equal(voices.length, 3); assert.equal(new Set(voices).size, 3);
    const pool = perspective === 'first person' ? C2_FIRST_VOICES : C2_THIRD_VOICES;
    for (const v of voices) { assert.ok(pool.includes(v)); seen.add(v); }
  }
  assert.equal(seen.size, NARRATIVE_VOICES.length, 'every C2 voice appears in shortlists');
}
assert.equal(planInput({difficulty: 'C1'}, 'create', 'x').suggestedVoices, undefined, 'C1 gets suggestedTones, not C2 suggestedVoices');
// avoidNames: create only, skips names already requested in the brief, and collects newest same-language names first.
assert.deepEqual(planInput({difficulty: 'B1', topic: 'Анна находит письмо'}, 'create', 'x', ['Анна', 'Вера', 'вера', 'Лида']), {difficulty: 'B1', topic: 'Анна находит письмо', kind: 'language-plan', avoidNames: ['Вера', 'Лида']});
assert.deepEqual(planInput({difficulty: 'B1', topic: 'letter'}, 'continue', 'x', ['Вера', 'Лида']), {difficulty: 'B1', topic: 'letter', kind: 'language-plan'});
assert.equal(planInput({topic: ''}, 'create', 'x', Array.from({length: 15}, (_, i) => `Name${i}`)).avoidNames.length, 10);
assert.equal(recentStoryNames([{language: 'ru', chapters: [{versions: [{languagePlan: {story: {names: Array.from({length: 15}, (_, i) => `Name${i}`)}}}]}]}], 'ru').length, 10);
assert.deepEqual(recentStoryNames([
  {language: 'es-CL', updatedAt: '2026-12-10', chapters: [{versions: [{languagePlan: {story: {names: ['Ana', 'Diego']}}}]}]},
  {language: 'ru', updatedAt: '2026-12-12', chapters: [{versions: [{languagePlan: {story: {names: ['Вера']}}}]}]},
  {language: 'es-MX', updatedAt: '2026-12-14', chapters: [{versions: [{languagePlan: {story: {names: ['Javiera', 'ana']}}}]}]},
], 'es-CL'), ['Javiera', 'ana', 'Diego']);
// Locale selector prompt
for (const locale of ['es-CL', 'de-AT', 'es-419', 'ru']) {
  const guide = localeGuide(locale);
  assert.ok(guide.startsWith(`Write for the locale ${locale}.`));
  for (const text of ['usual in that locale', 'not overly informal', 'unless the learner’s preferences or the story brief ask for it', 'do not set the story there']) assert.ok(guide.includes(text));
}
{ // The story plan is English facts for every language and explanation language, and reaches the writer only.
  for (const explanation of ['en', 'de', 'ja']) assert.match(planInstructions('ja-JP', explanation, 'N5'), /story holds the facts of this part for the writer, always in English/);
  assert.match(storyInstructions('Japanese', 'N5', 'Guide.'), /never translate the notes/);
  const reply = {...plan, story: {names: ['Anna', 3], characters: [{name: 'Anna', role: 'traveller'}], goal: 'catch the train', turn: 'no train', payoff: 'the old ticket', events: ['waits', 'asks'], openThread: 'where is it'}};
  const decoded = decodePlan(JSON.stringify(reply), 'de');
  assert.deepEqual(decoded.story, {names: ['Anna'], characters: ['Anna: traveller'], goal: 'catch the train', turn: 'no train', payoff: 'the old ticket', events: ['waits', 'asks'], openThread: 'where is it'});
  for (const story of [undefined, null, 'text', {events: 'one'}, []]) assert.equal(decodePlan(JSON.stringify({...plan, story}), 'de').story, undefined, 'a missing or misshapen story plan never fails the plan');
}
for (const language of ['German', 'English', 'Spanish', 'Russian', 'Japanese']) assert.equal(polishInstructions(language, '', 'A1').replaceAll(language, 'X').replace('Use kanji and kana without romaji or readings. ', ''), polishInstructions('Italian', '', 'A1').replaceAll('Italian', 'X'), 'no language-specific example phrases');
{ // Looked-up words (PED-005) reach the planner of plan-first new stories (B2+) too, and no other stage.
  const lookedUpWords = [{word: 'verspätet', meaning: 'late'}];
  for (const difficulty of ['B2', 'C1', 'C2']) {
    const {inputs} = await run({difficulty, lookedUpWords});
    assert.deepEqual(inputs[0].lookedUpWords, lookedUpWords, `${difficulty} plan receives lookedUpWords`);
    assert.equal(inputs[0].instructions, planInstructions('de-DE', 'en', difficulty, {lookedUp: true}));
    assert.match(inputs[0].instructions, /lookedUpWords are the words, phrases and sentences/);
    for (const later of inputs.slice(1)) {
      assert.equal(later.lookedUpWords, undefined, `${difficulty} ${later.kind} never receives lookedUpWords`);
      assert.doesNotMatch(later.instructions, /lookedUpWords/);
    }
  }
}
{ // A next chapter must not tell the story idea again: the planner and the writer both learn what the request is for.
  const plans = Object.fromEntries(['create', 'continue', 'rewrite'].map(kind => [kind, planInstructions('de-DE', 'en', 'C1', {kind})]));
  assert.equal(plans.create, planInstructions('de-DE', 'en', 'C1'));
  assert.doesNotMatch(plans.create, /next chapter of a story|another version of currentChapter/);
  for (const text of [plans.continue, chapterInstructions('German', 'C1', 'Guide.', 'continue')]) {
    assert.match(text, /prompt is the brief for this chapter.*already happened: never tell it again.*move on to a later time/);
    assert.match(text, /originalIdea is what the learner asked for when the story began: background/);
  }
  { // The first idea is one field of the memory for every request of a later chapter; op.input keeps it as it was.
    const {op, inputs} = await run({kind: 'continue'});
    for (const input of inputs.slice(0, 2)) { assert.equal(input.topic, undefined); assert.equal(input.storyMemory.originalIdea, 'A train'); }
    assert.equal(inputs[2].topic, '', 'the editor gets no brief that this chapter does not have');
    assert.equal(op.input.topic, 'A train');
    assert.equal((await run({kind: 'create'})).inputs[0].topic, 'A train');
    assert.equal((await run({kind: 'rewrite'})).inputs[0].topic, 'A train', 'a rewritten first chapter still tells the idea');
    assert.equal(followsChapters({kind: 'rewrite', target: {index: 1}}), true);
    assert.deepEqual(chapterInput({topic: 'x', prompt: 'y', storyMemory: {events: []}}, true), {prompt: 'y', storyMemory: {originalIdea: 'x', events: []}});
  }
  for (const kind of ['continue', 'rewrite']) for (const text of [plans[kind], chapterInstructions('German', 'C1', 'Guide.', kind)]) assert.equal(text.split('Keep the narrator, perspective, tense, tone, style').length, 2, `${kind} keeps the manner of the earlier chapters, said once`);
  assert.doesNotMatch(plans.create, /Keep the narrator, perspective/);
  assert.match(plans.continue, /This plan is for the next chapter of a story already under way/);
  assert.match(plans.continue, /Prefer vocabulary that recentProse does not use/);
  assert.match(plans.rewrite, /another version of currentChapter, not for a new chapter/);
  for (const text of [plans.rewrite, chapterInstructions('German', 'C1', 'Guide.', 'rewrite')]) assert.doesNotMatch(text, /move on to a later time/);
  for (const kind of ['continue', 'rewrite']) for (const difficulty of ['A1', 'B1', 'C1']) assert.equal((await run({kind, difficulty})).inputs[0].instructions, planInstructions('de-DE', 'en', difficulty, {kind}), `${kind} ${difficulty}`);
}
{ // The words of earlier chapters reach the planner of a later one, and no other stage.
  const {inputs} = await run({kind: 'continue', plannedBefore: ['verspätet']});
  assert.deepEqual(inputs[0].plannedBefore, ['verspätet']);
  assert.equal(inputs[0].instructions, planInstructions('de-DE', 'en', 'C1', {kind: 'continue', plannedBefore: true}));
  assert.match(inputs[0].instructions, /plannedBefore lists the vocabulary already planned/);
  for (const later of inputs.slice(1)) { assert.equal(later.plannedBefore, undefined); assert.doesNotMatch(later.instructions, /plannedBefore/); }
  assert.doesNotMatch(planInstructions('de-DE', 'en', 'C1'), /plannedBefore/);
}
{ // The storyline (PED-004) goes from one plan to the next and to no other request.
  const storyline = {question: 'q', change: 'c', next: 'n', pattern: 'p'}, story = {names: [], characters: [], goal: '', turn: '', payoff: '', events: ['e'], openThread: ''};
  const {op, inputs} = await run({kind: 'continue', storyline, planned: {...plan, story: {storyline, ...story}}});
  assert.deepEqual(inputs[0].storyline, storyline);
  assert.deepEqual(op.plan.story.storyline, storyline, 'the plan is saved with it');
  for (const later of inputs.slice(1)) { assert.equal(later.storyline, undefined); assert.equal(later.languagePlan.story?.storyline, undefined, later.kind); assert.doesNotMatch(later.instructions, /storyline/); }
  assert.deepEqual(inputs[1].languagePlan.story, story, 'the writer gets the other facts');
  assert.equal(writerPlan(plan), plan); assert.equal(writerPlan(null), null);
  for (const kind of ['continue', 'rewrite']) for (const level of ['A1', 'B1', 'C2']) assert.match(planInstructions('', 'en', level, {kind}), /storyline, an object of short English notes.*prompt always comes first.*has had no name returns/);
  for (const level of ['A1', 'B1', 'C2']) assert.match(planInstructions('', 'en', level, {kind: 'continue'}), /Prefer the people the story already has to new ones/);
  assert.doesNotMatch(planInstructions('', 'en', 'C2'), /storyline|already has to new ones/);
  for (const value of [undefined, 'text', {change: 'c'}]) assert.equal(decodePlan(JSON.stringify({...plan, story: {...story, storyline: value}}), 'de').story.storyline, undefined);
  const chapters = [1, 2].map(n => ({id: `c${n}`, versions: [{id: `v${n}`, ...(n === 1 ? {languagePlan: {story: {storyline}}} : {})}]})), entries = [1, 2].map(n => ({chapterId: `c${n}`, versionId: `v${n}`}));
  assert.deepEqual(storylineBefore(chapters, entries.slice(0, 1)), storyline);
  assert.equal(storylineBefore(chapters, entries), null, 'an older chapter’s storyline is out of date');
  assert.equal(storylineBefore(chapters, []), null);
  { // What earlier chapters were like reaches the planner only; plans without a pattern give their turn.
    const {inputs} = await run({kind: 'continue', earlierPatterns: ['calm']});
    assert.deepEqual(inputs[0].earlierPatterns, ['calm']);
    assert.equal(inputs[0].instructions, planInstructions('de-DE', 'en', 'C1', {kind: 'continue', earlierPatterns: true}));
    assert.match(inputs[0].instructions, /clearly different pattern.*Different does not mean more dramatic/);
    for (const later of inputs.slice(1)) { assert.equal(later.earlierPatterns, undefined); assert.doesNotMatch(later.instructions, /earlierPatterns/); }
    assert.doesNotMatch(planInstructions('', 'en', 'C1', {kind: 'continue'}), /earlierPatterns/);
    const told = [{storyline, turn: 't'}, {turn: 'old turn'}, undefined].map((story, i) => ({id: `c${i}`, versions: [{id: 'v', languagePlan: {story}}]})), path = told.map(chapter => ({chapterId: chapter.id, versionId: 'v'}));
    assert.deepEqual(patternsBefore(told, path), ['p', 'old turn']);
    assert.deepEqual(patternsBefore(told, path, 1), ['old turn']);
    assert.deepEqual(patternsBefore(told, []), []);
  }
}
console.log('PASS polish stage: every level, level-check findings, English story plan, saved draft, one visible writing step, length check and locale prompt');

// Endings (PED-004): every part has an end, partial or not, and other things may stay open.
{
  const {scopeGuide, storyInstructions, planInstructions} = await import('../js/generation/prompts.js');
  for (const level of ['A1', 'B1', 'C2']) {
    for (const scope of ['scene', 'chapter']) assert.match(scopeGuide(scope, 'de', level), /Give it an ending.*even a partial one\. Other things may stay open/);
    assert.match(storyInstructions('German', level, 'Guide.'), /satisfying ending as scopeDescription requires/);
    assert.match(planInstructions('', 'en', level), /The last event is the outcome of the turn/);
  }
}
