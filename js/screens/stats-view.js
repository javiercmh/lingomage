// Profile → Stats: the week's reading from data/usage.json and "Most looked up" (PED-005) with its detail sheet.
// The code is the former app.js section, moved verbatim; app.js calls createStatsView where it used to be.
import { appLanguage, localize, t, tn } from '../core/i18n.js';
import { weekSummary, formatDuration } from '../tracking/usage-stats.js';
import { speech } from '../bridge.js';
import { prepareSpeechOptions } from '../reader/reader-speech.js';
import { selectedLocale } from '../core/locales.js';

export function createStatsView({
  $, LANGUAGES, SPEECH_LANGUAGES, openStory, revisitCards, signals, wordHelp, state, toast, trySaveSettings, usage
}) {
  // The week card is replaced only when its figures change, so focus and screen readers are undisturbed.
  let statsTimer = 0;
  function startStatsRefresh() { stopStatsRefresh(); statsTimer = setInterval(renderStats, 10000); }
  function stopStatsRefresh() { clearInterval(statsTimer); statsTimer = 0; }
  // Weekly rhythm (PED-008): reading days of this week (or last week after a break), an optional goal and the story
  // read last. Days are usage facts, never a claim about learning. The card has its own signature so the ten-second
  // refresh leaves an open goal chooser alone.
  let weekSignature = '', choosingGoal = false;
  const element = (tag, className, value) => Object.assign(document.createElement(tag), { className, textContent: value ?? '' });
  const readingDays = n => tn(n, '{n} reading day', '{n} reading days');
  const weekday = (key, width) => new Date(`${key}T12:00:00Z`).toLocaleDateString(appLanguage() === 'en' ? 'en' : appLanguage(), { weekday: width, timeZone: 'UTC' });
  function weekChart(week, today) {
    const chart = element('div', 'week-bars'), most = Math.max(...week.days.map(day => day.ms), 1);
    chart.setAttribute('role', 'img');
    chart.setAttribute('aria-label', localize(week.days.filter(day => day.date <= today).map(day => `${weekday(day.date, 'long')}: ${day.ms ? formatDuration(day.ms) : t('no reading')}`).join(', ')));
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
  function saveGoal(value) {
    state.weeklyReadingDays = value;
    trySaveSettings(); // a failed save restores the old goal and shows the settings notice
    weekSignature = ''; renderWeek(); // the chooser stays open, so arrow keys can pass through values; the button closes it
  }
  function renderWeek() {
    const content = $('week-content'), today = usage.today();
    const week = weekSummary(usage.data, today), goal = Math.min(7, Math.max(0, Math.trunc(state.weeklyReadingDays || 0)));
    const story = state.stories.find(item => item.id === state.lastReadStoryId);
    const signature = JSON.stringify([today, week.view, week.days.map(day => Math.floor(day.ms / 60000)), week.run, goal, choosingGoal, story?.id || '', story?.title || '']);
    if (signature === weekSignature) return;
    weekSignature = signature;
    const focusedKey = content.contains(document.activeElement) ? document.activeElement.dataset?.key : '';
    content.textContent = '';
    const card = element('section', 'panel stats-section week-section'); content.append(card);
    card.append(element('h4', 'settings-section-label', week.view === 'last' ? t('Last week') : t('This week')));
    if (week.view === 'none') card.append(element('p', 'helper', t('Your reading days for the week appear here.')));
    else {
      const open = week.view === 'current' && goal > week.count;
      card.append(element('p', 'stats-total', open ? tn(goal, '{count} of {n} reading day', '{count} of {n} reading days', { count: week.count }) : readingDays(week.count)));
      if (week.view === 'last') card.append(element('p', 'helper', tn(week.daysLeft, '{n} day left in this week.', '{n} days left in this week.')));
      else if (open) card.append(element('p', 'helper', t('Your goal for the week ending Sunday.')));
      else if (goal) card.append(element('p', 'helper', tn(goal, 'You reached your goal of {n} reading day.', 'You reached your goal of {n} reading days.')));
      card.append(weekChart(week, today));
      if (week.run >= 3) card.append(element('p', 'helper week-run', tn(week.run, '{n} day in a row so far.', '{n} days in a row so far.')));
    }
    const change = element('button', 'small-btn small-btn-quiet week-goal-btn', goal ? t('Change goal') : t('Set a weekly goal'));
    change.type = 'button'; change.dataset.key = 'week-goal'; change.setAttribute('aria-expanded', String(choosingGoal));
    change.addEventListener('click', () => { choosingGoal = !choosingGoal; renderWeek(); content.querySelector(choosingGoal ? '[data-key="week-goal-select"]' : '[data-key="week-goal"]')?.focus({ preventScroll: true }); });
    card.append(change);
    if (choosingGoal) {
      const label = element('label', 'field-label week-goal-label', t('Weekly goal')), select = element('select', 'field week-goal-select');
      select.id = label.htmlFor = 'week-goal-select'; select.dataset.key = 'week-goal-select';
      for (let n = 0; n <= 7; n++) select.append(Object.assign(document.createElement('option'), { value: String(n), textContent: n ? readingDays(n) : t('No goal') }));
      select.value = String(goal);
      select.addEventListener('change', () => saveGoal(Number(select.value)));
      card.append(label, select);
    }
    if (story) {
      const next = element('button', 'model-row settings-destination week-continue'); next.type = 'button'; next.dataset.key = 'week-continue';
      const text = element('span', 'share-row-text'), title = element('small', 'helper', story.title);
      title.lang = selectedLocale(story.language, state.languageLocales) || SPEECH_LANGUAGES[story.language] || '';
      text.append(element('b', '', t('Continue reading')), title);
      next.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
      next.prepend(text);
      next.addEventListener('click', () => openStory(story));
      card.append(next);
    }
    if (focusedKey) content.querySelector(`[data-key="${focusedKey}"]`)?.focus({ preventScroll: true });
  }
  function renderStats() {
    if (!$('view-profile').classList.contains('active')) return;
    usage.observe();
    renderWeek();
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
  // "Most looked up" (PED-005): per-language disclosure with the top items and an in-app clear confirmation.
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
    if (ok) renderLookups();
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
        const times = text('span', 'lookup-count', `${entry.lookups}×`);
        times.setAttribute('aria-label', t('looked up {count}', { count: plural(entry.lookups, 'time') })); times.setAttribute('role', 'img');
        open.append(words, times);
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
  // Detail for one row of "Most looked up": every meaning with its own count and sentence, recent context
  // sentences for selections, and when it was looked up. Read-only; opening it or listening records nothing.
  const plural = (n, word) => tn(n, `{n} ${word}`, `{n} ${word}s`);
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
    const summary = [entry.days.length > 1 ? t('Looked up {count} on {days}', { count: plural(entry.lookups, 'time'), days: plural(entry.days.length, 'day') }) : t('Looked up {count}', { count: plural(entry.lookups, 'time') })];
    if (entry.last) summary.push(t('last {date}', { date: lookupDate(entry.last) }));
    if (entry.seenSinceLookup) summary.push(t('seen {count} since', { count: plural(entry.seenSinceLookup, 'time') }));
    $('lookup-detail-summary').textContent = summary.join(' · ');
    body.textContent = '';
    const meanings = entry.meanings || (entry.meaning ? [{text:entry.meaning, count:entry.lookups}] : []);
    const sentence = value => { const p = text('p', 'lookup-detail-sentence', value); p.lang = lang; return p; };
    if (meanings.length) {
      body.append(text('h3', 'lookup-detail-heading', meanings.length === 1 ? t('Meaning') : t('Meanings')));
      const list = document.createElement('ul'); list.className = 'lookup-detail-list';
      for (const meaning of meanings) {
        const li = document.createElement('li'), head = text('p', 'lookup-detail-meaning', meaning.text); head.lang = meaning.lang || 'en';
        if (meanings.length > 1) { const n = text('span', 'lookup-count', `${meaning.count}×`); n.setAttribute('role', 'img'); n.setAttribute('aria-label', t('looked up {count}', { count: plural(meaning.count, 'time') })); head.append(' ', n); }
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
