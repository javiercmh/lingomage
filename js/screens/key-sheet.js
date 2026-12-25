// LingoMage's own key form for key-based AI services and custom endpoints. App² only verifies the key with the
// provider and stores it encrypted (ai.services.saveKey, host level 14); the key is never kept by LingoMage.
export function createKeySheet({ ai, t, toast, onSaved }) {
  const MESSAGES = {
    empty_key: () => t('Enter the API key.'),
    invalid_url: () => t('Enter the server address, ending in /v1.'),
    too_many: () => t('No more custom endpoints can be added.'),
    authentication: name => t('{name} didn’t accept this key. Check it and try again.', { name }),
    permission: name => t('This key can’t use {name}’s models.', { name }),
    usage_limit: () => t('This key has reached its usage limit.'),
    network: name => t('Could not reach {name}. Check your connection.', { name }),
    timeout: name => t('{name} took too long to answer. Try again.', { name }),
  };
  let root = null, current = null, busy = false;

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  function field(id, label, { type = 'text', optional = false, placeholder = '', autocomplete = 'off', inputmode } = {}) {
    const wrap = el('div', 'key-field');
    const caption = el('label', 'field-label', label);
    caption.htmlFor = id;
    if (optional) caption.append(' ', el('span', 'optional', t('optional')));
    const input = el('input', 'field');
    Object.assign(input, { id, type, placeholder, autocomplete, spellcheck: false });
    input.setAttribute('autocapitalize', 'off');
    if (inputmode) input.inputMode = inputmode;
    wrap.append(caption, input);
    return { wrap, input };
  }

  function build() {
    root = el('dialog', 'dialog share-sheet service-sheet key-sheet');
    root.id = 'key-dialog';
    root.setAttribute('aria-labelledby', 'key-title');
    root.setAttribute('aria-describedby', 'key-intro');
    root.addEventListener('click', event => { if (event.target === root && !busy) root.close(); });
    root.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
    document.body.append(root);
  }

  function render(service) {
    const custom = service.kind === 'custom' || service.id === 'custom:new';
    const isNew = service.id === 'custom:new';
    const name = custom ? (isNew ? t('Custom endpoint') : service.name) : service.name;
    const title = custom ? t(isNew ? 'Custom endpoint' : 'Edit endpoint')
      : service.connected ? t('Replace key') : t('Connect {name}', { name: service.name });

    const panel = el('form', 'dialog-panel');
    panel.noValidate = true;
    const head = el('div', 'dialog-head');
    const headText = el('div', 'share-head-text');
    const heading = el('h2', '', title);
    heading.id = 'key-title';
    const intro = el('p', 'helper', custom
      ? t('Connect a server that offers the OpenAI chat API. LingoMage checks it before saving, and the key stays encrypted on this device.')
      : t('Paste an API key from {name}. LingoMage checks it before saving, and it stays encrypted on this device.', { name: service.name }));
    intro.id = 'key-intro';
    headText.append(heading, intro);
    const close = el('button', 'round-btn', '×');
    close.type = 'button';
    close.setAttribute('aria-label', t('Close'));
    close.addEventListener('click', () => { if (!busy) root.close(); });
    head.append(headText, close);

    const body = el('div', 'service-sheet-body');
    let nameField = null, urlField = null;
    if (custom) {
      nameField = field('key-name', t('Name'), { optional: true, placeholder: t('My server') });
      nameField.input.maxLength = 60;
      if (!isNew) nameField.input.value = service.name || '';
      urlField = field('key-url', t('Server address'), { type: 'url', placeholder: 'https://example.com/v1', inputmode: 'url' });
      urlField.input.maxLength = 2048;
      if (service.url) urlField.input.value = service.url;
      body.append(nameField.wrap, urlField.wrap);
    }
    // A saved endpoint keeps its key while the address stays (hosts that still need it answer empty_key).
    const keeps = custom && !isNew;
    const keyField = field('key-value', t('API key'), { type: 'password', autocomplete: 'off', placeholder: keeps ? t('Leave empty to keep the saved key') : '' });
    keyField.input.maxLength = 4096;
    const reveal = el('button', 'icon-btn key-reveal');
    reveal.type = 'button';
    const paintReveal = () => {
      const shown = keyField.input.type === 'text';
      reveal.setAttribute('aria-label', shown ? t('Hide key') : t('Show key'));
      reveal.setAttribute('aria-pressed', String(shown));
      reveal.innerHTML = shown
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a16 16 0 0 1-2.7 3.2M6.6 7.6C4.3 9.2 3 12 3 12s4 6 9 6a8.6 8.6 0 0 0 4.4-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="3"/></svg>';
    };
    reveal.addEventListener('click', () => {
      keyField.input.type = keyField.input.type === 'password' ? 'text' : 'password';
      paintReveal();
      keyField.input.focus();
    });
    paintReveal();
    const keyRow = el('div', 'key-input-row');
    keyRow.append(keyField.input, reveal);
    keyField.wrap.append(keyRow);
    body.append(keyField.wrap);
    if (service.keyUrl) {
      // A plain link: App² opens it in the browser.
      const link = el('a', 'key-link', t('Get a key from {name}', { name: service.name }));
      link.href = service.keyUrl;
      link.target = '_blank';
      link.rel = 'noopener';
      link.append(' ↗');
      body.append(link);
    }
    const error = el('p', 'form-error', '');
    error.setAttribute('role', 'alert');
    error.hidden = true;
    const save = el('button', 'primary-btn', t('Check and save'));
    save.type = 'submit';
    const actions = el('div', 'service-sheet-actions');
    actions.append(save);
    body.append(error, actions);
    panel.append(head, body);

    const inputs = [nameField?.input, urlField?.input, keyField.input].filter(Boolean);
    const showError = (message, input) => {
      error.textContent = message;
      error.hidden = false;
      inputs.forEach(item => item.removeAttribute('aria-invalid'));
      if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); }
    };
    inputs.forEach(input => input.addEventListener('input', () => {
      input.removeAttribute('aria-invalid');
      error.hidden = true;
    }));
    panel.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy) return;
      const key = keyField.input.value.trim();
      if (urlField && !urlField.input.value.trim()) { showError(MESSAGES.invalid_url(), urlField.input); return; }
      const moved = urlField && urlField.input.value.trim() !== (service.url || '');
      if (!key && (!keeps || moved)) { showError(MESSAGES.empty_key(), keyField.input); return; }
      busy = true;
      root.classList.add('is-busy');
      save.disabled = close.disabled = true;
      save.textContent = t('Checking…');
      error.hidden = true;
      try {
        await ai.services.saveKey(service.id, {
          key,
          url: urlField?.input.value.trim() || undefined,
          name: nameField?.input.value.trim() || undefined,
        });
        keyField.input.value = '';
        busy = false;
        root.close();
        toast(t('{name} connected', { name: custom ? (nameField.input.value.trim() || name) : service.name }));
        await onSaved?.(service);
      } catch (e) {
        const message = MESSAGES[e?.code]?.(name) || t('Could not save the key. Try again.');
        const target = e?.code === 'invalid_url' ? urlField?.input : e?.code === 'too_many' ? null : keyField.input;
        showError(message, target);
      } finally {
        busy = false;
        root.classList.remove('is-busy');
        save.disabled = close.disabled = false;
        save.textContent = t('Check and save');
      }
    });
    root.replaceChildren(panel);
    return custom && !urlField.input.value ? urlField.input : keyField.input;
  }

  return {
    // service: a listed service ({id, name, kind, connected, keyUrl?, url?}) or {id:'custom:new', kind:'custom'}.
    open(service) {
      if (!root) build();
      current = service;
      const first = render(current);
      if (!root.open) root.showModal();
      first.focus();
    },
    get root() { return root; },
  };
}
