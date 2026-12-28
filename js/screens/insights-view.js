// Profile → Reading insights (PED-010): one disclosure per question, its answer in the row and the chart inside,
// filtered by language and period. Only languages being learned are shown; a note names the others that have figures. Figures come from js/tracking/reading-insights.js; opening it records nothing.
import { appLanguage, t, tn } from '../core/i18n.js';
import { learningLanguages, baseLanguage, selectedLocale } from '../core/locales.js';
import { loadWordLists } from '../generation/level-analysis.js';
import { storyCounts } from '../tracking/consultation-signals.js';
import { formatDuration } from '../tracking/usage-stats.js';
import {
  chartBuckets, firstMet, firstReadingDay, insightLanguages, lookupRate, metWords, periodRange, previousRange, readParagraphs,
  readingMs, readingPace, rememberedWords, returningWords, trendParts, wordsRead
} from '../tracking/reading-insights.js';

const LISTED = 5;

export function createInsightsView({
  $, LANGUAGES, LEVELS, SPEECH_LANGUAGES, openLanguages, openLookupDetail, readFile, setView, signals, startRevisit, state, usage
}) {
  const PERIODS = [['7d', t('Last 7 days')], ['30d', t('Last 30 days')], ['year', t('Last 12 months')], ['all', t('All time')]];
  let language = 'all', period = '30d', run = 0;
  const open = new Set(['amount']), expanded = new Set();
  const cache = new Map(); // words per paragraph, for this session
  const listSizes = new Map(); // language → words in each level's list
  let paragraphs = new Map(); // language → paragraphs read; null when they could not be counted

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
  // Bars for one figure; a caption names the chosen bar, the highest one first.
  function barChart(buckets, values, format, label) {
    const chart = element('div', 'insight-chart'), caption = element('p', 'insight-caption'), plot = element('div', 'insight-bars');
    const most = Math.max(...values);
    plot.setAttribute('role', 'group'); plot.setAttribute('aria-label', label);
    if (buckets.length > 14) plot.classList.add('is-dense');
    const choose = index => {
      caption.textContent = ''; caption.append(element('b', '', format(values[index])), element('span', '', ` · ${bucketLabel(buckets[index])}`));
      [...plot.children].forEach((bar, at) => bar.setAttribute('aria-pressed', String(at === index)));
    };
    values.forEach((value, index) => {
      const bar = button('insight-bar', '', () => choose(index)), fill = element('i');
      bar.setAttribute('aria-label', `${bucketLabel(buckets[index])}: ${format(value)}`);
      fill.style.height = value ? `${Math.max(3, Math.round(value / most * 92))}px` : '0';
      bar.append(fill); plot.append(bar);
    });
    const axis = element('div', 'insight-axis');
    // Few bars are all named; the names of many would not fit.
    const named = buckets.length <= 7 ? buckets.keys() : [0, buckets.length >> 1, buckets.length - 1];
    if (buckets.length <= 7) axis.classList.add('is-full');
    for (const index of named) axis.append(element('span', '', bucketLabel(buckets[index])));
    chart.append(caption, plot, axis); choose(values.indexOf(most));
    return chart;
  }
  // A line over equal parts of the period; null when fewer than three parts have enough reading.
  function trendChart(parts, valueOf, format, label) {
    const points = parts.map((part, index) => ({ ...part, index, value: valueOf(part) })).filter(point => point.value !== null);
    if (points.length < 3) return null;
    const width = 300, height = 96, top = Math.max(...points.map(point => point.value)) * 1.15 || 1;
    const x = point => 10 + point.index * (width - 20) / (parts.length - 1), y = point => height - 8 - point.value / top * (height - 18);
    const range = point => `${shortDay(point.from)} – ${shortDay(point.to)}`;
    const chart = element('div', 'insight-chart'), caption = element('p', 'insight-caption'), plot = element('div', 'insight-line');
    plot.innerHTML = `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true"><path class="insight-base" d="M0 ${height - 8}H${width}"/><path class="insight-trend" d="M${points.map(point => `${x(point)} ${y(point)}`).join('L')}"/></svg>`;
    plot.setAttribute('role', 'group'); plot.setAttribute('aria-label', label);
    const dots = [];
    const choose = chosen => {
      caption.textContent = ''; caption.append(element('b', '', format(chosen.value)), element('span', '', ` · ${range(chosen)}`));
      points.forEach((point, at) => dots[at].setAttribute('aria-pressed', String(point === chosen)));
    };
    for (const point of points) {
      const dot = button('insight-dot', '', () => choose(point));
      dot.setAttribute('aria-label', `${range(point)}: ${format(point.value)}`);
      dot.style.left = `${x(point) / width * 100}%`; dot.style.top = `${y(point) / height * 100}%`;
      dots.push(dot); plot.append(dot);
    }
    const axis = element('div', 'insight-axis'); axis.append(element('span', '', shortDay(parts[0].from)), element('span', '', shortDay(parts.at(-1).to)));
    chart.append(caption, plot, axis); choose(points.at(-1));
    return chart;
  }
  // Rows with a bar: {label, text, value, of?, code?}. A row with a language opens that language. Without `bars` the
  // figures stand alone, because they must not be compared with each other.
  function barRows(rows, { bars = true } = {}) {
    const list = element('div', 'insight-rows'), most = Math.max(...rows.map(row => row.of || row.value), 1);
    for (const row of rows) {
      const node = row.code ? button('insight-row', '', () => chooseLanguage(row.code, true)) : element('div', 'insight-row');
      const head = element('span', 'insight-row-head');
      head.append(element('span', '', row.label), element('b', '', row.text));
      node.append(head);
      if (bars) { const track = element('span', 'insight-track'), fill = element('i'); fill.style.width = `${row.value ? Math.max(1, row.value / (row.of || most) * 100) : 0}%`; track.append(fill); node.append(track); }
      list.append(node);
    }
    return list;
  }
  // Looked-up words; a row opens the same detail sheet as Worth another look.
  function wordRows(id, entries) {
    const box = element('div'), list = element('ol', 'lookup-list insight-words');
    const shown = expanded.has(id) ? entries : entries.slice(0, LISTED);
    for (const { key, code, item } of shown) {
      const row = element('li', 'lookup-item'), node = button('lookup-row', '', () => openLookupDetail(code, key, node));
      const text = element('span', 'lookup-text'), word = element('span', 'lookup-word', item.word);
      word.lang = selectedLocale(code, state.languageLocales) || SPEECH_LANGUAGES[code] || code; text.append(word);
      if (item.meaning) { const meaning = element('span', 'lookup-meaning', item.meaning); meaning.lang = item.meanings?.find(entry => entry.text === item.meaning)?.lang || 'en'; text.append(meaning); }
      node.append(text);
      if (codes().length > 1) node.append(element('span', 'helper insight-tag', name(code)));
      row.append(node); list.append(row);
    }
    box.append(list);
    if (shown.length < entries.length) box.append(button('small-btn insight-action', t('Show all'), () => {
      expanded.add(id); refreshCard(id);
      $('insights-content').querySelector(`[data-question="${id}"]`)?.querySelectorAll('.lookup-row')[LISTED]?.focus({ preventScroll: true });
    }));
    return box;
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
    const kept = chosen.flatMap(code => rememberedWords(data, code, range));
    list.push(kept.length ? { id: 'remembered', question: t('Which words are staying with me?'), answer: counted(kept.length, '{n} word remembered.', '{n} words remembered.'),
      body: () => [wordRows('remembered', kept), helper(t('Your last two answers on revisit cards were that you knew it, and you have not looked it up since. It is your own answer, not a test.'))] }
      : { id: 'remembered', question: t('Which words are staying with me?'), answer: t('Words you knew twice in a row on revisit cards appear here.') });
    const returning = chosen.flatMap(code => returningWords(data, code, range));
    if (returning.length) list.push({ id: 'returning', question: t('Which words keep tripping me up?'), answer: counted(returning.length, '{n} word looked up on more than one day.', '{n} words looked up on more than one day.'),
      body: () => [wordRows('returning', returning), ...chosen.map(code => ({ code, due: learningLanguages(state).includes(code) ? signals.revisitQueue(code).length : 0 })).filter(entry => entry.due).map(({ code, due }) => {
        const label = tn(due, 'Revisit {n} word', 'Revisit {n} words');
        return button('small-btn small-btn-strong insight-action', one ? label : `${label} · ${name(code)}`, () => { setView('profile'); startRevisit(code); $('my-lookups').scrollIntoView?.({ block: 'start' }); });
      })] });
    // Rates are compared within one language only, so all languages together show one row each.
    const rate = (id, question, valueOf, format, each, note) => {
      const rows = chosen.map(code => ({ code, value: valueOf(code, range) })).filter(row => row.value !== null);
      if (!rows.length) return;
      const notes = [helper(note)];
      if (!one) { list.push({ id, question, answer: each, body: () => [barRows(rows.map(row => ({ ...row, label: name(row.code), text: number(row.value) })), { bars: false }), ...notes] }); return; }
      const value = rows[0].value, previous = before && valueOf(one, before);
      list.push({ id, question, answer: join(format(value), previous && comparison(Math.round(value), Math.round(previous), before.days)),
        body: () => [trendChart(trendParts(range, firstDay), part => valueOf(one, part), number, question) || helper(t('Choose a longer period to see a trend.')), ...notes] });
    };
    rate('help', t('Do I need less help than before?'), (code, at) => lookupRate(data, code, at), value => counted(value, '{n} lookup per 1,000 words.', '{n} lookups per 1,000 words.'),
      t('Lookups per 1,000 words, for each language.'), t('Harder stories raise this too, so it is not a score.'));
    if (!pending) rate('pace', t('Am I reading faster?'), (code, at) => paragraphs.get(code) ? readingPace(paragraphs.get(code), at) : null, value => counted(value, '{n} word per minute.', '{n} words per minute.'),
      t('Words per minute, for each language.'), t('Your first silent read of each passage. Harder stories slow it down, and languages cannot be compared with each other.'));
    if (one && met[0]?.levels.some(Boolean)) {
      const names = LEVELS[one]?.levels.map(level => level.id) || [], sizes = listSizes.get(one) || [];
      list.push({ id: 'levels', question: t('What level are the words I meet?'), answer: counted(add(met[0].levels.filter(Boolean)), '{n} different word from the level lists.', '{n} different words from the level lists.'),
        body: () => [barRows(sizes.map((size, level) => ({ label: names[level], value: met[0].levels[level] || 0, of: size, text: t('{count} of {total}', { count: number(met[0].levels[level] || 0), total: number(size) }) }))),
          helper(t('How much of each level\'s word list you met. The lists are a guide, not an official count.'))] });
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
  function refreshCard(id) {
    const old = $('insights-content').querySelector(`[data-question="${id}"]`), entry = questions().find(item => item.id === id);
    if (old && entry) old.replaceWith(questionCard(entry));
  }
  function renderQuestions() {
    const content = $('insights-content'), focused = content.contains(document.activeElement) ? document.activeElement.closest?.('[data-question]')?.dataset.question : '';
    const list = questions();
    content.replaceChildren(...(list.length ? list.map(questionCard) : [helper(all().length ? t('Nothing in this period.') : t('No reading yet in the languages you’re learning.'))]));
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
    language = code; expanded.clear();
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
      const load = () => { if (!lists) { lists = loadWordLists(readFile, baseLanguage(code)); listSizes.set(code, lists.words.listSizes); } return lists; };
      await pause();
      if (current !== run) return;
      let result = null;
      // Without readable lists the questions about words are left out; the rest does not need them.
      try { result = await readParagraphs({ signals: signals.data, stories: state.stories, code, lists: load, cache, pause: async () => { if (performance.now() - busySince < 30) return; await pause(); if (current !== run) throw new Error('stopped'); } }); }
      catch { if (current !== run) return; }
      if (current !== run) return;
      paragraphs.set(code, result);
      if (codes().includes(code)) renderQuestions();
    }
  }
  function renderInsights() {
    paragraphs = new Map(); expanded.clear();
    usage.observe();
    renderFilters(); renderQuestions(); renderHidden(); countWords();
  }
  function stopInsights() { run++; }

  $('insights-period').replaceChildren(...PERIODS.map(([value, label]) => Object.assign(element('option', '', label), { value })));
  $('insights-period').addEventListener('change', () => { period = $('insights-period').value; expanded.clear(); renderQuestions(); });
  $('insights-hidden-toggle').addEventListener('click', () => showHidden($('insights-hidden-body').hidden));
  $('insights-hidden-languages').addEventListener('click', () => openLanguages('insights', $('insights-hidden-languages')));
  $('open-insights').addEventListener('click', () => { setView('insights'); $('insights-title').focus({ preventScroll: true }); });
  $('insights-back').addEventListener('click', () => { setView('profile'); $('open-insights').focus({ preventScroll: true }); });
  return { renderInsights, stopInsights };
}
