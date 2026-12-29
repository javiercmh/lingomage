// Profile → Stats: the week's reading from data/usage.json and "Worth another look" (PED-005) with its detail sheet.
// The code is the former app.js section, moved verbatim; app.js calls createStatsView where it used to be.
import { appLanguage, localize, t, tn } from '../core/i18n.js';
import { weekSummary, formatDuration } from '../tracking/usage-stats.js';
import { insightLanguages } from '../tracking/reading-insights.js';
import { speech, canScheduleWhileClosed, needsExactAlarmAccess, hasNotificationPermission, openNotificationSettings, requestExactNotificationPermission, requestNotificationPermission } from '../bridge.js';
import { normalizeReminder, weekdayIndex } from '../tracking/reading-reminders.js';
import { prepareSpeechOptions } from '../reader/reader-speech.js';
import { learningLanguages, selectedLocale } from '../core/locales.js';

export function createStatsView({
  $, LANGUAGES, SPEECH_LANGUAGES, revisitCards, signals, wordHelp, state, toast, trySaveSettings, syncReminders, usage, syncStories = () => {}, writeWithWords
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
  // The way to Reading insights (PED-010). Hidden before any reading, and while a history file is unreadable, since the
  // figures would then be wrong; the notices here offer the retry.
  function renderInsightsButton() {
    $('open-insights').hidden = Boolean(usage.status.blocked || signals.status.blocked) || !insightLanguages(usage.data, signals.data).length;
  }
  function renderStats() {
    if (!$('view-profile').classList.contains('active')) return;
    usage.observe();
    renderWeek();
    renderInsightsButton();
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
  // "Worth another look" (PED-005): one language at a time, as revisit cards or as a short list.
  const LOOKUP_STEP = 10, LOOKUP_REST = 5; // rows shown at first and added by each Show more; fewer than LOOKUP_REST left over come along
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
    if (ok) { syncStories(); renderInsightsButton(); renderLookups(); }
  });
  renderLookupStatus(signals.status);
  // One language is shown at a time, chosen with the chips; until the learner chooses, it is the first one with due words.
  // Cards (PED-009) and the list are separate tabs, because the list's meanings would give the answers away. Due cards
  // come first (learner decision, 2026-12-23). A language's round and tab last until the learner leaves Profile.
  let lookupLanguage = '', revisitSessions = 0;
  const lookupTabs = new Map(), lookupPicks = new Map(), lookupShown = new Map(), rounds = new Map(); // language → {cards, view, fresh, done}
  const lookupText = (tag, className, value) => Object.assign(document.createElement(tag), { className, textContent: value });
  const lookupButton = (className, label, onClick) => { const node = lookupText('button', className, label); node.type = 'button'; node.addEventListener('click', onClick); return node; };
  const localeFor = code => selectedLocale(code, state.languageLocales) || SPEECH_LANGUAGES[code] || code;
  // The card for one due word. The reading is the one of the context its meaning comes from, for the answer side only:
  // on the headword itself when it stood in that form, else beside the form it had.
  function revisitCard(item, code) {
    const ruby = item.meanings?.find(entry => entry.text === item.meaning)?.ruby;
    const stood = ruby?.map(part => part.text).join('');
    const reading = stood === item.word ? ruby.map(part => part.reading || part.text).join('') : '';
    const sentence = wordHelp.sentence?.(item, code);
    return { front: item.word, back: item.meaning, reading, answerReading: Boolean(reading), ...(ruby && !reading ? { form: ruby } : {}), ...(sentence ? { sentence } : {}), run: item.knew || 0 };
  }
  // `again` goes through the same cards once more. It saves nothing: the meanings were on screen a moment ago.
  function openRound(code, again = null) {
    const cards = again || signals.revisitQueue(code).map(item => revisitCard(item, code));
    if (!cards.length) return null;
    const round = { cards, fresh: true, done: false };
    const finish = () => { round.done = true; renderLookups(); $('lookups-content').querySelector('.revisit-end')?.querySelector('button')?.focus({ preventScroll: true }); };
    round.view = revisitCards.createView({ label: t('Revisit words'), heading: '',
      helpFor: card => wordHelp.panel({ language: code, word: card.front }),
      onDone: finish,
      onUndo: ({ card }) => { if (!again) signals.undoRevisit(code, card.front, card.run); },
      // The run before this round travels with the card, so changing an answer never counts twice.
      onAnswer: ({ card, knew, done }) => {
        if (!again) signals.revisit(code, card.front, knew ? card.run + 1 : 0);
        if (done) finish();
      } });
    rounds.set(code, round);
    return round;
  }
  function focusCard(code) { rounds.get(code)?.view.querySelector('.warmup-card')?.focus({ preventScroll: true }); }
  // Leaving Profile ends the rounds; the chosen language stays.
  function endRevisit() { rounds.clear(); lookupTabs.clear(); lookupShown.clear(); }
  function languageChips(codes) {
    const chips = lookupText('div', 'language-chips lookup-languages', '');
    chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', t('Filter by language'));
    for (const code of codes) {
      const chip = lookupButton('language-chip', LANGUAGES[code] || code, () => {
        if (lookupLanguage === code) return;
        const at = chips.scrollLeft; lookupLanguage = code; renderLookups();
        const shown = $('lookups-content').querySelector('.lookup-languages'); shown.scrollLeft = at;
        shown.querySelector(`[data-language="${code}"]`)?.focus({ preventScroll: true });
      });
      chip.dataset.language = code; chip.setAttribute('aria-pressed', String(code === lookupLanguage)); chips.append(chip);
    }
    return chips;
  }
  function lookupSwitch(code, tab) {
    const group = lookupText('div', 'segmented lookup-tabs', '');
    group.setAttribute('role', 'radiogroup'); group.setAttribute('aria-labelledby', 'my-lookups-title');
    const choose = name => {
      if (name === tab) return;
      lookupTabs.set(code, name); renderLookups();
      $('lookups-content').querySelector(`[data-tab="${name}"]`)?.focus({ preventScroll: true });
    };
    for (const [name, label] of [['cards', t('Cards')], ['list', t('Words')]]) {
      const option = lookupButton('segment', label, () => choose(name));
      option.dataset.tab = name; option.setAttribute('role', 'radio'); option.setAttribute('aria-checked', String(name === tab)); option.tabIndex = name === tab ? 0 : -1;
      option.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault(); choose(name === 'cards' ? 'list' : 'cards');
      });
      group.append(option);
    }
    return group;
  }
  function renderLookups() {
    const content = $('lookups-content'); content.textContent = '';
    const codes = learningLanguages(state).filter(code => signals.ranked(code, 1).length);
    const card = lookupText('section', 'panel stats-section lookup-section', '');
    if (!codes.length) { $('lookups-footer').hidden = true; card.append(lookupText('p', 'helper lookup-empty', t('Words you look up while reading appear here.'))); content.append(card); return; }
    if (!codes.includes(lookupLanguage)) lookupLanguage = codes.find(code => signals.revisitQueue(code).length) || codes[0];
    const code = lookupLanguage;
    if (!lookupTabs.has(code)) lookupTabs.set(code, rounds.has(code) || signals.revisitQueue(code).length ? 'cards' : 'list');
    const tab = lookupTabs.get(code);
    if (codes.length > 1) content.append(languageChips(codes));
    card.append(lookupSwitch(code, tab)); content.append(card);
    $('lookups-footer').hidden = tab !== 'list';
    if (tab === 'list') renderLookupList(card, code); else renderRound(card, code);
  }
  function renderRound(card, code) {
    const round = rounds.get(code) || openRound(code);
    if (round && !round.done) {
      card.append(round.view);
      // Shown once attached, so the carousel can be placed.
      if (round.fresh) { round.fresh = false; revisitCards.show(round.view, { id: `revisit-${++revisitSessions}`, language: code, cards: round.cards }); }
      else revisitCards.restore(round.view);
      return;
    }
    const due = signals.revisitQueue(code).length, end = lookupText('div', 'revisit-end', '');
    const start = again => { openRound(code, again); renderLookups(); focusCard(code); };
    end.append(lookupText('p', 'revisit-end-title', round ? t('All cards answered.') : t('No words to revisit right now.')));
    if (due) end.append(lookupButton('small-btn small-btn-strong', tn(due, 'Revisit {n} word', 'Revisit {n} words'), () => start(null)));
    if (round) end.append(lookupButton('small-btn small-btn-quiet', t('Go through them again'), () => start(round.cards)));
    card.append(end);
  }
  // The list doubles as a picker: ticked words, as many as the learner wants, go into the Create prompt. Picks last
  // until they are used, so all words are listed again while one beyond the first rows is picked.
  function renderLookupList(card, code) {
    const text = lookupText;
    const ranked = signals.ranked(code), picked = lookupPicks.get(code) || new Set(); lookupPicks.set(code, picked);
    for (const word of [...picked]) if (!ranked.some(entry => entry.word === word)) picked.delete(word);
    let shown = Math.max(lookupShown.get(code) || LOOKUP_STEP, Math.ceil((ranked.findLastIndex(entry => picked.has(entry.word)) + 1) / LOOKUP_STEP) * LOOKUP_STEP); // a ticked word is never hidden
    lookupShown.set(code, shown); // the list never shortens during a visit
    if (ranked.length - shown < LOOKUP_REST) shown = ranked.length;
    const entries = ranked.slice(0, shown);
    const list = text('ol', 'lookup-list lookup-picker', '');
    const write = lookupButton('primary-btn lookup-write', '', () => { if (writeWithWords(code, entries.map(entry => entry.word).filter(word => picked.has(word)))) picked.clear(); });
    const sync = () => {
      write.hidden = !picked.size; write.textContent = tn(picked.size, 'Write a story with {n} word', 'Write a story with {n} words');
    };
    card.append(text('p', 'helper lookup-hint', t('Pick words for a new story.')));
    for (const entry of entries) {
      const row = text('li', 'lookup-item', ''), words = text('span', 'lookup-text', ''), word = text('span', 'lookup-word', entry.word); word.lang = localeFor(code);
      words.append(word);
      if (entry.meaning) { const meaning = text('span', 'lookup-meaning', entry.meaning); meaning.lang = entry.meanings?.find(item => item.text === entry.meaning)?.lang || 'en'; words.append(meaning); }
      const open = lookupButton('lookup-open', '', () => openLookupDetail(code, entry.key, open)); open.dataset.lookup = entry.key;
      const label = text('label', 'lookup-pick', ''), box = document.createElement('input'); box.type = 'checkbox'; box.checked = picked.has(entry.word);
      box.addEventListener('change', () => { if (box.checked) picked.add(entry.word); else picked.delete(entry.word); sync(); });
      label.append(box, words);
      open.setAttribute('aria-label', t('Details: {word}', { word: entry.word }));
      open.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
      row.append(label, open);
      list.append(row);
    }
    card.append(list);
    if (shown < ranked.length) {
      const more = lookupButton('lookup-more', '', () => {
        lookupShown.set(code, shown + LOOKUP_STEP); renderLookups();
        $('lookups-content').querySelector('.lookup-picker').children[shown]?.querySelector('input')?.focus({ preventScroll: true }); // the first row that was hidden
      });
      more.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
      more.append(text('span', '', t('Show more')), text('span', 'lookup-count', t('{n} of {m}', { n: shown.toLocaleString(appLanguage()), m: ranked.length.toLocaleString(appLanguage()) })));
      card.append(more);
    }
    sync(); card.append(write);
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
