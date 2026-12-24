// Reading reminders (PED-008): host notifications on the chosen weekdays at one time, scheduled ahead so they arrive
// while LingoMage is closed. The host schedules single notifications only, and whether the goal is met changes as days
// leave the last 7, so each date is planned on its own and the plan is topped up whenever LingoMage runs.
import { t } from '../core/i18n.js';
import { canScheduleWhileClosed, needsExactAlarmAccess, hasNotificationPermission, scheduleNotification, cancelScheduledNotification } from '../bridge.js';
import { localDateKey, shiftDateKey, weekSummary } from './usage-stats.js';

// 8 weeks: at most one a day, inside the 64 pending notifications iOS keeps per app.
export const REMINDER_HORIZON_DAYS = 56;
// Notification ids 7000–7059, one per calendar day, so a date keeps its id while the plan moves on.
export const REMINDER_ID_BASE = 7000, REMINDER_IDS = 60;
export const DEFAULT_REMINDER = Object.freeze({ on: false, days: Object.freeze([0, 1, 2, 3, 4, 5, 6]), time: '19:00', skipRead: true, skipGoal: true });
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

// Saved values from any version are read leniently. Days are 0 (Monday) to 6 (Sunday).
export function normalizeReminder(value) {
  const saved = value && typeof value === 'object' ? value : {};
  return {
    on: saved.on === true,
    days: Array.isArray(saved.days) ? [0, 1, 2, 3, 4, 5, 6].filter(day => saved.days.includes(day)) : [...DEFAULT_REMINDER.days],
    time: TIME.test(saved.time) ? saved.time : DEFAULT_REMINDER.time,
    skipRead: saved.skipRead !== false,
    skipGoal: saved.skipGoal !== false
  };
}

export const weekdayIndex = key => (new Date(`${key}T12:00:00Z`).getUTCDay() + 6) % 7;

// The notifications that should be pending now, assuming no reading from here on (reading replans them).
export function reminderPlan(usage, reminder, goal, now) {
  const settings = normalizeReminder(reminder), plan = [];
  if (!settings.on) return plan;
  const today = localDateKey(now), [hour, minute] = settings.time.split(':').map(Number);
  for (let offset = 0; offset < REMINDER_HORIZON_DAYS; offset++) {
    const date = shiftDateKey(today, offset), [year, month, day] = date.split('-').map(Number);
    const at = new Date(year, month - 1, day, hour, minute).getTime();
    if (at <= now || !settings.days.includes(weekdayIndex(date))) continue;
    const week = weekSummary(usage, date);
    if (settings.skipRead && offset === 0 && week.days[6].ms) continue;
    if (settings.skipGoal && goal > 0 && week.count >= goal) continue;
    plan.push({ id: REMINDER_ID_BASE + Math.round(Date.UTC(year, month - 1, day) / 86400000) % REMINDER_IDS, at });
  }
  return plan;
}

export function createReadingReminders({ state, usage, now = () => Date.now() }) {
  // What this page has asked the host for, by id. Unknown until the first sync, which therefore clears every unused id.
  const pending = new Map();
  let started = false;
  function sync() {
    // Unreadable settings must not cancel what an earlier run scheduled.
    if (!canScheduleWhileClosed || state.storageBlocked) return;
    const time = now(), title = t('Time to read'), body = t('A few minutes of your story?');
    const wanted = new Map(reminderPlan(usage.data, state.readingReminder, state.weeklyReadingDays || 0, time).map(item => [item.id, item.at]));
    // Never ask a host that lacks access: on iOS a refused request opens the system prompt, which only the learner's
    // switch may do. Cancelling needs no access.
    const allowed = wanted.size > 0 && hasNotificationPermission() && !needsExactAlarmAccess();
    for (let id = REMINDER_ID_BASE; id < REMINDER_ID_BASE + REMINDER_IDS; id++) {
      const at = wanted.get(id), previous = pending.get(id);
      if (at !== undefined) {
        const value = `${at}|${title}|${body}`;
        // Without access, or when the host refuses, the next sync tries again.
        if (allowed && previous?.value !== value && scheduleNotification(id, at, title, body)) pending.set(id, { at, value });
      } else if (!started || previous) {
        // One that is due may still be on its way (approximate delivery can be late): leave it to arrive
        // unless something since, such as reading today, means it should no longer.
        const due = previous && previous.at <= time &&
          reminderPlan(usage.data, state.readingReminder, state.weeklyReadingDays || 0, previous.at - 1).some(item => item.id === id && item.at === previous.at);
        if (due) continue;
        cancelScheduledNotification(id);
        pending.delete(id);
      }
    }
    started = true;
  }
  return { sync };
}
