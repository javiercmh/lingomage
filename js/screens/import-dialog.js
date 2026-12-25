// Library → Import story: choose a source, review extracted photo text, then check details and chapters before
// saving. Story files (.lingomage.json) are read by js/screens/share-dialog.js.
import { REFUSED_MESSAGE, UNREACHABLE_MESSAGE } from '../generation/generation-errors.js';
import { appLanguage, localize, t, tn } from '../core/i18n.js';
import { languageKey, selectedLocale } from '../core/locales.js';
import { markStoryActivity } from './library-activity.js';
import { photoModelChoice } from '../core/photo-model.js';
import { modelParts } from '../core/model-suggestions.js';
import { createPhotoDraft } from './photo-draft.js';
import { PHOTO_MAX_COUNT, createPhotoReader, joinPhotoTexts, preparePhoto, unclearCount } from './photo-import.js';
import { TEXT_IMPORT_MAX_BYTES, blocksText, decodeText, detectLanguage, fitChapters, htmlDocumentBlocks, importedStory, markdownBlocks, readSource, splitChapters, splitOptions, suggestedOption, textBlocks, textFormat, wordCount } from './text-import.js';

const BACK = { marker: 'chapters', chapter: 'chapters', chapters: 'details', details: 'choose', photos: 'choose', text: 'choose', paste: 'choose' };
export function createImportDialog({
  $, LANGUAGES, LEVELS, aiSession, ai, clipboard, fillLevelOptions, libraryChanged, openReader, persistStories, state, textRecognition,
  toast, workspaceStorage
}) {
  const dialog = $('import-dialog'), body = $('import-body');
  let draft = null, expanded = false, step = 'choose', chapterIndex = 0, listScroll = 0, lastTrigger = null, pastedText = '';
  // Photos being read: the prepared images, one result each, and the text the learner is checking.
  let photos = null;
  const reader = createPhotoReader({ ai, aiSession, state, textRecognition });
  const photoDraft = createPhotoDraft();
  const hasPhotos = () => Boolean(state.imagesSupported || state.deviceTextRecognition);
  function syncImportSubtitle() {
    const subtitle = $('import-story-subtitle');
    // Shown even before the model list says whether photos can be read: offline it cannot load.
    const waiting = photoDraft.load();
    if (subtitle) subtitle.textContent = waiting ? `${photoCount(waiting.images.length)} · ${t('Waiting')}` : t(hasPhotos() ? 'Text, photos or a LingoMage file' : 'Text or a LingoMage file');
  }
  function openImportDialog(trigger = $('import-story')) {
    lastTrigger = trigger || null;
    state.importTrigger = trigger || null;
    state.importFromCreate = trigger?.id === 'import-story';
    draft = null; pastedText = ''; expanded = false;
    // Photos still waiting for a connection are what the learner came back for; Back leads to the other sources.
    photos = photoDraft.load(); step = photos ? 'photos' : 'choose';
    dialog.showModal(); render();
  }

  const make = (tag, className = '', text = '') => { const node = document.createElement(tag); if (className) node.className = className; if (text) node.textContent = text; if (tag === 'button') node.type = 'button'; return node; };
  const button = (className, text, action) => { const node = make('button', className, text); node.addEventListener('click', action); return node; };
  const number = n => n.toLocaleString(appLanguage());
  const amount = chapters => {
    const n = chapters.reduce((sum, chapter) => sum + wordCount(blocksText(chapter.blocks), draft.language), 0);
    return languageKey(draft.language) === 'ja' ? t('{count} characters', { count: number(n) }) : n === 1 ? t('1 word') : t('{count} words', { count: number(n) });
  };
  const chapterCount = n => tn(n, '{n} chapter', '{n} chapters');
  const chapterTitle = (chapter, index) => chapter.title || (chapter.before ? t('Text before the first chapter') : t('Chapter {n}', { n: draft.chapters.slice(0, index + 1).filter(item => !item.before).length }));
  const included = () => draft.chapters.filter(chapter => chapter.include).length;

  function ruleName(rule) {
    if (rule.type === 'divider') return t('Dividers');
    if (rule.type === 'marker') return t('Lines starting with “{marker}”', { marker: rule.marker });
    if (rule.type === 'length') return languageKey(draft.language) === 'ja' ? t('Every {count} characters', { count: number(3200) }) : t('Every {count} words', { count: number(1400) });
    const levels = draft.options.filter(option => option.rule.type === 'heading').map(option => option.rule.level);
    return levels[0] === rule.level ? t('Main headings') : levels.at(-1) === rule.level && levels.length > 2 ? t('All headings') : t('Main and smaller headings');
  }
  function useRule(rule, chapters = splitChapters(draft.blocks, rule, draft.language)) { draft.rule = rule; draft.chapters = chapters.map(chapter => ({ ...chapter, blocks: [...chapter.blocks] })); listScroll = 0; }
  function findChapters() { draft.options = splitOptions(draft.blocks, draft.language); const best = suggestedOption(draft.options); useRule(best.rule, best.chapters); }
  // The learner checks the split whenever there is one, and always for web pages, which can hold menus and ads.
  const checksChapters = () => draft.chapters.length > 1 || draft.format === 'html';

  // Details of a photo or pasted-text import go back to their text step, not to the chooser.
  const backStep = () => step === 'details' && draft?.photos ? 'text' : step === 'details' && draft?.pasted ? 'paste' : BACK[step];
  function show(next) { step = next; expanded = false; render(); }
  // The two screens with a text box can fill the screen. Each visit starts as a sheet.
  function paintExpand() {
    const button = $('import-expand'), label = expanded ? t('Shrink') : t('Expand to full screen');
    button.hidden = step !== 'text' && step !== 'paste';
    button.setAttribute('aria-label', label); button.title = label;
    button.querySelector('path')?.setAttribute('d', expanded ? 'M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7' : 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7');
    if (expanded) dialog.dataset.expanded = 'true'; else delete dialog.dataset.expanded;
  }
  function heading(title, subtitle = '') { $('import-title').textContent = title; $('import-subtitle').textContent = subtitle; $('import-subtitle').hidden = !subtitle; }
  function render() {
    dialog.dataset.step = step; paintExpand();
    $('import-choose').hidden = step !== 'choose'; body.hidden = step === 'choose';
    $('import-photos').hidden = !state.imagesSupported && !state.deviceTextRecognition;
    $('import-back').hidden = !backStep(); $('import-close').hidden = Boolean(backStep());
    body.replaceChildren();
    if (step === 'choose') heading(t('Import a story'));
    else ({ details: renderDetails, chapters: renderChapters, marker: renderMarker, chapter: renderChapter, photos: renderPhotos, text: renderPhotoText, paste: renderPasteText })[step]();
    const panel = dialog.querySelector('.dialog-panel'); if (panel) panel.scrollTop = 0;
    $('import-title').focus({ preventScroll: true });
  }
  function field(id, label, control, helper) {
    const group = make('div', 'create-field-group'), name = make('label', 'field-label', label);
    name.htmlFor = control.id = id; control.classList.add('field'); group.append(name, control);
    if (helper) { helper.id = `${id}-help`; control.setAttribute('aria-describedby', helper.id); group.append(helper); }
    body.append(group); return control;
  }

  function renderDetails() {
    heading(t('Import text'));
    const row = make('div', 'share-row import-file'), text = make('span', 'share-row-text');
    const summary = make('small', 'helper');
    const summarize = () => { summary.textContent = `${amount(draft.chapters)} · ${chapterCount(included())}`; };
    summarize();
    text.append(make('b', '', draft.fileName), summary);
    row.append(text, button('small-btn', t('Change'), draft.photos ? () => show('text') : draft.pasted ? () => show('paste') : pickText)); body.append(row);
    const title = field('import-story-title', t('Title'), make('input')); title.type = 'text'; title.maxLength = 200; title.value = draft.title;
    title.addEventListener('input', () => { draft.title = title.value; });
    const language = make('select');
    for (const code of state.languageOrder) { const option = make('option', '', LANGUAGES[code]); option.value = code; language.append(option); }
    field('import-language', t('Language'), language); language.value = draft.key;
    const level = make('select'), help = make('p', 'helper', t('Decides which words get notes. The text stays as written.'));
    field('import-level', t('Reading level'), level, help); fillLevelOptions(level, draft.key, draft.difficulty);
    const error = make('p', 'form-error'); error.setAttribute('role', 'alert');
    const next = button('primary-btn', '', () => {
      if (!draft.difficulty) { error.textContent = t('Choose a reading level.'); level.focus(); return; }
      if (checksChapters()) show('chapters'); else save(next, error);
    });
    const label = () => { next.textContent = checksChapters() ? t('Next: chapters') : t('Import this story'); };
    language.addEventListener('change', () => {
      setLanguage(language.value); fillLevelOptions(level, draft.key, draft.difficulty); findChapters(); summarize(); label();
    });
    level.addEventListener('change', () => { draft.difficulty = level.value; error.textContent = ''; });
    label();
    body.append(error, next);
  }

  function renderChapters() {
    const importButton = button('primary-btn', '', () => save(importButton, error));
    const error = make('p', 'form-error'); error.setAttribute('role', 'alert');
    const refresh = () => {
      const n = included();
      heading(t('Check chapters'), t('Selected: {n} of {m}', { n, m: draft.chapters.length }));
      importButton.disabled = !n; importButton.textContent = n === 1 ? t('Import this story') : tn(n, 'Import {n} chapter', 'Import {n} chapters');
    };
    const rule = button('share-row share-row-btn import-rule', '', () => show('marker')), ruleText = make('span', 'share-row-text');
    ruleText.append(make('small', 'helper', t('New chapter at')), make('b', '', ruleName(draft.rule)));
    rule.append(ruleText, make('span', 'import-change', t('Change')));
    const list = make('div', 'import-chapters');
    draft.chapters.forEach((chapter, index) => {
      const item = make('div', 'share-row import-chapter'), checkLabel = make('label', 'import-check'), check = make('input');
      const sub = make('small', 'helper');
      const paint = () => { item.classList.toggle('is-left-out', !chapter.include); sub.textContent = chapter.include ? amount([chapter]) : `${t('Left out')} · ${amount([chapter])}`; };
      check.type = 'checkbox'; check.checked = chapter.include; check.setAttribute('aria-label', t('Import “{title}”', { title: chapterTitle(chapter, index) }));
      check.addEventListener('change', () => { chapter.include = check.checked; paint(); refresh(); });
      checkLabel.append(check);
      const open = button('import-chapter-open', '', () => { listScroll = list.scrollTop; chapterIndex = index; show('chapter'); }), text = make('span', 'share-row-text');
      const arrow = make('span', 'import-arrow', '›'); arrow.setAttribute('aria-hidden', 'true');
      text.append(make('b', '', chapterTitle(chapter, index)), sub); open.append(text, arrow);
      paint(); item.append(checkLabel, open); list.append(item);
    });
    refresh();
    body.append(rule, list, error, importButton, make('p', 'usage-note', languageKey(draft.language) === 'ja' ? t('You can add vocabulary notes and furigana to each chapter when you read it.') : t('You can add vocabulary notes to each chapter when you read it.')));
    list.scrollTop = listScroll;
  }

  function renderMarker() {
    heading(t('New chapter at'), t('Found in {file}', { file: draft.fileName }));
    const list = make('div', 'share-group');
    const preview = chapters => chapters.filter(chapter => !chapter.before && chapter.title).slice(0, 3).map(chapter => chapter.title).join(' · ');
    for (const option of draft.options) {
      const current = JSON.stringify(option.rule) === JSON.stringify(draft.rule);
      const row = button(`share-row share-row-btn import-option${current ? ' is-current' : ''}`, '', () => { useRule(option.rule, option.chapters); show('chapters'); });
      if (current) row.setAttribute('aria-current', 'true');
      const text = make('span', 'share-row-text'), sub = make('small', 'helper import-option-sub', option.rule.type === 'length' ? t('Between paragraphs') : preview(option.chapters));
      text.append(make('b', '', ruleName(option.rule)), sub); row.append(text, make('span', 'import-option-count', chapterCount(option.chapters.filter(chapter => !chapter.before).length)));
      list.append(row);
    }
    body.append(list, make('p', 'explain-divider', t('or your own marker')));
    const result = make('p', 'helper'); result.setAttribute('role', 'status');
    const input = field('import-marker', t('Lines starting with'), make('input'), result); input.type = 'text'; input.maxLength = 60; input.autocomplete = 'off'; input.spellcheck = false;
    input.placeholder = t('For example: Kapitel, ***, §'); input.value = draft.rule.type === 'marker' ? draft.rule.marker : '';
    let found = null;
    const use = button('secondary-btn', t('Use this marker'), () => { useRule({ type: 'marker', marker: input.value.trim() }, found); show('chapters'); });
    const update = () => {
      const marker = input.value.trim(), chapters = marker ? splitChapters(draft.blocks, { type: 'marker', marker }, draft.language) : [];
      const n = chapters.filter(chapter => !chapter.before).length, valid = n > 1 || chapters.some(chapter => chapter.before);
      found = valid ? chapters : null; use.disabled = !valid;
      result.textContent = !marker ? t('Type what your chapter lines begin with.') : !valid ? t('No chapters start with this.') : [chapterCount(n), preview(chapters)].filter(Boolean).join(': ');
    };
    input.addEventListener('input', update); input.addEventListener('keydown', event => { if (event.key === 'Enter' && found) { event.preventDefault(); use.click(); } });
    update(); body.append(use);
  }

  function renderChapter() {
    const chapter = draft.chapters[chapterIndex];
    heading(t('Chapter'), amount([chapter]));
    const title = field('import-chapter-title', t('Title'), make('input')); title.type = 'text'; title.maxLength = 300; title.value = chapter.title; title.placeholder = chapterTitle(chapter, chapterIndex);
    title.addEventListener('input', () => { chapter.title = title.value; });
    const text = make('div', 'import-text');
    chapter.blocks.forEach((block, index) => {
      if (index && !block.divider) text.append(button('import-split', `＋ ${t('Start new chapter here')}`, () => splitAt(index)));
      text.append(make('p', block.level ? 'import-text-heading' : '', block.text));
    });
    body.append(make('p', 'field-label', t('Text')), text);
    if (chapterIndex > 0) body.append(button('secondary-btn', t('Join with previous chapter'), join));
    body.append(button('primary-btn', t('Done'), () => show('chapters')));
  }
  function splitAt(index) {
    const chapter = draft.chapters[chapterIndex], rest = chapter.blocks.splice(index), short = rest[0].level && rest.length > 1 ? rest.shift() : null;
    draft.chapters.splice(chapterIndex + 1, 0, { title: short?.text || '', blocks: rest, include: true });
    show('chapters');
  }
  function join() {
    const [chapter] = draft.chapters.splice(chapterIndex, 1), previous = draft.chapters[chapterIndex - 1];
    // The joined chapter's heading stays in the text.
    if (chapter.title) previous.blocks.push({ text: chapter.title, raw: chapter.title, level: 1 });
    previous.blocks.push(...chapter.blocks); previous.include ||= chapter.include;
    draft.chapters.splice(0, draft.chapters.length, ...fitChapters(draft.chapters, draft.language));
    show('chapters');
  }

  function setLanguage(key) { draft.key = key; draft.language = selectedLocale(key, state.languageLocales); draft.difficulty = state.standardizedLevels[key] || ''; }
  function save(control, error) {
    if (control.disabled) return;
    control.disabled = true; error.textContent = '';
    try {
      workspaceStorage.assertWritable(['data/stories.json']);
      const story = importedStory({ ...draft, framework: LEVELS[draft.key].framework }, { chapterName: n => t('Chapter {n}', { n }) });
      markStoryActivity(story, new Date(), 'created');
      state.stories.unshift(story);
      try { persistStories(); } catch (reason) { state.stories = state.stories.filter(item => item !== story); throw reason; }
      dialog.close(); libraryChanged(); openReader(story);
    } catch (reason) {
      console.warn(reason); control.disabled = false;
      error.textContent = localize(reason.userMessage || (['store_invalid', 'write_failed'].includes(reason.code) ? reason.message : 'Could not import the story. Your stories are unchanged.'));
    }
  }

  async function readFile(file) {
    if (file.size > TEXT_IMPORT_MAX_BYTES) throw Object.assign(new Error('too large'), { userMessage: t('This file is too large to import.') });
    if (/\.(pdf|epub|docx?|odt|rtf|mobi|zip|json)$/i.test(file.name)) throw Object.assign(new Error('format'), { userMessage: t('Choose a TXT, Markdown or HTML file.') });
    let bytes;
    try { bytes = await file.arrayBuffer(); } catch { throw Object.assign(new Error('unreadable'), { userMessage: t('Could not read this file.') }); }
    const text = decodeText(bytes), format = textFormat(file.name, text);
    const page = format === 'html' ? new DOMParser().parseFromString(text, 'text/html') : null;
    const blocks = page ? htmlDocumentBlocks(page) : format === 'markdown' ? markdownBlocks(text) : textBlocks(text);
    if (!blocks.some(block => /\p{L}/u.test(block.text))) throw Object.assign(new Error('empty'), { userMessage: t('This file has no text.') });
    draftFromBlocks(blocks, { name: file.name, title: page?.title?.trim() || '', format, fileName: file.name });
  }
  function draftFromBlocks(blocks, { name, title, format, fileName, photos: fromPhotos = false, pasted: fromPaste = false }) {
    const source = readSource(blocks, { name, title });
    if (!source.blocks.some(block => !block.level && !block.divider)) source.blocks = blocks.map(({ level, ...block }) => block);
    draft = { ...source, format, fileName, ...(fromPhotos ? { photos: true } : {}), ...(fromPaste ? { pasted: true } : {}) };
    const guess = detectLanguage(blocksText(source.blocks));
    setLanguage(guess || state.languageOrder.find(code => state.targetLanguages[code]) || state.languageOrder[0]);
    findChapters();
  }

  // --- Photos: choose, read, check the text -------------------------------------------------------
  const photoCount = n => tn(n, '{n} photo', '{n} photos');
  const photoProblem = problem => ({ none: t('Choose an AI model in Settings → AI models first.'), 'text-only': t('Your Photo import model cannot read photos. Choose another in Settings → AI models.'), 'story-text-only': t('Your Story model cannot read photos. Choose a Photo import model in Settings → AI models.') })[problem];
  function pickPhotos() {
    if (reader.busy || state.importingStory) return;
    const choice = photoModelChoice(state);
    if (choice.problem) { toast(photoProblem(choice.problem)); return; }
    const input = $('import-photo-input'); input.value = ''; input.click();
  }
  $('import-photos').addEventListener('click', pickPhotos);
  $('import-photo-input').addEventListener('change', async () => {
    const input = $('import-photo-input'), files = [...(input.files || [])];
    if (!files.length || state.importingStory) return;
    state.importingStory = true;
    try {
      if (files.length > PHOTO_MAX_COUNT) { toast(t('Choose at most {count} photos at a time.', { count: PHOTO_MAX_COUNT })); return; }
      const prepared = await Promise.all(files.map(file => preparePhoto(file)));
      if (!dialog.open) return;
      photos = { images: prepared, results: prepared.map(() => ({ status: 'waiting' })), text: '' };
      show('photos'); runPhotos();
    } catch (error) { console.warn(error); toast(localize(error.userMessage || 'Could not read this photo.')); }
    finally { state.importingStory = false; input.value = ''; }
  });
  function forgetPhotos(current) { photoDraft.clear(); current.saved = false; syncImportSubtitle(); }
  async function runPhotos() {
    const current = photos, choice = photoModelChoice(state);
    // With no model list the problem is the connection, not the choice.
    if (!current || choice.problem) { if (choice.problem) toast(state.modelsUnloaded ? localize(UNREACHABLE_MESSAGE) : photoProblem(choice.problem)); return; }
    current.modelName = choice.device ? t('On-device text recognition') : modelParts(choice.model, choice.providerId).label || choice.model.id;
    const repaint = () => { if (photos === current && step === 'photos') render(); };
    await reader.read(current.images, current.results, choice, repaint);
    if (current.results.every(result => result.status === 'done')) { if (current.saved) forgetPhotos(current); }
    else if (current.saved || current.results.some(result => result.failure?.category === 'connection')) {
      // Saved even when the sheet was closed meanwhile: the reading was still asked for.
      try { current.saved = await photoDraft.save(current); } catch (error) { console.warn(error); }
      syncImportSubtitle();
    }
    if (photos !== current || !dialog.open) return;
    if (current.results.every(result => result.status === 'done')) { current.text = joinPhotoTexts(current.results.map(result => result.text)); if (step === 'photos') show('text'); }
    else repaint();
  }
  function renderPhotos() {
    const { images, results } = photos, busy = reader.busy;
    heading(t('Reading photos'), photoCount(images.length));
    const list = make('div', 'share-group import-photo-list');
    const status = result => {
      if (result.status === 'reading') return t('Extracting text with {model}…', { model: photos.modelName });
      if (result.status === 'failed') return t('Could not read this photo.');
      if (result.status === 'done') return result.text ? t('Done') : t('No text found');
      return t('Waiting');
    };
    results.forEach((result, index) => {
      const row = make('div', 'share-row'), text = make('span', 'share-row-text'), sub = make('small', 'helper', status(result));
      row.dataset.status = result.status;
      text.append(make('b', '', t('Photo {n}', { n: index + 1 })), sub); row.append(text); list.append(row);
      if (result.failure) { sub.textContent = `${status(result)} ${result.failure.category === 'refused' ? t(REFUSED_MESSAGE) : result.failure.category === 'connection' ? localize(UNREACHABLE_MESSAGE) : result.failure.message}`.slice(0, 240); }
    });
    body.append(list);
    const failed = results.some(result => result.status === 'failed'), stopped = !busy && results.some(result => result.status === 'waiting');
    if (busy) body.append(button('import-photo-cancel', t('Cancel'), () => { reader.cancel(); }));
    if (!busy && (failed || stopped)) {
      body.append(button('primary-btn', t('Try again'), runPhotos));
      if (photos.saved) body.append(button('secondary-btn', t('Discard'), () => { forgetPhotos(photos); photos = null; show('choose'); }));
      if (results.some(result => result.status === 'done' && result.text)) body.append(button('secondary-btn', t('Continue without the rest'), () => { forgetPhotos(photos); photos.text = joinPhotoTexts(results.map(result => result.text)); show('text'); }));
    }
  }
  function renderPhotoText() {
    heading(t('Check the text'), photoCount(photos.images.length));
    const area = make('textarea'); area.rows = 4; area.value = photos.text; area.spellcheck = false;
    const help = make('p', 'helper'); help.setAttribute('role', 'status');
    const paint = () => {
      const n = unclearCount(area.value);
      help.textContent = n ? tn(n, '{n} word is marked [?] because it was hard to read. Fix it or delete the mark.', '{n} words are marked [?] because they were hard to read. Fix them or delete the marks.') : t('Fix any mistakes. The text is imported as written here.');
    };
    field('import-photo-text', t('Text'), area, help); paint();
    const error = make('p', 'form-error'); error.setAttribute('role', 'alert');
    area.addEventListener('input', () => { photos.text = area.value; error.textContent = ''; paint(); });
    body.append(error, button('primary-btn', t('Next: details'), () => {
      try {
        const blocks = textBlocks(photos.text.normalize('NFC'));
        if (!blocks.some(block => /\p{L}/u.test(block.text))) { error.textContent = t('This text has no words.'); area.focus(); return; }
        // Coming back from the details keeps the language, level and title the learner chose.
        const earlier = draft?.photos ? draft : null;
        draftFromBlocks(blocks, { name: '', title: '', format: 'text', fileName: photoCount(photos.images.length), photos: true });
        if (earlier) { draft.title = earlier.title; setLanguage(earlier.key); draft.difficulty = earlier.difficulty; findChapters(); }
        show('details');
      } catch (reason) { console.warn(reason); error.textContent = t('Could not read this text.'); }
    }));
  }
  function renderPasteText() {
    const summarize = value => {
      const normalized = value.normalize('NFC');
      const blocks = textBlocks(normalized);
      const hasWords = blocks.some(block => /\p{L}/u.test(block.text));
      if (!hasWords) { heading(t('From text'), t('Paste, type, or pick a file')); return; }
      const lang = detectLanguage(blocksText(blocks)) || state.languageOrder[0];
      const count = blocks.reduce((sum, block) => sum + wordCount(block.text, lang), 0);
      const size = languageKey(lang) === 'ja' ? t('{count} characters', { count: number(count) }) : count === 1 ? t('1 word') : t('{count} words', { count: number(count) });
      heading(t('From text'), `${size} · ${tn(blocks.length, '{n} paragraph', '{n} paragraphs')}`);
    };
    summarize(pastedText);
    const group = make('div', 'create-field-group');
    const head = make('div', 'import-paste-head');
    const label = make('label', 'field-label', t('Text')); label.htmlFor = 'import-paste-text';
    const pasteBtn = make('button', 'import-paste-btn');
    pasteBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>`;
    pasteBtn.append(document.createTextNode(t('Paste from clipboard')));
    head.append(label);
    if (clipboard.available) head.append(pasteBtn);
    const area = make('textarea', 'field'); area.id = 'import-paste-text'; area.rows = 5; area.value = pastedText;
    area.placeholder = t('Paste or type your story text here…');
    group.append(head, area);
    const error = make('p', 'form-error'); error.setAttribute('role', 'alert');
    const next = button('primary-btn', t('Next: details'), () => {
      try {
        const blocks = textBlocks(pastedText.normalize('NFC'));
        if (!blocks.some(block => /\p{L}/u.test(block.text))) { error.textContent = t('This text has no words.'); area.focus(); return; }
        const earlier = draft?.pasted ? draft : null;
        draftFromBlocks(blocks, { name: '', title: '', format: 'text', fileName: t('Pasted text'), pasted: true });
        if (earlier) { draft.title = earlier.title; setLanguage(earlier.key); draft.difficulty = earlier.difficulty; findChapters(); }
        show('details');
      } catch (reason) { console.warn(reason); error.textContent = t('Could not read this text.'); }
    });
    const update = value => { pastedText = value; error.textContent = ''; summarize(value); next.disabled = !value.trim(); };
    pasteBtn.addEventListener('click', async () => {
      try {
        const clip = await clipboard.readText();
        if (!clip.trim()) { toast(t('Your clipboard is empty.')); return; }
        // Pasting goes where the cursor is, and keeps what the learner already has.
        const start = area.selectionStart ?? area.value.length, end = area.selectionEnd ?? start;
        area.value = area.value.slice(0, start) + clip + area.value.slice(end);
        area.selectionStart = area.selectionEnd = start + clip.length;
        update(area.value);
      } catch (error) {
        toast(error?.code === 'too_large' ? t('The copied text is too long to import.') : t('Long-press the text box to paste.'));
      }
    });
    area.addEventListener('input', () => update(area.value));
    const divider = make('p', 'explain-divider', t('or choose a file'));
    const fileBtn = button('secondary-btn import-paste-file-btn', '', pickText);
    fileBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v5h5"/></svg>`;
    fileBtn.append(document.createTextNode(t('Choose TXT, Markdown or HTML')));
    body.append(group, error, next, divider, fileBtn);
    next.disabled = !pastedText.trim();
  }
  // Opening the picker must happen inside the tap. The same file can be chosen again.
  function pickText() { const input = $('import-text-input'); input.value = ''; input.click(); }
  $('import-text').addEventListener('click', () => show('paste'));
  $('import-text-input').addEventListener('change', async () => {
    const input = $('import-text-input'), file = input.files?.[0];
    if (!file || state.importingStory) return;
    state.importingStory = true;
    try { await readFile(file); if (dialog.open) show('details'); }
    catch (error) { console.warn(error); toast(localize(error.userMessage || 'Could not read this file.')); }
    finally { state.importingStory = false; input.value = ''; }
  });
  // Keeping focus where it is leaves the keyboard as it was, open or closed.
  $('import-expand').addEventListener('pointerdown', event => event.preventDefault());
  $('import-expand').addEventListener('click', () => { expanded = !expanded; paintExpand(); });
  $('import-story').addEventListener('click', () => openImportDialog($('import-story')));
  const back = () => { const previous = backStep(); if (previous) { if (step === 'photos') reader.cancel(); show(previous); } else dialog.close(); };
  $('import-close').addEventListener('click', back); $('import-back').addEventListener('click', back);
  dialog.addEventListener('cancel', event => { if (event.target === dialog && backStep()) { event.preventDefault(); back(); } });
  // A stray tap outside only closes the first choice; later steps hold the learner's work.
  dialog.addEventListener('click', event => { if (event.target === dialog && step === 'choose') dialog.close(); });
  dialog.addEventListener('close', () => {
    reader.cancel(); photos = null; draft = null; pastedText = ''; body.replaceChildren();
    const target = lastTrigger?.isConnected ? lastTrigger : $('import-story');
    lastTrigger = null; state.importTrigger = null;
    target?.focus?.({ preventScroll: true });
  });
  syncImportSubtitle();
  return { openImportDialog, syncImportSubtitle };
}
