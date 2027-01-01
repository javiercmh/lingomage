// Workspace JSON is learner data: invalid data is never a writable empty default.
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const id = value => typeof value === 'string' && value.trim().length > 0;
const clone = value => JSON.parse(JSON.stringify(value));
const list = (value, check) => Array.isArray(value) && value.every(check);
// Older records may carry null for optional fields; null is treated as absent.
const absent = value => value === undefined || value === null;
const fault = (message, code) => Object.assign(new Error(message), {code});
function version(value) {
  return object(value) && id(value.id) && typeof value.story === 'string'
    && (absent(value.title) || typeof value.title === 'string')
    && (absent(value.goal) || typeof value.goal === 'string')
    && (absent(value.glossary) || list(value.glossary, note => object(note) && typeof note.word === 'string' && typeof note.meaning === 'string' && (absent(note.forms) || list(note.forms, form => typeof form === 'string'))));
}

// --- Temporary one-time migration (remove in the next major release) ---------------------------
// Some saved stories carry glossary notes whose headword key is `term` or `text` instead of
// `word`. Before strict validation, `migrateGlossaryAliases` rewrites an alias-only key to `word`
// in place (key order kept) and drops the alias. It is idempotent: canonical data is untouched and
// reports no change. A note holding `word` plus a different alias value, or two different aliases,
// throws so the load fails closed and the original file is never rewritten. To remove: delete this
// block and the `migrate` entry on the stories definition below.
const GLOSSARY_ALIASES = ['term', 'text'];
function migrateGlossaryAliases(stories) {
  if (!Array.isArray(stories)) return false;
  let changed = false;
  const normalize = glossary => {
    if (!Array.isArray(glossary)) return;
    glossary.forEach((note, index) => {
      if (!object(note)) return;
      const present = GLOSSARY_ALIASES.filter(key => Object.hasOwn(note, key));
      if (!present.length) return;
      const values = ['word', ...present].filter(key => Object.hasOwn(note, key)).map(key => note[key]);
      if (values.some(item => item !== values[0])) throw Object.assign(new Error('Conflicting glossary headword keys.'), {userMessage:'Could not update data/stories.json: a glossary note has conflicting headword values. The original file has been preserved. Repair the file, then retry loading.'});
      const rebuilt = {};
      for (const [key, item] of Object.entries(note)) {
        if (GLOSSARY_ALIASES.includes(key)) { if (!('word' in rebuilt) && !Object.hasOwn(note, 'word')) rebuilt.word = item; } else rebuilt[key] = item;
      }
      glossary[index] = rebuilt; changed = true;
    });
  };
  for (const story of stories) {
    if (!object(story)) continue;
    normalize(story.glossary);
    if (Array.isArray(story.chapters)) for (const chapter of story.chapters) if (object(chapter) && Array.isArray(chapter.versions)) for (const item of chapter.versions) if (object(item)) normalize(item.glossary);
  }
  return changed;
}
// --- End temporary migration --------------------------------------------------------------------
export function validStories(value) {
  if (!list(value, story => {
    if (!object(story) || !id(story.id) || !id(story.language)) return false;
    if (['title','story','topic','goal','practice'].some(key => !absent(story[key]) && typeof story[key] !== 'string')) return false;
    if (!absent(story.words) && !list(story.words, word => typeof word === 'string')) return false;
    if (!absent(story.chapters) && !Array.isArray(story.chapters)) return false;
    if (story.chapters?.length) {
      if (!story.chapters.every(chapter => object(chapter) && id(chapter.id) && chapter.versions?.length && list(chapter.versions, version) && (absent(chapter.help) || list(chapter.help, object)))) return false;
    } else if (!version({...story, id:story.id})) return false;
    if (!absent(story.paths) && !list(story.paths, path => object(path) && id(path.id) && typeof path.name === 'string' && path.entries?.length && list(path.entries, entry => object(entry) && story.chapters?.some(chapter => chapter.id === entry.chapterId && chapter.versions.some(item => item.id === entry.versionId))))) return false;
    return absent(story.memories) || list(story.memories, object);
  })) return false;
  return new Set(value.map(story => story.id)).size === value.length;
}
export function validSettings(value) {
  if (!object(value)) return false;
  // reasoning, lightReasoning and photoReasoning: retired effort choices, kept in the file by mergeSettings.
  const strings = ['providerId','model','reasoning','lightModel','lightReasoning','photoModel','photoReasoning','theme','appLanguage','explanationLanguage','onboarding'];
  if (strings.some(key => value[key] !== undefined && typeof value[key] !== 'string')) return false;
  if (value.languageOrder !== undefined && !list(value.languageOrder, item => typeof item === 'string')) return false;
  if (value.languageSetupDismissed !== undefined && typeof value.languageSetupDismissed !== 'boolean') return false;
  if (value.weeklyReadingDays !== undefined && typeof value.weeklyReadingDays !== 'number') return false;
  if (value.readingReminder !== undefined && value.readingReminder !== null && !object(value.readingReminder)) return false;
  if (value.shareVocabularyNotes !== undefined && typeof value.shareVocabularyNotes !== 'boolean') return false;
  if (['splitNotes','concurrentRequests','retryBrokenReplies','pullToCheckUpdates','notifyWhenReady','aiNoticeSeen'].some(key => value[key] !== undefined && typeof value[key] !== 'boolean')) return false;
  if (value.noteDensity !== undefined && !['fewer','standard','more'].includes(value.noteDensity)) return false;
  if (value.lightTasks !== undefined && !list(value.lightTasks, item => ['notes','readings','memory','explanations','examples'].includes(item))) return false;
  if (['targetLanguages','standardizedLevels','learnerProfiles','languageExpectations','languageLocales','explanationLanguages'].some(key => value[key] !== undefined && !object(value[key]))) return false;
  return value.readingPreferences === undefined || object(value.readingPreferences);
}
export function validCheckpoints(value) {
  return Array.isArray(value) && value.length <= 1 && value.every(op => object(op) && id(op.id)
    && ['create','continue','rewrite','examples','notes'].includes(op.kind)
    && ['context','draft','plan','prose','edit','polish','notes','readings','enrich','ready','applied'].includes(op.stage)
    && object(op.config) && object(op.input) && id(op.language)
    && (op.discardRequested === undefined || typeof op.discardRequested === 'boolean')
    && (op.kind === 'create' || object(op.target))
    && (op.request == null || object(op.request) && id(op.request.id))
    && (op.parallel == null || object(op.parallel) && Object.values(op.parallel).every(part => object(part) && (part.request == null || object(part.request) && id(part.request.id)))));
}
// Usage history: compact versioned local-date aggregates in milliseconds. Languages and activities are
// open key sets so history for a disabled or future language stays readable. Activities never overlap
// within a moment, so their sum cannot exceed the day's app time. There is no per-day cap: a local date can
// repeat when the clock or timezone moves backwards, so one key may legitimately exceed 24 h.
export const USAGE_VERSION = 1;
export const USAGE_PATH = 'data/usage.json';
export const emptyUsage = () => ({version:USAGE_VERSION, days:{}});
const wholeMs = value => Number.isSafeInteger(value) && value >= 0;
function dateKey(key) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toISOString().slice(0, 10) === key;
}
export function validUsage(value) {
  if (!object(value) || value.version !== USAGE_VERSION || !object(value.days)) return false;
  return Object.entries(value.days).every(([key, day]) => {
    if (!dateKey(key) || !object(day) || !wholeMs(day.app) || !object(day.languages) || !(absent(day.reading) || wholeMs(day.reading))) return false;
    let total = day.reading || 0; // reading whose language was deleted
    for (const [code, activities] of Object.entries(day.languages)) {
      if (!/^[A-Za-z][A-Za-z0-9-]{0,15}$/.test(code) || !object(activities)) return false;
      for (const [name, ms] of Object.entries(activities)) {
        if (!/^[a-z][a-z0-9-]{0,31}$/.test(name) || !wholeMs(ms)) return false;
        total += ms;
      }
    }
    return total <= day.app;
  });
}
// Learning signals (PED-005): what the learner looked up and probably read, per language. Items are keyed
// by text; note items keep every glossary meaning they were looked up with; counts are open action keys so later actions stay readable.
export const SIGNALS_VERSION = 1;
export const SIGNALS_PATH = 'data/learning-signals.json';
export const emptySignals = () => ({version:SIGNALS_VERSION, languages:{}});
const count = value => Number.isSafeInteger(value) && value >= 0;
const dateOrAbsent = value => absent(value) || typeof value === 'string' && dateKey(value);
const validRuby = value => absent(value) || list(value, part => object(part) && typeof part.text === 'string' && (absent(part.reading) || typeof part.reading === 'string'));
function validSignalItem(item) {
  return object(item) && ['note','selection'].includes(item.kind) && typeof item.word === 'string'
    && (absent(item.meaning) || typeof item.meaning === 'string')
    && (absent(item.meanings) || list(item.meanings, entry => object(entry) && typeof entry.text === 'string' && count(entry.count)
      && dateOrAbsent(entry.first) && dateOrAbsent(entry.last) && (absent(entry.sentence) || typeof entry.sentence === 'string') && (absent(entry.where) || typeof entry.where === 'string') && validRuby(entry.ruby)))
    && object(item.counts) && Object.entries(item.counts).every(([name, value]) => /^[a-z][a-z0-9-]{0,31}$/.test(name) && count(value))
    && list(item.days, day => typeof day === 'string' && dateKey(day))
    && dateOrAbsent(item.first) && dateOrAbsent(item.last) && dateOrAbsent(item.lastExposure) && dateOrAbsent(item.revisited) && (absent(item.knew) || count(item.knew))
    && (absent(item.answers) || list(item.answers, answer => object(answer) && typeof answer.date === 'string' && dateKey(answer.date) && typeof answer.knew === 'boolean'
      && count(answer.run) && count(answer.days) && count(answer.seen) && dateOrAbsent(answer.last) && object(answer.counts) && Object.values(answer.counts).every(count)
      && (absent(answer.exposures) || count(answer.exposures)) && dateOrAbsent(answer.lastExposure) && dateOrAbsent(answer.revisited)))
    && dateOrAbsent(item.revisitedBefore) && (absent(item.peeked) || typeof item.peeked === 'boolean')
    && (absent(item.sessions) || list(item.sessions, session => object(session) && count(session.at) && typeof session.date === 'string' && dateKey(session.date)
      && typeof session.where === 'string' && object(session.actions) && Object.values(session.actions).every(count)))
    && (absent(item.touched) || object(item.touched) && Object.values(item.touched).every(visit => object(visit) && count(visit.from) && count(visit.last) && (absent(visit.seen) || typeof visit.seen === 'boolean')))
    && (absent(item.relookups) || list(item.relookups, again => object(again) && typeof again.date === 'string' && dateKey(again.date) && dateOrAbsent(again.last) && count(again.seen) && count(again.run)))
    && (absent(item.contexts) || list(item.contexts, context => object(context) && typeof context.sentence === 'string' && (absent(context.where) || typeof context.where === 'string') && validRuby(context.ruby)))
    && (absent(item.help) || object(item.help) && Object.values(item.help).every(object))
    && (absent(item.exposures) || count(item.exposures)) && (absent(item.seenSinceLookup) || count(item.seenSinceLookup));
}
export function validSignals(value) {
  if (!object(value) || value.version !== SIGNALS_VERSION || !object(value.languages)) return false;
  return Object.entries(value.languages).every(([code, language]) => /^[A-Za-z][A-Za-z0-9-]{0,15}$/.test(code) && object(language)
    && (absent(language.items) || object(language.items) && Object.values(language.items).every(validSignalItem))
    && (absent(language.reading) || object(language.reading) && Object.entries(language.reading).every(([key, day]) => dateKey(key) && object(day) && count(day.words) && count(day.paragraphs)))
    && (absent(language.readMarks) || object(language.readMarks) && Object.values(language.readMarks).every(marks => object(marks) && Object.values(marks).every(day => typeof day === 'string' && dateKey(day))))
    && (absent(language.paragraphLookups) || object(language.paragraphLookups) && Object.values(language.paragraphLookups).every(paragraphs => object(paragraphs)
      && Object.entries(paragraphs).every(([index, actions]) => /^\d+$/.test(index) && object(actions) && Object.entries(actions).every(([name, n]) => /^[a-z][a-z0-9-]{0,31}$/.test(name) && count(n)))))
    && (absent(language.chapters) || object(language.chapters) && Object.values(language.chapters).every(entry => object(entry)
      && dateOrAbsent(entry.generated) && dateOrAbsent(entry.read) && dateOrAbsent(entry.completed)))
    && (absent(language.readStarted) || object(language.readStarted) && Object.values(language.readStarted).every(day => typeof day === 'string' && dateKey(day)))
    && ['paragraphTime', 'paragraphAudioTime', 'paragraphFirstTime', 'paragraphFuriganaTime', 'paragraphFirstFuriganaTime'].every(field => absent(language[field]) || object(language[field]) && Object.values(language[field]).every(times => object(times)
      && Object.entries(times).every(([index, ms]) => /^\d+$/.test(index) && count(ms)))));
}
// Optional stores never block generation, settings or stories when unreadable.
export const optionalStore = path => path === USAGE_PATH || path === SIGNALS_PATH;
const CORE_STORES = ['data/stories.json', 'data/settings.json', 'data/generation-checkpoints.json'];
const definitions = {
  'data/stories.json': {fallback:[], validate:validStories, migrate:migrateGlossaryAliases},
  'data/settings.json': {fallback:{}, validate:validSettings},
  'data/generation-checkpoints.json': {fallback:[], validate:validCheckpoints},
  [USAGE_PATH]: {fallback:emptyUsage(), validate:validUsage},
  [SIGNALS_PATH]: {fallback:emptySignals(), validate:validSignals}
};
export function createWorkspaceStorage({read, write, writeAsync = write, exists}) {
  const entries = new Map();
  function load(path) {
    const definition = definitions[path];
    if (!definition) throw new Error(`Unknown workspace store: ${path}`);
    let entry;
    try {
      const raw = read(path);
      // Some host versions return an empty string for a missing file. An empty
      // existing file is invalid; if existence cannot be established, fail closed.
      const missing = raw === '' && exists(path) === false;
      const value = missing ? clone(definition.fallback) : JSON.parse(raw);
      const migrated = !missing && definition.migrate ? definition.migrate(value) : false;
      if (!definition.validate(value)) throw new Error('Unexpected saved-data shape.');
      // Persist only valid migrated data. If the write fails the store stays invalid (and so
      // unwritable) with the original bytes untouched; a later load retries the migration.
      if (migrated) {
        let written = false;
        try { written = write(path, value); } catch { written = false; }
        if (!written) throw Object.assign(new Error('Migration write failed.'), {userMessage:`Could not update ${path} to the current format. Your data was not changed and the original file has been preserved. Retry loading.`});
      }
      entry = {path, status:missing ? 'missing' : 'valid', value, error:''};
    } catch (error) {
      if (error.code === 'not_found' || /ENOENT|not[ _]?found|does not exist/i.test(error.message)) entry = {path,status:'missing',value:clone(definition.fallback),error:''};
      else entry = {path,status:'invalid',value:clone(definition.fallback),error:error.userMessage || `Could not load ${path}. Repair the file, then retry loading. The original file has been preserved.`};
    }
    entries.set(path, entry); return entry;
  }
  function assertWritable(paths = CORE_STORES) {
    for (const path of paths) {
      const entry = entries.get(path);
      if (!entry || entry.status === 'invalid') throw fault(entry?.error || `Load ${path} before saving.`, 'store_invalid');
    }
  }
  function assertSavable(path, value) {
    assertWritable([path]);
    if (!definitions[path].validate(value)) throw fault(`Could not save ${path}: unexpected data shape.`, 'invalid_data');
  }
  return {
    load, entries, assertWritable,
    // Rejects with the errors save() throws. The value is handed over before this returns, so it may change
    // afterwards. The entry keeps its loaded value: use it only for a store whose owner holds the current data.
    async saveAsync(path, value) {
      assertSavable(path, value);
      let written = false;
      try { written = await writeAsync(path, value); } catch { written = false; }
      if (!written) throw fault(`Could not save ${path}. Your changes were not saved.`, 'write_failed');
    },
    save(path, value) {
      assertSavable(path, value);
      let written = false;
      try { written = write(path, value); } catch { written = false; }
      if (!written) throw fault(`Could not save ${path}. Your changes were not saved.`, 'write_failed');
      entries.set(path, {path,status:'valid',value:clone(value),error:''});
    }
  };
}

const SETTINGS_PATH = 'data/settings.json';
const SCALARS = ['providerId','model','lightModel','photoModel','lightTasks','splitNotes','concurrentRequests','noteDensity','retryBrokenReplies','pullToCheckUpdates','notifyWhenReady','languageSetupDismissed','backgroundStoryContext','shareVocabularyNotes','aiNoticeSeen','theme','appLanguage','explanationLanguage','onboarding','weeklyReadingDays','readingReminder'];
const MAPS = ['targetLanguages','standardizedLevels','learnerProfiles','languageExpectations','languageLocales','explanationLanguages'];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function settingsSnapshot(state) {
  return clone({providerId:state.providerId,model:state.model,lightModel:state.lightModel || '',photoModel:state.photoModel || '',lightTasks:Array.isArray(state.lightTasks) ? [...state.lightTasks] : ['notes','readings','memory'],splitNotes:state.splitNotes !== false,concurrentRequests:state.concurrentRequests !== false,noteDensity:state.noteDensity || 'standard',retryBrokenReplies:state.retryBrokenReplies !== false,pullToCheckUpdates:state.pullToCheckUpdates !== false,notifyWhenReady:state.notifyWhenReady === true,aiNoticeSeen:state.aiNoticeSeen === true,targetLanguages:state.targetLanguages,languageOrder:state.languageOrder,learnerProfiles:state.learnerProfiles,languageExpectations:state.languageExpectations,languageLocales:state.languageLocales || {},explanationLanguages:state.explanationLanguages || {},languageSetupDismissed:state.languageSetupDismissed,backgroundStoryContext:state.backgroundStoryContext !== false,shareVocabularyNotes:state.shareVocabularyNotes === true,standardizedLevels:state.standardizedLevels,readingPreferences:{furigana:state.furigana,fontSize:state.readerFontSize,speechRate:state.speechRate,kanaIdeas:state.kanaIdeas === true},theme:state.theme || 'dark',appLanguage:state.appLanguage || 'en',explanationLanguage:state.explanationLanguage || 'app',onboarding:state.onboarding || '',weeklyReadingDays:state.weeklyReadingDays || 0,readingReminder:state.readingReminder || null});
}
export function restoreSettingsSnapshot(state, value) {
  const {readingPreferences, ...fields} = clone(value);
  Object.assign(state, fields, {furigana:readingPreferences.furigana,readerFontSize:readingPreferences.fontSize,speechRate:readingPreferences.speechRate,kanaIdeas:readingPreferences.kanaIdeas});
}

// Builds the file content for an ordinary save. Runtime state holds only values this version
// understands, so the stored file stays authoritative for everything else: unknown keys, retired
// values and legacy values the learner has not changed since load survive. A known entry the
// learner removed (present in `saved`, absent in `value`) is not restored. `admit[field](key, item)`
// says whether this version loads an entry into runtime state; languageOrder items are codes.
export function mergeSettings(stored, value, saved, admit = {}) {
  const base = object(stored) ? stored : {};
  const merged = {...base};
  const unchanged = (current, previous) => saved !== undefined && same(current, previous);
  for (const key of SCALARS) merged[key] = key in base && unchanged(value[key], saved?.[key]) ? base[key] : value[key];
  for (const key of MAPS) {
    const raw = object(base[key]) ? base[key] : {};
    const kept = Object.entries(raw).filter(([code, item]) => admit[key] && !admit[key](code, item));
    const current = Object.entries(value[key] || {}).map(([code, item]) => [code, Object.hasOwn(raw, code) && unchanged(item, saved?.[key]?.[code]) ? raw[code] : item]);
    merged[key] = Object.fromEntries([...kept, ...current]);
  }
  const known = [...(value.languageOrder || [])], order = [];
  for (const code of Array.isArray(base.languageOrder) ? base.languageOrder : []) {
    if (admit.languageOrder && !admit.languageOrder(code)) order.push(code);
    else if (known.length) order.push(known.shift());
  }
  merged.languageOrder = [...order, ...known];
  const preferences = object(base.readingPreferences) ? base.readingPreferences : {};
  merged.readingPreferences = {...preferences, ...Object.fromEntries(Object.entries(value.readingPreferences).map(([key, item]) => [key, key in preferences && unchanged(item, saved?.readingPreferences?.[key]) ? preferences[key] : item]))};
  return merged;
}

// Leaves are addressed by path: ['model'], ['readingPreferences','fontSize'], ['targetLanguages','de'].
function leafPaths(a, b) {
  const paths = [];
  for (const key of [...SCALARS, 'languageOrder']) paths.push([key]);
  for (const key of ['readingPreferences', ...MAPS]) for (const code of new Set([...Object.keys(a[key] || {}), ...Object.keys(b[key] || {})])) paths.push([key, code]);
  return paths;
}
const leaf = (snapshot, path) => path.reduce((item, key) => item?.[key], snapshot);
function setLeaf(snapshot, path, value) {
  const holder = path.length > 1 ? snapshot[path[0]] : snapshot;
  if (value === undefined) delete holder[path.at(-1)]; else holder[path.at(-1)] = clone(value);
}
export function settingsChanges(from, to) {
  return leafPaths(from, to).filter(path => !same(leaf(from, path), leaf(to, path))).map(path => ({path, from:leaf(from, path), to:leaf(to, path)}));
}

// Owns the settings transaction: write, roll back on failure, and remember a failed write's
// intended change so Retry repeats that change (never a reload). `admit` is described at mergeSettings.
export function createSettingsPersistence({storage, state, admit = {}, onRollback = () => {}, onReapply = () => {}, onError = () => {}, onSaved = () => {}}) {
  let saved, pending = null;
  function save() {
    const entry = storage.entries.get(SETTINGS_PATH), value = settingsSnapshot(state);
    try {
      storage.save(SETTINGS_PATH, mergeSettings(entry?.value, value, saved, admit));
      saved = value; onSaved();
    } catch (error) {
      const base = saved || value;
      if (saved) restoreSettingsSnapshot(state, saved);
      if (error.code === 'write_failed') {
        const next = settingsChanges(base, value);
        pending = {changes:[...(pending?.changes || []).filter(old => !next.some(item => same(item.path, old.path))), ...next]};
      }
      onRollback({intended:value, saved:base});
      onError({message:error.message, code:error.code || 'unknown', retryable:Boolean(pending)});
      throw error;
    }
  }
  return {
    remember() { saved = settingsSnapshot(state); },
    save,
    get pending() { return pending; },
    // Reapplies the failed change on top of current state. A field the learner has changed since
    // the failure is left alone. Returns true once nothing remains unsaved.
    retry() {
      if (!pending) return true;
      const current = settingsSnapshot(state), next = clone(current), applied = [];
      for (const change of pending.changes) if (same(leaf(current, change.path), change.from)) { setLeaf(next, change.path, change.to); applied.push(change); }
      pending = null;
      if (!applied.length) { onSaved(); return true; }
      restoreSettingsSnapshot(state, next); onReapply({changes:applied});
      try { save(); return true; } catch { return false; }
    }
  };
}
