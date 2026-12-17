// Settings → Backup & restore. LingoMage draws the sheet, its confirmation and all feedback; App² only runs the
// Android file pickers and reads or writes the data files (bridge.js dataBackup, host level 14). Hosts without
// it keep App²'s own backup screen (see openFallback).
import { t } from '../core/i18n.js';

const RESTORE_MARK = 'lingomage:restore-pending';

// The host's failure codes (App² starter PACKAGING.md); anything else gets the generic message of the step.
function failureMessage(code, step) {
  switch (code) {
    case 'busy': return t('Another backup step is still running. Try again in a moment.');
    case 'ai_active': return t('Wait until the AI request in progress finishes, then try again.');
    case 'too_large': return t('This file is too large to be a LingoMage backup.');
    case 'invalid_file': case 'unsupported_format': return t('This file isn’t a LingoMage backup.');
    case 'wrong_app': return t('This backup is from a different app.');
    case 'empty': return t('This backup has no data to restore.');
    case 'expired': return t('Choose the backup file again.');
    default: return step === 'export' ? t('Couldn’t export the data. Check the free space and try again.') : t('Couldn’t restore the data. Try again.');
  }
}

export function createBackupSheet({ $, dataBackup, toast, blockedReason, openFallback, storage = globalThis.sessionStorage }) {
  const sheet = $('backup-dialog'), confirm = $('backup-replace-dialog');
  const error = $('backup-error'), confirmError = $('backup-replace-error');
  let bridged = false, busy = false, token = '';

  const showError = (element, message) => { element.textContent = message; element.hidden = !message; };
  function setBusy(value) {
    busy = value;
    for (const id of ['backup-export', 'backup-restore', 'backup-replace-confirm']) $(id).disabled = value;
    sheet.setAttribute('aria-busy', String(value));
  }
  function open() {
    if (!bridged || !dataBackup) { openFallback(); return; }
    showError(error, ''); setBusy(false);
    sheet.showModal?.();
  }
  async function exportData() {
    if (busy) return;
    showError(error, ''); setBusy(true);
    try {
      const result = await dataBackup.exportData();
      if (result?.saved) { sheet.close(); toast(result.name ? t('Data saved to {name}', { name: result.name }) : t('Data exported')); }
    } catch (failure) { showError(error, failureMessage(failure?.code, 'export')); }
    finally { setBusy(false); }
  }
  async function chooseRestore() {
    if (busy) return;
    const reason = blockedReason();
    showError(error, reason ? t('Wait until your changes are saved, then try again.') : '');
    if (reason) return;
    setBusy(true);
    try {
      const result = await dataBackup.chooseRestore();
      if (!result?.token) return;
      token = result.token;
      showError(confirmError, '');
      confirm.showModal?.();
    } catch (failure) { showError(error, failureMessage(failure?.code, 'restore')); }
    finally { setBusy(false); }
  }
  async function applyRestore() {
    if (busy || !token) return;
    setBusy(true); showError(confirmError, '');
    // App² reloads the page once the files are replaced (or the attempt failed); the next load reports it.
    try { storage?.setItem(RESTORE_MARK, '1'); } catch { /* reported without the mark: nothing shown */ }
    try {
      const result = await dataBackup.applyRestore(token);
      if (result?.restored) toast(t('Data restored'));
    } catch (failure) {
      try { storage?.removeItem(RESTORE_MARK); } catch { /* ignore */ }
      token = '';
      showError(confirmError, failureMessage(failure?.code, 'restore'));
      setBusy(false);
    }
  }
  // After the reload: the outcome of a restore this page started, once.
  async function reportRestore() {
    let marked = false;
    try { marked = storage?.getItem(RESTORE_MARK) === '1'; storage?.removeItem(RESTORE_MARK); } catch { /* none */ }
    if (!marked || !dataBackup) return;
    try {
      const result = await dataBackup.restoreResult();
      if (result?.restored) toast(t('Data restored'));
    } catch (failure) { toast(failureMessage(failure?.code, 'restore'), { error: true }); }
  }

  $('backup-export').addEventListener('click', exportData);
  $('backup-restore').addEventListener('click', chooseRestore);
  $('backup-close').addEventListener('click', () => { if (!busy) sheet.close(); });
  $('backup-replace-cancel').addEventListener('click', () => { if (!busy) { token = ''; confirm.close(); } });
  $('backup-replace-confirm').addEventListener('click', applyRestore);
  sheet.addEventListener('click', event => { if (event.target === sheet && !busy) sheet.close(); });
  sheet.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  confirm.addEventListener('cancel', event => { if (busy) event.preventDefault(); else token = ''; });

  return {
    open,
    reportRestore,
    // From the host status: true when App² offers the bridged calls (level 14), otherwise its own screen opens.
    setBridged: value => { bridged = Boolean(value) && Boolean(dataBackup); },
  };
}
