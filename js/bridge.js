// bridge.js — the ONLY file that talks to the Android host.
// Platform rules and the full API are in AGENTS.md in this workspace.
//
// window.AndroidStorage, window.AndroidMemory and window.AndroidNotification are all the same
// native object. Browser previews use the local development server when present, otherwise localStorage.

const N = window.AndroidStorage || null;

export const isNative = !!N;

// Probe once. Once selected, a failed disk operation must never become a localStorage save.
function devRequest(action, params = {}, body) {
  const xhr = new XMLHttpRequest();
  const query = new URLSearchParams(params);
  xhr.open(body === undefined ? 'GET' : 'POST', `/__bridge/${action}?${query}`, false);
  if (body !== undefined) xhr.setRequestHeader('Content-Type', 'text/plain;charset=UTF-8');
  xhr.send(body);
  if (xhr.status !== 200) throw new Error(`Development storage ${action} failed (${xhr.status}).`);
  return xhr.responseText;
}
let DEV = null;
if (!N && !window.AppAI) {
  try {
    const info = JSON.parse(devRequest('info'));
    if (info.server === 'app2-demo-dev') DEV = info;
  } catch { /* Ordinary browser previews keep their localStorage backend. */ }
}
if (DEV?.mockAi || DEV?.liveAi) {
  const indicator = document.createElement('div');
  indicator.textContent = DEV.mockAi
    ? 'Development mock AI · offline · no provider usage'
    : 'Development ChatGPT · requests may use your ChatGPT plan';
  indicator.setAttribute('role', 'status');
  indicator.style.cssText = 'padding:8px;text-align:center;background:#202f2a;color:#b7d9c6';
  document.body.prepend(indicator);
}
function devWrite(action, params, body = '') {
  try { return JSON.parse(devRequest(action, params, body)) === true; }
  catch (error) { console.error(error); return false; }
}


// --- Native AI requests (available only in supported App² WebViews) ---
const AI = window.AppAI || null;
let aiCounter = 0;
const aiPending = new Map();
const aiResults = new Map();
if (AI) {
  window.addEventListener('message', (event) => {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    if (message?.event === 'connection') {
      window.dispatchEvent(new CustomEvent('app2:ai:connection', { detail: message.data }));
      return;
    }
    if (message?.event === 'status') {
      window.dispatchEvent(new CustomEvent('app2:ai:status', { detail: { id: message.id, ...message.data } }));
      return;
    }
    if (message?.event !== 'complete' && message?.event !== 'error') return;
    const request = aiResults.get(message.id);
    if (request) {
      request.done = true;
      request.value = message.data;
      request.error = message.event === 'error' ? message.data : null;
      request.resolve?.(request);
      request.notify?.(request);
    }
  });
}

// A refusal is its own outcome: the provider declined, so it is never resent automatically. App² versions without the
// `refused` code report it as an invalid response whose message says the request was declined.
const aiErrorCode = (code, message) => code === 'invalid_response' && /declined this request/i.test(String(message)) ? 'refused' : code;
function aiCall(action, extra = {}) {
  if (!AI && (DEV?.mockAi || DEV?.liveAi)) {
    return fetch('/__bridge/ai', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...extra }),
    }).then(async (response) => {
      const value = await response.json();
      if (!response.ok) throw Object.assign(new Error(value.error?.message || 'Development mock failed.'), { code: value.error?.code || 'service' });
      return value;
    });
  }
  if (!AI) return Promise.reject(new Error('AI is unavailable in this browser.'));
  const id = `ai-${Date.now()}-${++aiCounter}`;
  return new Promise((resolve, reject) => {
    aiPending.set(id, { resolve, reject });
    AI.postMessage(JSON.stringify({ id, action, ...extra }));
    setTimeout(() => {
      const pending = aiPending.get(id);
      if (pending) { aiPending.delete(id); reject(new Error('AI request timed out.')); }
    }, 30000);
  }).then((response) => {
    if (response.type === 'error') {
      const error = new Error(response.data?.message || String(response.data));
      error.code = aiErrorCode(response.data?.code || 'service', error.message);
      // AI is off for LingoMage (it sets its own permissions): the page offers to turn it on.
      throw error;
    }
    return response.data;
  });
}

if (AI) {
  AI.onmessage = (event) => {
    let response;
    try { response = JSON.parse(event.data); } catch { return; }
    const pending = aiPending.get(response.id);
    if (!pending) return;
    aiPending.delete(response.id);
    pending.resolve(response);
  };
}

// Operation sessions and openSettings need a newer host. The answer is cached only when confirmed:
// {sessions:1,...}, or the exact "unsupported command" response of hosts without sessions. Anything
// else (timeouts, service or malformed answers) rejects and is never treated as "unsupported".
let capabilitiesAnswer = null;
const UNSUPPORTED_COMMAND = 'Unsupported AI command.';
async function aiCapabilities() {
  if (capabilitiesAnswer !== null) return capabilitiesAnswer;
  try {
    const value = await aiCall('capabilities');
    if (value && value.sessions === 1) return (capabilitiesAnswer = value);
    throw Object.assign(new Error('Unexpected AI capabilities response.'), { code: 'invalid_response' });
  } catch (error) {
    if (error?.code === 'invalid_request' && error.message === UNSUPPORTED_COMMAND) return (capabilitiesAnswer = false);
    throw error;
  }
}
const aiSessionSupport = async () => !!(await aiCapabilities());

// Standalone hosts return public connection metadata only. Credentials stay in native UI.
const settingsChannel = window.AppSettings;
const settingsCalls = new Map();
let settingsSequence = 0;
if (settingsChannel) settingsChannel.onmessage = event => {
  let response;
  try { response = JSON.parse(event.data); } catch { return; }
  const callback = settingsCalls.get(response.id);
  if (callback) callback(response);
};
// Every call carries the theme. Errors keep the host's code (busy, wrong_app …); timeout 0 waits for the user.
function settingsCall(action, extra = {}, { timeout = 5000 } = {}) {
  return new Promise((resolve, reject) => {
    const id = 'settings-' + (++settingsSequence);
    const finish = response => {
      clearTimeout(timer);
      settingsCalls.delete(id);
      if (response.error) reject(Object.assign(new Error('Settings unavailable'), { code: response.error.code || 'unavailable' }));
      else resolve(response.value);
    };
    const timer = timeout ? setTimeout(() => finish({error:{code:'timeout'}}), timeout) : 0;
    settingsCalls.set(id, finish);
    const { theme, themePreference } = document.documentElement.dataset;
    const options = { ...extra, theme };
    if (themePreference === 'system') options.followSystem = true;
    try { settingsChannel.postMessage(JSON.stringify({id, action, options})); }
    catch { finish({error:{code:'unavailable'}}); }
  });
}
const hostSettings = (action, provider = '') => settingsCall(action, { provider });

if (settingsChannel) {
  window.addEventListener('lingomage:theme', () => hostSettings('theme').catch(() => {}));
}

// Backup drawn by LingoMage, files handled by App² (host level 14, when status().dataBackup is true).
// exportData() -> {saved, name} | {cancelled}; chooseRestore() -> {token, files} | {cancelled};
// applyRestore(token) replaces the data and App² reloads the page, usually before the reply arrives, so the
// reloaded page asks restoreResult() -> {restored} | {none}, or rejects with the failure's code.
const pickerWait = { timeout: 0 };
export const dataBackup = settingsChannel ? {
  exportData: () => settingsCall('exportData', {}, pickerWait),
  chooseRestore: () => settingsCall('chooseRestore', {}, pickerWait),
  applyRestore: token => settingsCall('applyRestore', { token: String(token) }, pickerWait),
  restoreResult: () => settingsCall('restoreResult'),
} : null;

export const ai = {
  hostSettings: settingsChannel ? hostSettings : null,
  // Channel presence only; discover connection separately via providers().
  available: !!AI || !!DEV?.mockAi || !!DEV?.liveAi,
  developmentMock: !AI && !!DEV?.mockAi,
  developmentLive: !AI && !!DEV?.liveAi,
  // -> {providers:[{id,name,connected}]} without account identifiers.
  providers: () => aiCall('providers'),
  // -> {models:[{id,name,reasoningLevels,images?}]} in account-specific server order. images: true = reads images,
  // false = text only, missing = unknown (still handle a provider error).
  models: (providerId = 'chatgpt') => aiCall('models', { providerId }),
  // -> request ID. Omit reasoningEffort for provider default; use advertised levels.
  // Optional title/body are short text for the native running-request notification, shown beside
  // the host-derived app name. They never affect the request.
  // Optional sessionId (from sessions.begin) runs the request under an operation session.
  // Optional images: [{mimeType:'image/jpeg'|'image/png'|'image/webp', data: plain base64}], at most 4 (5 MiB each,
  // 10 MiB together), for a model that reads images (see models().images and imagesSupported()).
  start: async ({ providerId = 'chatgpt', model, instructions = '', input, reasoningEffort, title, body, sessionId, images } = {}) => {
    const hasImages = Array.isArray(images) ? images.length > 0 : images != null;
    // Hosts without image support ignore the field, and the model would then answer about a photo it never saw.
    if (hasImages && !(await ai.imagesSupported())) {
      throw Object.assign(new Error('This host cannot send images to the AI. Update App².'), { code: 'unsupported' });
    }
    const data = { providerId, model, instructions, input, reasoningEffort };
    if (hasImages) data.images = images;
    if (title !== undefined) data.title = title;
    if (body !== undefined) data.body = body;
    if (sessionId !== undefined) data.sessionId = sessionId;
    const id = await aiCall('start', { data });
    const request = { id, done: false, value: null, error: null, listeners: new Set() };
    request.notify = (value) => request.listeners.forEach((listener) => listener(value));
    aiResults.set(id, request);
    if (!AI && DEV?.mockAi) window.dispatchEvent(new CustomEvent('app2:ai:status', { detail: { id, status: 'running' } }));
    return id;
  },
  // -> {id,done,value,error?}; native failures may reject with Error.code instead.
  // Poll persisted IDs here after recreation. Never serialize wrapper internals.
  result: async (id) => {
    const cached = aiResults.get(id);
    if (cached?.done) return cached;
    const value = await aiCall('result', { requestId: id });
    if (cached && value !== null) Object.assign(cached, { done: true, value });
    return cached || { id, done: value !== null, value };
  },
  // -> completed text, including persisted request IDs after page recreation.
  // Host completion messages run even when Android freezes background page timers, so the
  // next stage can start. Polling is the fallback and the only path for earlier-page IDs.
  wait: (id) => new Promise((resolve, reject) => {
    const request = aiResults.get(id);
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      request?.listeners.delete(onDone);
      error ? reject(error) : resolve(value);
    };
    const onDone = (result) => {
      if (!result?.done) return;
      if (result.error) finish(Object.assign(new Error(result.error.message), { code: aiErrorCode(result.error.code, result.error.message) }));
      else finish(null, result.value);
    };
    if (request?.done) { onDone(request); return; }
    request?.listeners.add(onDone);
    const poll = async () => {
      if (settled) return;
      try {
        const result = await ai.result(id);
        if (settled) return;
        if (result?.done) onDone(result);
        else setTimeout(poll, 400);
      } catch (error) { finish(error); }
    };
    poll();
  }),
  // Operation sessions: a bounded hold on the host's background service for a multi-request
  // operation. They start no inference and never promise that this page runs while suspended.
  sessions: {
    // -> boolean. Rejects on any answer that is not a confirmed yes or a confirmed "unsupported".
    supported: aiSessionSupport,
    // Call from a user action while visible, with the first request's real provider/model. -> {sessionId}
    begin: ({ providerId = 'chatgpt', model, title, body } = {}) => {
      const data = { providerId, model };
      if (title !== undefined) data.title = title;
      if (body !== undefined) data.body = body;
      return aiCall('beginSession', { data });
    },
    // -> true. Idempotent for your own session; not_found for an unknown or foreign id.
    end: (sessionId) => aiCall('endSession', { data: { sessionId } }),
  },
  // Manage this app's own AI services from its own UI. The host keeps credentials and sign-in native:
  // connect() shows the host's key sheet (or the ChatGPT browser sign-in) and returns once it is shown;
  // watch app2:ai:connection or call list() again for the outcome. Nothing returned is a secret.
  services: {
    // -> boolean: true only on hosts that implement these calls (others use hostSettings/openSettings).
    supported: async () => { try { return !!(await aiCapabilities())?.services; } catch { return false; } },
    // -> {services:[{id,name,kind,status,connected,enabled,models?,allowPaid?,url?}],maxCustomEndpoints}
    list: () => aiCall('servicesList'),
    // providerId is a listed id, or 'custom:new' for a new custom endpoint. Call from a user action while visible.
    connect: (providerId) => aiCall('servicesConnect', { data: { providerId } }),
    // -> boolean: the host verifies and stores a key this page collected (host level 14, services >= 2).
    saveKeySupported: async () => { try { return (await aiCapabilities())?.services >= 2; } catch { return false; } },
    // Verifies the key with the provider and stores it encrypted. -> {providerId}. providerId 'custom:new' (or a
    // custom id) also takes url and name. Errors: empty_key, invalid_url, too_many, unknown_provider, or the provider’s
    // refusal (authentication, permission, network, timeout …).
    saveKey: (providerId, { key, url, name } = {}) => aiCall('servicesSaveKey', { data: { providerId, key: String(key ?? ''), url, name } }),
    setEnabled: (providerId, enabled) => aiCall('servicesSetEnabled', { data: { providerId, enabled } }),
    // models: array of model ids, or null for all models.
    setModels: (providerId, models) => aiCall('servicesSetModels', { data: { providerId, models } }),
    // Applies at once: the host shows no confirmation, so LingoMage asks the user first.
    setAllowPaid: (allow) => aiCall('servicesAllowPaid', { data: { allow } }),
    disconnect: (providerId) => aiCall('servicesDisconnect', { data: { providerId } }),
    // -> {models:[{id,name,reasoningLevels}]}: everything the provider offers, not only the chosen ones.
    models: (providerId) => aiCall('servicesModels', { data: { providerId } }),
  },
  // App² Settings → AI shown over this app, so the user connects a provider without leaving.
  // -> boolean: false in browsers (also with the development AI servers) and on older hosts.
  // -> boolean. True when ai.start accepts images (host answer, or the development mock); false on any failed probe.
  imagesSupported: async () => { try { return !AI && DEV?.mockAi ? true : !!AI && !!(await aiCapabilities())?.images; } catch { return false; } },
  settingsSupported: async () => !!settingsChannel || !!AI && !!(await aiCapabilities())?.settings?.includes?.('ai'),
  // -> true once the screen is shown. Call from a user action. Errors: unsupported, not_visible.
  openSettings: () => settingsChannel ? Promise.resolve(window.dispatchEvent(new Event('lingomage:services'))) : aiCall('openSettings'),
  // Cancels and releases the native request; subsequent result() may be not_found.
  cancel: async (id) => { const result = await aiCall('cancel', { requestId: id }); aiResults.delete(id); return result; },
  // Release terminal results only after durable save or handled failure. -> true
  acknowledge: async (id) => { const result = await aiCall('acknowledge', { requestId: id }); aiResults.delete(id); return result; },
};

// --- Preferences (Android SharedPreferences) ---

export function savePref(key, value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  if (N) return N.saveState(key, text);
  if (DEV) return devWrite('saveState', { key }, text);
  localStorage.setItem(key, text);
  return true;
}

// Note: the native loadState has no optional-argument support — both args are always required.
export function loadPref(key, fallback = '') {
  if (N) return N.loadState(key, fallback);
  if (DEV) return devRequest('loadState', { key, fallback });
  const value = localStorage.getItem(key);
  return value === null ? fallback : value;
}

export function removePref(key) {
  if (N) return N.removeState(key);
  if (DEV) return devWrite('removeState', { key });
  localStorage.removeItem(key);
  return true;
}

// --- Files (workspace directory) ---

export function readFile(name) {
  if (N) return N.readFile(name);
  if (DEV) return devRequest('readFile', { name });
  return localStorage.getItem(`file:${name}`) || '';
}

// Objects are saved as compact JSON: every save rewrites the whole file.
export function writeFile(name, content) {
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  if (N) return N.writeFile(name, text);
  if (DEV) return devWrite('writeFile', { name }, text);
  localStorage.setItem(`file:${name}`, text);
  return true;
}

// Same result as writeFile, as a Promise: App² 1.14+ writes in the background, in call order, and later synchronous
// file calls wait for it. The content is captured before this returns. Elsewhere it writes synchronously.
export async function writeFileAsync(name, content) {
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  return typeof N?.writeFileAsync === 'function' ? N.writeFileAsync(name, text) : writeFile(name, text);
}

// Binary write. Accepts a bare base64 payload or a full `data:...;base64,...` URL.
export function writeFileBase64(name, base64) {
  if (N) return N.writeFileBase64(name, base64);
  if (DEV) return devWrite('writeFileBase64', { name }, base64);
  localStorage.setItem(`file:${name}`, base64);
  return true;
}

export function deleteFile(name) {
  if (N) return N.deleteFile(name);
  if (DEV) return devWrite('deleteFile', { name });
  localStorage.removeItem(`file:${name}`);
  return true;
}

export function listFiles({ strict = false } = {}) {
  if (DEV) return JSON.parse(devRequest('listFiles'));
  if (N) {
    try {
      return JSON.parse(N.listFiles());
    } catch (err) {
      if (strict) throw err;
      console.error('[bridge] Could not parse listFiles():', err);
      return [];
    }
  }
  return Object.keys(localStorage)
    .filter((k) => k.startsWith('file:'))
    .map((k) => ({ name: k.slice(5), size: (localStorage.getItem(k) || '').length, lastModified: Date.now() }));
}

export function storageStats() {
  if (DEV) return JSON.parse(devRequest('storageStats'));
  if (N) {
    try {
      return JSON.parse(N.getStorageStats());
    } catch (err) {
      console.error('[bridge] Could not parse getStorageStats():', err);
    }
  }
  return { usableSpaceBytes: 0, totalSpaceBytes: 0, appFilesCount: 0, appFilesBytes: 0 };
}

// --- Notifications ---

export function hasNotificationPermission() {
  if (N) return N.hasNotificationPermission();
  return 'Notification' in window && Notification.permission === 'granted';
}

// Fire-and-forget: the Android dialog is async, so this returns before the user answers.
// Listen for the `app2:notifperm` event on window for the real outcome.
export function requestNotificationPermission() {
  if (N) return N.requestNotificationPermission();
  if ('Notification' in window) {
    Notification.requestPermission().then((result) => {
      window.dispatchEvent(new CustomEvent('app2:notifperm', { detail: { granted: result === 'granted' } }));
    });
  }
  return false;
}

// Opens LingoMage's Android notification settings: the way back once Android stops showing its prompt.
export function openNotificationSettings() {
  if (N && typeof N.openNotificationSettings === 'function') return N.openNotificationSettings() === true;
  return false;
}

export const canScheduleWhileClosed = !!(N && typeof N.scheduleNotification === 'function');

export function canScheduleExactly() {
  return !!(N && typeof N.canScheduleExactNotifications === 'function' && N.canScheduleExactNotifications());
}

// Hosts before level 17 schedule nothing without exact-alarm access; newer ones fall back to approximate delivery.
export function needsExactAlarmAccess() {
  return canScheduleWhileClosed && typeof N.canScheduleInexactNotifications !== 'function' && !canScheduleExactly();
}

export function requestExactNotificationPermission() {
  return !!(N && typeof N.requestExactNotificationPermission === 'function' && N.requestExactNotificationPermission());
}

export function scheduleNotification(id, atMillis, title, message) {
  if (!canScheduleWhileClosed) return false;
  return N.scheduleNotification(id, String(Math.round(atMillis)), title, message);
}

export function cancelScheduledNotification(id) {
  if (!canScheduleWhileClosed) return false;
  return N.cancelScheduledNotification(id);
}

export function notify(title, message) {
  if (N) return N.showNotification(title, message);
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body: message });
    return true;
  }
  console.log(`[notify] ${title}: ${message}`);
  return false;
}

// Updates. open() shows App²'s review; from host level 14 (status().review === true) LingoMage draws it itself.
const UPDATES = window.AppUpdates || null;
const updateRequests = new Map();
if (UPDATES) UPDATES.onmessage = event => {
  let result;
  try { result = JSON.parse(event.data); } catch { return; }
  const pending = updateRequests.get(result.id);
  if (!pending) return;
  clearTimeout(pending.timer);
  updateRequests.delete(result.id);
  if (result.error) {
    pending.reject(Object.assign(new Error(result.error.message || 'Update request failed.'), { code: result.error.code || 'failed' }));
  } else if (pending.action === 'open') pending.resolve(Boolean(result.opened));
  else pending.resolve(result.value ?? null);
};
// Network-paced commands (review, install) wait as long as GitHub and the download take.
function updateCommand(action, options, { timeout = 10000 } = {}) {
  if (!UPDATES) return Promise.reject(Object.assign(new Error('App updates require a supported App² host.'), { code: 'unsupported' }));
  const id = `update-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return new Promise((resolve, reject) => {
    const timer = timeout ? setTimeout(() => { updateRequests.delete(id); reject(Object.assign(new Error('Update request timed out.'), { code: 'timeout' })); }, timeout) : 0;
    updateRequests.set(id, { action, resolve, reject, timer });
    try { UPDATES.postMessage(JSON.stringify(options ? { id, action, options } : { id, action })); }
    catch (error) { clearTimeout(timer); updateRequests.delete(id); reject(error); }
  });
}
export const updates = {
  available: Boolean(UPDATES),
  // Hosts before level 12 do not answer status; resolve null at once instead of waiting for a timeout.
  status: () => (!UPDATES || !window.AppSettings) ? Promise.resolve(null) : updateCommand('status', null, { timeout: 5000 }),
  open: () => updateCommand('open'),
  // Level 14: hides App²'s update banner over LingoMage for this page load.
  drawUpdates: () => updateCommand('drawUpdates'),
  // -> {status:'up_to_date', version} | {status:'not_linked'} | {status:'available', token, version, …}; see App²'s
  // starter PACKAGING.md for every field.
  review: () => updateCommand('review', null, { timeout: 0 }),
  // 'app2:update-progress' events report {phase:'download'|'install', fraction}. The page reloads when the files are
  // replaced, usually before this resolves; the reloaded page reads result() once.
  install: token => updateCommand('install', { token: String(token) }, { timeout: 0 }),
  result: () => updateCommand('result'),
  hostReview: () => updateCommand('hostReview', null, { timeout: 0 }),
  installHost: () => updateCommand('installHost', null, { timeout: 0 }),
  setAutoCheck: enabled => updateCommand('setAutoCheck', { enabled: Boolean(enabled) }),
};

// Native speech; the requested language is supplied by the workspace.
const SPEECH = window.AppSpeech || null;
const speechRequests = new Map();
if (SPEECH) SPEECH.onmessage = event => {
  let message;
  try { message = JSON.parse(event.data); } catch { return; }
  const pending = speechRequests.get(message.id);
  if (!pending) return;
  speechRequests.delete(message.id);
  if (pending.timer) clearTimeout(pending.timer);
  if (message.error) {
    const error = new Error(message.error.message);
    error.code = message.error.code;
    pending.reject(error);
  } else pending.resolve(message.value);
};
function speechCommand(action, options) {
  if (!SPEECH) return Promise.reject(Object.assign(new Error('Speech requires a supported App² host.'), { code: 'unavailable' }));
  const id = `speech-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return new Promise((resolve, reject) => {
    const timer = action === 'speak' ? null : setTimeout(() => {
      speechRequests.delete(id);
      reject(Object.assign(new Error('Speech command timed out.'), { code: 'timeout' }));
    }, 15000);
    speechRequests.set(id, { resolve, reject, timer });
    try { SPEECH.postMessage(JSON.stringify({ id, action, options })); }
    catch (error) { if (timer) clearTimeout(timer); speechRequests.delete(id); reject(error); }
  });
}
export const speech = {
  available: Boolean(SPEECH),
  voices: () => speechCommand('voices'),
  capabilities: () => speechCommand('capabilities'),
  speak: options => speechCommand('speak', options),
  stop: () => speechCommand('stop')
};

// Hides Android's floating text-selection menu for this page load. Selection handles and
// selection events keep working, so the app must provide its own actions (Copy included).
export const selectionMenu = {
  available: Boolean(N && typeof N.setSelectionMenuSuppressed === 'function'),
  setSuppressed(suppressed) {
    try { return selectionMenu.available && N.setSelectionMenuSuppressed(Boolean(suppressed)) === true; }
    catch { return false; }
  }
};

// The clipboard's plain text, for a paste button. App² WebViews refuse navigator.clipboard.readText(),
// so ask the host (level 15+) and use the browser API elsewhere. Call from a user action. Resolves
// the text ('' when there is none); rejects with code `unavailable` or `too_large`.
export const clipboard = {
  // False where a paste button could do nothing: an older App² for Android, or no clipboard API.
  get available() {
    if (typeof N?.readClipboardText === 'function') return true;
    return Boolean(navigator.clipboard?.readText) && !(N && /Android/.test(navigator.userAgent));
  },
  async readText() {
    const failure = code => Object.assign(new Error('Could not read the clipboard.'), {code});
    if (typeof N?.readClipboardText === 'function') {
      const reply = JSON.parse(N.readClipboardText());
      if (reply.error) throw failure(reply.error);
      return reply.text;
    }
    if (!navigator.clipboard?.readText) throw failure('unavailable');
    try { return await navigator.clipboard.readText(); }
    catch { throw failure('unavailable'); }
  }
};

// On-device text recognition (system OCR). Optional: App² on Android does not provide it.
const TEXT_RECOGNITION = window.AppTextRecognition || null;
const textRecognitionRequests = new Map();
if (TEXT_RECOGNITION) TEXT_RECOGNITION.onmessage = event => {
  let message;
  try { message = JSON.parse(event.data); } catch { return; }
  const pending = textRecognitionRequests.get(message.id);
  if (!pending) return;
  textRecognitionRequests.delete(message.id);
  clearTimeout(pending.timer);
  if (message.error) {
    const error = new Error(message.error.message);
    error.code = message.error.code;
    pending.reject(error);
  } else pending.resolve(message.value);
};
function textRecognitionCommand(action, options) {
  if (!TEXT_RECOGNITION) return Promise.reject(Object.assign(new Error('Text recognition is not available on this device.'), {code: 'unavailable'}));
  const id = `text-recognition-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      textRecognitionRequests.delete(id);
      reject(Object.assign(new Error('Text recognition timed out.'), {code: 'timeout'}));
    }, 60000);
    textRecognitionRequests.set(id, {resolve, reject, timer});
    try { TEXT_RECOGNITION.postMessage(JSON.stringify({id, action, options})); }
    catch (error) { clearTimeout(timer); textRecognitionRequests.delete(id); reject(error); }
  });
}
export const textRecognition = {
  availability: () => TEXT_RECOGNITION ? textRecognitionCommand('availability') : Promise.resolve({available: false}),
  recognize: options => textRecognitionCommand('recognize', options)
};

// Opens the device translation handler; no translated result is returned.
const TRANSLATION = window.AppTranslation || null;
const translationRequests = new Map();
if (TRANSLATION) TRANSLATION.onmessage = event => {
  let message;
  try { message = JSON.parse(event.data); } catch { return; }
  const pending = translationRequests.get(message.id);
  if (!pending) return;
  translationRequests.delete(message.id);
  clearTimeout(pending.timer);
  if (message.error) {
    const error = new Error(message.error.message);
    error.code = message.error.code;
    pending.reject(error);
  } else pending.resolve(message.value);
};
function translationCommand(action, options) {
  if (!TRANSLATION) return Promise.reject(Object.assign(new Error('Translation requires a supported App² host.'), {code: 'unavailable'}));
  const id = `translation-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      translationRequests.delete(id);
      reject(Object.assign(new Error('Translation command timed out.'), {code: 'timeout'}));
    }, 15000);
    translationRequests.set(id, {resolve, reject, timer});
    try { TRANSLATION.postMessage(JSON.stringify({id, action, options})); }
    catch (error) { clearTimeout(timer); translationRequests.delete(id); reject(error); }
  });
}
export const translation = {
  availability: () => TRANSLATION ? translationCommand('availability') : Promise.resolve({available: false}),
  open: options => translationCommand('open', options)
};

// Native Sharesheet: resolution means launched, not completed.
const SHARE = window.AppShare || null;
const shareRequests = new Map();
if (SHARE) SHARE.onmessage = event => {
  let message;
  try { message = JSON.parse(event.data); } catch { return; }
  const pending = shareRequests.get(message.id);
  if (!pending) return;
  shareRequests.delete(message.id);
  clearTimeout(pending.timer);
  if (message.error) {
    const error = new Error(message.error.message);
    error.code = message.error.code;
    pending.reject(error);
  } else pending.resolve(message.value);
};
function shareCommand(action, options) {
  if (!SHARE) return Promise.reject(Object.assign(new Error('Share requires a supported App² host.'), {code: 'unavailable'}));
  const id = `share-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      shareRequests.delete(id);
      reject(Object.assign(new Error('Share command timed out.'), {code: 'timeout'}));
    }, 15000);
    shareRequests.set(id, {resolve, reject, timer});
    try { SHARE.postMessage(JSON.stringify({id, action, options})); }
    catch (error) { clearTimeout(timer); shareRequests.delete(id); reject(error); }
  });
}
export const share = {
  available: !!SHARE,
  text: options => shareCommand('text', options),
  file: options => shareCommand('file', options)
};

// Save as (AppSave): Android's create-document picker. Resolves {saved:true, name} only after the destination was
// written, or {saved:false, cancelled:true}. No wrapper timeout: the picker is user-paced and a timer could report a
// failure for a save that then succeeds. After a page reload the outcome of an earlier call is unknown.
const SAVE = window.AppSave || null;
const saveRequests = new Map();
if (SAVE) SAVE.onmessage = event => {
  let message;
  try { message = JSON.parse(event.data); } catch { return; }
  const pending = saveRequests.get(message && message.id);
  if (!pending) return;
  saveRequests.delete(message.id);
  if (message.error) pending.reject(Object.assign(new Error(message.error.message), {code: message.error.code}));
  else pending.resolve(message.value);
};
function saveCommand(action, options) {
  if (!SAVE) return Promise.reject(Object.assign(new Error('Save requires a supported App² host.'), {code: 'unavailable'}));
  const id = `save-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return new Promise((resolve, reject) => {
    saveRequests.set(id, {resolve, reject});
    try { SAVE.postMessage(JSON.stringify({id, action, options})); }
    catch (error) { saveRequests.delete(id); reject(error); }
  });
}
export const save = {
  available: !!SAVE,
  text: options => saveCommand('text', options)
};
