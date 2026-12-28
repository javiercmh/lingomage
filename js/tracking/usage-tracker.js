import { localCalendar } from './usage-stats.js';
import { emptyUsage } from '../core/workspace-storage.js';

// Time tracking keeps counters in memory and writes the whole usage file only when something changed.
//
// Time is credited from monotonic deltas between observations (events or the heartbeat), never from
// wall-clock differences, and only for the state that held during the delta. Wall time only picks the
// local date(s). A delta longer than MAX_GAP_MS is an unexplained gap (suspension, frozen page) and is
// discarded without inventing a duration: the host reports no playback progress, so long suspended
// playback is undercounted. Background timers are never trusted to run.
export const HEARTBEAT_MS = 30000;
export const MAX_GAP_MS = 2 * HEARTBEAT_MS;
export const WALL_TOLERANCE_MS = 2000;
export const READING = 'reading';
const LANGUAGE_ID = /^[A-Za-z][A-Za-z0-9-]{0,15}$/;

export const defaultClock = {now: () => Date.now(), monotonic: () => performance.now()};
export const defaultScheduler = {
  every(callback, ms) {
    const handle = setInterval(callback, ms);
    if (typeof handle === 'object') handle?.unref?.(); // lets Node test hosts exit
    return () => clearInterval(handle);
  }
};

// Adds `source` days into `target` (counts gathered while the file was unreadable meet the repaired file).
export function mergeUsage(target, source) {
  for (const [key, day] of Object.entries(source.days)) {
    const into = target.days[key] ||= {app: 0, languages: {}};
    into.app += day.app;
    if (day.reading) into.reading = (into.reading || 0) + day.reading;
    for (const [code, activities] of Object.entries(day.languages)) {
      const language = Object.hasOwn(into.languages, code) ? into.languages[code] : (into.languages[code] = {});
      for (const [name, ms] of Object.entries(activities)) language[name] = (Object.hasOwn(language, name) ? language[name] : 0) + ms;
    }
  }
  return target;
}

export function createUsageTracker({clock = defaultClock, calendar = localCalendar, persistence, scheduler = defaultScheduler, onStatus = () => {}}) {
  let data = emptyUsage(), pending = emptyUsage(), blocked = false, loadError = '', saveError = null;
  let visible = false, reader = null, playback = null, sequence = 0, stopTimer = null;
  let lastMono = clock.monotonic(), lastWall = clock.now();

  const dirty = () => Object.keys(pending.days).length > 0;
  const status = () => ({blocked, loadError, saveError, dirty: dirty()});
  const notify = () => onStatus(status());
  function load() {
    const entry = persistence.load();
    blocked = entry.status === 'invalid';
    loadError = blocked ? entry.error || 'Usage history could not be read.' : '';
    // A missing file never replaces what this session holds: `data` already includes the history read
    // earlier and every unsaved increment, so a transient "not found" (or a deleted file) is rewritten
    // from memory instead of being replaced by the unsaved increments alone.
    if (entry.status === 'valid') data = mergeUsage(structuredClone(entry.value), pending);
    return !blocked;
  }
  function add(key, ms, language) {
    for (const usage of [data, pending]) {
      const day = usage.days[key] ||= {app: 0, languages: {}};
      day.app += ms;
      if (language && LANGUAGE_ID.test(language)) {
        const activities = Object.hasOwn(day.languages, language) ? day.languages[language] : (day.languages[language] = {});
        activities[READING] = (activities[READING] || 0) + ms;
      }
    }
  }
  // Reading is the visible reader, or chapter audio that is playing (kept when the app is hidden).
  const readingLanguage = () => (visible && reader ? reader.language : playback?.language) || '';

  // Credits the time since the last observation to the state that held until now. Call before changing state.
  function settle() {
    const mono = clock.monotonic(), wall = clock.now(), previousWall = lastWall;
    const gap = Math.max(0, mono - lastMono);
    lastMono = mono; lastWall = wall;
    if (!gap || !(visible || playback)) return 0;
    if (gap > MAX_GAP_MS) return 0;
    const credit = Math.round(gap);
    if (credit <= 0) return 0;
    const language = readingLanguage();
    const consistent = wall >= previousWall && Math.abs(wall - previousWall - gap) <= WALL_TOLERANCE_MS;
    if (!consistent) { add(calendar.dateKey(wall), credit, language); return credit; }
    // Split at each local midnight inside the interval.
    let cursor = previousWall, left = credit;
    for (;;) {
      const boundary = calendar.nextBoundary(cursor);
      if (!(boundary > cursor) || boundary > wall || left <= 0) break;
      const part = Math.min(left, boundary - cursor);
      add(calendar.dateKey(cursor), part, language);
      left -= part; cursor = boundary;
    }
    if (left > 0) add(calendar.dateKey(cursor), left, language);
    return credit;
  }

  function save() {
    if (!dirty() && !blocked) return true;
    try {
      // Re-read before writing so recovery uses the current history after a repair or update.
      if (!load()) {
        saveError = null;
        notify();
        return false;
      }
      if (dirty()) persistence.save(data);
      pending = emptyUsage();
      saveError = null;
      notify();
      return true;
    } catch (error) {
      // Only unsaved increments are carried into the next attempt.
      saveError = {message: error.message, code: error.code || 'write_failed'};
      notify();
      return false;
    }
  }
  function heartbeat() { settle(); save(); }
  function reconcileTimer() {
    const wanted = visible || Boolean(playback);
    if (wanted && !stopTimer) stopTimer = scheduler.every(heartbeat, HEARTBEAT_MS);
    else if (!wanted && stopTimer) { stopTimer(); stopTimer = null; }
  }
  function change(update, {persist = true} = {}) {
    settle(); update(); reconcileTimer();
    if (persist) save();
  }

  load();
  const api = {
    setVisible(value) { value = Boolean(value); if (value === visible) { settle(); save(); } else change(() => { visible = value; }); },
    // `context` is {storyId, language} while the reader is open, otherwise null.
    setReader(context) { change(() => { reader = context ? {storyId: context.storyId, language: context.language} : null; }); },
    // Utterances start and end without saving; the playback context outlives the reader that started it.
    utteranceStarted({storyId, language}) {
      const id = ++sequence;
      change(() => { playback = {id, storyId, language}; }, {persist: false});
      return id;
    },
    // Every outcome ends the in-flight interval. A successful completion is an ordinary mid-run event and
    // leaves the write to the 30 s checkpoint or the end of the listening run (checkpoint()); cancellation
    // and failure save now. A long unobserved gap is never credited, whatever the outcome.
    utteranceEnded(id, outcome = 'completed') {
      if (!playback || playback.id !== id) return;
      change(() => { playback = null; }, {persist: outcome !== 'completed'});
    },
    // Host acknowledged Stop (pause/stop), or the listening run finished: settle and save now.
    playbackStopped() { change(() => { playback = null; }); },
    // End of a listening run (and other settle-and-save points).
    checkpoint() { change(() => {}); },
    // Settles without saving so a view includes the open interval.
    observe() { settle(); return data; },
    // Forgets one language: its reading time stays on each day without saying in which language, so the day still
    // counts as a reading day (learner decision, 2026-12-28). True once it is on disk; otherwise nothing changes.
    clearLanguage(language) {
      settle();
      const kept = {data: structuredClone(data), pending: structuredClone(pending)};
      try {
        if (!load()) { notify(); return false; }
        for (const day of Object.values(data.days)) {
          const ms = day.languages[language]?.[READING] || 0;
          if (ms) day.reading = (day.reading || 0) + ms;
          delete day.languages[language];
        }
        persistence.save(data);
        pending = emptyUsage(); saveError = null; notify();
        return true;
      } catch (error) {
        ({data, pending} = kept);
        saveError = {message: error.message, code: error.code || 'write_failed'}; notify();
        return false;
      }
    },
    retrySave() { settle(); return save(); },
    retryLoad() { settle(); return save(); },
    get status() { return status(); },
    get data() { return data; },
    get playing() { return Boolean(playback); },
    today: () => calendar.dateKey(clock.now()),
    // Wraps the host speech API so chapter audio reports evidence of playing; other calls pass through.
    trackSpeech(speech, context) {
      return {
        ...speech,
        speak: async options => {
          const id = api.utteranceStarted(context());
          try {
            const result = await speech.speak(options);
            api.utteranceEnded(id, result?.status === 'cancelled' ? 'cancelled' : 'completed');
            return result;
          } catch (error) { api.utteranceEnded(id, 'error'); throw error; }
        },
        stop: async () => {
          const result = await speech.stop();
          api.playbackStopped();
          return result;
        }
      };
    }
  };
  return api;
}
