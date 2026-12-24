// Profile → Stats: the week's reading from data/usage.json and "Worth another look" (PED-005) with its detail sheet.
// The code is the former app.js section, moved verbatim; app.js calls createStatsView where it used to be.
import { appLanguage, localize, t, tn } from '../core/i18n.js';
import { weekSummary, formatDuration } from '../tracking/usage-stats.js';
import { speech, canScheduleWhileClosed, needsExactAlarmAccess, hasNotificationPermission, openNotificationSettings, requestExactNotificationPermission, requestNotificationPermission } from '../bridge.js';
import { normalizeReminder, weekdayIndex } from '../tracking/reading-reminders.js';
import { prepareSpeechOptions } from '../reader/reader-speech.js';
import { selectedLocale } from '../core/locales.js';

export function createStatsView({
  $, LANGUAGES, SPEECH_LANGUAGES, revisitCards, signals, wordHelp, state, toast, trySaveSettings, syncReminders, usage, syncStories = () => {}
}) {
  // The week card is replaced only when its figures change, so focus and screen readers are undisturbed.
  let statsTimer = 0;
  function startStatsRefresh() { stopStatsRefresh(); statsTimer = setInterval(renderStats, 10000); }
  function stopStatsRefresh() { clearInterval(statsTimer); statsTimer = 0; }
  // Weekly rhythm (PED-008): reading days of the last 7 days, an optional goal for them. Days are usage facts, never a claim
  // about learning. The card has its own signature so the ten-second refresh replaces it only when something changed.
  let weekSignature = '';
  const element = (tag, className, value) => Object.assign(document.createElement(tag), { className, textContent: value ?? '' });
  const readingDays = n => tn(n, '{n} reading day', '{n} reading days');
  const weekday = (key, width) => new Date(`${key}T12:00:00Z`).toLocaleDateString(appLanguage() === 'en' ? 'en' : appLanguage(), { weekday: width, timeZone: 'UTC' });
  function weekChart(week, today) {
    const chart = element('div', 'week-bars'), most = Math.max(...week.days.map(day => day.ms), 1);
    chart.setAttribute('role', 'img');
    chart.setAttribute('aria-label', localize(week.days.map(day => `${weekday(day.date, 'long')}: ${day.ms ? formatDuration(day.ms) : t('no reading')}`).join(', ')));
    let labelled = false;
    for (const day of week.days) {
      const column = element('div', day.date === today ? 'week-day is-today' : 'week-day'), plot = element('div', 'week-plot');
      if (day.ms) {
        // Only the longest day is labelled, once.
        if (day.ms === most && !labelled) { labelled = true; plot.append(element('span', 'week-value', t('{n} min', { n: Math.floor(day.ms / 60000) }))); }
        const bar = element('span', 'week-bar'); bar.style.height = `${Math.max(3, Math.round(day.ms / most * 76))}px`; plot.append(bar);
      }
      column.append(plot, element('span', 'week-name', weekday(day.date, 'short'))); chart.append(column);
    }
    return chart;
  }
  const goalValue = () => Math.min(7, Math.max(0, Math.trunc(state.weeklyReadingDays || 0)));
  const ofSeven = goal => tn(goal, '{n} of 7 days', '{n} of 7 days');
  const segments = (count, filled) => Array.from({ length: count }, (_, index) => element('i', index < filled ? 'is-on' : ''));
  // The goal sheet: tapping the nth part of the bar makes n reading days the goal, saved at once.
  function renderGoalSheet() {
    const body = $('week-goal-body'), goal = goalValue();
    const focused = body.contains(document.activeElement) ? document.activeElement.dataset?.key : '';
    body.textContent = '';
    const bar = element('div', 'week-goal-bar'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', t('Reading goal'));
    segments(7, goal).forEach((part, index) => {
      const button = element('button', 'week-goal-part'); button.type = 'button'; button.dataset.key = `goal-${index + 1}`;
      button.setAttribute('aria-label', readingDays(index + 1)); button.setAttribute('aria-pressed', String(goal === index + 1));
      button.append(part); button.addEventListener('click', () => saveGoal(index + 1)); bar.append(button);
    });
    body.append(element('p', 'week-goal-value', goal ? ofSeven(goal) : t('No goal')), bar);
    if (!goal) body.append(element('p', 'helper', t('Tap the bar to set a goal.')));
    else {
      const remove = element('button', 'small-btn small-btn-quiet week-goal-remove', t('Remove goal')); remove.type = 'button';
      remove.addEventListener('click', () => { saveGoal(0); body.querySelector('[data-key="goal-1"]')?.focus(); });
      body.append(remove);
    }
    if (focused) body.querySelector(`[data-key="${focused}"]`)?.focus({ preventScroll: true });
    renderReminders();
  }
  // Reading reminders (PED-008) sit under the goal. Hosts that cannot schedule have no such section.
  let reminderSignature = '', allowAsked = false;
  // Seven days from a Monday, for weekday names in the App language.
  const weekdayKeys = Array.from({ length: 7 }, (_, index) => `2024-01-0${index + 1}`);
  function saveReminder(change) {
    const previous = state.readingReminder, next = { ...normalizeReminder(previous), ...change };
    state.readingReminder = next;
    if (!trySaveSettings()) state.readingReminder = previous;
    // Android shows its prompt only in context, when the learner turns reminders on.
    else if (change.on && !hasNotificationPermission()) requestNotificationPermission();
    syncReminders(); renderReminders(); renderWeek();
  }
  function switchRow(key, label, checked, apply) {
    const row = element('label', 'switch-row week-reminder-switch'), input = element('input', 'switch');
    input.type = 'checkbox'; input.setAttribute('role', 'switch'); input.checked = checked; input.dataset.key = key;
    input.addEventListener('change', () => apply(input.checked));
    row.append(element('span', '', label), input);
    return row;
  }
  function permissionNote(message, action, run) {
    const note = element('div', 'week-reminder-permission'), button = element('button', 'small-btn', action);
    button.type = 'button'; button.dataset.key = 'reminder-permission'; button.addEventListener('click', run);
    note.append(element('p', 'helper', message), button);
    return note;
  }
  function renderReminders() {
    const body = $('week-reminder-body');
    body.hidden = !canScheduleWhileClosed;
    if (body.hidden) return;
    const reminder = normalizeReminder(state.readingReminder), goal = goalValue();
    const allowed = !reminder.on || hasNotificationPermission(), exact = !reminder.on || !needsExactAlarmAccess();
    const signature = JSON.stringify([reminder, goal > 0, allowed, exact, appLanguage()]);
    if (signature === reminderSignature) return;
    reminderSignature = signature;
    const focused = body.contains(document.activeElement) ? document.activeElement.dataset?.key : '';
    body.textContent = '';
    body.append(switchRow('reminder-on', t('Reading reminders'), reminder.on, on => saveReminder({ on })));
    if (reminder.on) {
      if (!allowed) body.append(permissionNote(t('Notifications are off for LingoMage.'), t('Allow'), () => {
        // Android stops showing its prompt after refusals; the second try opens the settings instead.
        if (allowAsked && openNotificationSettings()) return;
        allowAsked = true; requestNotificationPermission();
      }));
      else if (!exact) body.append(permissionNote(t('Android also needs “Alarms & reminders” access for reminders.'), t('Open settings'), () => requestExactNotificationPermission()));
      const days = element('div', 'week-reminder-days'); days.setAttribute('role', 'group'); days.setAttribute('aria-label', t('Reminder days'));
      for (const key of weekdayKeys) {
        const index = weekdayIndex(key), on = reminder.days.includes(index), button = element('button', 'week-reminder-day', weekday(key, 'short'));
        button.type = 'button'; button.dataset.key = `reminder-day-${index}`;
        button.setAttribute('aria-label', weekday(key, 'long')); button.setAttribute('aria-pressed', String(on));
        button.addEventListener('click', () => saveReminder({ days: on ? reminder.days.filter(day => day !== index) : [...reminder.days, index].sort() }));
        days.append(button);
      }
      body.append(days);
      if (!reminder.days.length) body.append(element('p', 'helper', t('Choose at least one day.')));
      const time = element('label', 'week-reminder-time'), input = element('input', 'field');
      input.type = 'time'; input.value = reminder.time; input.dataset.key = 'reminder-time';
      input.addEventListener('change', () => { if (input.value) saveReminder({ time: input.value }); });
      time.append(element('span', '', t('Time')), input); body.append(time);
      body.append(switchRow('reminder-skip-read', t('Skip if I’ve already read today'), reminder.skipRead, skipRead => saveReminder({ skipRead })));
      if (goal) body.append(switchRow('reminder-skip-goal', t('Skip if I’ve met my reading goal'), reminder.skipGoal, skipGoal => saveReminder({ skipGoal })));
    }
    if (focused) body.querySelector(`[data-key="${focused}"]`)?.focus({ preventScroll: true });
  }
  // The learner allows notifications or alarms outside the page; repaint the open sheet when they come back.
  const repaintPermission = () => { if ($('week-goal-dialog').open) { renderReminders(); syncReminders(); } };
  window.addEventListener('app2:notifperm', repaintPermission);
  document.addEventListener?.('visibilitychange', () => { if (document.visibilityState === 'visible') repaintPermission(); });
  function saveGoal(value) {
    state.weeklyReadingDays = value;
    trySaveSettings(); // a failed save restores the old goal and shows the settings notice
    syncReminders(); renderWeek(); renderGoalSheet();
  }
  $('week-goal-close').addEventListener('click', () => $('week-goal-dialog').close());
  $('week-goal-dialog').addEventListener('click', event => { if (event.target === event.currentTarget) event.currentTarget.close(); });
  $('week-goal-dialog').addEventListener('close', () => $('week-content').querySelector('[data-key="week-goal"]')?.focus({ preventScroll: true }));
  function renderWeek() {
    const content = $('week-content'), today = usage.today();
    const week = weekSummary(usage.data, today), goal = goalValue();
    const reminder = normalizeReminder(state.readingReminder), reminderText = !canScheduleWhileClosed ? '' : reminder.on ? t('Reminder {time}', { time: reminder.time }) : t('No reminder');
    const signature = JSON.stringify([today, week.days.map(day => Math.floor(day.ms / 60000)), week.run, goal, reminderText]);
    if (signature === weekSignature) return;
    weekSignature = signature;
    const focusedKey = content.contains(document.activeElement) ? document.activeElement.dataset?.key : '';
    content.textContent = '';
    const card = element('section', 'panel stats-section week-section'); content.append(card);
    card.append(element('h4', 'settings-section-label', t('Last 7 days')));
    if (!week.count) card.append(element('p', 'helper', t('Your reading days of the last 7 days appear here.')));
    else {
      const open = goal > week.count;
      card.append(element('p', 'stats-total', open ? tn(goal, '{count} of {n} reading day', '{count} of {n} reading days', { count: week.count }) : readingDays(week.count)));
      if (goal) {
        const progress = element('div', 'week-progress'); progress.setAttribute('aria-hidden', 'true');
        progress.append(...segments(goal, week.count)); card.append(progress);
        if (!open) card.append(element('p', 'helper', tn(goal, 'You reached your goal of {n} reading day.', 'You reached your goal of {n} reading days.')));
      }
      card.append(weekChart(week, today));
      if (week.run >= 3) card.append(element('p', 'helper week-run', tn(week.run, '{n} day in a row so far.', '{n} days in a row so far.')));
    }
    const row = element('button', 'model-row settings-destination week-goal-row'); row.type = 'button'; row.dataset.key = 'week-goal';
    const text = element('span', 'share-row-text');
    text.append(element('b', '', t('Reading goal')), element('small', 'helper', [goal ? ofSeven(goal) : t('Not set'), reminderText].filter(Boolean).join(' · ')));
    row.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
    row.prepend(text);
    row.addEventListener('click', () => { renderGoalSheet(); $('week-goal-dialog').showModal(); $('week-goal-close').focus(); });
    card.append(row);
    if (focusedKey) content.querySelector(`[data-key="${focusedKey}"]`)?.focus({ preventScroll: true });
  }
  // Stories (PED-008): generated, started and finished chapters in a chosen period. No card before the first
  // generated story. Figures are replaced in place, so an open period list and its focus are not disturbed.
  const PERIODS = [['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['year', 'Last 12 months'], ['all', 'All time']];
  const FIGURES = [['generated', 'Generated'], ['read', 'Started'], ['completed', 'Finished']];
  let storyPeriod = '30d', storySignature = '';
  function renderStories() {
    const content = $('stories-content'), any = signals.storyCounts('all').generated > 0, counts = signals.storyCounts(storyPeriod);
    const signature = JSON.stringify([any, storyPeriod, counts, appLanguage()]);
    if (signature === storySignature) return;
    const rebuild = !storySignature || JSON.parse(storySignature)[3] !== appLanguage() || !content.children.length;
    storySignature = signature;
    if (!any) { content.textContent = ''; return; }
    if (rebuild) {
      content.textContent = '';
      const card = element('section', 'panel stats-section stories-section'), head = element('div', 'stories-head'), select = element('select', 'field');
      select.setAttribute('aria-label', t('Period'));
      for (const [value, label] of PERIODS) { const option = element('option', '', t(label)); option.value = value; select.append(option); }
      select.value = storyPeriod;
      select.addEventListener('change', () => { storyPeriod = select.value; renderStories(); });
      head.append(element('h4', 'settings-section-label', t('Stories')), select);
      card.append(head, element('div', 'stories-figures')); content.append(card);
    }
    const figures = content.querySelector('.stories-figures'); figures.textContent = '';
    // Never a row of zeros.
    if (!Object.values(counts).some(Boolean)) { figures.append(element('p', 'helper stories-empty', t('Nothing in this period.'))); return; }
    for (const [field, label] of FIGURES) {
      const figure = element('p', 'stories-figure'); figure.append(element('b', '', String(counts[field])), element('small', 'helper', t(label))); figures.append(figure);
    }
  }
  function renderStats() {
    if (!$('view-profile').classList.contains('active')) return;
    usage.observe();
    renderWeek();
    renderStories();
    if ($('week-goal-dialog').open) renderReminders();
  }
  function renderUsageStatus(status) {
    const message = status.blocked ? localize(`${status.loadError} Time is still counted for this session but is not saved until the file loads.`)
      : status.saveError ? t('Time tracking could not be saved. Counted time is kept in memory and saved together once writing works.') : '';
    $('usage-notice').hidden = !message;
    if ($('usage-notice-message').textContent !== message) $('usage-notice-message').textContent = message;
    $('usage-retry').textContent = status.blocked ? t('Retry loading') : t('Retry save');
  }
  $('usage-retry').addEventListener('click', () => {
    const ok = usage.status.blocked ? usage.retryLoad() : usage.retrySave();
    if (!ok) {
      toast(usage.status.blocked ? t('Still unreadable. Repair data/usage.json, then try again.') : t('Still could not save. Your counted time is kept.'));
      return;
    }
    toast(t('Time tracking saved.'));
    weekSignature = ''; renderStats(); $('week-content').querySelector('button')?.focus();
  });
  renderUsageStatus(usage.status);
  // "Worth another look" (PED-005): per-language disclosure with the top items and an in-app clear confirmation.
  const LOOKUP_LIMIT = 10;
  const lookupOpen = new Map(); // language → open; a single language starts open.
  let confirmingLookupClear = '';
  function renderLookupStatus(status) {
    const message = status.blocked ? localize(`${status.loadError} New lookups won't be saved until it loads.`)
      : status.saveError ? t("Couldn't save your lookups. They're kept until saving works.") : '';
    $('lookups-notice').hidden = !message;
    if ($('lookups-notice-message').textContent !== message) $('lookups-notice-message').textContent = message;
    $('lookups-retry').textContent = status.blocked ? t('Retry loading') : t('Retry save');
  }
  $('lookups-retry').addEventListener('click', () => {
    const blocked = signals.status.blocked, ok = blocked ? signals.retryLoad() : signals.retrySave();
    $('lookups-retry-note').textContent = ok ? '' : blocked ? t('Still unreadable. Repair data/learning-signals.json, then try again.') : t("Still couldn't save.");
    if (ok) { syncStories(); renderStories(); renderLookups(); }
  });
  renderLookupStatus(signals.status);
  // Revisit cards (PED-009). While they are open the whole list is hidden, since its meanings would give the answers away.
  // Due cards open by themselves in place of the list (learner decision, 2026-12-23). Closing or finishing them
  // shows the list until the learner leaves Profile.
  let revisiting = null, revisitSessions = 0, revisitView = null, revisitCardsFor = null;
  const revisitPassed = new Set();
  // The card for one due word. The reading is the one of the context its meaning comes from, for the answer side only:
  // on the headword itself when it stood in that form, else beside the form it had.
  function revisitCard(item) {
    const ruby = item.meanings?.find(entry => entry.text === item.meaning)?.ruby;
    const stood = ruby?.map(part => part.text).join('');
    const reading = stood === item.word ? ruby.map(part => part.reading || part.text).join('') : '';
    return { front: item.word, back: item.meaning, reading, answerReading: Boolean(reading), ...(ruby && !reading ? { form: ruby } : {}), run: item.knew || 0 };
  }
  function openRevisit(code) {
    const items = signals.revisitQueue(code);
    if (!items.length) return;
    revisiting = code; lookupOpen.set(code, true); revisitCardsFor = items.map(revisitCard);
    revisitView = revisitCards.createView({ label: t('Revisit words'), heading: t('Revisit words'), onClose: closeRevisit,
      helpFor: card => wordHelp.panel({ language: code, word: card.front }),
      onDone: () => { closeRevisit(); toast(t('All cards answered.')); },
      onUndo: ({ card }) => signals.undoRevisit(code, card.front, card.run),
      // The run before this session travels with the card, so changing an answer never counts twice.
      onAnswer: ({ card, knew, done }) => {
        signals.revisit(code, card.front, knew ? card.run + 1 : 0);
        if (done) { closeRevisit(); toast(t('All cards answered.')); }
      } });
  }
  function startRevisit(code) {
    revisitPassed.delete(code); openRevisit(code); renderLookups();
    revisitView?.querySelector('.warmup-card')?.focus({ preventScroll: true });
  }
  function closeRevisit() {
    const code = revisiting; revisitPassed.add(code); revisiting = null; revisitView = null; renderLookups();
    const content = $('lookups-content');
    (content.querySelector(`[data-revisit="${code}"]`) || content.querySelector(`[data-key="lookups-${code}"]`))?.focus({ preventScroll: true });
  }
  // Leaving Profile ends the cards.
  function endRevisit() { revisiting = null; revisitView = null; revisitCardsFor = null; revisitPassed.clear(); }
  function renderLookups() {
    const content = $('lookups-content'); content.textContent = '';
    const text = (tag, className, value) => Object.assign(document.createElement(tag), { className, textContent: value });
    const card = document.createElement('section'); card.className = 'panel stats-section lookup-section'; content.append(card);
    const codes = [...new Set([...state.languageOrder, ...Object.keys(signals.data.languages)])].filter(code => signals.ranked(code, 1).length);
    if (!revisiting) { const due = codes.find(code => !revisitPassed.has(code) && signals.revisitQueue(code).length); if (due) openRevisit(due); }
    if (revisiting) {
      card.classList.add('is-revisiting'); card.append(revisitView); $('lookups-footer').hidden = true;
      // Shown once attached, so the carousel can be placed.
      if (revisitCardsFor) { revisitCards.show(revisitView, { id: `revisit-${++revisitSessions}`, language: revisiting, cards: revisitCardsFor }); revisitCardsFor = null; }
      return;
    }
    $('lookups-footer').hidden = !codes.length;
    if (!codes.length) { card.append(text('p', 'helper lookup-empty', t('Words you look up while reading appear here.'))); return; }
    const list = document.createElement('ul'); list.className = 'stats-list'; card.append(list);
    for (const code of codes) {
      const ranked = signals.ranked(code, LOOKUP_LIMIT), label = LANGUAGES[code] || code, key = `lookups-${code}`;
      const item = document.createElement('li'); item.className = 'stats-group stats-language';
      const toggle = document.createElement('button'), body = document.createElement('div');
      toggle.type = 'button'; toggle.className = 'stats-language-toggle'; toggle.dataset.key = key;
      body.id = key; body.className = 'lookup-body'; body.hidden = !(lookupOpen.get(code) ?? codes.length === 1); toggle.setAttribute('aria-controls', key);
      const chevron = text('span', 'stats-chevron', ''); chevron.setAttribute('aria-hidden', 'true');
      toggle.append(text('span', '', label), chevron);
      const sync = () => toggle.setAttribute('aria-expanded', String(!body.hidden));
      toggle.addEventListener('click', () => { body.hidden = !body.hidden; lookupOpen.set(code, !body.hidden); sync(); });
      sync();
      const entries = document.createElement('ol'); entries.className = 'lookup-list';
      for (const entry of ranked) {
        const row = document.createElement('li'); row.className = 'lookup-item';
        const open = document.createElement('button'); open.type = 'button'; open.className = 'lookup-row'; open.dataset.lookup = entry.key;
        const words = document.createElement('span'); words.className = 'lookup-text';
        const word = text('span', 'lookup-word', entry.word); word.lang = selectedLocale(code, state.languageLocales) || SPEECH_LANGUAGES[code] || code;
        words.append(word);
        if (entry.meaning) { const meaning = text('span', 'lookup-meaning', entry.meaning); meaning.lang = entry.meanings?.find(item => item.text === entry.meaning)?.lang || 'en'; words.append(meaning); }
        open.append(words);
        open.addEventListener('click', () => openLookupDetail(code, entry.key, open));
        row.append(open);
        entries.append(row);
      }
      const due = signals.revisitQueue(code).length;
      if (due) {
        const revisit = text('div', 'revisit-start', ''), button = text('button', 'small-btn small-btn-strong', tn(due, 'Revisit {n} word', 'Revisit {n} words'));
        button.type = 'button'; button.dataset.revisit = code; button.addEventListener('click', () => startRevisit(code));
        revisit.append(button, text('p', 'helper', t('Recall each meaning, then tap to check.'))); body.append(revisit);
      }
      body.append(entries);
      const clear = document.createElement('div'); clear.className = 'lookup-clear';
      if (confirmingLookupClear === code) {
        const question = text('p', 'helper', localize(`Clear ${label} lookups? This can't be undone.`));
        const yes = text('button', 'danger-btn', t('Clear')), no = text('button', 'secondary-btn', t('Cancel'));
        yes.type = no.type = 'button';
        yes.addEventListener('click', () => { confirmingLookupClear = ''; if (!signals.clearLanguage(code)) toast(t("Couldn't clear lookups.")); renderLookups(); $('my-lookups-title').focus(); });
        no.addEventListener('click', () => { confirmingLookupClear = ''; renderLookups(); content.querySelector(`[data-clear="${code}"]`)?.focus(); });
        clear.append(question, yes, no);
      } else {
        const button = text('button', 'small-btn lookup-clear-btn', t('Clear list')); button.type = 'button'; button.dataset.clear = code;
        button.setAttribute('aria-label', localize(`Clear ${label} lookups`));
        button.disabled = signals.status.blocked;
        button.addEventListener('click', () => { confirmingLookupClear = code; renderLookups(); content.querySelector('.lookup-clear .danger-btn')?.focus(); });
        clear.append(button);
      }
      body.append(clear);
      item.append(toggle, body); list.append(item);
    }
  }
  // Detail for one row of "Worth another look": every meaning with its sentence, recent context
  // sentences for selections, and when it was looked up. Read-only; opening it or listening records nothing.
  function lookupDate(key) {
    const [y, m, d] = key.split('-').map(Number), date = new Date(y, m - 1, d);
    return date.toLocaleDateString(appLanguage() === 'en' ? undefined : appLanguage(), {day:'numeric', month:'short', ...(y !== new Date().getFullYear() && {year:'numeric'})});
  }
  let lookupDetail = null; // {code, word, opener}
  function openLookupDetail(code, key, opener) {
    const entry = signals.ranked(code).find(item => item.key === key);
    if (!entry) return;
    const lang = selectedLocale(code, state.languageLocales) || SPEECH_LANGUAGES[code] || code, body = $('lookup-detail-body');
    const text = (tag, className, value) => Object.assign(document.createElement(tag), { className, textContent: value });
    lookupDetail = {code, word:entry.word, opener};
    $('lookup-detail-word').textContent = entry.word; $('lookup-detail-word').lang = lang;
    $('lookup-detail-summary').textContent = entry.last ? t('Last looked up {date}', { date: lookupDate(entry.last) }) : '';
    $('lookup-detail-summary').hidden = !entry.last;
    body.textContent = '';
    const meanings = entry.meanings || (entry.meaning ? [{text:entry.meaning}] : []);
    const sentence = value => { const p = text('p', 'lookup-detail-sentence', value); p.lang = lang; return p; };
    if (meanings.length) {
      body.append(text('h3', 'lookup-detail-heading', meanings.length === 1 ? t('Meaning') : t('Meanings')));
      const list = document.createElement('ul'); list.className = 'lookup-detail-list';
      for (const meaning of meanings) {
        const li = document.createElement('li'), head = text('p', 'lookup-detail-meaning', meaning.text); head.lang = meaning.lang || 'en';
        li.append(head);
        if (meaning.sentence) li.append(sentence(meaning.sentence));
        list.append(li);
      }
      body.append(list);
    } else if (entry.contexts?.length) {
      body.append(text('h3', 'lookup-detail-heading', t('Where you saw it')));
      const list = document.createElement('ul'); list.className = 'lookup-detail-list';
      for (const context of entry.contexts) { const li = document.createElement('li'); li.append(sentence(context.sentence)); list.append(li); }
      body.append(list);
    }
    $('lookup-detail-listen').disabled = !speech.available;
    $('lookup-detail-listen').title = speech.available ? t('Listen') : t('Listening requires App²');
    $('lookup-detail-dialog').showModal(); $('lookup-detail-close').focus();
  }
  $('lookup-detail-close').addEventListener('click', () => $('lookup-detail-dialog').close());
  $('lookup-detail-dialog').addEventListener('click', event => { if (event.target === event.currentTarget) event.currentTarget.close(); });
  $('lookup-detail-listen').addEventListener('click', async () => {
    if (!lookupDetail) return;
    const {code, word} = lookupDetail;
    const detail = lookupDetail; detail.speaking = true;
    try { const { options } = await prepareSpeechOptions(speech, word, selectedLocale(code, state.languageLocales) || SPEECH_LANGUAGES[code]); if (lookupDetail === detail) await speech.speak(options); }
    catch (error) { if (lookupDetail === detail) toast(localize(`Could not play audio: ${error.message}`)); }
    finally { detail.speaking = false; }
  });
  $('lookup-detail-dialog').addEventListener('close', () => {
    const {opener, speaking} = lookupDetail || {}; lookupDetail = null;
    // Stop only speech this sheet started, never chapter audio playing in the background.
    if (speaking) Promise.resolve().then(() => speech.stop()).catch(() => {});
    if (opener?.isConnected) opener.focus();
  });
  return {
    endRevisit, renderLookupStatus, renderLookups, renderStats, renderUsageStatus, startStatsRefresh, stopStatsRefresh
  };
}
