// Plots a benchmark run's judgements as one self-contained HTML page: measure by language, level on the x axis.
// Scores are the average of the run's judges; measured difficulty is computed from the saved stories.
import fs from 'node:fs';
import path from 'node:path';
import {rankOf, scoreStories} from './story-benchmark.mjs';

const LANGUAGES = [['all', 'Average'], ['en', 'English'], ['de', 'German'], ['es-CL', 'Spanish'], ['ru', 'Russian'], ['ja', 'Japanese']];
const PLOTS = [
  ['measured', 'Difficulty, measured', 'Rarer words and longer sentences, comparable within a language only.', -2, 2],
  ['difficulty', 'Difficulty, judged', 'How hard the language is for a learner.', 1, 5],
  ['register', 'Register contrast', 'Do people sound different, and do shifts mean something?', 1, 5],
  ['unstated', 'Unstated meaning', 'How much is left for the reader to work out?', 1, 5],
  ['natural', 'Naturalness', 'Would a native speaker write it this way?', 1, 5],
  ['followable', 'Easy to follow', 'Is it clear what happens on first reading?', 1, 5]
];
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

// {language: [level 0..5: {measure: mean}]}; 'all' averages the languages.
export function plotData(run) {
  const {stories: folder, judges, scores} = JSON.parse(fs.readFileSync(path.join(run.dir, 'judgements.json'), 'utf8'));
  const stories = scoreStories(run.stories.filter(story => `${story.model}-${story.effort}` === folder && scores[story.id]));
  const value = (story, measure) => measure === 'measured' ? story.features.overallDifficulty : mean(Object.keys(judges).map(judge => scores[story.id][judge][measure]));
  const cell = (language, rank, measure) => {
    const values = stories.filter(story => story.language === language && rankOf(story.level) === rank).map(story => value(story, measure));
    if (!values.length || !values.every(Number.isFinite)) throw Error(`No ${measure} for ${language}, level ${rank + 1}.`);
    return mean(values);
  };
  const codes = LANGUAGES.slice(1).map(([code]) => code), ranks = [0, 1, 2, 3, 4, 5];
  const row = read => ranks.map(rank => Object.fromEntries(PLOTS.map(([measure]) => [measure, read(rank, measure)])));
  return {judges, values: {all: row((rank, measure) => mean(codes.map(code => cell(code, rank, measure)))), ...Object.fromEntries(codes.map(code => [code, row((rank, measure) => cell(code, rank, measure))]))}};
}

function plot([measure, title, , low, high], [code, name], rows) {
  const x = rank => 12 + rank * 19.6, y = value => +(100 - (value - low) / (high - low) * 72).toFixed(1);
  const levels = code === 'ja' ? ['N5', 'N4', 'N3', 'N2', 'N1', 'C2'] : ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const values = rows.map(row => row[measure]);
  return `<svg viewBox="-8 0 128 120" role="img" aria-label="${title}, ${name}: ${levels.map((level, i) => `${level} ${values[i].toFixed(1)}`).join(', ')}"><text class="n" y="10">${name}</text><text class="v" x="118" y="10" text-anchor="end">C2 ${values[5].toFixed(1)}</text>`
    + [low, (low + high) / 2, high].map(tick => `<line x1="10" x2="114" y1="${y(tick)}" y2="${y(tick)}"/><text x="5" y="${y(tick) + 3.5}" text-anchor="end">${tick}</text>`).join('')
    + levels.map((level, i) => `<text class="l" x="${x(i)}" y="116" text-anchor="middle">${level}</text>`).join('')
    + `<polyline points="${values.map((value, i) => `${x(i)},${y(value)}`).join(' ')}"/>`
    + values.map((value, i) => `<circle cx="${x(i)}" cy="${y(value)}" r="${i === 5 ? 3.5 : 2}"><title>${name} ${levels[i]}: ${value.toFixed(2)}</title></circle>`).join('') + '</svg>';
}

export function plotPage(run) {
  const {judges, values} = plotData(run);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Story benchmark ${path.basename(run.dir)}</title><style>
:root{color-scheme:light dark}body{max-width:960px;margin:24px auto;padding:0 16px;font:14px system-ui,sans-serif;color:CanvasText;background:Canvas}
h2{font-size:15px;margin:24px 0 2px}p{margin:0 0 8px;opacity:.7}.g{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}
@media(max-width:560px){.g{grid-template-columns:repeat(3,minmax(0,1fr))}}svg{width:100%;overflow:visible}text{font-size:10.5px;fill:CanvasText;opacity:.7}.l{font-size:9px}
.n,.v{font-weight:600;opacity:1}line{stroke:CanvasText;opacity:.15}polyline{fill:none;stroke:#3b6cf6;stroke-width:2}circle{fill:#3b6cf6}</style>
<p>Run ${path.basename(run.dir)}. Scores from 1 to 5, average of ${Object.values(judges).map(judge => judge.split(/[,;]/)[0]).join(' and ')}.</p>
${PLOTS.map(item => `<h2>${item[1]}</h2><p>${item[2]}</p><div class="g">${LANGUAGES.map(language => plot(item, language, values[language[0]])).join('')}</div>`).join('\n')}
</html>\n`;
}
