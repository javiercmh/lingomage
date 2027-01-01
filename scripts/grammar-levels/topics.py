"""Compares the levels of data/grammar-topics/<language>.json with published texts of each level (development only).

    python3 -m venv /tmp/gl && /tmp/gl/bin/pip install spacy && /tmp/gl/bin/python -m spacy download de_core_news_md
    /tmp/gl/bin/python scripts/grammar-levels/topics.py de                     # the table
    /tmp/gl/bin/python scripts/grammar-levels/topics.py de --samples a2-weil   # random uses of one topic, to judge precision
    /tmp/gl/bin/python scripts/grammar-levels/topics.py de --json out.json

detectors/<language>.py finds the topics: DETECTORS = {topic id: function(doc) -> token indexes, one for each use} and
UNMEASURED = {topic id: why it cannot be counted}. PRECISION = {topic id: (right, read)} records the uses read with
--samples; BELOW the same for --below, which samples only the levels under the listed one. The parsed texts are kept in .reference-texts/grammar-docs/ (ignored by
Git); delete a file there to parse again.

Rates are uses per 1,000 tokens. A source gives at most CAP tokens per level, so that no single one decides. With T the
mean rate at the listed level and above:
  few    fewer than FEW uses in all texts, so nothing can be said
  early  a level below the listed one already reaches EARLY of T; `seen from` is the lowest such level
  late   the listed level has less than LATE of the mean rate above it; `seen from` is the first level that has it
  fits   neither
  Before a topic is moved down, the level it is seen from must also have MOVE_USES uses in MOVE_TEXTS texts (`firm`), and
  a source of the list must place it there (its `range`): then the table says `move`.
  rough  under PRECISE of the uses read were right, so the count is not used; for `early` those of BELOW decide
EARLY, LATE and FEW are those of spanish.py; they and PRECISE were set before the first run of this script. Frequency shows what learners are
given to read, not what they understand. Method, results and limits: docs/research/grammar-by-level.md.
"""
import argparse
import importlib
import json
import random
import subprocess
import sys
import tempfile
from pathlib import Path

import spacy
from spacy.tokens import DocBin

ROOT = Path(__file__).resolve().parents[2]
MODELS = {'de': 'de_core_news_md', 'en': 'en_core_web_md', 'es': 'es_core_news_md', 'fr': 'fr_core_news_md', 'ja': 'ja_core_news_md', 'ru': 'ru_core_news_md'}
EARLY, LATE, FEW, CAP, PRECISE = 0.5, 0.25, 20, 20000, 0.8
MOVE_USES, MOVE_TEXTS = 10, 5


def load(language):
    """[(rank, source, story, doc)], the same order and selection each time."""
    folder = ROOT / '.reference-texts/grammar-docs'
    file = folder / f'{language}.spacy'
    nlp = spacy.load(MODELS[language])
    if not file.exists():
        folder.mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory() as temporary:
            export = Path(temporary) / 'texts.json'
            subprocess.run(['node', 'scripts/grammar-levels/export.mjs', language, str(export), '--readers'], cwd=ROOT, check=True)
            texts = json.loads(export.read_text())
        random.Random(1).shuffle(texts)
        used, kept = {}, []
        longest = 15000 if language == 'ja' else 60000  # characters; the Japanese tokenizer takes no more at once
        for text in texts:
            key = (text['rank'], text['source'])
            room = CAP - used.get(key, 0)
            if room <= 0:
                continue
            doc = nlp.make_doc(text['text'][:longest])
            used[key] = used.get(key, 0) + min(len(doc), room)
            cut = doc[:room].text if len(doc) > room else text['text'][:longest]
            kept.append((cut, {'rank': text['rank'], 'source': text['source'], 'story': bool(text.get('story'))}))
        store = DocBin(store_user_data=True)
        for doc, about in nlp.pipe(kept, as_tuples=True, batch_size=16):
            doc.user_data['about'] = about
            store.add(doc)
        store.to_disk(file)
    docs = DocBin().from_disk(file).get_docs(nlp.vocab)
    return [(*(doc.user_data['about'][name] for name in ('rank', 'source', 'story')), doc) for doc in docs]


def verdict(rates, listed, total):
    """rates: one per level, None without texts. Returns (verdict, rank from which the topic is seen)."""
    if total < FEW:
        return 'few', None
    reached = [rate for rate in rates[listed:] if rate is not None]
    above = [rate for rate in rates[listed + 1:] if rate is not None]
    target = sum(reached) / len(reached) if reached else 0
    for rank in range(listed):
        if rates[rank] is not None and rates[rank] > 0 and rates[rank] >= EARLY * target:
            return 'early', rank
    if above and rates[listed] is not None and rates[listed] < LATE * sum(above) / len(above):
        mean = sum(above) / len(above)
        return 'late', next(rank for rank in range(listed + 1, len(rates)) if rates[rank] is not None and rates[rank] >= LATE * mean)
    return 'fits', listed


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('language', choices=MODELS)
    parser.add_argument('--samples', nargs='*')
    parser.add_argument('--below', action='store_true')
    parser.add_argument('--count', type=int, default=12)
    parser.add_argument('--seed', type=int, default=3)
    parser.add_argument('--json')
    options = parser.parse_args()
    topics = json.loads((ROOT / f'data/grammar-topics/{options.language}.json').read_text())
    levels = list(topics['levels'])
    sys.path.insert(0, str(Path(__file__).parent))
    module = importlib.import_module(f'detectors.{options.language}')
    listed = {item['id']: rank for rank, level in enumerate(levels) for item in topics['levels'][level]}
    unknown = (set(module.DETECTORS) | set(module.UNMEASURED)) - set(listed)
    missing = set(listed) - set(module.DETECTORS) - set(module.UNMEASURED)
    if unknown or missing:
        print('No longer listed:', sorted(unknown), '\nNot handled:', sorted(missing))
    docs = load(options.language)
    if options.samples is not None:
        for name in options.samples:
            uses = [(rank, source, doc, at) for rank, source, _, doc in docs if not options.below or rank < listed[name] for at in sorted(set(module.DETECTORS[name](doc)))]
            print(f'\n== {name}: {len(uses)} uses')
            for rank, source, doc, at in random.Random(options.seed).sample(uses, min(options.count, len(uses))):
                before, after = doc[max(at - 9, 0):at].text, doc[at + 1:at + 10].text
                print(f'{levels[rank]}  {before} [[{doc[at].text}]] {after}'.replace('\n', ' / '))
        return
    sizes = {story: [sum(len(doc) for rank, _, is_story, doc in docs if rank == level and (is_story or not story)) for level in range(len(levels))] for story in (False, True)}
    print('tokens per level:', dict(zip(levels, sizes[False])), '\n  in stories:', dict(zip(levels, sizes[True])))
    results = []
    for name, rank in listed.items():
        if name not in module.DETECTORS:
            results.append({'id': name, 'listed': levels[rank], 'verdict': 'unmeasured', 'why': module.UNMEASURED.get(name, '')})
            continue
        counts, texts = {False: [0] * len(levels), True: [0] * len(levels)}, [0] * len(levels)
        for level, _, story, doc in docs:
            found = len(set(module.DETECTORS[name](doc)))
            counts[False][level] += found
            texts[level] += found > 0
            if story:
                counts[True][level] += found
        rates = {story: [1000 * count / size if size else None for count, size in zip(counts[story], sizes[story])] for story in counts}
        result, seen = verdict(rates[False], rank, sum(counts[False]))
        right, read = (module.BELOW if result == 'early' else module.PRECISION).get(name, (0, 0))
        if result != 'few' and (not read or right < PRECISE * read):
            result = 'rough' if read else 'unread'
        results.append({'id': name, 'listed': levels[rank], 'verdict': result, 'right': right, 'read': read, 'from': None if seen is None else levels[seen], 'uses': counts[False], 'texts': texts, 'rates': rates[False], 'storyUses': counts[True], 'storyRates': rates[True]})
    ranges = {item['id']: item.get('range') for level in topics['levels'].values() for item in level}
    for item in results:
        if item['verdict'] == 'early':
            rank, allowed = levels.index(item['from']), ranges[item['id']]
            # The lowest level with enough uses, if the first one has too few.
            rank = next((at for at in range(rank, listed[item['id']]) if item['uses'][at] >= MOVE_USES and item['texts'][at] >= MOVE_TEXTS), None)
            item['firm'] = None if rank is None else levels[rank]
            lowest = levels.index(allowed.split('-')[0]) if allowed else listed[item['id']]
            if rank is not None and max(rank, lowest) < listed[item['id']]:
                item['move'] = levels[max(rank, lowest)]
    for item in results:
        show = lambda values: ' '.join('   – ' if value is None else f'{value:5.2f}' for value in values)
        print(f"{item['id']:38}{item['verdict']:11}{item.get('from') or '':4}{'move ' + item['move'] if item.get('move') else 'firm ' + item['firm'] if item.get('firm') else '':8}" + (f"{show(item['rates'])}  | stories {show(item['storyRates'])}  | {sum(item['uses'])}" if 'rates' in item else item['why']))
    print({name: sum(item['verdict'] == name for item in results) for name in ('fits', 'early', 'late', 'few', 'rough', 'unread', 'unmeasured')})
    if options.json:
        Path(options.json).write_text(json.dumps(results, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
