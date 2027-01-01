"""Counts the grammar topics of data/grammar-topics/<language>.json in texts, for `story-benchmark.mjs grammar` (development only).

    python scripts/grammar-levels/count.py de out.json --texts stories.json   # [{"id": …, "text": …}]
    python scripts/grammar-levels/count.py de out.json                        # the published texts of topics.py

Writes {"topics": {id: state}, "texts": [{"id" or "rank" and "source", "tokens", "uses": {id: count}}]}. States:
  ok         at least PRECISE of the uses read were right, also of those below the topic's level if they were read
  unchecked  counted, but nobody has read its uses, mostly because published texts have too few
  other      why it is not counted
topics.py explains the setup.
"""
import argparse
import importlib
import json
import sys
from pathlib import Path

import spacy

sys.path.insert(0, str(Path(__file__).parent))
from topics import MODELS, PRECISE, load  # noqa: E402


def state(name, module):
    if name not in module.DETECTORS:
        return module.UNMEASURED.get(name, 'no detector')
    right, read = module.PRECISION.get(name, (0, 0))
    below, read_below = module.BELOW.get(name, (0, 0))
    if not read:
        return 'unchecked'
    if right < PRECISE * read or read_below and below < PRECISE * read_below:
        return 'the count is too often wrong'
    return 'ok'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('language', choices=MODELS)
    parser.add_argument('output')
    parser.add_argument('--texts')
    options = parser.parse_args()
    module = importlib.import_module(f'detectors.{options.language}')
    levels = json.loads((Path(__file__).resolve().parents[2] / f'data/grammar-topics/{options.language}.json').read_text(encoding='utf-8'))['levels']
    topics = {item['id']: state(item['id'], module) for level in levels.values() for item in level}
    counted = [name for name, found in topics.items() if found in ('ok', 'unchecked')]
    if options.texts:
        texts = json.loads(Path(options.texts).read_text(encoding='utf-8'))
        docs = (({'id': about}, doc) for doc, about in spacy.load(MODELS[options.language]).pipe(((text['text'], text['id']) for text in texts), as_tuples=True, batch_size=16))
    else:
        docs = (({'rank': rank, 'source': source}, doc) for rank, source, _, doc in load(options.language))
    rows = []
    for about, doc in docs:
        uses = {name: len(set(module.DETECTORS[name](doc))) for name in counted}
        rows.append({**about, 'tokens': len(doc), 'uses': {name: count for name, count in uses.items() if count}})
    Path(options.output).write_text(json.dumps({'topics': topics, 'texts': rows}, ensure_ascii=False), encoding='utf-8')


if __name__ == '__main__':
    main()
