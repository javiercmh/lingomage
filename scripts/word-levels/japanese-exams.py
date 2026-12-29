#!/usr/bin/env python3
"""Collects the reading passages of official JLPT sample papers for ranges.mjs and level-scores.mjs (development only;
needs `pip install pymupdf` and the Codex CLI, signed in with `codex login`).

Usage: python scripts/word-levels/japanese-exams.py .reference-texts

Writes .reference-texts/levelled/ja-exams.json: [{id, level, source, group, text}]. The papers are the sample questions
of 2009 and the official practice workbooks of 2012 and 2018, which https://www.jlpt.jp/samples/ offers for download.
They stay local and are never committed; each is downloaded once, slowly.

One text is one passage of running text, letters included: no instructions, questions, answers, notes, cloze texts,
tables or leaflets. The papers of 2009 and 2012 hold their text as drawings, so a model transcribes the pages (ChatGPT
plan allowance). It does so for 2018 too, whose real text shows how well it reads (docs/research/level-indicators.md).
A transcript is kept beside the download and reused, so later runs give the same text.
"""
import concurrent.futures
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unicodedata
import urllib.request
from pathlib import Path

import pymupdf

SITE = 'https://www.jlpt.jp/samples/'
# group: (level, address, pages of the reading section)
PAPERS = {f'2009-{level}': (level, f'{SITE}pdf/{level}-mondai.pdf', pages) for level, pages in
          {'N1': range(8, 18), 'N2': range(9, 16), 'N3': range(10, 15)}.items()}
PAPERS |= {f'{year}-{level}': (level, f'{SITE}sample{year}/pdf/{level}R.pdf', None) for year in (2012, 2018) for level in ('N1', 'N2', 'N3')}

TRANSCRIBER, EFFORT = 'gpt-6.2-sol', 'medium'  # smaller models left out whole passages
TRANSCRIPTION = '''The attached images are consecutive pages of a Japanese reading exam. Transcribe its reading passages.
A passage is a text that questions are asked about: an essay, an article, a letter or an e-mail in running sentences.
Give each passage once, in the order of the exam. Two texts to be compared (A and B, or a question and its answers) are
separate passages. A passage that runs on over a page is one passage.
Copy each passage exactly as printed: the same kanji, kana and punctuation. Never correct, modernize, shorten, translate
or explain anything, and leave no sentence out. Vertical text reads from top to bottom, columns from right to left.
Give one string per printed paragraph or heading, joining its lines without spaces.
Leave out: the small kana above kanji, note marks such as （注1）, circled numbers of underlined parts, the notes
themselves, the source in brackets at the end, instructions, introductions such as 以下は…, questions and answer choices.
Set kind to "text" for running text and to "notice" for leaflets, tables, lists, timetables and advertisements.
Texts with numbered gaps to fill in are no passages. Reply with the JSON only.'''
LABEL = re.compile('（中略）|[ABＡＢ]|(相談者|回答者)：[ABＡＢ]?')  # lines that are no part of a passage
# Misread places, corrected from the printed page.
CORRECTIONS = {'2012-N1': [('強者だけです', '強者だからです')]}
SCHEMA = {'type': 'object', 'additionalProperties': False, 'required': ['passages'], 'properties': {'passages': {
    'type': 'array', 'items': {'type': 'object', 'additionalProperties': False, 'required': ['kind', 'paragraphs'], 'properties': {
        'kind': {'type': 'string', 'enum': ['text', 'notice']}, 'paragraphs': {'type': 'array', 'items': {'type': 'string'}}}}}}}


def fetched(path, url):
    if not path.exists():
        time.sleep(1.5)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=90).read())
    return path


def transcribed(pdf, pages):
    codex = shutil.which('codex')
    if not codex:
        raise SystemExit('The papers need the Codex CLI: install it and run `codex login`.')
    with tempfile.TemporaryDirectory() as temporary:
        # A home of its own, holding only the login: no personal instructions or settings reach the request.
        home, reply, schema = (Path(temporary, name) for name in ('home', 'reply.json', 'schema.json'))
        home.mkdir()
        schema.write_text(json.dumps(SCHEMA), encoding='utf-8')
        login = Path(os.environ.get('CODEX_HOME') or Path.home() / '.codex') / 'auth.json'
        if login.exists():
            shutil.copy(login, home / 'auth.json')
        images, document = [], pymupdf.open(pdf)
        for page in pages or range(1, len(document) + 1):
            images.append(f'{temporary}/{page:02}.png')
            document[page - 1].get_pixmap(dpi=200).save(images[-1])
        subprocess.run([codex, 'exec', '--ephemeral', '--skip-git-repo-check', '--sandbox', 'read-only', '--model', TRANSCRIBER, '-c', f'model_reasoning_effort="{EFFORT}"',
                        '--cd', temporary, '--output-schema', str(schema), '--output-last-message', str(reply), '--image', *images, '--', '-'],
                       input=TRANSCRIPTION, text=True, encoding='utf-8', check=True, capture_output=True,
                       env={**os.environ, 'CODEX_HOME': str(home)}, timeout=900)
        # A refreshed login goes back, or the next one would be signed out.
        if login.exists() and (home / 'auth.json').read_bytes() != login.read_bytes():
            shutil.copy(home / 'auth.json', login)
        return json.loads(unicodedata.normalize('NFC', reply.read_text(encoding='utf-8')))['passages']


def main(folder):
    cache = folder / 'jp' / 'jlpt'
    files = {group: fetched(cache / f'{group}.pdf', url) for group, (_, url, _) in PAPERS.items()}

    def corrected(group, text):
        for wrong, right in CORRECTIONS.get(group, []):
            text = text.replace(wrong, right)
        return text

    def passages(group):
        transcript = cache / f'{group}.json'
        if not transcript.exists():
            transcript.write_text(json.dumps(transcribed(files[group], PAPERS[group][2]), ensure_ascii=False, indent=1), encoding='utf-8')
        return json.loads(corrected(group, transcript.read_text(encoding='utf-8')))
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        found = dict(zip(PAPERS, pool.map(passages, PAPERS)))
    texts = [{'id': f'{group}-{number}', 'level': PAPERS[group][0], 'source': 'jlpt', 'group': group, 'text': '\n'.join(part for part in item['paragraphs'] if not LABEL.fullmatch(part))}
             for group, items in found.items() for number, item in enumerate(items, 1) if item['kind'] == 'text']
    (folder / 'levelled' / 'ja-exams.json').write_text(json.dumps(texts, ensure_ascii=False, indent=1), encoding='utf-8')
    for text in texts:
        print(f"{text['id']}: {len(text['text'])} characters")


if __name__ == '__main__':
    main(Path(sys.argv[1]))
