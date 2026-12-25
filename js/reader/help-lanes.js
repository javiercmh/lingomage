// Which reader AI requests may run side by side. Each tool has its own lane (Explain, Define, Check yourself) and holds
// one request at a time; different lanes run at once, unless Settings → Allow concurrent requests is off.
// state.readerHelpBusy stays true while any request runs, for everything that must wait for all of them.
// See docs/architecture/generation-pipeline.md (help requests).

import { t } from '../core/i18n.js';

// Whether another request in this lane, or one that excludes it (no lane, or concurrent requests off), is running.
export function laneTaken(state, lane) {
  const lanes = state.helpLanes;
  return Boolean(lanes?.has(lane) || (state.readerHelpBusy && (!lanes?.size || state.concurrentRequests === false)));
}

// `alongside`: a generation is running that this request may join. Define and Check yourself may join any running one,
// as they find the chapter again when they save; with concurrent requests off, only one whose chapter is already shown.
// `reason` says why the request cannot start (helpBlockedMessage), or is null.
export function helpAccess(state, runtime, lane) {
  const records = runtime.pipeline?.records || [], running = Boolean(runtime.pipeline?.busy);
  const concurrent = state.concurrentRequests !== false;
  const alongside = Boolean(lane !== 'explain' && running && (concurrent || records.some(op => op.earlyApplied)));
  let reason = null;
  if (state.checkpointBlocked) reason = 'storage';
  else if (laneTaken(state, lane)) reason = takenReason(state, lane);
  else if (alongside) reason = null;
  else if (records.length && !running) reason = 'unfinished';
  else if (records.length && records[0].kind === 'examples') reason = lane === 'explain' ? 'explain' : 'setting';
  else if (records.length) reason = lane !== 'explain' && !concurrent ? 'setting' : 'chapter';
  else if (state.readerEditBusy || state.requestId) reason = 'busy';
  // Offer the setting only where turning it on is enough; otherwise name what stays in the way.
  if (reason === 'setting') reason = helpAccess({ ...state, concurrentRequests: true }, runtime, lane).reason || reason;
  return { blocked: Boolean(reason), alongside, reason };
}

// Why a lane that is taken cannot take another request.
export function takenReason(state, lane) {
  return state.helpLanes?.has(lane) ? lane : state.concurrentRequests === false && state.helpLanes?.size ? 'setting' : 'busy';
}

// Says what is in the way and, where waiting is not enough, what to do.
export function helpBlockedMessage(reason) {
  if (reason === 'storage') return t('Saved data needs attention. Open Settings to fix it.');
  if (reason === 'unfinished') return t('Resume or discard the unfinished generation first.');
  if (reason === 'setting') return t('Another request is still running. Try again when it is done, or allow concurrent requests.');
  if (reason === 'chapter') return t('A chapter or its notes are still being written. Try again when they are done.');
  if (reason === 'explain') return t('An explanation or examples are still being written. Try again when they are done.');
  if (reason === 'define') return t('A vocabulary note is still being written. Try again when it is done.');
  if (reason === 'question') return t('Check yourself is still working. Try again when it is done.');
  return t('Another AI request is still running. Wait for it to finish.');
}

// The toast for a refused request. Where only the setting is in the way, its button turns it on and tries again.
// An unfinished generation is shown instead (show), which says so itself.
export function toastBlocked(toast, reason, enable, retry, show) {
  if (reason === 'unfinished' && show?.()) return;
  toast(helpBlockedMessage(reason), { error: true, ...(reason === 'setting' ? { action: { label: t('Enable and retry'), run: () => { enable(); retry(); } } } : {}) });
}

export function otherLaneRunning(state, lane) {
  return [...(state.helpLanes || [])].some(item => item !== lane);
}

// Marks the lane as running and returns the function that frees it.
export function takeLane(state, lane) {
  (state.helpLanes ||= new Set()).add(lane);
  state.readerHelpBusy = true;
  return () => { state.helpLanes.delete(lane); state.readerHelpBusy = state.helpLanes.size > 0; };
}
