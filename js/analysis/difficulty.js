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
