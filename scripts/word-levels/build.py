"""Builds data/word-levels/ and data/word-forms/ from openly licensed learner word lists (development only).

    python3 -m venv /tmp/wl && /tmp/wl/bin/pip install wordfreq==3.1.1 xlrd==2.0.2 mecab-python3==1.0.12 ipadic==1.0.0
    /tmp/wl/bin/python scripts/word-levels/build.py [download folder] [language ...]

Name languages to rebuild only theirs, so that a source that has moved cannot change the others.

The two folders stay separate because their sources have different licenses; the app joins them while it runs
(js/analysis/word-levels.js). Sources, licenses and file formats: the README in each folder.
"""
import collections
import csv
import json
import math
import os
import pathlib
import re
import sys
import tempfile
import unicodedata
import urllib.request

import ipadic
import MeCab
import xlrd
from wordfreq import get_frequency_dict

ROOT = pathlib.Path(__file__).resolve().parents[2]
GRADED = pathlib.Path(__file__).resolve().parent / 'graded'
CEFRLEX = 'https://cental.uclouvain.be/cefrlex/static/resources/'
CEFRJ = 'https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/d4e45b75b38f27b30dfc5c44d8c571aec7e7092f/'
SOURCES = {
    'en-cefrj.csv': CEFRJ + 'cefrj-vocabulary-profile-1.5.csv',
    'en-octanove.csv': CEFRJ + 'octanove-vocabulary-profile-c1c2-1.0.csv',
    'es.tsv': CEFRLEX + 'es/ELELex.tsv',
    'fr.tsv': CEFRLEX + 'fr/FleLex_TT_Beacco.tsv',
    'ru.xls': 'https://ssharoff.github.io/kelly/ru_m3.xls',
    'ja.json': 'https://raw.githubusercontent.com/Bluskyo/JLPT_Vocabulary/main/data/vocab/results/JLPT_vocab_ALL.json',
    **{f'forms-{language}.txt': f'https://raw.githubusercontent.com/michmech/lemmatization-lists/master/lemmatization-{language}.txt' for language in ['de', 'en', 'es', 'fr']},
    **{f'ru-{name}.csv': f'https://raw.githubusercontent.com/Badestrand/russian-dictionary/master/{name}.csv' for name in ['nouns', 'verbs', 'adjectives']},
}
# A CEFRLex word gets the first level where textbooks use it often enough: a word seen once in an A1 book is not
# an A1 word. Both cut-offs are LingoMage's own (docs/research/level-indicators.md).
MIN_PER_MILLION, MIN_SHARE = 10, 0.15
# Forms rarer than this (Zipf) are left out to keep the files small.
MIN_FORM_ZIPF = 2.5
# An ungraded word keeps its forms when together they reach this Zipf value, the last frequency band in word-levels.js.
MIN_LEMMA_ZIPF = 3.3
# Numbers, pronouns and question words that the source lists tag apart, miss or hold in one form only. Added by
# LingoMage at the first level, because every beginner course opens with them.
BASICS = {
    'de': (
        'null eins ein zwei drei vier fünf sechs sieben acht neun zehn elf zwölf zwanzig hundert ich du '
        'er sie es wir ihr mich dich mir dir ihm ihn ihnen uns euch mein dein sein unser euer wer was wo '
        'wann wie warum woher wohin ja nein'
    ),
    'en': (
        "zero one two three four five six seven eight nine ten eleven twelve twenty hundred i you he she "
        "it we they me him her us them my your his its our their mine yours hers ours theirs who what "
        "where when how why let's yes no okay"
    ),
    'es': (
        'cero uno una un dos tres cuatro cinco seis siete ocho nueve diez once doce veinte cien yo tú él '
        'ella ello nosotros nosotras ellos ellas usted ustedes me te se nos le les mí ti conmigo contigo '
        'mi mis tu tus su sus mío mía míos mías tuyo tuya tuyos tuyas suyo suya suyos suyas nuestro '
        'nuestra nuestros nuestras qué quién quiénes cuándo cuánto cuánta cuántos cuántas dónde cómo '
        'cuál cuáles sí no'
    ),
    'fr': (
        'zéro un une deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize vingt trente '
        'quarante cinquante soixante cent mille week end je tu il elle on nous '
        'vous ils elles me te se lui leur moi toi soi eux y en ça cela ce cet cette ces mon ma mes ton ta tes son sa '
        'ses notre nos votre vos leurs le la les des du au aux de à et ou mais qui que quoi quand où comment '
        'combien pourquoi quel quelle quels quelles oui non si l d j c n s m t qu'
    ),
    'ru': (
        'ноль один одна одно одного одной одному одним одном одну два две двух двум двумя три трех '
        'четыре пять шесть семь восемь девять десять двадцать сто я меня мне мной ты тебя тебе тобой он '
        'его ему им нем она ее ей нее ней оно мы нас нам нами вы вас вам вами они их ими них ним ними '
        'мой моя мое мои моего моей моему моим моих мою твой твоя твое твои твоего твоей твоих твою наш '
        'наша наше наши нашего нашей наших нашу ваш ваша ваше ваши вашего вашей вашему ваших вашу свой '
        'своя свое свои своего своей своему своих свою своим кто кого кому что чего чему чем где когда '
        'как почему куда откуда чей чья чье чьи да нет'
    ),
}


# The stems of a Japanese verb before ます and before て or た, by its last syllable.
GODAN = {'う': 'いっ', 'く': 'きい', 'ぐ': 'ぎい', 'す': 'し', 'つ': 'ちっ', 'ぬ': 'にん', 'ぶ': 'びん', 'む': 'みん', 'る': 'りっ'}
# Everyday spellings that the JLPT list lacks, and greetings of the first lessons that it puts at N3 or N2.
JAPANESE_SPELLINGS = {'友達': ['友だち'], '子供': ['子ども'], '僕': ['ぼく']}
JAPANESE_BASICS = 'おはよう こんにちは こんばんは さようなら おやすみなさい ありがとう すみません'.split()


def normalize(word, language):
    """The same key as normalizeWord in js/analysis/word-frequency.js."""
    word = unicodedata.normalize('NFKC' if language == 'ja' else 'NFC', word.strip()).lower()
    word = word.replace('ß', 'ss').replace('’', "'")
    return word.replace('œ', 'oe') if language == 'fr' else word


def single(word):
    return word and not any(c.isspace() for c in word) and '|' not in word and any(c.isalpha() for c in word)


def cefrlex(path, language):
    rows = [[cell.strip('"') for cell in line.rstrip('\r\n').split('\t')] for line in path.read_text(encoding='utf-8').splitlines()]
    count = sum(name.startswith('level_freq@') or name in ('freq_A1', 'freq_A2', 'freq_B1', 'freq_B2', 'freq_C1', 'freq_C2') for name in rows[0])
    totals = collections.defaultdict(lambda: [0.0] * count)
    for row in rows[1:]:
        if single(row[0]):
            for level in range(count):
                totals[normalize(row[0], language)][level] += float(row[2 + level])
    levels = {}
    for word, values in totals.items():
        level = next((i for i, value in enumerate(values) if value >= MIN_PER_MILLION and value >= MIN_SHARE * max(values)), None)
        if level is not None:
            levels[word] = level
    return levels


def cefrj(paths):
    """The lists' own levels; a word with several, by part of speech or list, keeps the lowest. Spellings stand together (colour/color)."""
    names, levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], {}
    for path in paths:
        with path.open(encoding='utf-8-sig', newline='') as file:
            for row in csv.DictReader(file):
                for spelling in row['headword'].split('/'):
                    word = normalize(spelling, 'en')
                    if single(word):
                        levels[word] = min(names.index(row['CEFR'].strip()), levels.get(word, 9))
    return levels


def model_graded(path, known):
    """LingoMage's own grades (candidates.py, graded/README.md): line i holds the words of level i. Words outside the
    frequency list are left out, so that every word comes from it."""
    return {word: level for level, line in enumerate(path.read_text(encoding='utf-8').splitlines()) for word in line.split() if word in known}


def kelly(path):
    sheet, names, levels = xlrd.open_workbook(str(path)).sheet_by_index(0), ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], {}
    for index in range(1, sheet.nrows):
        lemma, level = [str(value).strip() for value in sheet.row_values(index)[:2]]
        word, level = normalize(lemma, 'ru').replace('ё', 'е'), level.upper()
        if single(word) and level in names:
            levels[word] = min(names.index(level), levels.get(word, 9))
    return levels


def japanese(path, tokens):
    """JLPT levels plus dictionary forms of the frequency list's own units (食べ → 食べる)."""
    levels = {}
    for word, entries in json.loads(path.read_text(encoding='utf-8')).items():
        for entry in entries:
            for form in (word, entry['reading']):
                key = normalize(form, 'ja')
                # A short reading is too often another word: はし is a bridge and chopsticks.
                if single(key) and (form == word or len(key) > 2):
                    levels[key] = min(5 - entry['level'], levels.get(key, 9))
    tagger, forms, known = MeCab.Tagger(ipadic.MECAB_ARGS), {}, set(tokens)
    for token in tokens:
        nodes = [line.split('\t') for line in tagger.parse(token).splitlines() if '\t' in line]
        if len(nodes) != 1:
            continue
        features = nodes[0][1].split(',')
        # Particles, auxiliaries and endings are grammar, not words to look up.
        if features[0] in ('助詞', '助動詞') or (features[0] == '動詞' and features[1] in ('接尾', '非自立')):
            levels.setdefault(token, 0)
        base = normalize(features[6], 'ja') if len(features) > 6 else '*'
        if base != '*' and base != token:
            forms.setdefault(base, set()).add(token)
    for word in levels:
        # MeCab reads many verb stems that stand alone as nouns (歩き, 泣き), so they are built here. Only for verbs
        # written with a kanji: かり can be more than a form of かりる.
        nodes = [line.split('\t')[1].split(',') for line in tagger.parse(word).splitlines() if '\t' in line]
        if len(nodes) != 1 or nodes[0][:2] != ['動詞', '自立'] or nodes[0][6] != word or not any('一' <= c <= '鿿' for c in word):
            continue
        kind, endings = nodes[0][4], GODAN.get(word[-1], '')
        if kind.startswith('五段'):
            # 行く makes 行って, not 行いて.
            stems = [word[:-1] + ending for ending in (endings[0] + 'っ' if '促音便' in kind and word[-1] == 'く' else endings)]
        else:
            stems = [word[:-1]] if kind.startswith('一段') else []
        # 強い is an adjective, not a stem of 強いる.
        forms.setdefault(word, set()).update(stem for stem in stems if len(stem) > 1 and stem in known and '\t形容詞' not in tagger.parse(stem))
    for word, spellings in JAPANESE_SPELLINGS.items():
        forms.setdefault(word, set()).update(spellings)
    for word in JAPANESE_BASICS:
        levels[word] = 0
    return levels, forms


def lemma_forms(path, language, known):
    forms = {}
    for line in path.read_text(encoding='utf-8-sig').splitlines():
        lemma, _, form = line.partition('\t')
        lemma, form = normalize(lemma, language), normalize(form, language)
        if single(lemma) and single(form) and form != lemma and form in known:
            forms.setdefault(lemma, set()).add(form)
    return forms


def without_stray_verbs(forms, graded_verbs):
    """The French list files some unrelated verbs as forms of another (avoir: apprendre, arriver), which would give
    them that word's level. A form that is a verb of its own, ending like an infinitive and either with its own -ant
    form or listed as a verb by FLELex, is dropped and printed for review."""
    verbs = {lemma for lemma, found in forms.items() if lemma.endswith(('er', 'ir', 're')) and any(form.endswith('ant') for form in found)}
    verbs |= {verb for verb in graded_verbs if verb.endswith(('er', 'ir', 're'))}
    stray = {lemma: found & verbs for lemma, found in forms.items() if found & verbs}
    print('dropped:', ' '.join(f'{lemma}>{form}' for lemma, found in sorted(stray.items()) for form in sorted(found)))
    # A lone s or n' is a clipped pronoun, not a form.
    return {lemma: found - stray.get(lemma, set()) - {'s', "n'"} for lemma, found in forms.items()}


def russian_forms(folder, known):
    """OpenRussian's tables. The graded list names one verb of an aspect pair, so each verb also gets its partner's forms."""
    forms, partners = {}, {}
    clean = lambda cell: {word for word in (normalize(part.replace("'", ''), 'ru').replace('ё', 'е') for part in cell.split(',')) if single(word)}
    for name, first in [('nouns', 10), ('verbs', 6), ('adjectives', 6)]:
        for line in (folder / f'ru-{name}.csv').read_text(encoding='utf-8').splitlines()[1:]:
            cells = line.split('\t')
            for lemma in clean(cells[0]):
                forms.setdefault(lemma, set()).update(form for cell in cells[first:] for form in clean(cell) if form in known)
                if name == 'verbs':
                    partners.setdefault(lemma, set()).update(clean(cells[5]))
    single_forms = {lemma: set(found) for lemma, found in forms.items()}
    for lemma, found in partners.items():
        for partner in found:
            forms[lemma] |= single_forms.get(partner, set()) | ({partner} & known)
    return {lemma: found - {lemma} for lemma, found in forms.items()}


def write(folder, language, lines):
    file = ROOT / 'data' / folder / f'{language}.txt'
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print(f'{file.relative_to(ROOT)}: {file.stat().st_size // 1024} KB')


def main():
    folder = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp())
    folder.mkdir(parents=True, exist_ok=True)
    languages = sys.argv[2:] or ['de', 'en', 'es', 'fr', 'ru', 'ja']
    for name, url in SOURCES.items():
        if any(re.search(rf'\b{language}\b', name) for language in languages) and not (folder / name).exists():
            print('downloading', url)
            urllib.request.urlretrieve(url, folder / name)
    for language in languages:
        frequency = get_frequency_dict(language, 'small' if language == 'ja' else 'best')
        if language == 'fr':
            # cœur and coeur are one word, as in js/analysis/word-frequency.js.
            merged = {}
            for word, value in frequency.items():
                key = normalize(word, language)
                merged[key] = max(value, merged.get(key, 0))
            frequency = merged
        known = {normalize(word, language).replace('ё', 'е') if language == 'ru' else normalize(word, language) for word, value in frequency.items() if value >= 10 ** (MIN_FORM_ZIPF - 9)}
        if language == 'ja':
            levels, forms = japanese(folder / 'ja.json', sorted(known))
        else:
            if language == 'ru':
                levels = kelly(folder / 'ru.xls')
            elif language == 'en':
                levels = cefrj([folder / 'en-cefrj.csv', folder / 'en-octanove.csv'])
            elif language == 'de':
                levels = model_graded(GRADED / 'de.txt', known)
            else:
                levels = cefrlex(folder / f'{language}.tsv', language)
            forms = russian_forms(folder, known) if language == 'ru' else lemma_forms(folder / f'forms-{language}.txt', language, known)
            if language == 'fr':
                rows = [line.split('\t') for line in (folder / 'fr.tsv').read_text(encoding='utf-8').splitlines()]
                forms = without_stray_verbs(forms, {normalize(row[0], 'fr') for row in rows if row[1] == 'VER'})
        levels.update({normalize(word, language): 0 for word in BASICS.get(language, '').split()})
        write('word-levels', language, [' '.join(sorted(word for word, value in levels.items() if value == level)) for level in range(max(levels.values()) + 1)])
        lines = []
        for lemma in sorted(forms):
            together = sum(frequency.get(form, 0) for form in {lemma, *forms[lemma]})
            if forms[lemma] and (lemma in levels or together and math.log10(together) + 9 >= MIN_LEMMA_ZIPF):
                stem = os.path.commonprefix([lemma, *forms[lemma]])
                lines.append(f'{stem}|' + ' '.join([lemma[len(stem):], *sorted(form[len(stem):] for form in forms[lemma])]))
        write('word-forms', language, lines)


if __name__ == '__main__':
    main()
