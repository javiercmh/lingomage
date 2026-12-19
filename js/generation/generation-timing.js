// Generation timing: how long each step of a saved generation took, and an estimate for the next one.
// Pure helpers with no DOM and no clock of their own. Timings are measured by LingoMage itself (the host
// reports no request times): `startedAt` just before ai.start, `completedAt` when the reply or error
// arrives. A reply collected by a later page after a reload only shows when that page noticed it, so
// such attempts are marked `approximate` and their step is never used for estimates.

import { localize, t, tn } from '../core/i18n.js';
export const MIN_SAMPLES = 3;      // similar past runs needed before a step gets an estimate
export const RECENT_SAMPLES = 20;  // newest similar runs used for one step's median
const TIMED_STEPS = ['context', 'plan', 'prose', 'notes', 'readings'];

const finite = value => typeof value === 'number' && Number.isFinite(value);
const text = value => typeof value === 'string' ? value : '';
export const stepOf = name => String(name).startsWith('notes') ? 'notes' : String(name).startsWith('readings') ? 'readings' : ['draft', 'edit', 'polish'].includes(name) ? 'prose' : String(name);

// One finished request attempt, appended to op.timings by the pipeline (and, for story context, by the app).
export function timingEntry({stage, part, model, reasoning, startedAt, completedAt, outcome, approximate}) {
  const entry = {stage, model: text(model), reasoning: text(reasoning), startedAt, completedAt, outcome};
  if (part && part !== stage) entry.part = part;
  if (approximate) entry.approximate = true;
  return entry;
}

// Busy time of possibly overlapping intervals, so parallel note parts count once.
export function busyTime(intervals) {
  const sorted = intervals.filter(([start, end]) => finite(start) && finite(end) && end >= start).sort((a, b) => a[0] - b[0]);
  let total = 0, start = null, end = null;
  for (const [from, to] of sorted) {
    if (end === null || from > end) { if (end !== null) total += end - start; start = from; end = to; }
    else end = Math.max(end, to);
  }
  return end === null ? 0 : total + end - start;
}

// What a finished operation took, saved with the chapter as `timing`. Retries and failed attempts count
// toward the step that needed them; waiting between attempts (a stop and a later Resume) does not.
export function summarizeTimings(op) {
  const entries = (Array.isArray(op?.timings) ? op.timings : []).filter(entry => entry && TIMED_STEPS.includes(stepOf(entry.stage)) && finite(entry.startedAt) && finite(entry.completedAt) && entry.completedAt >= entry.startedAt);
  if (!entries.length) return null;
  const steps = {}, intervals = [];
  let approximate = false;
  for (const key of TIMED_STEPS) {
    const own = entries.filter(entry => stepOf(entry.stage) === key);
    if (!own.length) continue;
    if (own.some(entry => entry.approximate)) { approximate = true; continue; }
    const spans = own.map(entry => [entry.startedAt, entry.completedAt]);
    intervals.push(...spans);
    const last = own[own.length - 1];
    const step = {ms: busyTime(spans), attempts: own.length, model: text(last.model), reasoning: text(last.reasoning)};
    if (key === 'prose' && op.method) step.method = text(op.method);
    if (key === 'context') step.requests = own.length;
    if (key === 'notes') step.parts = new Set(own.map(entry => entry.part || entry.stage)).size;
    steps[key] = step;
  }
  // A chapter shown before its notes finished: how long after the first notes or readings request it opened.
  const enrich = entries.filter(entry => ['notes', 'readings'].includes(stepOf(entry.stage))).map(entry => entry.startedAt);
  if (steps.notes && finite(op.openedAt) && enrich.length && op.openedAt >= Math.min(...enrich)) steps.notes.openMs = op.openedAt - Math.min(...enrich);
  if (!Object.keys(steps).length) return null;
  return {version: 1, steps, totalMs: busyTime(intervals), ...(approximate ? {approximate: true} : {})};
}

// Past steps from saved chapters, oldest first. Saved data is never trusted: malformed timing is skipped.
export function timingSamples(stories) {
  const samples = [];
  for (const story of Array.isArray(stories) ? stories : []) {
    for (const chapter of Array.isArray(story?.chapters) ? story.chapters : []) {
      for (const version of Array.isArray(chapter?.versions) ? chapter.versions : []) {
        const steps = version?.timing?.steps;
        if (!steps || typeof steps !== 'object') continue;
        for (const key of TIMED_STEPS) {
          const step = steps[key];
          if (!step || !finite(step.ms) || step.ms <= 0) continue;
          const requests = key === 'context' ? Number(step.requests) : 1;
          if (!(requests >= 1)) continue;
          samples.push({step: key, ms: step.ms / requests, ...(key === 'notes' && finite(step.openMs) && step.openMs > 0 ? {openMs: step.openMs} : {}), model: text(step.model), reasoning: text(step.reasoning), ...(step.method ? {method: text(step.method)} : {}), language: text(story.language), scope: text(version.scope) === 'longer' ? 'chapter' : text(version.scope), parts: Number(step.parts) || 1, at: Date.parse(version.createdAt || '') || 0});
        }
      }
    }
  }
  return samples.sort((a, b) => a.at - b.at);
}

function quantile(sorted, q) {
  const position = (sorted.length - 1) * q, low = Math.floor(position), high = Math.ceil(position);
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
}
// Writing times count only for the same method (a draft-first story or a plan first).
// Median of the most similar past runs: first the same model, reasoning effort, language,
// scope (and, for notes, whether they were split: the part count depends on chapter length, which is unknown
// before the prose exists), then the same model and effort, then the same model only.
// step.opens (a chapter that opens before its notes finish): the notes step counts only until it opened (openMs),
// from runs that recorded it; otherwise the whole step.
export function stepStats(samples, step) {
  if (step.opens) { const opened = stepStats(samples.filter(sample => sample.openMs).map(sample => ({...sample, ms: sample.openMs})), {...step, opens: false}); if (opened) return opened; }
  const own = samples.filter(sample => sample.step === step.key && sample.model === step.model && (sample.method || '') === (step.method || ''));
  const levels = [
    sample => sample.reasoning === step.reasoning && sample.language === step.language && (step.key === 'context' || step.key === 'readings' || sample.scope === step.scope) && (step.key !== 'notes' || (sample.parts > 1) === (step.parts > 1)),
    sample => sample.reasoning === step.reasoning,
    () => true
  ];
  for (const match of levels) {
    const found = own.filter(match);
    if (found.length < MIN_SAMPLES) continue;
    const values = found.slice(-RECENT_SAMPLES).map(sample => sample.ms).sort((a, b) => a - b);
    return {median: quantile(values, 0.5), samples: values.length};
  }
  return null;
}

// The steps a new generation will run, mirroring the pipeline and progressSteps. `plan` describes the
// request: kind, method, language, scope, notesParts, parallelLimit, model, reasoning and editReasoning, light ({model, reasoning, tasks} or null),
// and for Continue/Rewrite the number of story-context summaries still to make and their model.
export function plannedSteps(plan) {
  const main = {model: text(plan.model), reasoning: text(plan.reasoning)};
  const chosen = text(plan.light?.model).trim() ? {model: plan.light.model, reasoning: text(plan.light.reasoning)} : null;
  // Tasks ticked in Settings → Advanced; a light choice saved without tasks covered notes and readings.
  const tasks = Array.isArray(plan.light?.tasks) ? plan.light.tasks : ['notes', 'readings'];
  const modelFor = task => chosen && tasks.includes(task) ? chosen : main;
  const light = modelFor('notes');
  const common = {language: text(plan.language), scope: text(plan.scope) === 'longer' ? 'chapter' : text(plan.scope)};
  const steps = [];
  if (plan.contextRequests > 0) steps.push({key: 'context', ...common, ...(plan.context || modelFor('memory')), requests: plan.contextRequests});
  // A draft-first story plans while it drafts, so its plan adds no time unless requests run one at a time.
  const overlaps = text(plan.method) && plan.parallelLimit !== 1;
  if (plan.kind !== 'examples' && plan.kind !== 'notes' && !overlaps) steps.push({key: 'plan', ...common, ...main});
  if (plan.kind !== 'notes') steps.push({key: 'prose', ...common, ...(plan.kind === 'examples' ? modelFor('examples') : main), ...(text(plan.method) ? {method: plan.method, reasoning: text(plan.editReasoning)} : {})});
  const parts = Math.max(1, Number(plan.notesParts) || 1), opens = plan.progressive === true && parts > 1 && ['create', 'continue', 'rewrite'].includes(plan.kind);
  if (plan.kind !== 'examples') steps.push({key: 'notes', ...common, ...light, parts, ...(opens ? {opens: true} : {})});
  if (String(plan.language || '').split('-')[0].toLowerCase() === 'ja' && plan.kind !== 'notes') steps.push({key: 'readings', ...common, ...modelFor('readings')});
  return steps;
}

// The estimate is the sum of each step's median; Japanese notes and readings run at the same time, so
// that pair counts as the longer of the two. Null until every step has enough similar past runs.
export function estimateGeneration(plan, samples) {
  if (plan.kind === 'examples') return null; // examples are not estimated (their prose step differs)
  const steps = {};
  for (const step of plannedSteps(plan)) {
    const stats = stepStats(samples, step);
    if (!stats) return null;
    const times = step.requests || 1;
    steps[step.key] = {median: stats.median * times};
  }
  // Opening early waits for the first readings part too; the measured time to open already includes it.
  const opens = plannedSteps(plan).some(step => step.opens);
  if (opens && steps.readings && steps.notes) steps.readings = {...steps.notes};
  const total = Object.entries(steps).reduce((sum, [key, value]) => key === 'readings' && steps.notes ? sum : sum + (key === 'notes' && steps.readings ? Math.max(value.median, steps.readings.median) : value.median), 0);
  return {steps, total, ...(opens ? {opens: true} : {})};
}

// Time left while running: done steps count nothing, waiting steps their median, the running step what is
// left of its median. A running step past its median counts zero; when nothing else is left, `over` is true.
export function remainingTime(estimate, steps, elapsed = {}) {
  if (!estimate) return null;
  const left = {};
  let overdue = false;
  for (const step of steps) {
    const median = estimate.steps[step.key]?.median;
    if (median === undefined) { left[step.key] = 0; continue; }
    if (step.state === 'done') left[step.key] = 0;
    else if (step.state === 'active') { const rest = median - (elapsed[step.key] || 0); if (rest <= 0) overdue = true; left[step.key] = Math.max(0, rest); }
    else left[step.key] = median;
  }
  const ms = Object.entries(left).reduce((total, [key, value]) => key === 'readings' && left.notes !== undefined ? total : total + (key === 'notes' && left.readings !== undefined ? Math.max(value, left.readings) : value), 0);
  return {ms, over: overdue && ms <= 0};
}

const minutes = count => tn(count, '{n} minute', '{n} minutes');
// Shown only while running, as one rounded figure; never a precise countdown. opens: the estimate counts to when
// the chapter can be read (it opens before its notes finish), so it says so.
export function remainingText(remaining, { opens = false } = {}) {
  if (!remaining) return '';
  if (remaining.over) return t('Taking longer than usual');
  if (remaining.ms < 45000) return opens ? t('Ready to read in less than a minute') : t('Less than a minute left');
  const amount = minutes(Math.max(1, Math.round(remaining.ms / 60000)));
  return opens ? localize(`Ready to read in about ${amount}`) : localize(`About ${amount} left`);
}
