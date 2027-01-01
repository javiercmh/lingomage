// Grammar above the level in saved stories, beside published texts, and whether planned topics occur. Development only.
// Method and limits: docs/evaluation/generation-tests/story-benchmark/README.md#grammar-above-the-level
import crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {publishedRange} from './published-distance.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), PUBLISHED = new URL('./published-grammar.json', import.meta.url);
export const GRAMMAR_LANGUAGES = ['de', 'en', 'es', 'fr', 'ja', 'ru'];
export const MIN_TOPICS = 10; // with fewer countable topics above the level, a low rate says little
export const MIN_TOKENS = 100; // in shorter texts a single use already counts as 10 or more per 1,000

// {levels: ['A1', …], topics: Map(id → {rank, topic})}
export function topicList(language) {
  const {levels} = JSON.parse(fs.readFileSync(path.join(ROOT, `data/grammar-topics/${language}.json`), 'utf8'));
  return {levels: Object.keys(levels), topics: new Map(Object.values(levels).flatMap((items, rank) => items.map(item => [item.id, {rank, topic: item.topic}])))};
}
// Changes with the detectors and with the level of any topic: published counts from another version do not compare.
export function countVersion(language, {topics} = topicList(language)) {
  const detectors = fs.readFileSync(path.join(ROOT, `scripts/grammar-levels/detectors/${language}.py`), 'utf8').replaceAll('\r\n', '\n');
  return crypto.createHash('sha256').update(JSON.stringify([detectors, [...topics].map(([id, {rank}]) => [id, rank])])).digest('hex').slice(0, 12);
}

// Uses of topics listed above the level per 1,000 tokens, and which ones. null with too few countable topics above the level,
// as near the top of every list. Only topics whose uses were read and mostly right count.
export function aboveLevel({tokens, uses}, rank, counted, topics) {
  const higher = new Set([...topics].filter(([id, item]) => item.rank > rank && counted[id] === 'ok').map(([id]) => id));
  if (higher.size < MIN_TOPICS) return null;
  const found = Object.entries(uses).filter(([id]) => higher.has(id));
  return {rate: 1000 * found.reduce((sum, [, count]) => sum + count, 0) / tokens, found: Object.fromEntries(found)};
}

// What became of each topic the plan chose: {topic, uses}, with unchecked: true if nobody has read what its rule finds,
// or {topic, why} if it cannot be counted.
export const plannedTopics = (plan, uses, counted) => [...new Set((plan?.grammar || []).map(item => item.topic).filter(Boolean))]
  .map(topic => ['ok', 'unchecked'].includes(counted[topic]) ? {topic, uses: uses[topic] || 0, ...(counted[topic] === 'ok' ? {} : {unchecked: true})} : {topic, why: counted[topic] || 'not in the list'});

const median = values => { const sorted = [...values].sort((a, b) => a - b), at = (sorted.length - 1) / 2; return (sorted[Math.floor(at)] + sorted[Math.ceil(at)]) / 2; };
// One language: stories as [{level, languagePlan}], counts in the same order.
export function grammarReport(stories, {topics: counted, texts}, {levels, topics}, published) {
  const rows = {}, planned = [];
  stories.forEach((story, index) => {
    const text = texts[index], rank = levels.indexOf(story.level);
    for (const item of plannedTopics(story.languagePlan, text.uses, counted)) planned.push({...item, story: story.id, level: story.level});
    const above = rank < 0 || text.tokens < MIN_TOKENS ? null : aboveLevel(text, rank, counted, topics);
    if (!above) return;
    const row = rows[story.level] ??= {rates: [], found: {}};
    row.rates.push(above.rate);
    for (const [id, count] of Object.entries(above.found)) { const item = row.found[id] ??= {uses: 0, stories: 0}; item.uses += count; item.stories++; }
  });
  return {planned, levels: Object.fromEntries(levels.filter(level => rows[level]).map(level => {
    const {rates, found} = rows[level], range = publishedRange({own: published || {}}, 'own', level);
    return [level, {
      stories: rates.length, median: median(rates), published: range && {texts: range.texts.length, median: median(range.texts), high: range.high, few: range.few},
      over: range && rates.filter(rate => rate > range.high).length,
      found: Object.entries(found).map(([id, item]) => ({id, ...item, topic: topics.get(id).topic, level: levels[topics.get(id).rank]})).sort((a, b) => b.stories - a.stories || b.uses - a.uses)
    }];
  }))};
}

// The published rates of every level, sorted: numbers only, because the texts are under copyright.
export function publishedRates({topics: counted, texts}, {levels, topics}) {
  return Object.fromEntries(levels.map((level, rank) => [level, texts.filter(text => text.rank === rank && text.tokens >= MIN_TOKENS).map(text => aboveLevel(text, rank, counted, topics)).filter(Boolean).map(item => Number(item.rate.toFixed(1))).sort((a, b) => a - b)]).filter(([, rates]) => rates.length));
}
export const loadPublishedGrammar = () => JSON.parse(fs.readFileSync(PUBLISHED, 'utf8')).languages;
export function savePublishedGrammar(measured) {
  const languages = {...(fs.existsSync(PUBLISHED) ? loadPublishedGrammar() : {}), ...measured};
  const lines = Object.entries(languages).sort(([a], [b]) => a.localeCompare(b)).map(([language, {version, levels}]) => ` ${JSON.stringify(language)}: {"version": ${JSON.stringify(version)}, "levels": {\n${Object.entries(levels).map(([level, rates]) => `  ${JSON.stringify(level)}: ${JSON.stringify(rates)}`).join(',\n')}\n }}`);
  fs.writeFileSync(PUBLISHED, `{"about": "Uses of grammar above the level per 1,000 tokens, one number for each published text. Written by story-benchmark.mjs grammar --published.", "languages": {\n${lines.join(',\n')}\n}}\n`);
}

// Counts with scripts/grammar-levels/count.py: the given texts, or the published ones.
export async function countGrammar(language, python, texts) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'story-grammar-'));
  try {
    const input = path.join(folder, 'in.json'), output = path.join(folder, 'out.json');
    if (texts) fs.writeFileSync(input, JSON.stringify(texts.map((text, id) => ({id, text}))));
    await promisify(execFile)(python, ['scripts/grammar-levels/count.py', language, output, ...(texts ? ['--texts', input] : [])], {cwd: ROOT, env: {...process.env, PYTHONDONTWRITEBYTECODE: '1', PYTHONUTF8: '1'}, maxBuffer: 2 ** 26});
    return JSON.parse(fs.readFileSync(output, 'utf8'));
  } catch (error) {
    throw Error(`Grammar of ${language} could not be counted with ${python}. It needs spaCy and its model for the language: see scripts/grammar-levels/topics.py.\n${String(error.stderr || error.message).trim().split('\n').slice(-3).join('\n')}`);
  } finally { fs.rmSync(folder, {recursive: true, force: true}); }
}
