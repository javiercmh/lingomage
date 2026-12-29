// Align model-provided readings with app-extracted kanji runs. Never guess an
// ambiguous pronunciation; display fallback preserves legacy annotation data.
import { localize, t } from '../core/i18n.js';
export function japaneseSegments(canonical, segments, strict = false) {
  const fail = () => { throw new Error('Japanese readings could not be aligned. Generate again to explicitly retry.'); };
  const valid = Array.isArray(segments) && segments.every(p => p && typeof p.text === 'string' && (p.reading == null || typeof p.reading === 'string')) && segments.map(p => p.text).join('') === canonical;
  if (!valid) { if (strict) fail(); return [{ text: canonical }]; }
  const han = text => /\p{Script=Han}/u.test(text);
  const fold = text => text.normalize('NFC').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  const kana = text => /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(text);
  return segments.flatMap(segment => {
    const reading = typeof segment.reading === 'string' ? segment.reading.trim() : '';
    if (!han(segment.text)) return [{ text: segment.text }];
    if (!reading || segment.text.length > 1000 || reading.length > 2000) { if (strict) fail(); return [segment]; }
    const runs = segment.text.match(/\p{Script=Han}+|[^\p{Script=Han}]+/gu);
    const memo = new Map();
    const visit = (index, cursor) => {
      if (index === runs.length) return cursor === reading.length ? [[]] : [];
      const key = `${index}:${cursor}`; if (memo.has(key)) return memo.get(key);
      const run = runs[index], solutions = [];
      if (!han(run)) {
        // Kana, punctuation and spaces are fixed anchors, never ruby bases.
        if (fold(reading.slice(cursor, cursor + run.length)) === fold(run)) {
          for (const tail of visit(index + 1, cursor + run.length)) solutions.push([{ text: run }, ...tail]);
        }
        // Models sometimes omit punctuation/whitespace from the reading.
        if (/^[\p{P}\p{Z}\s]+$/u.test(run)) {
          for (const tail of visit(index + 1, cursor)) solutions.push([{ text: run }, ...tail]);
        }
      } else {
        for (let end = cursor + 1; end <= reading.length; end++) {
          const part = reading.slice(cursor, end); if (!kana(part)) break;
          for (const tail of visit(index + 1, end)) solutions.push([{ text: run, reading: part }, ...tail]);
          if (solutions.length > 1) break;
        }
      }
      memo.set(key, solutions.slice(0, 2)); return memo.get(key);
    };
    const aligned = visit(0, 0);
    if (aligned.length === 1) return aligned[0];
    if (strict) fail();
    return [segment];
  });
}

// The furigana of canonical[start, end), as segments, for saving with a lookup. Undefined when the range has no
// kanji, or any of its kanji has no reading or only part of one: a reading is never guessed.
export function rubyRange(canonical, segments, start, end) {
  if (!segments || !(start >= 0 && end > start && end <= canonical.length)) return undefined;
  const parts = [];
  let at = 0, readings = 0;
  for (const part of japaneseSegments(canonical, segments)) {
    const from = at; at += part.text.length;
    if (at <= start || from >= end) continue;
    const text = part.text.slice(Math.max(0, start - from), end - from);
    if (/\p{Script=Han}/u.test(text)) {
      if (!part.reading || text !== part.text) return undefined;
      parts.push({ text, reading: part.reading }); readings++;
    } else parts.push({ text });
  }
  return readings ? parts : undefined;
}

export function glossaryRanges(canonical, form, firstOnly = false) {
  const ranges=[];
  const wordCharacter = value => Boolean(value && /[\p{L}\p{N}\p{M}_]/u.test(value));
  const usesJapaneseScript = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(form);
  let from=0;
  while (from <= canonical.length-form.length) {
    const start=canonical.indexOf(form,from);if(start<0)break;
    const end=start+form.length;
    if (usesJapaneseScript || (!wordCharacter(form[0]) || !wordCharacter(canonical[start-1])) && (!wordCharacter(form[form.length-1]) || !wordCharacter(canonical[end]))) {
      ranges.push({start,end});if(firstOnly)break;
    }
    from=start+1;
  }
  return ranges;
}
export function hasGlossaryForm(canonical, form) {
  return typeof form === 'string' && form.length>0 && glossaryRanges(canonical,form,true).length>0;
}
// Tolerant lookup used only to repair model-listed note forms. It returns exact
// chapter text, so reader matching and storage keep using literal substrings.
const FOLD_PUNCTUATION = [[/[\u2018\u2019\u201A\u201B\u2032\u02BC]/u, "'"], [/[\u201C\u201D\u201E\u201F\u00AB\u00BB\u2039\u203A]/u, '"'], [/[\u2010-\u2015\u2212]/u, '-'], [/[\s\u00A0]/u, ' ']];
function foldUnit(unit) {
  let value = unit.normalize('NFC').toLowerCase().replace(/ё/gu, 'е');
  for (const [pattern, replacement] of FOLD_PUNCTUATION) if (pattern.test(value)) return replacement;
  return value;
}
function foldedUnits(text) {
  const units = [];
  for (const match of text.matchAll(/[\s\S][\p{M}]*/gu)) {
    const key = foldUnit(match[0]);
    if (key === ' ' && units.length && units[units.length - 1].key === ' ') { units[units.length - 1].end = match.index + match[0].length; continue; }
    units.push({key, start: match.index, end: match.index + match[0].length});
  }
  return units;
}
let foldedCache = {text: null, units: []};
function tolerantRange(canonical, form) {
  const wanted = foldedUnits(form.trim().replace(/^[^\p{L}\p{N}\p{M}]+|[^\p{L}\p{N}\p{M}]+$/gu, '')).map(unit => unit.key);
  if (!wanted.length) return null;
  if (foldedCache.text !== canonical) foldedCache = {text: canonical, units: foldedUnits(canonical)};
  const units = foldedCache.units;
  const wordCharacter = value => Boolean(value && /[\p{L}\p{N}\p{M}_]/u.test(value));
  const japanese = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(form);
  for (let i = 0; i + wanted.length <= units.length; i++) {
    if (units[i].key !== wanted[0]) continue;
    let ok = true;
    for (let j = 1; j < wanted.length && ok; j++) ok = units[i + j].key === wanted[j];
    if (!ok) continue;
    const start = units[i].start, end = units[i + wanted.length - 1].end;
    if (japanese || (!wordCharacter(canonical[start]) || !wordCharacter(canonical[start - 1])) && (!wordCharacter(canonical[end - 1]) || !wordCharacter(canonical[end]))) return {start, end};
  }
  return null;
}
// Map one model-listed form to exact chapter text. A discontinuous form such as
// "winkte ... herüber" becomes its separately attested parts. Returns [] when
// the chapter does not contain it, so callers drop it rather than invent evidence.
export function resolveGlossaryForms(canonical, form) {
  if (typeof form !== 'string' || !form.trim()) return [];
  if (hasGlossaryForm(canonical, form)) return [form];
  const whole = tolerantRange(canonical, form);
  if (whole) return [canonical.slice(whole.start, whole.end)];
  const parts = form.split(/\s*(?:\.{2,}|\u2026)\s*/u).map(part => part.trim()).filter(Boolean);
  if (parts.length < 2) return [];
  const resolved = parts.map(part => hasGlossaryForm(canonical, part) ? part : (() => { const range = tolerantRange(canonical, part); return range ? canonical.slice(range.start, range.end) : null; })());
  return resolved.every(Boolean) ? [...new Set(resolved)] : [];
}
// An anchored note carries `at`: a Define note one range ({start, end}), a generated note a list of them. It
// attaches only there, so another occurrence of the same form, possibly with another meaning, never shows it.
// A range attaches only while the chapter text there is still one of the note's forms.
export function anchoredRanges(canonical, note) {
  const at = note?.at;
  if (!at || !note.meaning || !Array.isArray(note.forms)) return [];
  return (Array.isArray(at) ? at : [at]).flatMap(range => {
    if (!range || !Number.isInteger(range.start) || !Number.isInteger(range.end) || range.start < 0 || range.end <= range.start || range.end > canonical.length) return [];
    const text = canonical.slice(range.start, range.end);
    return note.forms.includes(text) ? [{ start: range.start, end: range.end, form: text }] : [];
  });
}
export function anchoredRange(canonical, note) {
  return note?.at && !Array.isArray(note.at) ? anchoredRanges(canonical, note)[0] || null : null;
}

export function findGlossaryMatches(canonical, glossary = [], { nested = false } = {}) {
  const occupied=new Uint8Array(canonical.length),byLearner=new Uint8Array(canonical.length),chosen=[],leftover=[];
  // The learner's Define notes first, then generated anchored notes, longest first so an expression keeps its
  // place and a word inside it can still show as an inner match. Define notes that overlap share one match over
  // all of them, newest first, so none of them is hidden.
  const anchored = glossary.flatMap((note, order) => anchoredRanges(canonical, note).map((range, index) => ({ ...range, notes: [note], anchored: true, learner: note.addedBy === 'learner', order, index })));
  const learnerRanges = anchored.filter(item => item.learner).sort((a, b) => a.start - b.start), groups = [];
  for (const item of learnerRanges) {
    const group = groups.at(-1);
    if (group && item.start < group.end) { group.end = Math.max(group.end, item.end); group.items.push(item); }
    else groups.push({ start: item.start, end: item.end, items: [item] });
  }
  for (const { start, end, items } of groups) {
    chosen.push({ start, end, form: canonical.slice(start, end), notes: items.sort((a, b) => b.order - a.order).map(item => item.notes[0]), anchored: true });
    occupied.fill(1, start, end); byLearner.fill(1, start, end);
  }
  const generated = anchored.filter(item => !item.learner).sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start);
  for (const { learner, order, index, ...candidate } of generated) {
    if (occupied.subarray(candidate.start, candidate.end).some(value => value)) { leftover.push(candidate); continue; }
    chosen.push(candidate); occupied.fill(1, candidate.start, candidate.end);
  }
  const learnerOccupied = byLearner.some(value => value);
  // The learner's note prevails: a spelling-matched (older) note whose first occurrence is where the learner
  // defined a word (for example notes that arrived after Define, or a rebuild) is not shown, rather than moving to
  // a later occurrence it was not written for.
  const suppressed = new Set();
  if (learnerOccupied) for (const note of glossary) {
    if (note?.at || !Array.isArray(note?.forms)) continue;
    let first = null;
    for (const form of note.forms) { if (typeof form !== 'string' || !form.length) continue; const range = glossaryRanges(canonical, form, true)[0]; if (range && (!first || range.start < first.start)) first = range; }
    if (first && byLearner.subarray(first.start, first.end).some(value => value)) suppressed.add(note);
  }
  // Group repeated forms before scanning. Process one length at a time so a
  // larger glossary does not allocate every candidate across every length.
  const forms=new Map();
  for (const note of glossary) for (const form of Array.isArray(note?.forms) && !note.at && !suppressed.has(note) ? note.forms : []) {
    if (typeof form !== 'string' || !form.length || !note?.meaning) continue;
    if(!forms.has(form))forms.set(form,{form,notes:[],identities:new Map()});
    const group=forms.get(form);
    if(!group.identities.has(note.word))group.identities.set(note.word,new Set());
    const meanings=group.identities.get(note.word);
    if(!meanings.has(note.meaning)){meanings.add(note.meaning);group.notes.push(note);}
  }
  const lengths=new Map();
  for(const group of forms.values()){
    if(!lengths.has(group.form.length))lengths.set(group.form.length,[]);
    lengths.get(group.form.length).push(group);
  }
  for(const length of [...lengths.keys()].sort((a,b)=>b-a)) {
    const candidates=[];
    for(const group of lengths.get(length))for(const range of glossaryRanges(canonical,group.form))candidates.push({...range,form:group.form,notes:group.notes});
    candidates.sort((a,b)=>a.start-b.start);
    for(const candidate of candidates){
      if(occupied.subarray(candidate.start,candidate.end).some(value=>value)){leftover.push(candidate);continue;}
      chosen.push(candidate);occupied.fill(1,candidate.start,candidate.end);
    }
  }
  if(nested){
    // A longer phrase must not hide a shorter listed form inside it: the learner who
    // selects "в руках" needs that form's note, not the enclosing phrase's.
    const outers=[...chosen],taken=new Uint8Array(canonical.length);
    leftover.sort((a,b)=>(b.end-b.start)-(a.end-a.start)||a.start-b.start);
    for(const candidate of leftover){
      if(!outers.some(outer=>outer.start<=candidate.start&&candidate.end<=outer.end&&(outer.end-outer.start)>(candidate.end-candidate.start)))continue;
      if(taken.subarray(candidate.start,candidate.end).some(value=>value))continue;
      // Where a Define note is, only a word strictly inside it may open something else.
      if(learnerRanges.some(own=>own.start<candidate.end&&candidate.start<own.end&&!(own.start<=candidate.start&&candidate.end<=own.end&&own.end-own.start>candidate.end-candidate.start)))continue;
      chosen.push({...candidate,inner:true});taken.fill(1,candidate.start,candidate.end);
    }
  }
  return chosen.sort((a,b)=>a.start-b.start||(b.end-b.start)-(a.end-a.start));
}

// PED-002: display each explanation once; validation still uses every occurrence.
export function firstGlossaryMatches(canonical, glossary = [], options = {}) {
  const seen = new Set();
  const seenGroups = new WeakSet(), shownAt = new WeakMap();
  const normalize = value => String(value || '').normalize('NFC').trim().replace(/\s+/gu, ' ');
  // Pieces of one occurrence (a split verb: füge … hinzu) lie in one sentence; another occurrence of the same note
  // in a later sentence is not shown.
  const sameSentence = (a, b) => !/[.!?。！？]|\n/u.test(canonical.slice(Math.min(a.end, b.end), Math.max(a.start, b.start)));
  return findGlossaryMatches(canonical, glossary, options).flatMap(match => {
    if (seenGroups.has(match.notes)) return [];
    seenGroups.add(match.notes);
    const notes = match.notes.filter(note => {
      // An anchored note shows at the first of its occurrences that is displayed, on every piece of that
      // occurrence; its other occurrences stay selectable.
      if (match.anchored) { const first = shownAt.get(note); if (first) return sameSentence(first, match); shownAt.set(note, match); return true; }
      const key = JSON.stringify([normalize(note.word || note.forms?.[0]), normalize(note.meaning)]);
      if (seen.has(key)) return false;
      seen.add(key); return true;
    });
    return notes.length ? [{ ...match, notes }] : [];
  });
}

export function annotatedText(container, canonical, segments, { glossary = [], language = '', onNote = () => {} } = {}) {
  container.textContent = '';
  container.lang = language;
  const valid = Array.isArray(segments) && segments.every(part => part && typeof part.text === 'string') && segments.map(part => part.text).join('') === canonical;
  const matches = firstGlossaryMatches(canonical, glossary, { nested: true });
  // Flatten to non-overlapping display spans; an inner match owns its own text.
  const spans = [];
  for (const match of matches.filter(item => !item.inner)) {
    let from = match.start;
    for (const inner of matches.filter(item => item.inner && item.start >= match.start && item.end <= match.end)) {
      if (inner.start > from) spans.push({ match, start: from, end: inner.start });
      spans.push({ match: inner, start: inner.start, end: inner.end }); from = inner.end;
    }
    if (from < match.end) spans.push({ match, start: from, end: match.end });
  }
  spans.sort((a, b) => a.start - b.start);
  const controls = new Map();
  const parts = language.startsWith('ja') ? japaneseSegments(canonical, segments) : valid ? segments : [{ text: canonical }];
  let offset = 0;
  const triggerFor = (match, start, end) => {
    const trigger = document.createElement('span');
    trigger.className = 'gloss-note-trigger'; trigger.lang = language;
    trigger.textContent = canonical.slice(start, end);
    if (!controls.has(match)) {
      controls.set(match, trigger);
      trigger.setAttribute('role', 'button'); trigger.tabIndex = 0;
      trigger.setAttribute('aria-label', localize(`Word note for ${canonical.slice(match.start, match.end)}`));
      trigger.setAttribute('aria-haspopup', 'dialog');
      trigger.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault(); onNote(event, trigger, match.notes, canonical.slice(match.start, match.end));
      });
    }
    trigger.addEventListener('click', event => onNote(event, controls.get(match), match.notes, canonical.slice(match.start, match.end)));
    return trigger;
  };
  const nodes = []; // what goes directly in the container, with its canonical range
  for (const part of parts) {
    const partStart = offset, partEnd = offset + part.text.length;
    const ruby = part.reading ? document.createElement('ruby') : null;
    const place = (node, start, end) => { if (ruby) ruby.append(node); else nodes.push({ node, start, end }); };
    let cursor = partStart;
    for (const { match, start: spanStart, end: spanEnd } of spans) {
      const start = Math.max(partStart, spanStart), end = Math.min(partEnd, spanEnd);
      if (end <= start) continue;
      if (start > cursor) place(document.createTextNode(canonical.slice(cursor, start)), cursor, start);
      place(triggerFor(match, start, end), start, end); cursor = end;
    }
    if (cursor < partEnd) place(document.createTextNode(canonical.slice(cursor, partEnd)), cursor, partEnd);
    if (ruby) {
      // The stylesheet draws the reading from its attribute. As real text it blocks Android's selection: a long press
      // on it selects nothing and a dragged handle stops at it or jumps.
      const reading = document.createElement('rt'); reading.dataset.reading = part.reading; ruby.append(reading);
      nodes.push({ node: ruby, start: partStart, end: partEnd });
    }
    offset = partEnd;
  }
  // A noted word drawn in several pieces (借 with its reading, then りる) gets one element, so a long press can take it whole.
  if (language.startsWith('ja')) for (const match of matches.filter(item => !item.inner)) {
    const first = nodes.findIndex(item => item.start === match.start), last = nodes.findIndex(item => item.end === match.end);
    if (first < 0 || last <= first) continue;
    const word = document.createElement('span'); word.className = 'noted-word';
    for (const { node } of nodes.splice(first, last - first + 1, { node: word, start: match.start, end: match.end })) word.append(node);
  }
  for (const { node } of nodes) container.append(node);
  container.addEventListener('copy', event => {
    const selection = getCanonicalSelection(container);
    if (!selection) return;
    event.clipboardData?.setData('text/plain', selection.text); event.preventDefault();
  });
}

export function selectCanonicalText(root) {
  const selection = window.getSelection(), range = document.createRange();
  range.selectNodeContents(root); selection.removeAllRanges(); selection.addRange(range);
}

export function canonicalOffsetForNode(root, node, offset) {
  if (!node || !root.contains(node)) return null;
  const reading = node.nodeType === Node.ELEMENT_NODE ? node.closest('rt') : node.parentElement?.closest('rt');
  if (reading) { node = reading; offset = 0; }
  if (node.nodeType !== Node.TEXT_NODE && (offset < 0 || offset > node.childNodes.length)) return null;
  let total = 0, found = false;
  const count = current => {
    if (current.nodeType === Node.ELEMENT_NODE && current.matches('rt')) return;
    if (current.nodeType === Node.TEXT_NODE) total += current.nodeValue.length;
    else for (const child of current.childNodes) count(child);
  };
  const visit = current => {
    if (found) return;
    if (current === node) {
      if (current.nodeType === Node.TEXT_NODE) total += offset;
      else for (const child of [...current.childNodes].slice(0, offset)) count(child);
      found = true; return;
    }
    if (current.nodeType === Node.ELEMENT_NODE && current.matches('rt')) return;
    if (current.nodeType === Node.TEXT_NODE) total += current.nodeValue.length;
    else for (const child of current.childNodes) visit(child);
  };
  visit(root);
  return found ? total : null;
}

export function getCanonicalSelection(root) {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) return null;
  const range = selection.getRangeAt(0);
  const start = canonicalOffsetForNode(root, range.startContainer, range.startOffset), end = canonicalOffsetForNode(root, range.endContainer, range.endOffset);
  if (start === null || end === null || end <= start) return null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode(node) { return node.parentElement?.closest('rt') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
  let canonical = '', node;
  while ((node = walker.nextNode())) canonical += node.nodeValue;
  return { start, end, text: canonical.slice(start, end), rootText: root.textContent };
}

// Split [0, length) at every range boundary; where ranges overlap the later range (newest) owns the span.
export function explainedSegments(length, ranges) {
  const cuts = new Set([0, length]);
  for (const range of ranges) { cuts.add(Math.max(0, Math.min(length, range.start))); cuts.add(Math.max(0, Math.min(length, range.end))); }
  const points = [...cuts].sort((a, b) => a - b), segments = [];
  for (let index = 0; index < points.length - 1; index++) {
    const start = points[index], end = points[index + 1];
    let owner = null;
    for (const range of ranges) if (range.start <= start && range.end >= end) owner = range;
    const previous = segments[segments.length - 1], id = owner?.id || '';
    if (previous && previous.id === id) previous.end = end;
    else segments.push({ start, end, id, label: owner?.label || '' });
  }
  return segments;
}

// Wrap text covered by saved explanations in <mark> elements; canonical offsets ignore ruby readings.
export function applyExplainedMarks(container, ranges) {
  for (const mark of [...container.querySelectorAll('mark.explained-expression')]) mark.replaceWith(...mark.childNodes);
  container.normalize();
  if (!ranges.length) return;
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, { acceptNode: node => node.parentElement?.closest('rt') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  const nodes = []; let offset = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) { nodes.push({ node, start: offset }); offset += node.nodeValue.length; }
  const seen = new Set();
  for (const { node, start } of nodes) {
    const length = node.nodeValue.length;
    const local = ranges.filter(range => range.end > start && range.start < start + length).map(range => ({ ...range, start: range.start - start, end: range.end - start }));
    if (!local.length) continue;
    const fragment = document.createDocumentFragment();
    for (const segment of explainedSegments(length, local)) {
      const text = node.nodeValue.slice(segment.start, segment.end);
      if (!segment.id) { fragment.append(document.createTextNode(text)); continue; }
      const mark = document.createElement('mark'); mark.className = 'explained-expression'; mark.dataset.helpId = segment.id; mark.textContent = text;
      if (!seen.has(segment.id)) {
        seen.add(segment.id);
        mark.setAttribute('role', 'button'); mark.tabIndex = 0; mark.setAttribute('aria-label', localize(`Show explanation for ${segment.label}`));
      }
      fragment.append(mark);
    }
    node.replaceWith(fragment);
  }
}


// Russian lexical stress is a combining acute. Keep ё, й and all other spelling intact.
export function stripRussianStress(text) {
  return text.normalize('NFC').replace(/\u0301/gu, '');
}

// Zero-based positions, in the unmarked text, of vowels followed by a combining acute.
export function russianStressPositions(accented) {
  const letters = Array.from(stripRussianStress(accented)), stress = [];
  let position = -1;
  for (const letter of accented.normalize('NFC')) {
    if (letter === '\u0301') {
      if (/[аеёиоуыэюя]/iu.test(letters[position] || '') && stress.at(-1) !== position) stress.push(position);
    } else position++;
  }
  return stress;
}

export function withRussianStress(word, positions) {
  if (!Array.isArray(positions)) return word;
  return Array.from(word, (letter, index) =>
    positions.includes(index) && /[аеёиоуыэюя]/iu.test(letter) ? letter + '\u0301' : letter
  ).join('');
}
