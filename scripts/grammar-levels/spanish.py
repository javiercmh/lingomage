"""Checks the levels that curricula give to Spanish structures against published texts of each level (development only).

    python3 -m venv /tmp/gl && /tmp/gl/bin/pip install spacy && /tmp/gl/bin/python -m spacy download es_core_news_md
    node scripts/grammar-levels/export.mjs es /tmp/es.json
    /tmp/gl/bin/python scripts/grammar-levels/spanish.py /tmp/es.json [--samples 12]

A structure is compared with its listed level in each group of sources:
  early    the level below already uses it at least EARLY times as often as the listed level and above
  late     the listed level uses it less than LATE times as often as the levels above
  rare     under RARE uses per 1,000 words everywhere, so nothing can be said
  few      fewer than FEW uses in the group, so nothing can be said
The limits were set before the first run, except FEW, added after it because two or three uses gave a verdict. Frequency in published texts shows what learners are given to read, not what
they understand. Method, results and limits: docs/research/grammar-by-level.md.
"""
import argparse
import collections
import json
import random
import re

import spacy

LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
EARLY, LATE, RARE, FEW = 0.5, 0.25, 0.2, 20
GROUPS = {'exams': ('cervantes-exams',), 'websites': ('kwiziq-es', 'hablacultura')}
# Level in the Plan Curricular (Instituto Cervantes).
STRUCTURES = {
    'preterite': 'A2', 'imperfect': 'A2', 'present perfect': 'A2', 'ir a + infinitive': 'A2', 'estar + gerund': 'A2',
    'se lo': 'A2', 'future': 'B1', 'conditional': 'B1', 'pluperfect': 'B1', 'present subjunctive': 'B1',
    'para que': 'B1', 'aunque': 'B1', 'me lo, te lo': 'B1', 'imperfect subjunctive': 'B2',
    'compound subjunctive': 'B2', 'conditional perfect': 'B2', 'future perfect': 'B2', 'si + past subjunctive': 'B2',
    'preposition + el que': 'B2', 'ya que, puesto que': 'B2', 'en cuanto, una vez que': 'B2', 'future subjunctive': 'C2',
}
PRONOUNS, OBJECTS = {'me', 'te', 'nos', 'os'}, {'lo', 'la', 'los', 'las'}
# Endings that correct the tagger: *mostráramos* is no conditional, *póngase* no past subjunctive, *acuerdas* no future
# and *ayudo* no preterite.
NOT_PRETERITE = re.compile(r'(?<!hiz)(?<!dij)(?<!pus)(?<!vin)(?<!uv)(?<!pud)(?<!quis)(?<!sup)(?<!hub)(?<!traj)(?<!duj)(?<!cup)(?<!di)(?<!vi)(?<!ri)o$|[áé]is$')
FUTURE = re.compile(r'r(é|ás|á|emos|éis|án)$')
CONDITIONAL = re.compile(r'r[íi]a(s|mos|is|n)?$')
PAST_SUBJUNCTIVE = re.compile(r'(ra|ras|ran|r[ae]is|ramos|semos|seis)$|^[^áéíóú]*[aeo](se|ses|sen)$')
FUTURE_SUBJUNCTIVE = {'hubiere', 'fuere', 'hubieren', 'fueren', 'tuviere', 'hiciere', 'pudiere'}


def has(token, **features):
    return all(value in token.morph.get(name) for name, value in features.items())


def conditional(text, lemma):
    """*Abría* and *quería* are imperfect; the conditional is *abriría* and *querría*."""
    return CONDITIONAL.search(text) and not (lemma.endswith('rir') and 'rirí' not in text) and not (lemma == 'querer' and 'rr' not in text)


def participle(token):
    """The participle a form of haber belongs to, past adverbs and pronouns."""
    for step in range(1, 4):
        if token.i + step >= len(token.doc):
            return None
        other = token.nbor(step)
        if has(other, VerbForm='Part') or step == 1 and other.text.lower().endswith(('ado', 'ido', 'ído')):
            return other
        if other.pos_ not in {'ADV', 'PRON'}:
            return None
    return None


def found(doc):
    """Yields (structure, token) for each use."""
    for token in doc:
        text, lemma = token.text.lower(), token.lemma_.lower()
        after = [doc[token.i + step].text.lower() if token.i + step < len(doc) else '' for step in (1, 2)]
        finite = token.pos_ in {'VERB', 'AUX'} and has(token, VerbForm='Fin')
        compound = lemma == 'haber' and finite and participle(token)
        subjunctive = finite and has(token, Mood='Sub')
        if compound:
            if subjunctive:
                yield 'compound subjunctive', token
            elif has(token, Mood='Cnd'):
                yield 'conditional perfect', token
            elif has(token, Tense='Pres'):
                yield 'present perfect', token
            elif has(token, Tense='Imp'):
                yield 'pluperfect', token
            elif has(token, Tense='Fut'):
                yield 'future perfect', token
        elif text in FUTURE_SUBJUNCTIVE:
            yield 'future subjunctive', token
        elif subjunctive:
            if not (has(token, Tense='Imp') or has(token, Tense='Past')):
                yield 'present subjunctive', token
            elif PAST_SUBJUNCTIVE.search(text):
                yield 'imperfect subjunctive', token
        elif finite and has(token, Mood='Cnd'):
            if conditional(text, lemma):
                yield 'conditional', token
            elif PAST_SUBJUNCTIVE.search(text):
                yield 'imperfect subjunctive', token
        elif finite and has(token, Mood='Ind'):
            for tense, name in (('Past', 'preterite'), ('Imp', 'imperfect'), ('Fut', 'future')):
                if has(token, Tense=tense) and (FUTURE.search(text) if tense == 'Fut' else tense != 'Past' or not NOT_PRETERITE.search(text)):
                    yield name, token
        if lemma == 'ir' and finite and after[0] == 'a' and token.i + 2 < len(doc) and has(doc[token.i + 2], VerbForm='Inf'):
            yield 'ir a + infinitive', token
        if lemma == 'estar' and finite and token.i + 1 < len(doc) and has(doc[token.i + 1], VerbForm='Ger'):
            yield 'estar + gerund', token
        if after[0] in OBJECTS and token.i + 2 < len(doc) and doc[token.i + 2].pos_ in {'VERB', 'AUX'}:
            if text == 'se':
                yield 'se lo', token
            elif text in PRONOUNS:
                yield 'me lo, te lo', token
        elif has(token, VerbForm='Inf') or has(token, VerbForm='Ger') or has(token, Mood='Imp'):
            if text.endswith(tuple('se' + item for item in OBJECTS)):
                yield 'se lo', token
            elif text.endswith(tuple(first + item for first in PRONOUNS for item in OBJECTS)):
                yield 'me lo, te lo', token
        if text == 'para' and after[0] == 'que':
            yield 'para que', token
        if text == 'aunque':
            yield 'aunque', token
        if (text, after[0]) in {('ya', 'que'), ('puesto', 'que')}:
            yield 'ya que, puesto que', token
        if (text, *after[:1]) == ('en', 'cuanto') and after[1] not in {'a', 'al', 'tal'} or (text, *after) == ('una', 'vez', 'que'):
            yield 'en cuanto, una vez que', token
        if token.pos_ == 'ADP' and after[0] in {'el', 'la', 'los', 'las'} and after[1] == 'que':
            yield 'preposition + el que', token
        if text == 'si' and token.pos_ == 'SCONJ' and not (token.i and doc[token.i - 1].text.lower() == 'como'):
            for other in doc[token.i + 1:token.i + 9]:
                if other.is_punct:
                    break
                if other.pos_ in {'VERB', 'AUX'} and has(other, VerbForm='Fin'):
                    if has(other, Mood='Sub') and not has(other, Tense='Pres'):
                        yield 'si + past subjunctive', token
                    break


def verdict(rates, listed, total):
    if total < FEW:
        return 'few'
    level = LEVELS.index(listed)
    known = [rate for rate in rates if rate is not None]
    if not known or max(known) < RARE:
        return 'rare'
    reached = [rate for rate in rates[level:] if rate is not None]
    above = [rate for rate in rates[level + 1:] if rate is not None]
    below = rates[level - 1] if level else None
    if below is not None and reached and below >= EARLY * sum(reached) / len(reached):
        return 'early'
    if above and rates[level] is not None and rates[level] < LATE * sum(above) / len(above):
        return 'late'
    return 'fits'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('texts')
    parser.add_argument('--samples', type=int, default=0, help='print this many random uses per structure to judge by hand')
    options = parser.parse_args()
    texts = json.load(open(options.texts, encoding='utf-8'))
    model = spacy.load('es_core_news_md', exclude=['ner', 'parser'])
    uses, words, count, samples = collections.Counter(), collections.Counter(), collections.Counter(), collections.defaultdict(list)
    for text, doc in zip(texts, model.pipe((text['text'] for text in texts), batch_size=64)):
        for group, sources in GROUPS.items():
            if text['source'] in sources:
                key = group, text['rank']
                words[key] += sum(token.is_alpha for token in doc)
                count[key] += 1
                for name, token in found(doc):
                    uses[(*key, name)] += 1
                    samples[name].append((LEVELS[text['rank']], doc[max(0, token.i - 6):token.i + 7].text.replace('\n', ' '), token.text))
    for group in GROUPS:
        print(f'\n{group}: uses per 1,000 words')
        print(f"{'':28}{'listed':8}" + ''.join(f'{level:>8}' for level in LEVELS) + '  verdict')
        print(f"{'texts':36}" + ''.join(f'{count[group, rank]:8}' for rank in range(6)))
        print(f"{'words':36}" + ''.join(f'{words[group, rank]:8}' for rank in range(6)))
        for name, listed in STRUCTURES.items():
            rates = [1000 * uses[group, rank, name] / words[group, rank] if words[group, rank] else None for rank in range(6)]
            print(f'{name:28}{listed:8}' + ''.join('       -' if rate is None else f'{rate:8.2f}' for rate in rates) + f'  {verdict(rates, listed, sum(uses[group, rank, name] for rank in range(6)))}')
    chooser = random.Random(1)
    for name in STRUCTURES if options.samples else ():
        print(f'\n## {name}: {len(samples[name])}')
        for level, context, token in chooser.sample(samples[name], min(options.samples, len(samples[name]))):
            print(f'{level} [{token}] {context}')


main()
