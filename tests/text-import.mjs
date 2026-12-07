// Library → Import story → Text file: reading TXT, Markdown and HTML, finding chapters, and the notes of imported text.
import assert from 'node:assert/strict';
import { blocksText, chapterCap, decodeText, detectLanguage, fitChapters, htmlBlocks, importedStory, markdownBlocks, readSource, splitChapters, splitOptions, suggestedOption, textBlocks, textFormat } from '../js/screens/text-import.js';
import { createPipeline, enrichmentParts } from '../js/generation/generation-pipeline.js';
import { createGenerationController } from '../js/generation/generation-controller.js';
import { validateNotes, validateProse } from '../js/generation/learning-validation.js';
import { progressSteps } from '../js/generation/generation-progress.js';
import { validStories } from '../js/core/workspace-storage.js';
import { createStoryModel } from '../js/core/story-model.js';
import { deps, loadFactory, stubDom, bridge } from './support/factory-harness.mjs';

const titles = chapters => chapters.map(chapter => chapter.title);
const suggest = (blocks, language = 'de') => suggestedOption(splitOptions(blocks, language));

{ // Encodings and formats.
  const utf8 = text => new TextEncoder().encode(text);
  assert.equal(decodeText(utf8('﻿Eins\r\nZwei')), 'Eins\nZwei');
  assert.equal(decodeText(Uint8Array.from([0xff, 0xfe, 0x41, 0, 0x42, 0])), 'AB');
  assert.equal(decodeText(Uint8Array.from([0x67, 0x72, 0xfc, 0x6e])), 'grün', 'windows-1252');
  assert.equal(decodeText(Uint8Array.from([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2])), 'Привет', 'windows-1251');
  assert.equal(decodeText(Uint8Array.from([0x82, 0xb1, 0x82, 0xea, 0x82, 0xcd])), 'これは', 'Shift_JIS');
  for (const bad of [Uint8Array.from([0x41, 0, 0x42]), utf8('   \n 123')]) assert.throws(() => decodeText(bad), error => Boolean(error.userMessage));
  assert.deepEqual(['a.md', 'a.html', 'a.txt', 'b'].map(name => textFormat(name, 'x')), ['markdown', 'html', 'text', 'text']);
  assert.equal(textFormat('page.txt', '<!DOCTYPE html><p>x'), 'html');
  assert.deepEqual(['Das ist nicht der Hund und die Katze', 'The dog was with the cat', 'El perro y la gata que los vio', 'これは本です', 'Это моя собака', '123'].map(detectLanguage), ['de', 'en', 'es-CL', 'ja', 'ru', '']);
}

{ // Markdown: one # is the story title; ## are chapters; the marks go and the text stays.
  const source = readSource(markdownBlocks('---\nauthor: x\n---\n# Das Buch\n\n## Eins\n\nEin **fetter** Satz\nüber zwei Zeilen mit [Link](http://x) und snake_case_name.\n\n- Punkt\n\n## Zwei\n\n> Zitat *kursiv*.\n\n* * *\n\nEnde.'), { name: 'x.md' });
  assert.equal(source.title, 'Das Buch');
  const best = suggest(source.blocks);
  assert.deepEqual(best.rule, { type: 'heading', level: 2 }); assert.deepEqual(titles(best.chapters), ['Eins', 'Zwei']);
  assert.equal(blocksText(best.chapters[0].blocks), 'Ein fetter Satz über zwei Zeilen mit Link und snake_case_name.\n\nPunkt');
  assert.equal(blocksText(best.chapters[1].blocks), 'Zitat kursiv.\n\n* * *\n\nEnde.');
  const two = readSource(markdownBlocks('# A\n\nx\n\n## a\n\ny\n\n# B\n\nz'), { name: 'mein-buch.md' });
  assert.equal(two.title, 'mein buch');
  assert.deepEqual(splitOptions(two.blocks, 'de').map(option => [option.rule.type, option.chapters.length]), [['heading', 2], ['heading', 3], ['length', 1]], 'only what the file offers, with a wider heading level');
}

{ // Plain text: recognised headings, wrapped lines, text before the first chapter, sentences that only look like headings.
  const long = 'Es war ein langer Tag und niemand wusste, wie er enden sollte.\nDie Sonne stand hoch über der Stadt, und alle Fenster waren zu.\nNur eines stand offen, und dort saß ein alter Mann im Schatten.';
  const blocks = textBlocks(`Lizenztext hier.\n\nKapitel 1\n\n${long}\n\n${long}\n\n${long}\n\nKapitel 2: Der Abend\n\n${long}`);
  const best = suggest(blocks);
  assert.deepEqual(titles(best.chapters), ['', 'Kapitel 1', 'Kapitel 2: Der Abend']);
  assert.equal(best.chapters[0].include, false, 'text before the first heading starts left out');
  assert.equal(blocksText(best.chapters[2].blocks), long.replaceAll('\n', ' '), 'fixed-width lines are joined');
  for (const heading of ['Chapter IV', 'CAPÍTULO 3', 'Глава первая', '第三章　夜', 'Erstes Kapitel', 'XII.', 'Prólogo', 'Teil 2']) assert.equal(textBlocks(`${heading}\n\nText.`)[0].level, 1, heading);
  for (const prose of ['Part of him wanted to go.', 'Chapter one was the best and I loved it so much.', 'Teil davon war er nie.', 'I', 'Mixed feelings']) if (prose !== 'I') assert.equal(textBlocks(`${prose}\n\nText.`)[0].level, undefined, prose);
  assert.equal(blocksText(textBlocks('Rosen sind rot\nVeilchen sind blau\n\nEnde')), 'Rosen sind rot\nVeilchen sind blau\n\nEnde', 'short lines stay lines');
  assert.equal(blocksText(textBlocks('｜雨《あめ》が降る［＃改行］。')), '雨が降る。', 'Aozora marks are removed');
  // A table of contents leaves only headings without text, which are not chapters.
  assert.deepEqual(titles(suggest(textBlocks('Kapitel 1\n\nKapitel 2\n\nKapitel 1\n\nAnfang.\n\nKapitel 2\n\nSchluss.')).chapters), ['Kapitel 1', 'Kapitel 2']);
}

{ // The learner's own marker, dividers and length.
  const blocks = textBlocks('§ 1 Anfang\n\nText eins.\n\n§ 2 Mitte\n\nText zwei.\n\n***\n\nText drei.\n\n***\n\nText vier.');
  assert.deepEqual(titles(splitChapters(blocks, { type: 'marker', marker: '§' }, 'de')), ['§ 1 Anfang', '§ 2 Mitte']);
  assert.equal(splitChapters(blocks, { type: 'divider' }, 'de').length, 3);
  assert.deepEqual(splitChapters(textBlocks('Kein Treffer.'), { type: 'marker', marker: '§' }, 'de').map(chapter => chapter.before), [undefined]);
  const body = textBlocks(Array.from({ length: 60 }, (_, i) => `Absatz ${i}. ${'Wort '.repeat(80)}`).join('\n\n'));
  const parts = splitChapters(body, { type: 'length' }, 'de');
  assert.ok(parts.length >= 3 && parts.length <= 4); assert.equal(parts.map(part => blocksText(part.blocks)).join('\n\n'), blocksText(body), 'no text is lost');
}

{ // No saved chapter exceeds the size limit, not even one giant paragraph.
  for (const language of ['de', 'ja']) {
    const sentence = language === 'ja' ? 'これは長い文です。' : 'Das ist ein Satz. ', text = sentence.repeat(9000).trim();
    const fitted = fitChapters([{ title: 'Lang', blocks: [{ text, raw: text }], include: true }], language);
    assert.ok(fitted.length > 1); assert.equal(fitted[0].title, 'Lang (1)');
    for (const chapter of fitted) assert.ok(blocksText(chapter.blocks).length <= chapterCap(language));
    assert.equal(fitted.map(chapter => blocksText(chapter.blocks)).join('').replace(/\s/g, ''), text.replace(/\s/g, ''));
  }
}

{ // HTML: visible text only.
  const el = (tagName, ...children) => ({ nodeType: 1, tagName, childNodes: children.map(child => typeof child === 'string' ? { nodeType: 3, nodeValue: child } : child) });
  const blocks = htmlBlocks(el('body', el('nav', 'Menu'), el('script', 'evil()'), el('h1', 'Titel'), el('div', el('p', 'Ein ', el('b', 'fetter'), '\n  Satz.'), el('p', el('ruby', '雨', el('rt', 'あめ')), el('br'), 'Zeile')), el('hr'), 'Lose.'));
  assert.deepEqual(blocks.map(block => [block.text, block.level || 0, Boolean(block.divider), Boolean(block.tight)]), [['Titel', 1, false, false], ['Ein fetter Satz.', 0, false, false], ['雨', 0, false, false], ['Zeile', 0, false, true], ['***', 0, true, false], ['Lose.', 0, false, false]]);
}

const chapters = [{ title: 'Eins', blocks: [{ text: 'Mia kauft Brot.', raw: '' }], include: true }, { title: 'Weg', blocks: [{ text: 'Nein.', raw: '' }], include: false }, { title: '', blocks: [{ text: 'Mia geht.', raw: '' }], include: true }];
const makeStory = (extra = {}) => { let n = 0; return importedStory({ title: 'Mein Text', chapters, language: 'de-DE', difficulty: 'B1', framework: 'CEFR', ...extra }, { newId: () => `id${++n}` }); };
{ // The saved story is ordinary: valid, one certain path, chapters in order, notes still to come.
  const story = makeStory();
  assert.equal(validStories([story]), true); assert.deepEqual(story.chapters.map(chapter => chapter.versions[0].title), ['Eins', 'Chapter 2']);
  assert.ok(story.chapters.every(({ versions: [version] }) => version.asWritten && version.notesNeeded === true));
  const model = createStoryModel({ state: { readerChapter: 0 }, readerStory: () => story });
  assert.equal(model.pathChapters(story).length, 2); assert.equal(model.selectedPath(story).uncertain, undefined);
  assert.throws(() => makeStory({ chapters: chapters.map(chapter => ({ ...chapter, include: false })) }), error => Boolean(error.userMessage));
}

{ // Imported text may mix scripts; generated text still may not.
  const prose = { title: '第1章 NHK', story: 'NHK を見ます。' };
  assert.throws(() => validateProse(prose, 'ja'), /target script/);
  assert.throws(() => validateProse({ ...prose, asWritten: true }, 'ja'), /target script/, 'a reply cannot exempt itself');
  assert.deepEqual(validateProse(prose, 'ja', { asWritten: true }), prose);
  const note = { glossary: [{ word: 'NHK', meaning: 'Japanese broadcaster', forms: ['NHK'] }] };
  assert.throws(() => validateNotes(note, prose, 'ja'), /target script/);
  assert.equal(validateNotes(note, prose, 'ja', { asWritten: true }).glossary.length, 1);
}

{ // A Japanese chapter's first notes also add readings, arrive in parts, and end without the marker.
  const text = Array.from({ length: 6 }, (_, i) => `${'町へ行きました。NHKを見ます。'.repeat(16)}${i}`).join('\n\n');
  const story = makeStory({ language: 'ja-JP', chapters: [{ title: '町', blocks: [{ text, raw: '' }], include: true }] });
  const state = { stories: [story] }, chapter = story.chapters[0], version = chapter.versions[0];
  const { applyContentOperation } = createGenerationController({ state, normalizeChapters: item => item.chapters, ensureStoryPaths() {}, persistReaderStory() {}, savedFollowUps: () => [] });
  const kinds = new Map(); let n = 0, early = 0;
  const ai = {
    start: async args => { const id = `r${++n}`; kinds.set(id, JSON.parse(args.input)); return id; }, acknowledge: async () => {}, cancel: async () => {},
    wait: async id => { const input = kinds.get(id); return JSON.stringify(input.kind === 'readings' ? { readings: input.spans.map(span => ({ id: span.id, reading: 'まち' })) } : { glossary: [{ word: '町', meaning: 'town', forms: ['町'] }] }); }
  };
  const pipeline = createPipeline({ records: [], persist() {}, ai, parallel: true, apply: op => applyContentOperation(op), applyPartial: (op, content) => { early++; applyContentOperation(op, { content }); assert.equal(version.notesNeeded, 'ask', 'unfinished notes can be asked for again'); } });
  version.notesNeeded = 'ask';
  const spec = { kind: 'notes', language: 'ja-JP', asWritten: true, withReadings: true, input: { difficulty: 'N4', languageCode: 'ja-JP' }, plan: null, prose: { title: version.title, story: version.story }, config: { model: 'm', progressive: true, notesParts: 8 }, target: { storyId: story.id, chapterId: chapter.id, versionId: version.id, index: 0 } };
  const op = pipeline.create(spec);
  assert.ok(Object.keys(op.parallel).includes('readings-1') && !op.parallel.readings, 'readings are split like the notes');
  assert.deepEqual(progressSteps(op).map(step => step.key).sort(), ['notes', 'readings']);
  await pipeline.run(op);
  const saved = state.stories[0].chapters[0].versions[0];
  assert.ok(early > 0); assert.equal('notesNeeded' in saved, false); assert.ok(saved.glossary.length); assert.equal(saved.story, text);
  assert.equal(saved.storySegments.map(part => part.text).join(''), text); assert.equal(saved.notesRebuild.operationId, op.id);
  assert.equal(Object.keys(enrichmentParts({ ...spec, withReadings: false })).some(name => name.startsWith('readings')), false, 'a later rebuild keeps the readings');
}

{ // Opening an imported chapter starts its notes once; a stopped run is only offered again.
  const createStoryRebuild = await loadFactory('js/reader/story-rebuild.js', 'createStoryRebuild');
  const story = makeStory(), version = story.chapters[0].versions[0], dom = stubDom(), runs = [], available = bridge.ai.available;
  bridge.ai.available = true;
  const state = { stories: [story], readerId: story.id, readerChapter: 0, model: 'm', models: [{ id: 'm' }], languageExpectations: {}, splitNotes: true, readerEditBusy: false };
  let stop = true;
  const api = createStoryRebuild(deps({
    $: dom.$, state, runtime: { pipeline: { records: [] } }, readerStory: () => story, pathChapters: () => story.chapters, normalizeChapters: item => item.chapters, activeVersion: item => item.versions[0],
    pendingDeletionBlocked: () => state.readerEditBusy, LANGUAGES: { de: 'German' }, LEVELS: { de: { framework: 'CEFR' } }, noteParts: () => 8, profileSnapshot: () => ({}),
    runContentOperation: async spec => { runs.push(spec); assert.equal(version.notesNeeded, 'ask'); if (stop) throw Object.assign(new Error('x'), { code: 'generation_cancelled' }); delete version.notesNeeded; return spec; }
  }));
  const settle = () => new Promise(resolve => setTimeout(resolve, 5));
  dom.$('reader-dialog').open = true;
  api.prepareChapterNotes(); await settle();
  assert.equal(runs.length, 1); assert.equal(runs[0].asWritten, true); assert.equal(runs[0].withReadings, true); assert.equal(runs[0].config.progressive, true);
  api.prepareChapterNotes(); await settle();
  assert.equal(runs.length, 1, 'a cancelled run does not repeat by itself'); assert.equal(dom.$('reader-notes-needed').hidden, false);
  stop = false; await dom.$('reader-notes-add').dispatch('click'); await settle();
  assert.equal(runs.length, 2); assert.equal(dom.$('reader-notes-needed').hidden, true);
  // Without a model nothing starts and the chapter stays waiting.
  state.readerChapter = 1; state.models = []; api.prepareChapterNotes(); await settle();
  assert.equal(runs.length, 2); assert.equal(story.chapters[1].versions[0].notesNeeded, true);
  bridge.ai.available = available;
}
console.log('PASS text import: encodings, Markdown, HTML, chapter rules, size limits, mixed scripts, and notes on first opening');
