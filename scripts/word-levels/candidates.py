"""Lists the words of a language that a language model then grades (development only; graded/README.md says how).

    /tmp/wl/bin/python scripts/word-levels/candidates.py <download folder> <de|es|fr|ru> <output folder>

Needs the packages and the downloaded sources of build.py. Writes in-0.txt, in-1.txt … of about 2,200 words, in random
order. Words come from wordfreq; the form lists only show which are dictionary words. No published level is used.
"""
import math
import pathlib
import random
import sys

import build

SIZE = 2200


def candidates(folder, language):
    fold = lambda word: build.normalize(word, language).replace('ё', 'е') if language == 'ru' else build.normalize(word, language)
    frequency = {}
    for word, value in build.get_frequency_dict(language, 'best').items():
        frequency[fold(word)] = max(value, frequency.get(fold(word), 0))
    known = {word for word, value in frequency.items() if value >= 10 ** (build.MIN_FORM_ZIPF - 9)}
    forms = build.russian_forms(folder, known) if language == 'ru' else build.lemma_forms(folder / f'forms-{language}.txt', language, known)
    if language == 'fr':
        forms = build.without_stray_verbs(forms, set())
    inflected = {form for found in forms.values() for form in found} - set(forms)
    common = lambda word: math.log10(sum(frequency.get(form, 0) for form in {word, *forms.get(word, ())})) + 9 >= build.MIN_LEMMA_ZIPF
    return sorted(word for word in known if build.single(word) and word.isalpha() and word not in inflected and common(word) and (language != 'ru' or all('а' <= letter <= 'я' for letter in word)))


def main():
    folder, language, output = pathlib.Path(sys.argv[1]), sys.argv[2], pathlib.Path(sys.argv[3])
    words = candidates(folder, language)
    random.Random(1).shuffle(words)
    parts = math.ceil(len(words) / SIZE)
    output.mkdir(parents=True, exist_ok=True)
    for part in range(parts):
        (output / f'in-{part}.txt').write_text('\n'.join(words[part::parts]) + '\n', encoding='utf-8')
    print(f'{language}: {len(words)} words in {parts} files')


if __name__ == '__main__':
    main()
