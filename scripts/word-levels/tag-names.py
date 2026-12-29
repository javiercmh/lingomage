"""Names of people and places that spaCy finds in texts; called by names.mjs, which explains the setup (development only).

Reads [{language, text}] as JSON and writes one list of names per text, in the same order.
"""
import json
import sys

import spacy

MODELS = {'de': 'de_core_news_sm', 'en': 'en_core_web_sm', 'es': 'es_core_news_sm', 'fr': 'fr_core_news_sm', 'ja': 'ja_core_news_sm', 'ru': 'ru_core_news_sm'}
KINDS = {'PER', 'PERSON', 'LOC', 'GPE', 'FAC'}


def names(language, doc):
    if language == 'ja':
        return {entity.text for entity in doc.ents if entity.label_ in KINDS} | {word.text for word in doc if word.tag_.startswith('名詞-固有名詞')}
    return {word.text for word in doc if word.ent_type_ in KINDS and word.pos_ == 'PROPN' and word.text[:1].isupper()}


def main():
    texts = json.load(sys.stdin)
    found = [set() for _ in texts]
    for language in sorted({item['language'] for item in texts}):
        # Line by line in Japanese: its tokenizer refuses very long texts.
        parts = [(part, index) for index, item in enumerate(texts) if item['language'] == language
                 for part in (item['text'].split('\n') if language == 'ja' else [item['text']]) if part.strip()]
        for doc, index in spacy.load(MODELS[language]).pipe(parts, as_tuples=True, batch_size=32):
            found[index] |= names(language, doc)
    json.dump([sorted(item) for item in found], sys.stdout, ensure_ascii=False)


main()
