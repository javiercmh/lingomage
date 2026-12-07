// Plots a benchmark run's judgements as one self-contained HTML page: measure by language, level on the x axis.
// Published fiction (story-benchmark/reference) was judged in a second session beside the same run's C1 and C2
// stories. Judges drift between sessions, so those three points form a line of their own.
// Scores are the average of the judges; measured difficulty is computed from the saved texts.
import fs from 'node:fs';
import path from 'node:path';
import {RUNS, rankOf, scoreStories} from './story-benchmark.mjs';

const LANGUAGES = [['all', 'Average'], ['en', 'English'], ['de', 'German'], ['es-CL', 'Spanish'], ['ru', 'Russian'], ['ja', 'Japanese']];
const PLOTS = [
  ['measured', 'Difficulty, measured', 'Rarer words and longer sentences, comparable within a language only.', -2, 6],
  ['difficulty', 'Difficulty, judged', 'How hard the language is for a learner.', 1, 5],
  ['register', 'Register contrast', 'Do people sound different, and do shifts mean something?', 1, 5],
  ['unstated', 'Unstated meaning', 'How much is left for the reader to work out?', 1, 5],
  ['natural', 'Naturalness', 'Would a native speaker write it this way?', 1, 5],
  ['followable', 'Easy to follow', 'Is it clear what happens on first reading?', 1, 5]
];
const FICTION = 6; // x position after the six levels
const REFERENCE = path.join(RUNS, '../reference');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

// {language: {levels: [six levels], fiction: [C1, C2, published fiction]}}, each point {measure: mean}; 'all' averages
// the languages. fiction is null for a run that was not judged beside published fiction.
export function plotData(run) {
  const {stories: folder, judges, scores} = read(path.join(run.dir, 'judgements.json')), reference = read(path.join(REFERENCE, 'judgements.json'));
  const stories = run.stories.filter(story => `${story.model}-${story.effort}` === folder);
  const excerpts = Object.keys(reference.scores).filter(id => fs.existsSync(path.join(REFERENCE, `${id}.json`))).map(id => read(path.join(REFERENCE, `${id}.json`)));
  const points = (texts, scores, ranks) => {
    const judged = scoreStories(texts.filter(text => scores[text.id]));
    const cell = (language, rank, measure) => {
      const values = judged.filter(text => text.language === language && (text.level ? rankOf(text.level) : FICTION) === rank)
        .map(text => measure === 'measured' ? text.features.overallDifficulty : mean(Object.keys(judges).map(judge => scores[text.id][judge][measure])));
      if (!values.length || !values.every(Number.isFinite)) throw Error(`No ${measure} for ${language}, point ${rank + 1}.`);
      return mean(values);
    };
    const codes = LANGUAGES.slice(1).map(([code]) => code);
    return Object.fromEntries(LANGUAGES.map(([code]) => [code, ranks.map(rank => Object.fromEntries(PLOTS.map(([measure]) =>
      [measure, code === 'all' ? mean(codes.map(language => cell(language, rank, measure))) : cell(code, rank, measure)])))]));
  };
  const levels = points(stories, scores, [0, 1, 2, 3, 4, 5]);
  const fiction = reference.run === path.basename(run.dir) ? points([...stories, ...excerpts], reference.scores, [4, 5, FICTION]) : null;
  return {judges, values: Object.fromEntries(LANGUAGES.map(([code]) => [code, {levels: levels[code], fiction: fiction && fiction[code]}]))};
}

function plot([measure, title, , low, high], [code, name], {levels, fiction}) {
  const x = rank => +(11 + rank * 16.6).toFixed(1), y = value => +(100 - (value - low) / (high - low) * 72).toFixed(1);
  const labels = [...(code === 'ja' ? ['N5', 'N4', 'N3', 'N2', 'N1', 'C2'] : ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']), ...(fiction ? ['Fic.'] : [])];
  const series = (points, start, name) => {
    const values = points.map((point, i) => [start + i, point[measure]]);
    return `<g class="${name}"><polyline points="${values.map(([rank, value]) => `${x(rank)},${y(value)}`).join(' ')}"/>${values.map(([rank, value]) => `<circle cx="${x(rank)}" cy="${y(value)}" r="${rank < 5 ? 2 : 3.2}"><title>${labels[rank]}: ${value.toFixed(2)}</title></circle>`).join('')}</g>`;
  };
  // Measured difficulty does not depend on the session: only published fiction itself is added.
  const beside = fiction && (measure === 'measured' ? series(fiction.slice(2), FICTION, 'f') : series(fiction, 4, 'f'));
  return `<svg viewBox="-8 0 128 120" role="img" aria-label="${title}, ${name}: ${levels.map((point, i) => `${labels[i]} ${point[measure].toFixed(1)}`).join(', ')}${fiction ? `; beside published fiction: C1/N1, C2 and fiction ${fiction.map(point => point[measure].toFixed(1)).join(', ')}` : ''}"><text class="n" y="10">${name}</text><text class="v" x="118" y="10" text-anchor="end">C2 ${levels[5][measure].toFixed(1)}</text>`
    + [low, (low + high) / 2, high].map(tick => `<line x1="10" x2="114" y1="${y(tick)}" y2="${y(tick)}"/><text x="5" y="${y(tick) + 3.5}" text-anchor="end">${tick}</text>`).join('')
    + labels.map((label, i) => `<text class="l" x="${x(i)}" y="116" text-anchor="middle">${label}</text>`).join('')
    + series(levels, 0, 's') + (beside || '') + '</svg>';
}

export function plotPage(run) {
  const {judges, values} = plotData(run);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Story benchmark ${path.basename(run.dir)}</title><style>
:root{color-scheme:light dark}body{max-width:960px;margin:24px auto;padding:0 16px;font:14px system-ui,sans-serif;color:CanvasText;background:Canvas}
h2{font-size:15px;margin:24px 0 2px}p{margin:0 0 8px;opacity:.7}.g{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}
@media(max-width:560px){.g{grid-template-columns:repeat(3,minmax(0,1fr))}}svg{width:100%;overflow:visible}text{font-size:10.5px;fill:CanvasText;opacity:.7}.l{font-size:9px}
.n,.v{font-weight:600;opacity:1}line{stroke:CanvasText;opacity:.15}polyline{fill:none;stroke:#3b6cf6;stroke-width:2}circle{fill:#3b6cf6}.f polyline{stroke:#e0802b;stroke-dasharray:3 2}.f circle{fill:#e0802b}</style>
<p>Run ${path.basename(run.dir)}. Scores from 1 to 5, average of ${Object.values(judges).map(judge => judge.split(/[,;]/)[0]).join(' and ')}. Blue: the stories by level. Orange: C1, C2 and published fiction (Fic.) judged together in a second session.</p>
${PLOTS.map(item => `<h2>${item[1]}</h2><p>${item[2]}</p><div class="g">${LANGUAGES.map(language => plot(item, language, values[language[0]])).join('')}</div>`).join('\n')}
</html>\n`;
}
