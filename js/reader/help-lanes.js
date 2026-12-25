// Which reader AI requests may run side by side. Each tool has its own lane (Explain, Define, Check yourself) and holds
// one request at a time; different lanes run at once, unless Settings → Allow concurrent requests is off.
// state.readerHelpBusy stays true while any request runs, for everything that must wait for all of them.
// See docs/architecture/generation-pipeline.md (help requests).

// Whether another request in this lane, or one that excludes it (no lane, or concurrent requests off), is running.
export function laneTaken(state, lane) {
  const lanes = state.helpLanes;
  return Boolean(lanes?.has(lane) || (state.readerHelpBusy && (!lanes?.size || state.concurrentRequests === false)));
}

// `alongside`: a generation is running that this request may join. Define and Check yourself may join a chapter whose
// notes are still arriving (already saved; a learner's note prevails) and, unless concurrent requests are off, Examples.
export function helpAccess(state, runtime, lane) {
  const records = runtime.pipeline?.records || [];
  const alongside = Boolean(lane !== 'explain' && runtime.pipeline?.busy
    && records.some(op => op.earlyApplied || (op.kind === 'examples' && state.concurrentRequests !== false)));
  const blocked = Boolean(state.checkpointBlocked || state.readerEditBusy || laneTaken(state, lane)
    || (!alongside && (records.length || state.requestId)));
  return { blocked, alongside };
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
