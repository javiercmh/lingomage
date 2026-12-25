// App updates: a bottom sheet laid out like App²'s standalone update sheet (both updates as checked rows and one
// Update button) and the banner that announces them. LingoMage draws them; App² only checks the source, downloads,
// keeps a recovery copy and replaces the files (bridge.js updates, host level 14, status().review).
// Android's installer confirms the app's own update. Older hosts keep App²'s screen.
import { t, tn } from '../core/i18n.js';

// What an install still owes: '1' (report the files), 'both' (report, then the app) or 'app' (the app). It is in
// localStorage because installing the app restarts it.
const UPDATE_MARK = 'lingomage:update-pending';
const UPDATE_TARGET = 'lingomage:update-target';
const UPDATE_TRIES = 'lingomage:update-tries';
// Files that need a newer App² wait here: installing it restarts the app, which forgets sessionStorage.
const AFTER_APP = 'lingomage:update-after-app';
const DISMISSED = 'lingomage:update-dismissed';
const REFRESH_ICON = 'M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7';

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
const versionLabel = version => String(version || '').trim();
const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const button = (className, text, onClick) => {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
};

export function createUpdateSheet({ updates, toast, blockedReason, storage = globalThis.localStorage, lasting = globalThis.localStorage, reload = () => globalThis.location.reload(), onOpen, onDone }) {
  let root = null, body = null, stateLine = null, metaLine = null, refresh = null;
  let busy = false, review = null, hostInfo = null, hostFailure = null, installed = '', checkedNow = false, autoCheck;
  let filesNeedApp = false;
  let content = null, app = null, footer = null;
  const el = element;

  const mark = value => {
    try {
      if (value) storage?.setItem(UPDATE_MARK, value);
      else { storage?.removeItem(UPDATE_MARK); storage?.removeItem(UPDATE_TRIES); }
    } catch { /* without the mark nothing is reported or resumed */ }
  };
  const read = key => { try { return storage?.getItem(key) ?? null; } catch { return null; } };
  const write = (key, value) => {
    try { if (value === null) storage?.removeItem(key); else storage?.setItem(key, value); } catch { /* as above */ }
  };
  const waitForApp = on => {
    try { if (on) lasting?.setItem(AFTER_APP, '1'); else lasting?.removeItem(AFTER_APP); }
    catch { /* without it the files are offered by the next check instead */ }
  };
  function icon(path) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    shape.setAttribute('d', path);
    svg.append(shape);
    return svg;
  }
  function build() {
    root = el('dialog', 'dialog share-sheet update-sheet');
    root.id = 'update-dialog';
    root.setAttribute('aria-labelledby', 'update-title');
    const panel = el('article', 'dialog-panel');
    const grip = el('span', 'update-grip');
    grip.setAttribute('aria-hidden', 'true');
    const head = el('div', 'update-head');
    const logo = el('img', 'update-app-icon');
    logo.src = 'icon.png';
    logo.alt = '';
    const headText = el('div', 'update-head-text');
    const heading = el('h2', '', 'LingoMage');
    heading.id = 'update-title';
    stateLine = el('p', 'update-state');
    stateLine.setAttribute('role', 'status');
    metaLine = el('p', 'update-meta');
    headText.append(heading, stateLine, metaLine);
    refresh = button('round-btn update-refresh', '', () => { if (!busy) check(); });
    refresh.setAttribute('aria-label', t('Check again'));
    refresh.append(icon(REFRESH_ICON));
    head.append(logo, headText, refresh);
    body = el('div', 'update-body');
    panel.append(grip, head, body);
    root.append(panel);
    root.addEventListener('click', event => { if (event.target === root && !busy) root.close(); });
    root.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
    root.addEventListener('close', () => {
      // Closing the sheet declines an app update that was still to come.
      if (!busy && read(UPDATE_MARK) === 'app') mark(null);
      onDone?.();
    });
    document.body.append(root);
  }
  const setBusy = value => {
    busy = value;
    root.setAttribute('aria-busy', String(value));
    root.querySelectorAll('.update-body button, .update-body input, .update-refresh').forEach(node => { node.disabled = value; });
  };
  const setState = (text, tone = '') => {
    stateLine.textContent = text;
    stateLine.className = `update-state${tone ? ` is-${tone}` : ''}`;
  };
  function paintMeta() {
    const parts = [installed && t('Version {version}', { version: versionLabel(installed) }), checkedNow && t('checked just now')];
    metaLine.textContent = parts.filter(Boolean).join(' · ');
  }
  function errorLine(message) {
    const line = el('p', 'form-error', message);
    line.setAttribute('role', 'alert');
    return line;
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
  function row(title, note, onChange) {
    const label = el('label', 'update-row');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = true;
    box.addEventListener('change', onChange);
    const text = el('span', 'update-row-text');
    text.append(el('b', '', title), el('small', '', note));
    label.append(box, text);
    return { label, box };
  }
  // Like App²'s other apps, offered once there is nothing to install. The same setting as Settings → App updates.
  function autoCheckRow() {
    const label = el('label', 'update-row');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = autoCheck;
    box.addEventListener('change', async () => {
      const wanted = box.checked;
      try { await updates.setAutoCheck(wanted); autoCheck = wanted; }
      catch { box.checked = !wanted; toast(t('Couldn’t change this setting. Try again.'), { error: true }); }
    });
    label.append(box, el('span', 'update-row-text', t('Check for updates automatically')));
    return label;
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

  // Everything beyond the two rows stays closed; warnings never do.
  function details() {
    const nodes = [];
    const notes = review?.status === 'available' ? review.releaseNotes || [] : [];
    if (notes.length) {
      for (const entry of notes) {
        if (notes.length > 1) nodes.push(el('p', 'update-notes-version', versionLabel(entry.version)));
        nodes.push(notesList(entry.lines || []));
      }
    } else if (review?.status === 'available' && review.commits?.subjects?.length) {
      nodes.push(el('p', 'update-notes-version', t('Recent changes')), notesList(review.commits.subjects));
    }
    const headed = [];
    for (const line of (hostInfo?.available && hostInfo.notes) || []) {
      if (line.heading) headed.push(el('p', 'update-notes-version', line.text));
      else {
        const last = headed.at(-1);
        const list = last?.tagName?.toUpperCase() === 'UL' ? last : headed[headed.push(el('ul', 'update-notes')) - 1];
        list.append(el('li', '', line.text));
      }
    }
    if (headed.length) nodes.push(el('p', 'update-notes-version', appName()), ...headed);
    if (review?.status === 'available') {
      const files = review.files || {};
      const count = (files.added?.length || 0) + (files.changed?.length || 0) + (files.removed?.length || 0);
      const source = review.source || {};
      const sourceText = [source.owner && source.repository ? `${source.owner}/${source.repository}` : '', source.branch].filter(Boolean).join(' · ');
      nodes.push(el('p', 'helper update-facts', [sourceText && t('From {source}', { source: sourceText }), count ? t('Changed files: {count}', { count }) : ''].filter(Boolean).join(' · ')));
      nodes.push(el('p', 'helper update-facts', t('The version you have stays in version history, so you can go back.')));
    }
    if (!nodes.length) return null;
    const box = el('details', 'update-details');
    box.append(el('summary', '', t('What’s new')), ...nodes);
    return box;
  }
  // A standalone app (it names itself) updates its own package; inside App² the package is App²'s.
  const appName = () => hostInfo?.name ? t('App') : 'App²';
  function appTitle() {
    const version = versionLabel(hostInfo.version), build = hostInfo.devBuild;
    return `${appName()} ${build && !version.includes(String(build)) ? `${version} (${build})` : version}`;
  }

  function render(failure) {
    filesNeedApp = failure?.code === 'needs_host';
    content = app = null;
    checkedNow = !failure && !hostFailure;
    installed = review?.installedVersion || review?.version || installed;
    paintMeta();
    const nodes = [];
    const notLinked = failure?.code === 'not_linked' || review?.status === 'not_linked';
    const problem = notLinked ? { code: 'not_linked' } : failure || hostFailure;
    if (problem) nodes.push(errorLine(failureMessage(problem.code, 'check')));
    const available = review?.status === 'available';
    const identity = available ? review.identityChange : null;
    const error = errorLine('');
    error.hidden = true;
    const actions = el('div', 'update-actions');
    const install = button('primary-btn', '', installSelected);
    footer = { actions, error };
    const sync = () => {
      install.disabled = !content?.box.checked && !app?.box.checked;
      install.textContent = content?.box.checked && (review.goesBack || identity) ? t('Install anyway') : t('Update');
    };
    if (available) {
      const same = review.version === review.installedVersion;
      content = row(same ? t('Latest changes for LingoMage') : `LingoMage ${versionLabel(review.version)}`, t('Instant, no restart'), sync);
      nodes.push(content.label);
    }
    if (hostInfo?.available) {
      const megabytes = hostInfo.size ? Math.max(1, Math.floor(hostInfo.size / (1024 * 1024))) : 0;
      app = row(appTitle(), megabytes ? t('{size} MB · installed by Android', { size: megabytes }) : t('installed by Android'), sync);
      nodes.push(app.label);
    }
    if (identity) {
      const lines = [];
      if (identity.publisherFrom || identity.publisherTo) lines.push(el('small', 'helper', t('App ID: {from} → {to}', { from: identity.publisherFrom || '–', to: identity.publisherTo || '–' })));
      if (identity.sourceFrom || identity.sourceTo) lines.push(el('small', 'helper', t('Source: {from} → {to}', { from: identity.sourceFrom || '–', to: identity.sourceTo || '–' })));
      nodes.push(warning(t('This update comes from a different publisher or source than the copy you have. Install it only if you trust it.'), lines));
    }
    if (available && review.goesBack) nodes.push(warning(t('This is older than the version you have. Your stories stay, but newer features may disappear.')));
    if (available && review.editedFiles?.length) {
      nodes.push(warning(t('Files you changed yourself are replaced:'), [el('small', 'helper update-files', review.editedFiles.join(', '))]));
    }
    // Inside App², which names no app of its own, an update may rely on the waiting App² (App²'s own advice).
    if (available && hostInfo?.available && !hostInfo.name) nodes.push(warning(t('{name} is available. This update may rely on it, so update App² first.', { name: appTitle() })));
    const more = details();
    if (more) nodes.push(more);
    const count = [content, app].filter(Boolean).length;
    if (count) {
      setState(tn(count, '{n} update ready', '{n} updates ready'), 'ready');
      sync();
      actions.append(install, button('update-later', t('Not now'), () => root.close()));
      nodes.push(error, actions);
    } else {
      if (problem) setState('');
      else setState(`✓ ${t('Up to date')}`, 'done');
      actions.append(button('secondary-btn', t('Done'), () => root.close()));
      if (typeof autoCheck === 'boolean') nodes.push(autoCheckRow());
      nodes.push(actions);
    }
    body.replaceChildren(...nodes);
  }

  async function check() {
    checkedNow = false;
    paintMeta();
    setState(t('Checking for updates…'));
    body.replaceChildren(progressBar());
    setBusy(true);
    let failure = null;
    const status = Promise.resolve(updates.status?.()).then(info => {
      autoCheck = info?.autoCheck;
      if (info?.version) { installed = info.version; paintMeta(); }
    }, () => {});
    hostFailure = null;
    const host = updates.hostReview().then(value => { hostInfo = value; }, e => { hostInfo = null; hostFailure = e; });
    try {
      review = await updates.review();
    } catch (e) { failure = e; review = null; }
    await Promise.all([host, status]);
    setBusy(false);
    render(failure);
  }
  function progressBar() {
    const progress = progressView('');
    progress.set('download', null, '');
    return progress.wrap;
  }

  // The files first, then the app: replacing the files reloads the page, and the mark carries the rest over.
  async function installSelected() {
    if (busy) return;
    const { actions, error } = footer;
    const wantContent = Boolean(content?.box.checked), wantApp = Boolean(app?.box.checked);
    if (!wantContent && !wantApp) return;
    if (wantContent && blockedReason?.()) { error.textContent = t('Wait until your changes are saved, then try again.'); error.hidden = false; return; }
    error.hidden = true;
    setBusy(true);
    const progress = progressView('');
    let label = '';
    const step = text => { label = text; progress.set('download', null, label); };
    const onProgress = event => progress.set(event.detail?.phase, event.detail?.fraction, label);
    window.addEventListener('app2:update-progress', onProgress);
    step(wantContent ? t('Downloading…') : t('Downloading the app update…'));
    actions.replaceWith(progress.wrap);
    try {
      if (wantContent) {
        // App² reloads the page once the files are replaced; the next load reports the outcome.
        mark(wantApp ? 'both' : '1');
        write(UPDATE_TARGET, review.version);
        write(UPDATE_TRIES, null);
        const result = await updates.install(review.token);
        // Not every host reloads by itself (a standalone app does not), and the old page can no longer save.
        // The next load reports the outcome and, for 'both', continues with the app.
        if (result?.updated) reload(); else mark(null);
        return;
      }
      if (filesNeedApp) waitForApp(true);
      // Kept while the package downloads, so a closed app continues; gone once Android's installer is open.
      mark('app');
      await updates.installHost();
      mark(null);
      root.close();
    } catch (failure) {
      mark(null);
      if (!wantContent) waitForApp(false);
      progress.wrap.replaceWith(actions);
      error.textContent = failureMessage(failure?.code, 'install');
      error.hidden = false;
    } finally {
      window.removeEventListener('app2:update-progress', onProgress);
      setBusy(false);
    }
  }
  function show() {
    if (!root) build();
    if (!root.open) root.showModal();
    onOpen?.();
  }
  // The app update the learner had checked, after the reload that the file update caused.
  async function resumeApp() {
    const tries = Number(read(UPDATE_TRIES)) || 0;
    if (tries >= 2) { mark(null); return; }
    mark('app');
    write(UPDATE_TRIES, String(tries + 1));
    show();
    await check();
    if (!app) { if (hostInfo) mark(null); return; }
    if (content) content.box.checked = false;
    await installSelected();
  }

  // The files that waited for a newer App². While it is still the old one, review() refuses and they keep waiting.
  async function resumeFiles() {
    try { if (!lasting?.getItem(AFTER_APP)) return; } catch { return; }
    let next;
    try { next = await updates.review(); } catch { return; }
    waitForApp(false);
    if (next?.status !== 'available') return;
    show();
    await check();
    // Anything that warns is left for the learner to confirm.
    if (!content || review.goesBack || review.identityChange || review.editedFiles?.length) return;
    if (app) app.box.checked = false;
    await installSelected();
  }

  return {
    open() {
      show();
      check();
    },
    // After the reload or a restart: the outcome of an install this page started, once, then what is left of it.
    async reportInstall() {
      const marked = read(UPDATE_MARK);
      if (!marked) return resumeFiles();
      if (marked === 'app') return resumeApp();
      mark(null);
      let result = null;
      try { result = await updates.result(); } catch { /* told by the version instead */ }
      if (result?.error) { toast(failureMessage(result.error.code, 'install'), { error: true }); return; }
      const target = read(UPDATE_TARGET);
      // The outcome is held in memory: after a restart only the installed version can tell.
      if (!result?.updated && (await updates.status?.().catch(() => null))?.version !== target) return;
      toast(t('LingoMage updated to {version}', { version: versionLabel(result?.version || target) }));
      if (marked === 'both') await resumeApp();
    },
  };
}

// App² shows no banner over LingoMage once LingoMage draws updates, so this is it. "Later" holds for exactly
// those versions; opening the sheet silences it until the next load.
export function createUpdateBanner({ updates, onReview, storage = globalThis.localStorage }) {
  let banner = null, shown = '', silenced = false;
  const remove = () => { banner?.remove(); banner = null; shown = ''; };
  const dismissed = () => { try { return storage?.getItem(DISMISSED); } catch { return null; } };
  return {
    silence() { silenced = true; remove(); },
    async show(info) {
      const content = info?.availableVersion, host = info?.hostAvailableVersion;
      const signature = content || host ? `${content || ''}|${host || ''}` : '';
      if (silenced || !signature || signature === dismissed()) { remove(); return; }
      if (signature === shown) return;
      remove();
      shown = signature;
      let name = 'LingoMage';
      // Only the app's own package is new: inside App² that is App², which hostReview() does not name.
      if (!content) name = await updates.hostReview().then(value => value?.name ? 'LingoMage' : 'App²', () => 'App²');
      if (shown !== signature || banner) return;
      banner = element('div', 'update-banner');
      banner.setAttribute('role', 'status');
      const choices = element('div', 'update-banner-actions');
      choices.append(
        button('update-banner-later', t('Later'), () => { try { storage?.setItem(DISMISSED, signature); } catch { /* shown again next time */ } remove(); }),
        button('update-banner-review', t('Review'), () => { silenced = true; remove(); onReview(); }),
      );
      banner.append(element('p', '', t('Update available for {name}', { name })), choices);
      document.body.append(banner);
    },
  };
}
