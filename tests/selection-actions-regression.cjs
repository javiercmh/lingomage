const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

(async () => {
  const { loadFactory, deps, stubDom, bridge } = await import('./support/factory-harness.mjs');
  const createReaderSelection = await loadFactory('js/reader/reader-selection.js', 'createReaderSelection');
  const explainChipsFor = await loadFactory('js/reader/reader-selection.js', 'explainChipsFor');
  const createReaderRequests = await loadFactory('js/reader/reader-requests.js', 'createReaderRequests');
  const flush = async () => { await new Promise(resolve => setTimeout(resolve, 0)); };

  const dom = stubDom();
  const buttons = Object.fromEntries(
    ['selection-toolbar', 'selection-translate', 'selection-define', 'selection-speak', 'selection-explain', 'selection-copy']
      .map(id => [id, dom.$(id)])
  );
  const docEvents = {}, winEvents = {};
  dom.document.hidden = false;
  dom.document.execCommand = () => false;
  dom.document.addEventListener = (type, fn) => { (docEvents[type] ||= []).push(fn); };
  const fireDoc = (type, event = {}) => (docEvents[type] || []).forEach(fn => fn({ preventDefault() {}, stopPropagation() {}, ...event }));
  const fireWin = (type, event = {}) => (winEvents[type] || []).forEach(fn => fn({ preventDefault() {}, stopPropagation() {}, ...event }));

  const textNode = { nodeType: 3, nodeValue: 'Hallo', childNodes: [], parentElement: null };
  const storyEl = dom.$('reader-story');
  storyEl.append(textNode);
  storyEl.textContent = 'Hallo';
  storyEl.contains = target => target === textNode || target === storyEl;
  dom.document.createTreeWalker = () => { let done = false; return { nextNode: () => done ? null : (done = true, textNode) }; };
  const range = { startContainer: textNode, startOffset: 0, endContainer: textNode, endOffset: 5, getBoundingClientRect: () => ({ left: 10, top: 100, right: 50, bottom: 120, width: 40, height: 20 }) };
  let selectionCleared = false;

  globalThis.Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 };
  globalThis.NodeFilter = { SHOW_TEXT: 4, FILTER_REJECT: 2, FILTER_ACCEPT: 1 };
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.document = dom.document;
  globalThis.window = {
    innerWidth: 400, innerHeight: 800,
    matchMedia: globalThis.matchMedia,
    addEventListener(type, fn) { (winEvents[type] ||= []).push(fn); },
    removeEventListener() {},
    getSelection: () => ({
      isCollapsed: false, anchorNode: textNode, focusNode: textNode,
      getRangeAt: () => range,
      removeAllRanges() { selectionCleared = true; }
    })
  };

  const pending = { define: deferred(), translate: deferred(), speak: deferred(), copy: deferred(), generation: deferred() };
  Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText: () => pending.copy.promise } }, configurable: true });

  const toasts = [];
  const state = { readerSelection: null };
  bridge.translation.availability = async () => ({ available: true });
  bridge.translation.open = () => pending.translate.promise;
  bridge.speech.available = true;
  bridge.speech.speak = () => pending.speak.promise;

  let defineHandler = selection => {
    assert.equal(selection.text, 'Hallo', 'Define receives the current selection');
    return pending.define.promise;
  };
  let explainHandler = (_kind, _action, _followUp, _selection, onTaskStarted) => {
    assert.equal(dom.$('explain-submit').getAttribute('aria-busy'), 'true', 'Explain submit stays active while the AI task is being created');
    assert.equal(dom.$('explain-dialog').open, true, 'Explain sheet stays open until handoff');
    onTaskStarted();
    return pending.generation.promise;
  };

  buttons['selection-toolbar'].hidden = true;
  createReaderSelection(deps({
    $: dom.$, state, SPEECH_LANGUAGES: { de: 'de-DE' },
    readerStory: () => ({ id: 's', language: 'de' }),
    activeChapter: () => ({ id: 'c' }),
    activeVersion: () => ({ id: 'v', story: 'Hallo' }),
    sentenceContext: () => 'Hallo',
    profileSnapshot: () => ({}),
    defineSelection: selection => defineHandler(selection),
    explainSelection: (...args) => explainHandler(...args),
    toast: message => toasts.push(message)
  }));

  // Trigger initial selection so toolbar opens and translation availability resolves to 'available'.
  {
    let scheduled;
    const prevSet = globalThis.setTimeout, prevClear = globalThis.clearTimeout;
    globalThis.setTimeout = fn => { scheduled = fn; return 1; };
    globalThis.clearTimeout = () => {};
    try { fireDoc('selectionchange'); } finally { globalThis.setTimeout = prevSet; globalThis.clearTimeout = prevClear; }
    scheduled();
    await flush();
  }

  async function clickAndCheck(id, operation, extraCheck) {
    buttons[id].dispatch('click');
    await flush();
    assert.equal(buttons[id].getAttribute('aria-busy'), 'true', `${id} announces busy while its action is active`);
    assert(buttons[id].classList.contains('selection-action-active'), `${id} has the action highlight`);
    if (extraCheck) extraCheck();
    operation.resolve({ status: 'completed' });
    await flush();
    assert.equal(buttons[id].getAttribute('aria-busy'), 'false', `${id} clears busy after completion`);
    assert(!buttons[id].classList.contains('selection-action-active'), `${id} clears the action highlight after completion`);
  }

  let copyCalls = 0, translateCalls = 0, speakCalls = 0;
  globalThis.navigator.clipboard.writeText = () => { copyCalls++; return pending.copy.promise; };
  bridge.translation.open = () => { translateCalls++; return pending.translate.promise; };
  bridge.speech.speak = () => { speakCalls++; return pending.speak.promise; };

  await clickAndCheck('selection-copy', pending.copy, () => {
    buttons['selection-copy'].dispatch('click');
    assert.equal(copyCalls, 1, 'selection-copy ignores re-entrant click while busy');
  });
  assert.equal(state.readerSelection, null);
  assert.equal(buttons['selection-toolbar'].hidden, true);
  assert.equal(selectionCleared, true);
  assert.equal(toasts.length, 0, 'successful copy relies on Android clipboard feedback without an app toast');

  state.readerSelection = { kind: 'body', text: 'Hallo', languageTag: 'de-DE', storyId: 's', chapterId: 'c', versionId: 'v', start: 0, end: 5 };
  buttons['selection-toolbar'].hidden = false;
  await clickAndCheck('selection-translate', pending.translate, () => {
    buttons['selection-translate'].dispatch('click');
    assert.equal(translateCalls, 1, 'selection-translate ignores re-entrant click while busy');
  });
  await clickAndCheck('selection-speak', pending.speak, () => {
    buttons['selection-speak'].dispatch('click');
    assert.equal(speakCalls, 1, 'selection-speak ignores re-entrant click while busy');
  });
  await clickAndCheck('selection-define', pending.define);

  // Tapping Explain opens the bottom sheet without starting a request and clears native selection handles.
  let explainCalls = 0;
  let lastExplainQuestion = null;
  const baseExplainHandler = explainHandler;
  explainHandler = (kind, action, followUp, sel, onTaskStarted) => {
    explainCalls++;
    lastExplainQuestion = followUp;
    return baseExplainHandler(kind, action, followUp, sel, onTaskStarted);
  };
  selectionCleared = false;
  buttons['selection-explain'].dispatch('click');
  await flush();
  assert.equal(selectionCleared, true, 'Explain clears the native selection so mobile handles do not float over the sheet');
  assert.equal(state.readerSelection, null, 'Explain clears readerSelection once captured in the sheet draft');
  assert.equal(buttons['selection-toolbar'].hidden, true, 'Explain closes the selection toolbar when opening the sheet');
  assert.equal(dom.$('explain-dialog').open, true, 'Explain opens the bottom sheet');
  const quoteText = node => node.children.length
    ? node.children.map(child => child.textContent ?? child.nodeValue ?? '').join('')
    : node.textContent;
  assert.equal(quoteText(dom.$('explain-quote')), 'Hallo', 'Explain sheet quotes the selected passage');
  assert.equal(dom.$('explain-quote').children.some(child => child.className === 'help-highlight' && child.textContent === 'Hallo'), true, 'Explain sheet highlights the selected passage inside its context');
  assert.equal(dom.$('explain-submit').textContent, 'Explain', 'Empty question keeps Explain button label');
  assert.equal(explainCalls, 0, 'Opening the Explain sheet makes no AI request');
  assert.equal(dom.$('explain-chips').children.length, 4, 'Explain sheet renders a 2x2 grid of 4 suggested question buttons');

  // Typing updates the submit label; cancelling closes with no request.
  dom.$('explain-question').value = 'Custom question';
  dom.$('explain-question').dispatch('input');
  assert.equal(dom.$('explain-submit').textContent, 'Ask & Explain', 'Non-empty question updates submit label');
  dom.$('explain-cancel').dispatch('click');
  dom.$('explain-dialog').dispatch('close');
  assert.equal(dom.$('explain-dialog').open, false, 'Cancel closes the Explain sheet');
  assert.equal(explainCalls, 0, 'Cancelling the Explain sheet makes no AI request');

  // Tapping a quick-prompt button triggers the explanation immediately without copying into the textarea.
  state.readerSelection = { kind: 'body', text: 'Hallo', language: 'de', languageTag: 'de-DE', storyId: 's', chapterId: 'c', versionId: 'v', start: 0, end: 5 };
  buttons['selection-toolbar'].hidden = false;
  buttons['selection-explain'].dispatch('click');
  await flush();
  assert.equal(dom.$('explain-question').value, '', 'Re-opening clears previous question draft');
  const firstChip = dom.$('explain-chips').children[0];
  explainHandler = (_kind, _action, followUp, _sel, onTaskStarted) => {
    explainCalls++;
    lastExplainQuestion = followUp;
    assert.equal(firstChip.getAttribute('aria-busy'), 'true', 'Tapped chip stays busy until handoff');
    assert.equal(dom.$('explain-question').value, '', 'Tapped chip sends its prompt internally without copying into the textarea');
    onTaskStarted();
    return pending.generation.promise;
  };
  firstChip.dispatch('click');
  await flush();
  assert.equal(explainCalls, 1, 'Tapping a chip immediately starts the explanation');
  assert.equal(lastExplainQuestion, 'Phrase meaning', 'Chip sends its short label directly');
  assert.equal(firstChip.getAttribute('aria-busy'), 'false', 'Chip clears busy at AI task handoff');
  assert.equal(dom.$('explain-dialog').open, false, 'Explain sheet closes at AI task handoff');

  // Submitting with a blank question hands off to Explain with empty followUp.
  explainHandler = (kind, action, followUp, sel, onTaskStarted) => {
    explainCalls++;
    lastExplainQuestion = followUp;
    return baseExplainHandler(kind, action, followUp, sel, onTaskStarted);
  };
  state.readerSelection = { kind: 'body', text: 'Hallo', language: 'de', languageTag: 'de-DE', storyId: 's', chapterId: 'c', versionId: 'v', start: 0, end: 5 };
  buttons['selection-toolbar'].hidden = false;
  buttons['selection-explain'].dispatch('click');
  await flush();
  dom.$('explain-form').dispatch('submit');
  await flush();
  assert.equal(explainCalls, 2, 'Submitting the Explain sheet starts the explanation');
  assert.equal(lastExplainQuestion, '', 'Blank submission sends empty followUp');
  assert.equal(dom.$('explain-submit').getAttribute('aria-busy'), 'false', 'Explain submit clears at AI task handoff');
  assert(!dom.$('explain-submit').classList.contains('selection-action-active'), 'Explain submit is no longer highlighted during generation');
  assert.equal(dom.$('explain-dialog').open, false, 'Explain sheet closes at AI task handoff');
  pending.generation.resolve({});

  state.readerSelection = { kind: 'body', text: 'Hallo', language: 'de', languageTag: 'de-DE', storyId: 's', chapterId: 'c', versionId: 'v', start: 0, end: 5 };
  globalThis.navigator.clipboard.writeText = async text => { assert.equal(text, 'Hallo'); throw Error('clipboard denied'); };
  buttons['selection-toolbar'].hidden = false;
  buttons['selection-copy'].dispatch('click'); await flush();
  assert.equal(buttons['selection-toolbar'].hidden, false, 'failed copy keeps toolbar');
  assert.equal(state.readerSelection.text, 'Hallo', 'failed copy keeps selection');
  assert.equal(toasts.at(-1), 'Could not copy the selection.');

  const failedButton = buttons['selection-define'];
  const failedAction = deferred();
  defineHandler = () => failedAction.promise;
  let rejectedError = null;
  const onUnhandled = error => { rejectedError = error; };
  process.once('unhandledRejection', onUnhandled);
  failedButton.dispatch('click');
  await flush();
  assert.equal(failedButton.getAttribute('aria-busy'), 'true', 'failing action remains highlighted while pending');
  failedAction.reject(new Error('simulated failure'));
  await flush();
  process.removeListener('unhandledRejection', onUnhandled);
  assert.match(rejectedError?.message || '', /simulated failure/);
  assert.equal(failedButton.getAttribute('aria-busy'), 'false', 'failure clears busy state');
  assert(!failedButton.classList.contains('selection-action-active'), 'failure clears the action highlight');

  // Exercise production pointer handlers, including implicit touch capture releasing outside.
  const toolbar = buttons['selection-toolbar'];
  const pressed = buttons['selection-define'];
  pressed.disabled = false;
  pressed.getBoundingClientRect = () => ({ left: 10, right: 54, top: 10, bottom: 54 });
  const down = () => toolbar.dispatch('pointerdown', { button: 0, target: { closest: () => pressed } });
  down(); assert(pressed.classList.contains('selection-action-pressed'));
  fireDoc('pointerup', { clientX: 30, clientY: 30 }); assert(!pressed.classList.contains('selection-action-pressed'));
  let blocked = 0;
  const click = detail => toolbar.dispatch('click', { detail, preventDefault() { blocked++; }, stopPropagation() {} });
  click(1); assert.equal(blocked, 0);
  down(); fireDoc('pointerup', { clientX: 100, clientY: 30 }); click(1); assert.equal(blocked, 1);
  down(); fireDoc('pointercancel'); click(1); assert.equal(blocked, 2);
  assert(!pressed.classList.contains('selection-action-pressed'));
  click(0); assert.equal(blocked, 2, 'keyboard activation is not blocked by a previous cancelled pointer');
  down(); fireWin('blur'); assert(!pressed.classList.contains('selection-action-pressed'));

  // Toasts use the frontmost open dialog and retain the default duration elsewhere.
  const appSource = fs.readFileSync('js/app.js', 'utf8');
  let scheduled, parent;
  const toastClasses = new Set();
  const toastNode = { classList: { toggle: (name, on) => on ? toastClasses.add(name) : toastClasses.delete(name) }, children: [], append(...nodes) { this.children.push(...nodes); } };
  const made = tag => { const node = { tag, listeners: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(type, fn) { this.listeners[type] = fn; } }; return node; };
  const toastContext = {
    state: {}, localize: text => text, t: text => text, $: () => toastNode, clearTimeout() {}, setTimeout(fn, ms) { scheduled = { fn, ms }; },
    document: { createElement: made, querySelectorAll: () => [{ append() { throw Error('behind reader'); } }, { append(node) { parent = node; } }], body: { append() { throw Error('behind dialogs'); } } }
  };
  vm.createContext(toastContext);
  vm.runInContext(appSource.slice(appSource.indexOf('function toast('), appSource.indexOf('function setView(')), toastContext);
  toastContext.toast('Request cancelled'); assert.equal(parent, toastNode); assert.equal(scheduled.ms, 2600); assert.equal(toastNode.hidden, false);
  scheduled.fn(); assert.equal(toastNode.hidden, true);
  toastContext.toast('Request cancelled'); assert.equal(scheduled.ms, 2600);
  // An error toast never times out: it keeps its text and a × close until closed or replaced.
  scheduled = null; toastNode.children = [];
  toastContext.toast('Could not save', { error: true });
  assert.equal(scheduled, null, 'no timer for an error'); assert(toastClasses.has('toast-action')); assert.equal(toastNode.hidden, false);
  const [errorText, errorClose] = toastNode.children;
  assert.equal(errorText.textContent, 'Could not save'); assert.equal(errorClose.attrs['aria-label'], 'Close');
  errorClose.listeners.click(); assert.equal(toastNode.hidden, true);
  toastContext.toast('Saved'); assert(!toastClasses.has('toast-action'), 'a later toast is brief again'); assert.equal(scheduled.ms, 2600);

  // Explain handoff timing through production createReaderRequests: follows aiSession.start() and precedes ai.wait(id).
  {
    const reqStory = { id: 's', language: 'de', difficulty: 'A2', activePathId: 'p', chapters: [{ id: 'c', versions: [{ id: 'v', story: 'Hallo Welt.' }], help: [] }] };
    const reqState = { providerId: 'p', model: 'm', reasoning: '', models: [{ id: 'm' }], readerId: 's', stories: [reqStory], retryBrokenReplies: false };
    let startDeferred, waitDeferred, lastStartInput, lastLoadingFollowUp;
    bridge.ai.available = true;
    bridge.ai.providers = async () => ({ providers: [{ id: 'p', connected: true }] });
    bridge.ai.wait = () => waitDeferred.promise;
    bridge.ai.acknowledge = async () => {};
    const requests = createReaderRequests(deps({
      $: dom.$,
      LANGUAGES: { de: 'German' },
      state: reqState,
      runtime: { readerGeneration: null, pipeline: null, backgroundRun: null },
      aiSession: { start: args => { lastStartInput = JSON.parse(args.input); return startDeferred.promise; } },
      workspaceStorage: { assertWritable() {} },
      readerStory: () => reqStory,
      normalizeChapters: s => s.chapters,
      activeChapter: () => reqStory.chapters[0],
      activeVersion: () => reqStory.chapters[0].versions[0],
      readerPanel: () => ({ scrollTop: 0 }),
      overlappingHelp: () => [],
      helpContext: () => ({ before: '', after: '' }),
      createHelpLoading: (_action, followUp) => { lastLoadingFollowUp = followUp; return dom.document.createElement('div'); },
      resolvedHelpContext: () => ({}),
      savedFollowUps: () => [],
      validTextRange: (text, start, end) => Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end > start && end <= text.length
    }));
    let handoffs = 0;
    explainHandler = (kind, action, followUp, sel, onTaskStarted) =>
      requests.explainSelection(kind, action, followUp, sel, () => { handoffs++; onTaskStarted(); });

    // 1. Failed aiSession.start never triggers handoff and keeps the sheet open with the typed question.
    state.readerSelection = { kind: 'body', text: 'Hallo', language: 'de', languageTag: 'de-DE', storyId: 's', chapterId: 'c', versionId: 'v', start: 0, end: 5, profile: {} };
    buttons['selection-toolbar'].hidden = false;
    startDeferred = deferred(); waitDeferred = deferred();
    buttons['selection-explain'].dispatch('click');
    await flush();
    dom.$('explain-question').value = 'Why is this capitalized?';
    dom.$('explain-question').dispatch('input');
    dom.$('explain-form').dispatch('submit');
    await flush();
    assert.equal(dom.$('explain-submit').getAttribute('aria-busy'), 'true');
    assert.equal(dom.$('explain-dialog').open, true);
    startDeferred.reject(new Error('start failed'));
    await flush();
    assert.equal(handoffs, 0, 'Explain handoff does not fire if aiSession.start fails');
    assert.equal(dom.$('explain-submit').getAttribute('aria-busy'), 'false');
    assert.equal(dom.$('explain-dialog').open, true, 'Explain sheet stays open on start failure');
    assert.equal(dom.$('explain-question').value, 'Why is this capitalized?', 'Typed question is preserved on start failure');

    // 2. Successful aiSession.start hands off immediately while ai.wait is still pending, preserving the initial question.
    startDeferred = deferred(); waitDeferred = deferred();
    dom.$('explain-form').dispatch('submit');
    await flush();
    assert.equal(dom.$('explain-submit').getAttribute('aria-busy'), 'true', 'Explain submit stays busy until aiSession.start resolves');
    assert.equal(dom.$('explain-dialog').open, true, 'Explain sheet stays open until aiSession.start resolves');
    startDeferred.resolve('req-1');
    await flush();
    assert.equal(dom.$('explain-dialog').open, false, 'Explain handoff follows aiSession.start before ai.wait completes');
    assert.equal(dom.$('explain-submit').getAttribute('aria-busy'), 'false');
    assert(!dom.$('explain-submit').classList.contains('selection-action-active'));
    waitDeferred.resolve(JSON.stringify({ explanation: 'Hello' }));
    await flush();
    assert.equal(reqStory.chapters[0].help.length, 1);
    assert.equal(reqStory.chapters[0].help[0].followUp, 'Why is this capitalized?');

    // 3. Tapping a quick-prompt chip sends, displays, and saves its short label directly.
    reqStory.chapters[0].help = [];
    state.readerSelection = { kind: 'body', text: 'Hallo', language: 'de', languageTag: 'de-DE', storyId: 's', chapterId: 'c', versionId: 'v', start: 0, end: 5, profile: {} };
    buttons['selection-toolbar'].hidden = false;
    startDeferred = deferred(); waitDeferred = deferred();
    buttons['selection-explain'].dispatch('click');
    await flush();
    dom.$('explain-chips').children[0].dispatch('click');
    await flush();
    startDeferred.resolve('req-chip-1');
    await flush();
    waitDeferred.resolve(JSON.stringify({ explanation: 'Whole phrase meaning.' }));
    await flush();
    assert.equal(lastStartInput.followUp, 'Phrase meaning', 'AI receives the short chip label directly');
    assert.equal(lastLoadingFollowUp, 'Phrase meaning', 'Loading card shows the short chip label');
    assert.equal(reqStory.chapters[0].help[0].followUp, 'Phrase meaning', 'Saved explanation stores the short chip label');
  }

  // Explain sheet renders a single selected word inside its surrounding sentence with only that word highlighted.
  {
    const ctxDom = stubDom();
    const ctxState = {
      furigana: true,
      readerSelection: { kind: 'body', text: 'ihn', language: 'de', languageTag: 'de-DE', storyId: 's', chapterId: 'c', versionId: 'v', start: 10, end: 13 }
    };
    createReaderSelection(deps({
      $: ctxDom.$, state: ctxState, SPEECH_LANGUAGES: { de: 'de-DE' },
      readerStory: () => ({ id: 's', language: 'de' }),
      activeChapter: () => ({ id: 'c' }),
      activeVersion: () => ({ id: 'v', story: 'Ben sieht ihn am Fenster. Dann geht er.' }),
      sentenceContext: () => 'Ben sieht ihn am Fenster.',
      profileSnapshot: () => ({})
    }));
    ctxDom.$('selection-explain').dispatch('click');
    await flush();
    const parts = ctxDom.$('explain-quote').children;
    assert.equal(parts.map(part => part.textContent ?? part.nodeValue ?? '').join(''), 'Ben sieht ihn am Fenster.');
    const marks = parts.filter(part => part.className === 'help-highlight');
    assert.equal(marks.length, 1);
    assert.equal(marks[0].textContent, 'ihn');
  }

  // Per-language Explain chips match the expected 4 labels.
  for (const lang of ['de', 'en', 'ja', 'ru', 'es-CL', 'fr']) {
    const expectedLabels = lang === 'en'
      ? ['Phrase meaning', 'How it connects', 'Who does what?', 'Tone & nuance']
      : ['Phrase meaning', 'Why this form?', 'Who does what?', 'Tone & nuance'];
    assert.deepEqual(explainChipsFor(lang), expectedLabels, `${lang} uses expected chip labels`);
  }

  assert.match(fs.readFileSync('css/style.css', 'utf8'), /\.selection-toolbar button\.selection-action-active/);
  assert.match(fs.readFileSync('css/style.css', 'utf8'), /\.selection-toolbar button:focus-visible \{ outline:/);
  console.log('PASS selection action feedback, handoff timing, and shared-runner coverage');
})().catch(error => { console.error(error); process.exitCode = 1; });
