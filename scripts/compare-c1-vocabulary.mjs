// Live comparison (development only): do C1/N1 prompt changes make the vocabulary harder than B2/N2?
//   node scripts/compare-c1-vocabulary.mjs generate --model gpt-6.2-sol --effort low --endpoint http://localhost:8889
//   node scripts/compare-c1-vocabulary.mjs score
// --variant D limits generate to one variant.
// Eight benchmark cases (C1/N1, two topics) per variant; B2/N2 stories come from the saved benchmark run.
import fs from 'node:fs';
import path from 'node:path';
import {ROOT, currentPrompts, loadRuns, scoreStories, topicOf} from './evaluation/story-benchmark.mjs';
import {connect, runAll, write, writeStory} from './evaluation/live-stories.mjs';

const OUT = path.join(ROOT, 'docs/evaluation/generation-tests/story-benchmark/experiments/c1-vocabulary-2026-12-06');
const [command, ...args] = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
const replace = (text, from, to) => { if (text.split(from).length !== 2) throw Error(`Prompt changed, cannot find: ${from}`); return text.replace(from, () => to); };

const VOCABULARY = 'The reader is advanced: write the narration and dialogue as for adult native readers. Where a skilled native author would naturally choose a precise, less common verb, adjective, adverb, idiom or set phrase over the everyday one, choose it, throughout the story. Keep it natural: no jargon, archaic or ornate wording, and no rare objects added only to raise difficulty. ';
const removeFamiliar = ({plan, instructions}) => ({
  plan: replace(plan, 'Prefer familiar surrounding language and clear references. ', 'Prefer clear references. '),
  instructions: replace(instructions, 'Use familiar words and constructions for the surrounding narration. ', '')
});
const addVocabulary = prompts => ({...prompts, instructions: replace(prompts.instructions, 'Keep everyday terms and expressions', VOCABULARY + 'Keep everyday terms and expressions')});
const expressionPlan = prompts => ({...prompts, plan: replace(prompts.plan, 'Use guidance to flag any potentially unfamiliar scene terms that matter to understanding what happens and suggest a nearby clue in simpler language, such as an action or concrete detail, especially at beginner levels.', 'The reader is advanced: for vocabulary, choose less common verbs, adjectives, idioms and set phrases that a skilled native author would use in this scene, not nouns that merely name objects or places of the topic. Do not suggest explanatory clues in simpler language.')});
// D: sentence style instead of vocabulary; less common words in Spanish only, the one language far from published fiction.
const FAMILIAR = 'Use familiar words and constructions for the surrounding narration. ';
const STYLE = 'The reader is advanced: write as for adult native readers. Vary sentence length: let many sentences develop through subordinate clauses, participles or other natural linking, and set short ones against them for effect. Let narration and the characters’ inner thoughts carry most of the scene, with dialogue only where it matters. Keep it natural and easy to follow: no strings of clauses, padding or ornate wording just to lengthen a sentence. ';
const sentenceStyle = (prompts, item) => ({...prompts, instructions: replace(prompts.instructions, FAMILIAR, STYLE + (item.language === 'es-CL' ? VOCABULARY.replace('The reader is advanced: write the narration and dialogue as for adult native readers. ', '') : 'Use familiar words for the surrounding narration. '))});
const VARIANTS = {
  current: prompts => prompts,
  A: removeFamiliar,
  B: prompts => addVocabulary(removeFamiliar(prompts)),
  C: prompts => expressionPlan(addVocabulary(removeFamiliar(prompts))),
  D: sentenceStyle
};

async function generate() {
  const current = currentPrompts(), cases = current.cases.filter(item => ['C1', 'N1'].includes(item.level) && ['tickets', 'parcel'].includes(topicOf(item)));
  const items = Object.entries(VARIANTS).filter(([variant]) => !option('--variant') || variant === option('--variant')).flatMap(([variant, change]) => cases.map(item => ({...item, id: `${variant}/${item.id}`, case: item.id, variant, ...change({plan: current.plan, instructions: item.instructions}, item)})));
  const {model, effort, ask} = await connect({model: option('--model'), effort: option('--effort'), endpoint: option('--endpoint', 'http://localhost:8889')});
  const file = item => path.join(OUT, item.variant, `${item.case}.json`);
  await runAll(items.filter(item => !fs.existsSync(file(item))), OUT, async (item, trace) => {
    const result = await writeStory(ask, item.plan, {...item, polish: null}, trace);
    write(file(item), {id: item.case, variant: item.variant, language: item.language, level: item.level, model, effort, promptVersion: current.promptVersion, createdAt: new Date().toISOString(), prompts: {plan: item.plan, instructions: item.instructions, input: item.input}, ...result});
    return `saved (${result.story.length} characters)`;
  });
}

// Spanish from the run with the neutral Latin American guides, which D also used; A to C used the earlier ones.
function benchmark() {
  const stories = name => loadRuns().find(run => path.basename(run.dir) === name).stories;
  return [...stories('2026-12-06.2').filter(item => item.language !== 'es-CL'), ...stories('2026-12-06.3').filter(item => item.language === 'es-CL')];
}

function score() {
  const mean = values => values.reduce((a, b) => a + b, 0) / values.length;
  const read = variant => fs.readdirSync(path.join(OUT, variant)).map(file => JSON.parse(fs.readFileSync(path.join(OUT, variant, file), 'utf8')));
  const variants = Object.fromEntries(Object.keys(VARIANTS).map(variant => [variant, scoreStories(read(variant))]));
  const model = variants.current[0].model, saved = scoreStories(benchmark().filter(item => item.model === model));
  const groups = {'B2 (benchmark)': saved.filter(item => ['B2', 'N2'].includes(item.level)), 'C1 (benchmark)': saved.filter(item => ['C1', 'N1'].includes(item.level)), ...variants};
  const topic = item => item.id.endsWith('-parcel');
  for (const measure of ['windowContentZipf', 'windowZipf', 'wordsPerSentence', 'words', 'unlistedShare']) {
    console.log(`\n${measure}`);
    console.table(Object.fromEntries(Object.entries(groups).map(([name, stories]) => {
      const cells = Object.fromEntries(['de', 'es-CL', 'ru', 'ja'].map(language => [language, mean(stories.filter(item => item.language === language).map(item => item.features[measure])).toFixed(2)]));
      const harder = stories.filter(item => groups['B2 (benchmark)'].find(low => low.language === item.language && topic(low) === topic(item)).features[measure] > item.features[measure]).length;
      return [name, {...cells, mean: mean(stories.map(item => item.features[measure])).toFixed(3), 'below B2': `${harder}/8`}];
    })));
  }
}

const commands = {generate, score};
if (!commands[command]) throw Error('Expected generate or score.');
await commands[command]();
