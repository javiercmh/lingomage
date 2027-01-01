// Two text-difficulty scores (decision of 2026-12-06): vocabulary is `windowContentZipf` (word-frequency.js);
// overall difficulty averages it with words per sentence. Each part is measured against the saved benchmark
// stories of the same language, so 0 is an average benchmark story, +1 one standard deviation harder. Compare
// within a language only. Equal weights are an assumption, not fitted to readers.
// The norms are frozen so scores stay comparable: de/es/ja/ru use 20 stories per language (A1–C1 / N5–N1) from
// benchmark run 2026-12-06.2; en uses 10 stories (A1–C1, gpt-6.2-sol low) from run 2026-12-07.2, recomputed on
// 2026-12-12 because contractions with ’ had counted as rare words
// (docs/evaluation/generation-tests/story-benchmark); fr uses 33 scenes (A1–C1, gpt-6-luna) from runs
// 2026-12-24.1 and 2026-12-24.2. Values are [mean, standard deviation].
export const DIFFICULTY_NORMS = {
  de: {windowContentZipf: [4.829, 0.150], wordsPerSentence: [7.464, 1.508]},
  en: {windowContentZipf: [4.917, 0.092], wordsPerSentence: [7.853, 1.373]},
  es: {windowContentZipf: [4.741, 0.160], wordsPerSentence: [9.207, 1.949]},
  fr: {windowContentZipf: [4.712, 0.156], wordsPerSentence: [8.740, 2.076]},
  ja: {windowContentZipf: [4.783, 0.123], wordsPerSentence: [12.286, 2.152]},
  ru: {windowContentZipf: [4.459, 0.147], wordsPerSentence: [7.985, 1.815]}
};

const round = value => Math.round(value * 1000) / 1000;
// null when a part is missing: no frequency list, or a text shorter than MIN_WINDOW_TOKENS.
export function overallDifficulty(features, language) {
  const norms = DIFFICULTY_NORMS[String(language || '').slice(0, 2)];
  if (!norms || !Number.isFinite(features.windowContentZipf) || !Number.isFinite(features.wordsPerSentence)) return null;
  const standard = key => (features[key] - norms[key][0]) / norms[key][1];
  return round((standard('wordsPerSentence') - standard('windowContentZipf')) / 2);
}

// Middle narrationDifficulty (text-features.js) of texts that people gave each level, never of the app's own stories
// (scripts/evaluation/level-scores.mjs), with the sources of a level balanced so that one large source does not set its
// line (docs/research/reading-time-difficulty.md#source-weights). Every level has its own line, however close to the next
// (owner decision, 2026-12-29). Two share one only where the texts put them in the wrong order: Japanese N2 and N1.
// Japanese has no published C2 texts, so C2 uses the line of N1. Most of these texts are articles and
// exam passages, so stories tend to land lower than their level, most of all from B1 on
// (docs/research/reading-time-difficulty.md#level-lines). Changing a line also changes PUBLISHED_DISTANCE.
export const LEVEL_LINES = {
  de: [['A1', -0.418], ['A2', 0.255], ['B1', 1.147], ['B2', 3.163], ['C1', 3.442], ['C2', 3.988]],
  en: [['A1', -0.266], ['A2', 0.299], ['B1', 1.879], ['B2', 4.069], ['C1', 4.588], ['C2', 5.530]],
  es: [['A1', -0.278], ['A2', 1.189], ['B1', 2.510], ['B2', 3.376], ['C1', 3.566], ['C2', 4.359]],
  fr: [['A1', -0.116], ['A2', 0.698], ['B1', 1.799], ['B2', 2.106], ['C1', 2.318], ['C2', 3.706]],
  ja: [['N5', -1.110], ['N4', -0.317], ['N3', 0.179], ['N2–N1+', 2.220]],
  ru: [['A1', -0.666], ['A2', -0.017], ['B1', 0.837], ['B2', 1.623], ['C1', 1.734], ['C2', 2.413]]
};
// How far a published text typically lies from the line of its own level, in the language's difficulty score: the mean
// distance per level, averaged over levels. Printed by level-scores.mjs; update it whenever LEVEL_LINES changes.
export const PUBLISHED_DISTANCE = {de: 0.962, en: 1.218, es: 1.292, fr: 1.030, ja: 0.693, ru: 0.644};
export const levelLines = language => LEVEL_LINES[String(language || '').slice(0, 2)] || null;
// The score of the line that covers one level, such as N1 in N2–N1+ (N1+ is the shown name of Japanese C2); null for an unknown language or level.
const RANK = {A1: 0, A2: 1, B1: 2, B2: 3, C1: 4, C2: 5, N5: 0, N4: 1, N3: 2, N2: 3, N1: 4, 'N1+': 5};
export const lineOfLevel = (language, level) => levelLines(language)?.find(([name]) => {
  const [from, to = from] = name.split('–');
  return RANK[level] >= RANK[from] && RANK[level] <= RANK[to];
})?.[1] ?? null;
// The name of the line a score lies closest to.
export const nearestLevel = (score, language) => levelLines(language).reduce((best, line) => Math.abs(line[1] - score) < Math.abs(best[1] - score) ? line : best)[0];
