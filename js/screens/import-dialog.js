// Library → Import story: one sheet that first asks what to import, then, for the learner's own text, checks its
// details and chapters before saving. Story files (.lingomage.json) are read by js/screens/share-dialog.js.
import { appLanguage, localize, t, tn } from '../core/i18n.js';
import { languageKey, selectedLocale } from '../core/locales.js';
import { markStoryActivity } from './library-activity.js';
import { TEXT_IMPORT_MAX_BYTES, blocksText, decodeText, detectLanguage, fitChapters, htmlDocumentBlocks, importedStory, markdownBlocks, readSource, splitChapters, splitOptions, suggestedOption, textBlocks, textFormat, wordCount } from './text-import.js';

const BACK = { marker: 'chapters', chapter: 'chapters', chapters: 'details', details: 'choose' };
export function createImportDialog({
  $, LANGUAGES, LEVELS, fillLevelOptions, libraryChanged, openReader, persistStories, state, toast,
  workspaceStorage
}) {
  const dialog = $('import-dialog'), body = $('import-body');
  let draft = null, step = 'choose', chapterIndex = 0, listScroll = 0;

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

  function show(next) { step = next; render(); }
  function heading(title, subtitle = '') { $('import-title').textContent = title; $('import-subtitle').textContent = subtitle; $('import-subtitle').hidden = !subtitle; }
  function render() {
    $('import-choose').hidden = step !== 'choose'; body.hidden = step === 'choose';
    $('import-back').hidden = !BACK[step]; $('import-close').hidden = Boolean(BACK[step]);
    body.replaceChildren();
    if (step === 'choose') heading(t('Import a story'));
    else ({ details: renderDetails, chapters: renderChapters, marker: renderMarker, chapter: renderChapter })[step]();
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
    row.append(text, button('small-btn', t('Change'), pickText)); body.append(row);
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
    const source = readSource(blocks, { name: file.name, title: page?.title?.trim() || '' });
    if (!source.blocks.some(block => !block.level && !block.divider)) source.blocks = blocks.map(({ level, ...block }) => block);
    draft = { ...source, format, fileName: file.name };
    const guess = detectLanguage(blocksText(source.blocks));
    setLanguage(guess || state.languageOrder.find(code => state.targetLanguages[code]) || state.languageOrder[0]);
    findChapters();
  }
  // Opening the picker must happen inside the tap. The same file can be chosen again.
  function pickText() { const input = $('import-text-input'); input.value = ''; input.click(); }
  $('import-text').addEventListener('click', pickText);
  $('import-text-input').addEventListener('change', async () => {
    const input = $('import-text-input'), file = input.files?.[0];
    if (!file || state.importingStory) return;
    state.importingStory = true;
    try { await readFile(file); if (dialog.open) show('details'); }
    catch (error) { console.warn(error); toast(localize(error.userMessage || 'Could not read this file.')); }
    finally { state.importingStory = false; input.value = ''; }
  });
  $('import-story').addEventListener('click', () => { draft = null; step = 'choose'; dialog.showModal(); render(); });
  const back = () => { if (BACK[step]) show(BACK[step]); else dialog.close(); };
  $('import-close').addEventListener('click', back); $('import-back').addEventListener('click', back);
  dialog.addEventListener('cancel', event => { if (event.target === dialog && BACK[step]) { event.preventDefault(); back(); } });
  // A stray tap outside only closes the first choice; later steps hold the learner's work.
  dialog.addEventListener('click', event => { if (event.target === dialog && step === 'choose') dialog.close(); });
  dialog.addEventListener('close', () => { draft = null; body.replaceChildren(); $('import-story').focus({ preventScroll: true }); });
}
