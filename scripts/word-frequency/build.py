"""Builds data/word-frequency/<language>.txt from wordfreq's small lists (development only).

    python3 -m venv /tmp/wf && /tmp/wf/bin/pip install wordfreq==3.1.1
    /tmp/wf/bin/python scripts/word-frequency/build.py [language ...]

Line i (0-based) of each file holds the words whose frequency is -i centibels, separated by single
spaces, so a word's Zipf value is 9 - i / 100 (wordfreq's cB_to_zipf). Empty lines are empty
buckets. The data is CC BY-SA 4.0: see data/word-frequency/README.md.
"""
import pathlib
import sys

from wordfreq import get_frequency_list

LANGUAGES = ['de', 'en', 'es', 'fr', 'ja', 'ru']
OUT = pathlib.Path(__file__).resolve().parents[2] / 'data' / 'word-frequency'


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for language in sys.argv[1:] or LANGUAGES:
        buckets = get_frequency_list(language, 'small')
        for bucket in buckets:
            for word in bucket:
                if not word or any(c.isspace() for c in word):
                    sys.exit(f'{language}: word with whitespace cannot be stored: {word!r}')
        (OUT / f'{language}.txt').write_text('\n'.join(' '.join(bucket) for bucket in buckets) + '\n', encoding='utf-8')
        print(language, sum(len(b) for b in buckets), 'words')


if __name__ == '__main__':
    main()
