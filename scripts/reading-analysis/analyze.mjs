// Joins saved stories with learning signals into CSV rows for reading-time analysis (development only).
//   node scripts/reading-analysis/analyze.mjs --data <dir with stories.json and learning-signals.json>
//        [--unit paragraph|chapter|language] [--all] [--out file.csv] [--frequency <dir>]
// Rows cover chapter versions with any reading time or lookups (--all: every version). Learner data stays
// local: the script only reads the given directory and writes CSV to stdout or --out. Text features are
// computed here from the saved text with the app's own js/analysis modules, never stored. Word frequency uses
// data/word-frequency/<language>.txt (or --frequency <dir>) when present. See docs/research/reading-time-difficulty.md.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {paragraphRanges} from '../../js/tracking/reading-exposure.js';
import {textFeatures, segmentsIn} from '../../js/analysis/text-features.js';
import {parseFrequencyList} from '../../js/analysis/word-frequency.js';

const DEFAULT_FREQUENCY = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../data/word-frequency');

// Silent time of a paragraph probably read on one day only and never with chapter audio, else 0: rereading on a later
// day and the voice's pace would distort the speed. `paragraphFirstTime` cannot measure speed: it ends once the
// paragraph counts as read, which READ_WPM decides, so it hardly ever gives less than that.
export function singleReadMs(lang, mark, index) {
  const day = lang.readMarks?.[mark]?.[index], started = lang.readStarted?.[mark];
  return day && (!started || started === day) && !lang.paragraphAudioTime?.[mark]?.[index] ? lang.paragraphTime?.[mark]?.[index] || 0 : 0;
}

const TIME = {silentMs: 'paragraphTime', audioMs: 'paragraphAudioTime', firstMs: 'paragraphFirstTime', furiganaMs: 'paragraphFuriganaTime', firstFuriganaMs: 'paragraphFirstFuriganaTime'};
const ACTIONS = ['note', 'listen', 'explain', 'detail', 'examples', 'translate'];

const flatFeatures = features => ({
  words: features.words, characters: features.characters, sentences: features.sentences,
  wordsPerSentence: features.wordsPerSentence, charactersPerWord: features.charactersPerWord,
  syllablesPerWord: features.syllablesPerWord ?? '',
  frequencyTokens: features.frequencyTokens ?? '', meanZipf: features.meanZipf ?? '', windowZipf: features.windowZipf ?? '', windowContentZipf: features.windowContentZipf ?? '', overallDifficulty: features.overallDifficulty ?? '', rareShare: features.rareShare ?? '', unlistedShare: features.unlistedShare ?? '',
  morae: features.morae ?? '', moraePerWord: features.moraePerWord ?? '', kanjiShare: features.kanjiShare ?? '',
  charactersPerSentence: features.charactersPerSentence ?? '', commaPeriodRatio: features.commaPeriodRatio ?? '',
  kanjiRunMean: features.scripts?.kanji.meanLength ?? '', hiraganaRunMean: features.scripts?.hiragana.meanLength ?? '', katakanaRunMean: features.scripts?.katakana.meanLength ?? ''
});
const perMinute = (amount, ms) => ms > 0 ? Math.round(amount / (ms / 60000) * 10) / 10 : '';

// One row per paragraph of each chapter version that has reading data.
// `frequency` maps a language code to its parsed list; languages without one get empty frequency columns.
export function paragraphRows(stories, signals, {all = false, frequency = {}} = {}) {
  const rows = [];
  for (const story of stories) {
    const lang = signals.languages?.[story.language] || {};
    (story.chapters || []).forEach((chapter, chapterIndex) => {
      for (const version of chapter.versions || []) {
        const mark = `${story.id}/${version.id}`;
        const has = Object.values(TIME).some(field => lang[field]?.[mark]) || lang.paragraphLookups?.[mark];
        if (!has && !all) continue;
        for (const range of paragraphRanges(version.story || '')) {
          const segments = version.storySegments ? segmentsIn(version.storySegments, range.start, range.end) : null;
          const features = textFeatures(range.text, story.language, {segments, frequency: frequency[story.language] || null});
          const times = Object.fromEntries(Object.entries(TIME).map(([column, field]) => [column, lang[field]?.[mark]?.[range.index] || 0]));
          const singleMs = singleReadMs(lang, mark, range.index);
          const lookups = lang.paragraphLookups?.[mark]?.[range.index] || {};
          const lookupTotal = Object.values(lookups).reduce((sum, n) => sum + n, 0);
          rows.push({
            language: story.language, storyId: story.id, chapterIndex, chapterId: chapter.id, versionId: version.id,
            level: version.difficulty ?? story.difficulty ?? '', framework: version.framework ?? story.framework ?? '',
            readStarted: lang.readStarted?.[mark] ?? '', paragraphIndex: range.index,
            probablyRead: lang.readMarks?.[mark]?.[range.index] !== undefined,
            ...flatFeatures(features), ...times,
            // Speed only from paragraphs read on one day without audio. firstMs cannot give one: it ends at the time READ_WPM sets.
            singleReadMs: singleMs, silentWpm: perMinute(features.words, singleMs), silentCpm: perMinute(features.characters, singleMs),
            lookups: lookupTotal, lookupsPer100Words: features.words ? Math.round(lookupTotal / features.words * 1000) / 10 : '',
            ...Object.fromEntries(ACTIONS.map(action => [`lookup_${action}`, lookups[action] || 0]))
          });
        }
      }
    });
  }
  return rows;
}

const sum = (rows, key) => rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);
// Chapter-version rows: text features recomputed on the whole chapter, times and lookups summed.
export function chapterRows(stories, signals, options = {}) {
  const byVersion = new Map();
  for (const row of paragraphRows(stories, signals, options)) {
    const key = `${row.storyId}/${row.versionId}`;
    if (!byVersion.has(key)) byVersion.set(key, []);
    byVersion.get(key).push(row);
  }
  const rows = [];
  for (const [, paragraphs] of byVersion) {
    const first = paragraphs[0];
    const story = stories.find(item => item.id === first.storyId);
    const version = story.chapters[first.chapterIndex].versions.find(item => item.id === first.versionId);
    const features = textFeatures(version.story, story.language, {segments: version.storySegments || null, frequency: options.frequency?.[story.language] || null});
    const times = Object.fromEntries(Object.keys(TIME).map(column => [column, sum(paragraphs, column)]));
    const read = paragraphs.filter(row => row.probablyRead), timed = read.filter(row => row.singleReadMs > 0);
    const lookups = sum(paragraphs, 'lookups');
    rows.push({
      language: first.language, storyId: first.storyId, chapterIndex: first.chapterIndex, chapterId: first.chapterId, versionId: first.versionId,
      level: first.level, framework: first.framework, readStarted: first.readStarted,
      paragraphs: paragraphs.length, paragraphsRead: read.length,
      ...flatFeatures(features), ...times,
      // Ratio of sums over the paragraphs that give a speed.
      paragraphsTimed: timed.length, singleReadMs: sum(timed, 'singleReadMs'),
      silentWpm: perMinute(sum(timed, 'words'), sum(timed, 'singleReadMs')), silentCpm: perMinute(sum(timed, 'characters'), sum(timed, 'singleReadMs')),
      lookups, lookupsPer100Words: features.words ? Math.round(lookups / features.words * 1000) / 10 : '',
      ...Object.fromEntries(ACTIONS.map(action => [`lookup_${action}`, sum(paragraphs, `lookup_${action}`)]))
    });
  }
  return rows;
}

// One pooled row per language: ratio of sums over paragraphs that give a speed, which steadies as data grows.
export function languageRows(stories, signals, options) {
  const byLanguage = new Map();
  for (const row of paragraphRows(stories, signals, options)) {
    if (!byLanguage.has(row.language)) byLanguage.set(row.language, []);
    byLanguage.get(row.language).push(row);
  }
  return [...byLanguage].map(([language, rows]) => {
    const read = rows.filter(row => row.singleReadMs > 0);
    return {
      language, chapterVersions: new Set(rows.map(row => `${row.storyId}/${row.versionId}`)).size,
      paragraphs: rows.length, paragraphsReadTimed: read.length, wordsRead: sum(read, 'words'),
      silentMinutes: Math.round(sum(read, 'singleReadMs') / 600) / 100,
      pooledSilentWpm: perMinute(sum(read, 'words'), sum(read, 'singleReadMs')), pooledSilentCpm: perMinute(sum(read, 'characters'), sum(read, 'singleReadMs')),
      lookupsPer100Words: sum(rows, 'words') ? Math.round(sum(rows, 'lookups') / sum(rows, 'words') * 1000) / 10 : ''
    };
  });
}

export function toCsv(rows) {
  if (!rows.length) return '';
  const columns = Object.keys(rows[0]);
  const cell = value => { const text = String(value ?? ''); return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text; };
  return [columns.join(','), ...rows.map(row => columns.map(column => cell(row[column])).join(','))].join('\n') + '\n';
}

// Keyed by the story's language code; a regional code (es-CL) uses its base language's list (es).
export function loadFrequency(dir, languages) {
  const lists = {};
  for (const language of languages) {
    const file = path.join(dir, `${language.slice(0, 2)}.txt`);
    if (fs.existsSync(file)) lists[language] = parseFrequencyList(fs.readFileSync(file, 'utf8'), language.slice(0, 2));
  }
  return lists;
}

function main(argv) {
  const option = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const dir = option('--data'), unit = option('--unit') || 'paragraph', out = option('--out'), frequencyDir = option('--frequency') || DEFAULT_FREQUENCY;
  if (!dir || !['paragraph', 'chapter', 'language'].includes(unit)) throw new Error('Usage: --data <dir> [--unit paragraph|chapter|language] [--all] [--out file.csv] [--frequency <dir>]');
  const read = name => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
  const stories = read('stories.json'), signals = read('learning-signals.json');
  const frequency = loadFrequency(frequencyDir, new Set(stories.map(story => story.language)));
  const options = {all: argv.includes('--all'), frequency};
  const rows = {paragraph: paragraphRows, chapter: chapterRows, language: languageRows}[unit](stories, signals, options);
  const csv = toCsv(rows);
  if (out) fs.writeFileSync(out, csv); else process.stdout.write(csv);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main(process.argv.slice(2));
