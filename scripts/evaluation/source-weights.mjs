// How much each source of published texts counts for a level line, so that one large source does not set it alone.
// Method, reasons and limits: docs/research/reading-time-difficulty.md#source-weights
export const plainMedian = values => { const sorted = [...values].sort((a, b) => a - b), at = (sorted.length - 1) / 2; return (sorted[Math.floor(at)] + sorted[Math.ceil(at)]) / 2; };
const sum = values => values.reduce((total, value) => total + value, 0);
// A median varies this much more than a mean, for values close to normal.
const MEDIAN_ERROR = 1.253;
// Texts of one exam paper resemble each other, so a source counts as at most this many independent texts per paper.
export const TEXTS_PER_PAPER = 2;

// The value with half of the weight below it; with equal weights the plain median.
export function weightedMedian(pairs) {
  const sorted = [...pairs].sort((a, b) => a[0] - b[0]), half = sum(sorted.map(pair => pair[1])) / 2;
  let passed = 0;
  for (let index = 0; index < sorted.length; index++) {
    passed += sorted[index][1];
    if (Math.abs(passed - half) < half * 1e-9) return (sorted[index][0] + sorted[index + 1][0]) / 2;
    if (passed > half) return sorted[index][0];
  }
  return null;
}

// items: [{level, source, score, group?}] of one language; group names the exam paper, a text without one stands alone.
// Returns the same items with a weight each, every source's shares, and between: how far the sources of a level really
// differ (tau), estimated over all levels together (DerSimonian-Laird), because most levels have too few sources.
export function weighSources(items) {
  const cells = [...Map.groupBy(items, item => `${item.level} ${item.source}`).values()].map(texts => {
    const papers = new Set(texts.map(text => text.group).filter(Boolean)).size, alone = texts.filter(text => !text.group).length;
    return {level: texts[0].level, source: texts[0].source, texts, middle: plainMedian(texts.map(text => text.score)), independent: Math.min(texts.length, alone + TEXTS_PER_PAPER * papers)};
  });
  // One spread for all sources, since a small one cannot tell its own.
  const offsets = cells.flatMap(cell => cell.texts.map(text => text.score - cell.middle)), average = sum(offsets) / offsets.length;
  const spread = Math.sqrt(sum(offsets.map(offset => (offset - average) ** 2)) / offsets.length) || 1;
  for (const cell of cells) cell.error = (MEDIAN_ERROR * spread) ** 2 / cell.independent;
  let excess = 0, scale = 0;
  for (const own of Map.groupBy(cells, cell => cell.level).values()) {
    const weights = own.map(cell => 1 / cell.error), total = sum(weights), centre = sum(own.map((cell, index) => cell.middle * weights[index])) / total;
    excess += sum(own.map((cell, index) => weights[index] * (cell.middle - centre) ** 2)) - (own.length - 1);
    scale += total - sum(weights.map(weight => weight ** 2)) / total;
  }
  const between = scale > 1e-9 ? Math.max(0, excess / scale) : 0;
  const sources = cells.map(cell => ({...cell, weight: 1 / (between + cell.error)}));
  for (const own of Map.groupBy(sources, cell => cell.level).values()) for (const cell of own) {
    cell.share = cell.weight / sum(own.map(other => other.weight)); cell.plainShare = cell.texts.length / sum(own.map(other => other.texts.length));
  }
  return {between: Math.sqrt(between), sources, items: sources.flatMap(({texts, weight}) => texts.map(text => ({...text, weight: weight / texts.length})))};
}
