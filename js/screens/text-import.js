// Importing the learner's own text (TXT, Markdown, HTML): decoding, reading it into blocks, finding chapters and
// building the saved story. Pure, no AI; js/screens/import-dialog.js shows the result before anything is saved.
// A block is {text, raw?, level? (heading 1–6), divider?, tight? (follows the previous line without a blank one)}.
import { baseLanguage, frenchSpacing } from '../core/locales.js';

export const TEXT_IMPORT_MAX_BYTES = 8 * 1024 * 1024;
// A saved chapter may hold 30000 UTF-16 units (learning-validation.js); Japanese text is far denser.
const CAP = { ja: 10000, other: 30000 };
// About eight note parts, as in a generated chapter.
const TARGET = { ja: 3200, other: 8000 };
const size = (table, language) => baseLanguage(language) === 'ja' ? table.ja : table.other;
export const chapterCap = language => size(CAP, language);
export const chapterTarget = language => size(TARGET, language);
const fault = (code, message) => Object.assign(new Error(message), { code, userMessage: message });
const count = (text, pattern) => (text.match(pattern) || []).length;
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/gu;

// UTF-8, UTF-16 with a byte-order mark, else the common older encodings of the supported languages.
export function decodeText(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const read = (encoding, fatal = false) => new TextDecoder(encoding, { fatal }).decode(data);
  let text;
  if (data[0] === 0xff && data[1] === 0xfe) text = read('utf-16le');
  else if (data[0] === 0xfe && data[1] === 0xff) text = read('utf-16be');
  else try { text = read('utf-8', true); }
  catch {
    for (const encoding of ['shift_jis', 'euc-jp']) {
      try { const candidate = read(encoding, true); if (count(candidate, /\p{Script=Hiragana}/gu) > candidate.length * 0.1) { text = candidate; break; } } catch { /* not this encoding */ }
    }
    if (text === undefined) {
      const latin = read('windows-1252'), letters = count(latin, /\p{L}/gu);
      text = count(latin, /[À-ÿ]/gu) > letters / 2 ? read('windows-1251') : latin;
    }
  }
  if (/\u0000/.test(text)) throw fault('binary', 'This file is not a text file.');
  if (!/\p{L}/u.test(text)) throw fault('empty', 'This file has no text.');
  return text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').normalize('NFC');
}

export function textFormat(name, text) {
  if (/\.(md|markdown)$/i.test(name)) return 'markdown';
  if (/\.x?html?$/i.test(name) || /^\s*(<!doctype html|<html\b)/i.test(text)) return 'html';
  return 'text';
}

const STOPWORDS = { de: 'der die das und nicht ist ich mit ein eine auf sich', en: 'the and of to was that with it his you for had', 'es-CL': 'el la los que de una por con las del pero como', fr: 'le les des est et une dans qui pas pour avec il elle je sur au' };
export function detectLanguage(text) {
  const sample = text.slice(0, 20000), letters = count(sample, /\p{L}/gu) || 1;
  if (count(sample, KANA) / letters > 0.1) return 'ja';
  if (count(sample, /\p{Script=Cyrillic}/gu) / letters > 0.5) return 'ru';
  const words = sample.toLowerCase().match(/\p{L}+/gu) || [];
  let best = '', most = 0;
  for (const [code, list] of Object.entries(STOPWORDS)) {
    const set = new Set(list.split(' ')), hits = words.filter(word => set.has(word)).length;
    if (hits > most) { best = code; most = hits; }
  }
  return best;
}
export function wordCount(text, language) {
  return baseLanguage(language) === 'ja' ? count(text, /[\p{L}\p{N}]/gu) : count(text, /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu);
}

// --- Reading files into blocks -------------------------------------------------------------------
const DIVIDER = /^(?:(?:[*＊·•~#] *){3,}|[-_–—=] *(?:[-_–—=] *){2,}|⁂|[◇◆☆★○●] *(?:[◇◆☆★○●] *)*)$/u;
const ROMAN = '[IVXLCDM]{1,8}', NUMBER = `(?:\\d{1,4}|${ROMAN})`;
const KEYWORD = 'kapitel|chapter|chapitre|cap[ií]tulo|глава|prolog|prologue|avant-propos|prólogo|пролог|epilog|epilogue|épilogue|epílogo|эпилог';
const PLAIN_HEADINGS = [
  new RegExp(`^(?:${KEYWORD})(?:\\s+(?:${NUMBER}|\\p{L}+))?\\s*(?:$|[.:–—-]\\s*\\P{Ll}.{0,80}$|[.:–—-]$)`, 'iu'),
  new RegExp(`^(?:teil|part|parte|partie|часть|book|buch|libro|livre|книга)\\s+${NUMBER}\\s*(?:$|[.:–—-].{0,80}$)`, 'iu'),
  /^\p{L}+\s+(?:kapitel|teil|chapter|chapitre|partie|capítulo|глава)\.?$/iu,
  /^第[\s\d０-９一二三四五六七八九十百〇]+[章話部回節編](?:$|[\s　:：].{0,60}$)/u,
  new RegExp(`^(?:${ROMAN}|\\d{1,3})\\.?$`, 'u'),
  /^[一二三四五六七八九十]{1,3}$/u
];
const plainHeading = line => line.length <= 100 && PLAIN_HEADINGS.some(pattern => pattern.test(line));
const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)] || 0;

// Lines of one paragraph broken at a fixed width (as in Project Gutenberg files) are joined again.
function lineGroups(text) { return text.split(/\n[ \t　]*\n+/).map(group => group.split('\n').map(line => line.replace(/[ \t]+$/, '')).filter(line => line.trim())).filter(group => group.length); }
function wrapped(groups) {
  const inner = groups.flatMap(group => group.slice(0, -1).map(line => line.length));
  const typical = median([...inner]);
  return groups.length > 1 && inner.length > 4 && typical >= 35 && typical <= 100 && inner.filter(n => n >= typical * 0.75 && n <= typical * 1.25).length > inner.length * 0.7;
}
const joinLines = lines => lines.map(line => line.trim()).reduce((all, line) => !all ? line : /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}。、」]$/u.test(all) ? all + line : `${all} ${line}`, '');
// Aozora Bunko readings and editor marks are not story text.
const plainJapanese = text => /《[\p{Script=Hiragana}\p{Script=Katakana}ー]+》|［＃/u.test(text) ? text.replace(/［＃[^］]*］/gu, '').replace(/《[\p{Script=Hiragana}\p{Script=Katakana}ー]+》/gu, '').replace(/｜/gu, '') : text;

export function textBlocks(source) {
  const groups = lineGroups(plainJapanese(source)), joined = wrapped(groups), blocks = [];
  for (const group of groups) {
    let lines = group, first = true;
    const push = block => { blocks.push(first ? block : { ...block, tight: true }); first = false; };
    const opening = lines[0].trim();
    if (DIVIDER.test(opening) && lines.length === 1) { push({ text: opening, raw: opening, divider: true }); continue; }
    if (plainHeading(opening)) { push({ text: opening, raw: opening, level: 1 }); lines = lines.slice(1); first = true; if (!lines.length) continue; }
    if (joined) { const text = joinLines(lines); push({ text, raw: text }); }
    else for (const line of lines) { const text = line.trim(); push({ text, raw: text }); }
  }
  return blocks;
}

const inlineMarkdown = text => text
  .replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\[\^[^\]]+\]/g, '')
  .replace(/<\/?[a-z][^>]*>/gi, '').replace(/`([^`]+)`/g, '$1')
  .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '$2').replace(/(?<![\p{L}\p{N}*])\*(?=\S)([^*]*?\S)\*(?![\p{L}\p{N}*])/gu, '$1').replace(/(?<![\p{L}\p{N}_])_(?=\S)([^_]*?\S)_(?![\p{L}\p{N}_])/gu, '$1')
  .replace(/~~([^~]+)~~/g, '$1').replace(/\\([\\`*_{}[\]()#+\-.!>~])/g, '$1').trim();
export function markdownBlocks(source) {
  const blocks = []; let lines = [], raw = '', fence = false;
  const flush = () => { if (lines.length) { const text = inlineMarkdown(joinLines(lines)); if (text) blocks.push({ text, raw }); } lines = []; raw = ''; };
  const all = source.replace(/^---\n[\s\S]*?\n---(?:\n|$)/, '').replace(/<!--[\s\S]*?-->/g, '').split('\n');
  for (const line of all) {
    const trimmed = line.trim();
    if (/^(```|~~~)/.test(trimmed)) { flush(); fence = !fence; continue; }
    if (fence) { if (trimmed) blocks.push({ text: trimmed, raw: trimmed, tight: true }); continue; }
    if (!trimmed) { flush(); continue; }
    const heading = /^(#{1,6})\s+(.+?)\s*#*$/.exec(trimmed);
    if (heading) { flush(); const text = inlineMarkdown(heading[2]); if (text) blocks.push({ text, raw: trimmed, level: heading[1].length }); continue; }
    if (lines.length && /^(=+|-+)$/.test(trimmed)) { const text = inlineMarkdown(joinLines(lines)), level = trimmed[0] === '=' ? 1 : 2; raw ||= text; if (text) blocks.push({ text, raw, level }); lines = []; raw = ''; continue; }
    if (DIVIDER.test(trimmed)) { flush(); blocks.push({ text: trimmed, raw: trimmed, divider: true }); continue; }
    if (/^\[[^\]]+\]:\s/.test(trimmed)) continue; // link and footnote definitions
    const item = /^(?:[-*+]|\d+[.)])\s+/.test(trimmed), content = trimmed.replace(/^(?:>\s*)+/, '').replace(/^[-*+]\s+/, '');
    if (item) flush();
    if (!content) { flush(); continue; }
    raw ||= trimmed; lines.push(content);
    if (/ {2}$|\\$/.test(line)) { const tight = blocks.length; lines[lines.length - 1] = content.replace(/\\$/, ''); flush(); if (blocks.length > tight) blocks.at(-1).hardBreak = true; }
  }
  flush();
  return blocks.map(({ hardBreak, ...block }, index) => index && blocks[index - 1].hardBreak && !block.level ? { ...block, tight: true } : block);
}

// Text only, from a parsed but never displayed document (DOMParser runs no scripts and loads nothing).
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'HEAD', 'NAV', 'FOOTER', 'ASIDE', 'FORM', 'BUTTON', 'SELECT', 'TEXTAREA', 'SVG', 'MATH', 'IFRAME', 'OBJECT', 'VIDEO', 'AUDIO', 'CANVAS', 'RT', 'RP', 'RTC']);
const INLINE = new Set(['A', 'ABBR', 'B', 'BDI', 'BDO', 'BIG', 'CITE', 'CODE', 'DATA', 'DEL', 'DFN', 'EM', 'FONT', 'I', 'INS', 'KBD', 'LABEL', 'MARK', 'Q', 'RB', 'RUBY', 'S', 'SAMP', 'SMALL', 'SPAN', 'STRIKE', 'STRONG', 'SUB', 'SUP', 'TIME', 'TT', 'U', 'VAR', 'WBR']);
export function htmlBlocks(root) {
  const blocks = []; let text = '', tight = false;
  const flush = extra => {
    const clean = text.replace(/[ \t\n\f]+/g, ' ').trim(); text = '';
    if (clean) blocks.push({ text: clean, raw: clean, ...(tight && !extra?.level ? { tight: true } : {}), ...extra });
    tight = false;
  };
  const walk = node => {
    if (node.nodeType === 3) { text += node.nodeValue; return; }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toUpperCase();
    if (SKIP.has(tag) || node.hasAttribute?.('hidden') || node.getAttribute?.('aria-hidden') === 'true') return;
    if (tag === 'BR') { const had = text.trim(); flush(); tight = Boolean(had); return; }
    if (tag === 'HR') { flush(); blocks.push({ text: '***', raw: '***', divider: true }); return; }
    const inline = INLINE.has(tag), level = /^H[1-6]$/.test(tag) ? Number(tag[1]) : 0;
    if (inline) { for (const child of node.childNodes) walk(child); return; }
    flush();
    if (level) { const before = blocks.length; for (const child of node.childNodes) walk(child); flush(); const parts = blocks.splice(before); const title = parts.map(part => part.text).join(' '); if (title) blocks.push({ text: title, raw: title, level }); return; }
    for (const child of node.childNodes) walk(child);
    flush();
  };
  walk(root); flush();
  return blocks;
}
export function htmlDocumentBlocks(document) {
  const length = node => node?.textContent.length || 0, body = document.body;
  const main = [...body.querySelectorAll('article, main')].sort((a, b) => length(b) - length(a))[0];
  return htmlBlocks(main && length(main) > length(body) / 2 ? main : body);
}

// --- Finding chapters ----------------------------------------------------------------------------
// The story title is a single highest heading at the top with other headings below it.
export function readSource(blocks, { name = '', title = '' } = {}) {
  const file = name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
  const headings = blocks.filter(block => block.level), top = Math.min(...headings.map(block => block.level));
  const highest = headings.filter(block => block.level === top), index = blocks.indexOf(highest[0]);
  if (highest.length === 1 && index === blocks.findIndex(block => !block.divider) && !plainHeading(highest[0].text)) return { title: highest[0].text.slice(0, 200), blocks: blocks.filter((_, at) => at !== index) };
  return { title: (title || file).slice(0, 200), blocks };
}
export const blocksText = blocks => blocks.reduce((all, block) => all + (all ? (block.tight ? '\n' : '\n\n') : '') + block.text, '').trim();
const bodyOf = blocks => blocks.filter(block => !block.divider);
const hasBody = blocks => bodyOf(blocks).some(block => !block.level && /[\p{L}\p{N}]/u.test(block.text));
const trimDividers = blocks => { let a = 0, b = blocks.length; while (a < b && blocks[a].divider) a++; while (b > a && blocks[b - 1].divider) b--; return blocks.slice(a, b); };
const length = blocks => blocks.reduce((n, block) => n + block.text.length + 2, 0);

// One paragraph longer than a chapter may be is cut after a sentence.
function cutBlock(block, limit) {
  const pieces = []; let rest = block.text;
  while (rest.length > limit) {
    const head = rest.slice(0, limit), ends = [...head.matchAll(/[.!?…。！？]["'”’»」』)]*(?:\s+|(?<=[。！？」』]))/gu)], last = ends.at(-1);
    let at = last && last.index + last[0].length > limit / 2 ? last.index + last[0].length : head.lastIndexOf(' ') > limit / 2 ? head.lastIndexOf(' ') + 1 : limit;
    if (/[\uD800-\uDBFF]/.test(rest[at - 1])) at--;
    pieces.push({ ...block, text: rest.slice(0, at).trim() }); rest = rest.slice(at).trim();
  }
  if (rest) pieces.push({ ...block, text: rest });
  return pieces;
}
// Consecutive blocks packed into groups of similar length, none above the limit.
function pack(blocks, parts, limit) {
  const pieces = blocks.flatMap(block => block.text.length + 2 > limit ? cutBlock(block, limit - 2) : [block]);
  const goal = length(pieces) / Math.max(1, parts), groups = [];
  let current = [], n = 0;
  for (const piece of pieces) {
    const add = piece.text.length + 2;
    if (current.length && (n + add > limit || n + add / 2 > goal)) { groups.push(current); current = []; n = 0; }
    current.push(piece); n += add;
  }
  if (current.length) groups.push(current);
  if (groups.length > parts && groups.length > 1 && length(groups.at(-1)) < goal / 3 && length(groups.at(-1)) + length(groups.at(-2)) <= limit) { const tail = groups.pop(); groups.at(-1).push(...tail); }
  return groups;
}
// Chapters longer than a saved chapter may be become numbered parts. Run again before saving.
export function fitChapters(chapters, language) {
  const limit = chapterCap(language);
  return chapters.flatMap(chapter => {
    const n = length(chapter.blocks);
    if (n <= limit) return [chapter];
    return pack(chapter.blocks, Math.ceil(n / (limit * 0.9)), limit).map((blocks, index) => ({ ...chapter, title: chapter.title ? `${chapter.title} (${index + 1})` : '', blocks }));
  });
}
const matchesMarker = (block, marker) => block.raw.toLocaleLowerCase().startsWith(marker.trim().toLocaleLowerCase()) || block.text.toLocaleLowerCase().startsWith(marker.trim().toLocaleLowerCase());
function starts(block, rule) {
  if (rule.type === 'heading') return Boolean(block.level) && block.level <= rule.level;
  if (rule.type === 'divider') return Boolean(block.divider);
  return rule.type === 'marker' && rule.marker.trim() !== '' && matchesMarker(block, rule.marker);
}
// rule: {type:'heading', level} | {type:'divider'} | {type:'marker', marker} | {type:'length'}. Each chapter is
// {title, blocks, include, before?}; an empty title is numbered when the story is saved.
export function splitChapters(blocks, rule, language) {
  if (rule.type === 'length') {
    const body = trimDividers(blocks);
    return fitChapters(pack(body, Math.max(1, Math.round(length(body) / chapterTarget(language))), chapterCap(language)).map(group => ({ title: '', blocks: group, include: true })), language);
  }
  const sections = [{ title: '', blocks: [], before: true }];
  for (const block of blocks) {
    if (!starts(block, rule)) { sections.at(-1).blocks.push(block); continue; }
    // A short line is the chapter's title; a long paragraph that begins with the marker stays in the text.
    const short = block.text.length <= 120 && !block.divider;
    sections.push({ title: short ? block.text : '', blocks: short || block.divider ? [] : [block] });
  }
  const used = sections.map(section => ({ ...section, blocks: trimDividers(section.blocks) })).filter(section => hasBody(section.blocks));
  const total = used.reduce((n, section) => n + length(section.blocks), 0);
  return fitChapters(used.map(({ before, ...section }) => ({ ...section, ...(before && used.length > 1 ? { before: true } : {}), include: !before || used.length === 1 || rule.type === 'divider' || length(section.blocks) > total / 4 })), language);
}
// What this file offers, most natural first. `starts` counts marked chapters, without text before the first one.
const marked = chapters => chapters.filter(chapter => !chapter.before).length;
export function splitOptions(blocks, language) {
  const options = [], seen = new Set();
  const add = rule => {
    const chapters = splitChapters(blocks, rule, language), key = chapters.length;
    if (rule.type !== 'length' && (marked(chapters) < 2 || seen.has(key))) return;
    seen.add(key); options.push({ rule, chapters });
  };
  const levels = [...new Set(blocks.filter(block => block.level).map(block => block.level))].sort();
  for (const level of levels) { if (options.length < 3) add({ type: 'heading', level }); }
  add({ type: 'divider' }); add({ type: 'length' });
  return options;
}
export const suggestedOption = options => options.find(option => option.rule.type === 'heading') || options.find(option => option.rule.type === 'length');

// --- Saving --------------------------------------------------------------------------------------
// Text as imported (French only gets non-breaking spaces before punctuation), without notes yet: `asWritten` versions are exempt from the script rules for generated
// prose, and `notesNeeded` lets the reader offer to add notes (js/reader/story-rebuild.js).
export function importedStory({ title, chapters, language, difficulty, framework }, { newId = () => crypto.randomUUID(), now = new Date(), chapterName = n => `Chapter ${n}` } = {}) {
  const kept = fitChapters(chapters.filter(chapter => chapter.include && hasBody(chapter.blocks)), language);
  if (!kept.length) throw fault('empty', 'Choose at least one chapter.');
  const createdAt = new Date(now).toISOString(), name = title.trim().slice(0, 200), id = newId();
  const saved = kept.map((chapter, index) => {
    const version = { id: newId(), title: frenchSpacing((chapter.title.trim() || (kept.length === 1 ? name : '') || chapterName(index + 1)).slice(0, 300), language), story: frenchSpacing(blocksText(chapter.blocks), language), glossary: [], createdAt, difficulty, framework, asWritten: true, notesNeeded: true };
    return { id: newId(), activeVersionId: version.id, versions: [version], prompt: '', help: [], createdAt };
  });
  const first = saved[0].versions[0];
  return { id, language, difficulty, readingStartingPoint: difficulty, title: name || first.title, story: first.story, glossary: [], topic: '', practice: '', createdAt, importedAt: createdAt, source: 'text',
    activeVersionId: first.id, chapters: saved, paths: [{ id: 'original', name: 'Original', entries: saved.map(chapter => ({ chapterId: chapter.id, versionId: chapter.activeVersionId })) }], activePathId: 'original' };
}
