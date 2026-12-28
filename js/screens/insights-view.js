// Profile → Reading insights (PED-010): one disclosure per question, its answer in the row and the chart inside,
// filtered by language and period. Only languages being learned are shown; a note names the others that have figures. Figures come from js/tracking/reading-insights.js; opening it records nothing.
import { appLanguage, t, tn } from '../core/i18n.js';
import { learningLanguages, baseLanguage } from '../core/locales.js';
import { levelLines, nearestLevel } from '../analysis/difficulty.js';
import { loadWordLists } from '../generation/level-analysis.js';
import { storyCounts } from '../tracking/consultation-signals.js';
import { wordPieces } from '../tracking/reading-exposure.js';
import { formatDuration } from '../tracking/usage-stats.js';
import {
  chartBuckets, firstMet, firstReadingDay, insightLanguages, lookupRate, metWords, periodRange, previousRange, readParagraphs,
  difficultyTrend, lookupTrend, paceTrend, readTexts, readingMs, readingPace, meanDifficulty, wordsRead
} from '../tracking/reading-insights.js';

const MIN_POINTS = 3; // fewer do not show a direction
const JAPANESE_EXAMPLE = '本を読みました。';

export function createInsightsView({
  $, LANGUAGES, openLanguages, readFile, setView, signals, state, usage
}) {
  const PERIODS = [['7d', t('Last 7 days')], ['30d', t('Last 30 days')], ['year', t('Last 12 months')], ['all', t('All time')]];
  let language = 'all', period = '30d', run = 0;
  const open = new Set(['amount']), openRates = new Set(); // questions, and languages inside one
  const cache = new Map(); // words per paragraph, for this session
  let paragraphs = new Map(); // language → paragraphs read; null when they could not be counted
  let texts = new Map(); // language → difficulty of the chapters read; null without level lines or readable lists

  const element = (tag, className, value) => Object.assign(document.createElement(tag), { className: className || '', textContent: value ?? '' });
  const button = (className, value, action) => { const node = element('button', className, value); node.type = 'button'; node.addEventListener('click', action); return node; };
  const number = value => Math.round(value).toLocaleString(appLanguage());
  const counted = (value, one, other) => tn(Math.round(value), one, other, { n: number(value) });
  const wordsText = value => counted(value, '{n} word', '{n} words');
  // Ends a line of figures; a unit may already be abbreviated with a full stop (27 Min.).
  const sentence = value => appLanguage() === 'ja' ? `${value}。` : value.replace(/\.*$/, '.');
  const helper = value => element('p', 'helper', value);
  const add = values => values.reduce((sum, value) => sum + value, 0);
  const name = code => LANGUAGES[code] || code;
  const day = (key, options) => new Date(`${key}T12:00:00Z`).toLocaleDateString(appLanguage(), { ...options, timeZone: 'UTC' });
  const shortDay = key => day(key, { day: 'numeric', month: 'short' });

  function bucketLabel(bucket) {
    if (bucket.kind === 'year') return bucket.key;
    return bucket.kind === 'month' ? day(bucket.from, { month: 'short', year: 'numeric' }) : shortDay(bucket.from);
  }
  // Bars for one figure. Up to seven carry their own numbers; of more, a tap opens a tooltip on one bar. Another tap on
  // it, a tap elsewhere or Escape closes it.
  let closeTip = () => {};
  document.addEventListener('pointerdown', event => { if (!event.target.closest?.('.insight-plot')) closeTip(); });
  // Lets one of the `nodes` of a chart be chosen. `place(index)` says what the tooltip shows and where: {at, bottom,
  // value, label}, `at` in % of the width. One tooltip is open at a time.
  function tooltips(plot, nodes, place) {
    const tip = element('div', 'insight-tip');
    let chosen = -1;
    const choose = index => {
      if (index >= 0) { const close = closeTip; closeTip = () => {}; close(); closeTip = () => choose(-1); }
      chosen = index; tip.hidden = index < 0; plot.classList.toggle('has-tip', index >= 0);
      nodes.forEach((node, at) => node.setAttribute('aria-pressed', String(at === index)));
      if (index < 0) return;
      const { at, bottom, value, label } = place(index);
      tip.replaceChildren(element('b', '', value), element('span', '', label));
      // Shifted by its own share of the width, so that it never leaves the chart.
      tip.style.left = `${at}%`; tip.style.transform = `translateX(-${at}%)`; tip.style.bottom = bottom;
    };
    tip.setAttribute('aria-hidden', 'true'); // each node's own label says the same
    plot.classList.add('insight-plot'); plot.append(tip); choose(-1);
    plot.addEventListener('keydown', event => { if (event.key === 'Escape' && chosen >= 0) { event.stopPropagation(); choose(-1); } });
    return index => choose(index === chosen ? -1 : index);
  }
  function barChart(buckets, values, format, label) {
    const chart = element('div', 'insight-chart'), plot = element('div', 'insight-bars'), few = buckets.length <= 7;
    const most = Math.max(...values);
    plot.setAttribute('role', 'group'); plot.setAttribute('aria-label', label);
    if (buckets.length > 14) plot.classList.add('is-dense');
    let choose = () => {};
    const barHeight = value => value ? Math.max(3, Math.round(value / most * 92)) : 0, bars = [];
    values.forEach((value, index) => {
      const bar = few ? element('div', 'insight-bar') : button('insight-bar', '', () => choose(index)), fill = element('i');
      if (few) bar.setAttribute('role', 'img');
      bar.setAttribute('aria-label', `${bucketLabel(buckets[index])}: ${format(value)}`);
      fill.style.height = `${barHeight(value)}px`;
      if (few && value) bar.append(element('span', 'insight-bar-value', number(value)));
      bar.append(fill); bars.push(bar); plot.append(bar);
    });
    const axis = element('div', 'insight-axis');
    // Few bars are all named, days by their weekday; the names of many would not fit.
    if (few) axis.classList.add('is-full');
    for (const index of few ? buckets.keys() : [0, buckets.length >> 1, buckets.length - 1]) {
      const { kind, from } = buckets[index], name = element('span', '', few && kind === 'day' ? day(from, { weekday: 'short' }) : bucketLabel(buckets[index]));
      if (few && kind === 'day') name.append(element('span', '', day(from, { day: 'numeric' })));
      axis.append(name);
    }
    if (few) chart.classList.add('is-few');
    else choose = tooltips(plot, bars, index => ({ at: (index + .5) / buckets.length * 100, bottom: `${barHeight(values[index]) + 6}px`, value: format(values[index]), label: bucketLabel(buckets[index]) }));
    chart.append(plot, axis);
    return chart;
  }
  const dates = ({ from, to }) => from === to ? shortDay(from) : `${shortDay(from)} – ${shortDay(to)}`;
  // Where the points of a line stand in a box, from 0 up, so that a small change does not look like a large one.
  const across = (index, points, width, side) => points.length > 1 ? side + index * (width - 2 * side) / (points.length - 1) : width / 2;
  function linePlaces(points, width, height, side, above) {
    const top = Math.max(...points.map(point => point.value)) || 1;
    return points.map((point, index) => ({ x: across(index, points, width, side), y: height - 6 - point.value / top * (height - 6 - above) }));
  }
  const linePath = places => `M${places.map(({ x, y }) => `${x} ${y}`).join('L')}`;
  // A line through `places`; a tap on a point says what it stands for and the days it covers.
  function lineChart(points, places, height, { grid, label, value, say, shown = () => '' }) {
    const width = 300, chart = element('div', 'insight-chart'), plot = element('div', 'insight-line');
    plot.innerHTML = `<svg style="height:${height}px" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">${grid}<path class="insight-trend" d="${linePath(places)}"/></svg>`;
    plot.setAttribute('role', 'group'); plot.setAttribute('aria-label', label);
    let choose = () => {};
    const dots = points.map((point, index) => {
      const dot = button('insight-dot', '', () => choose(index));
      dot.setAttribute('aria-label', `${dates(point)}: ${say(point.value)}`);
      dot.style.left = `${places[index].x / width * 100}%`; dot.style.top = `${places[index].y}px`;
      dot.append(element('span', '', shown(point.value))); plot.append(dot);
      return dot;
    });
    choose = tooltips(plot, dots, index => ({ at: places[index].x / width * 100, bottom: `${height - places[index].y + 10}px`, value: value(points[index].value), label: dates(points[index]) }));
    const axis = element('div', 'insight-axis'); axis.append(element('span', '', shortDay(points[0].from)), element('span', '', shortDay(points.at(-1).to)));
    chart.append(plot, axis);
    return chart;
  }
  const trendChart = (points, format, label) => lineChart(points, linePlaces(points, 300, 120, 18, 28), 120, { grid: '<path class="insight-base" d="M0 114H300"/>', label, value: number, say: format, shown: number });
  // Heights on the difficulty scale of a language, whose lines stand as far apart as the levels really are.
  function levelScale(points, code, height, below, above) {
    const values = [...levelLines(code).map(line => line[1]), ...points.map(point => point.value)], low = Math.min(...values), high = Math.max(...values);
    return value => height - below - (value - low) / (high - low) * (height - below - above);
  }
  function levelChart(points, code, label) {
    const height = 156, y = levelScale(points, code, height, 14, 14), lines = levelLines(code);
    const chart = lineChart(points, points.map((point, index) => ({ x: across(index, points, 300, 18), y: y(point.value) })), height, {
      grid: lines.map(line => `<path class="insight-level" d="M0 ${y(line[1])}H300"/>`).join(''), label,
      value: value => nearestLevel(value, code), say: value => t('Around {level}.', { level: nearestLevel(value, code) }) });
    chart.classList.add('has-levels');
    const scale = element('div', 'insight-scale'); scale.setAttribute('aria-hidden', 'true');
    // The lines keep their real distance; a name moves up a little where it would touch the one below.
    let last = Infinity;
    for (const [level, value] of lines) { const node = element('span', '', level); last = Math.min(y(value), last - 14); node.style.top = `${last}px`; scale.append(node); }
    chart.append(scale);
    return chart;
  }
  // One row per language: {code, text, points}, with a small line for the direction and, on a tap, the chart. Every
  // line has its own scale, because languages must not be compared.
  function rateRows(id, rows, chart, places = points => linePlaces(points, 100, 32, 3, 4), least = MIN_POINTS) {
    const list = element('div', 'insight-rates'), some = rows.some(row => row.points.length >= least);
    for (const { code, text, points } of rows) {
      const drawn = points.length >= least, key = `${id}/${code}`, figure = element('b', '', text), line = element('span', 'insight-spark');
      const row = drawn ? button('insight-rate', '', () => {
        const show = inside.hidden;
        if (show) openRates.add(key); else openRates.delete(key);
        sync(show);
      }) : element('div', 'insight-rate');
      row.append(element('span', '', name(code)), line, figure); list.append(row);
      if (!drawn) { if (some) line.textContent = t('Too little yet'); continue; }
      const spots = places(points, code), end = spots.at(-1), dot = element('i');
      line.innerHTML = `<svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true"><path class="insight-trend" d="${linePath(spots)}"/></svg>`;
      dot.style.left = `${end.x}%`; dot.style.top = `${end.y}px`; line.append(dot);
      const chevron = element('span', 'stats-chevron'), inside = element('div', 'insight-rate-body');
      chevron.setAttribute('aria-hidden', 'true'); row.append(chevron);
      inside.id = `insight-${id}-${code}`; row.setAttribute('aria-controls', inside.id);
      const sync = show => { if (show && !inside.children.length) inside.append(chart(points, code)); inside.hidden = !show; row.setAttribute('aria-expanded', String(show)); };
      sync(openRates.has(key)); list.append(inside);
    }
    return list;
  }
  // Rows with a bar: {label, text, value, of?, code?}. A row with a language opens that language.
  function barRows(rows) {
    const list = element('div', 'insight-rows'), most = Math.max(...rows.map(row => row.of || row.value), 1);
    for (const row of rows) {
      const node = row.code ? button('insight-row', '', () => chooseLanguage(row.code, true)) : element('div', 'insight-row');
      const head = element('span', 'insight-row-head');
      head.append(element('span', '', row.label), element('b', '', row.text));
      node.append(head);
      const track = element('span', 'insight-track'), fill = element('i'); fill.style.width = `${row.value ? Math.max(1, row.value / (row.of || most) * 100) : 0}%`; track.append(fill); node.append(track);
      list.append(node);
    }
    return list;
  }
  // What is counted as a word, explained once for all cards.
  function openWordInfo() {
    const parts = [helper(t('Every word in the text counts each time it appears, short ones too.'))], heading = value => element('h3', 'settings-section-label', value);
    if (codes().includes('ja')) {
      parts.push(heading(name('ja')), helper(t('Japanese is written without spaces, so your device splits the text into short pieces. Particles count, and one verb can count as several. Compare Japanese numbers only with each other.')));
      const pieces = wordPieces(JAPANESE_EXAMPLE, 'ja');
      if (pieces.length) {
        const example = element('p', 'word-example'), split = element('span', '', pieces.join(' · ')); split.lang = 'ja';
        example.append(split, element('small', 'helper', wordsText(pieces.length))); parts.push(example);
      }
    }
    parts.push(heading(t('New words')), helper(t('Here each word counts once, whatever its form: “go” and “went” are one word. Most names are left out, except in German.')));
    openInfo(t('What counts as a word?'), parts);
  }
  function openInfo(title, parts) {
    $('word-info-title').textContent = title;
    $('word-info-body').replaceChildren(...parts); $('word-info-dialog').showModal(); $('word-info-close').focus();
  }
  // The lines come from the app's own stories, not from published texts; those only check new stories.
  function levelInfo() {
    const title = t('Where do these levels come from?'), node = button('insight-info', '', () => openInfo(title, [
      helper(t('Each dotted line is the typical difficulty of texts that people graded for that level, such as exam texts and learner readings. Difficulty combines how common the words are and how long the sentences are, without dialogue.')),
      helper(t('Levels whose texts are about equally difficult share a line, such as C1 and C2.')),
      helper(t('Many of those texts are articles, which have longer sentences than stories. A story can therefore land below the level it was written for.')),
      helper(t('The lines are a guide, not an official level.'))]));
    node.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.1"/></svg>';
    node.append(element('span', '', title));
    return node;
  }

  const recorded = () => insightLanguages(usage.data, signals.data, state.languageOrder);
  const all = () => { const learning = learningLanguages(state); return recorded().filter(code => learning.includes(code)); };
  const codes = () => language === 'all' ? all() : [language];
  // A fact about the period before, never a judgement. Differences under 5% count as the same.
  function comparison(now, before, days, format = number) {
    if (!(before > 0)) return '';
    if (Math.abs(now - before) < before * .05) return t('About the same as the {n} days before.', { n: days });
    return now > before ? t('Up from {before} in the {n} days before.', { before: format(before), n: days }) : t('Down from {before} in the {n} days before.', { before: format(before), n: days });
  }

  // The questions of the current filter: {id, question, answer, body?}. `body` builds the inside when it is opened; a
  // question without one is only a line. Questions without anything to show are left out, so there is no row of zeros.
  function questions() {
    const data = signals.data, today = usage.today(), chosen = codes(), one = chosen.length === 1 ? chosen[0] : '';
    const range = periodRange(period, today), firstDay = firstReadingDay(data, chosen), before = previousRange(period, today, firstDay);
    const words = add(chosen.map(code => wordsRead(data, code, range))), ms = add(chosen.map(code => readingMs(usage.data, code, range)));
    if (!words && ms < 60000) return [];
    const total = at => add(chosen.map(code => wordsRead(data, code, at)));
    const join = (...parts) => parts.filter(Boolean).join(' ');
    const list = [];
    const counts = storyCounts(data, { ...range, codes: chosen });
    list.push({ id: 'amount', question: t('How much am I reading?'), answer: words ? join(sentence(`${wordsText(words)} · ${formatDuration(ms)}`), before && comparison(words, total(before), before.days)) : formatDuration(ms),
      body: () => {
        const buckets = chartBuckets(range, firstDay), nodes = words ? [barChart(buckets, buckets.map(total), wordsText, t('Words read'))] : [];
        if (Object.values(counts).some(Boolean)) {
          const figures = element('div', 'stories-figures');
          for (const [field, label] of [['generated', t('Generated')], ['read', t('Started')], ['completed', t('Finished')]]) {
            const figure = element('p', 'stories-figure'); figure.append(element('b', '', number(counts[field])), element('small', 'helper', label)); figures.append(figure);
          }
          nodes.push(element('h3', 'settings-section-label insight-subhead', t('Stories')), figures);
        }
        return nodes;
      } });
    if (!one) {
      const times = chosen.map(code => ({ code, value: readingMs(usage.data, code, range), words: wordsRead(data, code, range) })).filter(row => row.value >= 60000).sort((a, b) => b.value - a.value);
      if (times.length) list.push({ id: 'languages', question: t('Which languages am I reading?'), answer: t('Mostly {language}, {time}.', { language: name(times[0].code), time: formatDuration(times[0].value) }).replace(/\.+$/, '.'),
        body: () => [barRows(times.map(row => ({ code: row.code, label: name(row.code), value: row.value, text: formatDuration(row.value) }))), helper(t('Tap a language to see only that one.'))] });
    }
    // Questions about the text itself wait until its words are counted.
    const pending = chosen.some(code => !paragraphs.has(code)), readable = chosen.filter(code => paragraphs.get(code));
    const countedText = (at, valueOf) => add(readable.map(code => valueOf(paragraphs.get(code), at)));
    const met = pending ? [] : readable.map(code => metWords(paragraphs.get(code), range));
    if (pending) list.push({ id: 'new', question: t('Am I meeting new words?'), answer: t('Counting words…'), busy: true });
    else if (add(met.map(entry => entry.total))) {
      const fresh = countedText(range, firstMet);
      list.push({ id: 'new', question: t('Am I meeting new words?'), answer: join(counted(fresh, '{n} word for the first time.', '{n} words for the first time.'), before && comparison(fresh, countedText(before, firstMet), before.days)),
        body: () => {
          const of = add(met.map(entry => entry.total));
          return [barRows([['once', t('Met once')], ['some', t('2 to 5 times')], ['many', t('6 times or more')]].map(([field, label]) => { const value = add(met.map(entry => entry.often[field])); return { label, value, of, text: number(value) }; })),
            helper(t('Meeting a word again in new stories can help it stay. Stories you deleted are not counted.'))];
        } });
    }
    // Rates are compared within one language only, so all languages together show one row each.
    const rate = (id, question, valueOf, trendOf, format, each, note) => {
      const rows = chosen.map(code => ({ code, value: valueOf(code, range) })).filter(row => row.value !== null).map(row => ({ ...row, text: number(row.value), points: trendOf(row.code, range) }));
      if (!rows.length) return;
      const drawn = rows.some(row => row.points.length >= MIN_POINTS);
      const notes = [helper(drawn ? t('Each point covers at least 300 words you read.') : period === 'all' ? t('Too little yet') : t('Choose a longer period to see a trend.')), helper(note)];
      if (!one) { list.push({ id, question, answer: each, body: () => [rateRows(id, rows, (points, code) => trendChart(points, format, name(code))), ...(drawn ? [helper(t('The number beside a language is its average for the period.'))] : []), ...notes] }); return; }
      const value = rows[0].value, previous = before && valueOf(one, before);
      list.push({ id, question, answer: join(format(value), previous && comparison(Math.round(value), Math.round(previous), before.days)),
        body: () => [...(drawn ? [trendChart(rows[0].points, format, question)] : []), ...notes] });
    };
    rate('help', t('How much help do I need?'), (code, at) => lookupRate(data, code, at), (code, at) => lookupTrend(data, code, at), value => counted(value, '{n} lookup per 1,000 words.', '{n} lookups per 1,000 words.'),
      t('Lookups per 1,000 words, for each language.'), t('Harder stories raise this too, so it is not a score.'));
    if (!pending) rate('pace', t('How fast am I reading?'), (code, at) => paragraphs.get(code) ? readingPace(paragraphs.get(code), at) : null, (code, at) => paceTrend(paragraphs.get(code), at), value => counted(value, '{n} word per minute.', '{n} words per minute.'),
      t('Words per minute, for each language.'), t('Passages you read silently, without coming back on a later day. Harder stories slow it down, and languages cannot be compared with each other.'));
    // How difficult the texts were, never what the learner can read.
    const read = pending ? [] : chosen.filter(code => texts.get(code)).map(code => ({ code, value: meanDifficulty(texts.get(code), range) }))
      .filter(row => row.value !== null).map(row => ({ code: row.code, text: nearestLevel(row.value, row.code), points: difficultyTrend(texts.get(row.code), range) }));
    if (read.length) {
      const question = t('What level am I reading?'), note = helper(t('Average difficulty of the stories you read, from their words and sentence length. It describes the stories, not you.'));
      const places = (points, code) => { const y = levelScale(points, code, 32, 4, 4); return points.map((point, index) => ({ x: across(index, points, 100, 3), y: y(point.value) })); };
      list.push({ id: 'level', question, answer: one ? t('Around {level}.', { level: read[0].text }) : t('Difficulty of the stories, for each language.'),
        body: () => [one ? levelChart(read[0].points, one, question) : rateRows('level', read, (points, code) => levelChart(points, code, name(code)), places, 1),
          helper(t('Each point is the average of at least 3 chapters.')), note, levelInfo()] });
    }
    return list;
  }

  function questionCard({ id, question, answer, body, busy }) {
    const card = element('section', 'panel insight-card'), heading = element('h2', 'insight-heading'), text = element('span', 'insight-text');
    card.dataset.question = id;
    text.append(element('b', '', question), element('small', 'helper', answer));
    if (busy) card.setAttribute('aria-busy', 'true');
    if (!body) { const line = element('div', 'insight-toggle'); line.append(text); heading.append(line); card.append(heading); return card; }
    const inside = element('div', 'insight-body'), toggle = button('insight-toggle', '', () => {
      const show = inside.hidden;
      if (show) open.add(id); else open.delete(id);
      sync(show);
    });
    inside.id = `insight-${id}`; toggle.setAttribute('aria-controls', inside.id);
    const chevron = element('span', 'stats-chevron'); chevron.setAttribute('aria-hidden', 'true'); toggle.append(text, chevron);
    const sync = show => { if (show && !inside.children.length) inside.append(...body()); inside.hidden = !show; toggle.setAttribute('aria-expanded', String(show)); };
    sync(open.has(id));
    heading.append(toggle); card.append(heading, inside);
    return card;
  }
  function renderQuestions() {
    const content = $('insights-content'), focused = content.contains(document.activeElement) ? document.activeElement.closest?.('[data-question]')?.dataset.question : '';
    const list = questions();
    content.replaceChildren(...(list.length ? list.map(questionCard) : [helper(all().length ? t('Nothing in this period.') : t('No reading yet in the languages you’re learning.'))]));
    $('insights-word-info').hidden = !list.length;
    if (focused) content.querySelector(`[data-question="${focused}"]`)?.querySelector('.insight-toggle')?.focus({ preventScroll: true });
  }
  function renderFilters() {
    const available = all(), chips = $('insights-languages');
    if (available.length === 1 || !available.includes(language)) language = 'all';
    chips.hidden = available.length < 2;
    chips.replaceChildren(...['all', ...available].map(code => {
      const chip = button('language-chip', code === 'all' ? t('All') : name(code), () => chooseLanguage(code));
      chip.dataset.language = code; chip.setAttribute('aria-pressed', String(code === language));
      return chip;
    }));
    $('insights-period').value = period;
    $('insights-period-row').hidden = !available.length;
  }
  function renderHidden() {
    const shown = all(), hidden = recorded().filter(code => !shown.includes(code)), count = hidden.length;
    $('insights-hidden').hidden = !count;
    if (!count) { showHidden(false); return; }
    $('insights-hidden-title').textContent = tn(count, '{n} language is hidden', '{n} languages are hidden', { n: number(count) });
    const languages = new Intl.ListFormat(appLanguage(), { type: 'unit' }).format(hidden.map(name));
    $('insights-hidden-text').textContent = tn(count, 'You’re not learning this language now: {languages}. Add it again to see its figures here.', 'You’re not learning these languages now: {languages}. Add one again to see its figures here.', { languages });
  }
  function showHidden(show) {
    $('insights-hidden-body').hidden = !show; $('insights-hidden-toggle').setAttribute('aria-expanded', String(show));
  }
  function chooseLanguage(code, fromRow = false) {
    if (code === language) return;
    language = code;
    for (const chip of $('insights-languages').children) chip.setAttribute('aria-pressed', String(chip.dataset.language === code));
    renderQuestions();
    if (!fromRow) return;
    const chip = [...$('insights-languages').children].find(item => item.dataset.language === code);
    window.scrollTo(0, 0); chip?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); chip?.focus({ preventScroll: true });
  }
  // Counts the words of what was read, one language after another, giving the page time to draw in between. Leaving the
  // screen stops it; what was counted stays for the session.
  async function countWords() {
    const current = ++run;
    let busySince = 0;
    const pause = async () => { await new Promise(resolve => setTimeout(resolve, 0)); busySince = performance.now(); };
    for (const code of all()) {
      let lists = null;
      const load = () => lists ||= loadWordLists(readFile, baseLanguage(code));
      await pause();
      if (current !== run) return;
      let result = null, difficulty = null;
      // Without readable lists the questions about words are left out; the rest does not need them.
      const source = { signals: signals.data, stories: state.stories, code, lists: load, cache, pause: async () => { if (performance.now() - busySince < 30) return; await pause(); if (current !== run) throw new Error('stopped'); } };
      try { result = await readParagraphs(source); difficulty = await readTexts(source); }
      catch { if (current !== run) return; }
      if (current !== run) return;
      paragraphs.set(code, result); texts.set(code, difficulty);
      if (codes().includes(code)) renderQuestions();
    }
  }
  function renderInsights() {
    paragraphs = new Map(); texts = new Map();
    usage.observe();
    renderFilters(); renderQuestions(); renderHidden(); countWords();
  }
  function stopInsights() { run++; }

  $('insights-period').replaceChildren(...PERIODS.map(([value, label]) => Object.assign(element('option', '', label), { value })));
  $('insights-period').addEventListener('change', () => { period = $('insights-period').value; renderQuestions(); });
  $('insights-hidden-toggle').addEventListener('click', () => showHidden($('insights-hidden-body').hidden));
  $('insights-hidden-languages').addEventListener('click', () => openLanguages('insights', $('insights-hidden-languages')));
  $('word-info-close').addEventListener('click', () => $('word-info-dialog').close());
  $('word-info-dialog').addEventListener('click', event => { if (event.target === event.currentTarget) event.currentTarget.close(); });
  $('insights-word-info').addEventListener('click', openWordInfo);
  $('open-insights').addEventListener('click', () => { setView('insights'); $('insights-title').focus({ preventScroll: true }); });
  $('insights-back').addEventListener('click', () => { setView('profile'); $('open-insights').focus({ preventScroll: true }); });
  return { renderInsights, stopInsights };
}
