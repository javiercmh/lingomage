"""Step 2 of the comparison of level measures (step 1: level-measures.mjs). Counts clauses with a parser and reports how
well each measure, and a regression over all of them, tells neighbouring levels apart. Development only.

Needs numpy, spaCy and the models in MODELS, kept outside the repository. Run:
  python -I scripts/evaluation/level-measures.py .reference-texts/level-measures.json

0.5 is a coin toss, 1 is perfect. The regressions are judged on texts they have not seen. Results and limits:
docs/research/level-indicators.md#how-well-the-measures-tell-levels-apart"""
import json
import sys

import numpy as np
import spacy

MODELS = {'es': 'es_core_news_md', 'de': 'de_core_news_md', 'en': 'en_core_web_md', 'ru': 'ru_core_news_md', 'ja': 'ja_core_news_md'}
CEFR, JLPT = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], ['N5', 'N4', 'N3', 'N2', 'N1']
BASIC = ['sentenceWords', 'longSentence', 'subordinate', 'chained', 'variety']
MIN_TEXTS, FOLDS, ROUNDS = 15, 5, 10

ES_RELATIVE = {'quien', 'quienes', 'donde', 'cual', 'cuales', 'cuyo', 'cuya', 'cuyos', 'cuyas'}
ES_LINKS = {'porque', 'cuando', 'si', 'aunque', 'mientras', 'como', 'pues', 'apenas', 'conforme', 'según'}
ES_QUESTIONS = {'qué', 'quién', 'dónde', 'cómo', 'cuándo', 'cuál', 'cuánto', 'cuánta', 'cuántos', 'cuántas', 'adónde'}
ES_FIXED_QUE = {'tener', 'tengo', 'tiene', 'tienes', 'tienen', 'tenemos', 'tenía', 'tuvo', 'hay', 'había'}
RU_QUESTIONS = {'что', 'кто', 'где', 'куда', 'как', 'какой', 'почему'}


def finite(token):
    return 'Fin' in token.morph.get('VerbForm')


def spanish_links(doc, verbs):
    last, links = max((token.i for token in verbs), default=-1), 0
    for token in doc[:max(last, 0)]:
        word, before = token.text.lower(), doc[token.i - 1].text.lower() if token.i else ''
        if word == 'que':
            links += not (before in ('más', 'menos') or before in ES_FIXED_QUE and 'Inf' in doc[token.i + 1].morph.get('VerbForm'))
        elif word == 'como':
            links += token.pos_ == 'SCONJ' and token.dep_ == 'mark' and token.head in verbs
        elif word in ('según', 'conforme', 'pues'):
            links += token.pos_ == 'SCONJ'
        elif word in ES_LINKS or word in ES_RELATIVE:
            links += 1
        elif word in ES_QUESTIONS:
            links += bool(before) and before not in '¿¡,' and not {'¿', '¡'} & set(doc.text)
    return links


def clauses(language, doc):
    """Subordinate clauses and further main clauses of one sentence; None without words."""
    if language == 'ja':
        if all(token.is_punct or token.is_space for token in doc):
            return None
        # て joins actions in a row, so it counts as a further clause and not as a subordinate one.
        te = sum(token.dep_ == 'advcl' and any(child.dep_ == 'mark' and child.text in ('て', 'で') for child in token.children) for token in doc)
        return sum(token.dep_ in ('advcl', 'acl', 'ccomp') for token in doc) - te, te
    if not any(token.is_alpha or token.like_num for token in doc):
        return None
    if language == 'es':
        verbs = [token for token in doc if token.pos_ in ('VERB', 'AUX') and finite(token)]
        count, links = len(verbs), spanish_links(doc, verbs)
    elif language == 'de':
        count = sum(token.tag_ in ('VVFIN', 'VAFIN', 'VMFIN') for token in doc)
        links = sum(token.tag_ in ('KOUS', 'PRELS', 'PRELAT') or token.tag_ in ('PWS', 'PWAV', 'PWAT') and token.i > 0 and doc[token.i - 1].text == ',' for token in doc)
    elif language == 'en':
        tensed = ('VBZ', 'VBP', 'VBD', 'MD')
        count = sum(token.tag_ in tensed for token in doc)
        links = sum(token.dep_ in ('relcl', 'advcl', 'ccomp', 'csubj', 'acl') and not (token.dep_ == 'ccomp' and token.i < token.head.i)
                    and (token.tag_ in tensed or any(child.dep_.startswith('aux') and child.tag_ in tensed for child in token.children)) for token in doc)
    else:
        count = sum(finite(token) for token in doc)
        links = sum(token.pos_ == 'SCONJ' or token.lemma_ == 'который' or token.lemma_ in RU_QUESTIONS and token.i > 0 and doc[token.i - 1].text == ',' for token in doc)
    subordinate = min(links, max(count - 1, 0))
    return subordinate, max(count - 1 - subordinate, 0)


def separation(low, high):
    return float((low[:, None] < high[None]).mean() + (low[:, None] == high[None]).mean() / 2)


def logistic(x, y):
    """Ridge logistic regression with both levels weighing the same."""
    x, weights = np.c_[np.ones(len(x)), x], np.zeros(x.shape[1] + 1)
    balance = np.where(y, .5 / y.mean(), .5 / (1 - y.mean()))
    ridge = np.diag(np.r_[1e-9, np.ones(x.shape[1] - 1)])
    for _ in range(30):
        p = 1 / (1 + np.exp(-x @ weights))
        weights -= np.linalg.solve((x * (balance * p * (1 - p))[:, None]).T @ x + ridge, x.T @ (balance * (p - y)) + ridge @ weights)
    return weights


def linear(x, rank):
    """One set of weights for every step: ridge regression on the level number, every level weighing the same."""
    x, balance = np.c_[np.ones(len(x)), x], np.array([1 / (rank == value).sum() for value in rank])
    return np.linalg.solve((x * balance[:, None]).T @ x + .02 * np.diag(np.r_[0, np.ones(x.shape[1] - 1)]), (x * balance[:, None]).T @ rank)


def report(language, rows):
    names = JLPT if language == 'ja' else CEFR
    rank = np.array([row['rank'] for row in rows])
    levels = [value for value in range(6) if (rank == value).sum() >= MIN_TEXTS]
    kept = np.isin(rank, levels)
    rows, rank = [row for row, keep in zip(rows, kept) if keep], rank[kept]
    x = np.array([[row[name] for name in BASIC] + row['above'][:5] for row in rows], float)
    steps = [step for step in zip(levels, levels[1:]) if step[1] == step[0] + 1]
    shared, own = {step: [] for step in steps}, {step: [] for step in steps}
    for seed in range(ROUNDS):
        random, fold = np.random.RandomState(seed), np.zeros(len(rank), int)
        for value in levels:
            index = np.where(rank == value)[0]
            # Passages of one exam stay together, so that a text is never judged by a model that saw its neighbours.
            groups = [rows[i].get('group', str(i)) for i in index]
            order = np.unique(groups)
            random.shuffle(order)
            part_of = {name: i % FOLDS for i, name in enumerate(order)}
            fold[index] = [part_of[name] for name in groups]
        for part in range(FOLDS):
            train = fold != part
            z = (x - x[train].mean(0)) / (x[train].std(0) + 1e-9)
            full = np.c_[np.ones(len(z)), z]
            overall = full @ linear(z[train], rank[train])
            for low, high in steps:
                pair = train & np.isin(rank, (low, high))
                single = full @ logistic(z[pair], rank[pair] == high)
                for found, score in ((shared, overall), (own, single)):
                    found[low, high].append(separation(score[~train & (rank == low)], score[~train & (rank == high)]))
    for low, high in steps:
        one = {name: separation(x[rank == low, i], x[rank == high, i]) for i, name in enumerate(BASIC)}
        one['hardWords'] = separation(x[rank == low, len(BASIC) + low], x[rank == high, len(BASIC) + low])
        print(f'{language} {names[low]}/{names[high]} ({(rank == low).sum()}, {(rank == high).sum()} texts)', *(f'{name} {value:.2f}' for name, value in one.items()),
              f'| shared weights {np.mean(shared[low, high]):.2f}, own weights {np.mean(own[low, high]):.2f}', flush=True)


if __name__ == '__main__':
    with open(sys.argv[1], encoding='utf-8') as file:
        texts = json.load(file)
    for code, model in MODELS.items():
        nlp, chosen = spacy.load(model), [row for row in texts if row['language'] == code]
        parsed = nlp.pipe(((sentence, row) for row in chosen for sentence in row['narration']), as_tuples=True)
        for document, row in parsed:
            counted = clauses(code, document)
            if counted:
                row.setdefault('counts', []).append(counted)
        for row in chosen:
            row['subordinate'], row['chained'] = np.mean(row.get('counts', [(0, 0)]), axis=0)
        report(code, chosen)
