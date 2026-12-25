// Test stand-in for js/bridge.js, loaded by factory-harness.mjs in place of the real bridge so production
// modules can be imported in Node. Every export is a mutable object or a function that tests may replace
// through `bridge` (for example `bridge.ai.providers = async () => …`); nothing touches a host or the network.
const files = new Map();
export const bridge = {
  ai: { available: true, developmentLive: false, developmentMock: false,
    providers: async () => ({ providers: [] }), models: async () => ({ models: [] }),
    imagesSupported: async () => false,
    start: async () => { throw new Error('ai.start is not stubbed'); }, wait: async () => '', acknowledge: async () => {}, cancel: async () => {} },
  speech: { available: false, speak: async () => ({ status: 'completed' }), stop: async () => {} },
  translation: { available: false, open: async () => ({ launched: true }), availability: async () => ({ available: false }) },
  textRecognition: { availability: async () => ({ available: false }), recognize: async () => { throw new Error('textRecognition.recognize is not stubbed'); } },
  selectionMenu: { available: false, set() {} },
  clipboard: { available: true, readText: async () => '' },
  share: { available: false, text: async () => ({ launched: true }), file: async () => ({ launched: true }) },
  save: { available: false, text: async () => ({ saved: true }) },
  updates: { available: false, status: async () => null, open: async () => false },
  notify: () => false,
  hasNotificationPermission: () => false,
  requestNotificationPermission: async () => false,
  openNotificationSettings: () => false,
  files
};
export const isNative = false;
export const dataBackup = null, permissions = null;
export const ai = bridge.ai, speech = bridge.speech, translation = bridge.translation, textRecognition = bridge.textRecognition;
export const clipboard = bridge.clipboard, selectionMenu = bridge.selectionMenu, share = bridge.share, save = bridge.save, updates = bridge.updates;
export function readFile(path) { return files.get(path) ?? ''; }
export function writeFile(path, text) { files.set(path, String(text)); return true; }
export async function writeFileAsync(path, text) { return writeFile(path, text); }
export function deleteFile(path) { return files.delete(path); }
export function listFiles() { return [...files.keys()].map(name => ({ name, size: files.get(name).length, lastModified: 0 })); }
export function notify(...args) { return bridge.notify(...args); }
export function hasNotificationPermission(...args) { return bridge.hasNotificationPermission(...args); }
export async function requestNotificationPermission(...args) { return bridge.requestNotificationPermission(...args); }
export function openNotificationSettings(...args) { return bridge.openNotificationSettings(...args); }

// Scheduling is off unless a test switches it on before loading the module under test.
export const canScheduleWhileClosed = globalThis.fakeCanSchedule === true;
export function canScheduleExactly() { return bridge.canScheduleExactly?.() ?? true; }
export function needsExactAlarmAccess() { return bridge.needsExactAlarmAccess?.() ?? false; }
export function requestExactNotificationPermission() { return bridge.requestExactNotificationPermission?.() ?? true; }
export function scheduleNotification(...args) { return bridge.scheduleNotification?.(...args) ?? true; }
export function cancelScheduledNotification(...args) { return bridge.cancelScheduledNotification?.(...args) ?? true; }
