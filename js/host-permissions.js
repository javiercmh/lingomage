// Permissions LingoMage asks for itself (App² host level 14, status().selfPermissions). The first set() takes
// consent over from App², which then shows no prompts for LingoMage: AI requests without the AI permission fail
// with code 'permission', and notifications stay off until LingoMage turns them on.
export function createHostPermissions({ permissions }) {
  let active = false;
  let current = null;
  const listeners = new Set();
  const publish = value => { current = value; listeners.forEach(listener => listener(value)); return value; };
  return {
    get active() { return active; },
    get state() { return current; },
    onChange(listener) { listeners.add(listener); },
    // Call with the host's settings status; safe to repeat.
    async init(status) {
      if (!permissions || status?.selfPermissions !== true) return false;
      const state = await permissions.state();
      // Re-saving the current answer claims consent without changing it.
      publish(await permissions.set('ai', state.ai === true));
      active = true;
      return true;
    },
    async refresh() { return active ? publish(await permissions.state()) : null; },
    // -> true when LingoMage set it; false where App² still asks itself (older hosts).
    async set(capability, allowed) {
      if (!active) return false;
      publish(await permissions.set(capability, allowed));
      return true;
    },
    allowed(capability) { return !active || current?.[capability] === true; },
  };
}
