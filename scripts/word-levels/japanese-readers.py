#!/usr/bin/env python3
"""Collects levelled Japanese readers for ranges.mjs (development only; needs curl and `pip install pymupdf`).

Usage: python scripts/word-levels/japanese-readers.py <download folder>

Writes <folder>/ja.json: [{id, level, source, text}]. The books stay in that folder and are never committed or
packaged: the app holds only percentiles measured on them. Sources, both free to download, about one hour in all:
- NPO Tadoku, https://tadoku.org/japanese/free-books/ (CC BY-NC-ND 4.0). Its own level table gives the JLPT level.
- KC Yomuyomu, Japan Foundation Kansai, https://www.jpf.go.jp/j/kansai/clip/yomyom/ (CC BY-NC 2.1 JP), A1 and A2.
"""
import collections
import json
import re
import subprocess
import sys
import time
from pathlib import Path

import pymupdf

TADOKU = 'https://tadoku.org/japanese/'
# https://tadoku.org/japanese/levels/ names N5 for level 1 (level 0 has the same words and grammar), N4 for level 2,
# N3 for level 3, N3 to N2 for level 4 and N2 to N1 for level 5. The wordless starter books are left out.
TADOKU_LEVELS = {'l0': 'N5', 'l1': 'N5', 'l2': 'N4', 'l3': 'N3', 'l4': 'N2', 'l5': 'N1'}
KC = 'https://www.jpf.go.jp/j/kansai/clip/'
JAPANESE = re.compile(r'[぀-ヿ一-鿿々]')
# Pages about the book rather than of it: reading advice, licence, credits.
FRONT_AND_BACK = re.compile(r'多読の読み方|クリエイティブ・コモンズ|発行日|\d年\d+月\d+日発行|監修[:：]|読む前に')


def fetch(url):
    time.sleep(2)
    return subprocess.run(['curl', '-fsSL', '-m', '180', url], capture_output=True, check=True).stdout


def text_of(path):
    """The running text. Furigana and headings go by their character size; the files keep the reading order."""
    pages = []
    for page in pymupdf.open(path):
        chars = [(char['c'], span['size']) for block in page.get_text('rawdict')['blocks'] for line in block.get('lines', [])
                 for span in line['spans'] for char in span['chars']]
        if chars and not FRONT_AND_BACK.search(re.sub(r'\s', '', ''.join(char for char, _ in chars))):
            pages.append(chars)
    sizes = collections.Counter(round(size) for chars in pages for char, size in chars if JAPANESE.match(char))
    if not sizes:
        return ''
    body = max(size for size, count in sizes.items() if count >= 0.2 * sum(sizes.values()))
    text = [''.join(char for char, size in chars if 0.75 * body <= size <= 1.25 * body and char.strip()) for chars in pages]
    # A font without a character table gives symbols instead of text.
    joined = ''.join(text)
    if len(re.findall(r'[!-/:-@\[-`{-~\ufffc\ufffd]', joined)) > 0.05 * len(joined):
        return ''
    return '\n'.join(re.sub(r'^-?\d{1,2}-?(?=\D)|-?\d{1,2}-?$', '', page) for page in text if page)


def books(folder):
    listing = fetch(TADOKU + 'free-books/').decode()
    for part in listing.split('data-order-level="')[1:]:
        level, found = TADOKU_LEVELS.get(part[:part.index('"')]), re.search(r'/japanese/book/(\d+)/', part)
        if not level or not found:
            continue
        path = folder / f'tadoku-{found[1]}.pdf'
        if not path.exists():
            files = re.findall(r'https://tadoku\.org/japanese/wp-content/uploads/[^"\'&<> ]+\.pdf', fetch(f'{TADOKU}book/{found[1]}/').decode())
            if not files:
                continue
            path.write_bytes(fetch(next((url for url in files if re.search(r'/\w+e-', url)), files[0])))
        yield path, level, 'tadoku'
    page = fetch(KC + 'yomyom/index.html').decode()
    first, second, end = (page.index(f'レベル{name}<') for name in ('A1', 'A2', 'A2/B1'))
    for level, part in (('N5', page[first:second]), ('N4', page[second:end])):
        for name in dict.fromkeys(re.findall(r'yomyom/(\d{3}_\w+?)(?:_bind)?\.pdf', part)):
            path = folder / f'kc-{name}.pdf'
            if not path.exists():
                path.write_bytes(fetch(f'{KC}images/page/yomyom/{name}.pdf'))
            yield path, level, 'kc'


if __name__ == '__main__':
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    found = [{'id': path.stem, 'level': level, 'source': source, 'text': text_of(path)} for path, level, source in books(folder)]
    kept = [item for item in found if len(JAPANESE.findall(item['text'])) >= 60]
    (folder / 'ja.json').write_text(json.dumps(kept, ensure_ascii=False), encoding='utf-8')
    print(len(found), 'books,', len(kept), 'with text:', dict(collections.Counter((item['source'], item['level']) for item in kept)))
