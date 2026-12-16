// AI service detail and model selection, drawn by LingoMage on top of ai.services. The host keeps
// credentials: connecting, replacing a key and editing an endpoint all go through ai.services.connect().
export function createServiceDetail({ ai, $, t, serviceIcon, onChange }) {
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
        try { await ai.services.setEnabled(service.id, checked); await onChange(); }
        catch (e) { input.checked = !checked; fail(error, e); }
      }));
      const count = service.models?.length;
      content.push(navRow(t('Models'), count ? t('{count} selected', { count }) : t('All models'), () => openModels(service)));
      if (service.id === 'openrouter') {
        content.push(switchRow(t('Allow paid models'), !!service.allowPaid, async (checked, input) => {
          try { await ai.services.setAllowPaid(checked); } catch (e) { fail(error, e); }
          // Turning it on asks natively; the list shows what the user decided.
          await onChange().catch(() => {});
          input.checked = !!services.find(item => item.id === 'openrouter')?.allowPaid;
        }));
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
      try { await ai.services.connect(service.id); dialog.root.close(); }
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

  async function openModels(service) {
    modelDialog ||= shell('service-models-dialog', t('Models'));
    const { root, heading, body } = modelDialog;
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
    const chosen = new Set(service.models || models.map(model => model.id));
    let all = !service.models;
    const list = el('div', 'model-list');
    const filter = el('input', 'field');
    filter.type = 'search';
    filter.placeholder = t('Search models');
    const rows = models.map(model => {
      const row = el('label', 'settings-check');
      const box = el('input');
      box.type = 'checkbox';
      box.checked = chosen.has(model.id);
      box.addEventListener('change', () => { box.checked ? chosen.add(model.id) : chosen.delete(model.id); });
      row.append(box, el('span', '', model.name || model.id));
      row.dataset.search = `${model.name || ''} ${model.id}`.toLowerCase();
      return row;
    });
    const paint = () => { list.hidden = all; filter.hidden = all; };
    const allRow = switchRow(t('All models'), all, checked => { all = checked; paint(); });
    filter.addEventListener('input', () => {
      const query = filter.value.trim().toLowerCase();
      rows.forEach(row => { row.hidden = !!query && !row.dataset.search.includes(query); });
    });
    list.append(...rows);
    const error = el('p', 'helper', '');
    error.setAttribute('role', 'alert');
    error.hidden = true;
    const save = el('button', 'primary-btn', t('Save'));
    save.type = 'button';
    save.addEventListener('click', async () => {
      const picked = models.map(model => model.id).filter(id => chosen.has(id));
      if (!all && !picked.length) { fail(error, new Error(t('Choose at least one model.'))); return; }
      try { await ai.services.setModels(service.id, all ? null : picked); await onChange(); root.close(); }
      catch (e) { fail(error, e); }
    });
    body.replaceChildren(allRow, filter, list, error, save);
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
