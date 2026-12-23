// Android Back outside the reader. App² sends Back through the page's history and closes the app when no entry is left,
// so while anything that Back should close is open, one extra history entry (the guard) is kept: Back removes it, the
// topmost layer closes or steps back, and a new guard is added if another layer is still open. The reader has its own
// entry (js/reader/reader-view.js) and takes over a guard when it opens from a sheet.
export function createBackNavigation({ isOpen, closeTop, readerOpen, currentView }) {
  // The app restores positions itself; the browser's restoring would undo them after history.back().
  history.scrollRestoration = 'manual';
  let guarded = Boolean(history.state?.lingomageGuard) && !readerOpen(), removing = null, scheduled = false;
  function sync() {
    if (removing || readerOpen()) return;
    if (isOpen() && !guarded) { guarded = true; history.pushState({ ...history.state, lingomageGuard: true }, ''); }
    else if (!isOpen() && guarded) { guarded = false; removing = setTimeout(removed, 1000); history.back(); }
  }
  function removed() { clearTimeout(removing); removing = null; sync(); }
  // Waits for the current task, so a sheet that closes to open the reader never goes back in between.
  function schedule() { if (!scheduled) { scheduled = true; setTimeout(() => { scheduled = false; sync(); }, 0); } }
  window.addEventListener('popstate', () => {
    if (removing) { history.replaceState({ ...history.state, lingomageView: currentView() }, ''); removed(); return; }
    if (!guarded) return;
    guarded = false;
    history.replaceState({ ...history.state, lingomageView: currentView() }, '');
    closeTop(); sync();
  });
  return {
    schedule, sync,
    // The reader reuses the guard as its own entry.
    adopt() { const had = guarded; guarded = false; return had; }
  };
}

// Back on a dialog does what Escape does: its cancel handler may step back or refuse instead of closing.
export function cancelDialog(dialog) {
  if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
}
