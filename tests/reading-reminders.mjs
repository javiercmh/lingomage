// Reading reminders (PED-008): which dates are planned, what is sent to the host, and the settings on the goal sheet.
import assert from 'node:assert/strict';
import { createTreeDom } from './support/tree-dom.mjs';

globalThis.fakeCanSchedule = true; // read when the fake bridge loads, so the harness is imported afterwards
const { loadFactory, deps, bridge } = await import('./support/factory-harness.mjs');
const { reminderPlan, normalizeReminder, createReadingReminders, DEFAULT_REMINDER } = await import('../js/tracking/reading-reminders.js');
const { validSettings, settingsSnapshot } = await import('../js/core/workspace-storage.js');

const usageOf = (...dates) => ({ version: 1, days: Object.fromEntries(dates.map(date => [date, { app: 120000, languages: { de: { reading: 120000 } } }])) });
const at = (day, hour = 19) => new Date(2026, 11, day, hour, 0).getTime();
const dayOf = item => { const date = new Date(item.at); return [date.getMonth() + 1, date.getDate()].join('-'); };
const on = { on: true, days: [0, 2, 4] }; // Monday, Wednesday, Friday; 2026-12-21 is a Monday
const noon = at(21, 12);

// 1. Settings are read leniently; reminders are off until switched on.
assert.deepEqual(normalizeReminder(null), { ...DEFAULT_REMINDER, days: [...DEFAULT_REMINDER.days] });
assert.deepEqual(normalizeReminder({ on: 'yes', days: [6, 1, 1, 9], time: '7pm' }), { on: false, days: [1, 6], time: '19:00', skipRead: true, skipGoal: true });
assert.equal(validSettings({ readingReminder: { on: true } }), true);
assert.equal(validSettings({ readingReminder: null }), true);
assert.equal(validSettings({ readingReminder: 'on' }), false);
assert.deepEqual(settingsSnapshot({ targetLanguages: {}, readingReminder: on }).readingReminder, on);
assert.deepEqual(reminderPlan(usageOf(), { days: [0] }, 0, noon), []);

// 2. Chosen weekdays at the chosen time, 8 weeks ahead, one stable id per date.
{
  const plan = reminderPlan(usageOf(), on, 0, noon);
  assert.deepEqual(plan.slice(0, 4).map(dayOf), ['12-21', '12-23', '12-25', '12-28']);
  assert.equal(plan.length, 24);
  assert.equal(new Set(plan.map(item => item.id)).size, 24);
  assert.equal(reminderPlan(usageOf(), { on: true }, 0, noon).length, 56);
  assert.equal(dayOf(reminderPlan(usageOf(), on, 0, at(21))[0]), '12-23', 'a time already reached is not planned');
  assert.equal(reminderPlan(usageOf(), on, 0, at(23, 12))[0].id, plan[1].id, 'a date keeps its id on a later day');
}
// 3. Skip when read today; skip while the goal is met, which ends as days leave the last 7.
{
  const read = usageOf('2026-12-21');
  assert.equal(dayOf(reminderPlan(read, on, 0, noon)[0]), '12-23');
  assert.equal(dayOf(reminderPlan(read, { ...on, skipRead: false }, 0, noon)[0]), '12-21');
  const met = usageOf('2026-12-18', '2026-12-19', '2026-12-20');
  assert.equal(dayOf(reminderPlan(met, { on: true, days: [0, 1, 2, 3, 4, 5, 6] }, 3, noon)[0]), '12-25', '12-18 has left by Friday');
  assert.equal(dayOf(reminderPlan(met, { ...on, skipGoal: false }, 3, noon)[0]), '12-21');
  assert.equal(dayOf(reminderPlan(met, on, 0, noon)[0]), '12-21', 'no goal, nothing to meet');
}
// 4. The host gets only what changed, keeps one that is due, and is left alone while settings are unreadable.
{
  let now = noon, allowed = false;
  const calls = [];
  bridge.scheduleNotification = (id, time, title, message) => { calls.push(['set', id, time, title, message]); return allowed; };
  bridge.cancelScheduledNotification = id => { calls.push(['cancel', id]); return true; };
  let permitted = false;
  bridge.hasNotificationPermission = () => permitted;
  const state = { readingReminder: on, weeklyReadingDays: 0, storageBlocked: true }, usage = { data: usageOf() };
  const reminders = createReadingReminders({ state, usage, now: () => now });
  const sets = () => calls.filter(call => call[0] === 'set'), cancels = () => calls.filter(call => call[0] === 'cancel');
  reminders.sync();
  assert.deepEqual(calls, []);
  state.storageBlocked = false; reminders.sync();
  assert.equal(sets().length, 0, 'nothing is asked of the host without permission');
  assert.equal(cancels().length, 36, 'cancelling unused ids needs none');
  permitted = true; calls.length = 0;
  bridge.needsExactAlarmAccess = () => true; reminders.sync();
  assert.equal(sets().length, 0, 'nor on an older host without exact-alarm access');
  delete bridge.needsExactAlarmAccess; reminders.sync();
  assert.equal(sets().length, 24);
  assert.deepEqual(sets().find(call => call[2] === at(21)).slice(2), [at(21), 'Time to read', 'A few minutes of your story?']);
  calls.length = 0; allowed = true; reminders.sync();
  assert.equal(sets().length, 24, 'refused ones are asked again');
  calls.length = 0; reminders.sync();
  assert.deepEqual(calls, []);
  // Reading today cancels only today's.
  const todays = reminderPlan(usage.data, on, 0, now)[0].id;
  usage.data = usageOf('2026-12-21'); reminders.sync();
  assert.deepEqual(calls, [['cancel', todays]]);
  // At its time, and a moment after, the due one is left to arrive.
  usage.data = usageOf(); calls.length = 0; reminders.sync();
  now = at(21) + 500; calls.length = 0; reminders.sync();
  assert.equal(cancels().length, 0);
  // Delivery can be late: reading in the meantime cancels the one still on its way.
  now = at(21) + 300000; usage.data = usageOf('2026-12-21'); calls.length = 0; reminders.sync();
  assert.deepEqual(calls, [['cancel', todays]]);
  state.readingReminder = { ...on, on: false }; calls.length = 0; reminders.sync();
  assert.equal(cancels().length, 23);
  delete bridge.scheduleNotification; delete bridge.cancelScheduledNotification;
}
// 5. The goal sheet: off by default; turning on asks for permission; missing access is named with a way to allow it.
{
  const dom = createTreeDom();
  Object.assign(globalThis, dom.globals);
  dom.window.matchMedia = () => ({ matches: false });
  const createStatsView = await loadFactory('js/screens/stats-view.js', 'createStatsView');
  const elements = new Map();
  const $ = id => {
    if (!elements.has(id)) { const node = dom.document.createElement('div'); node.id = id; dom.document.body.append(node); elements.set(id, node); }
    return elements.get(id);
  };
  $('view-profile').className = 'view active';
  Object.assign($('week-goal-dialog'), { showModal() { this.open = true; }, close() { this.open = false; } });
  let notifications = false, exact = true, asked = 0, opened = 0, synced = 0;
  bridge.hasNotificationPermission = () => notifications;
  bridge.requestNotificationPermission = () => { asked++; };
  bridge.needsExactAlarmAccess = () => !exact;
  bridge.requestExactNotificationPermission = () => { opened++; return true; };
  const state = { weeklyReadingDays: 0, stories: [], languageOrder: [] };
  const view = createStatsView(deps({ $, state, signals: { status: {}, storyCounts: () => ({ generated: 0, read: 0, finished: 0 }) }, syncReminders: () => synced++, trySaveSettings: () => true,
    usage: { data: usageOf(), status: {}, observe() {}, today: () => '2026-12-21' } }));
  view.renderStats();
  assert.match($('week-content').textContent, /Not set · No reminder/);
  dom.dispatch($('week-content').querySelector('.week-goal-row'), 'click');
  const body = $('week-reminder-body'), switches = () => body.querySelectorAll('.switch');
  assert.equal(body.hidden, false);
  assert.equal(switches().length, 1);
  assert.equal(body.querySelector('.week-reminder-days'), null);
  switches()[0].checked = true; dom.dispatch(switches()[0], 'change');
  assert.deepEqual([state.readingReminder.on, asked, synced > 0], [true, 1, true]);
  assert.equal(body.querySelectorAll('.week-reminder-day').length, 7);
  assert.equal(switches().length, 2, 'no goal, no goal skip');
  assert.match(body.textContent, /Notifications are off/);
  notifications = true; exact = false; view.renderStats();
  dom.dispatch(body.querySelector('.week-reminder-permission').querySelector('button'), 'click');
  assert.equal(opened, 1);
  exact = true; view.renderStats();
  assert.equal(body.querySelector('.week-reminder-permission'), null);
  dom.dispatch(body.querySelector('.week-reminder-day'), 'click');
  assert.deepEqual(state.readingReminder.days, [1, 2, 3, 4, 5, 6]);
  dom.dispatch($('week-goal-body').querySelectorAll('.week-goal-part')[2], 'click');
  assert.equal(switches().length, 3);
  assert.match($('week-content').textContent, /3 of 7 days · Reminder 19:00/);
}
console.log('reading reminders: ok');
