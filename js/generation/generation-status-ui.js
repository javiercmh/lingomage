// Generation waiting screens: field locks, the stage checklist and segmented bar, time estimates and time left,
// and opt-in ready notifications. Timing shown here is in memory only (js/generation/generation-timing.js computes it).
// The code is the former app.js section, moved verbatim; app.js calls createGenerationStatusUi where it used to be.
import { localize, t } from '../core/i18n.js';
import { connectionError } from '../core/connection.js';
import { connectionHeading, failureInfo } from './generation-errors.js';
import { progressSummary } from './generation-progress.js';
import { remainingText, remainingTime, estimateGeneration, timingSamples } from './generation-timing.js';
import { lightTaskConfig } from '../core/light-model.js';
import { ai, hasNotificationPermission, requestNotificationPermission, openNotificationSettings, notify } from '../bridge.js';
import { continueChapterNumber } from '../core/story-model.js';

export function createGenerationStatusUi({
  $, generationLive, onNotificationStatus, state, trySaveSettings, vocabWarmup
}) {
  // Field locks that follow generation state; also reapplied after controls that share them are rebuilt.
  // Stage checklist and segmented bar for the waiting screens. Timing is in memory only: it describes this
  // viewing, not the saved operation, so a reload simply starts counting again.
  const stepClock = new Map();
  let stepTimer = 0;
  function elapsedText(ms) { const s = Math.max(0, Math.floor(ms / 1000)); if (!s) return ''; return s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
  function createProgressView() {
    const root = document.createElement('div'); root.className = 'gen-progress'; root.hidden = true;
    const bar = document.createElement('div'); bar.className = 'gen-bar'; bar.setAttribute('aria-hidden', 'true');
    const list = document.createElement('ol'); list.className = 'gen-steps';
    // While the warm-up shows, the checklist collapses to one line that expands it (learner decision, 2026-12-05),
    // so the cards sit near the top of the waiting card on a phone.
    const toggle = document.createElement('button'); toggle.type = 'button'; toggle.className = 'gen-steps-toggle'; toggle.hidden = true; toggle.setAttribute('aria-expanded', 'false');
    const toggleText = document.createElement('span');
    const chevron = document.createElement('span'); chevron.className = 'gen-steps-chevron'; chevron.setAttribute('aria-hidden', 'true');
    chevron.innerHTML = '<svg class="reader-chevron" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>'; toggle.append(toggleText, chevron);
    toggle.addEventListener('click', () => { root.stepsExpanded = !root.stepsExpanded; paintCompact(root); });
    const status = document.createElement('p'); status.className = 'sr-only'; status.setAttribute('role', 'status');
    // Time left and the waiting note are not live regions: they change too often to announce.
    const eta = document.createElement('p'); eta.className = 'gen-eta'; eta.hidden = true;
    // The vocabulary warm-up (js/generation/vocab-warmup.js) shows only for runs with a saved language plan.
    root.warmupView = vocabWarmup.createView();
    const waitNote = createWaitNote();
    Object.assign(root, { stepsToggle: toggle, stepsToggleText: toggleText, stepsList: list, stepsExpanded: false, waitNote });
    root.append(bar, toggle, list, status, eta, root.warmupView, waitNote); return root;
  }
  function paintCompact(root) {
    const compact = !root.warmupView.hidden, { stepsToggle: toggle, stepsList: list } = root;
    toggle.hidden = !compact;
    list.hidden = compact && !root.stepsExpanded;
    toggle.setAttribute('aria-expanded', String(!list.hidden));
    toggle.classList.toggle('expanded', !list.hidden);
  }
  // A chapter card painted before its operation exists keeps the clock id it started with, so the story-context
  // step keeps its time once the real operation takes over.
  function paintProgress(root, op) {
    const summary = progressSummary(op), now = Date.now(), clockId = root.clockId || op.id;
    root.opened = Boolean(op.earlyApplied); // the chapter is readable; an estimate to opening has nothing left to say
    root.notifies = ['create', 'continue', 'rewrite'].includes(op.kind); // the kinds notifyResult announces
    // One estimate per run, made when it starts; a chapter card brings its own (it knows the story-context step).
    if (root.estimateFor !== clockId) { root.estimateFor = clockId; root.estimate = root.presetEstimate !== undefined ? root.presetEstimate : op.config ? estimateFor(operationPlan(op)) : null; }
    for (const step of summary.steps) {
      const key = `${clockId}:${step.key}`, clock = stepClock.get(key) || {};
      if (step.state !== 'pending' && !clock.start) clock.start = now;
      if (step.state === 'done' && clock.start && !clock.end) clock.end = now;
      stepClock.set(key, clock);
    }
    const signature = JSON.stringify(summary.steps.map(step => [step.key, step.state]));
    root.hidden = false;
    if (root.dataset.signature !== signature) {
      root.dataset.signature = signature;
      const bar = root.querySelector('.gen-bar'), list = root.querySelector('.gen-steps');
      bar.textContent = ''; list.textContent = '';
      for (const step of summary.steps) {
        const segment = document.createElement('span'); segment.className = 'gen-seg'; segment.dataset.state = step.state; bar.append(segment);
        const item = document.createElement('li'); item.dataset.state = step.state; item.dataset.clock = `${clockId}:${step.key}`;
        const mark = document.createElement('span'); mark.className = 'gen-mark'; mark.setAttribute('aria-hidden', 'true'); mark.textContent = step.state === 'done' ? '✓' : '';
        const label = document.createElement('span'); label.className = 'gen-label'; label.textContent = step.label;
        const hint = document.createElement('span'); hint.className = 'sr-only'; hint.textContent = step.state === 'done' ? t(' (done)') : step.state === 'active' ? t(' (in progress)') : t(' (waiting)');
        const time = document.createElement('span'); time.className = 'gen-time';
        item.append(mark, label, hint, time); list.append(item);
      }
      root.querySelector('[role="status"]').textContent = summary.text;
      root.stepsToggleText.textContent = summary.text;
    }
    if (root.warmupFor !== op.id) { root.warmupFor = op.id; root.stepsExpanded = false; }
    // A kept warm-up card was moved out of this progress view into its ready host; give a reused view a fresh one.
    if (root.warmupView?.kept) {
      root.warmupView = vocabWarmup.createView();
      if (typeof root.insertBefore === 'function' && root.waitNote?.parentNode === root) root.insertBefore(root.warmupView, root.waitNote);
      else root.append(root.warmupView);
    }
    vocabWarmup.paint(root.warmupView, generationLive() ? op : null);
    paintCompact(root);
    tickProgress();
    if (!stepTimer) stepTimer = setInterval(tickProgress, 1000);
  }
  function tickProgress() {
    const items = document.querySelectorAll('.gen-steps li[data-clock]');
    if (!generationLive() || !items.length) { clearInterval(stepTimer); stepTimer = 0; }
    const now = Date.now();
    for (const item of items) {
      const clock = stepClock.get(item.dataset.clock), time = item.querySelector('.gen-time');
      time.textContent = clock?.start && item.dataset.state !== 'pending' ? elapsedText((clock.end || now) - clock.start) : '';
    }
    for (const root of document.querySelectorAll('.gen-progress')) paintTimeLeft(root, now);
  }
  // "Ready to read in about 2 minutes" (or "About 2 minutes left") from the run's estimate and each step's elapsed time on this page.
  function paintTimeLeft(root, now = Date.now()) {
    const eta = root.querySelector('.gen-eta'), items = [...root.querySelectorAll('.gen-steps li[data-clock]')];
    const steps = items.map(item => ({ key: item.dataset.clock.slice(item.dataset.clock.lastIndexOf(':') + 1), state: item.dataset.state }));
    const elapsed = Object.fromEntries(items.map((item, index) => { const clock = stepClock.get(item.dataset.clock); return [steps[index].key, clock?.start ? (clock.end || now) - clock.start : 0]; }));
    const message = root.estimate && steps.length && !(root.estimate.opens && root.opened) ? remainingText(remainingTime(root.estimate, steps, elapsed), { opens: Boolean(root.estimate.opens) }) : '';
    if (eta && eta.textContent !== message) eta.textContent = message;
    if (eta) eta.hidden = !message;
    const note = root.querySelector('.gen-wait');
    // Offered however short the wait looks (learner decision, 2026-12-25), until the chapter can be read.
    if (note) note.hidden = !generationLive() || !root.notifies || root.opened;
  }

  // Estimates (js/generation/generation-timing.js): the sum of each step's median over similar earlier chapters on
  // this device, with the reasoning effort each flow actually sends.
  function estimateFor(plan) { return estimateGeneration(plan, timingSamples(state.stories)); }
  function operationPlan(op, contextRequests = 0) {
    const memory = lightTaskConfig(state);
    return { kind: op.kind, language: op.language, scope: op.input?.scope, notesParts: op.config?.notesParts, progressive: op.config?.progressive === true, model: op.config?.model, reasoning: op.config?.reasoning, method: op.method, editReasoning: op.config?.editReasoning, parallelLimit: op.config?.parallelLimit, light: op.config?.light, contextRequests, context: { model: memory.model, reasoning: memory.reasoning } };
  }
  // Ready notifications are opt-in: the waiting card offers them, Settings can turn them off. They are sent
  // only while LingoMage is in the background and Android allows notifications.
  // A quiet row (learner decision, 2026-12-06): muted bell, label and a small switch, so it never competes with the
  // warm-up cards; the switch can be turned off again from the card. A line appears below only when notifications are
  // not allowed, with a button that asks again.
  function createWaitNote() {
    const note = document.createElement('div'); note.className = 'gen-wait'; note.hidden = true;
    const row = document.createElement('label'); row.className = 'switch-row gen-notify-row';
    const bell = document.createElement('span'); bell.className = 'gen-notify-bell'; bell.setAttribute('aria-hidden', 'true');
    bell.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0"/></svg>';
    const label = document.createElement('span'); label.className = 'gen-notify-label'; label.textContent = t('Notify me when I can read it');
    const toggle = document.createElement('input'); toggle.type = 'checkbox'; toggle.className = 'switch gen-notify-switch'; toggle.setAttribute('role', 'switch');
    row.append(bell, label, toggle);
    const status = document.createElement('p'); status.className = 'helper gen-notify-status';
    const statusText = document.createElement('span');
    const allow = document.createElement('button'); allow.type = 'button'; allow.className = 'gen-notify-allow';
    status.append(statusText, allow);
    toggle.addEventListener('change', () => { setReadyNotifications(toggle.checked); });
    allow.addEventListener('click', allowNotifications);
    note.append(row, status); paintWaitNote(note); return note;
  }
  // App² does not report the answer to its prompts, so the card re-checks after asking and whenever the learner comes
  // back. A first Allow asks again; if that changes nothing (Android shows its prompt only so often), the next one opens
  // LingoMage's Android notification settings.
  let allowAsked = false, permissionTimer = 0;
  function watchPermission() {
    clearInterval(permissionTimer);
    let checks = 0;
    permissionTimer = setInterval(() => {
      if (hasNotificationPermission()) {
        clearInterval(permissionTimer);
        paintNotificationControls();
      } else if (++checks >= 30) clearInterval(permissionTimer);
    }, 1000);
    permissionTimer.unref?.(); // Node tests: never keep the process alive
  }
  function askNotificationPermission() {
    requestNotificationPermission();
    watchPermission();
  }
  function allowNotifications() {
    if (allowAsked && openNotificationSettings()) return;
    allowAsked = true;
    askNotificationPermission();
    paintNotificationControls();
  }
  document.addEventListener?.('visibilitychange', () => { if (document.visibilityState === 'visible') paintNotificationControls(); });
  function permissionMissing() { return state.notifyWhenReady && !hasNotificationPermission(); }
  function paintWaitNote(note) {
    const toggle = note.querySelector('.gen-notify-switch'); if (toggle) toggle.checked = state.notifyWhenReady;
    // The switch already shows that it is on; the line below only explains a missing permission.
    const status = note.querySelector('.gen-notify-status'), missing = permissionMissing();
    status.hidden = !missing;
    if (!missing) return;
    status.children[0].textContent = t('Notifications are off for LingoMage. ');
    status.children[1].textContent = allowAsked ? t('Open settings') : t('Allow');
  }
  function paintNotificationControls() {
    document.querySelectorAll('.gen-wait').forEach(paintWaitNote);
    $('notify-ready').checked = state.notifyWhenReady;
    const hint = $('notify-ready-status'), text = permissionMissing() ? t(ai.hostSettings ? 'Notifications are off for LingoMage. Use Notification permissions below to allow them.' : 'Notifications are off for LingoMage. Allow them in App²: LingoMage menu → Permissions.') : '';
    hint.textContent = text; hint.hidden = !text;
    onNotificationStatus?.();
  }
  function setReadyNotifications(on) {
    if (on && !hasNotificationPermission()) askNotificationPermission();
    const previous = state.notifyWhenReady;
    state.notifyWhenReady = on;
    if (!trySaveSettings()) state.notifyWhenReady = previous;
    paintNotificationControls();
  }
  // Browsers (and hosts that send it) report the outcome of the permission prompt here.
  window.addEventListener('app2:notifperm', () => paintNotificationControls());
  function notifyWhileAway(title, message) {
    if (!state.notifyWhenReady || document.visibilityState !== 'hidden' || !hasNotificationPermission()) return;
    try { notify(title, message); } catch { /* A notification is a convenience; the result is saved either way. */ }
  }
  function notifyResult(op, story) {
    if (!['create', 'continue', 'rewrite'].includes(op.kind)) return;
    const number = op.kind === 'continue' ? continueChapterNumber(op) : 0;
    const title = op.kind === 'create' ? t('Your story is ready') : op.kind === 'continue' ? localize(`${op.target?.continueMode === 'branch' ? 'Parallel ' : ''}Chapter ${number} is ready`) : t('Your rewritten chapter is ready');
    notifyWhileAway(title, story?.title || t('Open LingoMage to read it.'));
  }
  function notifyStopped(kind, error) {
    if (!['create', 'continue', 'rewrite'].includes(kind)) return;
    if (connectionError(error)) notifyWhileAway(connectionHeading(failureInfo(error, kind)), t('Open LingoMage to try again once you’re connected.'));
    else notifyWhileAway(t('Generation stopped'), t('Open LingoMage to see what happened. Finished steps are kept.'));
  }
  return {
    askNotificationPermission, createProgressView, estimateFor, notifyResult, notifyStopped, operationPlan, paintNotificationControls,
    paintProgress, setReadyNotifications
  };
}
