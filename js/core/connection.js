// Connection state. navigator.onLine is only a hint (a service on the local network answers without internet), so no
// request is ever blocked on it: it is attempted and its failure is classified.
export const offline = () => globalThis.navigator?.onLine === false;
export const connectionError = error => error?.code === 'network' || (offline() && ['timeout', 'service', 'models'].includes(error?.code));
// Whether the chosen model can be asked. A list that could not load does not rule it out: the request is attempted.
export const modelUsable = (state, id) => state.models.some(item => item.id === id) || Boolean(id && state.modelsUnloaded && !state.models.length);
// Calls changed(online) each time the state flips, also noticed on return to the page, and on
// every `online` event, since a host can send it without ever having sent `offline`. Returns an unsubscribe.
export function onConnectionChange(changed) {
  const win = globalThis.window, doc = globalThis.document;
  if (!win?.addEventListener) return () => {};
  let was = offline();
  const check = event => { const now = offline(); if (now !== was || event?.type === 'online') { was = now; changed(!now); } };
  const events = [[win, 'online'], [win, 'offline'], [doc, 'visibilitychange']];
  for (const [target, name] of events) target?.addEventListener?.(name, check);
  return () => { for (const [target, name] of events) target?.removeEventListener?.(name, check); };
}
// Text that follows the connection for as long as its node stays on the page.
export function bindConnectionText(node, text) {
  node.textContent = text();
  const stop = onConnectionChange(() => { if (node.isConnected) node.textContent = text(); else stop(); });
}
