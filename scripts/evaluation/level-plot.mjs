// Figure of level fit as one self-contained SVG for papers and slides: per language and level, the published range as a
// band and every story as a dot. Colour tells the model, filled or hollow the side. Method: docs/research/level-fit-measure.md
import {publishedRange, RANGE_SHARE} from './published-distance.mjs';

const LANGUAGES = [['de', 'German'], ['en', 'English'], ['es', 'Spanish'], ['fr', 'French'], ['ja', 'Japanese'], ['ru', 'Russian']];
const CEFR = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], JLPT = ['N5', 'N4', 'N3', 'N2', 'N1', 'C2'];
const COLOURS = ['#257de0', '#f47230', '#00b894', '#6a4ce2'], INK = '#191919', MUTED = '#666666', GRID = '#e7e7e7', BAND = '#dcdcdc';
const COLUMNS = 3, PANEL = {width: 256, height: 226, left: 30, top: 24, bottom: 22}, GAP = 14, STEP = 37, SPREAD = 8.4;
const escape = text => String(text).replace(/[&<>"]/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[char]);
const signed = value => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value)}`;

// sides: [{name, model: colour index, filled, items: [{language, level, distance}]}]
export function levelPlot(sides, published) {
  const languages = LANGUAGES.filter(([code]) => sides.some(side => side.items.some(item => item.language === code)));
  const levelsOf = code => (code === 'ja' ? JLPT : CEFR), ranges = languages.flatMap(([code]) => levelsOf(code).map(level => publishedRange(published, code, level)));
  const values = [...sides.flatMap(side => side.items.map(item => item.distance)), ...ranges.flatMap(range => [range.low, range.high])];
  const low = Math.floor(Math.min(...values) - 0.2), high = Math.ceil(Math.max(...values) + 0.2), ticks = Array.from({length: high - low + 1}, (_, i) => low + i).filter(tick => tick % 2 === 0);
  const y = value => +(PANEL.top + (high - value) / (high - low) * (PANEL.height - PANEL.top - PANEL.bottom)).toFixed(1);
  const mark = (side, x, at, title = '') => `<circle cx="${+x.toFixed(1)}" cy="${at}" r="${side.filled ? 4.4 : 3.6}" fill="${side.filled ? COLOURS[side.model] : '#ffffff'}" stroke="${side.filled ? '#ffffff' : COLOURS[side.model]}" stroke-width="${side.filled ? 1 : 1.8}">${title && `<title>${escape(title)}</title>`}</circle>`;
  const width = COLUMNS * PANEL.width + (COLUMNS - 1) * GAP, legendRows = Math.ceil(sides.length / 2), head = 48 + legendRows * 20;
  const entries = sides.map((side, index) => `<g transform="translate(${index % 2 * 330 + 6},${38 + Math.floor(index / 2) * 20})">${mark(side, 0, 0)}<text x="10" y="4.5">${escape(side.name)}</text></g>`).join('');
  const panels = languages.map(([code, name], index) => {
    const columns = levelsOf(code).map((level, rank) => {
      const range = publishedRange(published, code, level), x = PANEL.left + STEP * (rank + 0.5);
      const dots = sides.map((side, at) => side.items.filter(item => item.language === code && item.level === level)
        .map(item => mark(side, x + (at - (sides.length - 1) / 2) * SPREAD, y(item.distance), `${side.name}, ${level}: ${signed(+item.distance.toFixed(2))}`)).join('')).join('');
      return `<rect x="${x - 17}" y="${y(range.high)}" width="34" height="${+(y(range.low) - y(range.high)).toFixed(1)}" rx="3" fill="${BAND}"/>${dots}<text x="${x}" y="${PANEL.height - 5}" text-anchor="middle">${level}${range.borrowed ? '*' : ''}</text>`;
    });
    const lines = ticks.map(tick => `<line x1="${PANEL.left}" x2="${PANEL.width}" y1="${y(tick)}" y2="${y(tick)}" stroke="${GRID}"/><text x="${PANEL.left - 6}" y="${y(tick) + 4.5}" text-anchor="end">${signed(tick)}</text>`).join('');
    // The middle of the level goes over the bands and under the dots.
    const zero = `<line x1="${PANEL.left}" x2="${PANEL.width}" y1="${y(0)}" y2="${y(0)}" stroke="${MUTED}"/>`;
    const bands = columns.map(column => column.slice(0, column.indexOf('/>') + 2)).join(''), rest = columns.map(column => column.slice(column.indexOf('/>') + 2)).join('');
    return `<g transform="translate(${index % COLUMNS * (PANEL.width + GAP)},${head + Math.floor(index / COLUMNS) * (PANEL.height + GAP)})"><text x="0" y="13" fill="${INK}" font-weight="600">${name}</text>${lines}${bands}${zero}${rest}</g>`;
  }).join('\n');
  const rows = Math.ceil(languages.length / COLUMNS), borrowed = languages.some(([code]) => code === 'ja'), height = head + rows * (PANEL.height + GAP) + (borrowed ? 10 : 0);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="Helvetica, Arial, sans-serif" font-size="13" fill="${MUTED}" role="img" aria-label="Difficulty of stories beside the range of published texts, by language and level">
<rect width="${width}" height="${height}" fill="#ffffff"/>
<rect x="0" y="4" width="18" height="12" rx="3" fill="${BAND}"/><text x="24" y="14.5">Middle ${Math.round(RANGE_SHARE * 100)}% of published texts. 0 is the middle text; above is harder, below is easier.</text>
${entries}
${panels}
${borrowed ? `<text x="0" y="${height - 6}" font-size="11.5">* Range of N1: no published Japanese texts at C2.</text>` : ''}
</svg>
`;
}
