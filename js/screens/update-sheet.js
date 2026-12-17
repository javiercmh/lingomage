// Settings → App updates. LingoMage draws the review, the progress and the outcome; App² only checks the source,
// downloads, keeps a recovery copy and replaces the files (bridge.js updates, host level 14, status().review).
// App²'s own update is reviewed here too; Android's installer confirms it. Older hosts keep App²'s screen.
import { t } from '../core/i18n.js';

const UPDATE_MARK = 'lingomage:update-pending';

function failureMessage(code, step) {
  switch (code) {
    case 'offline': return t('Couldn’t reach the update server. Check your connection.');
    case 'rate_limited': return t('GitHub is limiting update checks right now. Try again later.');
    case 'repository_not_found': case 'branch_not_found': return t('The update source can’t be found anymore.');
    case 'not_linked': return t('This copy isn’t linked to a source, so it can’t check for updates.');
    case 'needs_host': return t('This update needs a newer App². Update App² first.');
    case 'ai_active': return t('Wait until the AI request in progress finishes, then try again.');
    case 'busy': return t('Another update or restore is running. Try again in a moment.');
    case 'changed': case 'expired': return t('The update changed since you checked. Check again.');
    case 'download_failed': return t('The download failed. Try again.');
    case 'no_installer': return t('Android’s installer couldn’t be opened.');
    case 'no_package': return t('This App² release has nothing to install.');
    default: return step === 'install' ? t('The update couldn’t be installed. LingoMage kept the version you have.') : t('Couldn’t check for updates. Try again.');
  }
}
const versionLabel = version => {
  const clean = String(version || '').trim();
  return /^[0-9]/.test(clean) ? `v${clean}` : clean;
};

export function createUpdateSheet({ updates, toast, blockedReason, storage = globalThis.sessionStorage, onDone }) {
  let root = null, body = null, busy = false, review = null, hostInfo = null;

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  function build() {
    root = el('dialog', 'dialog share-sheet service-sheet update-sheet');
    root.id = 'update-dialog';
    root.setAttribute('aria-labelledby', 'update-title');
    const panel = el('article', 'dialog-panel');
    const head = el('div', 'dialog-head');
    const headText = el('div', 'share-head-text');
    const heading = el('h2', '', t('App updates'));
    heading.id = 'update-title';
    headText.append(heading);
    const close = el('button', 'round-btn', '×');
    close.type = 'button';
    close.setAttribute('aria-label', t('Close'));
    close.addEventListener('click', () => { if (!busy) root.close(); });
    head.append(headText, close);
    body = el('div', 'service-sheet-body update-sheet-body');
    body.setAttribute('aria-live', 'polite');
    panel.append(head, body);
    root.append(panel);
    root.addEventListener('click', event => { if (event.target === root && !busy) root.close(); });
    root.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
    root.addEventListener('close', () => onDone?.());
    document.body.append(root);
  }
  const setBusy = value => {
    busy = value;
    root.setAttribute('aria-busy', String(value));
    root.querySelectorAll('.update-sheet-body button, .round-btn').forEach(button => { button.disabled = value; });
  };
  function status(text) {
    const line = el('p', 'update-checking', text);
    line.prepend(el('span', 'update-spinner'));
    return line;
  }
  function errorLine(message) {
    const line = el('p', 'form-error', message);
    line.setAttribute('role', 'alert');
    return line;
  }
  function card(title, detail, badge) {
    const box = el('div', 'update-card');
    const text = el('div', 'update-card-text');
    text.append(el('b', '', title));
    if (detail) text.append(el('small', 'helper', detail));
    box.append(text);
    if (badge) box.append(el('span', 'update-badge', badge));
    return box;
  }
  function notesList(entries) {
    const list = el('ul', 'update-notes');
    for (const text of entries) list.append(el('li', '', text));
    return list;
  }
  function warning(text, extra = []) {
    const box = el('div', 'update-warning');
    box.setAttribute('role', 'note');
    box.append(el('p', '', text), ...extra);
    return box;
  }
  function progressView(label) {
    const wrap = el('div', 'update-progress');
    const text = el('p', 'helper', label);
    const track = el('div', 'update-progress-track');
    const bar = el('span', 'update-progress-bar');
    track.append(bar);
    wrap.append(text, track);
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
    return {
      wrap,
      set(phase, fraction, prefix) {
        const known = typeof fraction === 'number' && phase === 'download';
        const percent = known ? Math.round(Math.max(0, Math.min(1, fraction)) * 100) : null;
        text.textContent = phase === 'install' ? t('Installing…') : percent == null ? prefix : `${prefix} ${percent}%`;
        wrap.classList.toggle('is-indeterminate', percent == null);
        bar.style.width = percent == null ? '' : `${percent}%`;
        if (percent == null) track.removeAttribute('aria-valuenow'); else track.setAttribute('aria-valuenow', String(percent));
      },
    };
  }

  function directionBadge(direction) {
    return { newer: t('Update'), same: t('Same version'), older: t('Older version'), new: t('First install'), unknown: t('Different version') }[direction] || '';
  }
  function renderAvailable() {
    const nodes = [];
    const installed = review.installedVersion ? t('Installed: {version}', { version: versionLabel(review.installedVersion) }) : '';
    nodes.push(card(`LingoMage ${versionLabel(review.version)}`, installed, directionBadge(review.direction)));
    const identity = review.identityChange;
    if (identity) {
      const lines = [];
      if (identity.publisherFrom || identity.publisherTo) lines.push(el('small', 'helper', t('App ID: {from} → {to}', { from: identity.publisherFrom || '–', to: identity.publisherTo || '–' })));
      if (identity.sourceFrom || identity.sourceTo) lines.push(el('small', 'helper', t('Source: {from} → {to}', { from: identity.sourceFrom || '–', to: identity.sourceTo || '–' })));
      nodes.push(warning(t('This update comes from a different publisher or source than the copy you have. Install it only if you trust it.'), lines));
    }
    if (review.goesBack) nodes.push(warning(t('This is older than the version you have. Your stories stay, but newer features may disappear.')));
    if (review.editedFiles?.length) {
      nodes.push(warning(t('Files you changed yourself are replaced:'), [el('small', 'helper update-files', review.editedFiles.join(', '))]));
    }
    const notes = review.releaseNotes || [];
    if (notes.length) {
      nodes.push(el('h3', 'settings-section-label', t('What’s new')));
      for (const entry of notes) {
        if (notes.length > 1) nodes.push(el('p', 'update-notes-version', versionLabel(entry.version)));
        nodes.push(notesList(entry.lines || []));
      }
    } else if (review.commits?.subjects?.length) {
      nodes.push(el('h3', 'settings-section-label', t('Recent changes')));
      nodes.push(notesList(review.commits.subjects));
    }
    const files = review.files || {};
    const count = (files.added?.length || 0) + (files.changed?.length || 0) + (files.removed?.length || 0);
    const source = review.source || {};
    const sourceText = [source.owner && source.repository ? `${source.owner}/${source.repository}` : '', source.branch].filter(Boolean).join(' · ');
    const facts = el('p', 'helper update-facts');
    facts.textContent = [sourceText && t('From {source}', { source: sourceText }), count ? t('Changed files: {count}', { count }) : ''].filter(Boolean).join(' · ');
    nodes.push(facts);
    nodes.push(el('p', 'helper update-facts', t('The version you have stays in version history, so you can go back.')));
    const error = errorLine('');
    error.hidden = true;
    const actions = el('div', 'service-sheet-actions');
    const install = el('button', 'primary-btn', review.goesBack || identity ? t('Install anyway') : t('Install update'));
    install.type = 'button';
    install.addEventListener('click', () => installApp(actions, error));
    actions.append(install);
    nodes.push(error, actions);
    return nodes;
  }
  function renderHost() {
    if (!hostInfo?.available) return [];
    const nodes = [el('h3', 'settings-section-label update-host-label', 'App²')];
    const version = hostInfo.devBuild ? `${hostInfo.version} (${hostInfo.devBuild})` : versionLabel(hostInfo.version);
    nodes.push(card(`${hostInfo.name || 'App²'} ${version}`, t('Installed: {version}', { version: versionLabel(hostInfo.installed) }), t('Update')));
    const headed = [];
    for (const line of hostInfo.notes || []) {
      if (line.heading) headed.push(el('p', 'update-notes-version', line.text));
      else {
        const last = headed.at(-1);
        const list = last?.tagName === 'UL' ? last : headed[headed.push(el('ul', 'update-notes')) - 1];
        list.append(el('li', '', line.text));
      }
    }
    nodes.push(...headed);
    nodes.push(el('p', 'helper update-facts', t('Android asks you to confirm the installation.')));
    const error = errorLine('');
    error.hidden = true;
    const actions = el('div', 'service-sheet-actions');
    const install = el('button', 'secondary-btn', t(hostInfo.name ? 'Update' : 'Update App²'));
    install.type = 'button';
    install.addEventListener('click', () => installHost(actions, error));
    actions.append(install);
    nodes.push(error, actions);
    return nodes;
  }
  function render(nodes) { body.replaceChildren(...nodes); }

  async function check() {
    render([status(t('Checking for updates…'))]);
    setBusy(true);
    let appNodes = [], failure = null;
    const host = updates.hostReview().then(value => { hostInfo = value; }, () => { hostInfo = null; });
    try {
      review = await updates.review();
    } catch (e) { failure = e; review = null; }
    await host;
    setBusy(false);
    const notLinked = failure?.code === 'not_linked' || review?.status === 'not_linked';
    if (notLinked) appNodes = [card('LingoMage', failureMessage('not_linked'))];
    else if (failure) appNodes = [errorLine(failureMessage(failure.code, 'check'))];
    else if (review?.status === 'available') appNodes = renderAvailable();
    else appNodes = [card(t('LingoMage is up to date'), review?.version ? t('Version {version}', { version: versionLabel(review.version) }) : '')];
    const nodes = [...appNodes, ...renderHost()];
    if (!notLinked && (failure || review?.status !== 'available')) {
      const again = el('button', 'secondary-btn update-again', t('Check again'));
      again.type = 'button';
      again.addEventListener('click', check);
      nodes.push(again);
    }
    render(nodes);
  }

  function withProgress(actions, label, run) {
    const progress = progressView(label);
    progress.set('download', null, label);
    actions.replaceWith(progress.wrap);
    const onProgress = event => progress.set(event.detail?.phase, event.detail?.fraction, label);
    window.addEventListener('app2:update-progress', onProgress);
    return run().finally(() => window.removeEventListener('app2:update-progress', onProgress)).catch(error => {
      progress.wrap.replaceWith(actions);
      throw error;
    });
  }
  async function installApp(actions, error) {
    if (busy) return;
    if (blockedReason?.()) { error.textContent = t('Wait until your changes are saved, then try again.'); error.hidden = false; return; }
    error.hidden = true;
    setBusy(true);
    // App² reloads the page once the files are replaced; the next load reports the outcome.
    try { storage?.setItem(UPDATE_MARK, '1'); } catch { /* reported without the mark: nothing shown */ }
    try {
      const result = await withProgress(actions, t('Downloading…'), () => updates.install(review.token));
      if (result?.updated) { root.close(); toast(t('LingoMage updated to {version}', { version: versionLabel(result.version) })); }
    } catch (failure) {
      try { storage?.removeItem(UPDATE_MARK); } catch { /* ignore */ }
      error.textContent = failureMessage(failure?.code, 'install');
      error.hidden = false;
    } finally { setBusy(false); }
  }
  async function installHost(actions, error) {
    if (busy) return;
    error.hidden = true;
    setBusy(true);
    try {
      await withProgress(actions, t('Downloading App²…'), () => updates.installHost());
      root.close();
    } catch (failure) {
      error.textContent = failureMessage(failure?.code, 'install');
      error.hidden = false;
    } finally { setBusy(false); }
  }

  return {
    open() {
      if (!root) build();
      if (!root.open) root.showModal();
      check();
    },
    // After the reload: the outcome of an install this page started, once.
    async reportInstall() {
      let marked = false;
      try { marked = storage?.getItem(UPDATE_MARK) === '1'; storage?.removeItem(UPDATE_MARK); } catch { /* none */ }
      if (!marked) return;
      try {
        const result = await updates.result();
        if (result?.updated) toast(t('LingoMage updated to {version}', { version: versionLabel(result.version) }));
        else if (result?.error) toast(failureMessage(result.error.code, 'install'), { error: true });
      } catch { /* nothing to report */ }
    },
  };
}
