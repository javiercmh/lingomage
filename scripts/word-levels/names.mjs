// Finds the names of people and places in the levelled texts, so that they do not count as hard words (development only).
// Capitals alone do not show them: German capitalizes every noun, Japanese has none, and a sentence always opens with
// one (Pedro fue donde Juan). Writes <folder>/names.json, which levelled-texts.mjs reads.
//   python3 -m venv /tmp/names && /tmp/names/bin/pip install spacy==3.8.21
//   for m in de_core_news_sm en_core_web_sm es_core_news_sm fr_core_news_sm ja_core_news_sm ru_core_news_sm; do /tmp/names/bin/python -m spacy download $m; done
//   PYTHON=/tmp/names/bin/python node scripts/word-levels/names.mjs .reference-texts/levelled
// A word is a name only if no graded list has it. Then a given name or a place in Wikidata (CC0) is enough. Many family
// names are also plain words (Weber, Holzapfel), so those need the tagger to agree. In Japanese the tagger decides alone.
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {levelledTexts, loadLists, textKey} from './levelled-texts.mjs';

const LATIN = ['de', 'en', 'es', 'fr'];
const label = language => `?x rdfs:label ?l . FILTER(LANG(?l)="${language}")`;
const QUERIES = {
  given: language => `VALUES ?c { wd:Q202444 wd:Q12308941 wd:Q11879590 wd:Q3409032 } ?x wdt:P31 ?c . ${label(language)}`,
  family: language => `?x wdt:P31 wd:Q101352 . ${label(language)}`,
  // Places with an article in at least 25 Wikipedias.
  place: language => `?x wdt:P625 ?g . ?x wikibase:sitelinks ?s . FILTER(?s>=25) ${label(language)}`
};
const PREFIXES = 'PREFIX wdt: <http://www.wikidata.org/prop/direct/> PREFIX wd: <http://www.wikidata.org/entity/> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> PREFIX wikibase: <http://wikiba.se/ontology#>';

async function wikidata(folder, kind, language) {
  const file = path.join(folder, 'names', `${kind}-${language}.tsv`);
  if (!fs.existsSync(file)) {
    const query = `${PREFIXES} SELECT DISTINCT ?l WHERE { ${QUERIES[kind](language)} }`;
    const reply = await fetch(`https://qlever.dev/api/wikidata?query=${encodeURIComponent(query)}`, {headers: {Accept: 'text/tab-separated-values'}});
    if (!reply.ok) throw Error(`Wikidata ${kind} ${language}: ${reply.status}`);
    fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file, await reply.text());
    await new Promise(resolve => setTimeout(resolve, 4000));
  }
  return fs.readFileSync(file, 'utf8').split('\n').map(line => line.match(/^"(.*)"@/)?.[1]).filter(name => name && /^\p{Lu}[\p{L}'’-]+$/u.test(name));
}

const withoutS = word => word.replace(/['’]?s$/, '');
// Russian names change their endings: Анны, Анне → Анна.
const RUSSIAN_ENDING = /(ами|ями|ого|ому|ой|ей|ем|ом|ым|ою|а|я|у|ю|е|ы|и)$/;
const inList = (list, word, language) => list.has(word) || list.has(withoutS(word)) ||
  language === 'ru' && word.length > 3 && ['', 'а', 'я', 'й', 'ь'].some(ending => list.has(word.replace(RUSSIAN_ENDING, '') + ending));

// tagged: what the tagger took for a name; lists: {given, family, place}; graded: whether a graded list has the word.
export function namesIn(text, language, {tagged, lists = null, graded}) {
  if (language === 'ja') return tagged.filter(word => word.length > 1 && !graded(word));
  const marked = new Set(tagged);
  return [...new Set(text.match(/\p{Lu}[\p{L}'’-]+/gu) || [])].filter(word => !graded(word) &&
    (inList(lists.given, word, language) || inList(lists.place, word, language) || marked.has(word) && inList(lists.family, word, language)));
}

async function main(folder) {
  const texts = await levelledTexts(folder, {names: false}), tagger = path.join(path.dirname(fileURLToPath(import.meta.url)), 'tag-names.py');
  const reply = spawnSync(process.env.PYTHON || 'python3', [tagger], {input: JSON.stringify(texts.map(({language, text}) => ({language, text}))), encoding: 'utf8', maxBuffer: 2 ** 30, stdio: ['pipe', 'pipe', 'inherit']});
  if (reply.status !== 0) throw Error('The tagger failed.');
  const tagged = JSON.parse(reply.stdout), lists = {}, found = {}, set = async (kind, languages) => new Set((await inTurn(languages, language => wikidata(folder, kind, language))).flat());
  for (const language of [...LATIN, 'ru']) lists[language] = {given: await set('given', language === 'ru' ? ['ru'] : LATIN), family: await set('family', [language === 'ru' ? 'ru' : 'de']), place: await set('place', [language])};
  const words = {};
  texts.forEach((item, index) => {
    const own = words[item.language] ??= loadLists(item.language).words;
    found[textKey(item)] = namesIn(item.text, item.language, {tagged: tagged[index], lists: lists[item.language], graded: word => own.lookup(word).listed});
  });
  fs.writeFileSync(path.join(folder, 'names.json'), JSON.stringify(found));
  for (const [language, own] of Map.groupBy(texts, item => item.language)) console.log(language, `${own.length} texts,`, own.reduce((sum, item) => sum + found[textKey(item)].length, 0), 'names');
}
// One request after the other: the server refuses many at once.
async function inTurn(items, task) { const results = []; for (const item of items) results.push(await task(item)); return results; }

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv[2] || '.reference-texts/levelled');
