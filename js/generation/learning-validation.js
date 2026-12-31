import { SIMPLIFY_LEVELS } from './prompts.js';
import { glossaryRanges, resolveGlossaryForms, russianStressPositions, stripRussianStress, withRussianStress } from '../reader/reader-text.js';
import { frenchSpacing } from '../core/locales.js';
import { FRENCH_ELISION, unelided } from '../analysis/word-frequency.js';
const baseLanguage = code => String(code || '').trim().split('-')[0].toLowerCase();

export const SAFEGUARD_VERSION = '2026-12-16.1';
// A generous transport/storage bound, independent of note count and reading level.
export const MAX_CONTENT_UNITS = 1000000;
export function validateContentSize(value) {
  if (JSON.stringify(value).length > MAX_CONTENT_UNITS) invalid('The response exceeds the technical size limit of 1000000 UTF-16 units.');
}
// repairBrackets: notes replies only. Models occasionally close a nested array or object with the wrong bracket
// (`[[393,"Anzeigetafel"]}` or `"…"}},{`) in an otherwise complete reply. Only after JSON.parse fails, the first
// mismatched closer is fixed by inserting the expected closer or deleting the stray one (at most 3 fixes), and the
// first text that parses is used. Unclosed brackets at the end (a cut-off reply) are never completed, and the result
// still goes through the full note validation.
export function parseContent(raw, { repairBrackets = false } = {}) {
  if (String(raw).length > MAX_CONTENT_UNITS) invalid('The response exceeds the technical size limit of 1000000 UTF-16 units.');
  const text = String(raw).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(text); }
  catch {
    const repaired = repairBrackets ? repairedJson(text) : undefined;
    if (repaired !== undefined) return repaired;
    throw Object.assign(new Error('The response was not valid JSON. Explicitly retry or discard this request.'), { code: 'invalid_json' });
  }
}
// Some models answer a prose request with the story itself: a title line, an empty line and the text. Only that
// shape is read. A first line ending like a sentence or an introduction is not a title, and anything that looks
// like a JSON reply stays one, so a broken or cut-off object is never shown as a story.
function plainProse(raw) {
  const text = String(raw).trim().replace(/\r\n?/g, '\n');
  if (/^[{\[`]|"(?:title|story)"\s*:/.test(text)) return;
  const [, first = '', rest = ''] = /^([^\n]*)\n[ \t]*\n([\s\S]*)$/.exec(text) || [];
  const title = first.replace(/^#+\s*|\*\*|__/g, '').replace(/^title:\s*/i, '').trim(), story = rest.trim();
  if (title && title.length <= 100 && !/[.,:;!。、，：；！]$/.test(title) && story.length >= 80) return { title, story };
}
// Model prose sometimes contains literal paragraph breaks inside JSON strings, or comes without JSON at all.
export function parseProseContent(raw) {
  try { return parseContent(raw); }
  catch (error) {
    if (error.code !== 'invalid_json') throw error;
    const text = String(raw);
    const escaped = text.replace(/"(?:\\[\s\S]|[^"\\])*"/g, quoted =>
      quoted.replace(/\\[\s\S]|[\r\n\t]/g, token =>
        token.length === 1 ? JSON.stringify(token).slice(1, -1) : token));
    if (escaped !== text) try { return parseContent(escaped); } catch { /* not an object with line breaks */ }
    const plain = plainProse(text);
    if (plain) return plain;
    throw error;
  }
}
const CLOSERS = { '{': '}', '[': ']' };
function firstMismatch(text) {
  const stack = [];
  for (let i = 0, quoted = false; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false; continue; }
    if (c === '"') quoted = true;
    else if (c === '{' || c === '[') stack.push(CLOSERS[c]);
    else if (c === '}' || c === ']') { const expected = stack.pop(); if (c !== expected) return { at: i, expected }; }
  }
  return null;
}
function repairedJson(text, fixes = 3) {
  const mismatch = fixes > 0 && firstMismatch(text);
  if (!mismatch) return undefined;
  const { at, expected } = mismatch;
  const candidates = [text.slice(0, at) + text.slice(at + 1)];
  if (expected) candidates.unshift(text.slice(0, at) + expected + text.slice(at));
  for (const candidate of candidates) {
    try { return JSON.parse(candidate); } catch { /* try a further fix */ }
    const deeper = repairedJson(candidate, fixes - 1);
    if (deeper !== undefined) return deeper;
  }
  return undefined;
}
function invalid(message) { throw new Error(`${message} Explicitly retry or discard this request.`); }
export function boundedText(value, max, field) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) invalid(`${field} must be nonblank text of at most ${max} characters.`);
}
export function validateScript(text, language) {
  const base = baseLanguage(language);
  const allowed = base === 'ja' ? /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]/u : /\p{Script=Cyrillic}/u;
  if (['ja', 'ru'].includes(base) && [...text].some(c => /\p{L}/u.test(c) && !allowed.test(c))) invalid(`${base === 'ja' ? 'Japanese' : 'Russian'} text must use its target script without Latin transliteration.`);
}
export function wordCount(text) { return (text.match(/[\p{L}\p{M}]+(?:['’–-][\p{L}\p{M}]+)*/gu) || []).length; }
export function sentenceCount(text) { return (text.match(/[。！？!?]+/gu) || []).length; }
// asWritten: text the learner imported. It may mix scripts and is kept as it is, so only generated text is held to
// the target script; the size bounds still apply.
export function validateProse(value, language, { asWritten = false } = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('The response must be a story object.');
  boundedText(value.title, 500, 'Title'); boundedText(value.story, 30000, 'Chapter');
  if (!asWritten) { validateScript(value.title, language); validateScript(value.story, language); }
  return {title:value.title, story:value.story};
}
// The polish pass (PED-004) rewords finished prose; a reply far from its length lost or added story.
export function validatePolish(value, prose, language, difficulty = '') {
  const polished = validateProse(value, language), ratio = polished.story.length / prose.story.length;
  // Beginner editors can cut incidental detail while retaining the main event.
  const minimum = SIMPLIFY_LEVELS.has(difficulty) ? 0.4 : 0.7;
  if (ratio < minimum || ratio > 1.5) invalid('The revised chapter must keep about the same length.');
  return polished;
}
// Word anchors (PED-002): the app numbers every word of the chapter and the notes request carries those numbers,
// so each note names the occurrences it explains instead of a spelling. Numbers count word-like segments of the
// whole chapter from 1 (Intl.Segmenter, the same on request and validation; a mismatch is repaired from the form).
const tokenCache = new Map();
export function wordTokens(story, language) {
  const key = `${language}\u0000${story}`;
  if (tokenCache.has(key)) return tokenCache.get(key);
  const segmenter = new Intl.Segmenter(String(language || '').split('-')[0] || undefined, { granularity: 'word' });
  // French l’homme is two words to explain, l’ and homme, though the segmenter keeps it whole.
  const french = baseLanguage(language) === 'fr';
  const tokens = [...segmenter.segment(story)].filter(item => item.isWordLike).flatMap(item => {
    const start = item.index, end = start + item.segment.length, clipped = french ? item.segment.match(FRENCH_ELISION)?.[0].length : 0;
    return clipped ? [{ start, end: start + clipped }, { start: start + clipped, end }] : [{ start, end }];
  }).map((token, index) => ({ id: index + 1, ...token }));
  if (tokenCache.size > 8) tokenCache.clear();
  tokenCache.set(key, tokens);
  return tokens;
}
// The chapter text in [start, end) with a marker [n] before every word: what a notes request sends as chapter.story.
export function numberedText(story, language, start = 0, end = story.length) {
  let text = '', cursor = start;
  for (const token of wordTokens(story, language)) {
    if (token.start < start || token.end > end) continue;
    text += `${story.slice(cursor, token.start)}[${token.id}]`; cursor = token.start;
  }
  return text + story.slice(cursor, end);
}
// Most occurrences one generated note may list; a technical bound, not a pedagogical target.
export const MAX_NOTE_OCCURRENCES = 200;
const squash = text => stripRussianStress(String(text).normalize('NFC')).replace(/[\s.…]+/gu, '');
const inRange = (range, area) => range.start >= area.start && range.end <= area.end;
// A saved range still covers whole words, as glossaryRanges would match it (Japanese has no word boundaries).
const wordCharacter = value => Boolean(value && /[\p{L}\p{N}\p{M}_]/u.test(value));
function wholeWords(story, { start, end }) {
  const text = story.slice(start, end);
  if (!text.trim()) return false;
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return true;
  return (!wordCharacter(text[0]) || !wordCharacter(story[start - 1])) && (!wordCharacter(text.at(-1)) || !wordCharacter(story[end]));
}
// One occurrence from a fresh reply, [id, ..., form], as exact chapter ranges inside `area` (the requested part), or
// null. The ids must spell the form; otherwise the form's own occurrence nearest to the ids is used (a split verb
// listed with the words between its parts, word splitting that differs from the model's, a slipped number), and
// without usable ids only a form that occurs once in the part.
function occurrenceRanges(item, canonical, language, area, resolve, checkScript) {
  if (!Array.isArray(item) || item.length < 2 || typeof item.at(-1) !== 'string') return null;
  const form = item.at(-1), ids = item.slice(0, -1);
  boundedText(form, 500, 'Note form'); checkScript(form);
  const tokens = wordTokens(canonical.story, language);
  const picked = ids.map(id => Number.isInteger(id) ? tokens[id - 1] : null).filter(token => token && inRange(token, area)).sort((a, b) => a.id - b.id);
  if (picked.length === ids.length && picked.length) {
    const runs = [];
    for (const token of picked) { const last = runs.at(-1); if (last && token.id === last.at(-1).id + 1) last.push(token); else if (!last || token.id !== last.at(-1).id) runs.push([token]); }
    const ranges = runs.map(run => ({ start: run[0].start, end: run.at(-1).end }));
    if (squash(ranges.map(range => canonical.story.slice(range.start, range.end)).join('')) === squash(form)) return ranges;
  }
  const pieces = resolve(form).length ? resolve(form) : resolve(stripRussianStress(form));
  if (!pieces.length) return null;
  const centre = picked.length ? picked.reduce((sum, token) => sum + token.start, 0) / picked.length : null;
  const ranges = [];
  for (const piece of pieces) {
    const found = glossaryRanges(canonical.story, piece).filter(range => inRange(range, area));
    if (!found.length || (centre === null && found.length > 1)) return null;
    ranges.push(centre === null ? found[0] : found.reduce((best, range) => Math.abs(range.start - centre) < Math.abs(best.start - centre) ? range : best));
  }
  return ranges;
}
// requireNotes: false for one part of a split notes request; the merged glossary still needs a note.
// anchor: {start, end} for a fresh reply to an anchored request (notes name occurrences in that part as
// [id, ..., form]); without it the glossary is saved notes being revalidated: anchored ones carry `at`, a list of
// chapter ranges, and older ones only `forms`, which the reader matches by spelling.
// explanationLanguage: what a fresh reply was asked to explain in; saved on each note as `lang`, absent for English.
const EXPLANATION_SCRIPTS = { ja: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u, ru: /\p{Script=Cyrillic}/u };
const EXPLANATION_LANGUAGES = new Set(['de', 'es', 'fr', 'ja', 'ru']);
export function validateNotes(value, prose, language, { requireNotes = true, anchor = null, explanationLanguage = '', asWritten = false } = {}) {
  const canonical = validateProse(prose, language, { asWritten });
  const checkScript = text => { if (!asWritten) validateScript(text, language); };
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => key !== 'glossary')) invalid('Vocabulary notes must contain only a glossary, without rewriting the chapter.');
  validateContentSize({...canonical,...value});
  if (!Array.isArray(value.glossary) || (requireNotes && value.glossary.length < 1)) invalid('The chapter needs at least one useful learning note.');
  // Notes are repaired, never trusted: only forms found in the chapter survive, and a note
  // with no attested form is dropped instead of failing a chapter whose prose is already saved.
  const glossary=[], resolved=new Map();
  const resolve=form=>{ if(!resolved.has(form)) resolved.set(form,resolveGlossaryForms(canonical.story,form)); return resolved.get(form); };
  const article=new Set(({de:'der die das den dem des ein eine einen einem einer eines',en:'a an the',es:'el la los las un una unos unas',fr:'le la les un une des du'})[String(language).split('-')[0]]?.split(' ')||[]);
  const area = anchor ? { start: Math.max(0, anchor.start | 0), end: Math.min(canonical.story.length, Number.isInteger(anchor.end) ? anchor.end : canonical.story.length) } : null;
  // One occurrence, one note: a chapter range already explained by an earlier note (chapter order) is not given a
  // second explanation. Different occurrences of one spelling can still carry different notes (homographs).
  const claimed = new Set();
  for (let note of value.glossary) {
    if (!note || typeof note !== 'object') invalid('A learning note is malformed.');
    boundedText(note.word, 500, 'Note headword'); boundedText(note.meaning, 4000, 'Note explanation');
    checkScript(note.word);
    const russian = baseLanguage(language) === 'ru';
    const word = russian ? stripRussianStress(note.word) : note.word;
    if (russian && !word.trim()) continue;
    const lang = explanationLanguage || note.lang;
    if (!(EXPLANATION_SCRIPTS[lang] ? /\p{L}/u : /[A-Za-z]/).test(note.meaning)) invalid('A learning note needs an explanation.');
    let forms, ranges = null, modelForms = Array.isArray(note.forms) ? note.forms : [];
    // Since prompt 2026-12-06.2 a fresh note gives its one occurrence directly (at: [id, ..., form]); a list of
    // occurrences (at: [[id, ..., form], ...]) from an earlier prompt is still read.
    if (area && Array.isArray(note.at) && note.at.length && !Array.isArray(note.at[0])) note = { ...note, at: [note.at] };
    if (area && Array.isArray(note.at)) {
      if (!note.at.length || note.at.length > MAX_NOTE_OCCURRENCES) invalid(`Each learning note needs 1–${MAX_NOTE_OCCURRENCES} occurrences.`);
      // One place per note: a fresh note keeps the first listed occurrence that resolves and that no earlier note
      // claimed; further places are ignored, so a note can never spread to a different word or sense.
      ranges = []; modelForms = [];
      for (let item of note.at) {
        // French matin-là is two words; a note on the first alone may arrive as “matin-”.
        if (baseLanguage(language) === 'fr' && Array.isArray(item) && typeof item.at(-1) === 'string') item = [...item.slice(0, -1), item.at(-1).replace(/(?<=\p{L})-$/u, '')];
        const found = occurrenceRanges(item, canonical, language, area, resolve, checkScript);
        if (!found || found.some(range => claimed.has(`${range.start}:${range.end}`))) continue;
        if (typeof item.at(-1) === 'string') modelForms.push(...item.at(-1).split(/\s*(?:\.{2,}|…)\s*/u).filter(Boolean));
        ranges = found; break;
      }
    } else if (!area && Array.isArray(note.at)) {
      // Saved anchored note: keep the ranges that still lie on whole chapter words.
      ranges = note.at.filter(range => range && Number.isInteger(range.start) && Number.isInteger(range.end) && range.start >= 0 && range.end > range.start && range.end <= canonical.story.length
        && wholeWords(canonical.story, range));
    } else {
      if (!Array.isArray(note.forms) || !note.forms.length || note.forms.length > 20) invalid('Each learning note needs 1–20 exact chapter forms.');
      for (const form of note.forms) { boundedText(form, 500, 'Note form'); checkScript(form); }
      forms=[...new Set(note.forms.flatMap(form => {
        const exact = resolve(form);
        return exact.length || !russian ? exact : resolve(stripRussianStress(form));
      }))];
      if (!forms.length) { // Common model slip: only an inflection absent from the chapter. Accept the headword if the chapter itself contains it.
        const words=word.trim().split(/\s+/u), bare=words.length>1&&article.has(words[0].toLowerCase())?words.slice(1).join(' '):unelided(word,language);
        forms=[...new Set([note.word,word,bare].flatMap(resolve))];
      }
      // A fresh reply that listed forms instead of occurrences: the first unclaimed occurrence in the requested part.
      if (area) ranges = forms.flatMap(form => glossaryRanges(canonical.story, form).filter(range => inRange(range, area) && !claimed.has(`${range.start}:${range.end}`))).sort((a, b) => a.start - b.start).slice(0, 1);
    }
    if (ranges) {
      const unique = new Map(ranges.map(range => [`${range.start}:${range.end}`, { start: range.start, end: range.end }]));
      ranges = [...unique.entries()].filter(([key]) => !claimed.has(key)).map(([, range]) => range).sort((a, b) => a.start - b.start);
      forms = [...new Set(ranges.map(range => canonical.story.slice(range.start, range.end)))].slice(0, 20);
      ranges = ranges.filter(range => forms.includes(canonical.story.slice(range.start, range.end)));
      if (!ranges.length) continue;
      for (const range of ranges) claimed.add(`${range.start}:${range.end}`);
    }
    if (!forms.length) continue;
    const entry = {word, meaning:frenchSpacing(note.meaning, lang), ...(EXPLANATION_LANGUAGES.has(lang) ? {lang} : {}), forms, ...(ranges ? {at:ranges} : {})};
    if (russian) {
      // Accept both fresh model headwords and saved notes being revalidated after a checkpoint.
      const stress = russianStressPositions(word === note.word ? withRussianStress(word, note.stress) : note.word);
      if (stress.length) entry.stress = stress;
      // Stress on the forms as they appear in the chapter: fresh model forms carry acute marks,
      // saved forms carry positions in formStress. The headword's stress covers a form identical to it.
      const marked = new Map(), saved = note.formStress && typeof note.formStress === 'object' && !Array.isArray(note.formStress) ? note.formStress : {};
      if (stress.length) marked.set(word.toLowerCase(), stress);
      for (const form of modelForms) {
        if (typeof form !== 'string') continue;
        const positions = russianStressPositions(form);
        if (positions.length) marked.set(stripRussianStress(form).toLowerCase(), positions);
      }
      const formStress = {};
      for (const form of entry.forms) {
        const positions = marked.get(form.toLowerCase()) || russianStressPositions(withRussianStress(form, saved[form]));
        if (positions.length) formStress[form] = positions;
      }
      if (Object.keys(formStress).length) entry.formStress = formStress;
    }
    glossary.push(entry);
  }
  if (!glossary.length && requireNotes) invalid('None of the AI vocabulary notes matched words or phrases that appear in the chapter. The story text is saved; the chapter is not ready yet.');
  // One slip into another language is tolerated; a whole reply in the wrong script is not.
  const script = EXPLANATION_SCRIPTS[explanationLanguage];
  if (script && glossary.length && !glossary.some(note => script.test(note.meaning))) invalid('The vocabulary notes are not in the chosen explanation language.');
  // Model annotations are ignored: the app owns Japanese boundaries.
  return { ...canonical, glossary };
}
// Define (PED-002): one vocabulary note the learner asked for, on the selected text. It passes the same
// repair as chapter notes, and at least one of its forms must cover part of the selection, so the new
// underline lands where the learner selected. Saved with addedBy: 'learner' beside the chapter notes.
export function validateDefinedNote(value, prose, language, selection, explanationLanguage = '', asWritten = false) {
  const { glossary } = validateNotes(value, prose, language, { requireNotes: false, explanationLanguage, asWritten });
  // The anchor is the form occurrence at the selection: the smallest range covering it, else one overlapping it.
  let best = null;
  for (const note of glossary) for (const form of note.forms) for (const range of glossaryRanges(prose.story, form)) {
    if (!(range.start < selection.end && selection.start < range.end)) continue;
    const covering = range.start <= selection.start && range.end >= selection.end;
    const better = !best || covering && !best.covering || covering === best.covering && range.end - range.start < best.end - best.start;
    if (better) best = { note, start: range.start, end: range.end, covering };
  }
  if (!best) invalid('The vocabulary note did not match the selected text in the chapter.');
  return { ...best.note, addedBy: 'learner', at: { start: best.start, end: best.end } };
}
// Splitting notes into parts (PED-002): consecutive paragraphs are grouped into parts of about targetUnits
// UTF-16 units (never below minUnits), at most maxParts of them, so a short chapter stays one request and a
// long one gets more parts of similar size instead of three ever-larger ones. Offsets are canonical.
export const MIN_NOTE_PART_UNITS = 600;
// Part size that worked in the 2026-11-26 density comparison (C1 scenes in three parts of about 1,200 units),
// rounded down so a part stays well above the ~300-unit parts that added errors on 2026-11-25.
export const NOTE_PART_TARGET_UNITS = 1000;
export const NOTE_PART_TARGET_UNITS_JA = 400;
// Requests per chapter at most; the pipeline runs at most config.parallelLimit of them at once.
export const MAX_NOTE_PARTS = 8;
// Japanese packs far more text per UTF-16 unit; at 600 most Japanese chapters never split (2026-11-25 comparison).
export const MIN_NOTE_PART_UNITS_JA = 250;
export const noteMinUnits = language => baseLanguage(language) === 'ja' ? MIN_NOTE_PART_UNITS_JA : MIN_NOTE_PART_UNITS;
export const noteTargetUnits = language => baseLanguage(language) === 'ja' ? NOTE_PART_TARGET_UNITS_JA : NOTE_PART_TARGET_UNITS;
// lead: the first part is only the opening paragraph (joined with the next ones while under half of minUnits), so
// the reader can open the chapter once that short part has its notes; the rest is split as usual.
export function notesParts(story, maxParts = 1, minUnits = MIN_NOTE_PART_UNITS, targetUnits = 0, { lead = false } = {}) {
  const text = String(story || ''), paragraphs = [];
  for (const match of text.matchAll(/[^\n]*\S[^\n]*/g)) paragraphs.push({ start: match.index, end: match.index + match[0].length });
  const limit = Math.max(1, Math.floor(maxParts) || 1);
  const parts = [];
  if (lead && limit > 1 && paragraphs.length > 1) {
    const first = { ...paragraphs[0] };
    while (paragraphs.length > 1 && first.end - first.start < minUnits / 2) first.end = paragraphs.splice(1, 1)[0].end;
    paragraphs.shift();
    if (paragraphs.length) parts.push(first); else paragraphs.push(first);
  }
  // Without a target size (older callers), parts are the text divided evenly by maxParts.
  const rest = parts.length ? text.length - parts[0].end : text.length, restLimit = limit - parts.length;
  const target = Math.max(minUnits, targetUnits || 0, Math.ceil(rest / restLimit));
  const leadCount = parts.length;
  for (const paragraph of paragraphs) {
    const last = parts.length > leadCount ? parts.at(-1) : null;
    if (last && (last.end - last.start < target || parts.length >= limit)) last.end = paragraph.end;
    else parts.push({ ...paragraph });
  }
  // A short tail joins the previous part (the lead too) instead of becoming a request of its own.
  if (parts.length > 1 && parts.at(-1).end - parts.at(-1).start < minUnits / 2) { const tail = parts.pop(); parts.at(-1).end = tail.end; }
  return parts.length > 1 ? parts.map(part => ({ ...part, text: text.slice(part.start, part.end) })) : [];
}
// Merges validated part glossaries in chapter order. Identical notes (same headword and explanation) from
// two parts become one with both parts' forms and occurrences; different explanations of one headword stay separate
// notes, each on its own occurrences.
export function mergeNoteParts(parts) {
  const merged = [], seen = new Map();
  for (const part of parts) for (const note of part.glossary || []) {
    const key = `${Array.isArray(note.at) ? 'at' : 'forms'}\u0000${note.word.trim().toLowerCase()}\u0000${note.meaning.trim().toLowerCase()}`;
    const existing = seen.get(key);
    if (!existing) { const copy = { ...note, forms: [...note.forms], ...(Array.isArray(note.at) ? { at: [...note.at] } : {}) }; seen.set(key, copy); merged.push(copy); continue; }
    for (const form of note.forms) if (!existing.forms.includes(form) && existing.forms.length < 20) existing.forms.push(form);
    if (Array.isArray(note.at)) existing.at.push(...note.at);
    if (note.formStress) existing.formStress = { ...note.formStress, ...existing.formStress };
  }
  return merged;
}
export function validateStory(value, language, unusedLegacyLength) {
  return validateNotes({glossary:value?.glossary}, validateProse(value, language), language);
}

export function validateExamples(value, language, { requireHighlight = false, explaining = '' } = {}) {
  if (!value || !Array.isArray(value.examples) || value.examples.length !== 3) invalid('The response needs exactly three examples.');
  return { examples: value.examples.map(example => {
    boundedText(example?.sentence, 2000, 'Example'); boundedText(example.translation, 4000, 'Example translation');
    validateScript(example.sentence, language);
    if (typeof example.highlight === 'string') example = { ...example, highlight: frenchSpacing(example.highlight, language) };
    example = { ...example, sentence: frenchSpacing(example.sentence, language) };
    let {highlightStart:start, highlightEnd:end} = example;
    if (requireHighlight || example.highlight !== undefined) {
      boundedText(example.highlight, example.sentence.length, 'Example highlight');
      start = example.sentence.indexOf(example.highlight);
      let last = example.sentence.lastIndexOf(example.highlight);
      // Models sometimes capitalize a highlight that is lower case mid-sentence; accept a case-only difference when
      // lowering keeps every offset (no length-changing case mappings), so the range still points into the sentence.
      const lower = example.sentence.toLowerCase(), wanted = example.highlight.toLowerCase();
      if (start < 0 && lower.length === example.sentence.length && wanted.length === example.highlight.length) { start = lower.indexOf(wanted); last = lower.lastIndexOf(wanted); }
      if (start < 0 || start !== last) invalid('An example highlight must occur exactly once in its sentence.');
      end = start + example.highlight.length;
    }
    const splitsPair = offset => offset > 0 && offset < example.sentence.length && /[\uD800-\uDBFF]/.test(example.sentence[offset-1]) && /[\uDC00-\uDFFF]/.test(example.sentence[offset]);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > example.sentence.length || splitsPair(start) || splitsPair(end)) invalid('An example highlight does not identify a complete source range.');
    return {sentence:example.sentence, translation:frenchSpacing(example.translation, explaining), highlightStart:start, highlightEnd:end};
  }) };
}
export function readingPlan(content, kind = 'story') {
  const sections = kind === 'examples' ? content.examples.map((e,i) => ({section:`example-${i}`, text:e.sentence})) : [{section:'title',text:content.title},{section:'story',text:content.story}];
  const spans = [];
  for (const source of sections) for (const match of source.text.matchAll(/\p{Script=Han}+/gu)) {
    if (match[0].length > 200) invalid('A kanji compound exceeds the technical reading limit.');
    spans.push({id:spans.length, section:source.section, text:match[0], start:match.index, end:match.index+match[0].length, context:source.text.slice(Math.max(0,match.index-100),match.index+match[0].length+100)});
  }
  return {sections, spans};
}
// Validates a readings reply that must cover exactly `spans` (all of the plan, or one part's). Returns id → kana.
export function validateReadings(plan, response, spans = plan.spans) {
  if (!response || Object.keys(response).some(key => key !== 'readings') || !Array.isArray(response.readings) || response.readings.length !== spans.length) invalid('Readings must cover exactly the requested kanji IDs without rewriting text.');
  const allowed = new Set(spans.map(span => span.id)), readings = new Map();
  for (const item of response.readings) {
    if (!item || Object.keys(item).some(key => !['id','reading'].includes(key)) || !Number.isInteger(item.id) || !allowed.has(item.id) || !plan.spans[item.id] || readings.has(item.id)) invalid('A reading ID is missing, duplicated or unknown.');
    const reading = typeof item.reading === 'string' ? item.reading.trim().normalize('NFC') : '';
    if (!reading || reading.length > 600 || !/^[\p{Script=Hiragana}\p{Script=Katakana}\u3099\u309Aー]+$/u.test(reading)) invalid('A kanji reading must contain kana only.');
    readings.set(item.id, reading);
  }
  return readings;
}
// Kanji spans one readings part covers: the title's in the first part, and the story's that start in its range
// (up to the next part's start, so nothing between parts is lost).
export function readingSpansFor(plan, parts, index) {
  const start = index === 0 ? 0 : parts[index].start, end = index + 1 < parts.length ? parts[index + 1].start : Infinity;
  return plan.spans.filter(span => span.section === 'title' ? index === 0 : span.start >= start && span.start < end);
}
export function attachReadings(content, plan, response, kind = 'story') {
  return attachReadingMap(content, plan, validateReadings(plan, response), kind);
}
// Segments from validated readings. Spans without a reading yet (parts still running) stay plain text.
export function attachReadingMap(content, plan, readings, kind = 'story') {
  const result = JSON.parse(JSON.stringify(content));
  for (const source of plan.sections) {
    const segments = []; let cursor = 0;
    for (const span of plan.spans.filter(s => s.section === source.section)) {
      if (span.start > cursor) segments.push({text:source.text.slice(cursor,span.start)});
      const reading = readings.get(span.id);
      segments.push(reading ? {text:source.text.slice(span.start,span.end),reading} : {text:source.text.slice(span.start,span.end)}); cursor=span.end;
    }
    if (cursor < source.text.length) segments.push({text:source.text.slice(cursor)});
    if (segments.map(p=>p.text).join('') !== source.text) invalid('Reading boundaries do not match canonical text.');
    if (kind === 'examples') result.examples[Number(source.section.slice(8))].segments=segments;
    else result[`${source.section}Segments`]=segments;
  }
  return result;
}
