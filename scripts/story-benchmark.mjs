// Story benchmark (development only). See docs/evaluation/generation-tests/story-benchmark/README.md.
//   node scripts/story-benchmark.mjs status
//   node scripts/story-benchmark.mjs score [--run <folder name>]
//   node scripts/story-benchmark.mjs distance [--set test] [--run <folder name or path>] [--against <folder name or path>]
//   node scripts/story-benchmark.mjs level-plot --out <file.svg> --run <name or path> [--against <name or path>] [--labels "pipeline,one prompt"]
//   node scripts/story-benchmark.mjs style [--run <folder name>]
//   node scripts/story-benchmark.mjs dialogue [--set test] [--run <folder name>]
//   node scripts/story-benchmark.mjs grammar [--set test] [--run <folder name or path>] [--language de] [--python <path>] [--published]
//   node scripts/story-benchmark.mjs readers --texts .reference-texts/readers.json
//   node scripts/story-benchmark.mjs plot --out <file.html> [--run <folder name>]
//   node scripts/story-benchmark.mjs compare [--set test] [--run <folder name>] [--baseline-run <folder name>]
//   node scripts/story-benchmark.mjs generate|readings --model <id> --effort <level> [--language es] [--levels C1,N1] [--set validation] [--topics letter,room] [--copies 2] [--endpoint http://localhost:8889]
// style reads the newest saved version of every case, or one run: sentences, connections, speech and what repeats between stories.
// dialogue describes what the people in the stories say, pooled by level, beside graded readers; it judges nothing.
// grammar counts structures above the level, beside published texts, and looks for the topics the plan chose; it needs Python with spaCy
// (scripts/grammar-levels/topics.py). --published measures the published texts again after a change of detectors or topic levels.
// readers measures downloaded graded readers (scripts/evaluation/published-readers.py) again; style shows their medians.
// --language <code> and --levels C1,N1 limit generate to the cases a prompt change affects.
// --set validation (default), test, stress or all: what generate writes and what score and style read. --topics picks some of them.
// --copies 2 writes each case twice.
// --baseline makes generate and readings work on the one-prompt control (baselines/): one request per scene, no plan, no edit.
// compare sets the pipeline's stories beside the control's of the same case, model, effort and copy.
// Live through `dev_server.py --chatgpt`: generate sends two requests per missing story (language plan, prose) and a third where the level or its check asks for an edit;
// from A1 to B1 and N5 to N3 it sends three (plan and draft together, language edit) and a fourth where the check asks for a level edit.
// readings sends one per Japanese story of that model without saved readings.
// Each story is saved as soon as it validates; a rerun requests only missing ones. Failed attempts are kept in
// failures.jsonl beside the stories, because how often a model's reply is unusable is part of the result.
import fs from 'node:fs';
import path from 'node:path';
import {RUNS, BASELINES, BASELINE_VERSION, currentBaseline, loadBaselines, MEASURES, currentPrompts, matchesCurrent, readingPrompt, loadRuns, latestRun, SETS, setOf, topicOf, fileOf, scoreStories, orderedPairs, newestStories, loadReference, styleTable, dialogueTable, repetitionOf, loadReaders, measureReaders, listsOf} from './evaluation/story-benchmark.mjs';
import {FEWEST_SPOKEN} from './evaluation/dialogue.mjs';
import {plotPage} from './evaluation/story-plots.mjs';
import {levelPlot} from './evaluation/level-plot.mjs';
import {connect as connectTo, runAll, write, writeStory, writeBaseline} from './evaluation/live-stories.mjs';
import {levelCheck} from './evaluation/level-check.mjs';
import {placeStory, distances, distanceChange, storiesIn, levelFit, loadPublished, publishedRange, FEW_TEXTS, FEWEST_STORIES} from './evaluation/published-distance.mjs';
import {GRAMMAR_LANGUAGES, MIN_TOPICS, MIN_TOKENS, topicList, countVersion, countGrammar, grammarReport, publishedRates, loadPublishedGrammar, savePublishedGrammar} from './evaluation/story-grammar.mjs';
import {parseContent, readingPlan, attachReadings} from '../js/generation/learning-validation.js';

const [command, ...args] = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
const connect = () => connectTo({model: option('--model'), effort: option('--effort'), endpoint: option('--endpoint', 'http://localhost:8889')});
// --effort is that of the plan and the first text; the edits of a draft-first story think longer, as in the app.
const EDIT_EFFORT = 'high';
const set = option('--set', 'validation'), topics = option('--topics')?.split(',');
if (set !== 'all' && !SETS.includes(set)) throw Error(`Unknown set: ${set}`);
const inSet = item => (set === 'all' || setOf(item) === set) && (!topics || topics.includes(topicOf(item)));
const baseline = args.includes('--baseline');
const groups = stories => Map.groupBy(stories, story => `${story.model} ${story.effort}`);

function status() {
  const current = currentPrompts();
  for (const run of loadRuns()) {
    console.log(`${path.basename(run.dir)}: ${matchesCurrent(run.prompts, current) ? 'matches the current story prompts' : 'older story prompts'}`);
    for (const [name, stories] of groups(run.stories)) console.log(`  ${name}: ${SETS.map(name => [name, stories.filter(story => setOf(story) === name).length]).filter(([, count]) => count).map(([name, count]) => `${count} ${name}`).join(', ')}`);
  }
  if (!loadRuns().some(run => matchesCurrent(run.prompts, current))) console.log(`No stories yet for the current story prompts (${current.promptVersion}).`);
  for (const run of loadBaselines()) {
    console.log(`Baseline ${path.basename(run.dir)}: ${matchesCurrent(run.prompts, currentBaseline()) ? 'matches the current one-prompt control' : 'an older control'}`);
    for (const [name, stories] of groups(run.stories)) console.log(`  ${name}: ${SETS.map(name => [name, stories.filter(story => setOf(story) === name).length]).filter(([, count]) => count).map(([name, count]) => `${count} ${name}`).join(', ')}`);
  }
}

function score() {
  const name = option('--run'), run = name ? loadRuns().find(item => path.basename(item.dir) === name) : latestRun();
  if (!run) throw Error('No saved run.');
  console.log(`Run ${path.basename(run.dir)}, set ${set}`);
  for (const [group, stories] of groups(run.stories.filter(inSet))) {
    const scored = scoreStories(stories);
    console.log(`\n${group}`);
    console.table(Object.fromEntries(scored.sort((a, b) => run.prompts.cases.findIndex(c => c.id === a.id) - run.prompts.cases.findIndex(c => c.id === b.id)).map(story => [story.id + (story.copy > 1 ? ` (${story.copy})` : ''), Object.fromEntries(Object.keys(MEASURES).map(m => [m, story.features[m] ?? '']))])));
    const pairs = Object.keys(MEASURES).map(m => [m, orderedPairs(scored, m)]), list = pick => pairs.map(([m, counts]) => { const {correct, total} = pick(counts); return `${m} ${correct}/${total}`; }).join(', ');
    console.log('Higher level measured as harder, without C1 against C2: ' + list(counts => counts));
    console.log('C2 measured as harder than C1 (N1): ' + list(counts => counts.c1c2));
  }
}

function style() {
  const name = option('--run'), run = name && loadRuns().find(item => path.basename(item.dir) === name);
  if (name && !run) throw Error(`No saved run ${name}.`);
  for (const [group, stories] of groups((run ? run.stories : newestStories()).filter(inSet))) {
    console.log(`\n${group}: ${stories.length} stories of set ${set}, prompts ${[...new Set(stories.map(story => story.promptVersion))].sort().join(', ')}. Medians; chapters left out.`);
    console.table(styleTable(stories, loadReference(), loadReaders()));
    for (const [language, found] of Object.entries(repetitionOf(stories))) {
      const show = items => items.slice(0, 8).map(item => `${item.text} ${item.stories}`).join(', ') || 'none';
      console.log(`${language}, ${found.stories} stories. Names in several: ${show(found.names)}. Phrases in three or more, across topics: ${show(found.phrases)}.`);
    }
  }
}

function dialogue() {
  const name = option('--run'), run = name && loadRuns().find(item => path.basename(item.dir) === name);
  if (name && !run) throw Error(`No saved run ${name}.`);
  console.log(`What the people in the stories say, pooled by level. It describes and judges nothing.
speechShare: % of all words. speechSentence, narrationSentence: words per sentence. hardSpeech: % of spoken words above A2 or N4 in the graded lists.
Empty: under ${FEWEST_SPOKEN} sentences. Compare within one language; publishers' levels are their own.`);
  for (const [group, stories] of groups((run ? run.stories : newestStories()).filter(inSet))) {
    console.log(`\n${group}, set ${set}, prompts ${[...new Set(stories.map(story => story.promptVersion))].sort().join(', ')}. Chapters left out.`);
    console.table(Object.fromEntries(Object.entries(dialogueTable(stories, loadReaders())).map(([key, row]) => [key, Object.fromEntries(Object.entries(row).map(([measure, value]) => [measure, value ?? '']))])));
  }
}

// Stories of one side with their distance from published texts. A side is a run's name or a folder of saved stories;
// without a name, the newest story of each case.
function chosenStories(name) {
  const run = name && loadRuns().find(item => path.basename(item.dir) === name);
  if (name && !run && !fs.existsSync(name)) throw Error(`No saved run or folder ${name}.`);
  return (run ? run.stories : name ? storiesIn(name) : newestStories()).filter(item => inSet(item) && (set !== 'all' || setOf(item) !== 'stress') && item.scope !== 'chapter');
}
function placedStories(name) {
  return chosenStories(name).flatMap(story => { const place = placeStory(story, listsOf(story.language).frequency); return place ? [{...place, id: story.id, group: `${story.model} ${story.effort}`, promptVersion: story.promptVersion}] : []; });
}

// How well stories fit their level beside published texts, per model, language and level; with --against, both sides on the cases they share.
function distance() {
  const published = loadPublished(), size = value => Math.abs(value).toFixed(2);
  // The direction in words: a signed number beside the error is easily read on the error's scale.
  const lean = value => Number(size(value)) ? `${size(value)} too ${value > 0 ? 'hard' : 'easy'}` : '0.00';
  const problems = fit => fit.verdict === null ? `under ${FEWEST_STORIES} stories` : fit.verdict.join(', ') || 'none found';
  const between = ([low, high], text) => `${text(low)} to ${text(high)}`;
  const show = items => {
    const fit = levelFit(items, published), {inside, error, bias} = fit.expected, count = items.length;
    const compare = (value, [low, high], below, above) => value < low ? below : value > high ? above : 'as usual';
    console.table({
      'As difficult as published texts of the level': {[`these ${count} stories`]: `${fit.inside} of ${count} (${Math.round(fit.inside / count * 100)}%)`, [`${count} published texts, usually`]: `${between(inside, Math.round)} of ${count}`, comparison: compare(fit.inside, inside, 'fewer than usual', 'more than usual')},
      'Average error (MAE), 0 is perfect': {[`these ${count} stories`]: size(fit.error), [`${count} published texts, usually`]: between(error, size), comparison: compare(fit.error, error, 'closer than usual', 'further off than usual')},
      'Average direction (bias), 0 is balanced': {[`these ${count} stories`]: lean(fit.bias), [`${count} published texts, usually`]: between(bias, lean), comparison: compare(fit.bias, bias, 'easier than usual', 'harder than usual')}
    });
    console.log(`Problems: ${problems(fit)}.\n`);
    const row = own => { const fit = levelFit(own, published); return {'as difficult as published': `${fit.inside} of ${own.length}`, 'error (MAE)': size(fit.error), direction: lean(fit.bias), problems: problems(fit)}; };
    const rows = [];
    for (const [language, levels] of Object.entries(distances(items).languages)) {
      const own = items.filter(item => item.language === language);
      for (const level of Object.keys(levels.levels)) {
        const range = publishedRange(published, language, level);
        rows.push([`${language} ${level}`, {...row(own.filter(item => item.level === level)), 'published texts lie between': between([range.low, range.high], lean), 'how many': `${range.texts.length}${range.few ? ' few' : ''}`}]);
      }
      rows.push([`${language} all`, row(own)]);
    }
    console.table(Object.fromEntries(rows));
  };
  const now = Map.groupBy(placedStories(option('--run')), item => item.group), old = option('--against') && Map.groupBy(placedStories(option('--against')), item => item.group);
  if (!now.size) throw Error('No stories to measure.');
  console.log(`Are the stories as difficult as published texts of their level?
- A story is as difficult as published texts when it lies within the middle 80% of those of its level.
- Error and direction share one unit: 1 is how far a published text typically lies from the middle of its level.
- "Usually" is what 95 of 100 random sets of as many published texts get, from the same languages and levels.
- "Few" marks levels with under ${FEW_TEXTS} published texts: their limits are rough.`);
  for (const [group, items] of now) {
    console.log(`\n${group}, set ${set}, prompts ${[...new Set(items.map(item => item.promptVersion))].sort().join(', ')}`);
    if (!old) { show(items); continue; }
    const found = old.has(group) && distanceChange(old.get(group), items);
    if (!found) { console.log('No cases in common.'); continue; }
    console.log('Before:'); show(found.before); console.log('After:'); show(found.after);
    console.log(`${found.cases} cases in common: the error ${found.change < 0 ? 'fell' : 'rose'} by ${size(found.change)} per case${found.margin === null ? '' : ` (±${size(found.margin)})`}.`);
  }
}

// The same as a figure: published ranges with every story as a dot.
function levelPlotFile() {
  const out = option('--out'), against = option('--against'), run = option('--run');
  if (!out || !run) throw Error('Give --run <name or path> and --out <file.svg>.');
  const [now, old] = (option('--labels') || 'stories,before').split(','), filled = placedStories(run), hollow = against ? placedStories(against) : [];
  const sides = [...new Set(filled.map(item => item.group))].sort().reverse().flatMap((group, model) => [{name: `${group}, ${old}`, model, filled: false, items: hollow.filter(item => item.group === group)}, {name: `${group}, ${now}`, model, filled: true, items: filled.filter(item => item.group === group)}]).filter(side => side.items.length);
  fs.writeFileSync(out, levelPlot(sides, loadPublished()));
  console.log(`${sides.map(side => `${side.name}: ${side.items.length}`).join('; ')}. Saved in ${out}`);
}

// Grammar above the level: a measure of its own, never part of the difficulty score.
async function grammar() {
  const python = option('--python', 'python3'), only = option('--language');
  if (only && !GRAMMAR_LANGUAGES.includes(only)) throw Error(`Unknown language: ${only}`);
  if (args.includes('--published')) {
    for (const language of only ? [only] : GRAMMAR_LANGUAGES) {
      const list = topicList(language), levels = publishedRates(await countGrammar(language, python), list);
      savePublishedGrammar({[language]: {version: countVersion(language, list), levels}});
      console.log(`${language}: ${Object.entries(levels).map(([level, rates]) => `${level} ${rates.length}`).join(', ')} texts`);
    }
    return;
  }
  const published = loadPublishedGrammar(), stories = chosenStories(option('--run')).map(story => ({...story, language: story.language.slice(0, 2)})).filter(story => !only || story.language === only);
  if (!stories.length) throw Error('No stories to measure.');
  console.log(`Grammar above the level: uses per 1,000 tokens of the topics that the app lists above the story's level.
"Above the published range" counts stories with more than 90 of 100 published texts of the level; about 1 in 10 is usual.
It describes and decides nothing. Counts come from rules that miss some uses and include some wrong ones.
Levels with fewer than ${MIN_TOPICS} countable topics above them are left out, and stories under ${MIN_TOKENS} tokens.`);
  const languages = await Promise.all([...Map.groupBy(stories, story => story.language)].sort(([a], [b]) => a.localeCompare(b)).map(async ([language, own]) => ({language, own, counts: await countGrammar(language, python, own.map(story => story.story))})));
  for (const name of [...groups(stories).keys()].sort()) {
    console.log(`\n${name}, set ${set}`);
    const table = {}, used = [], planned = [];
    for (const {language, own, counts} of languages) {
      const at = own.flatMap((story, index) => `${story.model} ${story.effort}` === name ? [index] : []), list = topicList(language);
      const current = published[language]?.version === countVersion(language, list);
      if (!current) console.log(`${language}: the published texts were counted with other detectors or topic levels; run grammar --published --language ${language}.`);
      const report = grammarReport(at.map(index => own[index]), {...counts, texts: at.map(index => counts.texts[index])}, list, current ? published[language].levels : null);
      for (const [level, row] of Object.entries(report.levels)) {
        table[`${language} ${level}`] = {stories: row.stories, 'per 1,000': row.median.toFixed(1), 'published texts': row.published ? row.published.median.toFixed(1) : '', '90% of them up to': row.published ? `${row.published.high.toFixed(1)}${row.published.few ? ' few' : ''}` : '', 'above the published range': row.published ? `${row.over} of ${row.stories}` : ''};
        if (row.found.length) used.push(`${language} ${level}: ${row.found.slice(0, 4).map(item => `${item.topic} (${item.level}, ${item.stories} ${item.stories === 1 ? 'story' : 'stories'}, ${item.uses} ${item.uses === 1 ? 'use' : 'uses'})`).join('; ')}`);
      }
      planned.push(...report.planned.map(item => ({...item, language})));
    }
    console.table(table);
    if (used.length) console.log(`Most common above the level:\n- ${used.join('\n- ')}`);
    if (!planned.length) { console.log('Planned topics: none of these plans names a topic of the list.'); continue; }
    const countable = planned.filter(item => !item.why), missing = countable.filter(item => !item.uses);
    const share = items => `${items.filter(item => item.uses).length} of ${items.length}`;
    console.log(`Planned topics found in the story: ${share(countable.filter(item => !item.unchecked))} with a checked rule, ${share(countable.filter(item => item.unchecked))} with a rule nobody has checked. ${planned.length - countable.length} more cannot be counted.`);
    if (missing.length) console.log(`Not found (read these: the rules miss some uses):\n- ${missing.map(item => `${item.story}: ${topicList(item.language).topics.get(item.topic).topic}${item.unchecked ? ' (unchecked rule)' : ''}`).join('\n- ')}`);
  }
}

function readers() {
  if (!option('--texts')) throw Error('Give --texts <file.json>.');
  console.table(Object.fromEntries(Object.entries(measureReaders(option('--texts'))).map(([name, row]) => [name, Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'dialogue').map(([key, value]) => [key, Array.isArray(value) ? value.join(' / ') : value]))])));
}

function plot() {
  const name = option('--run'), out = option('--out');
  const run = loadRuns().findLast(item => (!name || path.basename(item.dir) === name) && fs.existsSync(path.join(item.dir, 'judgements.json')));
  if (!run) throw Error('No saved run with judgments.');
  if (!out) throw Error('Give --out <file.html>.');
  fs.writeFileSync(out, plotPage(run));
  console.log(`Run ${path.basename(run.dir)} plotted in ${out}`);
}

async function generate() {
  const only = option('--language'), levels = option('--levels')?.split(',');
  if (only && !currentPrompts().cases.some(item => item.language === only)) throw Error(`Unknown language: ${only}`);
  const copies = Number(option('--copies', 1));
  if (!Number.isInteger(copies) || copies < 1) throw Error('--copies needs a whole number.');
  const {model, effort, ask} = await connect(), {ask: edit} = baseline ? {} : await connectTo({model, effort: EDIT_EFFORT, endpoint: option('--endpoint', 'http://localhost:8889')}), current = baseline ? currentBaseline() : currentPrompts();
  const saved = (baseline ? loadBaselines() : loadRuns()).findLast(run => matchesCurrent(run.prompts, current));
  const dir = saved?.dir || path.join(baseline ? BASELINES : RUNS, current.promptVersion);
  if (!saved && fs.existsSync(dir)) throw Error(`${current.promptVersion} already has stories from different prompts; raise ${baseline ? 'BASELINE_VERSION' : 'PROMPT_VERSION'}.`);
  const wanted = current.cases.filter(item => inSet(item) && (!only || item.language === only) && (!levels || levels.includes(item.level)));
  // Only the cases a run writes are saved with it; later ones join it, and the run keeps its hash and its retired chapters.
  const kept = new Set([...(saved?.prompts.cases || []), ...wanted].map(item => item.id));
  const prompts = {...(saved ? saved.prompts : {...current, createdAt: new Date().toISOString()}), cases: [...current.cases.filter(item => kept.has(item.id)), ...(saved?.prompts.cases || []).filter(item => item.input?.scope === 'chapter')]};
  write(path.join(dir, 'prompts.json'), prompts);
  const folder = path.join(dir, `${model}-${effort}`), file = item => path.join(folder, fileOf(item.id, item.copy));
  const stories = wanted.flatMap(item => Array.from({length: copies}, (_, i) => ({...item, ...(i ? {copy: i + 1} : {})})));
  if (baseline) return runAll(stories.filter(item => !fs.existsSync(file(item))), folder, async (item, trace) => {
    const started = Date.now(), {title, story, names, levelCheck} = await writeBaseline(ask, item, trace);
    write(file(item), {id: item.id, ...(item.copy ? {copy: item.copy} : {}), language: item.language, level: item.level, scope: 'scene', method: 'one-prompt', model, effort, promptVersion: BASELINE_VERSION, storyPromptHash: prompts.storyPromptHash, createdAt: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 1000), title, story, names, levelCheck});
    return `saved (${story.length} characters)`;
  });
  await runAll(stories.filter(item => !fs.existsSync(file(item))), folder, async (item, trace) => {
    const started = Date.now();
    const {languagePlan, draft, languageEdit, findings, title, story, levelCheck} = await writeStory(ask, item, trace, edit);
    write(file(item), {id: item.id, ...(item.copy ? {copy: item.copy} : {}), language: item.language, level: item.level, scope: item.input.scope, ...(item.method ? {method: item.method, editEffort: EDIT_EFFORT} : {}), model, effort, promptVersion: current.promptVersion, storyPromptHash: prompts.storyPromptHash, createdAt: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 1000), languagePlan, ...(draft ? {draft} : {}), ...(languageEdit ? {languageEdit} : {}), ...(findings ? {findings} : {}), title, story, levelCheck});
    return `saved (${story.length} characters)`;
  });
}

async function readings() {
  const {model, effort, ask} = await connect(), run = baseline ? loadBaselines().at(-1) : latestRun();
  if (!run) throw Error(baseline ? 'No saved baseline.' : 'No saved run.');
  const folder = path.join(run.dir, `${model}-${effort}`), file = item => path.join(folder, 'readings', fileOf(item.id, item.copy));
  const stories = run.stories.filter(item => item.language === 'ja' && item.model === model && item.effort === effort && !fs.existsSync(file(item)));
  await runAll(stories, folder, async (item, trace) => {
    const content = {title: item.title, story: item.story}, plan = readingPlan(content);
    const {titleSegments, storySegments} = attachReadings(content, plan, parseContent(trace.raw = await ask(readingPrompt, {kind: 'readings', languageCode: 'ja', spans: plan.spans})));
    write(file(item), {id: item.id, model, effort, instructions: readingPrompt, createdAt: new Date().toISOString(), titleSegments, storySegments});
    return `${plan.spans.length} readings saved`;
  });
}

// The pipeline against the one-prompt control, on the cases both wrote. Use --set test: the pipeline's prompts were
// tuned on the validation topics. Japanese measures use readings only where both stories of a pair have them.
function compare() {
  const name = option('--run'), baseName = option('--baseline-run');
  const run = loadRuns().findLast(item => name ? path.basename(item.dir) === name : matchesCurrent(item.prompts));
  const control = loadBaselines().findLast(item => !baseName || path.basename(item.dir) === baseName);
  if (!run) throw Error(name ? `No saved run ${name}.` : 'No run for the current story prompts; give --run.');
  if (!control) throw Error(baseName ? `No saved baseline ${baseName}.` : 'No saved baseline; write one with generate --baseline.');
  const key = story => `${story.model} ${story.effort} ${story.id} ${story.copy || 1}`, controls = new Map(control.stories.filter(inSet).map(story => [key(story), story]));
  const pairs = run.stories.filter(story => inSet(story) && story.scope !== 'chapter' && controls.has(key(story))).map(story => {
    const other = controls.get(key(story)), both = story.storySegments && other.storySegments;
    return both ? [story, other] : [{...story, storySegments: undefined}, {...other, storySegments: undefined}];
  });
  if (!pairs.length) throw Error(`Run ${path.basename(run.dir)} and baseline ${path.basename(control.dir)} share no stories in set ${set}.`);
  const methods = [['pipeline', pairs.map(([story]) => story)], ['one prompt', pairs.map(([, story]) => story)]];
  console.log(`Run ${path.basename(run.dir)} against baseline ${path.basename(control.dir)}, set ${set}: ${pairs.length} pairs (${[...groups(pairs.map(([story]) => story)).keys()].join(', ')}).`);
  const failures = dir => fs.readdirSync(dir, {withFileTypes: true}).filter(entry => entry.isDirectory()).flatMap(entry => {
    const file = path.join(dir, entry.name, 'failures.jsonl');
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line)).filter(item => inSet(item) && !/usage limit/i.test(item.error)) : [];
  }).length;
  console.log(`Unusable replies in set ${set} (usage-limit stops left out): pipeline ${failures(run.dir)}, one prompt ${failures(control.dir)}.`);

  // Level check: both sides checked again now, each with its own names (plan or reply).
  const reads = story => levelCheck({language: story.language, input: {difficulty: story.level}, plan: story.languagePlan}, story)?.summary.reads || 'unknown';
  const fit = {};
  for (const [label, stories] of methods) for (const story of stories) { const row = fit[`${story.language} ${label}`] ??= {}; row[reads(story)] = (row[reads(story)] || 0) + 1; }
  console.log('\nLevel check (reads as):'); console.table(fit);

  const ordered = {};
  for (const [label, stories] of methods) {
    const scored = scoreStories(stories);
    ordered[label] = Object.fromEntries(Object.keys(MEASURES).map(measure => { const {correct, total, c1c2} = orderedPairs(scored, measure); return [measure, `${correct}/${total} · C2>C1 ${c1c2.correct}/${c1c2.total}`]; }));
  }
  console.log('\nPairs of levels where the higher one measures as harder (words is length, not difficulty):'); console.table(ordered);

  const pipeline = styleTable(methods[0][1], loadReference(), loadReaders()), single = styleTable(methods[1][1]), rows = {};
  for (const [name, row] of Object.entries(pipeline)) {
    const band = /^\w+ (beginner|intermediate|advanced)$/.test(name);
    rows[band ? `${name} pipeline` : name] = row;
    if (band && single[name]) rows[`${name} one prompt`] = single[name];
  }
  console.log('\nStyle medians beside published fiction and graded readers:'); console.table(rows);

  for (const [label, stories] of methods) for (const [language, found] of Object.entries(repetitionOf(stories))) {
    const show = items => items.slice(0, 6).map(item => `${item.text} ${item.stories}`).join(', ') || 'none';
    console.log(`${label}, ${language}, ${found.stories} stories: ${found.names.length} names in several (${show(found.names)}); ${found.phrases.length} phrases in three or more across topics (${show(found.phrases)}).`);
  }
}

const commands = {status, score, distance, 'level-plot': levelPlotFile, style, dialogue, grammar, readers, plot, generate, readings, compare};
if (!commands[command]) throw Error('Expected status, score, distance, level-plot, style, dialogue, grammar, readers, plot, generate, readings or compare.');
await commands[command]();
