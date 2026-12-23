// Settings → My languages, also opened from Profile and Create. Back returns to whichever screen opened it, at the
// same scroll position; opened from the Settings overview it behaves like any other Settings page.
export function createLanguagesPage({ $, setView, showSettingsPage }) {
  let origin = null;
  function openLanguages(view, trigger) {
    origin = { view, trigger, scrollY: window.scrollY };
    setView('settings');
    showSettingsPage('languages');
  }
  // True when it went back to the screen that opened the page.
  function returnToOrigin() {
    if (!origin) return false;
    const { view, trigger, scrollY } = origin;
    showSettingsPage('overview');
    setView(view);
    window.scrollTo(0, scrollY);
    // A Create link can be gone by now (it depends on how many languages are enabled).
    const target = trigger.getClientRects().length ? trigger : $('create-settings-summary-row');
    target.focus({ preventScroll: true });
    return true;
  }
  return { openLanguages, returnToOrigin, originView: () => origin?.view, forgetOrigin: () => { origin = null; } };
}
