// First launch: choose the display language, then a short tutorial story that teaches the reader's own gestures (word
// note, explanation, press and hold), asks for a language and level as gaps in the text, and leads to an AI service.
// Settings replays it. The story is interface text (js/i18n), not a saved story: nothing here makes an AI request.
import { DISPLAY_LANGUAGES, appLanguage, resolveAppLanguage, t } from '../core/i18n.js';

// Shown before a catalog is loaded for the language being tapped, so each one carries its own wording.
const INTRO = {
  en: { title: 'Choose your language', next: 'Continue', phone: 'Phone language', restore: 'Restore from a file' },
  de: { title: 'Wähle deine Sprache', next: 'Weiter', phone: 'Sprache des Handys', restore: 'Aus Datei wiederherstellen' },
  es: { title: 'Elige tu idioma', next: 'Continuar', phone: 'Idioma del teléfono', restore: 'Restaurar desde un archivo' },
  fr: { title: 'Choisis ta langue', next: 'Continuer', phone: 'Langue du téléphone', restore: 'Restaurer depuis un fichier' },
  ja: { title: '言語を選んでください', next: '次へ', phone: '端末の言語', restore: 'ファイルから復元' },
  ru: { title: 'Выберите язык', next: 'Продолжить', phone: 'Язык телефона', restore: 'Восстановить из файла' }
};

// Only an install nobody has used yet starts here; one already set up, or that dismissed the setup, never does.
export function needsOnboarding(settings, stories) {
  if (settings.onboarding) return settings.onboarding === 'story';
  return !stories.length && settings.languageSetupDismissed !== true && !Object.keys(settings.targetLanguages || {}).length;
}

// Tutorial text: [word|note], {phrase|card}, *held word* and <gap>.
const TOKENS = /(\[[^\]]+\]|\{[^}]+\}|\*[^*]+\*|<(?:language|level)>[^\s\p{L}]*)/u;

export function createOnboarding({
  $, LANGUAGES, LEVELS, state, trySaveSettings, reload, aiOptions, connectAi, openAiSetup, openRestore, restoreAvailable,
  onLanguagesChanged, onFinish
}) {
  const dialog = $('onboarding-dialog'), story = $('onboarding-story'), below = $('onboarding-below'), note = $('onboarding-note');
  const toolbar = $('onboarding-toolbar');
  let chosen = 'en', replay = false, session = null, painted = 0, options = null, optionsRun = 0;
  const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const button = (className, text, run) => {
    const node = el('button', className, text);
    node.type = 'button';
    node.addEventListener('click', run);
    return node;
  };

  const NOTES = {
    book: () => t('a book of magic spells'),
    service: () => t('an AI that can write your stories, such as ChatGPT. You use your own account.'),
    key: () => t('a secret code from an AI service, such as Gemini, that lets LingoMage use your account there. Keep it private, like a password.')
  };
  const LEVEL_TEXT = () => [t('simple sentences'), t('short everyday texts'), t('everyday stories'), t('detailed stories'), t('complex stories'), t('almost any text')];

  const language = () => state.languageOrder.find(code => state.targetLanguages[code]) || '';
  const levels = code => LEVELS[code]?.levels || [];
  // Languages are written in lower case inside a sentence, except in German and English.
  const inSentence = name => ['es', 'fr', 'ru'].includes(appLanguage()) ? name.charAt(0).toLowerCase() + name.slice(1) : name;
  const levelIndex = () => levels(language()).findIndex(level => level.id === state.standardizedLevels[language()]);

  // 1 word and explanation, 2 press and hold, 3 language, 4 level, 5 AI service, 6 done.
  function step() {
    if (!session.read) return 1;
    if (!session.held) return 2;
    if (!language()) return 3;
    if (levelIndex() < 0) return 4;
    return state.aiConnected ? 6 : 5;
  }

  /* Text */
  function paragraph(text, fresh) {
    const node = el('p', fresh && !calm() ? 'onboarding-ink' : '');
    let index = 0;
    const add = child => { child.style.setProperty('--i', index++); node.append(child); return child; };
    for (const part of text.split(TOKENS)) {
      if (!part) continue;
      const body = part.slice(1, -1).split('|');
      if (part[0] === '[') {
        const word = add(button('gloss-note-trigger', body[0], () => showNote(word, body[1])));
        word.dataset.note = body[1];
      } else if (part[0] === '{') {
        add(pressable(el('mark', 'explained-expression', body[0]), () => openCard(body[1]))).dataset.card = body[1];
      } else if (part[0] === '*') {
        add(el('span', 'onboarding-hold', part.slice(1, -1)));
      } else if (part[0] === '<') {
        const end = part.indexOf('>') + 1, kept = add(el('span', 'onboarding-keep'));
        kept.append(gap(part.slice(1, end - 1)), part.slice(end));
      } else for (const piece of part.split(/(\s+)/)) {
        if (piece.trim()) add(el('span', '', piece)); else node.append(piece);
      }
    }
    return node;
  }
  // A <button> cannot break across lines inside a sentence.
  function pressable(node, run) {
    node.tabIndex = 0; node.setAttribute('role', 'button');
    node.addEventListener('click', run);
    node.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); run(); } });
    return node;
  }
  function gap(kind) {
    const filled = kind === 'language' ? (language() ? inSentence(t(LANGUAGES[language()])) : '')
      : levelIndex() >= 0 ? `${LEVEL_TEXT()[levelIndex()]} (${state.standardizedLevels[language()]})` : '';
    // A choice made here can be taken back by tapping it; one made earlier is changed in My languages.
    const own = filled && session.picked[kind];
    const node = el('span', `onboarding-gap${filled ? ' is-filled' : ''}`, filled);
    if (own) pressable(node, () => undo(kind));
    if (!filled) node.setAttribute('aria-label', t('Gap'));
    if (own) node.setAttribute('aria-label', t('{answer}. Change', { answer: filled }));
    node.dataset.gap = kind;
    return node;
  }

  /* Page */
  function paint({ focus = '' } = {}) {
    closeNote(); hideToolbar();
    const now = step(), fresh = now > painted;
    painted = now;
    const text = [t('Mia finds an old [grimoire|book] in her grandmother’s attic. The house has been empty for years. Still, {the ink on the first page is wet|ink}.')];
    if (now >= 2) text.push(t('She runs a finger along the line, and the letters *shiver*.'));
    if (now >= 3) text.push(t('New words appear on the page: “I write stories for whoever opens me. You want to read in <language>.”'));
    if (now >= 4) text.push(t('“And you can already read <level>.”'));
    if (now >= 5) text.push(t('“{language}, good. To write you a story, I need an [AI service|service], through your account or an [API key|key]. {Connect one and I’ll begin|connect}.”', { language: t(LANGUAGES[language()]) }));
    if (now === 6) text.push(t('The ink begins to move.'));
    // A paragraph is written once: painting the same step again shows it without the animation.
    story.replaceChildren(...text.map((item, index) => paragraph(item, fresh && index === text.length - 1)));
    story.lang = appLanguage();
    if (session.explained && session.tried) markHeld(now === 2);
    if (now === 5 && !options) loadOptions(); // ready before the card opens
    const stage = now < 3 ? 1 : now < 5 ? 2 : 3;
    [...$('onboarding-progress').children].forEach((dot, index) => dot.classList.toggle('is-on', index < stage));
    $('onboarding-progress').setAttribute('aria-label', t('Part {n} of {m}', { n: stage, m: 3 }));
    below.replaceChildren(...controls(now));
    point();
    const target = focus === 'card' ? below.querySelector('.help-card') : null;
    target?.focus({ preventScroll: true });
    if (target || (fresh && now > 1)) reveal(below.lastElementChild);
  }
  const reveal = node => node?.scrollIntoView({ block: 'end', behavior: calm() ? 'auto' : 'smooth' });
  function hint(text) { const node = el('p', 'onboarding-hint', text); node.setAttribute('role', 'status'); return node; }
  function card(quote, ...content) {
    const node = el('article', 'help-card reveal-pulse');
    node.tabIndex = -1;
    node.append(el('p', 'onboarding-quote', quote), ...content);
    return node;
  }
  const back = run => button('primary-btn onboarding-next', t('Back to the story'), run);
  const quoteOf = id => story.querySelector(`[data-card="${id}"]`)?.textContent || '';

  function controls(now) {
    if (now === 1) return session.ink
      ? [card(quoteOf('ink'), el('p', '', t('Someone was writing here just now, even though nobody lives in the house.')),
        el('p', 'helper', t('This is an explanation. In every story, explanations wait below the text.')), back(() => { session.read = true; paint(); }))]
      : [hint(session.noted ? t('Now tap the highlighted words.') : t('Tap the underlined word to see what it means.'))];
    if (now === 2) return session.explained
      ? [card(story.querySelector('.onboarding-hold').textContent, el('p', '', t('They tremble as if they were cold or afraid. The book seems to be alive.')),
        el('p', 'helper', t('With an AI service, this works for any word or sentence. Define adds a short note instead.')), back(() => { session.held = true; paint(); }))]
      : [hint(t('Your turn: press and hold “{word}”, then tap Explain.', { word: story.querySelector('.onboarding-hold').textContent })),
        button('onboarding-link', t('Continue without trying'), () => { session.held = true; paint(); })];
    if (now === 3) {
      // The language someone reads the app in comes last: it is the least likely one to learn.
      const codes = Object.keys(LANGUAGES).sort((a, b) => a.startsWith(appLanguage()) - b.startsWith(appLanguage()));
      return [hint(t('Fill the gap: what do you want to learn?')), choices('', codes.map(code => ({ label: inSentence(t(LANGUAGES[code])), run: () => pickLanguage(code) })))];
    }
    if (now === 4) {
      const script = { ja: t('You need to read hiragana and katakana.'), ru: t('You need to read Cyrillic.') }[language()];
      return [hint(t('Fill the gap: what fits you best?')), ...(script ? [el('p', 'helper onboarding-script', script)] : []),
        choices('is-levels', levels(language()).map((level, index) => ({ code: level.id, label: LEVEL_TEXT()[index], run: () => pickLevel(level.id) })))];
    }
    if (now === 5) return session.connect ? [connectCard()] : [hint(t('Tap the highlighted words to connect.'))];
    const lines = el('div', 'onboarding-lines'); lines.setAttribute('aria-hidden', 'true');
    lines.append(el('span'), el('span'), el('span'));
    return [lines, button('primary-btn onboarding-next', state.stories.length ? t('Create a story') : t('Write my first story'), () => finish())];
  }
  // One thing glows at a time: whatever continues the story.
  function point() {
    const now = step();
    const next = now === 1 && !session.ink ? story.querySelector(session.noted ? '[data-card="ink"]' : '[data-note="book"]')
      : now === 2 && !session.explained ? story.querySelector('.onboarding-hold')
        : now === 3 ? story.querySelector('[data-gap="language"]') : now === 4 ? story.querySelector('[data-gap="level"]')
          : now === 5 && !session.connect ? story.querySelector('[data-card="connect"]') : null;
    story.querySelectorAll('.onboarding-next').forEach(node => node.classList.remove('onboarding-next'));
    next?.classList.add('onboarding-next');
  }

  /* Word note and explanation cards */
  function showNote(trigger, id) {
    const open = trigger.getAttribute('aria-expanded') === 'true';
    closeNote();
    if (open) return;
    const entry = el('p', 'word-note-entry');
    entry.append(el('strong', '', trigger.textContent), el('span', '', NOTES[id]()));
    note.replaceChildren(entry); note.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    const rect = trigger.getBoundingClientRect();
    note.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - note.offsetWidth - 12))}px`;
    // Above the word where it fits: below, it would cover the words the tutorial asks for next.
    const above = rect.top - note.offsetHeight - 8;
    note.style.top = `${above >= 12 ? above : rect.bottom + 8}px`;
    if (id === 'book' && step() === 1 && !session.noted) { session.noted = true; below.replaceChildren(...controls(1)); point(); }
  }
  function closeNote() {
    if (note.hidden) return false;
    note.hidden = true;
    story.querySelector('[aria-expanded="true"]')?.removeAttribute('aria-expanded');
    return true;
  }
  function openCard(id) {
    closeNote();
    if (id === 'ink' && step() === 1) { session.ink = true; paint({ focus: 'card' }); }
    else if (id === 'connect' && step() === 5) { session.connect = true; loadOptions(); paint({ focus: 'card' }); }
  }

  /* Press and hold: the browser's own selection with the reader's toolbar, whose Explain answers without AI. */
  function markHeld(pulse) {
    const held = story.querySelector('.onboarding-hold');
    held.classList.add('explained-expression'); held.classList.toggle('mark-pulse', pulse);
  }
  function heldSelection() {
    const held = story.querySelector('.onboarding-hold'), selection = window.getSelection?.();
    if (!dialog.open || !session || $('onboarding-reader').hidden || step() !== 2 || session.explained || !held || !selection || selection.isCollapsed || !selection.rangeCount) return null;
    return selection.getRangeAt(0).intersectsNode(held) ? held : null;
  }
  function hideToolbar() { toolbar.hidden = true; }
  function syncToolbar() {
    const held = heldSelection();
    if (!held) { hideToolbar(); return; }
    toolbar.hidden = false;
    const rect = held.getBoundingClientRect(), width = toolbar.offsetWidth, height = toolbar.offsetHeight;
    toolbar.style.left = `${Math.max(8, Math.min(window.innerWidth - width - 8, rect.left + rect.width / 2 - width / 2))}px`;
    toolbar.style.top = `${rect.top - height - 10 >= 8 ? rect.top - height - 10 : rect.bottom + 36}px`;
  }
  let selectionTimer = 0;
  document.addEventListener('selectionchange', () => { clearTimeout(selectionTimer); selectionTimer = setTimeout(syncToolbar, 180); });
  toolbar.addEventListener('pointerdown', event => event.preventDefault()); // keeps the selection
  $('onboarding-scroll').addEventListener('scroll', () => { closeNote(); if (!toolbar.hidden) syncToolbar(); }, { passive: true });
  $('onboarding-explain').addEventListener('click', () => {
    if (!heldSelection()) return;
    window.getSelection().removeAllRanges();
    session.explained = session.tried = true;
    paint({ focus: 'card' });
  });

  /* Gaps */
  function choices(className, items) {
    const group = el('div', `onboarding-choices ${className}`.trim());
    group.setAttribute('role', 'group');
    for (const item of items) {
      const choice = button('onboarding-choice', undefined, () => fly(choice, item.label, item.run));
      if (item.code) choice.append(el('b', '', item.code));
      choice.append(el('span', '', item.label));
      group.append(choice);
    }
    return group;
  }
  let flying = false;
  function fly(from, label, done) {
    const target = story.querySelector('.onboarding-gap:not(.is-filled)');
    if (flying) return;
    if (calm() || !target) { done(); return; }
    flying = true;
    const start = from.getBoundingClientRect(), end = target.getBoundingClientRect(), ghost = el('span', 'onboarding-fly', label);
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.left = `${start.left}px`; ghost.style.top = `${start.top}px`;
    dialog.append(ghost); from.classList.add('is-taken');
    ghost.getBoundingClientRect();
    ghost.style.transform = `translate(${end.left - start.left}px, ${end.top - start.top - 6}px)`;
    setTimeout(() => { flying = false; ghost.remove(); if (dialog.open) done(); }, 420);
  }
  function save() { const saved = trySaveSettings(); onLanguagesChanged(language()); return saved; }
  function pickLanguage(code) {
    state.targetLanguages[code] = 'enabled';
    state.languageOrder = [code, ...state.languageOrder.filter(item => item !== code)];
    session.picked.language = true;
    save(); paint();
  }
  function pickLevel(id) {
    state.standardizedLevels[language()] = id;
    session.picked.level = true;
    save(); paint();
  }
  function undo(kind) {
    const code = language();
    if (session.picked.level) { delete state.standardizedLevels[code]; session.picked.level = false; }
    if (kind === 'language') { delete state.targetLanguages[code]; session.picked.language = false; }
    session.connect = false;
    painted = 0; save(); paint();
  }

  /* AI service */
  async function loadOptions() {
    const run = ++optionsRun;
    const found = await aiOptions();
    if (run !== optionsRun) return;
    options = found;
    if (dialog.open && session && step() === 5 && session.connect) { below.replaceChildren(...controls(5)); reveal(below.lastElementChild); }
  }
  function connectCard() {
    const content = [el('p', 'helper', t('LingoMage sends your prompts, selected text and story context to the service you add. Requests can use your plan or credits there.'))];
    if (options?.rows) {
      const list = el('div', 'service-picker-list');
      for (const row of options.rows) { row.addEventListener('click', () => connectAi(row.dataset.service)); list.append(row); }
      content.push(list);
    } else if (options?.canOpen) content.push(button('primary-btn', t('Set up AI'), () => openAiSetup()));
    else if (options) content.push(el('p', '', t('Open App² → Settings → AI, then connect an AI service. Return here when it’s ready.')));
    return card(quoteOf('connect'), ...content, button('onboarding-link', t('Not now'), () => finish()));
  }

  /* Display language */
  function paintLanguages() {
    const intro = INTRO[chosen], phone = resolveAppLanguage('auto');
    const title = $('onboarding-language-title');
    title.textContent = intro.title; title.lang = chosen;
    $('onboarding-language-next').textContent = intro.next; $('onboarding-language-next').lang = chosen;
    $('onboarding-restore').textContent = intro.restore; $('onboarding-restore').lang = chosen;
    const codes = [phone, ...Object.keys(DISPLAY_LANGUAGES).filter(code => code !== phone)];
    $('onboarding-languages').replaceChildren(...codes.map(code => {
      const row = button('onboarding-language', undefined, () => { chosen = code; paintLanguages(); $('onboarding-languages').querySelector('[aria-pressed="true"]')?.focus(); });
      row.lang = code; row.setAttribute('aria-pressed', String(code === chosen));
      row.append(el('span', '', DISPLAY_LANGUAGES[code]));
      if (code === phone) { const tag = el('small', '', intro.phone); tag.lang = chosen; row.append(tag); }
      return row;
    }));
  }
  function show(page) {
    $('onboarding-language').hidden = page !== 'language';
    $('onboarding-reader').hidden = page !== 'story';
    $('onboarding-scroll').scrollTop = 0;
    if (page === 'language') { paintLanguages(); restoreAvailable().then(available => { $('onboarding-restore').hidden = !available; }, () => {}); }
    else { painted = 0; paint(); $('onboarding-title').focus({ preventScroll: true }); }
  }
  $('onboarding-language-next').addEventListener('click', () => {
    const phone = resolveAppLanguage('auto');
    // The phone's language stays automatic, so it follows the phone later.
    state.appLanguage = chosen === phone ? 'auto' : chosen;
    state.onboarding = 'story';
    const saved = trySaveSettings();
    // The interface is built once per page (display-language.js); the story opens after the reload.
    if (saved && chosen !== appLanguage()) reload(); else show('story');
  });
  $('onboarding-restore').addEventListener('click', () => openRestore());

  /* Opening and closing */
  const blank = () => ({ noted: false, ink: false, read: false, explained: false, tried: false, held: false, connect: false, picked: { language: false, level: false } });
  function open({ again = false } = {}) {
    if (state.storageBlocked) return;
    replay = again; session = blank(); options = null; chosen = appLanguage();
    // Interrupted after choosing a language: the reading part is done.
    if (!again && language()) { session.noted = session.ink = session.read = session.explained = session.held = true; session.picked = { language: true, level: levelIndex() >= 0 }; }
    if (!dialog.open) dialog.showModal();
    show(again || state.onboarding === 'story' ? 'story' : 'language');
  }
  function finish(leave = true) {
    closeNote(); hideToolbar(); window.getSelection?.()?.removeAllRanges();
    const first = state.onboarding !== 'done';
    state.onboarding = 'done';
    if (first) trySaveSettings();
    dialog.close();
    onFinish({ language: language(), leave });
  }
  // Back closes a note, then returns to the display languages, or to Settings when replaying.
  function stepBack() {
    if (closeNote()) return;
    if (!toolbar.hidden) { window.getSelection()?.removeAllRanges(); hideToolbar(); return; }
    if (replay) finish(false);
    else if (!$('onboarding-reader').hidden) show('language');
  }
  dialog.addEventListener('cancel', event => { event.preventDefault(); stepBack(); });
  // A press outside an open note only closes it, except on the words the tutorial points at.
  dialog.addEventListener('pointerdown', event => { if (!event.target.closest?.('#onboarding-note, .gloss-note-trigger')) closeNote(); });
  $('onboarding-skip').addEventListener('click', () => finish(!replay));

  return {
    open,
    // An AI service was connected or removed.
    sync() { if (dialog.open && session && !$('onboarding-reader').hidden) { if (step() !== painted) paint(); else if (session.connect) loadOptions(); } },
    canGoBack: () => dialog.open && ($('onboarding-language').hidden || !note.hidden),
    back: stepBack
  };
}
