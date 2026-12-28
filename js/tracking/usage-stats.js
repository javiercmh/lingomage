// Pure helpers for usage history: local-date keys, ranges, totals and wording. Dates are stored as
// local calendar keys (YYYY-MM-DD) when the time was spent, so a later timezone change never
// rewrites history.
import { t, tn } from '../core/i18n.js';
export const ACTIVITY_LABELS = {reading: 'Reading'};

const pad = value => String(value).padStart(2, '0');
export function localDateKey(ms) {
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
// Next local midnight after `ms`; Date resolves DST gaps and 23/25 hour days.
export function nextLocalMidnight(ms) {
  const date = new Date(ms);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
}
export const localCalendar = {dateKey: localDateKey, nextBoundary: nextLocalMidnight};

// Calendar arithmetic on the key itself, so DST never shifts a date.
export function shiftDateKey(key, days) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
export function rangeBounds(range, today) {
  if (range === 'today') return {from: today, to: today};
  if (range === 'week') return {from: shiftDateKey(today, -6), to: today};
  return {from: '', to: ''};
}

const byOrder = (order) => (a, b) => {
  const left = order.indexOf(a.id), right = order.indexOf(b.id);
  return (left < 0 ? order.length : left) - (right < 0 ? order.length : right) || a.id.localeCompare(b.id);
};
// Totals for a range. Future-dated days (clock or timezone moved back) count only in All time.
export function summarize(usage, range, today, languageOrder = []) {
  const {from, to} = rangeBounds(range, today);
  let app = 0;
  const languages = new Map(), activities = new Map();
  for (const [key, day] of Object.entries(usage.days)) {
    if (range !== 'all' && (key < from || key > to)) continue;
    app += day.app;
    for (const [code, byActivity] of Object.entries(day.languages)) {
      const entry = languages.get(code) || {id: code, total: 0, activities: new Map()};
      languages.set(code, entry);
      for (const [name, ms] of Object.entries(byActivity)) {
        entry.total += ms;
        entry.activities.set(name, (entry.activities.get(name) || 0) + ms);
        activities.set(name, (activities.get(name) || 0) + ms);
      }
    }
  }
  const list = map => [...map].filter(([, ms]) => ms > 0).map(([id, ms]) => ({id, ms})).sort(byOrder(Object.keys(ACTIVITY_LABELS)));
  return {
    app,
    languages: [...languages.values()].filter(entry => entry.total > 0).map(entry => ({id: entry.id, total: entry.total, activities: list(entry.activities)})).sort(byOrder(languageOrder)),
    activities: list(activities)
  };
}

// Profile's weekly rhythm (PED-008). A reading day has at least this much reading across all languages; shorter
// visits count for nothing in the bars, the count or the run. The week is the last 7 days, today included. Product
// assumptions.
export const READING_DAY_MS = 60000;
const readingOn = (usage, key) => {
  const day = usage.days[key];
  const ms = Object.values(day?.languages || {}).reduce((sum, activities) => sum + (activities.reading || 0), day?.reading || 0);
  return ms >= READING_DAY_MS ? ms : 0;
};
// The last 7 days, oldest first. With no reading day among them `count` is 0 and Profile shows no figure, so a break
// never shows as a zero. `run` counts consecutive reading days ending today, or yesterday while today has none yet.
export function weekSummary(usage, today) {
  const days = Array.from({length: 7}, (_, index) => { const date = shiftDateKey(today, index - 6); return {date, ms: readingOn(usage, date)}; });
  let run = 0;
  for (let key = readingOn(usage, today) ? today : shiftDateKey(today, -1); readingOn(usage, key); key = shiftDateKey(key, -1)) run++;
  return {days, count: days.filter(day => day.ms).length, run};
}

// Empty state only for no recorded time at all; any positive total is shown (as "Less than 1 minute" below 60 s).
export const hasUsage = usage => Object.values(usage.days).some(day => day.app > 0);

export function formatDuration(ms) {
  if (!(ms > 0)) return tn(0, '{n} minute', '{n} minutes');
  if (ms < 60000) return t('Less than 1 minute');
  const minutes = Math.floor(ms / 60000), hours = Math.floor(minutes / 60), rest = minutes % 60;
  const unit = (count, word) => tn(count, `{n} ${word}`, `{n} ${word}s`);
  return [hours ? unit(hours, 'hour') : '', rest || !hours ? unit(rest, 'minute') : ''].filter(Boolean).join(' ');
}
