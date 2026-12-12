import { baseLanguage } from '../core/locales.js';
import { parseFrequencyList } from '../analysis/word-frequency.js';
import { parseWordLevels } from '../analysis/word-levels.js';
import { analyzeText, compareWithRange, levelFindings } from '../analysis/level-check.js';

// The pipeline's level check (PED-004): reads the packaged lists of one language at a time and measures a draft on
// the device. `check` returns null whenever a list is missing or unreadable, so a story never depends on it.
export function createLevelAnalysis({ readFile }) {
  let cached = null, ranges = null;
  function listsFor(language) {
    if (cached?.language === language) return cached;
    const read = folder => readFile(`data/${folder}/${language}.txt`);
    const frequency = parseFrequencyList(read('word-frequency'), language);
    cached = { language, frequency, words: parseWordLevels({ levels: read('word-levels'), forms: read('word-forms'), frequency }, language) };
    return cached;
  }
  // summary is saved with the story; findings go to the editor only and quote this draft.
  return function check(op, prose) {
    try {
      const language = baseLanguage(op.language), level = op.input?.difficulty;
      ranges ||= JSON.parse(readFile('data/level-ranges.json'));
      const analysis = analyzeText(`${prose.title}\n${prose.story}`, language, level, listsFor(language), { names: op.plan?.story?.names || [], planned: (op.plan?.vocabulary || []).map(item => item.word) });
      if (!analysis) return null;
      const comparison = compareWithRange(analysis.measures, language, level, ranges);
      return {
        summary: { reads: comparison?.reads || 'unknown', outside: comparison?.measures || [], measures: analysis.measures },
        findings: levelFindings(analysis, comparison)
      };
    } catch { return null; }
  };
}
