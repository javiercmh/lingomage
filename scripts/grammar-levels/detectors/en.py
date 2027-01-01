"""English detectors for scripts/grammar-levels/topics.py: DETECTORS[id](doc) yields one token index per use.

They read spaCy's en_core_web_md tags, lemmas and dependencies. Where the parser is unreliable (verb groups,
inversion, relative clauses) they look at word order and closed-class words instead. A clause means here a stretch
of tokens without punctuation or a clause-opening word.
"""
import re

DETECTORS = {}


def topic(name):
    def add(function):
        DETECTORS[name] = function
        return function
    return add


def per_token(name, test):
    """A topic found token by token."""
    DETECTORS[name] = lambda doc: (t.i for t in doc if test(t))


def words(text):
    return set(text.split())


# ---- tokens

def w(t):
    """The lower-case form with a straight apostrophe; '' outside the text."""
    return t.lower_.replace('’', "'") if t is not None else ''


def at(doc, i):
    return doc[i] if 0 <= i < len(doc) else None


def nx(t, step=1):
    return at(t.doc, t.i + step) if t is not None else None


def tag(t):
    return t.tag_ if t is not None else ''


def pos(t):
    return t.pos_ if t is not None else ''


def dep(t):
    return t.dep_ if t is not None else ''


def lemma(t):
    if t is None:
        return ''
    text = w(t)
    if text in BE:
        return 'be'
    if text == "'s" and t.pos_ == 'AUX':
        return 'have' if tag(skip(t)) == 'VBN' and t.dep_ != 'auxpass' else 'be'
    return {"'ve": 'have', "'ll": 'will', 'wo': 'will', 'ca': 'can', 'sha': 'shall', "'d": 'would', "n't": 'not'}.get(text, t.lemma_.lower())


BE = words("am is are was were be been being 'm 're")
NOT = words("not n't never")
SKIPPED = words("not n't never ever just already yet still also even really actually probably certainly definitely soon always "
                "only all both now then simply finally nearly almost long recently")
SUBJECT_WORDS = words('i you he she it we they there')
NEGATIVE = words("not n't")


def skip(t, subject=False):
    """The next token after adverbs and negation (and, in questions, after a short subject)."""
    u = nx(t)
    for _ in range(5):
        if u is None:
            return None
        if w(u) in SKIPPED or u.pos_ == 'ADV' and u.dep_ in {'advmod', 'neg'} and u.tag_ == 'RB':
            u = nx(u)
        elif subject and (u.pos_ in {'PRON', 'DET', 'PROPN', 'NOUN', 'ADJ'} or u.dep_ in {'poss', 'compound'} or w(u) == "'s" and u.tag_ == 'POS'):
            u = nx(u)
        else:
            return u
    return u


def clause_start(t):
    """True at the start of a sentence or after punctuation or a joining word."""
    p = nx(t, -1)
    return p is None or t.is_sent_start or p.is_punct or p.is_space or w(p) in {'and', 'but', 'so', 'or'}


def sentence_start(t):
    p = nx(t, -1)
    return p is None or p.is_space or p.text in '.!?:;"“”\'‘’-–—…' and p.tag_ != 'POS' or p.text in {'...', '--'}


def question(t):
    """True when the sentence that goes on from t ends with a question mark."""
    for u in t.doc[t.i:t.i + 60]:
        if u.text in {'.', '!', ';'} or u.is_space and '\n' in u.text:
            return False
        if u.text == '?':
            return True
    return False


def before(t, limit=30):
    """The tokens before t back to the start of its sentence, nearest first."""
    for i in range(t.i - 1, max(t.i - limit, 0) - 1, -1):
        u = t.doc[i]
        if u.text in {'.', '!', '?'} or u.is_space and '\n' in u.text:
            return
        yield u


def after(t, limit=30):
    for u in t.doc[t.i + 1:t.i + 1 + limit]:
        if u.text in {'.', '!', '?'} or u.is_space and '\n' in u.text:
            return
        yield u


def kids(t, *deps):
    return [c for c in t.children if c.dep_ in deps]


def subject(verb):
    found = kids(verb, 'nsubj', 'nsubjpass', 'expl', 'csubj', 'csubjpass')
    if not found and verb.dep_ == 'conj':
        return subject(verb.head)
    if not found and verb.dep_ in {'aux', 'auxpass'}:
        return subject(verb.head)
    return found[0] if found else None


def main_verb(aux):
    """The verb an auxiliary or modal belongs to, by word order: the next verb past adverbs and a short subject."""
    u = skip(aux)
    if pos(u) in {'VERB', 'AUX'}:
        return u
    return skip(aux, subject=True)


def modal(t, *lemmas):
    return t.tag_ in {'MD', 'VB', 'VBP', 'VBD', 'VBN', 'NN'} and t.pos_ == 'AUX' and lemma(t) in lemmas


def base_after(t, subject_allowed=False):
    u = main_verb(t) if subject_allowed or question(t) else skip(t)
    return u if tag(u) in {'VB', 'VBP'} else None


def participle(have):
    """The past participle a form of have belongs to."""
    if lemma(have) != 'have' and w(have) not in {"'s", "'d", 'of'} or have.tag_ == 'MD':
        return None
    u = skip(have)
    if tag(u) == 'VBN' or w(u) in {'been', 'got', 'had'} and tag(u) in {'VBN', 'VBD'}:
        return u
    if question(have) or have.i and w(nx(have, -1)) in {'never', 'nor', 'had'}:
        u = skip(have, subject=True)
        if tag(u) == 'VBN':
            return u
    if have.dep_ == 'aux' and have.head.tag_ == 'VBN' and 0 < have.head.i - have.i <= 5:
        return have.head
    if tag(u) == 'VBD' and have.pos_ == 'AUX' and w(have) in {'have', 'has', 'had'}:
        return u
    return None


def perfects(doc):
    """(form of have, participle, 'pres' | 'past' | 'nonfinite')."""
    for t in doc:
        p = participle(t)
        if p is None:
            continue
        form = w(t)
        if tag(nx(t, -1)) == 'MD' or tag(nx(t, -2)) == 'MD' and w(nx(t, -1)) in NOT | {'also', 'all'} or form in {'having', 'of'}:
            tense = 'nonfinite'
        elif w(nx(t, -1)) == 'to':
            tense = 'nonfinite'
        elif form in {'have', 'has', "'ve", "'s"}:
            tense = 'pres'
        elif form in {'had', "'d"}:
            tense = 'past'
        else:
            continue
        yield t, p, tense


def progressive(doc):
    """(form of be, -ing verb) in one verb group."""
    for t in doc:
        if lemma(t) != 'be' or t.pos_ not in {'AUX', 'VERB'}:
            continue
        u = skip(t)
        if tag(u) != 'VBG' and (question(t) or w(nx(t, -1)) in {'where', 'what', 'why', 'how'}):
            u = skip(t, subject=True)
        if tag(u) == 'VBG' and not (u.dep_ in {'amod', 'compound', 'pcomp', 'csubj'}) and (u.dep_ != 'acl' or u.head == t):
            yield t, u


def passive(doc):
    """(form of be, participle)."""
    for t in doc:
        if t.tag_ == 'VBN':
            for aux in kids(t, 'auxpass'):
                if lemma(aux) == 'be':
                    yield aux, t


# ---- A1

per_token('a1-be-present', lambda t: w(t) in {'am', "'m", 'is', 'are', "'re", "'s"} and lemma(t) == 'be' and t.dep_ not in {'aux', 'auxpass'} and tag(skip(t)) not in {'VBG', 'VBN'}
          and not (w(t) == 'am' and (nx(t, -1) is not None and nx(t, -1).like_num)))


def present_statement(t):
    """A lexical or main verb in the present simple, affirmative, with a subject."""
    if t.tag_ not in {'VBP', 'VBZ'} or lemma(t) == 'be' or w(t) == "'s" or t.dep_ in {'aux', 'auxpass'} or subject(t) is None:
        return False
    if kids(t, 'neg') or any(c.tag_ == 'MD' or lemma(c) == 'do' for c in kids(t, 'aux')):
        return False
    return not question(t) or subject(t).i < t.i and any(u.text == ',' for u in after(t))


per_token('a1-present-simple', present_statement)


per_token('a1-present-simple-negative', lambda t: w(t) in {'do', 'does'} and w(nx(t)) in NEGATIVE and t.dep_ == 'aux' and not question(t)
          and tag(t.head) in {'VB', 'VBP'} and subject(t.head) is not None)


def do_question(t, forms):
    if w(t) not in forms or t.pos_ != 'AUX' or t.dep_ not in {'aux', 'ROOT'} or not question(t):
        return False
    u = nx(t)
    if w(u) in NEGATIVE:
        u = nx(u)
    return pos(u) in {'PRON', 'DET', 'PROPN', 'NOUN'} and (clause_start(t) or tag(nx(t, -1)) in {'WP', 'WRB', 'WDT', 'RB', 'JJ', 'NN', 'NNS', 'UH', 'IN'})


per_token('a1-present-simple-questions', lambda t: do_question(t, {'do', 'does'}))


def wh_question(t):
    if w(t) not in {'what', 'who', 'where', 'when', 'how'} or not question(t):
        return False
    if not (sentence_start(t) or w(nx(t, -1)) in {'and', 'but', 'so', ','}):
        return False
    return any(pos(u) in {'AUX', 'VERB'} for u in after(t, 5))


per_token('a1-wh-questions', wh_question)

FUTURE_TIME = re.compile(r"\b(tomorrow|tonight|next (week|month|year|weekend|summer|winter|spring|autumn|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|this (evening|weekend|afternoon|summer)|on (monday|tuesday|wednesday|thursday|friday|saturday|sunday)|later|soon|in (a|an|one|two|three|a few) (minute|hour|day|week|month|year)s?)\b", re.I)


def sentence_text(t):
    return t.doc[t.i - len(list(before(t, 40))):t.i + 1 + len(list(after(t, 40)))].text


def present_continuous(doc, future):
    for be, ing in progressive(doc):
        if w(be) not in {'am', "'m", 'is', 'are', "'re", "'s"} or lemma(ing) == 'go' and w(skip(ing)) == 'to' and tag(skip(skip(ing))) == 'VB':
            continue
        if bool(FUTURE_TIME.search(sentence_text(ing))) == future:
            yield ing.i


DETECTORS['a1-present-continuous'] = lambda doc: present_continuous(doc, False)
DETECTORS['a2-present-continuous-future'] = lambda doc: present_continuous(doc, True)

per_token('a1-past-be', lambda t: w(t) in {'was', 'were'} and t.dep_ not in {'aux', 'auxpass'} and tag(skip(t)) not in {'VBG', 'VBN'}
          and w(nx(t, -1)) not in {'if', 'wish'} and w(nx(t, -2)) not in {'if', 'wish'})
per_token('a1-past-simple', lambda t: t.tag_ == 'VBD' and lemma(t) != 'be' and t.dep_ not in {'aux', 'auxpass'} and not kids(t, 'neg')
          and not any(lemma(c) in {'do', 'have'} for c in kids(t, 'aux')) and not question(t) and w(t) not in {'could', 'would', 'should', 'might'}
          and not any(w(u) in {'if', 'wish'} for u in list(before(t, 4))))


def imperative(t):
    if t.tag_ not in {'VB', 'VBP'} or w(t) in {'let', 'thank', 'thanks'} or subject(t) is not None or t.dep_ in {'aux', 'auxpass', 'xcomp', 'pcomp', 'conj', 'compound'}:
        return False
    if kids(t, 'nsubj', 'nsubjpass'):
        return False
    p = nx(t, -1)
    if w(p) == '-' and not p.nbor(-1).whitespace_ or w(nx(t)) == 'up' and w(nx(t, 3)) == 'ago' or tag(nx(t)) == 'CC' and tag(nx(t, 2)) == 'NN' and w(t) == 'hit':
        return False
    if w(p) in {'please', 'just', 'always', 'never', 'then', 'so', 'now', 'and', 'but'}:
        p = nx(p, -1)
    if w(p) == "n't" or w(p) == 'not':
        if w(nx(p, -1)) != 'do':
            return False
        p = nx(p, -2)
    elif w(p) == 'do':
        p = nx(p, -1)
    if question(t):
        return False
    return p is None or p.is_space or p.text in {'.', '!', '?', ':', ';', ',', '"', '“', '-', '–', '•', '*', ')'} and (p.text != ',' or w(nx(t, -2)) in {'please', 'so', 'now'} or sentence_start(nx(p, -2) or p))


per_token('a1-imperative', imperative)


def can_request(t):
    """Can or could asking for something or permission: a question opened by the modal with I, you or we."""
    return w(t) in {'can', 'could'} and t.tag_ == 'MD' and question(t) and w(nx(t)) in {'i', 'you', 'we'} and w(nx(t, 2)) not in {'?', 'see'}


per_token('a1-can-could-requests', can_request)
per_token('a1-can-ability', lambda t: t.tag_ == 'MD' and w(t) in {'can', 'ca'} and not can_request(t) and base_after(t) is not None and w(base_after(t)) != 'be')

per_token('a1-there-is-are', lambda t: w(t) == 'there' and t.dep_ == 'expl' and (
    w(nx(t)) in {'is', 'are', "'s", "'re"} or w(nx(t, -1)) in {'is', 'are'} or w(nx(t, -2)) in {'is', 'are'} and w(nx(t, -1)) in NEGATIVE))


def have_got(t):
    """Have got, or have with a person or thing possessed."""
    if w(t) == 'got':
        return w(nx(t, -1)) in {'have', 'has', "'ve", "'s"} | NEGATIVE and w(nx(t)) not in {'to', 'a lot'} and pos(skip(t)) in {'DET', 'NOUN', 'NUM', 'ADJ', 'PRON', 'PROPN'}
    if lemma(t) != 'have' or t.pos_ != 'VERB':
        return False
    possessed = kids(t, 'dobj')
    return bool(possessed) and possessed[0].lemma_.lower() in POSSESSABLE


POSSESSABLE = words('''brother sister mother father mum mom dad parent son daughter child kid baby family wife husband friend cousin uncle aunt
grandmother grandfather grandparent boyfriend girlfriend pet dog cat car bike bicycle house flat apartment home room garden job computer phone
television tv book camera money hair eye nose face bag ticket pen key table bed boat horse farm shop office leg arm tail wing''')
per_token('a1-have-got', have_got)

per_token('a1-subject-object-pronouns', lambda t: t.pos_ == 'PRON' and w(t) in {'i', 'me', 'he', 'him', 'she', 'we', 'us', 'they', 'them', 'her'} and t.tag_ != 'PRP$')
per_token('a1-possessive-determiners', lambda t: t.tag_ == 'PRP$' and w(t) in {'my', 'your', 'his', 'her', 'its', 'our', 'their'} and t.head.i > t.i)
per_token('a1-possessive-s', lambda t: t.tag_ == 'POS' and w(nx(t)) not in {'a', 'an', 'the', 'really', 'not', 'very', 'so', 'just'} and t.head.pos_ in {'PROPN', 'NOUN'} and (
    t.head.pos_ == 'PROPN' and t.head.ent_type_ in {'PERSON', ''} or t.head.lemma_.lower() in POSSESSABLE | words('man woman boy girl teacher doctor king queen people person')))
per_token('a1-possessive-pronouns', lambda t: w(t) in {'mine', 'yours', 'hers', 'ours', 'theirs'} and t.pos_ == 'PRON'
          or w(t) == 'his' and (nx(t) is None or nx(t).is_punct))
per_token('a1-demonstratives', lambda t: w(t) in {'this', 'these', 'those'} and t.tag_ in {'DT', 'PDT'} or w(t) == 'that' and t.tag_ == 'DT' and t.pos_ in {'DET', 'PRON'})
per_token('a1-articles', lambda t: w(t) in {'a', 'an', 'the'} and t.tag_ == 'DT')
per_token('a1-plurals', lambda t: t.tag_ in {'NNS', 'NNPS'} and t.is_alpha and w(t) not in {'cm', 'km', 'kg', 'mm'})


def amount(t):
    if w(t) in {'some', 'any'}:
        return t.dep_ in {'det', 'nsubj', 'dobj', 'pobj', 'advmod'} and t.pos_ in {'DET', 'PRON'}
    return w(t) in {'much', 'many'} and w(nx(t)) not in {'less', 'more', 'better'} and (pos(t.head) in {'NOUN', 'PROPN'} or t.pos_ == 'PRON' or w(nx(t, -1)) == 'how' or w(nx(t)) == 'of')


per_token('a1-some-any-much-many', amount)
per_token('a1-adjectives', lambda t: t.tag_ == 'JJ' and t.is_alpha and (t.dep_ == 'amod' and t.head.i > t.i or t.dep_ == 'acomp' and lemma(t.head) == 'be')
          and w(t) not in {'much', 'many', 'other', 'few', 'more', 'such', 'same'})
per_token('a1-very', lambda t: w(t) == 'very' and t.pos_ == 'ADV')
per_token('a1-frequency-adverbs', lambda t: w(t) in {'always', 'usually', 'often', 'sometimes', 'never'} and t.pos_ == 'ADV')
PLACE = words('in on at under behind beside near below above opposite between')


def place_preposition(t):
    if t.dep_ != 'prep':
        return False
    if w(t) == 'next':
        return w(nx(t)) == 'to'
    if w(t) not in PLACE:
        return False
    objects = kids(t, 'pobj')
    return bool(objects) and (w(t) in {'under', 'behind', 'beside', 'opposite'} or objects[0].ent_type_ in {'GPE', 'LOC', 'FAC'} or objects[0].lemma_.lower() in PLACES)


PLACES = words('''room house home flat apartment kitchen bedroom bathroom garden yard street road corner city town village country park school
office shop store market station airport hospital church library museum restaurant cafe hotel beach sea river lake mountain hill forest wood
field farm building floor wall table desk chair bed box bag pocket car bus train boat plane door window tree shelf cupboard fridge sofa
ground side front back middle centre center top bottom left right world island area place cinema theatre bank university college classroom''')
per_token('a1-place-prepositions', place_preposition)
TIMES = words('''monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october
november december morning afternoon evening night noon midnight weekend spring summer autumn fall winter century year month week day o'clock
birthday christmas easter holiday moment time age beginning end''')


def time_preposition(t):
    if w(t) not in {'at', 'on', 'in'} or t.dep_ != 'prep':
        return False
    return any(o.lemma_.lower() in TIMES or o.ent_type_ in {'DATE', 'TIME'} and (o.like_num or w(o) in TIMES) for o in kids(t, 'pobj'))


per_token('a1-time-prepositions', time_preposition)
per_token('a1-and-but-or', lambda t: w(t) in {'and', 'but', 'or'} and t.tag_ == 'CC')
per_token('a1-because', lambda t: w(t) == 'because' and w(nx(t)) != 'of' and not sentence_start(t))
per_token('a1-id-like', lambda t: w(t) == 'like' and (w(nx(t, -1)) == "'d" or w(nx(t, -1)) == 'would' or w(nx(t, -2)) == 'would' and pos(nx(t, -1)) == 'PRON')
          and pos(nx(t)) in {'DET', 'NOUN', 'NUM', 'ADJ', 'PRON', 'PROPN'})
CLOCK = words('''monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october
november december morning afternoon evening night noon midnight spring summer autumn winter o'clock time day today tomorrow late early dark
light cold hot warm sunny rainy cloudy windy foggy freezing chilly raining snowing past half quarter weekend christmas birthday''')


def impersonal_it(t):
    if w(t) != 'it' or t.dep_ != 'nsubj' or lemma(t.head) not in {'be', 'rain', 'snow'}:
        return False
    if lemma(t.head) != 'be':
        return True
    return any(w(c) in CLOCK for x in kids(t.head, 'attr', 'acomp', 'npadvmod', 'prep', 'advmod') for c in x.subtree)


per_token('a1-impersonal-it', impersonal_it)

# ---- A2

per_token('a2-past-simple-negative-question', lambda t: w(t) == 'did' and t.dep_ == 'aux' and (w(nx(t)) in NEGATIVE or do_question(t, {'did'})))


def past_continuous(doc):
    for be, ing in progressive(doc):
        if w(be) in {'was', 'were'} and not (lemma(ing) == 'go' and w(skip(ing)) == 'to'):
            yield be, ing


DETECTORS['a2-past-continuous'] = lambda doc: (ing.i for _, ing in past_continuous(doc))


def interrupted(doc):
    """A past continuous and a past simple event joined by when, while or as."""
    for _, ing in past_continuous(doc):
        pairs = [(ing, c) for c in kids(ing, 'advcl')] + [(c, ing) for c in [ing.head] if ing.dep_ == 'advcl']
        for first, second in pairs:
            other = second if first == ing else first
            clause = second if first == ing else ing
            if other.tag_ == 'VBD' and lemma(other) != 'be' and any(w(c) in {'when', 'while', 'as'} for c in clause.children):
                yield ing.i
                break


DETECTORS['a2-past-continuous-interrupted'] = interrupted
DETECTORS['a2-present-perfect-experience'] = lambda doc: (p.i for h, p, tense in perfects(doc) if tense == 'pres'
                                                           and any(w(u) in {'ever', 'never'} for u in doc[max(h.i - 3, 0):p.i + 2]))
per_token('a1-going-to', lambda t: w(t) in {'going', 'gon'} and (w(t) == 'gon' or w(nx(t)) == 'to' and tag(skip(nx(t))) == 'VB')
          and any(w(u) in {'am', "'m", 'is', 'are', "'re", "'s"} for u in list(before(t, 5))))


def will(t):
    return t.tag_ == 'MD' and (w(t) in {'will', "'ll", 'wo'})


def will_subject(t):
    p = nx(t, -1)
    return w(p)


def offer(t):
    if not will(t) or will_subject(t) not in {'i', 'we'} or w(skip(t)) in {'be', 'have', 'find', 'arrive'}:
        return False
    return not any(w(u) in {'what', 'when', 'where', 'how', 'perhaps', 'maybe', 'hope', 'think', 'if'} for u in [nx(t, -2), nx(t, -3)])


per_token('a2-will-offers-decisions', offer)
per_token('a2-will-predictions', lambda t: will(t) and not offer(t) and not question(t) and base_after(t) is not None)
per_token('a2-shall-suggestions', lambda t: w(t) in {'shall', 'sha'} and w(nx(t)) in {'i', 'we'} and question(t))
per_token('a2-lets', lambda t: w(t) == 'let' and w(nx(t)) in {"'s", 'us'} and clause_start(t) and w(nx(t)) == "'s"
          or w(t) == 'why' and w(nx(t)) == 'do' and w(nx(t, 2)) in NEGATIVE and w(nx(t, 3)) == 'we')
per_token('a2-could-past-ability', lambda t: w(t) == 'could' and t.tag_ == 'MD' and not question(t) and base_after(t) is not None
          and w(skip(t)) not in {'be', 'have'} and not any(w(u) in {'if', 'wish'} for u in list(before(t)) + list(after(t)))
          and (w(nx(t)) in NEGATIVE or any(u.tag_ == 'VBD' for u in list(before(t)) + list(after(t)))))
per_token('a2-have-to', lambda t: w(t) in {'have', 'has'} and w(nx(t)) == 'to' and tag(skip(nx(t))) == 'VB' and w(nx(t, -1)) not in NEGATIVE)
per_token('a2-must-mustnt', lambda t: w(t) == 'must' and t.tag_ == 'MD' and base_after(t) is not None and w(skip(t)) != 'have'
          and not deduction(t))
per_token('a2-should-advice', lambda t: w(t) == 'should' and t.tag_ == 'MD' and base_after(t) is not None and w(main_verb(t)) != 'have' and w(skip(t)) != 'have'
          and not (clause_start(t) and not question(t) and pos(nx(t)) in {'PRON', 'DET'}))


def comparative(t):
    if t.tag_ in {'JJR'} and w(t) not in {'more', 'less'}:
        return any(w(u) == 'than' for u in list(after(t, 8)))
    if w(t) == 'more' and tag(nx(t)) == 'JJ':
        return any(w(u) == 'than' for u in list(after(t, 8)))
    return False


per_token('a2-comparatives', comparative)
per_token('a2-superlatives', lambda t: t.tag_ == 'JJS' and w(t) not in {'most', 'least'} and w(nx(t, -1)) != 'at'
          or w(t) == 'most' and tag(nx(t)) == 'JJ' and w(nx(t, -1)) in {'the', 'my', 'his', 'her', 'their', 'our', 'its', 'your', "'s"})
per_token('a2-adverbs-manner', lambda t: t.dep_ == 'advmod' and pos(t.head) == 'VERB' and (
    w(t) in {'well', 'fast', 'hard'} and t.tag_ in {'RB', 'RBR'} and w(nx(t)) != 'as' and not sentence_start(t)
    or t.tag_ == 'RB' and w(t).endswith('ly') and w(t) not in NOT_MANNER))
NOT_MANNER = words('''only practically really early finally usually actually probably certainly nearly recently suddenly simply especially generally
exactly mostly clearly obviously definitely possibly apparently totally completely entirely absolutely extremely likely lately shortly currently
eventually immediately originally particularly basically literally unfortunately fortunately hopefully surely merely hardly barely scarcely
daily weekly monthly yearly frequently occasionally rarely normally typically initially previously ultimately firstly secondly lastly namely
relatively fairly highly largely partly reportedly virtually surprisingly importantly similarly consequently accordingly essentially primarily''')
UNCOUNTABLE = words('money water time food work information homework traffic furniture advice news luggage weather music bread milk sugar rice coffee tea luck fun space noise')
per_token('a2-countable-quantifiers', lambda t: w(t) == 'lot' and w(nx(t, -1)) == 'a' and w(nx(t)) == 'of'
          or w(t) == 'lots' and w(nx(t)) == 'of'
          or w(t) in {'much', 'many'} and (pos(t.head) in {'NOUN'} or w(nx(t, -1)) in {'how', 'too', 'so'} and pos(nx(t)) == 'NOUN'))
per_token('a2-too-very', lambda t: w(t) == 'too' and t.dep_ == 'advmod' and (tag(nx(t)) == 'JJ' or tag(nx(t)) == 'RB') )
per_token('a2-indefinite-pronouns', lambda t: w(t) in INDEFINITE)
INDEFINITE = words('something anyone nobody everything anything someone everyone nothing somebody anybody everybody')
per_token('a2-reflexive-pronouns', lambda t: w(t) in words('myself yourself himself herself itself ourselves yourselves themselves') and t.dep_ in {'dobj', 'pobj', 'dative'} and w(nx(t, -1)) != '-')
GIVING = words('give tell send show buy bring offer lend teach pay write pass sell hand make get cook read promise owe')


def ditransitive(t):
    if lemma(t) not in GIVING or t.pos_ != 'VERB':
        return False
    things = kids(t, 'dobj')
    person = kids(t, 'dative')
    if things and not person:
        person = [o for c in kids(t, 'prep') if w(c) == 'to' for o in kids(c, 'pobj') if o.pos_ == 'PROPN' or w(o) in {'me', 'him', 'her', 'us', 'them', 'you'}]
    return bool(things and person)


per_token('a2-ditransitive', ditransitive)
per_token('a2-want-would-like-to', lambda t: (lemma(t) == 'want' and t.pos_ == 'VERB' and w(nx(t)) == 'to'
          or w(t) == 'like' and (w(nx(t, -1)) in {'would', "'d"} or w(nx(t, -2)) == 'would') and w(nx(t)) == 'to' or w(t) == 'wan' and w(nx(t)) == 'na'))
per_token('a2-like-ing', lambda t: t.pos_ == 'VERB' and lemma(t) in {'like', 'love', 'hate', 'enjoy'} and tag(skip(t)) == 'VBG' and skip(t).dep_ in {'xcomp', 'dobj', 'advcl', 'ccomp'})
per_token('a2-infinitive-purpose', lambda t: w(t) == 'to' and tag(nx(t)) == 'VB' and nx(t).dep_ == 'advcl' and pos(nx(t, -1)) != 'ADJ'
          and pos(nx(t).head) == 'VERB' and nx(t).head.i < t.i and w(nx(t, -1)) not in {'enough', 'order', 'as', 'only', 'ever', 'first'} and nx(t).head.lemma_.lower() not in {'get', 'motivate', 'persuade', 'encourage', 'ask', 'tell', 'allow', 'want', 'try', 'begin', 'start', 'decide', 'have', 'need', 'submit'} and not any(w(c) in {'too', 'enough'} for c in nx(t).head.subtree if c.i < t.i))


def so_result(t):
    if w(t) != 'so' or t.dep_ not in {'cc', 'mark', 'advmod'} or w(nx(t)) in {'that', 'much', 'many', 'far', 'on', 'as', 'long', ',', 'do', 'does', 'did', 'am', 'is', 'are', 'was', 'have'} or tag(nx(t)) in {'JJ', 'RB'}:
        return False
    p = nx(t, -1)
    return p is not None and (p.text == ',' or t.tag_ in {'CC'} or sentence_start(t) and pos(nx(t)) in {'PRON', 'DET', 'PROPN'})


per_token('a2-so-result', so_result)
per_token('a2-when-clauses', lambda t: w(t) in {'when', 'while'} and t.tag_ in {'WRB', 'IN'} and t.head.dep_ in {'advcl', 'ROOT', 'conj', 'ccomp'} and dep(t.head) == 'advcl'
          and not (question(t) and sentence_start(t)))
def sequence(t):
    """First, then, next or finally at the start of a step, and after that."""
    if w(t) == 'that':
        return w(nx(t, -1)) == 'after' and nx(t) is not None and (nx(t).is_punct or pos(nx(t)) in {'PRON', 'PROPN'})
    if w(t) not in {'first', 'then', 'next', 'finally', 'firstly', 'lastly'} or t.pos_ != 'ADV':
        return False
    if w(t) == 'then':
        return (clause_start(t) or w(nx(t, -1)) == 'and') and w(nx(t, -2)) != 'now' and not (nx(t, -1) is not None and nx(t, -1).text == ',' and nx(t) is not None and nx(t).is_punct)
    return clause_start(t)


per_token('a2-sequence-adverbs', sequence)
FEELINGS = words('''interested interesting bored boring excited exciting tired tiring surprised surprising frightened frightening amazed amazing
annoyed annoying worried worrying relaxed relaxing confused confusing disappointed disappointing embarrassed embarrassing shocked shocking
pleased pleasing terrified terrifying exhausted exhausting fascinated fascinating depressed depressing satisfied satisfying thrilled thrilling
astonished astonishing disgusted disgusting amused amusing moved moving inspired inspiring frustrated frustrating charmed charming''')
per_token('a2-ed-ing-adjectives', lambda t: w(t) in FEELINGS and (t.pos_ == 'ADJ' or t.tag_ == 'VBN' and t.dep_ in {'acomp', 'ROOT'} and w(skip(t)) != 'by'))

# ---- B1

DETECTORS['b1-present-perfect-recent'] = lambda doc: (p.i for h, p, tense in perfects(doc) if tense == 'pres'
    and any(w(u) in {'just', 'already', 'yet', 'still'} for u in list(doc[max(h.i - 2, 0):p.i]) + list(after(p, 8)) if w(u) in {'yet'} or u.i <= p.i))
DETECTORS['b1-present-perfect-for-since'] = lambda doc: (p.i for h, p, tense in perfects(doc) if tense == 'pres'
    and any(w(u) == 'since' or w(u) == 'for' and any(pos(v) in {'NOUN', 'ADV', 'ADJ'} and v.lemma_.lower() in DURATION for v in doc[u.i + 1:u.i + 6]) for u in after(p, 14)))
DURATION = words('second minute hour day week month year decade century while long ages age time moment generation')
DETECTORS['b1-present-perfect-continuous'] = lambda doc: (skip(p).i for h, p, tense in perfects(doc) if tense == 'pres' and w(p) == 'been' and tag(skip(p)) == 'VBG')
DETECTORS['b1-past-perfect'] = lambda doc: (p.i for h, p, tense in perfects(doc) if tense == 'past' and not (w(p) == 'been' and tag(skip(p)) == 'VBG')
                                            and not (w(p) == 'better'))
per_token('b1-used-to', lambda t: w(t) in {'used', 'use'} and w(nx(t)) == 'to' and tag(skip(nx(t))) == 'VB' and t.tag_ in {'VBD', 'VB'} and lemma(nx(t, -1)) != 'be'
          and dep(t) != 'acl' and w(nx(t, -1)) not in {'be', 'been', 'get', 'got'})
per_token('b1-was-going-to', lambda t: w(t) == 'going' and w(nx(t)) == 'to' and tag(skip(nx(t))) == 'VB' and any(w(u) in {'was', 'were'} for u in list(before(t, 5))))


def clauses(doc, opener=('if',)):
    """(if-word, verb of its clause, verb of the main clause)."""
    for t in doc:
        if w(t) in opener and t.dep_ in {'mark', 'advmod'} and t.head.dep_ == 'advcl':
            yield t, t.head, t.head.head


def group(verb):
    return sorted(kids(verb, 'aux', 'auxpass') + [verb], key=lambda u: u.i)


def form(verb):
    """'modal:<word>', 'pres', 'past', 'pastperf', 'presperf', 'modalperf:<word>' or ''."""
    parts = group(verb)
    first = parts[0]
    perfect = any(lemma(u) == 'have' for u in parts[:-1]) and verb.tag_ == 'VBN'
    if first.tag_ == 'MD':
        word = {"'ll": 'will', 'wo': 'will', "'d": 'would', 'ca': 'can'}.get(w(first), w(first))
        return ('modalperf:' if perfect else 'modal:') + word
    if first.tag_ == 'VBD':
        return 'pastperf' if perfect and lemma(first) == 'have' else 'past'
    if first.tag_ in {'VBP', 'VBZ'}:
        return 'presperf' if perfect and lemma(first) == 'have' else 'pres'
    return ''


def conditional(doc, kind):
    for mark, sub, main in clauses(doc, ('if', 'when')):
        condition, result = form(sub), form(main)
        if w(mark) == 'when' and kind != 'zero':
            continue
        imperative_main = main.tag_ == 'VB' and subject(main) is None and len(group(main)) == 1
        if kind == 'zero' and condition in {'pres', 'presperf'} and result == 'pres' and w(sub) != 'going' and w(nx(mark, -1)) != 'even' and not (
                lemma(sub) == 'be' and w(nx(sub)) == 'to') and not (
                lemma(sub) in {'prefer', 'want'} or any(lemma(c) == 'be' for c in kids(sub, 'aux')) or subject(main) is None) and not (
                w(mark) == 'when' and (subject(sub) is None or subject(sub).pos_ == 'PROPN' or w(subject(sub)) in {'he', 'she'} and w(subject(main)) != 'she')):
            yield mark.i
        elif kind == 'first' and condition in {'pres', 'presperf'} and (result in {'modal:will', 'modal:shall', 'modal:may', 'modal:might', 'modal:can'} ):
            if result != 'modal:can' and not question(mark) or result == 'modal:will':
                yield mark.i
        elif kind == 'second' and condition in {'past', 'modal:were'} and result in {'modal:would', 'modal:could', 'modal:might'}:
            yield mark.i
        elif kind == 'third' and condition == 'pastperf' and result.startswith('modalperf:'):
            yield mark.i
        elif kind == 'mixed' and (condition == 'pastperf' and result in {'modal:would', 'modal:could', 'modal:might'}
                                  or condition == 'past' and result.startswith(('modalperf:would', 'modalperf:could', 'modalperf:might'))):
            yield mark.i


for name, kind in (('a2-zero-conditional', 'zero'), ('b1-first-conditional', 'first'), ('b1-second-conditional', 'second'),
                   ('b1-third-conditional', 'third'), ('b2-mixed-conditionals', 'mixed')):
    DETECTORS[name] = lambda doc, kind=kind: conditional(doc, kind)

per_token('b1-unless', lambda t: w(t) == 'unless')
DETECTORS['b1-time-clauses'] = lambda doc: (mark.i for mark, sub, main in clauses(doc, ('when', 'as', 'until', 'before', 'after', 'once'))
    if (w(mark) != 'as' or w(nx(mark, -1)) == 'soon') and form(sub) in {'pres', 'presperf'} and (form(main) in {'modal:will', 'modal:shall'} or main.tag_ == 'VB' and subject(main) is None and len(group(main)) == 1))


def reported(doc):
    """(reporting verb, clause verb) for say and tell with a clause that is not a quotation."""
    for t in doc:
        if t.dep_ != 'ccomp' or lemma(t.head) not in {'say', 'tell'} or t.head.i > t.i or subject(t) is None:
            continue
        between = doc[t.head.i:t.i]
        if any(u.text in {'"', '“', '”', ':', "'", '‘'} for u in between) or w(nx(t.head)) == ',':
            continue
        yield t.head, t


DETECTORS['b1-reported-statements'] = lambda doc: (v.i for v, c in reported(doc) if v.tag_ in {'VBD', 'VBN'}
    and form(c).split(':')[0] in {'past', 'pastperf', 'modal', 'modalperf'} and form(c) not in {'modal:will', 'modal:can', 'modal:may'} and not any(x.tag_ in {'WP', 'WRB'} or w(x) in {'if', 'whether'} for x in v.doc[v.i + 1:c.i]))


def reported_question(t):
    if lemma(t) not in {'ask', 'tell', 'wonder'} or t.tag_ not in {'VBD', 'VBN', 'VBZ', 'VBG'} or t.pos_ != 'VERB' or any(w(u) in {'how', 'what'} and w(nx(u)) == 'to' for u in list(after(t, 5))) or w(t) == 'wondering' or w(nx(t)) in {'for', ',', ':'}\
            or any(u.text in {'"', '“', "'", '‘'} for u in list(after(t, 4))):
        return False
    if lemma(t) in {'ask', 'tell'}:
        if any(w(a) == 'to' for c in kids(t, 'xcomp', 'ccomp') for a in kids(c, 'aux')):
            return bool(kids(t, 'dobj', 'dative') or [c for c in kids(t, 'ccomp') if subject(c) is not None])
    if lemma(t) == 'tell':
        return False
    return any((w(x) in {'if', 'whether'} or x.tag_ in {'WP', 'WRB'}) for c in kids(t, 'ccomp', 'advcl', 'xcomp') for x in c.subtree if t.i < x.i <= t.i + 4)


per_token('b1-reported-questions-commands', reported_question)


def indirect_question(t):
    if lemma(t) not in {'know', 'wonder', 'understand', 'remember', 'see', 'tell'} or t.pos_ != 'VERB':
        return False
    u = nx(t)
    if w(u) in {'me', 'us', 'him', 'her', 'them', 'you'}:
        u = nx(u)
    if w(u) not in {'if', 'whether', 'what', 'where', 'when', 'why', 'how', 'who', 'which'}:
        return False
    if lemma(t) not in {'know', 'wonder'} and not (question(t) or any(w(x) in NEGATIVE for x in list(before(t, 4)))):
        return False
    return w(nx(u)) != 'to' and any(x.tag_ in {'VBD', 'VBZ', 'VBP', 'MD'} for x in list(after(u, 10)))


per_token('b1-indirect-questions', indirect_question)
per_token('a2-that-clauses', lambda t: t.dep_ == 'ccomp' and lemma(t.head) in {'think', 'know', 'hope', 'say', 'believe'} and t.head.i < t.i and subject(t) is not None
          and not any(w(u) in {'"', '“', ':', '”', "'"} or u.tag_ in {'WP', 'WRB', 'WDT'} or w(u) in {'if', 'whether'} for u in t.doc[t.head.i + 1:subject(t).i + 1])
          and w(nx(t.head)) != ',')


def relatives(doc):
    """(noun, clause verb, relative word or None, whether a comma opens the clause)."""
    for t in doc:
        if t.dep_ != 'relcl':
            continue
        left = t.left_edge
        pronoun = next((u for u in doc[left.i:t.i + 1] if u.tag_ in {'WDT', 'WP', 'WP$', 'WRB'} or w(u) == 'that' and u.dep_ in {'nsubj', 'nsubjpass', 'dobj', 'pobj', 'mark'}), None)
        start = pronoun or left
        previous = nx(start, -1)
        if pos(previous) == 'ADP':
            previous = nx(previous, -1)
        yield t.head, t, pronoun, w(previous) in {',', '—', '–', '('} or w(previous) == '-'


DETECTORS['b1-relative-defining'] = lambda doc: (p.i for _, _, p, comma in relatives(doc) if p is not None and w(p) in {'who', 'which', 'that', 'whom'} and not comma)
DETECTORS['b1-relative-where-when'] = lambda doc: (p.i for n, _, p, comma in relatives(doc) if p is not None and w(p) in {'where', 'when', 'whose'} and not comma)
DETECTORS['b2-relative-non-defining'] = lambda doc: (p.i for _, _, p, comma in relatives(doc) if p is not None and w(p) in {'who', 'which', 'whose', 'where', 'whom'} and comma)


def omitted(doc):
    for noun, verb, pronoun, comma in relatives(doc):
        subj = subject(verb)
        if (pronoun is None and not comma and subj is not None and noun.i < subj.i < verb.i and w(noun) not in {'way', 'time', 'times', 'reason', 'day', 'moment'}
                and not any(w(u) == 'for' for u in doc[noun.i + 1:subj.i])):
            last = group(verb)[-1]
            gap = not kids(last, 'dobj') or any(not kids(p, 'pobj') for p in kids(last, 'prep'))
            if gap:
                yield verb.i


DETECTORS['b1-relative-omission'] = omitted
per_token('b1-passive-present-past', lambda t: t.tag_ == 'VBN' and any(w(a) in {'am', "'m", 'is', 'are', "'re", "'s", 'was', 'were'} for a in kids(t, 'auxpass'))
          and not any(a.tag_ == 'MD' or lemma(a) == 'have' or w(a) == 'being' for a in kids(t, 'aux', 'auxpass')) and w(t) != 'aged')


def causative(t):
    if lemma(t) not in {'have', 'get'} or t.pos_ != 'VERB':
        return False
    for c in kids(t, 'ccomp', 'xcomp'):
        if c.tag_ == 'VBN' and any(t.i < x.i < c.i and x.pos_ in {'NOUN', 'PRON', 'PROPN'} for x in t.doc[t.i + 1:c.i]) and not kids(c, 'aux', 'auxpass'):
            return True
    return False


per_token('b1-causative', causative)
per_token('b1-may-might', lambda t: w(t) in {'may', 'might'} and t.tag_ == 'MD' and base_after(t) is not None and w(skip(t)) != 'have' and not (question(t) and sentence_start(t)))
STATIVE = words('be know feel think like love want have mean seem understand remember realize realise')


def deduction(t):
    if w(t) not in {'must', 'ca'} or t.tag_ != 'MD':
        return False
    u = base_after(t)
    if u is None or lemma(u) not in STATIVE or w(u) == 'have' and tag(skip(u)) == 'VBN':
        return False
    if w(t) == 'ca':
        return w(u) == 'be'
    if w(nx(t, -1)) in {'i', 'we', 'you'} and lemma(u) != 'be':
        return False
    rest = skip(u)
    return lemma(u) != 'be' or tag(rest) in {'JJ', 'VBG', 'DT', 'NN', 'PRP$', 'RB', 'IN'} and tag(rest) != 'VBN' and w(rest) not in {'able', 'careful', 'sure', 'aware', 'ready'}


per_token('b1-must-cant-deduction', deduction)
per_token('b1-no-obligation', lambda t: w(t) == 'to' and lemma(nx(t, -1)) == 'have' and w(nx(t, -2)) in NEGATIVE and tag(nx(t)) == 'VB'
          or w(t) in {'need', 'needs'} and w(nx(t, 1)) in NEGATIVE and w(nx(t, 2)) != 'have' or w(t) == 'need' and w(nx(t, -1)) in NEGATIVE and w(nx(t)) == 'to' and w(nx(t, -2)) in {'do', 'does'})
per_token('b1-should-have', lambda t: w(t) in {'should', 'shoulda'} and w(skip(t, subject=question(t))) in {'have', "'ve", 'of'} and tag(skip(skip(t, subject=question(t)))) == 'VBN')
AUXES = words("is are was were am do does did have has had can could will would shall should may might must wo ca ai")


def tag_question(t):
    if t.text != '?':
        return False
    for length in (3, 4):
        part = [at(t.doc, t.i - i) for i in range(length, 0, -1)]
        if any(u is None for u in part) or nx(part[0], -1) is None or nx(part[0], -1).text != ',':
            continue
        if w(part[0]) in AUXES and w(part[-1]) in SUBJECT_WORDS and (length == 3 or w(part[1]) in NEGATIVE):
            return True
        if length == 3 and w(part[0]) in AUXES and w(part[1]) in NEGATIVE and w(part[2]) in SUBJECT_WORDS:
            return True
    return w(nx(t, -1)) in SUBJECT_WORDS and w(nx(t, -2)) in AUXES and w(nx(t, -3)) == ','


per_token('b1-question-tags', tag_question)
per_token('b1-so-neither', lambda t: w(t) in {'so', 'neither', 'nor'} and clause_start(t) and w(nx(t)) in AUXES and (
    pos(nx(t, 2)) in {'PRON', 'PROPN'} and nx(t, 3) is not None and nx(t, 3).is_punct
    or pos(nx(t, 2)) == 'DET' and pos(nx(t, 3)) == 'NOUN' and nx(t, 4) is not None and nx(t, 4).is_punct))
PLANNING = words('decide hope plan agree promise offer refuse expect choose learn intend arrange manage pretend threaten prepare aim fail afford')
per_token('b1-verb-to-infinitive', lambda t: t.pos_ == 'VERB' and lemma(t) in PLANNING and w(nx(t)) in {'to', 'not'} and tag(skip(nx(t))) in {'VB', 'TO'} or t.pos_ == 'VERB' and lemma(t) in PLANNING and w(nx(t)) == 'to' and tag(nx(t, 2)) == 'VB')


def object_infinitive(t):
    if t.pos_ != 'VERB' or lemma(t) not in {'want', 'ask', 'tell', 'would'} and not (lemma(t) == 'like' and w(nx(t, -1)) in {"'d", 'would'}):
        return False
    u = nx(t)
    for _ in range(4):
        if w(u) in {'how', 'what', 'permission'}:
            return False
        if w(u) == 'to':
            return u.i > t.i + 1 and tag(skip(u)) == 'VB' and any(x.pos_ in {'PRON', 'PROPN', 'NOUN'} for x in t.doc[t.i + 1:u.i]) and tag(nx(t)) not in {'WP', 'WRB'}
        if u is None or u.is_punct or u.pos_ in {'VERB', 'AUX'}:
            return False
        u = nx(u)
    return False


per_token('b1-verb-object-infinitive', object_infinitive)
per_token('b1-ing-subject-preposition', lambda t: t.tag_ == 'VBG' and (t.dep_ in {'csubj', 'csubjpass'} or t.dep_ == 'pcomp' and pos(nx(t, -1)) == 'ADP' and w(nx(t, -1)) not in {'like'}
          or t.dep_ == 'nsubj' and clause_start(t)) and w(t) not in {'being', 'including', 'according', 'following'})
per_token('b1-adjective-infinitive', lambda t: t.tag_ in {'JJ', 'JJR'} and w(nx(t)) == 'to' and tag(nx(t, 2)) == 'VB' and w(t) not in {"n't", 'not', 'able', 'unable', 'going', 'likely', 'unlikely', 'sure', 'bound', 'supposed', 'allowed', 'meant'}
          and w(nx(t, -1)) != 'too')


def too_enough(t):
    if w(t) == 'too' and tag(nx(t)) in {'JJ', 'RB'}:
        return any(w(u) == 'to' and tag(nx(u)) == 'VB' for u in t.doc[t.i + 2:t.i + 6])
    if w(t) == 'enough' and tag(nx(t, -1)) in {'JJ', 'RB'}:
        return any(w(u) == 'to' and tag(nx(u)) == 'VB' for u in t.doc[t.i + 1:t.i + 5])
    return False


per_token('b1-too-enough', too_enough)
per_token('b1-as-as', lambda t: w(t) in {'as', 'so'} and tag(nx(t)) in {'JJ', 'RB'} and any(w(u) == 'as' for u in t.doc[t.i + 2:t.i + 6])
          and w(nx(t)) not in {'soon', 'well', 'long', 'far'} and (w(t) == 'as' or w(nx(t, -1)) in NEGATIVE))


def so_such_that(t):
    if w(t) == 'so' and (tag(nx(t)) in {'JJ', 'RB'} or w(nx(t)) in {'much', 'many'}):
        rest = list(after(t, 10))[1:]
    elif w(t) == 'such':
        rest = list(after(t, 10))
    else:
        return False
    return any(w(u) == 'that' and u.dep_ == 'mark' for u in rest)


per_token('b1-so-such-that', so_such_that)
per_token('b1-although', lambda t: w(t) == 'although' or w(t) == 'though' and w(nx(t, -1)) not in {'even', 'as'} and not (nx(t) is None or nx(t).is_punct))
per_token('b1-so-that-purpose', lambda t: w(t) == 'so' and w(nx(t)) == 'that' and nx(t).dep_ == 'mark' and any(u.tag_ == 'MD' for u in list(after(t, 7)))
          or w(t) == 'order' and w(nx(t, -1)) == 'in' and w(nx(t)) in {'to', 'that', 'not', 'for'})
per_token('a2-sense-verbs', lambda t: t.pos_ in {'VERB', 'AUX'} and lemma(t) in {'look', 'seem', 'feel', 'sound', 'smell', 'taste'} and any(c.tag_ in {'JJ', 'JJR'} and c.i > t.i for c in kids(t, 'acomp')))
PARTICLES = words('up down out off on in away back over around round along through about by')


def phrasal(t):
    if t.pos_ != 'VERB':
        return False
    return any(c.i > t.i and w(c) in PARTICLES for c in kids(t, 'prt'))


per_token('a2-phrasal-verbs', phrasal)

# ---- B2

DETECTORS['b2-past-perfect-continuous'] = lambda doc: (skip(p).i for h, p, tense in perfects(doc) if tense == 'past' and w(p) == 'been' and tag(skip(p)) == 'VBG')


def modal_chain(t, *chain):
    """The token after a modal followed by the given forms, or None."""
    u = t
    for wanted in chain:
        u = skip(u, subject=question(t) and u == t)
        if u is None or not (w(u) == wanted or lemma(u) == wanted and wanted == 'have'):
            return None
    return skip(u)


per_token('b2-future-continuous', lambda t: will(t) and tag(modal_chain(t, 'be')) == 'VBG' and w(modal_chain(t, 'be')) != 'going')
per_token('b2-future-perfect', lambda t: will(t) and tag(modal_chain(t, 'have')) == 'VBN' and not (w(modal_chain(t, 'have')) == 'been' and tag(skip(modal_chain(t, 'have'))) == 'VBG'))
per_token('b2-future-perfect-continuous', lambda t: will(t) and w(modal_chain(t, 'have')) == 'been' and tag(skip(modal_chain(t, 'have'))) == 'VBG')


def wish(doc, kind):
    for t in doc:
        if not (lemma(t) == 'wish' and t.pos_ == 'VERB' or w(t) == 'only' and w(nx(t, -1)) == 'if'):
            continue
        if w(nx(t)) == 'to':
            continue
        verb = next((u for u in list(after(t, 8)) if u.tag_ in {'MD', 'VBD'}), None)
        if verb is None:
            continue
        if w(verb) in {'would', "'d", 'wouldn'} and w(skip(verb)) != 'have':
            found = 'would'
        elif w(verb) in {'had', "'d"} and tag(skip(verb)) == 'VBN':
            found = 'past'
        else:
            found = 'present'
        if found == kind:
            yield t.i


for name, kind in (('b2-wish-present', 'present'), ('b2-wish-past', 'past'), ('b2-wish-would', 'would')):
    DETECTORS[name] = lambda doc, kind=kind: wish(doc, kind)
per_token('b2-would-rather', lambda t: w(t) == 'rather' and w(nx(t, -1)) in {'would', "'d"})
HABIT = re.compile(r'\b(used to|every (day|night|morning|evening|week|summer|winter|year|time|sunday|saturday)|always|often|sometimes|usually|whenever|as a (child|kid|boy|girl)|when (i|he|she|we|they) (was|were) (a |little|young|small|\d)|in those days|on (sundays|saturdays))\b', re.I)


def would_habit(t):
    if w(t) not in {'would', "'d"} or t.tag_ != 'MD' or base_after(t) is None or w(skip(t)) in {'have', 'like', 'be', 'rather'} or question(t):
        return False
    context = t.doc[max(t.i - 40, 0):t.i + 15].text
    return bool(HABIT.search(context)) and not any(w(u) == 'if' for u in list(before(t)) + list(after(t)))


per_token('b2-would-habit', would_habit)
per_token('b2-modal-perfect-deduction', lambda t: t.tag_ == 'MD' and w(t) in {'must', 'might', 'may', 'could', 'ca', 'can', 'musta'}
          and w(skip(t, subject=question(t))) in {'have', "'ve", 'of'} and tag(skip(skip(t, subject=question(t)))) == 'VBN'
          and (w(t) != 'could' or w(nx(t)) in NEGATIVE))
per_token('b2-neednt-have', lambda t: w(t) == 'need' and w(nx(t)) in NEGATIVE and w(nx(t, 2)) == 'have')
per_token('b2-had-better', lambda t: w(t) == 'better' and w(nx(t, -1)) in {'had', "'d"} and (tag(skip(t)) in {'VB', 'VBP'} or w(nx(t)) == 'not'))
per_token('b2-supposed-allowed', lambda t: w(t) in {'supposed', 'allowed', 'meant'} and w(nx(t)) == 'to' and tag(skip(nx(t))) == 'VB'
          and any(lemma(u) == 'be' for u in list(before(t, 5))))
per_token('b1-passive-modal', lambda t: t.tag_ == 'VBN' and tag(nx(t)) != 'NNS' and any(w(a) == 'be' for a in kids(t, 'auxpass')) and any(a.tag_ == 'MD' for a in kids(t, 'aux')))
per_token('b2-passive-perfect-continuous', lambda t: t.tag_ == 'VBN' and any(w(a) == 'been' and any(lemma(h) == 'have' for h in kids(t, 'aux')) and not any(h.tag_ == 'MD' for h in kids(t, 'aux'))
          or w(a) == 'being' and any(lemma(b) == 'be' for b in kids(t, 'aux')) for a in kids(t, 'auxpass')))
TO_SOMEONE = words('give tell offer send show ask pay teach promise award grant hand lend allow deny refuse')


def passive_person(t):
    if t.tag_ != 'VBN' or lemma(t) not in TO_SOMEONE or not kids(t, 'auxpass'):
        return False
    subj = subject(t)
    if subj is None or not (subj.pos_ == 'PROPN' or w(subj) in {'i', 'you', 'he', 'she', 'we', 'they', 'who'} or subj.lemma_.lower() in words('people student child man woman patient passenger employee worker visitor winner boy girl member customer')):
        return False
    return bool(kids(t, 'dobj', 'oprd', 'dative', 'attr', 'npadvmod')) or lemma(t) in {'tell', 'ask', 'teach', 'show'} and bool(kids(t, 'ccomp', 'xcomp'))


per_token('b2-passive-ditransitive', passive_person)
per_token('b2-passive-ing', lambda t: w(t) == 'being' and tag(skip(t)) == 'VBN' and lemma(nx(t, -1)) != 'be' and w(nx(t, -2)) not in BE)


def reduced(t):
    if t.dep_ != 'acl' or t.tag_ not in {'VBG', 'VBN'} or t.head.pos_ not in {'NOUN', 'PROPN', 'PRON'} or kids(t, 'aux', 'auxpass', 'nsubj'):
        return False
    if not t.is_alpha or t.tag_ == 'VBN' and pos(nx(t)) not in {'ADP', 'ADV'} and w(nx(t)) != 'all':
        return False
    if t.tag_ == 'VBG' and t.head.head.lemma_.lower() in {'keep', 'leave', 'see', 'hear', 'watch', 'find', 'stop', 'prevent', 'spend'}:
        return False
    # "knew how every cell operated in" is a finite clause, not a reduced relative.
    if any(w(u) in {'how', 'why'} for u in t.doc[max(t.head.i - 4, 0):t.head.i]):
        return False
    if not all(u.pos_ == 'ADV' for u in t.doc[t.head.i + 1:t.i]):
        return False
    # "had a nest made" is causative; "the pleasure watching" is no relative; "and the screen filled" is finite.
    if t.tag_ == 'VBN' and (lemma(t.head.head) == 'have' or w(nx(t.head.left_edge, -1)) in {'and', 'but'}) or w(t.head) in {'pleasure', 'fun', 'time', 'anniversary'}:
        return False
    return t.head.i < t.i and not (t.text[0].isupper()) and not (w(t) == 'involved' and tag(skip(t)) == 'VBG') and w(t) not in {'called', 'named', 'according', 'including'} and w(nx(t, -1)) != ','


per_token('b1-reduced-relative', reduced)
REPORTING = words('''suggest explain promise warn admit deny agree refuse offer advise recommend claim insist remind complain announce apologise apologize
accuse persuade encourage invite order beg threaten confess argue mention reply add report declare boast urge propose''')


def reporting(t):
    if t.pos_ != 'VERB' or lemma(t) not in REPORTING or t.tag_ not in {'VBD', 'VBZ', 'VBN', 'VBP'}:
        return False
    for c in kids(t, 'ccomp', 'xcomp', 'prep'):
        if c.i > t.i and (c.dep_ == 'ccomp' and subject(c) is not None and not any(u.text in {'"', '“', '”', ':', "'", '‘', '’'} for u in t.doc[t.i:c.i + 1])
                          or c.dep_ == 'xcomp' and c.tag_ in {'VB', 'VBG'} or c.dep_ == 'prep' and any(p.tag_ == 'VBG' for p in kids(c, 'pcomp'))):
            return True
    return False


per_token('b2-reporting-verbs', reporting)
per_token('b2-verb-meaning-change', lambda t: t.pos_ == 'VERB' and lemma(t) in {'stop', 'remember', 'forget', 'try', 'regret', 'mean'}
          and (tag(nx(t)) == 'VBG' and nx(t).dep_ in {'xcomp', 'dobj', 'ccomp', 'advcl'} or w(nx(t)) == 'to' and tag(nx(t, 2)) == 'VB'))


def make_let(t):
    if lemma(t) not in {'make', 'let'} or t.pos_ != 'VERB' or w(nx(t)) == "'s":
        return False
    for c in kids(t, 'ccomp', 'xcomp'):
        s = subject(c)
        if c.tag_ in {'VB', 'VBP'} and c.i > t.i and not kids(c, 'aux') and s is not None and t.i < s.i < c.i:
            return True
    return False


per_token('b2-make-let', make_let)
per_token('b2-as-long-as-provided', lambda t: w(t) == 'as' and w(nx(t)) == 'long' and w(nx(t, 2)) == 'as' and not any(w(u) in {'for'} for u in [nx(t, -1)])
          or w(t) in {'provided', 'providing', 'supposing'} and t.dep_ in {'mark', 'advcl', 'prep', 'ROOT'} and (w(nx(t)) == 'that' or t.dep_ == 'mark' or w(t) == 'supposing'))
per_token('b2-despite-in-spite-of', lambda t: w(t) == 'despite' or w(t) == 'spite' and w(nx(t, -1)) == 'in' and w(nx(t)) == 'of')
per_token('b2-the-the-comparative', lambda t: w(t) == 'the' and clause_start(t) and (tag(nx(t)) in {'JJR', 'RBR'} or w(nx(t)) in {'more', 'less'})
          and any(w(u) == 'the' and (tag(nx(u)) in {'JJR', 'RBR'} or w(nx(u)) in {'more', 'less'}) for u in list(after(t, 15))))
per_token('b2-neither-nor', lambda t: t.dep_ == 'preconj' and w(t) in {'neither', 'either'} or w(t) == 'neither' and any(w(u) == 'nor' for u in list(after(t, 15)))
          or w(t) == 'either' and any(w(u) == 'or' for u in list(after(t, 8))) and t.tag_ == 'CC'
          or w(t) == 'only' and w(nx(t, -1)) == 'not' and any(w(u) == 'but' for u in list(after(t, 20))))
per_token('b2-likely-bound', lambda t: w(t) in {'likely', 'unlikely', 'sure', 'bound', 'certain'} and w(nx(t)) == 'to' and tag(nx(t, 2)) == 'VB'
          and any(lemma(u) in {'be', 'seem'} for u in list(before(t, 5))))

# ---- C1

NEGATIVE_OPENERS = words('never rarely seldom nowhere little scarcely')


def negative_inversion(t):
    """A negative adverbial that opens a clause, then an auxiliary, then the subject."""
    if not (sentence_start(t) or nx(t, -1) is not None and (nx(t, -1).text in {',', ';'} or w(nx(t, -1)) in {'and', 'but'})):
        return False
    if w(t) in NEGATIVE_OPENERS:
        end = t
    elif w(t) == 'not' and w(nx(t)) in {'only', 'once', 'since', 'until'}:
        end = nx(t)
    elif w(t) == 'under' and w(nx(t)) == 'no':
        end = nx(t, 2)
    elif w(t) in {'at', 'on', 'in'} and w(nx(t)) == 'no':
        end = nx(t, 2)
    elif w(t) == 'only' and w(nx(t)) in {'when', 'then', 'after', 'by', 'later', 'now', 'if'}:
        end = nx(t)
    else:
        return False
    for u in list(after(end, 14 if w(end) in {'only', 'once', 'since', 'until', 'when', 'after', 'by', 'circumstances', 'if'} else 3)):
        if w(u) in AUXES and pos(u) == 'AUX' and (pos(nx(u)) in {'PRON', 'PROPN'} or pos(nx(u)) == 'DET' and pos(nx(u, 2)) in {'NOUN', 'ADJ'}) and (subject(u.head) is not None and subject(u.head).i > u.i or lemma(u) == 'be'):
            return True
    return False


per_token('c1-inversion-negative-adverbials', negative_inversion)
per_token('c1-inversion-time', lambda t: (w(t) == 'sooner' and w(nx(t, -1)) == 'no' or w(t) in {'hardly', 'scarcely', 'barely'}) and w(nx(t)) in AUXES and pos(nx(t, 2)) in {'PRON', 'PROPN', 'DET'})
per_token('c1-inverted-conditionals', lambda t: w(t) in {'had', 'should', 'were'} and (sentence_start(t) or w(nx(t, -1)) in {',', 'but', 'and'})
          and (pos(nx(t)) in {'PRON', 'PROPN'} or pos(nx(t)) == 'DET' and pos(nx(t, 2)) == 'NOUN') and not question(t)
          and (w(t) != 'had' or any(u.tag_ == 'VBN' for u in t.doc[t.i + 2:t.i + 6])) and w(nx(t)) not in {'there to'}
          and any(u.tag_ == 'MD' for u in list(after(t, 30))))
per_token('c1-were-to', lambda t: w(t) == 'were' and w(nx(t, 2)) == 'to' and w(nx(t, -1)) == 'if' and tag(nx(t, 3)) == 'VB'
          or w(t) == 'were' and w(nx(t, 1)) == 'to' and w(nx(t, -2)) == 'if' and tag(nx(t, 2)) == 'VB'
          or w(t) == 'for' and (w(nx(t, -1)) in {"n't", 'not'} and w(nx(t, -2)) in {'were', 'was', 'had', 'been'} or w(nx(t, -1)) == 'been' and w(nx(t, -2)) in NEGATIVE) and any(w(u) == 'if' for u in list(before(t, 8))))
per_token('c1-but-for', lambda t: w(t) == 'but' and w(nx(t)) == 'for' and (sentence_start(t) or w(nx(t, -1)) == ',')
          and any(w(u) in {'would', "'d", 'might', 'could'} for u in list(after(t, 20))) and not any(w(u) == 'for' for u in list(before(t))))


def cleft_it(t):
    if w(t) != 'it' or lemma(nx(t)) != 'be' and w(nx(t)) != "'s":
        return False
    rest = list(after(nx(t), 9))
    for u in rest:
        if w(u) in {'that', 'who'} and u.i > t.i + 2 and u.tag_ in {'WDT', 'WP', 'IN'}:
            focus = t.doc[t.i + 2:u.i]
            return any(x.pos_ in {'PROPN', 'PRON'} or w(x) in {'only', 'not'} for x in focus) or bool(len(focus)) and focus[0].pos_ == 'ADP'
    return False


per_token('c1-cleft-it', cleft_it)
per_token('c1-cleft-what', lambda t: w(t) in {'what', 'all'} and (sentence_start(t) or w(nx(t, -1)) in {'but', 'and', ','}) and not question(t)
          and any(w(u) in {'is', 'was', "'s"} and u.dep_ == 'ROOT' and subject(u) is not None and any(x == t for x in subject(u).subtree) for u in list(after(t, 14)))
          or w(t) == 'what' and (sentence_start(t)) and not question(t) and any(w(u) in {'is', 'was'} and u.dep_ == 'ROOT' and any(c.i < u.i and t in list(c.subtree) for c in kids(u, 'nsubj', 'csubj', 'ccomp', 'advcl', 'attr')) for u in list(after(t, 14))))
per_token('c1-emphatic-do', lambda t: w(t) in {'do', 'does', 'did'} and t.dep_ == 'aux' and tag(skip(t)) in {'VB', 'VBP'} and w(nx(t)) not in NOT and not question(t)
          and subject(t.head) is not None and subject(t.head).i < t.i and w(nx(t, -1)) not in {'so', 'neither', 'nor', 'never', 'little', 'only', 'than', 'as'} and skip(t) == t.head)
BELIEVED = words('say believe think report know consider expect allege claim rumour rumor suppose estimate understand')


def passive_reporting(t):
    if t.tag_ != 'VBN' or lemma(t) not in BELIEVED or not kids(t, 'auxpass'):
        return False
    subj = subject(t)
    if subj is not None and w(subj) == 'it' and any(c.i > t.i for c in kids(t, 'ccomp', 'csubjpass')):
        return True
    return w(nx(t)) == 'to' and tag(nx(t, 2)) == 'VB' and w(t) != 'supposed' and lemma(t) != 'expect'


per_token('c1-passive-reporting', passive_reporting)
per_token('c1-need-ing', lambda t: lemma(t) == 'need' and t.pos_ == 'VERB' and tag(nx(t)) == 'VBG' and not kids(nx(t), 'dobj'))


def causative_person(t):
    if lemma(t) not in {'have', 'get'} or t.pos_ != 'VERB':
        return False
    person = next((u for u in t.doc[t.i + 1:t.i + 4] if u.pos_ == 'PROPN' or w(u) in {'me', 'him', 'her', 'us', 'them', 'you', 'someone', 'somebody'}), None)
    if person is None:
        return False
    u = nx(person)
    if lemma(t) == 'get':
        return w(u) == 'to' and tag(nx(u)) == 'VB'
    return tag(u) == 'VB' and w(t) not in {'having'}


per_token('c1-causative-person', causative_person)
per_token('c1-subjunctive-mandative', lambda t: t.dep_ == 'ccomp' and lemma(t.head) in {'suggest', 'insist', 'demand', 'recommend', 'require', 'request', 'propose', 'ask', 'urge', 'essential', 'vital', 'important'}
          and t.tag_ in {'VB', 'VBP'} and subject(t) is not None and (w(subject(t)) in {'he', 'she', 'it'} or subject(t).tag_ in {'NN', 'NNP'} or w(t) == 'be')
          and not any(a.tag_ == 'MD' or w(a) == 'to' for a in kids(t, 'aux')))
per_token('c1-its-time', lambda t: w(t) == 'time' and (lemma(nx(t, -1)) == 'be' or w(nx(t, -1)) in {'high', 'about'} and (lemma(nx(t, -2)) == 'be' or w(nx(t, -2)) == "'s"))
          and (w(nx(t, -2)) == 'it' or w(nx(t, -3)) == 'it') and tag(nx(t, 2)) == 'VBD')
per_token('c1-as-if-as-though', lambda t: w(t) == 'as' and w(nx(t)) in {'if', 'though'} and any(u.tag_ == 'VBD' for u in t.doc[t.i + 2:t.i + 7]))
per_token('c1-ever-clauses', lambda t: w(t) in {'whoever', 'whatever', 'wherever', 'whenever', 'however', 'whichever'} and not question(t)
          and (w(t) != 'however' or tag(nx(t)) in {'JJ', 'RB'} or pos(nx(t)) in {'PRON', 'PROPN'} and not (nx(t, -1) is not None and nx(t, -1).is_punct and nx(t, -1).text != ',')))
per_token('c1-always-continuous', lambda t: w(t) in {'always', 'constantly', 'forever', 'continually'} and tag(nx(t)) == 'VBG' and any(lemma(u) == 'be' for u in list(before(t, 4))))
per_token('c1-polite-distancing', lambda t: lemma(t) in {'wonder', 'think', 'hope'} and w(nx(t, -1)) in {'was', 'were'} and t.tag_ == 'VBG' and w(nx(t, -2)) in {'i', 'we'}
          and w(nx(t)) in {'if', 'whether', 'you', 'that', 'we', 'of', 'maybe', 'perhaps', 'which', 'what', 'where', 'when', 'how', 'who', 'why'} or w(t) in {'wondered', 'wondering'} and w(nx(t, -1)) in {'i', 'we', 'just'} and w(nx(t)) in {'if', 'whether'} and any(w(u) in {'could', 'would', 'might'} for u in list(after(t, 8))))
per_token('c1-which-sentence', lambda t: w(t) == 'which' and w(nx(t, -1)) == ',' and t.dep_ in {'nsubj', 'nsubjpass'} and (
    t.head.dep_ in {'advcl', 'ccomp'} or t.head.dep_ == 'relcl' and t.head.head.pos_ in {'VERB', 'AUX', 'ADJ'}) and lemma(skip(t) if tag(skip(t)) != 'MD' else skip(skip(t))) in
    {'be', 'mean', 'make', 'surprise', 'explain', 'suggest', 'cause', 'lead', 'show', 'annoy', 'please', 'seem', 'allow', 'give', 'result', 'prove', 'help', 'leave'})
DETECTORS['c1-reported-no-backshift'] = lambda doc: (v.i for v, c in reported(doc) if v.tag_ == 'VBD' and (form(c) in {'pres', 'presperf', 'modal:will', 'modal:can'}))
per_token('c1-even-though-whereas', lambda t: w(t) in {'though', 'if'} and w(nx(t, -1)) == 'even' or w(t) == 'whereas')
THREE_PART = {tuple(item.split()) for item in ('put up with', 'look forward to', 'get on with', 'go on with', 'look down on', 'run out of', 'come up with',
    'get away with', 'keep up with', 'look out for', 'cut down on', 'catch up with', 'get along with', 'hold on to', 'look up to', 'face up to',
    'make up for', 'do away with', 'stand up for', 'break up with', 'end up with', 'get out of', 'grow out of', 'carry on with', 'check up on',
    'drop in on', 'get back to', 'go along with', 'live up to', 'miss out on', 'read up on', 'sign up for', 'walk out on')}


def splitting_phrasal(t):
    """A particle after the object, or a phrasal verb with a particle and a preposition."""
    if t.pos_ != 'VERB':
        return False
    if (lemma(t), w(nx(t)), w(nx(t, 2))) in THREE_PART:
        return True
    for c in kids(t, 'prt'):
        objects = [o for o in kids(t, 'dobj') if t.i < o.i < c.i]
        if w(c) in PARTICLES and objects and w(nx(c)) != '-' and (w(c) not in {'in', 'on', 'over'} or objects[0].pos_ == 'PRON'):
            return True
    return False


per_token('b1-splitting-phrasal', splitting_phrasal)

# ---- C2


def fronting(t):
    """An object or complement before its subject in a statement."""
    if t.dep_ not in {'dobj', 'attr', 'acomp'} or t.tag_ in {'WP', 'WDT', 'WP$', 'WRB'} or question(t):
        return False
    verb = t.head
    subj = subject(verb)
    if subj is None or not t.i < subj.i < verb.i or verb.dep_ not in {'ROOT', 'conj'}:
        return False
    first = t.left_edge
    return (sentence_start(first) or w(nx(first, -1)) in {'but', 'and', ','}) and not any(x.tag_ in {'WP', 'WDT', 'WRB', 'WP$'} or w(x) in {'how', 'what'} for x in t.subtree) and w(t) not in {'that which'}


per_token('c2-fronting', fronting)
per_token('c2-concession-inversion', lambda t: t.tag_ in {'JJ', 'RB'} and w(nx(t)) in {'as', 'though'} and w(t) not in {'as', 'just', 'so', 'much', 'even', 'such', 'soon', 'long', 'well'}
          and (sentence_start(t) or w(nx(t, -1)) == ',') and pos(nx(t, 2)) in {'PRON', 'PROPN', 'DET'} and any(u.pos_ in {'VERB', 'AUX'} for u in t.doc[t.i + 3:t.i + 7]))


def place_inversion(t):
    """Opening expression of place, then verb, then a noun subject."""
    if t.dep_ not in {'ROOT', 'conj', 'ccomp'} or t.pos_ not in {'VERB', 'AUX'} or question(t):
        return False
    subj = subject(t)
    if subj is None or subj.i < t.i or w(subj) in {'there'} or any(c.dep_ == 'expl' for c in t.children):
        return False
    first = t.left_edge
    if not sentence_start(first) or first.i >= t.i or w(first) not in words('on in at under behind beside near above below beyond across among between over along before inside outside around down up out off into from next here there'):
        return False
    return w(first) not in {'here', 'there'} and subj.pos_ in {'NOUN', 'PROPN'} and not any(u.text in {'"', '“', '”'} for u in t.doc[first.i:t.i])


per_token('c2-place-inversion', place_inversion)
per_token('c2-so-such-inversion', lambda t: w(t) in {'so', 'such'} and (sentence_start(t)) and not question(t) and (
    w(t) == 'so' and tag(nx(t)) in {'JJ', 'RB'} and w(nx(t, 2)) in AUXES or w(t) == 'such' and w(nx(t)) in {'is', 'was', 'were', 'are'}) and any(w(u) == 'that' for u in list(after(t, 20))))
per_token('c2-not-a-inversion', lambda t: w(t) == 'not' and sentence_start(t) and w(nx(t)) in {'a', 'an', 'one', 'once'} and any(w(u) in AUXES and pos(u) == 'AUX' and pos(nx(u)) in {'PRON', 'DET', 'PROPN'} for u in list(after(t, 6))[2:]))
per_token('c2-nor-inversion', lambda t: w(t) in {'nor', 'neither'} and w(nx(t)) in AUXES and pos(nx(t, 2)) in {'PRON', 'PROPN', 'DET'}
          and not (nx(t, 3) is not None and nx(t, 3).is_punct))
NOMINAL = re.compile(r'(tion|sion|ment|ance|ence|al|ure|ery|sis)$')
NOT_NOMINAL = words('''moment apartment government department question station nation region section position condition tradition mention
animal hospital capital festival journal material metal sentence science silence audience conference evidence sequence distance instance
ambulance balance entrance insurance nature picture furniture temperature creature adventure culture agriculture literature figure pleasure
measure treasure future feature gallery grocery bakery delivery battery mystery nursery cemetery surgery scenery machinery basis crisis
essence consequence duration option reputation exhibition illusion competition appearance proportion pressure vision collection foundation environment document instrument element monument comment segment garment ointment pavement basement equipment parliament fragment supplement
nation population generation version mansion pension passion profession occasion dimension million billion fraction portion ration''')
per_token('c2-nominalisation', lambda t: t.pos_ == 'NOUN' and NOMINAL.search(w(t)) and t.lemma_.lower() not in NOT_NOMINAL and w(nx(t)) == 'of'
          and any(w(c) in {'the', 'his', 'her', 'their', 'its', 'this', 'our', 'my', 'your'} or c.tag_ == 'POS' for x in kids(t, 'det', 'poss') for c in [x]))
per_token('c2-that-clause-subject', lambda t: w(t) == 'that' and t.dep_ == 'mark' and (t.head.dep_ in {'csubj', 'csubjpass'} or w(nx(t, -1)) in {'fact'} and w(nx(t, -2)) == 'the'))
per_token('c2-for-to-clause', lambda t: w(t) == 'for' and any(w(u) == 'to' and tag(nx(u)) == 'VB' and nx(u).dep_ in {'xcomp', 'ccomp', 'csubj', 'advcl', 'relcl', 'acl'} for u in t.doc[t.i + 2:t.i + 6])
          and pos(nx(t)) in {'PRON', 'DET', 'NOUN', 'PROPN'} and (sentence_start(t) and any(w(u) in {'is', 'was', 'would'} for u in list(after(t, 15)))
          or tag(nx(t, -1)) in {'JJ', 'JJR'} and any(lemma(u) == 'be' or w(u) in {'make', 'made', 'find', 'found'} for u in list(before(t, 6)))))
per_token('c2-possessive-ing', lambda t: t.tag_ == 'VBG' and (pos(nx(t, -1)) == 'PRON' and nx(t, -1).tag_ in {'PRP$'} and t.dep_ in {'dobj', 'pobj', 'nsubj', 'csubj', 'pcomp', 'xcomp', 'ccomp'}
          or w(nx(t, -1)) in {'me', 'him', 'them', 'us', 'her'} and lemma(nx(t, -2)) in {'mind', 'imagine', 'remember', 'hate', 'like', 'enjoy', 'about', 'of', 'appreciate', 'stand', 'bear', 'prevent', 'without'}
          or nx(t, -1) is not None and nx(t, -1).tag_ == 'POS' and t.dep_ in {'pobj', 'dobj', 'nsubj', 'pcomp', 'csubj'}))


def participle_clause(t):
    """A sentence opened by an -ing or having + participle clause whose subject is that of the main clause."""
    if t.tag_ != 'VBG' or not sentence_start(t) or w(nx(t, -1)) in {'-', '–', ':'} or t.dep_ == 'amod' or tag(nx(t)) == 'NNS' and nx(t) == t.head or t.dep_ not in {'advcl', 'aux', 'dep', 'acl', 'prep', 'ROOT', 'amod'}:
        return False
    if w(t) in {'judging', 'according', 'including', 'following', 'regarding', 'concerning', 'considering', 'depending', 'talking', 'speaking'}:
        return False
    head = t.head
    if t.dep_ == 'ROOT':
        return False
    rest = list(after(t, 25))
    return any(u.text == ',' for u in rest) and not kids(t, 'nsubj')


per_token('c2-participle-clauses', participle_clause)


def past_participle_clause(t):
    if t.tag_ != 'VBN' or kids(t, 'aux', 'auxpass', 'nsubj', 'nsubjpass') or t.dep_ not in {'advcl', 'acl', 'dep', 'ROOT', 'prep', 'amod'}:
        return False
    first = t
    if w(nx(t, -1)) in {'when', 'if', 'although', 'though', 'once', 'unless', 'while', 'until'}:
        first = nx(t, -1)
        return sentence_start(first) or w(nx(first, -1)) in {',', 'and', 'but'} or True
    return sentence_start(first) and t.dep_ in {'advcl', 'acl', 'dep'} and any(u.text == ',' for u in list(after(t, 20)))


per_token('c1-past-participle-clauses', past_participle_clause)
per_token('c2-absolute-with', lambda t: w(t) == 'with' and any(c.tag_ in {'VBG', 'VBN'} and c.dep_ in {'pcomp', 'advcl', 'acl', 'ccomp'} and any(x.i < c.i and x.pos_ in {'NOUN', 'PRON', 'PROPN'} for x in t.doc[t.i + 1:c.i]) and not any(x.text == ',' or w(x) == 'if' for x in t.doc[t.i + 1:c.i])
          for c in [u for u in t.doc[t.i + 2:t.i + 7] if u.head == t or u.head.head == t]) and (sentence_start(t) or w(nx(t, -1)) == ',')
          or w(t) == 'with' and t.dep_ == 'mark' and w(t.head).endswith(('ing', 'ed')) and t.head.i > t.i and bool(kids(t.head, 'nsubj', 'nsubjpass'))
          or t.tag_ in {'VBG', 'VBN'} and t.dep_ == 'advcl' and kids(t, 'nsubj', 'nsubjpass') and not kids(t, 'aux', 'auxpass', 'mark') and w(nx(t.left_edge, -1)) == ',')
per_token('c2-was-to', lambda t: w(t) in {'was', 'were'} and (w(nx(t)) == 'to' and tag(nx(t, 2)) == 'VB' or w(nx(t)) in NEGATIVE and w(nx(t, 2)) == 'to' and tag(nx(t, 3)) == 'VB')
          and (w(nx(t, -1)) in {'i', 'you', 'he', 'she', 'it', 'we', 'they'} or pos(nx(t, -1)) in {'NOUN', 'PROPN'})
          and (subject(t) is None or subject(t).lemma_.lower() not in words('aim goal plan idea purpose job thing task way step dream intention solution objective answer option')))
per_token('c2-be-to', lambda t: w(t) in {'am', 'is', 'are', "'re", "'m"} and w(nx(t)) in {'to', 'not'} and tag(skip(t) if w(skip(t)) != 'to' else nx(skip(t))) == 'VB' and w(skip(t)) == 'to'
          and subject(t) is not None and w(subject(t)) not in {'what', 'all'} and subject(t).lemma_.lower() not in words('aim goal plan idea purpose job thing task way step dream intention solution objective answer option be'))
per_token('c2-infinitive-outcome', lambda t: w(t) == 'only' and w(nx(t)) == 'to' and tag(nx(t, 2)) == 'VB' and w(nx(t, -1)) == ',')
per_token('c2-formulaic-subjunctive', lambda t: w(t) == 'be' and w(nx(t, 1)) == 'that' and w(nx(t, 2)) == 'as'
          or w(t) in {'may'} and sentence_start(t) and not question(t)
          or w(t) in {'come'} and w(nx(t)) == 'what' and w(nx(t, 2)) == 'may'
          or w(t) in {'save', 'bless', 'forbid'} and w(nx(t, -1)) in {'god', 'heaven'}
          or w(t) in {'suffice', 'far'} and (w(nx(t)) == 'it' and w(t) == 'suffice' or w(nx(t, 1)) == 'be' and w(nx(t, 2)) == 'it')
          or w(t) == 'so' and w(nx(t)) == 'be' and w(nx(t, 2)) == 'it'
          or w(t) == 'long' and w(nx(t)) == 'live')
per_token('c2-lest-for-fear', lambda t: w(t) == 'lest' or w(t) == 'fear' and w(nx(t, -1)) == 'for' and w(nx(t)) in {'that', 'of'}
          or w(t) == 'case' and w(nx(t, -1)) == 'in' and w(nx(t)) not in {'of', ',', '.'} and pos(nx(t)) in {'PRON', 'DET', 'PROPN', 'NOUN'})
per_token('c2-would-sooner', lambda t: w(t) == 'sooner' and w(nx(t, -1)) in {'would', "'d"})
per_token('c2-formal-condition-links', lambda t: w(t) == 'condition' and w(nx(t, -1)) == 'on' and w(nx(t)) == 'that'
          or w(t) == 'event' and w(nx(t, -1)) == 'the' and w(nx(t, -2)) == 'in' and w(nx(t)) in {'that', 'of'}
          or w(t) == 'assuming' and t.dep_ in {'mark', 'advcl', 'prep'})
per_token('c2-albeit-notwithstanding', lambda t: w(t) in {'albeit', 'notwithstanding'} or w(t) == 'much' and w(nx(t)) == 'as' and (sentence_start(t) or w(nx(t, -1)) == ',') and pos(nx(t, 2)) in {'PRON', 'PROPN'})
per_token('c2-as-so', lambda t: w(t) == 'as' and sentence_start(t) and any(w(u) == 'so' and w(nx(u, -1)) == ',' and w(nx(u)) in AUXES | {'too'} for u in list(after(t, 30))))
per_token('c2-emphatic-question-words', lambda t: w(t) in {'whatever', 'whoever', 'wherever', 'however', 'whyever'} and sentence_start(t) and question(t) and w(nx(t)) in AUXES
          or w(t) == 'earth' and w(nx(t, -1)) == 'on' and w(nx(t, -2)) in {'what', 'why', 'how', 'who', 'where'}
          or w(t) == 'how' and w(nx(t)) == 'come')


# 'She asked how deep it was' is an indirect question; 'she noticed how quiet it was' is an exclamation.
ASKING = words('ask wonder know tell say explain show check see learn discuss decide depend describe measure determine understand find estimate work on about of')


def exclamative(t):
    if w(t) not in {'how', 'what'}:
        return False
    if any(lemma(nx(t, -back)) in ASKING for back in (1, 2) if nx(t, -back) is not None):
        return False
    if w(t) == 'what':
        if w(nx(t)) not in {'a', 'an'} or w(nx(t, 2)) in {'lot', 'few', 'little'}:
            return False
    elif tag(nx(t)) not in {'JJ', 'RB'} or w(nx(t)) in {'much', 'many', 'long', 'far', 'often', 'old'} or not (pos(nx(t, 2)) in {'PRON', 'DET', 'PROPN'} or nx(t, 2) is not None and nx(t, 2).text == '!'):
        return False
    return not question(t)


per_token('c2-exclamative-clauses', exclamative)
def ellipsis(t):
    """A sentence that starts with a verb whose subject or auxiliary is left out."""
    if not sentence_start(t) or subject(t) is not None or pos(nx(t)) == 'PROPN' or t.dep_ != 'ROOT':
        return False
    if w(t) in {'got', 'sounds', 'looks', 'seems', 'gotta', 'wanna', 'been'}:
        return True
    return question(t) and (w(t) in {'want', 'need'} or t.tag_ in {'VBG', 'VBN'} and not kids(t, 'aux', 'auxpass'))


per_token('c2-informal-ellipsis', ellipsis)
per_token('c2-worth-no-use', lambda t: w(t) == 'worth' and tag(nx(t)) == 'VBG' or w(t) in {'use', 'good', 'point'} and w(nx(t, -1)) == 'no' and tag(nx(t)) == 'VBG')

UNMEASURED = {
    'c1-will-would-volition': 'insistence or typical behaviour looks like any other will or would',
    'c1-should-probability': 'probability and advice have the same form',
    'c2-narrative-present-this': 'historic present and a new this + noun are told apart only by meaning',
}
PRECISION = {
    'a1-be-present': (12, 12), 'a1-present-simple': (12, 12), 'a1-present-simple-negative': (12, 12), 'a1-present-simple-questions': (12, 12),
    'a1-wh-questions': (11, 12), 'a1-present-continuous': (10, 12), 'a1-past-be': (12, 12), 'a1-past-simple': (12, 12),
    'a1-imperative': (10, 12), 'a1-can-ability': (10, 12), 'a1-there-is-are': (11, 12), 'a1-have-got': (12, 12),
    'a1-subject-object-pronouns': (12, 12), 'a1-possessive-determiners': (12, 12), 'a1-possessive-s': (12, 12), 'a1-demonstratives': (12, 12),
    'a1-articles': (12, 12), 'a1-plurals': (12, 12), 'a1-some-any-much-many': (12, 12), 'a1-adjectives': (12, 12),
    'a1-very': (12, 12), 'a1-frequency-adverbs': (12, 12), 'a1-place-prepositions': (12, 12), 'a1-time-prepositions': (12, 12),
    'a1-and-but-or': (12, 12), 'a1-because': (12, 12), 'a1-impersonal-it': (11, 12), 'a2-past-simple-negative-question': (12, 12),
    'a2-past-continuous': (12, 12), 'a1-going-to': (12, 12), 'a2-will-predictions': (10, 12), 'a2-will-offers-decisions': (11, 12),
    'a2-could-past-ability': (11, 12), 'a2-have-to': (12, 12), 'a2-must-mustnt': (12, 12), 'a2-should-advice': (11, 12),
    'a2-comparatives': (12, 12), 'a2-superlatives': (12, 12), 'a2-adverbs-manner': (12, 12), 'a2-countable-quantifiers': (12, 12),
    'a2-too-very': (12, 12), 'a2-indefinite-pronouns': (12, 12), 'a2-reflexive-pronouns': (12, 12), 'a2-ditransitive': (10, 12),
    'a2-want-would-like-to': (12, 12), 'a2-like-ing': (12, 12), 'a2-infinitive-purpose': (10, 12), 'a2-so-result': (11, 12),
    'a2-when-clauses': (12, 12), 'a2-sequence-adverbs': (12, 12), 'a2-ed-ing-adjectives': (12, 12), 'b1-present-perfect-for-since': (10, 12),
    'b1-past-perfect': (10, 12), 'a2-zero-conditional': (10, 12), 'b1-first-conditional': (11, 12), 'b1-reported-statements': (11, 12),
    'b1-reported-questions-commands': (12, 12), 'b1-indirect-questions': (10, 12), 'a2-that-clauses': (11, 12), 'b1-relative-defining': (12, 12),
    'b1-relative-where-when': (12, 12), 'b1-passive-present-past': (12, 12), 'b1-may-might': (12, 12), 'b1-verb-to-infinitive': (11, 12),
    'b1-verb-object-infinitive': (12, 12), 'b1-ing-subject-preposition': (12, 12), 'b1-adjective-infinitive': (11, 12), 'b1-as-as': (12, 12),
    'b1-although': (12, 12), 'a2-sense-verbs': (12, 12), 'a2-phrasal-verbs': (12, 12), 'b1-passive-modal': (12, 12),
    'b2-passive-perfect-continuous': (12, 12), 'b2-passive-ing': (12, 12), 'b2-relative-non-defining': (12, 12), 'b1-relative-omission': (11, 12),
    'b1-reduced-relative': (11, 12), 'b2-reporting-verbs': (11, 12), 'b2-verb-meaning-change': (12, 12), 'b2-make-let': (12, 12),
    'c2-absolute-with': (18, 20), 'c1-cleft-it': (11, 12), 'c1-emphatic-do': (12, 12), 'b1-splitting-phrasal': (12, 12), 'c2-nominalisation': (12, 12),
    'c2-participle-clauses': (11, 12), 'c1-past-participle-clauses': (12, 12),
}
BELOW = {
    'a2-past-simple-negative-question': (12, 12), 'a1-going-to': (12, 12), 'a2-must-mustnt': (3, 3),
    'a2-adverbs-manner': (12, 12), 'a2-countable-quantifiers': (12, 12), 'a2-ditransitive': (8, 10),
    'a2-want-would-like-to': (12, 12), 'a2-like-ing': (5, 5), 'a2-sequence-adverbs': (12, 12),
    'a2-ed-ing-adjectives': (8, 8), 'a2-zero-conditional': (10, 10), 'b1-reported-questions-commands': (6, 6),
    'a2-that-clauses': (11, 12), 'b1-verb-to-infinitive': (8, 9), 'b1-verb-object-infinitive': (8, 8),
    'b1-adjective-infinitive': (11, 12), 'a2-sense-verbs': (12, 12), 'a2-phrasal-verbs': (11, 12),
    'b1-passive-modal': (12, 12), 'b2-relative-non-defining': (12, 12), 'b1-relative-omission': (10, 12),
    'b1-reduced-relative': (11, 12), 'b2-reporting-verbs': (12, 12), 'b2-verb-meaning-change': (12, 12),
    'b2-make-let': (12, 12), 'c1-emphatic-do': (5, 5), 'b1-splitting-phrasal': (9, 10),
    'c2-nominalisation': (11, 12), 'c2-participle-clauses': (10, 12), 'c1-past-participle-clauses': (11, 12),
}
