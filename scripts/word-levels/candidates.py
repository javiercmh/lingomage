"""Lists the words of a language that a language model then grades (development only; graded/README.md says how).

    /tmp/wl/bin/python scripts/word-levels/candidates.py <download folder> <de|es|fr|ru> <output folder> [--rare]

Needs the packages and the downloaded sources of build.py. Writes in-0.txt, in-1.txt … of about 2,200 words, in random
order; with --rare the less common words, 12 to a line, in files of about 5,300. Words come from wordfreq; the form lists only show which are dictionary words. No published level is used.
"""
import math
import pathlib
import random
import sys

import build

SIZE, RARE_SIZE, RARE_ZIPF = 2200, 5300, 2.8


def candidates(folder, language, rare=False):
    fold = lambda word: build.normalize(word, language).replace('ё', 'е') if language == 'ru' else build.normalize(word, language)
    frequency = {}
    for word, value in build.get_frequency_dict(language, 'best').items():
        frequency[fold(word)] = max(value, frequency.get(fold(word), 0))
    known = {word for word, value in frequency.items() if value >= 10 ** (build.MIN_FORM_ZIPF - 9)}
    forms = build.russian_forms(folder, known) if language == 'ru' else build.lemma_forms(folder / f'forms-{language}.txt', language, known)
    if language == 'fr':
        forms = build.without_stray_verbs(forms)
    inflected = {form for found in forms.values() for form in found} - set(forms)
    zipf = lambda word: math.log10(sum(frequency.get(form, 0) for form in {word, *forms.get(word, ())})) + 9
    wanted = lambda word: len(word) > 2 and RARE_ZIPF <= zipf(word) < build.MIN_LEMMA_ZIPF if rare else zipf(word) >= build.MIN_LEMMA_ZIPF
    return sorted(word for word in known if build.single(word) and word.isalpha() and word not in inflected and wanted(word) and (language != 'ru' or all('а' <= letter <= 'я' for letter in word)))


def main():
    folder, language, output = pathlib.Path(sys.argv[1]), sys.argv[2], pathlib.Path(sys.argv[3])
    rare = '--rare' in sys.argv
    words = candidates(folder, language, rare)
    random.Random(1).shuffle(words)
    parts = math.ceil(len(words) / (RARE_SIZE if rare else SIZE))
    output.mkdir(parents=True, exist_ok=True)
    for part in range(parts):
        (output / f'in-{part}.txt').write_text(('\n'.join(' '.join(sorted(words[part::parts])[at:at + 12]) for at in range(0, len(words[part::parts]), 12)) if rare else '\n'.join(words[part::parts])) + '\n', encoding='utf-8')
    print(f'{language}: {len(words)} words in {parts} files')


if __name__ == '__main__':
    main()
