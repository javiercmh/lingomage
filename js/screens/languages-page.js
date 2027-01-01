// Settings → My languages, also opened from Profile, Reading insights and Create. Back returns to whichever screen opened it, at the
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
    // The link can be gone by now: it may depend on which languages are enabled.
    const target = trigger.getClientRects().length ? trigger : $(view === 'insights' ? 'insights-title' : 'create-languages-manage');
    target.focus({ preventScroll: true });
    return true;
  }
  return { openLanguages, returnToOrigin, originView: () => origin?.view, forgetOrigin: () => { origin = null; } };
}
