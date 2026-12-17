// AI service detail and model selection, drawn by LingoMage on top of ai.services. The host keeps credentials:
// connect(service) opens LingoMage's key form where App² can store a key it collected, otherwise App²'s own sheet.
export function createServiceDetail({ ai, $, t, serviceIcon, connect: connectService = service => ai.services.connect(service.id), permissionsActive = () => false, onEnabled, onChange }) {
  const STATUS = {
    connected: 'Connected',
    connecting: 'Connecting…',
    restoring: 'Restoring saved connection…',
    signin_required: 'Sign-in needed',
    unavailable: 'Signed in, but this account can’t use AI',
    not_connected: 'Not connected'
  };
  let current = null, dialog = null, modelDialog = null, services = [];

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  function shell(id, title) {
    const root = el('dialog', 'dialog share-sheet service-sheet');
    root.id = id;
    root.setAttribute('aria-labelledby', `${id}-title`);
    const panel = el('article', 'dialog-panel');
    const head = el('div', 'dialog-head');
    const headText = el('div', 'share-head-text');
    const heading = el('h2', '', title);
    heading.id = `${id}-title`;
    headText.append(heading);
    const close = el('button', 'round-btn', '×');
    close.type = 'button';
    close.setAttribute('aria-label', t('Close'));
    close.addEventListener('click', () => root.close());
    head.append(headText, close);
    const body = el('div', 'service-sheet-body');
    panel.append(head, body);
    root.append(panel);
    root.addEventListener('click', event => { if (event.target === root) root.close(); });
    document.body.append(root);
    return { root, heading, body };
  }

  function switchRow(label, checked, onToggle) {
    const row = el('label', 'switch-row');
    const input = el('input', 'switch');
    input.type = 'checkbox';
    input.checked = checked;
    input.addEventListener('change', () => onToggle(input.checked, input));
    row.append(el('span', 'service-switch-label', label), input);
    return row;
  }
  function navRow(label, detail, onClick) {
    const row = el('button', 'model-row service-row');
    row.type = 'button';
    const text = el('span', 'share-row-text');
    text.append(el('b', '', label), el('small', 'helper', detail));
    row.append(text);
    row.append(icon('chevron', 'service-row-chevron'));
    row.addEventListener('click', onClick);
    return row;
  }
  const fail = (box, error) => {
    box.textContent = error?.message || t('Something went wrong. Try again.');
    box.hidden = false;
  };

  function render() {
    const service = services.find(item => item.id === current);
    if (!service) { dialog?.root.close(); return; }
    dialog.heading.textContent = service.name;
    const body = dialog.body;
    const error = el('p', 'helper', '');
    error.setAttribute('role', 'alert');
    error.hidden = true;
    const kind = service.kind || 'custom';
    const status = el('p', `service-state${service.connected ? ' is-connected' : ''}`, t(STATUS[service.status] || STATUS.not_connected));
    const rows = [serviceIcon(kind, 'service-icon service-sheet-icon'), status];
    if (service.url) rows.push(el('p', 'helper service-url', service.url));
    const head = el('div', 'service-sheet-head');
    head.append(...rows.slice(0, 1), el('div', '', ''));
    head.lastChild.append(...rows.slice(1));
    const content = [head];

    if (service.connected) {
      content.push(switchRow(t('Use in LingoMage'), service.enabled, async (checked, input) => {
        try { await ai.services.setEnabled(service.id, checked); if (checked) await onEnabled?.(); await onChange(); }
        catch (e) { input.checked = !checked; fail(error, e); }
      }));
      const count = service.models?.length;
      content.push(navRow(t('Models'), count ? t('{count} selected', { count }) : t('All models'), () => openModels(service)));
      if (service.id === 'openrouter') {
        const applyPaid = async (checked, input) => {
          try { await ai.services.setAllowPaid(checked); } catch (e) { fail(error, e); }
          // Older hosts ask natively before turning it on; the list shows what the user decided.
          await onChange().catch(() => {});
          input.checked = !!services.find(item => item.id === 'openrouter')?.allowPaid;
        };
        // Where LingoMage sets its own permissions App² no longer asks, so LingoMage confirms first.
        const paidConfirm = el('div', 'service-confirm');
        paidConfirm.hidden = true;
        const paidRow = switchRow(t('Allow paid models'), !!service.allowPaid, (checked, input) => {
          if (!checked || !permissionsActive()) { applyPaid(checked, input); return; }
          input.checked = false;
          paidConfirm.hidden = false;
        });
        const paidInput = paidRow.querySelector('input');
        const allow = el('button', 'secondary-btn service-danger', t('Allow paid models'));
        const keepFree = el('button', 'secondary-btn', t('Cancel'));
        allow.type = keepFree.type = 'button';
        allow.addEventListener('click', () => { paidConfirm.hidden = true; applyPaid(true, paidInput); });
        keepFree.addEventListener('click', () => { paidConfirm.hidden = true; });
        paidConfirm.append(el('p', 'helper', t('Paid models charge your OpenRouter account for each request. Allow them?')), allow, keepFree);
        content.push(paidRow, paidConfirm);
        content.push(el('p', 'helper settings-hint', t('Paid models can spend credits on your OpenRouter account.')));
      }
    }

    const actions = el('div', 'service-sheet-actions');
    const connectLabel = service.connected
      ? t(kind === 'chatgpt' ? 'Reconnect' : kind === 'custom' ? 'Edit endpoint' : 'Replace key')
      : t('Connect {name}', { name: service.name });
    const connect = el('button', 'primary-btn', connectLabel);
    connect.type = 'button';
    connect.addEventListener('click', async () => {
      try { await connectService(service); dialog.root.close(); }
      catch (e) { fail(error, e); }
    });
    actions.append(connect);
    if (service.connected || service.status === 'signin_required' || service.status === 'unavailable') {
      const remove = el('button', 'secondary-btn', t('Disconnect'));
      remove.type = 'button';
      const confirmBox = el('div', 'service-confirm');
      confirmBox.hidden = true;
      confirmBox.append(el('p', 'helper', t('Disconnect {name}? Its saved credentials are removed from this device.', { name: service.name })));
      const yes = el('button', 'secondary-btn service-danger', t('Disconnect'));
      const no = el('button', 'secondary-btn', t('Cancel'));
      yes.type = no.type = 'button';
      no.addEventListener('click', () => { confirmBox.hidden = true; remove.hidden = false; });
      yes.addEventListener('click', async () => {
        try { await ai.services.disconnect(service.id); await onChange(); dialog.root.close(); }
        catch (e) { fail(error, e); }
      });
      confirmBox.append(yes, no);
      remove.addEventListener('click', () => { remove.hidden = true; confirmBox.hidden = false; });
      actions.append(remove, confirmBox);
    }
    content.push(actions, error);
    body.replaceChildren(...content);
  }

  // The model picker mirrors App²'s: the models shown in this app (in order) above the whole catalog in
  // folding families. Nothing picked means every model.
  const VERSIONED = /^([a-z]+)[-_ ]?(\d{1,2}(?:\.\d+)?)(?![\d.]|b\b)/i;
  function titled(word) { return word.length <= 4 && !/[aeiou]/i.test(word) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1); }
  function familyOf(model) {
    const slug = model.id.replace(/^models\//, '');
    if (slug.includes('/')) {
      const display = model.name || '';
      const vendor = display.includes(': ') ? display.split(': ')[0].trim() : '';
      return vendor || titled(slug.split('/')[0]) || 'Other';
    }
    const match = VERSIONED.exec(slug);
    if (match) return match[1].length === 1 ? match[1].toLowerCase() + match[2] : `${titled(match[1])} ${match[2]}`;
    return /-latest$/i.test(slug) ? 'Latest' : 'Other';
  }
  function groupFamilies(models) {
    const groups = new Map();
    models.forEach(model => { const name = familyOf(model); if (!groups.has(name)) groups.set(name, []); groups.get(name).push(model); });
    const other = groups.get('Other');
    if (other) { groups.delete('Other'); groups.set('Other', other); }
    return groups;
  }
  const ICONS = {
    add: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    chevron: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>',
    grip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7h.01M15 7h.01M9 12h.01M15 12h.01M9 17h.01M15 17h.01"/></svg>'
  };
  const icon = (name, className) => { const span = el('span', className); span.innerHTML = ICONS[name]; return span; };

  async function openModels(service) {
    modelDialog ||= shell('service-models-dialog', t('Models'));
    const { root, heading, body } = modelDialog;
    root.classList.add('picker-sheet');
    heading.textContent = t('{name} models', { name: service.name });
    body.replaceChildren(el('p', 'helper', t('Loading models…')));
    if (!root.open) root.showModal();
    let models;
    try { models = (await ai.services.models(service.id)).models || []; }
    catch {
      const retry = el('button', 'secondary-btn', t('Try again'));
      retry.type = 'button';
      retry.addEventListener('click', () => openModels(service));
      body.replaceChildren(el('p', 'helper', t('Could not load models. Try again.')), retry);
      return;
    }
    const byId = new Map(models.map(model => [model.id, model]));
    const picked = (service.models || []).filter(id => byId.has(id));
    const expanded = new Set();
    let query = '';
    const label = model => model.name || model.id;

    const top = el('div', 'picker-top');
    top.append(el('div', 'picker-handle'));
    const titleRow = el('div', 'picker-title-row');
    const title = el('h2', 'picker-title', t('{name} models', { name: service.name }));
    const reset = el('button', 'picker-text-btn', t('Reset to all'));
    reset.type = 'button';
    titleRow.append(title, reset);
    const search = el('label', 'picker-search');
    const field = el('input');
    field.type = 'search';
    field.placeholder = t('Search models');
    field.setAttribute('aria-label', t('Search models'));
    search.append(icon('search', 'picker-search-icon'), field);
    top.append(titleRow, search);

    const list = el('div', 'picker-list');
    const empty = el('p', 'helper picker-empty', t('No models match your search.'));
    const error = el('p', 'helper', '');
    error.setAttribute('role', 'alert');
    error.hidden = true;
    const footer = el('div', 'picker-footer');
    const cancel = el('button', 'picker-text-btn', t('Cancel'));
    cancel.type = 'button';
    cancel.addEventListener('click', () => root.close());
    const save = el('button', 'picker-save', t('Save'));
    save.type = 'button';
    footer.append(cancel, save);

    function modelRow(model, { added, indented }) {
      const row = el('button', `picker-row${indented ? ' is-indented' : ''}`);
      row.type = 'button';
      const text = el('span', 'picker-text');
      text.append(el('b', '', label(model)));
      if (label(model) !== model.id) text.append(el('small', '', model.id));
      row.append(text, icon(added ? 'check' : 'add', `picker-action${added ? ' is-added' : ''}`));
      row.setAttribute('aria-pressed', String(added));
      row.addEventListener('click', () => {
        const at = picked.indexOf(model.id);
        if (at >= 0) picked.splice(at, 1); else picked.push(model.id);
        paint();
      });
      return row;
    }
    function pickedRow(model, index) {
      const row = el('div', 'picker-row is-picked');
      row.dataset.index = String(index);
      const grip = el('button', 'picker-grip');
      grip.type = 'button';
      grip.setAttribute('aria-label', t('Drag to reorder {name}', { name: label(model) }));
      grip.append(icon('grip'));
      const text = el('span', 'picker-text');
      text.append(el('b', '', label(model)));
      if (label(model) !== model.id) text.append(el('small', '', model.id));
      const remove = el('button', 'picker-action-btn');
      remove.type = 'button';
      remove.setAttribute('aria-label', t('Remove {name}', { name: label(model) }));
      remove.append(icon('close', 'picker-action'));
      remove.addEventListener('click', () => { picked.splice(picked.indexOf(model.id), 1); paint(); });
      grip.addEventListener('pointerdown', event => {
        event.preventDefault();
        grip.setPointerCapture(event.pointerId);
        const siblings = () => [...list.querySelectorAll('.picker-row.is-picked')];
        const move = e => {
          const rows = siblings();
          const over = rows.findIndex(r => { const box = r.getBoundingClientRect(); return e.clientY >= box.top && e.clientY <= box.bottom; });
          const from = picked.indexOf(model.id);
          if (over >= 0 && over !== from) {
            picked.splice(over, 0, picked.splice(from, 1)[0]);
            rows[from].parentNode.insertBefore(rows[from], over > from ? rows[over].nextSibling : rows[over]);
          }
        };
        const end = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end); paint(); };
        grip.addEventListener('pointermove', move);
        grip.addEventListener('pointerup', end);
        grip.addEventListener('pointercancel', end);
      });
      row.append(grip, text, remove);
      return row;
    }
    function familyRow(name, items, open) {
      const added = items.filter(model => picked.includes(model.id)).length;
      const row = el('div', 'picker-row picker-family');
      row.setAttribute('role', 'button');
      row.tabIndex = 0;
      row.setAttribute('aria-expanded', String(open));
      const toggle = () => { expanded.has(name) ? expanded.delete(name) : expanded.add(name); paint(); };
      row.addEventListener('click', toggle);
      row.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); } });
      const chevron = icon('chevron', `picker-chevron${open ? ' is-open' : ''}`);
      const count = el('span', 'picker-count', added > 0 && added < items.length ? t('{count} of {total}', { count: added, total: items.length }) : String(items.length));
      const everything = added === items.length;
      const action = el('button', 'picker-action-btn');
      action.type = 'button';
      action.setAttribute('aria-label', t(everything ? 'Remove all {name}' : 'Add all {name}', { name }));
      action.append(icon(everything ? 'check' : 'add', `picker-action${everything ? ' is-added' : ''}`));
      action.addEventListener('click', event => {
        event.stopPropagation();
        const ids = items.map(model => model.id);
        if (everything) ids.forEach(id => { const at = picked.indexOf(id); if (at >= 0) picked.splice(at, 1); });
        else ids.forEach(id => { if (!picked.includes(id)) picked.push(id); });
        paint();
      });
      row.append(chevron, el('b', 'picker-family-name', name), count, action);
      return row;
    }

    function paint() {
      const q = query.trim().toLowerCase();
      const nodes = [];
      if (!q && picked.length) {
        nodes.push(el('p', 'picker-label', t('Shown in this app')));
        const card = el('div', 'picker-card');
        card.append(...picked.map((id, index) => pickedRow(byId.get(id), index)));
        nodes.push(card, el('p', 'picker-label', t('All models')));
      }
      const families = groupFamilies(models);
      const grouped = families.size > 1;
      let shown = 0;
      families.forEach((items, name) => {
        const matching = items.filter(model => `${label(model)} ${model.id}`.toLowerCase().includes(q));
        if (!matching.length) return;
        const open = !!q || expanded.has(name);
        if (grouped) nodes.push(familyRow(name, matching, open));
        if (!grouped || open) matching.forEach(model => { nodes.push(modelRow(model, { added: picked.includes(model.id), indented: grouped })); shown += 1; });
        else shown += 1;
      });
      list.replaceChildren(...nodes);
      empty.hidden = shown > 0 || nodes.length > 0;
      reset.style.visibility = picked.length ? 'visible' : 'hidden';
      save.textContent = picked.length ? t('Save') : t('Show all');
    }
    field.addEventListener('input', () => { query = field.value; paint(); list.scrollTop = 0; });
    reset.addEventListener('click', () => { picked.length = 0; paint(); });
    save.addEventListener('click', async () => {
      try { await ai.services.setModels(service.id, picked.length ? [...picked] : null); await onChange(); root.close(); }
      catch (e) { fail(error, e); }
    });
    body.replaceChildren(top, list, empty, error, footer);
    paint();
  }

  return {
    // Called with each fresh ai.services.list() result so an open sheet shows current state.
    update(list) {
      services = list;
      if (dialog?.root.open) render();
    },
    open(service) {
      dialog ||= shell('service-dialog', service.name);
      current = service.id;
      render();
      if (!dialog.root.open) dialog.root.showModal();
    }
  };
}
