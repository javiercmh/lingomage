// First launch: choose the display language, then a short tutorial story that teaches the reader's own gestures (word
// note, explanation, press and hold to Define and to Explain), asks for a language and level as gaps in the text, and leads to an AI service.
// Settings replays it. The story is interface text (js/i18n), not a saved story: nothing here makes an AI request.
import { DISPLAY_LANGUAGES, appLanguage, resolveAppLanguage, t } from '../core/i18n.js';
import { createShowInTextButton, helpContext, renderHighlightedText } from '../reader/help-context.js';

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

// Tutorial text: [word|note], {phrase|card}, *words to press and hold|define or explain* and <gap>.
const TOKENS = /(\[[^\]]+\]|\{[^}]+\}|\*[^*]+\*|<(?:language|level)>[^\s\p{L}]*)/u;

export function createOnboarding({
  $, LANGUAGES, LEVELS, state, trySaveSettings, reload, aiOptions, connectAi, openAiSetup, openRestore, restoreAvailable,
  onLanguagesChanged, onFinish
}) {
  const dialog = $('onboarding-dialog'), story = $('onboarding-story'), rest = $('onboarding-rest'), below = $('onboarding-below'), help = $('onboarding-help'), note = $('onboarding-note');
  const toolbar = $('onboarding-toolbar');
  let editing = null, chosen = 'en', replay = false, session = null, painted = 0, options = null, optionsRun = 0;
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
    shiver: () => t('tremble, as if from cold or fear'),
    service: () => t('an AI that can write your stories, such as ChatGPT. You use your own account.')
  };
  const LEVEL_TEXT = () => [t('simple sentences'), t('short everyday texts'), t('everyday stories'), t('detailed stories'), t('complex stories'), t('almost any text')];

  // In the order they were chosen; Create starts with the first.
  const languages = () => state.languageOrder.filter(code => state.targetLanguages[code]);
  const levels = code => LEVELS[code]?.levels || [];
  // Languages are written in lower case inside a sentence, except in German and English.
  const inSentence = name => ['es', 'fr', 'ru'].includes(appLanguage()) ? name.charAt(0).toLowerCase() + name.slice(1) : name;
  const levelIndex = code => levels(code).findIndex(level => level.id === state.standardizedLevels[code]);
  // The next language whose level this run has not asked yet; one from before is asked too, with its level marked.
  const unanswered = () => languages().find(code => !session.answered.has(code));
  const languageList = () => new Intl.ListFormat(appLanguage(), { type: 'conjunction' }).format(languages().map(code => inSentence(t(LANGUAGES[code]))));

  // 1 word and explanation, 2 Define a word, 3 Explain a phrase, 4 languages, 5 their levels, 6 AI service, 7 done.
  // The story never gets shorter: once the levels are done (`settled`), changing an answer happens inside the text.
  function step() {
    if (!session.read) return 1;
    if (!session.held) return 2;
    if (!session.told) return 3;
    if (!session.chosen) return 4;
    if (!session.settled && (unanswered() || session.changing)) return 5;
    return session.ready && state.aiConnected ? 7 : 6;
  }

  /* Text */
  function paragraph({ text, code }, fresh) {
    const node = el('p', fresh && !calm() ? 'onboarding-ink' : '');
    let index = 0;
    const add = child => { child.style.setProperty('--i', index++); node.append(child); return child; };
    for (const part of text.split(TOKENS)) {
      if (!part) continue;
      const [words, id] = part.slice(1, -1).split('|');
      if (part[0] === '[') noteWord(words, id, add);
      else if (part[0] === '{') cardPhrase(words, id, add);
      else if (part[0] === '*') {
        // Once defined or explained, the words look and work as they do in a story.
        if (id === 'define' && session.defined) noteWord(words, 'shiver', add);
        else if (id === 'explain' && session.explained) cardPhrase(words, 'breath', add);
        else add(el('span', 'onboarding-hold', words)).dataset.hold = id;
      } else if (part[0] === '<') {
        const end = part.indexOf('>') + 1, kept = add(el('span', 'onboarding-keep'));
        kept.append(gap(part.slice(1, end - 1), code), part.slice(end));
      } else for (const piece of part.split(/(\s+)/)) {
        if (piece.trim()) add(el('span', '', piece)); else node.append(piece);
      }
    }
    return node;
  }
  function noteWord(words, id, add) {
    const word = add(button('gloss-note-trigger', words, () => showNote(word, id)));
    word.dataset.note = id;
  }
  function cardPhrase(words, id, add) {
    add(pressable(el('mark', 'explained-expression', words), () => openCard(id))).dataset.card = id;
  }
  // A <button> cannot break across lines inside a sentence.
  function pressable(node, run) {
    node.tabIndex = 0; node.setAttribute('role', 'button');
    node.addEventListener('click', run);
    node.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); run(); } });
    return node;
  }
  function gap(kind, code) {
    const filled = kind === 'language' ? languageList()
      : levelIndex(code) >= 0 && session.answered.has(code) && code !== session.changing ? `${LEVEL_TEXT()[levelIndex(code)]} (${state.standardizedLevels[code]})` : '';
    // Every answer can be changed; while the languages are open, their choices are already shown.
    const own = filled && (kind !== 'language' || (session.chosen && session.changing !== 'language'));
    const node = el('span', `onboarding-gap${filled ? ' is-filled' : ''}`, filled);
    if (own) pressable(node, () => change(kind, code));
    if (!filled) node.setAttribute('aria-label', t('Gap'));
    if (own) node.setAttribute('aria-label', t('{answer}. Change', { answer: filled }));
    node.dataset.gap = kind;
    if (code) node.dataset.code = code;
    return node;
  }

  /* Page */
  // The whole story: one paragraph for each step, and one level sentence for each language.
  function pages() {
    const codes = languages(), list = languageList(), opening = list ? list.charAt(0).toUpperCase() + list.slice(1) : '…';
    return [
      t('Mia finds an old [grimoire|book] in her grandmother’s attic. The house has been empty for years. Still, {the ink on the first page is wet|ink}.'),
      t('She runs a finger along the line, and the letters *shiver|define*.'),
      t('The whole house *holds its breath|explain*.'),
      t('New words appear on the page: “I write stories for whoever opens me. You want to read in <language>.”'),
      ...(codes.length < 2 ? [{ text: t('“And you can already read <level>.”'), code: codes[0] }]
        : codes.map(code => ({ text: t('“In {language}, you can already read <level>.”', { language: appLanguage() === 'ru' ? t(LANGUAGES[code]) : inSentence(t(LANGUAGES[code])) }), code }))),
      (session.already ? t('“{language}, good. To write you a story, I need an [AI service|service], through your account or an {API key|key}. You have already connected one, so I can begin.”', { language: opening })
        : t('“{language}, good. To write you a story, I need an [AI service|service], through your account or an {API key|key}. {Connect one and I’ll begin|connect}.”', { language: opening })),
      t('The ink begins to move.')
    ].map(item => typeof item === 'string' ? { text: item } : item);
  }
  // How many paragraphs have been reached.
  function reached() {
    const now = step(), codes = languages(), last = Math.max(0, codes.length - 1);
    return now < 5 ? now : now === 5 ? 5 + (unanswered() ? codes.indexOf(unanswered()) : last) : now + last;
  }
  const plain = text => text.replace(/[[{*]([^|\]}*]+)\|\w+[\]}*]/g, '$1').replace(/<\w+>/g, '………');
  // `quiet` repaints in place: nothing is written anew and the page does not move.
  function paint({ focus = '', still = false, quiet = false } = {}) {
    closeNote(); hideToolbar();
    if (step() >= 6) {
      session.settled = true;
      // A language added afterwards is asked for its level where its sentence stands.
      if (!session.changing) session.changing = unanswered() || '';
      if (step() === 6 && !session.connect) session.already = state.aiConnected === true;
    }
    const now = step(), count = reached(), fresh = !quiet && count > painted;
    painted = count;
    const text = pages(), shown = text.slice(0, count);
    // A paragraph is written once: painting the same step again shows it without the animation.
    story.replaceChildren(...shown.map((item, index) => paragraph(item, fresh && index === shown.length - 1)));
    editing = null;
    if (session.changing) {
      // The choices open right below the sentence being changed; the rest of the story stays where it is.
      const at = session.changing === 'language' ? 3 : 4 + languages().indexOf(session.changing);
      editing = el('div', 'onboarding-below onboarding-editing');
      editing.append(...(session.changing === 'language' ? languageControls() : levelControls(session.changing)));
      story.replaceChildren(...[...story.children].flatMap((node, index) => index === at ? [node, editing] : [node]));
    }
    story.lang = appLanguage();
    // What is still to come is blurred. It makes the page as long as a real one, so explanations are below the fold;
    // the opening is repeated only for its length.
    rest.replaceChildren(...(now === 7 ? [] : [...text.slice(count), ...text.slice(0, 2)]).map(item => el('p', '', plain(item.text))));
    if (now === 6 && !options) loadOptions(); // ready before the card opens
    const stage = now < 4 ? 1 : now < 6 ? 2 : 3;
    [...$('onboarding-progress').children].forEach((dot, index) => dot.classList.toggle('is-on', index < stage));
    $('onboarding-progress').setAttribute('aria-label', t('Part {n} of {m}', { n: stage, m: 3 }));
    below.replaceChildren(...(editing ? [] : controls(now)));
    paintHelp(focus);
    point();
    if (focus) revealHelp(focus);
    else if (fresh && now > 1 && !still) reveal(below.lastElementChild);
  }
  const reveal = (node, block = 'end') => node?.scrollIntoView({ block, behavior: calm() ? 'auto' : 'smooth' });
  function hint(text) { const node = el('p', 'onboarding-hint', text); node.setAttribute('role', 'status'); return node; }

  /* Explanations: the reader's own cards, kept below the text in the order of their passages. */
  const passage = id => story.querySelector(`[data-card="${id}"]`);
  function card(id, ...content) {
    const node = el('article', 'help-card'), marker = new RegExp(`[{*]([^|{*]+)\\|${id === 'breath' ? 'explain' : id}[}*]`);
    node.tabIndex = -1; node.dataset.help = id;
    const source = pages().find(item => marker.test(item.text)).text, [marked, words] = source.match(marker);
    const text = plain(source), start = plain(source.slice(0, source.indexOf(marked))).length, end = start + words.length;
    const found = helpContext(text, start, end), from = start - found.selectionStart;
    const quote = el('p', 'help-quote story-text'); quote.lang = appLanguage();
    renderHighlightedText(quote, text, null, start, end, from + found.sentence.length - found.sentence.trimStart().length, from + found.sentence.length);
    const context = el('div', 'help-context'), footer = el('div', 'help-context-footer');
    footer.append(createShowInTextButton(words, () => backToStory(id)));
    context.append(quote, footer);
    node.append(context, ...content);
    return node;
  }
  // What a saved explanation offers in the reader; both need an AI service, so here they only show where they are.
  function actions() {
    const row = el('div', 'help-actions');
    for (const label of [t('Explain further'), t('Generate examples')]) { const item = button('small-btn', label, () => {}); item.disabled = true; row.append(item); }
    return row;
  }
  function paintHelp(fresh = '') {
    const cards = [];
    if (session.ink) cards.push(card('ink', el('p', '', t('The ink has not dried yet. So someone was writing here just now, even though nobody lives in the house.')), actions()));
    if (session.explained) cards.push(card('breath', el('p', '', t('Everything is suddenly quiet and still, like a person who stops breathing to listen. The house seems to wait for what comes next.')), actions()));
    if (session.key && step() >= 6) cards.push(card('key', el('p', '', t('A secret code from an AI service, such as Gemini or OpenRouter, that lets LingoMage use your account there. Keep it private, like a password.')), el('p', '', t('It is not a subscription. With a subscription, such as ChatGPT Plus, you sign in and pay the same every month. With an API key, you usually pay only for what you use, and some services include a free amount.')), actions()));
    if (session.connect && step() === 6 && !session.already) cards.push(connectCard());
    cards.find(node => node.dataset.help === fresh)?.classList.add('reveal-pulse');
    // The way back that every explanation in a story has is the one to learn.
    cards.find(node => node.dataset.help === (waiting() || session.reading))?.querySelector('.help-show-in-text').classList.add('onboarding-next');
    const lesson = waiting() === 'ink' ? t('This is an explanation. In every story, explanations wait below the text.')
      : waiting() === 'breath' ? t('With an AI service, you can define any word and explain any phrase or sentence.') : '';
    help.hidden = !cards.length;
    help.replaceChildren(el('h3', '', t('Explanations')), ...cards,
      ...(lesson ? [el('p', 'helper', lesson)] : []));
  }
  // The explanation the story waits for: returning from it continues.
  const waiting = () => step() === 1 && session.ink ? 'ink' : step() === 3 && session.explained ? 'breath' : '';
  function backToStory(id) {
    session.reading = '';
    help.querySelector('.onboarding-next')?.classList.remove('onboarding-next');
    if (id && id === waiting()) { session[id === 'ink' ? 'read' : 'told'] = true; paint(); return; }
    const mark = passage(id);
    reveal(mark, 'center');
    point();
    mark.classList.remove('mark-pulse'); mark.getBoundingClientRect(); mark.classList.add('mark-pulse');
  }
  function revealHelp(id) {
    const node = help.querySelector(`[data-help="${id}"]`), end = help.lastElementChild;
    if (!node) return;
    node.focus({ preventScroll: true });
    // As much as fits, down to what continues the story; a longer card starts at its top.
    const tall = end.getBoundingClientRect().bottom - node.getBoundingClientRect().top > $('onboarding-scroll').clientHeight - 40;
    if (tall) reveal(node, 'start'); else reveal(end);
  }

  function controls(now) {
    if (now === 1) return session.ink ? [] : [hint(session.noted ? t('Now tap the highlighted words.') : t('Tap the underlined word to see what it means.'))];
    if (now === 2 || now === 3) {
      if (session.explained) return [];
      const words = story.querySelector(`[data-hold="${now === 2 ? 'define' : 'explain'}"]`).textContent;
      return [hint(now === 2 ? t('Your turn: press and hold “{word}”, then tap Define.', { word: words })
        : t('Now a phrase: press and hold a word in “{phrase}”, drag the ends to select it all, then tap Explain.', { phrase: words })),
      button('onboarding-link', t('Continue without trying'), () => { closeNote(); session.held = session.told = true; paint(); })];
    }
    if (now === 4) return languageControls();
    if (now === 5) return levelControls(unanswered());
    if (now === 6 && session.already) return [changeable(), button('primary-btn', INTRO[appLanguage()].next, () => { session.ready = true; paint(); })];
    if (now === 6) return [hint(t('Tap “{phrase}” to choose a service.', { phrase: passage('connect').textContent })), changeable()];
    const lines = el('div', 'onboarding-lines'); lines.setAttribute('aria-hidden', 'true');
    lines.append(el('span'), el('span'), el('span'));
    return [lines, changeable(), ...(languages().length > 1 ? [el('p', 'helper onboarding-script', t('Each story is in one language. You choose it in Create.'))] : []),
      button('primary-btn onboarding-next', state.stories.length ? t('Create a story') : t('Write my first story'), () => finish())];
  }
  function languageControls() {
    // The language someone reads the app in comes last: it is the least likely one to learn.
    const codes = Object.keys(LANGUAGES).sort((a, b) => a.startsWith(appLanguage()) - b.startsWith(appLanguage()));
    const next = button('primary-btn', INTRO[appLanguage()].next, () => answer(() => { session.chosen = true; }));
    next.disabled = !languages().length;
    return [hint(t('Fill the gap: what do you want to learn? You can choose several.')),
      choices('', '[data-gap="language"]', codes.map(code => ({ id: code, pressed: !!state.targetLanguages[code], label: inSentence(t(LANGUAGES[code])), run: () => toggleLanguage(code) }))), next];
  }
  function levelControls(code) {
    const script = { ja: t('You need to read hiragana and katakana.'), ru: t('You need to read Cyrillic.') }[code];
    return [hint(t('Fill the gap: what fits you best?')), ...(script ? [el('p', 'helper onboarding-script', script)] : []),
      choices('is-levels', `[data-gap="level"][data-code="${code}"]`, levels(code).map((level, index) => ({ code: level.id, pressed: level.id === state.standardizedLevels[code], label: LEVEL_TEXT()[index],
        run: () => answer(() => { state.standardizedLevels[code] = level.id; session.answered.add(code); save(); }) })))];
  }
  const changeable = () => el('p', 'helper onboarding-script', t('To change a language or level, tap it in the text.'));
  // One thing glows at a time: whatever continues the story.
  function point() {
    const now = step(), asked = session.changing || (now === 4 ? 'language' : now === 5 ? unanswered() : '');
    const next = now === 1 && !session.ink ? story.querySelector(session.noted ? '[data-card="ink"]' : '[data-note="book"]')
      : now === 2 || (now === 3 && !session.explained) ? story.querySelector('[data-hold]')
        : asked === 'language' ? (languages().length ? (editing || below).querySelector('.primary-btn') : story.querySelector('[data-gap="language"]'))
          : asked ? story.querySelector(`[data-gap="level"][data-code="${asked}"]`)
            : now === 6 && session.already ? below.querySelector('.primary-btn')
              : now === 6 && !session.connect && !session.reading ? story.querySelector('[data-card="connect"]') : null;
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
    if (id === 'ink' && step() === 1) { session.ink = true; paint({ focus: id }); }
    else if (id === 'key' && step() >= 6) { session.key = true; session.reading = id; paint({ focus: id }); }
    else if (id === 'connect' && step() === 6) { session.connect = true; session.reading = ''; loadOptions(); paint({ focus: id }); }
    else revealHelp(id);
  }

  /* Press and hold: the browser's own selection with the reader's toolbar, whose actions answer without AI. */
  function heldSelection() {
    const held = story.querySelector('[data-hold]'), selection = window.getSelection?.(), now = session && step();
    if (!dialog.open || $('onboarding-reader').hidden || (now !== 2 && now !== 3) || !held || !selection || selection.isCollapsed || !selection.rangeCount) return null;
    // Part of a phrase is enough: dragging the ends is hard for some, and the answer is about the whole phrase.
    return selection.getRangeAt(0).intersectsNode(held) ? held : null;
  }
  function hideToolbar() { toolbar.hidden = true; }
  function syncToolbar() {
    const held = heldSelection();
    if (!held) { hideToolbar(); return; }
    toolbar.hidden = false;
    for (const [id, on] of [['onboarding-define', step() === 2], ['onboarding-explain', step() === 3]]) { $(id).disabled = !on; $(id).classList.toggle('onboarding-next', on); }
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
    session.explained = true;
    paint({ focus: 'breath' });
  });
  $('onboarding-define').addEventListener('click', () => {
    if (!heldSelection()) return;
    window.getSelection().removeAllRanges();
    session.defined = session.held = true;
    paint({ still: true });
    // The new note opens on its word, as Define does in the reader, while the next line appears below it.
    showNote(story.querySelector('[data-note="shiver"]'), 'shiver');
  });

  /* Gaps */
  function choices(className, target, items) {
    const group = el('div', `onboarding-choices ${className}`.trim());
    group.setAttribute('role', 'group');
    for (const item of items) {
      const choice = button('onboarding-choice', undefined, () => item.id && item.pressed ? item.run() : fly(choice, story.querySelector(target), item.label, item.run));
      choice.setAttribute('aria-pressed', String(item.pressed)); choice.dataset.choice = item.id || item.code;
      if (item.code) choice.append(el('b', '', item.code));
      choice.append(el('span', '', item.label));
      group.append(choice);
    }
    return group;
  }
  let flying = false;
  function fly(from, target, label, done) {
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
  function save() { const saved = trySaveSettings(); onLanguagesChanged(languages()[0] || ''); return saved; }
  function toggleLanguage(code) {
    // As in My languages, a language that is taken out keeps its level for later.
    if (state.targetLanguages[code]) delete state.targetLanguages[code];
    else {
      const before = languages();
      state.targetLanguages[code] = 'enabled';
      state.languageOrder = [...before, code, ...state.languageOrder.filter(item => item !== code && !before.includes(item))];
    }
    save(); paint({ quiet: true });
    const panel = editing || below;
    panel.querySelector(`[data-choice="${code}"]`)?.focus({ preventScroll: true });
    reveal(panel.lastElementChild, 'nearest'); // a longer list can push Continue out of view
  }
  // An answer continues the story, or, when it changes an earlier one, closes the choices and leaves the page as it is.
  function answer(apply) {
    const changed = session.changing, before = step();
    apply(); session.changing = '';
    if (!changed) { paint(); return; }
    paint({ quiet: step() === before });
    if (editing) reveal(editing.lastElementChild, 'nearest');
  }
  // The choices open below their sentence with the present answer marked, which stays saved until another is chosen.
  function change(kind, code) {
    session.changing = kind === 'level' ? code : kind;
    paint({ quiet: true });
    reveal(editing.lastElementChild, 'nearest');
  }

  /* AI service */
  async function loadOptions() {
    const run = ++optionsRun;
    const found = await aiOptions();
    if (run !== optionsRun) return;
    options = found;
    for (const row of options?.rows || []) row.addEventListener('click', () => connectAi(row.dataset.service));
    if (dialog.open && session && step() === 6 && session.connect) { paintHelp(); revealHelp('connect'); }
  }
  function connectCard() {
    const content = [el('p', 'helper', t('LingoMage sends your prompts, selected text and story context to the service you add. Requests can use your plan or credits there.'))];
    if (options?.rows) {
      const list = el('div', 'service-picker-list');
      list.append(...options.rows); content.push(list);
    } else if (options?.canOpen) content.push(button('primary-btn', t('Set up AI'), () => openAiSetup()));
    else if (options) content.push(el('p', '', t('Open App² → Settings → AI, then connect an AI service. Return here when it’s ready.')));
    return card('connect', ...content, button('onboarding-link', t('Not now'), () => finish()));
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
  const blank = () => ({ noted: false, ink: false, read: false, defined: false, held: false, explained: false, told: false, key: false, reading: '', connect: false,
    // Languages confirmed; those whose level was given in this run; all levels given; the answer being changed.
    chosen: false, answered: new Set(), settled: false, changing: '',
    // An AI service was connected before the story asked for one; the AI part is done.
    already: false, ready: false });
  function open({ again = false } = {}) {
    if (state.storageBlocked) return;
    replay = again; session = blank(); options = null; chosen = appLanguage();
    // Interrupted after choosing a language: the reading part is done, and the languages are confirmed once one has a level.
    if (!again && languages().length) { session.noted = session.ink = session.read = session.held = session.told = true; session.answered = new Set(languages().filter(code => levelIndex(code) >= 0)); session.chosen = session.answered.size > 0; }
    if (!dialog.open) dialog.showModal();
    show(again || state.onboarding === 'story' ? 'story' : 'language');
  }
  function finish(leave = true) {
    closeNote(); hideToolbar(); window.getSelection?.()?.removeAllRanges();
    const first = state.onboarding !== 'done';
    state.onboarding = 'done';
    if (first) trySaveSettings();
    dialog.close();
    onFinish({ leave });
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
    sync() { if (dialog.open && session && !$('onboarding-reader').hidden) {
      if (step() !== 6) { if (reached() !== painted) paint(); return; }
      if (state.aiConnected && session.connect) { session.ready = true; paint(); } // connected from the story
      else if (!session.connect && session.already !== (state.aiConnected === true)) paint({ quiet: true });
      else if (session.connect) loadOptions();
    } },
    canGoBack: () => dialog.open && ($('onboarding-language').hidden || !note.hidden),
    back: stepBack
  };
}
