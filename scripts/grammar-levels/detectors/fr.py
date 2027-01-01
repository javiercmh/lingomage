"""French detectors for topics.py: one function per topic of data/grammar-topics/fr.json, giving a token index per use.

The tagger of fr_core_news_md often misses the mood and tense of French verbs, so verb forms are read from closed lists
(être, avoir, irregular stems) and from endings checked against the lemma. Text is matched in lower case with straight
apostrophes; both changes keep the character offsets.
"""
import functools
import re

DETECTORS = {}


def words(text):
    return frozenset(text.split())


# ---- text, sentences, regular expressions

@functools.lru_cache(maxsize=None)
def low(doc):
    return doc.text.lower().replace('’', "'").replace('\xa0', ' ')


@functools.lru_cache(maxsize=None)
def starts(doc):
    return {token.idx: token.i for token in doc}


def at(doc, char):
    span = doc.char_span(char, char + 1, alignment_mode='expand')
    return span.start if span else None


def rx(*patterns, keep=None):
    """Token at the start of group `x` (or of the match) for each match; `keep(doc, i)` filters."""
    compiled = [re.compile(pattern.replace('~', r"[^.!?;:\n]")) for pattern in patterns]

    def detect(doc):
        for pattern in compiled:
            for match in pattern.finditer(low(doc)):
                i = at(doc, match.start('x' if 'x' in pattern.groupindex else 0))
                if i is not None and (keep is None or keep(doc, i)):
                    yield i
    return detect


def text(doc, i):
    return low(doc)[doc[i].idx:doc[i].idx + len(doc[i])] if 0 <= i < len(doc) else ''


def boundary(doc, i):
    word = text(doc, i)
    return not word or '\n' in word or word in {'.', '!', '?', '…', ':', ';', '...', '«', '»', '"'}


def sentences(doc):
    first = 0
    for i in range(len(doc)):
        if boundary(doc, i):
            if i > first:
                yield first, i + 1
            first = i + 1
    if first < len(doc):
        yield first, len(doc)


# ---- verb forms

ETRE = {
    'pres': words('suis es est sommes êtes sont'), 'impf': words('étais était étions étiez étaient'),
    'fut': words('serai seras sera serons serez seront'), 'cond': words('serais serait serions seriez seraient'),
    'subj': words('sois soit soyons soyez soient'), 'ps': words('fus fut fûmes fûtes furent'),
    'subjimpf': words('fusse fusses fût fussions fussiez fussent'), 'inf': words('être'), 'part': words('été'), 'prp': words('étant'),
}
AVOIR = {
    'pres': words('ai as a avons avez ont'), 'impf': words('avais avait avions aviez avaient'),
    'fut': words('aurai auras aura aurons aurez auront'), 'cond': words('aurais aurait aurions auriez auraient'),
    'subj': words('aie aies ait ayons ayez aient'), 'ps': words('eus eut eûmes eûtes eurent'),
    'subjimpf': words('eusse eusses eût eussions eussiez eussent'), 'inf': words('avoir'), 'part': words('eu'), 'prp': words('ayant'),
}
AUX = {form: (verb, tense) for verb, table in (('être', ETRE), ('avoir', AVOIR)) for tense, forms in table.items() for form in forms}
SUBJECTS = words("je j' tu il elle on nous vous ils elles c' ce ça cela qui -je -tu -il -elle -on -nous -vous -ils -elles")
CLITICS = words("ne n' me m' te t' se s' le la les l' lui leur y en nous vous -t")
FUTURE_STEMS = r'(ser|aur|ir|fer|pourr|voudr|devr|saur|viendr|tiendr|verr|enverr|faudr|vaudr|courr|mourr|recevr|apercevr|pleuvr|cueiller|assiér)'
NOT_VERB = words("mais jamais français anglais portugais japonais frais vrais mauvais palais relais marais lait fait faits trait traits "
                 "parfait parfaits souhait extrait portrait retrait attrait forfait bienfait jouet désormais biais dais ais")
# present tenses that end like an imperfect
PRESENT_AIS = re.compile(r"^(vais|(re|dé|satis|sur|contre)?fais|(re|dé|satis|sur|contre)?fait|sais|sait|(re|mé)?connais|(re|mé)?connaît|(com|dé)?plais|(com|dé)?plaît|tais|tait|(com|dis|ap|trans)?parais|(com|dis|ap|trans)?paraît|nais|naît|laisse|traits?|(sous|dis|ex|abs|soustr)?trais|(sous|dis|ex|abs)?trait)$")
PS = {
    'faire': 'fis fit fîmes fîtes firent', 'venir': 'vins vint vînmes vîntes vinrent', 'prendre': 'pris prit prîmes prirent',
    'mettre': 'mis mit mîmes mirent', 'voir': 'vis vit vîmes virent', 'pouvoir': 'pus put pûmes purent', 'devoir': 'dus dut dûmes durent',
    'vouloir': 'voulus voulut voulûmes voulurent', 'savoir': 'sus sut sûmes surent', 'dire': 'dit dîmes dirent',
    'vivre': 'vécus vécut vécûmes vécurent', 'mourir': 'mourus mourut moururent', 'naître': 'naquis naquit naquirent',
    'croire': 'crus crut crûmes crurent', 'lire': 'lus lut lûmes lurent', 'connaître': 'connus connut connurent',
    'recevoir': 'reçus reçut reçurent', 'écrire': 'écrivis écrivit écrivirent', 'plaire': 'plut plurent', 'taire': 'tut turent', 'boire': 'but burent',
}
PS_FORMS = {form: lemma for lemma, forms in PS.items() for form in forms.split()}
PS_PREFIXED = re.compile(r"^(re|de|par|sur|ad|pro|con|inter|com|ap|sou|per|main|ob|abs|entre|satis|dé|re?pré)(vint|vinrent|tint|tinrent|prit|prirent|mit|mirent|fit|firent)$|^(tint|tinrent)$")
FINIR = words('finir choisir réussir réfléchir grandir grossir maigrir rougir obéir remplir punir saisir agir réagir établir fournir '
              'réunir bâtir guérir nourrir applaudir ralentir envahir accomplir définir franchir jaillir surgir vieillir rajeunir unir subir trahir '
              'avertir investir garantir enrichir élargir embellir approfondir assouplir blanchir démolir éblouir emplir engloutir frémir gémir')
SUBJ_FORMS = words('sois soit soyons soyez soient aie aies ait ayons ayez aient puisse puisses puissions puissiez puissent fasse fasses fassions '
                   'fassiez fassent aille ailles aillent sache saches sachions sachiez sachent veuille veuilles veuillent vienne viennes viennent '
                   'tienne tiennes prenne prennes prennent vaille vaillent faille '
                   'devienne deviennes deviennent revienne reviennes reviennent dise dises mette mettes lise écrive boive reçoive connaisse suive parte dorme attende rende réponde perde construise conduise meure')


@functools.lru_cache(maxsize=None)
def tenses(doc):
    return tuple(tense_of(doc, i) for i in range(len(doc)))


def subject_before(doc, i):
    j = i - 1
    while j >= 0 and j > i - 4 and text(doc, j) in CLITICS and text(doc, j) not in SUBJECTS:
        j -= 1
    return text(doc, j) in SUBJECTS


def lemma(doc, i):
    return doc[i].lemma_.lower()


def verbish(doc, i):
    return doc[i].pos_ in {'VERB', 'AUX'} or subject_before(doc, i)


def tense_of(doc, i):
    """pres, impf, fut, cond, ps, subj, subjimpf, imp, inf, part, prp or None."""
    word, token = text(doc, i), doc[i]
    previous = text(doc, i - 1)
    if not word or not word[-1].isalpha() or word in {'y', 'en', 'se', 'me', 'te', 'le', 'la', 'les', 'lui', 'il', 'je', 'tu', 'on', 'nous', 'vous', 'elle'}:
        return None
    if word in AUX:
        if word in {'as', 'a', 'es', 'est', 'été', 'avions', 'suis'} and (token.pos_ in {'NOUN', 'PROPN'} and not subject_before(doc, i)):
            return None
        return AUX[word][1]
    if word in NOT_VERB and not subject_before(doc, i):
        return None
    if previous in words("le la les un une des ce cette mon ton son ma ta sa notre votre leur mes tes ses du au") and token.pos_ not in {'VERB', 'AUX'}:
        return None
    verb = verbish(doc, i)
    if 'Inf' in token.morph.get('VerbForm') and re.search(r'(er|ir|re)$', word):
        return 'inf'
    if not verb:
        return None
    base = lemma(doc, i)
    stem = base[:-1] if base.endswith('re') else base
    found = re.match(r'(.*r)(ais|ait|ions|iez|aient|ai|as|a|ons|ez|ont)$', word)
    if found:
        root, ending = found.groups()
        accented = re.sub(r'[eé](?=[^aeéè]+er$)', 'è', stem)
        if root in {stem, accented} or re.search(FUTURE_STEMS + '$', root) and (subject_before(doc, i) or token.pos_ in {'VERB', 'AUX'}) or 'Fut' in token.morph.get('Tense'):
            if not (base.endswith(('rer', 'rir')) and root == base[:-2]):
                return 'cond' if ending in {'ais', 'ait', 'ions', 'iez', 'aient'} else 'fut'
    if re.search(r'(ais|ait|ions|iez|aient)$', word) and len(word) > 4 and not PRESENT_AIS.match(word) and word not in NOT_VERB and word != base:
        if not (word.endswith('ions') and (token.pos_ == 'NOUN' or not subject_before(doc, i))) and not (word.endswith('ait') and previous in AUX and AUX[previous][0] in {'avoir', 'être'}):
            return 'impf'
    if re.search(r'(ât|înt|ût|ît)$', word) and not re.search(r'(plaît|naît|raît|goût|coût|août|voût|croît|maît|boît|toît)$', word) and subject_or_que(doc, i):
        return 'subjimpf'
    if base.endswith('er') and len(base) > 3 and not re.search(r'è\w+a$', word):
        root = base[:-2]
        if word in {root + 'èrent', root + 'a', root + 'âmes', root + 'âtes'} or root.endswith(('g', 'c')) and word in {root + 'ea', root[:-1] + 'ça'}:
            return 'ps' if not previous.startswith(('à', 'de')) else None
    if word in PS_FORMS and not (word == 'durent' and base == 'durer') and (subject_before(doc, i) or token.pos_ == 'VERB') and previous not in AUX | dict.fromkeys(('bien', 'très', 'peu', 'moins', 'plus')):
        if PS_FORMS[word] == 'dire' and word == 'dit':
            return 'ps' if 'Past' in token.morph.get('Tense') and 'Fin' in token.morph.get('VerbForm') else participle_or_present(doc, i)
        if word not in {'pris', 'mis', 'vis', 'vit', 'sus', 'plus', 'but', 'put', 'reçus'} or 'Past' in token.morph.get('Tense') and 'Fin' in token.morph.get('VerbForm'):
            return 'ps'
    if PS_PREFIXED.match(word) and previous not in AUX and token.pos_ == 'VERB':
        return 'ps'
    if base.endswith('re') and base.endswith(('dre',)) and word in {base[:-2] + 'it', base[:-2] + 'irent'} and previous not in AUX:
        return 'ps'
    if base.endswith('ir') and base not in FINIR and word in {base[:-2] + 'it', base[:-2] + 'irent'} and not base.endswith('oir') and previous not in AUX and subject_before(doc, i):
        return 'ps'
    if is_participle(doc, i):
        return 'part'
    if word.endswith('ant') and ('Part' in token.morph.get('VerbForm') or token.pos_ == 'VERB'):
        return 'prp'
    if re.search(r'(er|ir|oir|re)$', word) and word == base:
        return 'inf'
    if word in SUBJ_FORMS and previous != 'le':
        return 'subj'
    return 'pres' if token.pos_ in {'VERB', 'AUX'} or subject_before(doc, i) else None


def subject_or_que(doc, i):
    return subject_before(doc, i) or any(text(doc, j) in {'que', "qu'"} for j in range(max(0, i - 5), i))


def participle_or_present(doc, i):
    return 'part' if text(doc, i - 1) in AUX else 'pres'


def is_participle(doc, i):
    word, token = text(doc, i), doc[i]
    if word in {'été', 'eu', 'né', 'née', 'nés', 'mort', 'morte', 'morts'}:
        return True
    if not re.search(r'(é|ée|és|ées|i|ie|is|ies|it|ite|its|ites|u|ue|us|ues|ert|erte|erts|int|inte|eint|einte|aint|ainte|ait|aite|ous|os|ose|lu)$', word) or len(word) < 2:
        return False
    if text(doc, i - 1) in AUX and AUX[text(doc, i - 1)][0] == 'être' and re.match(r'(allée?s?|(re)?venue?s?|devenue?s?|arrivée?s?|(re)?partie?s?|(r)?entrée?s?|(res)?sortie?s?|(re)?montée?s?|(re)?descendue?s?|restée?s?|tombée?s?|retournée?s?|mariée?s?)$', word):
        return True
    return 'Part' in token.morph.get('VerbForm') or text(doc, i - 1) in AUX and token.pos_ == 'VERB'


def participle(doc, i):
    """Index of the participle that the auxiliary at i takes, past adverbs, negation and inverted subjects."""
    skip = words("un peu pas plus jamais rien bien déjà toujours tout encore vraiment aussi enfin même trop beaucoup souvent peut-être pu -t -il -elle -on -ils -elles -je -tu -nous -vous donc sans doute pas")
    for j in range(i + 1, min(i + 6, len(doc))):
        if text(doc, j) != 'pu' and is_participle(doc, j):
            return j
        if text(doc, j) == 'pu':
            return j
        if text(doc, j) not in skip and doc[j].pos_ not in {'ADV'}:
            return None
    return None


ETRE_VERBS = words('aller venir arriver partir entrer sortir monter descendre naître mourir rester tomber retourner devenir revenir rentrer parvenir survenir intervenir repartir ressortir remonter redescendre')


def moves(doc, i):
    word = text(doc, i)
    return lemma(doc, i) in ETRE_VERBS or bool(re.match(r'(allée?s?|(re|de|par|sur|inter)?venue?s?|arrivée?s?|(re)?partie?s?|(r)?entrée?s?|(res)?sortie?s?|(re)?montée?s?|(re)?descendue?s?|née?s?|morte?s?|restée?s?|tombée?s?|retournée?s?)$', word))


def pronominal(doc, i):
    """The auxiliary être at i has a reflexive pronoun: *je me suis*, *il s'est*."""
    back = [text(doc, j) for j in range(max(0, i - 4), i)]
    if any(word in {"s'", 'se', "m'", 'me', "t'", 'te'} for word in back[-3:]):
        return True
    for person in ('nous', 'vous'):
        if back[-1:] == [person] and (back[-2:-1] == [person] or back[-3:] == [person, 'ne', person]):
            return True
    return False


@functools.lru_cache(maxsize=None)
def compounds(doc):
    """(auxiliary index, auxiliary verb, tense of the auxiliary, participle index, kind: avoir, moved, reflexive, passive)."""
    result, found = [], tenses(doc)
    for i in range(len(doc)):
        word = text(doc, i)
        if word not in AUX or found[i] is None:
            continue
        verb, tense = AUX[word]
        j = participle(doc, i)
        if j is None or text(doc, j) == 'été' and verb == 'être':
            continue
        if verb == 'avoir':
            kind = 'avoir'
            if text(doc, j) == 'été':
                k = participle(doc, j)
                if k is not None:
                    kind, j = 'passive', k
        else:
            kind = 'reflexive' if pronominal(doc, i) else 'moved' if moves(doc, j) else 'passive'
        result.append((i, verb, tense, j, kind))
    return tuple(result)


def compound(tense, kinds=('avoir', 'moved', 'reflexive'), also=lambda doc, i, j: True):
    """Compound forms; a passive counts only with *été* (*aura été fait*), not *sera fait*."""
    return lambda doc: (i for i, verb, found, j, kind in compounds(doc) if found == tense and kind in kinds and not (kind == 'passive' and verb == 'être') and also(doc, i, j))


def simple(*kinds, also=lambda doc, i: True):
    """Finite verbs in these tenses that are not auxiliaries of a compound form."""
    def detect(doc):
        auxiliaries = {item[0] for item in compounds(doc)}
        return (i for i, tense in enumerate(tenses(doc)) if tense in kinds and i not in auxiliaries and also(doc, i))
    return detect


def next_verb(doc, start, limit=7):
    """The first finite verb after `start`, inside the clause."""
    found = tenses(doc)
    for j in range(start, min(start + limit, len(doc))):
        if boundary(doc, j) or text(doc, j) == ',' and j == start:
            return None
        if found[j] and found[j] not in {'inf', 'part', 'prp'}:
            return j
    return None


def trigger(pattern, ok=lambda tense: True, limit=9):
    """The verb of the clause that the matched words open; `ok` judges its tense."""
    compiled = re.compile(pattern.replace('~', r"[^.!?;:,\n]"))

    def detect(doc):
        for match in compiled.finditer(low(doc)):
            end = at(doc, match.end() - 1)
            if end is None:
                continue
            j = next_verb(doc, end + 1, limit)
            if j is not None and ok(tenses(doc)[j]):
                yield j
    return detect


QUE = r"(que\b|qu')"
subjunctive_like = {'subj', 'pres', 'subjimpf'}.__contains__


def infinitive(doc, i):
    return bool(re.search(r'(er|ir|re|oir)$', text(doc, i))) and (tenses(doc)[i] == 'inf' or doc[i].pos_ in {'VERB', 'AUX'})


def then_infinitive(doc, i, skip=3):
    for j in range(i + 1, min(i + 2 + skip, len(doc))):
        if infinitive(doc, j):
            return j
        if text(doc, j) not in CLITICS and doc[j].pos_ not in {'ADV', 'PRON'}:
            return None
    return None


def before_infinitive(lemmas, forms, link=()):
    """A form of one of these verbs, then (a linking word and) an infinitive."""
    forms = re.compile(forms)

    def detect(doc):
        for i in range(len(doc)):
            if forms.fullmatch(text(doc, i)) and (lemma(doc, i) in lemmas or forms.fullmatch(text(doc, i))):
                j = i + 1
                while text(doc, j) in {'pas', 'plus', 'jamais', 'aussi', 'bien', '-t', '-il', '-elle', '-vous', '-tu', 'donc', 'vraiment', 'encore', 'toujours', 'rien'}:
                    j += 1
                if link:
                    if text(doc, j) not in link:
                        continue
                    j += 1
                while text(doc, j) in CLITICS:
                    j += 1
                if j < len(doc) and infinitive(doc, j):
                    yield i
    return detect


ALLER_PRES = r'vais|vas|va|allons|allez|vont'
ALLER_IMPF = r'allais|allait|allions|alliez|allaient'
MODALS = r'dois|doit|devons|devez|doivent|peux|peut|pouvons|pouvez|peuvent|veux|veut|voulons|voulez|veulent'
VENIR_PRES = r'viens|vient|venons|venez|viennent'


# ---- A1

def etre_avoir(doc):
    return (i for i, tense in enumerate(tenses(doc)) if tense == 'pres' and text(doc, i) in AUX and participle(doc, i) is None and text(doc, i - 1) not in {'y', '-t', 'en'})


def er_verbs(doc):
    return (i for i in simple('pres')(doc) if lemma(doc, i).endswith('er') and text(doc, i) not in AUX and re.search(r'(e|es|ons|ez|ent)$', text(doc, i)) or tenses(doc)[i] == 'pres' and lemma(doc, i) in {'faire', 'aller', 'prendre', 'venir'} and text(doc, i) not in AUX and participle(doc, i) is None)


DETECTORS['a1-present-etre-avoir'] = etre_avoir
DETECTORS['a1-present-er-verbs'] = er_verbs
DETECTORS['a1-cest-ce-sont'] = rx(r"\b(c'est|ce sont) (?=(un|une|des|le|la|les|l'|mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|votre|vos|leur|leurs|moi|toi|lui|elle|nous|vous|eux|elles)\b)(?!~{0,60}?(\bqui\b|\bque\b|\bqu'))",
                                  r"\b(c'est|ce sont) ", keep=lambda doc, i: doc[i + 2:i + 3].text[:1].isupper() or re.match(r"(c'|ce )(est|sont) (un|une|des|le|la|les|l'|mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|votre|vos|leurs?|moi|toi|lui|elle|nous|vous|eux|elles)\b(?![^.!?;:\n]{0,60}?(\bqui\b|\bque\b|\bqu'))", low(doc)[doc[i - 1].idx if text(doc, i - 1) in {"c'", 'ce'} else doc[i].idx:]) is not None)
DETECTORS['a1-il-y-a'] = rx(r"\b(il y a|il y avait|il n'y a|y a-t-il|il y en a)\b(?! (~{0,14})\b(ans?|mois|semaines?|jours?|heures?|minutes?|siècles?|longtemps|décennies?)\b)")
DETECTORS['a1-cetait'] = rx(r"\bc'était\b(?! (à|de|que|qu'|pas que|pas de) )(?! (lui|elle|moi) qui)", keep=lambda doc, i: not is_participle(doc, i + 2) or doc[i + 2].pos_ == 'ADJ')
DETECTORS['a1-near-future'] = before_infinitive({'aller'}, ALLER_PRES)
FEW_VERBS = re.compile(r'(été|eu|fait|faite|dit|vu|vue|pris|prise|mis|mise|pu|voulu|dû|su|allée?s?|(re)?venue?s?|arrivée?s?|partie?s?|(r)?entrée?s?|sortie?s?|restée?s?|mangé|bu|acheté|commencé|fini|travaillé|parlé|joué|visité|regardé|écouté|lu|écrit|dormi|appris|compris|trouvé|donné|passé|rencontré|préparé|choisi|reçu|gagné|perdu|attendu)s?')
DETECTORS['a1-passe-compose-few'] = compound('pres', ('avoir', 'moved'), also=lambda doc, i, j: FEW_VERBS.fullmatch(text(doc, j)) is not None)
DETECTORS['a1-recent-past'] = before_infinitive({'venir'}, VENIR_PRES, ('de', "d'"))
DETECTORS['a1-etre-en-train-de'] = rx(r"\b(suis|es|est|sommes|êtes|sont) (?P<x>en train d)")


def reflexive_present(doc):
    pairs = {'je': ("me", "m'"), 'tu': ('te', "t'"), 'il': ('se', "s'"), 'elle': ('se', "s'"), 'on': ('se', "s'"), 'ils': ('se', "s'"), 'elles': ('se', "s'"), 'nous': ('nous',), 'vous': ('vous',)}
    for i, tense in enumerate(tenses(doc)):
        if tense != 'pres' or participle(doc, i) is not None and text(doc, i) in AUX:
            continue
        j = i - 1
        while text(doc, j) in {'y', 'en'}:
            j -= 1
        pronoun = text(doc, j)
        if pronoun in {'se', "s'"} or any(pronoun in own and text(doc, j - 1 - (text(doc, j - 1) in {'ne', "n'"})) == subject for subject, own in pairs.items()):
            yield i


DETECTORS['a1-reflexive-present'] = reflexive_present
DETECTORS['a1-questions-est-ce-que'] = rx(r"(?<!qu')(?<!qu'est-ce )(?<!où )(?<!quand )(?<!comment )(?<!pourquoi )(?<!combien )(?<!quoi )(?<!qui )(?<!quel )\best-ce qu(e\b|')~{0,80}\?",
                                          r"(?:^|[.!?…\n«\"–—] *|\n- ?)(?P<x>(tu |vous |on |ça |c'est |il |elle |ils )(?!.{0,3}(qui|que|où|comment|pourquoi|combien|quand|quel)\b)(?:(?!\b(qui|que|quoi|où|comment|pourquoi|combien|quand|quel(le)?s?)\b)[^.!?…\n]){0,60}\?)")
DETECTORS['a1-question-words'] = rx(r"(?:^|[.!?…\n«\"–—] *)(?:(et|mais|alors|donc|à|de|avec|pour|depuis|chez|par|jusqu'à) )?(?P<x>(qui|que|qu'|où|quand|comment|combien|pourquoi|quels?|quelles?)\b)(?=[^.!?…\n]{0,90}\?)",
                                    r"\b(tu|vous|ça|c'est|il|elle)\b~{0,30}\b(?P<x>(où|quand|comment|combien|pourquoi|quoi|qui|quels?|quelles?))\b~{0,20}\?")
DETECTORS['a1-negation-pas'] = rx(r"(?<![\w-])pas\b(?! (mal|du tout de)\b)", keep=lambda doc, i: text(doc, i - 1) not in {'un', 'le', 'les', 'des', 'chaque', 'premier', 'premiers', 'ses', 'son', 'quelques', 'petits', 'grand', 'à'})
DETECTORS['a1-negation-jamais'] = rx(r"\b(ne|n')~{0,30}?\b(?P<x>jamais)\b", r"\b(?P<x>jamais) (de la vie|!)")
DETECTORS['a1-modals-infinitive'] = before_infinitive({'devoir', 'pouvoir', 'vouloir'}, MODALS)
DETECTORS['a1-il-faut-infinitive'] = before_infinitive({'falloir'}, 'faut')
DETECTORS['a1-pour-infinitive'] = rx(r"\bpour (?P<x>(ne (pas |plus )?)?)", keep=lambda doc, i: then_infinitive(doc, i - 1) is not None)


def imperative(doc):
    """A clause that starts with a verb without subject, in an imperative form."""
    forms = re.compile(r"(\w+(e|ez|ons)|fais|faites|prends|viens|va|vas|sois|soyez|soyons|aie|ayez|ayons|sache|sachez|veuillez|dis|dites|mets|attends|réponds|descends|choisis|finis|remplis|réfléchis|tiens|sors|pars|lis|écris|bois|vois|voyons|viens|reviens|apprends|comprends|sers|dors|cours|ris|suis|vends|rends)")
    for i in range(len(doc)):
        j = i - 1
        if text(doc, j) in {'ne', "n'"}:
            j -= 1
        previous = text(doc, j)
        opens = boundary(doc, j) or previous in {',', '-', '–', '—', '('} or previous in {'et', 'puis', 'alors', 'donc', 'mais'} and (boundary(doc, j - 1) or text(doc, j - 1) == ',')
        word = text(doc, i)
        if not opens or not forms.fullmatch(word):
            continue
        after = text(doc, i + 1)
        if after == '-nous' and infinitive(doc, min(i + 2, len(doc) - 1)) or after in SUBJECTS and after.startswith('-') and after in {'-il', '-elle', '-on', '-ils', '-elles', '-je', '-ce', '-tu'} or after == '-t' or after in {'-vous', '-nous'} and re.match(r"[^.!?\n]*\?", low(doc)[doc[i].idx:]):
            continue
        token = doc[i]
        if 'Imp' in token.morph.get('Mood'):
            yield i
        elif re.search(r'(ez|ons)$', word) and len(word) > 4 and (token.pos_ == 'VERB' or word in {'soyez', 'ayez'}) and word not in {'assez', 'chez', 'environ'}:
            yield i
        elif lemma(doc, i).endswith('er') and word == lemma(doc, i)[:-1] and token.pos_ == 'VERB' and boundary(doc, j) and previous not in {'»', '"'}:
            yield i
        elif word in {'fais', 'viens', 'prends', 'va', 'sois', 'dis', 'mets', 'attends', 'tiens', 'aie', 'faites', 'dites'} and (after.startswith('-') or token.pos_ in {'VERB', 'AUX'} or text(doc, j + 1) in {'ne', "n'"}):
            yield i
        elif after in {'-moi', '-le', '-la', '-les', '-nous', '-toi', '-lui', '-leur', '-en', '-y'}:
            yield i


DETECTORS['a1-imperative-few-verbs'] = imperative
DETECTORS['a1-polite-conditional'] = rx(r"(?:^|[.!?\n«\"–—] *)(?:(et|alors|mais|sinon)[ ,]+)?(?P<x>on pourrait)\b", r"\b(je voudrais|j'aimerais|je souhaiterais|pourriez-vous|pourrais-tu|voudriez-vous|voudrais-tu|auriez-vous|aimeriez-vous|je (ne )?pourrais|ça (te|vous) dirait|tu pourrais|vous pourriez)\b")
DETECTORS['a1-articles'] = lambda doc: (i for i, token in enumerate(doc) if token.pos_ in {'DET', 'ADP'} and text(doc, i) in {'le', 'la', 'les', "l'", 'un', 'une', 'des', 'au', 'aux', 'du'})
EAT = r"(mange|manges|mangeons|mangez|mangent|manger|mangé|bois|boit|buvons|buvez|boivent|boire|bu|prends|prend|prenons|prenez|prennent|prendre|pris|achète|achètes|achetons|achetez|achètent|acheter|acheté|veux|veut|voulez|voudrais|ai|as|a|avons|avez|ont|avoir|avait|ajoute|ajoutez|ajouter|mettez|mettre|faut|y a|fais|fait|faites|faisons|faire|font|gagner|gagne)"
UNCOUNTED = r"(pain|lait|eau|vin|café|thé|beurre|sucre|sel|poivre|fromage|viande|poisson|poulet|riz|farine|huile|crème|jus|chocolat|confiture|soupe|salade|argent|temps|travail|courage|chance|sport|vélo|bruit|vent|soleil|monde|patience|bière|yaourt|jambon|miel|vinaigre|moutarde|lumière|place|musique|natation|ski|yoga|théâtre|piano|tennis|football|foot|ménage|cuisine|jardinage|shopping|camping)"
DETECTORS['a1-partitives'] = rx(r"\b" + EAT + r"( pas| aussi| toujours| souvent| beaucoup)? (?P<x>(du |de la |de l'))(?!coup\b|fait\b|moins\b|mal\b)", r"\b(?P<x>(du|de la|de l')) ?" + UNCOUNTED + r"\b(?<=\b" + r"\w)",
                               keep=lambda doc, i: text(doc, i - 1) not in words('près loin autour lors près à côté face partir début fin centre nom cours milieu bout long'))
DETECTORS['a1-de-after-negation'] = rx(r"\b(ne|n')\b~{0,30}?\b(pas|plus|jamais) (?P<x>(de |d'))(?!(plus|moins|très|trop|toute? façon|rien|nouveau|chez |aujourd|accord|mise|la |l'(?=\w+ \b)|les |ces |ce |cette |mon |ma |mes |nos |vos |leurs? |ses |son |sa |une? |deux |trois |\d)\b)",
                                       r"(?:^|[.!?,;] *)(?P<x>(pas|plus|jamais) (de |d'))(?=\w)(?!(plus|moins|toute|la |l'|les |rien|\d))", keep=lambda doc, i: then_infinitive(doc, i) is None and text(doc, i + 1) not in {'accord', 'mise'})
COMMON_ADJ = words('grand petit bon mauvais beau bel joli nouveau nouvel vieux vieil jeune gros long court premier dernier belle bonne grande petite nouvelle vieille jolie grosse longue blanc blanche noir noire rouge bleu bleue vert verte jaune gris sympa sympathique gentil gentille heureux heureuse content contente triste intéressant intéressante facile difficile français française célèbre calme moderne ancien ancienne chaud froid délicieux délicieuse magnifique agréable super cher chère propre gris grise brun brune blond blonde roux timide drôle sérieux sérieuse')


def adjectives(doc):
    for i, token in enumerate(doc):
        word = re.sub(r's$', '', text(doc, i)) if text(doc, i) not in COMMON_ADJ else text(doc, i)
        if word in COMMON_ADJ and token.pos_ in {'ADJ', 'NOUN'} and (token.pos_ == 'ADJ'):
            yield i


DETECTORS['a1-adjective-agreement'] = adjectives
DETECTORS['a1-possessives'] = rx(r"(?<![\w-])(mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|votre|vos|leurs|leur(?= \w))\b", keep=lambda doc, i: text(doc, i) != 'leur' or doc[i].pos_ == 'DET')
DETECTORS['a1-demonstratives'] = rx(r"(?<![\w-])(ce|cet|cette|ces)\b(?! (qui|que|qu'|dont|n'est|sont|ne|serait|sera|fut|à quoi|à|en quoi|pour|qui))(?! qu')", keep=lambda doc, i: doc[i].pos_ == 'DET')
DETECTORS['a1-quantity-de'] = rx(r"\b(beaucoup|un peu|un petit peu) (?P<x>(de |d'))(?!entre )")
DETECTORS['a1-place-prepositions'] = rx(r"\bchez\b", r"\b(?P<x>(à|au|aux|dans|en)) (la |le |l')?(maison|bureau|école|gare|cinéma|restaurant|parc|plage|montagne|campagne|ville|centre|supermarché|magasin|boulangerie|piscine|bibliothèque|musée|université|hôpital|cuisine|salon|chambre|jardin|rue|quartier|marché|café|hôtel|appartement|pays|france|espagne|italie|bretagne|europe|classe|travail)\b",
                                        r"\b(à|de) (paris|lyon|marseille|lille|toulouse|nice|bordeaux|nantes|strasbourg|londres|madrid|rome|berlin|barcelone|montréal|québec|bruxelles|genève|rennes|montpellier|grenoble|dijon|cannes|versailles)\b")
MONTHS = r"(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)"
DETECTORS['a1-time-prepositions'] = rx(r"\bà (\d{1,2} ?(h\b|heures?)|(une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze) heures?|midi|minuit|quelle heure)",
                                       r"\ben (" + MONTHS + r"|(1[0-9]|20)\d\d)\b", r"\bde (\d{1,2} ?(h|heures?)\d*|" + MONTHS + r"|midi|\d{4}) (à|au) \b")
SPAN = r"(ans?|années?|mois|semaines?|jours?|journées?|heures?|minutes?|secondes?|siècles?|décennies?|longtemps|toujours|quelques temps|quelque temps|peu)"
DETECTORS['a1-depuis-dans-il-y-a'] = rx(r"\bdepuis (~{0,18}?\b)?" + SPAN + r"\b", r"\bil y a (~{0,14}?\b)?(ans?|années|mois|semaines?|jours|heures|minutes|siècles|longtemps|décennies|quelque temps|peu de temps)\b",
                                        r"\bdans (un|une|deux|trois|quatre|cinq|six|dix|quelques|\d+) (ans?|années|mois|semaines?|jours?|heures?|minutes?|instants?)\b")
DETECTORS['a1-subject-stress-pronouns'] = rx(r"(?<![\w-])(je|j'|tu|il|elle|on|nous|vous|ils|elles|moi|toi|eux)(?![\w])", keep=lambda doc, i: doc[i].pos_ == 'PRON')

# ---- A2

IRREGULAR = words('aller venir faire prendre apprendre comprendre mettre dire voir savoir pouvoir vouloir devoir partir sortir dormir lire écrire boire croire recevoir connaître vivre suivre tenir devenir revenir sentir servir ouvrir offrir attendre entendre vendre rendre répondre descendre perdre conduire construire produire rire courir mourir falloir valoir')
DETECTORS['a2-present-irregular'] = simple('pres', also=lambda doc, i: lemma(doc, i) in IRREGULAR and text(doc, i) not in AUX and not (lemma(doc, i) == 'aller' and then_infinitive(doc, i) is not None))
DETECTORS['a2-futur-simple'] = simple('fut', also=lambda doc, i: not re.search(r'(pourr|saur|voudr|devr|viendr|tiendr|verr|faudr|vaudr|courr|mourr|recevr|apercevr|pleuvr|cueiller|assiér)(ai|as|a|ons|ez|ont)$', text(doc, i)))
DETECTORS['a2-passe-compose-etre'] = compound('pres', ('moved',))
DETECTORS['a2-passe-compose-reflexive'] = compound('pres', ('reflexive',))
DETECTORS['a2-imparfait-description'] = simple('impf', also=lambda doc, i: not re.search(r"\b(si|s')\b[^,.!?;]{0,30}$", low(doc)[:doc[i].idx]))


def pc_and_imparfait(doc):
    past = [item[0] for item in compounds(doc) if item[2] == 'pres' and item[4] != 'passive']
    imperfect = list(simple('impf')(doc))
    for first, last in sentences(doc):
        if any(first <= i < last for i in past):
            yield from [i for i in imperfect if first <= i < last][:1]


DETECTORS['a2-pc-vs-imparfait'] = pc_and_imparfait
DETECTORS['a2-imperative'] = imperative
DETECTORS['a2-imperative-pronoun'] = lambda doc: (i for i in imperative(doc) if text(doc, i + 1) in {'-moi', '-le', '-la', '-les', '-nous', '-lui', '-leur', '-toi', '-en', '-y'} or text(doc, i + 1) == '-vous' and text(doc, i).endswith('ez'))
NE = r"\b(ne |n')"
DETECTORS['a2-negation-plus'] = rx(NE + r"~{0,30}?\b(?P<x>plus)\b(?! (que|qu'|de \w+ que))", keep=lambda doc, i: text(doc, i - 1) not in {'le', 'la', 'les', 'de', 'des', 'un', 'en'} and doc[i + 1:i + 2].text.lower() not in {'que', "qu'"} and (i + 1 >= len(doc) or doc[i + 1].pos_ != 'ADJ'))
DETECTORS['a2-negation-rien-personne'] = rx(NE + r"~{0,30}?\b(?P<x>(rien|personne))\b", r"(?<![\w'])(?P<x>(rien|personne)) (ne |n')", keep=lambda doc, i: text(doc, i - 1) not in {'une', 'la', 'chaque', 'cette', 'de la', 'par', 'en', 'un', 'petit'})


def object_pronoun(wanted):
    """An object pronoun before a verb, not reflexive."""
    def detect(doc):
        for i in range(len(doc)):
            word = text(doc, i)
            if word not in wanted:
                continue
            j = i + 1
            while text(doc, j) in {'en', 'y', 'lui', 'leur', 'le', 'la', 'les', "l'"}:
                j += 1
            if j >= len(doc) or not (doc[j].pos_ in {'VERB', 'AUX'} or text(doc, j) in AUX) or tenses(doc)[j] in {None, 'part', 'prp'}:
                continue
            previous, before = text(doc, i - 1), text(doc, i - 2)
            if previous in {'ne', "n'"}:
                previous, before = text(doc, i - 2), text(doc, i - 3)
            if previous in {'à', 'de', "d'", 'pour', 'sans'} and tenses(doc)[j] != 'inf':
                continue
            reflexive = {'me': 'je', "m'": 'je', 'te': 'tu', "t'": 'tu'}.get(word)
            if reflexive and infinitive(doc, j) and any(text(doc, k) in {reflexive, "j'" if reflexive == 'je' else reflexive} for k in range(max(0, i - 5), i)):
                continue
            if word in {'me', "m'"} and previous == 'je' or word in {'te', "t'"} and previous == 'tu' or word in {'nous', 'vous'} and (previous == word or previous not in SUBJECTS):
                continue
            if word in {'le', 'la', 'les', "l'", 'leur', 'lui'} and doc[i].pos_ != 'PRON' and previous not in SUBJECTS:
                continue
            if word == 'lui' and (previous in {'et', 'mais', ',', 'que', 'comme', 'chez', 'avec', 'pour', 'de', 'à'} or boundary(doc, i - 1)):
                continue
            if word in {'me', "m'", 'te', "t'", 'nous', 'vous'} and (INDIRECT.match(lemma(doc, participle(doc, j) or j if text(doc, j) in AUX else j)) or text(doc, j + 1) == 'signe' or word in {'me', "m'", 'te', "t'"} and (text(doc, j) in {'va', 'vont', 'dit', 'donne', 'donnent', 'plaît'} or text(doc, i - 1) in {'ne', "n'"} and (boundary(doc, i - 2) or text(doc, i - 2) in {'/', ','}))):
                continue
            yield i
    return detect


INDIRECT = re.compile(r'(dire|donner|conseill|envoyer|demander|apporter|offrir|permettre|proposer|expliquer|raconter|montrer|répondre|parler|écrire|téléphoner|plaire|manquer|sembler|paraître|promettre|recommander|prêter|rendre|souhaiter|apprendre|faire)')
DETECTORS['a2-direct-object-pronouns'] = object_pronoun(words("me m' te t' le la les l' nous vous"))
DETECTORS['a2-indirect-object-pronouns'] = lambda doc: (i for i in [*object_pronoun({'lui', 'leur'})(doc), *(j for j in range(len(doc)) if text(doc, j) in {'-lui', '-leur'} and tenses(doc)[j - 1] != 'pres')])
QUANTITY = r"(un|une|deux|trois|quatre|cinq|six|dix|\d+|plusieurs|beaucoup|quelques-uns|quelques-unes|aucun|aucune|assez|trop|un peu|combien)"
DETECTORS['a2-pronoun-en-quantity'] = rx(r"\b(j'|tu |il |elle |on |nous |vous |ils |elles |n'|y )(?P<x>en) (?!\w+ (un peu )?(envie|marre|besoin|peur|assez)\b)(a|ai|as|avons|avez|ont|avait|avaient|aura|veux|veut|voulez|voudrais|prends|prend|prenez|mange|mangez|bois|boit|achète|achetez|reste|faut|existe|compte)\b",
                                         r"\b(?P<x>en)\b (?!\w+ (un peu )?(envie|marre|besoin|peur|assez)\b)(ai|as|a|avons|avez|ont|prends|veux|voudrais|mange|reste)\b~{0,14}\b" + QUANTITY + r"\b", r"\b(il y en a|il en reste|il en faut)\b")
DETECTORS['a2-pronoun-y-place'] = rx(r"\b(j'y (vais|suis|étais|habite|allais|arrive|retourne)|j'y suis \w+é|(on|tu|il|elle|nous|vous|ils|elles) (n')?y (vais|vas|va|allons|allez|vont|habite|habites|habitons|habitez|habitent|retourne|retourner|trouve(?= \w)|reste|restez|sommes|suis)\b|vas-y|allons-y|allez-y|(y|d'y) (aller|retourner|habiter|rester|vivre|séjourner|rendre)\b|on y va)")
DETECTORS['a2-relative-qui-que-ou'] = lambda doc: (i for i, token in enumerate(doc) if text(doc, i) in {'qui', 'que', "qu'", 'où'} and 'Rel' in token.morph.get('PronType') and doc[i - 1].pos_ in {'NOUN', 'PROPN', 'PRON'} and text(doc, i - 1) not in {'est-ce', '-ce'} and not (text(doc, i) in {'que', "qu'"} and text(doc, i - 1) in {'bien', 'parce', 'alors', 'plus'}))
DETECTORS['a2-comparative'] = rx(r"(?<!le )(?<!la )(?<!les )(?<!\bde )\b(?P<x>(plus|moins|aussi)) (?!de\b)[\w'-]+ (que\b|qu')", r"(?<!d')\bautant (?!vous dire|dire)(de |d')?~{0,25}?\b(que\b|qu')", r"\b(plus|moins) de [\w-]+ (que\b|qu')", r"(?<!le )(?<!la )\b(?P<x>(meilleure?s?|mieux|pire)) (que\b|qu')",
                               keep=lambda doc, i: not low(doc)[max(0, doc[i].idx - 9):doc[i].idx].endswith("d'autant ") and text(doc, i - 1) not in {'ne', "n'", "d'"} and text(doc, i + 1) not in {'que', "qu'", 'tard'} or text(doc, i) in {'autant', 'meilleur', 'meilleure', 'mieux', 'pire'})
DETECTORS['a2-superlative'] = rx(r"\b(le|la|les|mon|ma|mes|son|sa|ses|notre|nos|leur|leurs|des|au|aux|du) (?P<x>(plus|moins|meilleure?s?|pire?s?))\b(?! (tard|ou moins|en plus)\b)", keep=lambda doc, i: text(doc, i - 1) not in {'de', 'au', 'du'} or text(doc, i) not in {'moins', 'plus'} and text(doc, i + 1) not in {'en', '.', ','} or text(doc, i) not in {'plus', 'moins'})
DETECTORS['a2-on-values'] = rx(r"(?<![\w-])(on|-on)\b")
DETECTORS['a2-cause-parce-que'] = rx(r"\b(parce qu|à cause d)")
DETECTORS['a2-consequence-donc'] = rx(r"\bdonc\b", r"\bc'est pour (ça|cela) (que\b|qu')", r"\bc'est pour (ça|cela)(?= ?[.!,])")
DETECTORS['a2-sequencing'] = rx(r"(?:^|[.!?,;:\n] *|\b(et|puis|mais) )(?P<x>(d'abord|tout d'abord|ensuite|puis|après ça|après cela|après,|enfin|finalement|pour commencer|pour finir)\b)", r"\bd'abord\b", r"\b(et )?ensuite\b")


def si_present(doc):
    """*Si* + present, whose sentence has a present or an imperative elsewhere."""
    found, commands = tenses(doc), set(imperative(doc))
    for first, last in sentences(doc):
        for i in range(first, last):
            if text(doc, i) in {'si', "s'"} and text(doc, i + 1) not in {'bien'} and doc[i + 1].pos_ != 'ADJ' and not re.match(r"s'il (vous|te) pla|si [\w-]+ (que\b|qu')", low(doc)[doc[i].idx:]) and text(doc, i + 1) not in {'fin', 'complètement', 'bien', 'peu'}:
                if text(doc, i) == "s'" and text(doc, i + 1) not in {'il', 'ils'}:
                    continue
                j = next_verb(doc, i + 1)
                if j is not None and found[j] == 'pres' and any(k in commands or found[k] == 'pres' and k > j + 1 or found[k] == 'pres' and k < i for k in range(first, last) if k != j) \
                        and not any(found[k] in {'fut', 'cond'} for k in range(first, last)) and text(doc, i - 1) not in {'même', 'comme'} and not re.search(r"(sais|sait|savoir|demand\w*|voir|vois|dis-moi|dites-moi|vérifier|savoir) $", low(doc)[max(0, doc[i].idx - 20):doc[i].idx]):
                    yield i


DETECTORS['a2-si-present'] = si_present
V_A_DE = words('commencer continuer apprendre réussir aider inviter hésiter arrêter essayer décider finir oublier refuser accepter choisir arriver chercher penser songer renoncer tenir promettre proposer permettre demander conseiller éviter rêver mettre amener apprêter obliger forcer encourager autoriser interdire empêcher regretter envisager tenter risquer mériter cesser parvenir consister servir entraîner habituer préparer amuser autoriser pousser')


def verb_a_de(doc):
    for i, token in enumerate(doc):
        if lemma(doc, i) in V_A_DE and token.pos_ == 'VERB':
            j = i + 1
            while doc[j:j + 1].text.lower() in {'pas', 'plus', 'jamais', 'aussi', 'donc', 'enfin', '-t', '-il', '-vous', 'toujours'}:
                j += 1
            if text(doc, j) in {'à', 'de', "d'"}:
                k = j + 1
                while text(doc, k) in CLITICS | {'ne', 'pas', 'plus'}:
                    k += 1
                if k < len(doc) and infinitive(doc, k):
                    yield i


DETECTORS['a2-verb-a-de-infinitive'] = verb_a_de


def adjective_preposition(doc):
    for i, token in enumerate(doc):
        if token.pos_ == 'ADJ' and text(doc, i + 1) in {'de', "d'", 'à'} and text(doc, i) not in {'premier', 'première', 'seul', 'dernier'}:
            j = i + 2
            while text(doc, j) in CLITICS | {'ne', 'pas', 'plus'}:
                j += 1
            feeling = re.match(r'(content|heureu|ravi|fier|fière|triste|désolé|surpris|sûr|capable|prêt|obligé|difficile|facile|impossible|possible|important|intéressé|habitué|satisfait|déçu|fou|folle|enchanté|curieu|pressé|certain|conscient|responsable|amoureu|plein|fana|passionné|inquiet|inquiète|bon|utile|agréable|nécessaire|intéressant|long|dur|libre|fatigué|malade|accro|différent|proche|lié|dû)', text(doc, i))
            copula = any(text(doc, k) in ETRE['pres'] | ETRE['impf'] | ETRE['fut'] | ETRE['cond'] | {'être', 'été', 'semble', 'rend', 'trouve', "c'"} for k in range(max(0, i - 4), i))
            if j < len(doc) and (feeling and text(doc, i) != 'plein' or copula and infinitive(doc, j)):
                yield i


DETECTORS['a2-adjective-preposition'] = adjective_preposition
DETECTORS['a2-faire-infinitive'] = rx(r"\b(?P<x>(fais|fait|faisons|faites|font|faire|faisait|faisaient|faisais|fera|feront|ferai|ferait|fit|firent|faisant)) (?!(le |la |les |un |une |de |du |des ))", keep=lambda doc, i: i + 1 < len(doc) and re.search(r'(er|ir|re|oir)$', text(doc, i + 1)) is not None and infinitive(doc, i + 1))
DETECTORS['a2-demonstrative-pronouns'] = rx(r"(?<![\w-])(celui|celle|ceux|celles)\b", r"(?<![\w-])(ça|cela|ceci)\b(?! (fait|va)\b)")
DETECTORS['a2-possessive-pronouns'] = rx(r"\b(le|la|les|au|aux|du|des) (?P<x>(mien|tien|sien|nôtre|vôtre|leur)(ne)?s?)\b", keep=lambda doc, i: not text(doc, i).startswith('leur') or (i + 1 >= len(doc) or doc[i + 1].pos_ in {'PUNCT', 'VERB', 'AUX', 'CCONJ'}))
DETECTORS['a2-tout-toute-tous'] = rx(r"(?<![\w-])(tout|toute|tous|toutes) (?!les (deux|trois|quatre)\b)(?=(le|la|les|l'|ce|cet|cette|ces|mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|votre|vos|leurs?|un|une)\b)", r"(?<![\w-])(toute|tous les|toutes les|chaque) (?!(deux|trois|quatre)\b)(?=\w)(?!particuli|spéciale)",
                                     keep=lambda doc, i: text(doc, i) != 'chaque' and text(doc, i - 1) not in {'du', 'pas du', 'après', 'à', 'malgré'} and text(doc, i + 1) != 'seule' or text(doc, i) in {'tous', 'toutes'})
DETECTORS['a2-exclamations'] = rx(r"(?:^|[.!?…\n«\"–—] *)(?:(mais|oh|ah|et)[ ,!]+)?(?P<x>(quel(le)?s?|comme|que|qu'|ce que))\b[^.!?…\n]{0,70}!", keep=lambda doc, i: text(doc, i) not in {'que', "qu'", 'comme'} or next_verb(doc, i + 1) is not None and text(doc, i + 1) not in {'faire', 'ça', 'toujours', 'le', 'la'})
DETECTORS['a2-dislocation'] = rx(r"(?<!que )(?<!avec )(?<!pour )(?<!de )(?<!à )(?<!chez )\b(?P<x>moi,? (?:aussi,? |non plus,? )?(je|j'|c'est))\b", r"\btoi, tu\b", r"\b(lui|eux), (il|ils|c'est)\b", r"\b(elle|elles), (elle|elles|c'est)\b", r"(?<!avec )(?<!chez )(?<!pour )(?<!de )(?<!à )\b(nous|vous), (nous|vous|on|c'est)\b", r", (?P<x>(moi|toi))( aussi)? ?[.!?]",
                                 r"\bça, c'(est|était)\b", r"(?:^|[.!?\n] *)(?P<x>(le|la|les|l'|ce|cet|cette|ces|mon|ma|mes)\b ?(?! ?qu[ei'] ?)(?![^,]{0,30}?s'appelle)(?![\w' -]{0,25}?(matin|après-midi|soir|jour|nuit|année|week-end|été|hiver|printemps|automne|moment|fois|semaine|mois|époque)\b)[\w' -]{2,30}), (c'est|ce sont|ça|il|elle|ils|elles)\b")

# ---- B1


def narrative_tenses(doc):
    """A paragraph with present, passé composé and imparfait: one use per paragraph."""
    present, imperfect = list(simple('pres')(doc)), list(simple('impf')(doc))
    past = [item[0] for item in compounds(doc) if item[2] == 'pres' and item[4] != 'passive']
    for match in re.finditer(r'[^\n]+', low(doc)):
        inside = [[i for i in found if match.start() <= doc[i].idx < match.end()] for found in (present, past, imperfect)]
        if all(inside) and len(inside[1]) > 1 and len(inside[2]) > 1:
            yield inside[1][0]


DETECTORS['b1-narrative-tenses'] = narrative_tenses
DETECTORS['b1-pluperfect'] = compound('impf')


def in_progress(doc):
    """An imperfect in a sentence that a passé composé or passé simple cuts into after *quand* or *lorsque*, or *était en train de*."""
    yield from rx(r"\b(étais|était|étions|étiez|étaient) en train d")(doc)
    past = {item[0] for item in compounds(doc) if item[2] == 'pres' and item[4] != 'passive'} | set(simple('ps')(doc))
    for first, last in sentences(doc):
        cut = next((i for i in range(first, last) if text(doc, i) in {'quand', 'lorsque', "lorsqu'"}), None)
        if cut is None:
            continue
        for i in simple('impf')(doc):
            if first <= i < cut and any(cut < k < cut + 9 and k < last for k in past):
                yield i


DETECTORS['b1-imparfait-in-progress'] = in_progress
DETECTORS['b1-si-imparfait-suggestion'] = rx(r"(?:^|[.!?\n«\"–—] *)(?:(et|dis|alors)[ ,]+)?(?P<x>si (on|nous)) [\w' -]{2,50}(ais|ait|ions)\b[^,.!?\n]{0,40}\?")
DETECTORS['b1-conditional-present'] = simple('cond')


def si_pair(first_tense, second_tense):
    """*Si* + a verb of the first kind, with a verb of the second kind elsewhere in the sentence."""
    def kind(doc):
        found = tenses(doc)
        table = {i: found[i] for i in range(len(doc)) if found[i] in {'pres', 'impf', 'fut', 'cond'}}
        for i, _, tense, _, how in compounds(doc):
            table[i] = {'impf': 'plup', 'cond': 'pastcond', 'pres': 'perfect'}.get(tense, tense)
        return table

    def detect(doc):
        table = kind(doc)
        for first, last in sentences(doc):
            for i in range(first, last):
                if text(doc, i) not in {'si', "s'"} or doc[i + 1].pos_ in {'ADV', 'ADJ'} or text(doc, i) == "s'" and text(doc, i + 1) not in {'il', 'ils'} or text(doc, i - 1) in {'même', 'comme'}:
                    continue
                j = next((k for k in range(i + 1, min(i + 8, last)) if k in table), None)
                if j is not None and table[j] == first_tense and any(table.get(k) == second_tense and not re.search(r"\b(que\b|qu')[^,]{0,25}$", low(doc)[doc[first].idx:doc[k].idx]) and not (k < i and re.search(r"\bet $", low(doc)[max(0, doc[i].idx - 4):doc[i].idx])) for k in range(first, last) if k != j):
                    yield i
    return detect


DETECTORS['b1-si-present-future'] = si_pair('pres', 'fut')
DETECTORS['b1-si-imparfait-conditional'] = si_pair('impf', 'cond')
DETECTORS['b1-subjunctive-il-faut-que'] = trigger(r"\b(faut|faudra|faudrait|fallait|fallu) (pas |absolument |vraiment |bien |donc )?" + QUE, subjunctive_like)
WILL = r"\b(veux|veut|voulons|voulez|veulent|voudrais|voudrait|voulais|voulait|aimerais|aimerait|souhaite|souhaites|souhaitons|souhaitez|souhaitent|souhaiterais|préfère|préfères|préférez|préférerais|désire|exige|demande|j'ai peur|a peur|ai peur|crains|craint|regrette|regrettons|adore|déteste|j'aime|ravie?s?|heureux|heureuse|contente?s?|désolée?s?|triste|surprise?|étonnée?|dommage|envie)( pas| bien| tellement| vraiment)? "
DETECTORS['b1-subjunctive-will-feeling'] = trigger(WILL + QUE, subjunctive_like)
DETECTORS['b1-subjunctive-pour-que'] = trigger(r"\b(pour|afin) " + QUE, subjunctive_like)
DETECTORS['b1-subjunctive-bien-que'] = rx(r"\bbien " + QUE, keep=lambda doc, i: (boundary(doc, i - 1) or text(doc, i - 1) in {',', 'et', 'mais'}) and text(doc, i + 2) not in {'oui', 'non', 'sûr'})
DETECTORS['b1-indicative-vs-subjunctive'] = trigger(r"\b(espère|espères|espérons|espérez|espèrent|j'espérais|je crois|je pense|je trouve) (bien |vraiment )?" + QUE)


def passive(doc):
    """Only the passive of an action: with *par*, or with *été* or *être*; *est ouvert* alone can be a plain adjective."""
    for i, _, _, j, kind in compounds(doc):
        if kind != 'passive' or doc[j].pos_ != 'VERB' or re.fullmatch(r'(désolée?s?|finie?s?|ravie?s?|obligée?s?|fatiguée?s?|habituée?s?|intéressée?s?|occupée?s?|située?s?)', text(doc, j)):
            continue
        if text(doc, i) == 'être' or any(text(doc, k) in {'été', 'par'} for k in range(i, min(j + 4, len(doc)))):
            yield i


DETECTORS['b1-passive'] = passive
DETECTORS['b1-gerund'] = rx(r"(?<![\w-])en (?P<x>(ne |n')?(se |s'|me |m'|te |t'|nous |vous |le |la |les |l'|y |lui |leur )?[a-zéèêîôûç]+ant)\b", keep=lambda doc, i: re.fullmatch(r"(avant|pendant|devant|enfant|restaurant|instant|étudiant|habitant|montant|tant|autant|suivant|quant|étant|maintenant|néant|croissant|volant|vivant)", text(doc, i)) is None)


def preceding_agreement(doc):
    for i, verb, _, j, kind in compounds(doc):
        if verb == 'avoir' and kind == 'avoir' and re.search(r'(ée|és|ées|ue|us|ues|ie|ies|ite|ites|ise|ises|erte|ertes|inte|ointes)$', text(doc, j)):
            back = [text(doc, k) for k in range(max(0, i - 7), i)]
            if any(word in {'que', "qu'", "l'", 'les', 'la', 'me', "m'", 'te', "t'", 'nous', 'vous', 'quels', 'quelles', 'combien'} for word in back):
                yield j


DETECTORS['b1-agreement-preceding-object'] = preceding_agreement
SAY = r"\b(dit|dis|disent|dites|demande|demandes|demandent|explique|répond|annonce|affirme|raconte|précise|ajoute|indique|assure|écrit|répète)(?:-t)?( -\w+)?( (me|te|lui|nous|vous|leur)| m'| t')? "
DETECTORS['b1-reported-speech-present'] = rx(r"\b((me|te|lui|nous|vous|leur|il|elle|on|je|tu|ils|elles) |m'|t')?" + SAY + r"(?P<x>(que\b|qu'|si\b|s'il))", keep=lambda doc, i: not re.search(r"(\bne |\bn'|\bme |\bse |\bs'est )(\w+ )?\w+ $", low(doc)[max(0, doc[i].idx - 14):doc[i].idx]))
DETECTORS['b1-reported-ce-que-ce-qui'] = rx(r"\b(demande\w*|sais|sait|savoir|savez|dis|dit|dire|dites|explique\w*|comprends|comprend|comprendre|vois|voir|regarde\w*|devine\w*|raconte\w*|montre\w*|ignore)\b( pas| plus| -moi| -nous| exactement| bien)? (?P<x>ce (qui|que|qu'))")
DETECTORS['b1-reported-orders'] = rx(r"\b(demande\w*|demandé|dit|dis|dire|dites|disait|ordonne\w*)\b( -\w+)?( (à [\w]+))? (?P<x>(de |d'))", keep=lambda doc, i: then_infinitive(doc, i) is not None and bool(re.search(r"\b(me|te|lui|nous|vous|leur|m'|t'|à \w+)\b", low(doc)[max(0, doc[i].idx - 30):doc[i].idx])))
FIRST = r"(me|te|se|m'|t'|s'|(?:je|tu|il|elle|on|ils|elles|ne) (?:nous|vous))"
DETECTORS['b1-double-pronouns'] = rx(r"(?<![\w-])" + FIRST + r" ?(?P<x>(le |la |les |l'))(?=\w)", r"(?<![\w-])(le|la|les) (lui|leur) (?=\w)", r"(?<![\w-])(me|te|se|m'|t'|s'|nous|vous|lui|leur) ?en (?=\w)", r"-(le|la|les) ?-(moi|toi|lui|nous|vous|leur)\b", r"(?<![\w-])(m'|t'|l')en\b",
                                  keep=lambda doc, i: next_verb(doc, i + 1, 4) is not None and not (text(doc, i) in {'nous', 'vous'} and text(doc, i - 1) not in SUBJECTS | {'ne', "n'"}) and not re.match(r"(s'|m'|t')en (va\b|vont|vais|vas\b|aller|allait)", low(doc)[doc[i].idx:]))
DETECTORS['b1-y-en-verb-complements'] = rx(r"\b(m'|t'|s')en (souviens|souvient|souvenir|occupe\w*|sers|sert|servir|rends compte|rend compte|doute|moque\w*|fiche|plains|plaint|aperçois|aperçoit|charge|passer)\b",
                                           r"\b(j'|il |elle |on |je |tu |nous |vous |ils |elles )(n')?(?P<x>y) (pense|penses|pensez|pensons|pensent|tiens|tient|arrive|arrives|arrivez|arrivent|crois|croit|croyez|songe|réfléchis|renonce|participe|réponds|répond|parviens|parvient|connais(?= rien)|tenais)\b",
                                           r"\b(j'en (ai|avais) (besoin|envie|peur|marre|assez)|(en|y) (parler|penser|réfléchir|profiter|participer|renoncer)\b|(j'|on |nous |il |elle )en (parle|parlait|parlera|profite|profites|profitons|profitez|rêve|rêvais|pense)\b|pensez-y|penses-y|n'y (comprends|comprend|peux|peut) rien)")
DETECTORS['b1-relative-dont'] = rx(r"(?<![\w-])dont\b")
DETECTORS['b1-compound-relatives'] = rx(r"\b(?P<x>(à|de|avec|pour|dans|sur|sous|par|chez|sans|vers|contre|entre|parmi|devant|derrière|durant|pendant|selon|en|lors de|à côté de|près de|au cours de|à partir de|grâce à)) (lequel|laquelle|lesquels|lesquelles)\b(?! [^.!?\n]{0,50}\?)", r"\b(auquel|auxquels|auxquelles|duquel|desquels|desquelles)\b", r"\b(grâce à|à côté d)\w* (la|les)quel")
DETECTORS['b1-cleft-emphasis'] = rx(r"\bc'(est|était) (moi|toi|lui|elle|nous|vous|eux|elles) qui\b", r"\bc'(est|était) (?P<x>(pour|à|de|dans|grâce|avec|par|en|chez|depuis|là|ici|ainsi|comme ça|ça|cela) )[\w' -]{0,30}?(?<![\w-])(que|qu') (?=\w)",
                                    r"\bc'(est|était) (?P<x>(le|la|les|l'|ce|cette|son|sa) ?)[\w' -]{1,30}? (qui|que|qu') (?=\w)",
                                    r"\bce (qui|que|qu'|dont)\b[^.!?\n]{2,60}?, (?P<x>c'(est|était))\b", r"\bce sont [\w' -]{1,30}? qui\b",
                                    keep=lambda doc, i: not re.match(r"(l|le|ça|cela) (que|qu')", low(doc)[doc[i].idx:]))
DETECTORS['b1-indefinite-pronouns'] = rx(r"(?<![\w-])(chacun|chacune|quelques-uns|quelques-unes|d'aucuns)\b", r"(?<![\w-])(plusieurs|certains|certaines)\b", keep=lambda doc, i: text(doc, i) not in {'plusieurs', 'certains', 'certaines'} or doc[i].pos_ == 'PRON' and text(doc, i) == 'plusieurs' or text(doc, i + 1) in {"d'", 'de', 'des', 'sont', 'ont', 'pensent', 'disent', ',', '.', 'bénéficient'} or doc[i + 1:i + 2].text[:1] != '' and doc[i + 1].pos_ in {'VERB', 'AUX'})
DETECTORS['b1-restriction-ne-que'] = rx(NE + r"[\w'-]+( [\w'-]+)? (?P<x>(que\b|qu'))", keep=lambda doc, i: not re.search(r"\b(pas|plus|jamais|rien|moins|mieux|autant|aussi|tel|autre)\b", low(doc)[max(0, doc[i].idx - 35):doc[i].idx]) and not re.search(r"(sais|sait|pense|crois|dis|dit|veux|veut|faut|fait|avant|pour|afin|sans|bien)\w* $", low(doc)[max(0, doc[i].idx - 12):doc[i].idx]))
DETECTORS['b1-negation-aucun-ni'] = rx(r"(?<!sans )(?<![\w-])(aucune?)\b(?! doute)", r"\b(ne|n')~{0,40}?\b(?P<x>ni)\b", r"(?<![\w-])ni\b~{1,40}?\bni\b")
DETECTORS['b1-negated-infinitive'] = rx(r"\b(?P<x>(ne pas|ne plus|ne jamais|ne rien)) (?=\w)", keep=lambda doc, i: then_infinitive(doc, i + 1, 2) is not None)
DETECTORS['a2-cause-car-comme-puisque'] = rx(r"(?<![\w-])car\b(?!-)", r"\b(puisqu)", r"\bgrâce (à|au|aux)\b", r"(?:^|[.!?\n] *)(?P<x>comme) (?!(vous|tu) (le )?(sais|savez|voyez|vois)\b|(nous|vous|eux),)(?=(je|j'|tu|il|elle|on|nous|vous|ils|elles|c'|la|le|les|ce|cette|mon|ma)\b)[^.!?\n]{3,90},")
DETECTORS['b1-consequence-par-consequent'] = rx(r"\b(c'est|voilà) pourquoi\b", r"\bpar conséquent\b")
DETECTORS['b1-opposition-alors-que'] = rx(r"\balors qu", r"\bau contraire\b", keep=lambda doc, i: text(doc, i) != 'alors' or doc[i - 1].pos_ not in {'VERB', 'AUX'} and next((tenses(doc)[j] for j in [next_verb(doc, i + 2)] if j is not None), None) != 'impf')
DETECTORS['b1-concession-pourtant'] = rx(r"\bpourtant\b", r"\bquand même\b(?! (on|il|elle|je|tu|nous|vous|ils)\b)", r"\bmalgré\b(?! (que|qu'|tout)\b)")
ACTION = words('création construction organisation production consommation disparition apparition augmentation diminution évolution transformation utilisation protection pollution destruction installation réalisation présentation participation inscription réservation réparation fabrication préparation amélioration réduction élection manifestation inauguration fermeture ouverture changement lancement développement déplacement enseignement recrutement licenciement réchauffement financement remboursement stationnement déménagement enlèvement versement paiement traitement renouvellement agrandissement établissement ralentissement rassemblement remplacement éloignement engagement recyclage nettoyage chômage atterrissage décollage covoiturage gaspillage affichage stockage démarrage tournage repérage sondage arrosage allumage pilotage dépistage élevage apprentissage passage')


def nominalisation(doc):
    for i, token in enumerate(doc):
        word = re.sub(r's$', '', text(doc, i))
        if token.pos_ == 'NOUN' and (word in ACTION and text(doc, i + 1) in {'de', "d'", 'des', 'du'}):
            yield i


DETECTORS['a2-nominalisation'] = nominalisation

# ---- B2

DETECTORS['b2-future-perfect'] = compound('fut', ('avoir', 'moved', 'reflexive', 'passive'))
DETECTORS['b2-past-conditional-regret'] = compound('cond', ('avoir', 'moved', 'reflexive', 'passive'),
                                                  also=lambda doc, i, j: text(doc, j) in {'dû', 'pu', 'voulu', 'aimé', 'préféré', 'fallu', 'valu'} or re.search(r"\b(été (plus|mieux|bien|tellement)|bien \w+é)\b", low(doc)[doc[i].idx:doc[i].idx + 40]) is not None)
DETECTORS['b2-conditional-unconfirmed'] = lambda doc: (i for i in [*simple('cond')(doc), *compound('cond', ('avoir', 'moved', 'reflexive', 'passive'))(doc)]
                                                       if re.search(r"\b(selon|d'après|suspect\w*|serait|seraient|auraient été|aurait été)\b", low(doc)[max(0, doc[i].idx - 120):doc[i].idx + 8])
                                                       and not any(text(doc, k) in {'si', 'je', 'tu', "j'", 'nous', 'vous'} for k in range(max(0, i - 15), i + 1))
                                                       and re.search(r"\b(selon|d'après)\b", low(doc)[max(0, doc[i].idx - 150):doc[i].idx + 100]))
DETECTORS['b2-si-pluperfect-past-result'] = si_pair('plup', 'pastcond')
DETECTORS['b2-si-pluperfect-present-result'] = si_pair('plup', 'cond')
DETECTORS['b2-future-in-past'] = before_infinitive({'aller'}, ALLER_IMPF)
DETECTORS['b2-subjunctive-doubt-judgement'] = trigger(
    r"(\b(doute|doutes|doutons|doutent|douter|doutais) |\bil (n')?(est|était|serait|semble|paraît) (pas |peu |très |fort )?(possible|impossible|important|nécessaire|essentiel|normal|dommage|temps|rare|préférable|souhaitable|urgent|étonnant|surprenant|regrettable|utile|indispensable|naturel|logique|douteux|probable|bon|juste|honteux|triste) |\bc'est (bien |très )?(dommage|normal|possible|important|rare|incroyable|étonnant) |\bil se peut |\bil semble |\b(je ne (pense|crois) pas|je ne trouve pas|il n'est pas (sûr|certain|vrai|évident)) |\bmieux vaut |\bil vaut mieux |\bil suffit )" + QUE, subjunctive_like)
DETECTORS['b2-indicative-certainty'] = trigger(r"(\b(sûre?s?|certaine?s?|persuadée?s?|convaincue?s?) |\bil (est|était) (sûr|certain|évident|clair|vrai|probable) |\bil (me|nous) semble |\bil paraît |\bc'est (sûr|vrai|certain|évident|clair) |\bbien sûr )" + QUE, lambda tense: tense != 'subj')
DETECTORS['b2-subjunctive-time-sans-que'] = trigger(r"\b(avant|jusqu'à ce|sans|en attendant) " + QUE)
DETECTORS['b2-past-subjunctive'] = compound('subj', ('avoir', 'moved', 'reflexive', 'passive'))


def past_reported(doc):
    """*que/si* after a past reporting verb, whose verb is in the imparfait, pluperfect or conditional."""
    return trigger(r"\b(a|ai|ont|avait|avons) (\w+ment |toujours |aussi |même )?(dit|demandé|expliqué|répondu|annoncé|affirmé|déclaré|raconté|précisé|ajouté|indiqué|assuré|promis|écrit|confié) (?:[\w' ]{0,20}?)(que\b|qu'|si\b|s')|\b(disait|disaient|demandait|demanda|expliqua|répondit|déclarait|affirmait|expliquait|annonça|dit-il|racontait) (?:[\w' ]{0,20}?)(que\b|qu'|si\b|s')",
                   {'impf', 'cond'}.__contains__)(doc)


DETECTORS['b2-past-reported-speech'] = past_reported
DETECTORS['b2-present-participle'] = lambda doc: (i for i, token in enumerate(doc) if re.search(r'ant$', text(doc, i)) and (token.pos_ == 'VERB' or text(doc, i) in {'ayant', 'étant'}) and text(doc, i - 1) != 'en' and text(doc, i - 2) != 'en' and text(doc, i) not in {'avant', 'maintenant', 'pendant', 'devant', 'tant', 'suivant', 'durant'})
DETECTORS['b2-past-infinitive'] = compound('inf', ('avoir', 'moved', 'reflexive', 'passive'))


def special_agreement(doc):
    """Pronominal compound tenses, participles after *en*, and participles before an infinitive."""
    for i, verb, _, j, kind in compounds(doc):
        if kind == 'reflexive' and (text(doc, i - 1) not in {"m'", "t'"} or text(doc, i - 2) in {'je', 'tu'}) or verb == 'avoir' and (text(doc, i - 1) == 'en' or infinitive(doc, min(j + 1, len(doc) - 1)) and any(text(doc, k) in {'que', "qu'", 'les', "l'", 'me', "m'"} and doc[k].pos_ != 'DET' for k in range(max(0, i - 3), i))):
            yield j


DETECTORS['b2-participle-agreement-special'] = special_agreement
DETECTORS['b2-condition-a-condition-que'] = rx(r"\b(à condition qu|pourvu qu)")
DETECTORS['b2-au-cas-ou'] = rx(r"\bau cas où\b")


def without_si(doc):
    """A conditional in a sentence opened by *avec*, *sans* or a gerund, without *si*."""
    conditionals = [*simple('cond')(doc), *compound('cond', ('avoir', 'moved', 'reflexive', 'passive'))(doc)]
    for first, last in sentences(doc):
        head = low(doc)[doc[first].idx:doc[first].idx + 60]
        if re.match(r"(mais |et )?(avec|sans (?!doute)|en \w+ant\b)", head) and not re.search(r"\bsi\b|\bs'il", low(doc)[doc[first].idx:doc[last - 1].idx]):
            yield from [i for i in conditionals if first <= i < last][:1]


DETECTORS['b2-condition-without-si'] = without_si
DETECTORS['b2-se-faire-infinitive'] = rx(r"(?:\b(se |je me |tu te |nous nous |vous vous )|\bs'|\bj(e |')m'|\btu t')((suis|es|est|sommes|êtes|sont) )?(?P<x>(fais|fait|faisons|faites|font|faire|fera|feront|ferait|faisait|faisaient)) (?=\w)", keep=lambda doc, i: then_infinitive(doc, i, 0) is not None)
PASSIVE_SE = words('vendre manger boire faire dire voir trouver utiliser lire prononcer écrire porter pratiquer jouer fabriquer préparer consommer passer dérouler servir appeler comprendre traduire conjuguer cultiver récolter déguster conserver laver ouvrir fermer pêcher produire célébrer fêter organiser construire expliquer')


def pronominal_passive(doc):
    for i, token in enumerate(doc):
        if token.pos_ == 'VERB' and lemma(doc, i) in PASSIVE_SE - {'passer', 'dérouler', 'appeler', 'servir', 'trouver', 'préparer', 'ouvrir', 'construire', 'laver', 'comprendre', 'voir', 'cultiver', 'produire'} and (text(doc, i - 1) in {'se', "s'"} or text(doc, i - 1) in {'est', 'sont'} and text(doc, i - 2) in {'se', "s'"}):
            if text(doc, i - 2) in {'à', 'pour'} or text(doc, i - 2) == 'de' and text(doc, i - 3) != 'train':
                continue
            person = {text(doc, i - 2), text(doc, i - 3)} & {'il', 'elle', 'ils', 'elles', 'on'}
            if text(doc, i + 1) not in {'que', "qu'", 'compte', 'plaisir', 'plus', 'moins', 'la', 'une', 'un', 'des', 'bien', ':'} and text(doc, i + 2) not in {'une', 'un'} and not person or text(doc, i - 2) == 'ça':
                yield i


DETECTORS['b2-pronominal-passive'] = pronominal_passive
DETECTORS['b2-interrogative-lequel'] = rx(r"(?:^|[.!?\n«\"–—,] *)(?:(et|mais|alors|de|à|avec|pour|dans) )?(?P<x>(lequel|laquelle|lesquels|lesquelles|auquel|duquel))\b(?=[^.!?\n]{0,70}\?)", r"\b(sais|savoir|demande\w*|choisir|dis-moi) (?P<x>(lequel|laquelle|lesquels|lesquelles))\b")


def non_defining(doc):
    for i, token in enumerate(doc):
        if text(doc, i) in {'qui', 'que', "qu'", 'où', 'dont', 'laquelle', 'lequel'} and text(doc, i - 1) == ',' and 'Int' not in token.morph.get('PronType') and doc[i - 2:i - 1].text.lower() != 'parce' and text(doc, i + 1) not in {'est-ce', 'est'} | ({'-ce'}):
            if text(doc, i) in {'dont', 'où', 'laquelle', 'lequel'} or text(doc, i) == 'qui' and next_verb(doc, i + 1, 4) is not None or 'Rel' in token.morph.get('PronType'):
                yield i


DETECTORS['b2-non-defining-relative'] = non_defining
DETECTORS['b2-cause-formal'] = rx(r"\b(en raison d|du fait d|du fait qu|faute d|à force d|sous prétexte)")
DETECTORS['b2-purpose-formal'] = rx(r"\b(en vue d|dans le but d|dans l'objectif d|histoire d(e |')(?=\w+(er|ir|re)\b))", keep=lambda doc, i: text(doc, i) != 'histoire' or text(doc, i - 1) not in {'une', "l'", 'la', 'cette', 'son', 'leur', 'belle', 'notre', 'mon'})
DETECTORS['b2-consequence-si-bien-que'] = rx(r"(?<!tant et )\bsi bien qu", r"\bde (telle )?(sorte|façon|manière) (qu|à ce qu)", r"\ben conséquence\b", r"\bde ce fait\b")
DETECTORS['b2-intensity-consequence'] = rx(r"(?<![\w-])(si|tellement) (?!(bien|que|longtemps que)\b)(?:(?!(et|mais)\b)[\w'-]+)( (?!(et|mais)\b)[\w'-]+){0,3}? (que\b|qu')", r"\btellement (de [\w' -]{2,25}? )?(que\b|qu')", r"\btant d(e |')[\w' -]{2,25}? (que\b|qu')",
                                           keep=lambda doc, i: not re.search(r"(même|comme|et|mais|ne sais|pas) $", low(doc)[max(0, doc[i].idx - 9):doc[i].idx]) and (text(doc, i) != 'si' or doc[i + 1].pos_ in {'ADJ', 'ADV'} and not boundary(doc, i - 1)))
DETECTORS['b2-opposition-en-revanche'] = rx(r"\ben revanche\b", r"\bpar contre\b", r"\bcontrairement (à|au|aux)\b", r"\bà l'inverse\b")
DETECTORS['b2-concession-neanmoins'] = rx(r"\bnéanmoins\b", r"\btoutefois\b", r"\btout de même\b", r"(?:^|[.;!?] *)(?P<x>or)\b,?")
DETECTORS['b2-concession-meme-si'] = rx(r"\bmême (si\b|s'il)", r"(?<![\w-])quoiqu(e\b|')(?! (ce|il en soit)\b)")
DETECTORS['b2-expletive-ne'] = rx(r"\b(avant qu|à moins qu|de peur qu|de crainte qu|crain\w+ qu|peur qu)(e |')~{0,25}?\b(?P<x>(ne|n'))(?!~{0,25}\b(pas|plus|jamais|rien|que)\b)",
                                  r"\b(plus|moins|mieux|pire|meilleure?|autre)\b~{0,30}?\b(que|qu') ?~{0,18}?\b(?P<x>(ne|n'))(?= )(?!~{0,25}\b(pas|plus|jamais|rien|que|qu'|aucun|personne)\b)")
DETECTORS['b2-nul-nulle-part'] = rx(r"(?<![\w-])nulle part\b", r"(?<![\w-])(nul|nulle)\b(?! (part)\b)", keep=lambda doc, i: text(doc, i) == 'nulle' and text(doc, i + 1) == 'part' or re.search(r"\b(ne|n'|sans)\b", low(doc)[max(0, doc[i].idx - 20):doc[i].idx + 40]) is not None)

# ---- C1

DETECTORS['b2-passe-simple'] = simple('ps', also=lambda doc, i: doc[i].pos_ != 'PROPN' and text(doc, i) not in {'durent', 'fléchit', 'cetera'} and text(doc, i - 1) != 'ça' and text(doc, i).isalpha())
DETECTORS['c1-past-anterior'] = compound('ps', ('avoir', 'moved', 'reflexive'))
DETECTORS['c1-subjunctive-in-relatives'] = rx(
    r"\b(cherche\w*|voudrais|voudrait|aimerais|souhaite\w*|besoin d\w*|le seul|la seule|les seuls|le premier|la première|le dernier|la dernière|le meilleur|la meilleure|le plus \w+|la plus \w+|les plus \w+|rien|personne|aucune? [\w]+|il n'y a pas de \w+|trouver (un|une|quelqu'un))\b~{0,30}?\b(qui|que|qu'|dont|où) ~{0,18}?\b(?P<x>(soit|soient|sois|ait|aient|aie|puisse\w*|sache\w*|fasse\w*|aille\w*|vienne\w*|veuille\w*|prenne\w*|connaisse|permette\w*|convienne))\b")
DETECTORS['c1-purpose-a-ce-que'] = rx(r"(?<!jusqu')\bà ce (qu)(e |')", keep=lambda doc, i: not re.search(r"(grâce|quant|jusqu'|contrairement|face|conformément|par rapport) $", low(doc)[max(0, doc[i].idx - 16):doc[i].idx]) and next_verb(doc, i + 3) is not None and text(doc, i - 1) != 'quant' and tenses(doc)[next_verb(doc, i + 3)] in {'pres', 'subj'} and doc[i - 1].pos_ in {'VERB', 'ADV', 'PRON'})
DETECTORS['c1-fear-de-crainte-que'] = rx(r"\b(de crainte|de peur) (que\b|qu')")
DETECTORS['c1-cause-dautant-plus-que'] = rx(r"\bd'autant (plus |moins |mieux )?(que\b|qu')", r"\bsurtout (que\b|qu')", r"\bconsidérant (que\b|qu')")
DETECTORS['c1-cause-non-que'] = rx(r"(?:^|[.!?,;] *)(?P<x>non (pas )?(que\b|qu'))", r"\bce n'(est|était) pas (que\b|qu')")
DETECTORS['c1-cause-soit-que'] = rx(r"\bsoit (que\b|qu')")
DETECTORS['c1-cause-des-lors-que'] = rx(r"\bdès lors (que\b|qu')", r"\bdu moment (que\b|qu'|où)", r"(?<![\w-])vu (que\b|qu')", keep=lambda doc, i: text(doc, i) != 'vu' or text(doc, i - 1) not in AUX and text(doc, i - 1) not in {'pas', 'jamais', 'bien', 'déjà'})
DETECTORS['c1-consequence-au-point-que'] = rx(r"\b(à (un )?tel point|à ce point|au point) (que\b|qu')", r"\btant et si bien qu")
DETECTORS['c1-sufficiency-pour-que'] = rx(r"\b(assez|trop|suffisamment)\b~{1,45}?\b(pour qu)")
DETECTORS['c1-concession-encore-que'] = rx(r"(?:^|[.,;(] *)(?P<x>encore qu)(e |')")
DETECTORS['c1-condition-supposing'] = rx(r"\b(en admettant|en supposant|à supposer|en imaginant) (que\b|qu')")
DETECTORS['c1-condition-si-tant-est'] = rx(r"\bpour peu qu", r"\bsi tant est qu")
DETECTORS['c1-quand-bien-meme'] = rx(r"\bquand bien même\b")
DETECTORS['c1-proportion-a-mesure-que'] = rx(r"\bà mesure (que\b|qu')", r"\bau fur et à mesure\b", r"\bd'autant (moins|plus) (que|qu')")
DETECTORS['c1-avoir-beau'] = rx(r"\b(ai|as|a|avons|avez|ont|avais|avait|avaient|aura|auras|aurez|aurait|avoir|eut|j'ai) (?P<x>beau) ", keep=lambda doc, i: then_infinitive(doc, i) is not None)
DETECTORS['c1-passive-se-voir'] = rx(r"\b((me|te|se|nous|vous) |s'|m'|t')((suis|est|sont) )?(?P<x>(vois|voit|voient|voir|vu|vue|vus|vues|verra|verront|verrait|voyait|voyaient|vit|virent|voyant|entends|entend|entendre|entendu|laisse|laisses|laissent|laisser|laissé|laissée|laissait|laissera))\b(?= \w)", keep=lambda doc, i: then_infinitive(doc, i, 1) is not None)
DETECTORS['c1-impersonal-passive'] = rx(r"\bil (?P<x>(est|a été|sera|avait été|fut|serait|a été ainsi)) (\w+ment )?(?!(là|fait|allé|né|venu|parti|devenu|resté|tombé|rentré|arrivé|sorti|mort|passé)\b)(décidé|convenu|prévu|recommandé|conseillé|interdit|demandé|établi|prouvé|admis|précisé|rappelé|indiqué|envisagé|constaté|observé|estimé|proposé|annoncé|reconnu|autorisé|permis|exigé|noté|montré|démontré|stipulé|ordonné|suggéré|signalé|dit|mis fin|procédé|tenu compte|requis|spécifié)\b")
DETECTORS['c1-compound-participle'] = compound('prp', ('avoir', 'moved', 'reflexive', 'passive'))


def absolute_participle(doc):
    """A participle that opens a sentence, without auxiliary, closed by a comma before the subject."""
    for first, last in sentences(doc):
        if is_participle(doc, first) and text(doc, first - 1) not in {'«', '"', '“'} and doc[first].pos_ in {'VERB', 'ADJ'} and any(text(doc, k) == ',' for k in range(first + 1, min(first + 14, last))):
            yield first


DETECTORS['c1-absolute-participle'] = absolute_participle
DETECTORS['c1-past-imperative'] = rx(r"(?:^|[.!?\n«\"–—:] *)(?P<x>(ayez|aie|ayons|sois|soyez|soyons)) (bien )?\w+(é|i|u|is|it)(e)?s?\b(?= ~{0,25}?\b(avant|d'ici|quand|lorsque|pour)\b)")
DETECTORS['c1-stylistic-inversion'] = rx(r"(?:^|[.!?\n;] *|\b(et|mais|ou) )(?P<x>(peut-être|aussi|à peine|sans doute|du moins|tout au plus|encore))\b~{0,30}?(-t)?-(il|elle|on|ils|elles|ce|je|nous|vous)\b")
DETECTORS['c1-relatives-no-antecedent'] = rx(r"(?<![\w-])quiconque\b", r"\bce (à|sur|contre) quoi\b", r"(?:^|[.!?\n;] *)(?P<x>qui) [^?!\n.]{3,60}?, ?[^?\n]{0,60}?\.", r"(?:^|[.!?\n;] *)(?P<x>qui) (veut|dort|ne|vivra|va|sème|aime|dit|peut) [^?\n.]{2,50}?\.")
DETECTORS['c1-indefinite-tel'] = rx(r"(?<![\w-])(un |une |de |d')(?P<x>(tel|telle|tels|telles))\b", r"(?<![\w-])(?P<x>(tel|telle|tels|telles)) (ou tel|est|sont)\b", r"(?<![\w-])(divers|diverses|quelconques?)\b")
MEANING = r"(ancien|ancienne|anciens|anciennes|ancien|propre|propres|pauvre|pauvres|brave|braves|sale|sales|simple|simples|certain|certaine|certains|certaines|sacré|sacrée|drôle de|drôle d'|seul|unique)"
DETECTORS['c1-adjective-position-meaning'] = rx(r"\b(le|la|les|l'|un|une|des|mon|ma|mes|son|sa|ses|ton|ta|tes|notre|nos|votre|vos|leur|leurs|ce|cet|cette|ces|de|d') ?(?P<x>" + MEANING[:-len('|seul|unique)')] + r")) ?(?=\w)", keep=lambda doc, i: i + 1 < len(doc) and doc[i + 1].pos_ in {'NOUN', 'PROPN'} or text(doc, i) == 'drôle')
DETECTORS['c1-preposition-formal'] = rx(r"\bcompte tenu d", r"\ben vertu d", r"\ben dépit d", r"\bsuite (à|au|aux)\b", keep=lambda doc, i: text(doc, i) != 'suite' or text(doc, i - 1) not in {'la', 'une', 'de', 'tout de', 'par la'})

# ---- C2

DETECTORS['c2-passe-simple-rare'] = simple('ps', also=lambda doc, i: text(doc, i) not in AUX and (re.search(r'(âmes|âtes|îmes|îtes|ûmes|ûtes|ai|is|us|ins)$', text(doc, i)) is not None or lemma(doc, i) in {'naître', 'vivre', 'mourir', 'croire', 'lire', 'boire', 'plaire', 'taire', 'connaître', 'recevoir', 'écrire', 'savoir', 'résoudre', 'craindre', 'joindre', 'peindre', 'conduire', 'construire', 'vaincre', 'conclure', 'acquérir', 'croître', 'moudre', 'coudre', 'vêtir'}))
DETECTORS['c2-passe-surcompose'] = rx(r"\b(quand|lorsque|dès que|une fois que|après que|aussitôt que)\b~{0,25}?\b(?P<x>(ai|as|a|avons|avez|ont)) eu \w+(é|i|u|is|it)(e)?s?\b")


def old_subjunctive(doc):
    found = tenses(doc)
    return (i for i in range(len(doc)) if found[i] == 'subjimpf' or found[i] == 'subj' and re.search(r'(asse|asses|assent|isse|usse|ussent|assions|assiez|insse|inssent)$', text(doc, i)) and lemma(doc, i) not in FINIR and re.search(r'(asse|asses|assent|assions|assiez|insse|inssent)$', text(doc, i)) and not lemma(doc, i).endswith('asser'))


DETECTORS['c2-imperfect-pluperfect-subjunctive'] = old_subjunctive
DETECTORS['c2-conditional-pluperfect-subjunctive'] = compound('subjimpf', ('avoir', 'moved', 'reflexive', 'passive'), also=lambda doc, i, j: not re.search(r"\b(que|qu'|quoiqu\w*|avant qu\w*|sans qu\w*)\b[^,.;!?]{0,30}$", low(doc)[:doc[i].idx]))
DETECTORS['c2-inversion-fut-ce'] = rx(r"(?<![\w-])(fût|fussent|dussé|dusse|dût|eussé|puissé|fussé)(-ce|-je|-il|-elle|-tu)\b")
DETECTORS['c2-narrative-infinitive'] = rx(r"(?:^|[.!?\n] *)et (?P<x>[\w' -]{2,30}?) de \w+(er|ir|re)\b(?=[^?\n]*[.!…])", keep=lambda doc, i: doc[i].pos_ in {'DET', 'PROPN', 'NOUN'})
DETECTORS['c2-impersonal-il-est'] = rx(r"(?:^|[.!?\n,;] *)(?P<x>il est) (des|un|une|certaines?|certains|peu de|quelques|bien des|plusieurs) (?!(peu|fois)\b)", keep=lambda doc, i: True)
DETECTORS['c2-dropped-il'] = rx(r"(?:^|[.!?\n,;:«\"–—-] *)(?:(et|mais|bon|ben|alors|donc|oh|ah) )?(?P<x>(faut|y a|y'a|y avait|suffit|reste plus qu|paraît))\b(?!-)", r"(?<![\w'])(?P<x>faut) pas\b", keep=lambda doc, i: text(doc, i - 1) not in {'il', "n'", 'ne', 'en', 'y', 'me', 'te', 'nous', 'vous', 'lui', 'leur', 'qui', 'ça', 'cela'} and text(doc, i - 2) != 'il')
DETECTORS['c2-exclamative-demonstrative'] = rx(r"(?:^|[.!?\n«\"–—] *)(?:(oh|ah|mais|et)[ ,!]+)?(?P<x>(ce|cet|cette|ces)) (?![\w' -]*\b(est|sont|a|ont|était|sera)\b)[\w' -]{2,40}!", r"\b(un|une) de ces\b(?=[^.?\n]{0,30}!)")
DETECTORS['c2-authorial-nous'] = rx(r"\bnous (nous )?(sommes|étions|serons) (?P<x>\w+(é|ée|i|ie|u|ue|convaincu|persuadé|heureux|sûr))\b(?! ?(s|es)\b)", keep=lambda doc, i: not text(doc, i).endswith('s'))
DETECTORS['c2-sense-agreement'] = rx(r"\b(un|ce) (?P<x>(espèce|genre|sorte|drôle d'espèce))\b", r"\b(?P<x>(espèce|sorte|genre)) d(e |')[\w-]+ (qui )?(est|était|très )? ?\w+é\b", keep=lambda doc, i: text(doc, i - 1) in {'un', 'ce'} and text(doc, i) in {'espèce', 'sorte'})
COLOUR = r"(bleu|vert|gris|brun|rouge|jaune|rose|noir|blanc|beige|châtain)"
DETECTORS['c2-colour-adjective-agreement'] = rx(r"\b" + COLOUR + r"(e?s)?[ -](clair|foncé|pâle|vif|marine|ciel|roi|pétrole|nuit|canard|émeraude|turquoise|bouteille|pomme|olive|sombre)\b", r"\b(yeux|cheveux|chaussures|robes|chemises|murs|volets|reflets)( \w+)? (?P<x>(marron|orange|kaki|crème|noisette|turquoise|émeraude|châtain|auburn))\b")
ADVERBIAL = r"(fort|bas|haut|cher|faux|juste|dur|droit|net|court|clair|gros|lourd|sec|net|grand|français|bon|mauvais|vite)"
DETECTORS['c2-adjective-as-adverb'] = rx(r"\b(parl\w+|cri\w+|chant\w+|coût\w+|pèse\w*|peser|sent|sentent|sentir|sentait|voi[st]|voir|voyons|travaill\w+|frapp\w+|tomb\w+|coup\w+|pay\w+|vend\w+|achet\w+|all\w+ tout|va tout|allez tout|roul\w+|rest\w+|tient|tiens|tenir|tenez|habill\w+|sonn\w+|pens\w+)( pas| très| trop| si| vraiment| plus| tout)? (?P<x>" + ADVERBIAL.replace('|vite', '') + r")\b(?! (de|d'|dans la|le|la|les|un|une|du|des)\b)(?! ?\w*(ment)\b)",
                                          keep=lambda doc, i: i + 1 >= len(doc) or doc[i + 1].pos_ not in {'NOUN', 'PROPN'})
DETECTORS['c2-concessive-quelque-que'] = rx(r"(?:^|[.!?,;] *)(?P<x>(si|tout|toute|pour|aussi|quelque)) (?!(que|qu')\b)[\w-]+ (que|qu') ~{0,25}?\b(soit|soient|sois|puisse\w*|paraisse\w*|semble\w*)\b")
DETECTORS['c2-concessive-qui-que'] = rx(r"\b(?P<x>(qui que|quoi que|quoi qu'|où que|où qu'|quel que|quelle que|quels que|quelles que|quel qu'|quelle qu'))(?=[^.?!]{0,30}?\b(soit|soient|sois|puisse\w*|fasse\w*|aille\w*|veuille\w*|dise\w*|ait|aient|arrive|advienne|pense\w*)\b)")
DETECTORS['c2-final-quoique'] = rx(r"\bquoique ?(\.\.\.|…|\.|\?|!)")


def si_et_que(doc):
    for first, last in sentences(doc):
        part = low(doc)[doc[first].idx:doc[last - 1].idx + len(doc[last - 1])]
        match = re.search(r"(?:^|\b)(si|quand|lorsque|lorsqu')\b(?:(?!\bque\b|\bqu')[^.])+?\bet (?P<x>(que\b|qu'))", part)
        if match and not re.search(r"\b(dit|dis|pense|crois|sais|sait|faut|voir|veux|veut)\w* ", part[:match.start('x')]):
            i = at(doc, doc[first].idx + match.start('x'))
            if i is not None:
                yield i


DETECTORS['c2-si-et-que'] = si_et_que
DETECTORS['c2-fixed-subjunctive-que'] = rx(r"\bcoûte que coûte\b", r"\bvaille que vaille\b", r"\b(que je sache|qu'on le veuille ou non|advienne que pourra)\b")
DETECTORS['c2-toujours-est-il'] = rx(r"\btoujours est-il\b", r"\bil n'en reste pas moins\b", r"\bn'en (reste|demeure) pas moins (que|qu')")
DETECTORS['c2-formal-prepositions'] = rx(r"\beu égard\b", r"\bà la faveur d", r"\bdans le dessein d", r"\bvis-à-vis d")
DETECTORS['c2-quitte-a-hormis'] = rx(r"\bquitte à\b", r"\bà défaut (de|d')", r"\bau risque d", r"\bhormis\b")
DETECTORS['c2-fixed-pronoun-idioms'] = rx(r"\b(l'échapper belle|l'(ai|as|a|avons|ont) échappé belle|se la couler|me la couler|en baver|j'en bave|s'en ficher|je m'en fiche|je m'en fous|s'en foutre|en découdre|s'en prendre à|en imposer|l'emporter sur|se le tenir pour dit|y aller de|il y va de|il en va de|n'en pouvoir|n'en peux plus|n'en peut plus|en vouloir à|s'en donner à cœur joie|en mettre plein|en voir de toutes|le disputer à|il s'en est fallu|s'en faut)\b")

UNMEASURED = {
    'c1-narrative-vs-discourse': 'a switch between two tense systems needs narration and speech to be told apart',
    'c1-free-indirect-recognise': 'free indirect speech has no form of its own',
    'c2-free-indirect-sustained': 'free indirect speech has no form of its own',
    'c2-aspectual-pronominal': 'no closed list; an unfolding process is a meaning',
    'c2-ca-for-people': 'what ça refers to cannot be read from the form',
}
PRECISION = {
    'a1-present-etre-avoir': (11, 12),
    'a1-present-er-verbs': (11, 12),
    'a1-cest-ce-sont': (12, 12),
    'a1-il-y-a': (12, 12),
    'a1-cetait': (12, 12),
    'a1-near-future': (12, 12),
    'a1-passe-compose-few': (12, 12),
    'a1-recent-past': (12, 12),
    'a1-reflexive-present': (12, 12),
    'a1-questions-est-ce-que': (11, 12),
    'a1-question-words': (12, 12),
    'a1-negation-pas': (12, 12),
    'a1-negation-jamais': (12, 12),
    'a1-modals-infinitive': (12, 12),
    'a1-il-faut-infinitive': (12, 12),
    'a1-pour-infinitive': (12, 12),
    'a1-imperative-few-verbs': (11, 12),
    'a1-articles': (12, 12),
    'a1-partitives': (12, 12),
    'a1-de-after-negation': (12, 12),
    'a1-adjective-agreement': (11, 12),
    'a1-possessives': (12, 12),
    'a1-demonstratives': (12, 12),
    'a1-quantity-de': (12, 12),
    'a1-place-prepositions': (11, 12),
    'a1-time-prepositions': (12, 12),
    'a1-depuis-dans-il-y-a': (12, 12),
    'a1-subject-stress-pronouns': (11, 12),
    'a2-present-irregular': (12, 12),
    'a2-futur-simple': (12, 12),
    'a2-passe-compose-etre': (12, 12),
    'a2-passe-compose-reflexive': (12, 12),
    'a2-imparfait-description': (12, 12),
    'a2-pc-vs-imparfait': (11, 12),
    'a2-imperative': (11, 12),
    'a2-imperative-pronoun': (12, 12),
    'a2-negation-plus': (12, 12),
    'a2-negation-rien-personne': (12, 12),
    'a2-direct-object-pronouns': (11, 12),
    'a2-indirect-object-pronouns': (12, 12),
    'a2-pronoun-en-quantity': (12, 12),
    'a2-relative-qui-que-ou': (12, 12),
    'a2-comparative': (11, 12),
    'a2-superlative': (12, 12),
    'a2-on-values': (12, 12),
    'a2-cause-parce-que': (12, 12),
    'a2-consequence-donc': (12, 12),
    'a2-sequencing': (12, 12),
    'a2-si-present': (11, 12),
    'a2-verb-a-de-infinitive': (12, 12),
    'a2-adjective-preposition': (12, 12),
    'a2-faire-infinitive': (12, 12),
    'a2-demonstrative-pronouns': (12, 12),
    'a2-tout-toute-tous': (12, 12),
    'a2-dislocation': (12, 12),
    'b1-narrative-tenses': (9, 12),
    'b1-pluperfect': (12, 12),
    'b1-conditional-present': (12, 12),
    'b1-subjunctive-pour-que': (12, 12),
    'b1-indicative-vs-subjunctive': (12, 12),
    'b1-passive': (12, 12),
    'b1-gerund': (12, 12),
    'b1-agreement-preceding-object': (12, 12),
    'b1-reported-speech-present': (12, 12),
    'b1-double-pronouns': (11, 12),
    'b1-relative-dont': (12, 12),
    'b1-compound-relatives': (12, 12),
    'b1-cleft-emphasis': (11, 12),
    'b1-indefinite-pronouns': (12, 12),
    'b1-restriction-ne-que': (12, 12),
    'b1-negation-aucun-ni': (10, 12),
    'b1-negated-infinitive': (12, 12),
    'a2-cause-car-comme-puisque': (12, 12),
    'b1-opposition-alors-que': (9, 12),
    'b1-concession-pourtant': (12, 12),
    'a2-nominalisation': (12, 12),
    'b2-indicative-certainty': (12, 12),
    'b2-present-participle': (11, 12),
    'b2-past-infinitive': (12, 12),
    'b2-participle-agreement-special': (12, 12),
    'b2-non-defining-relative': (12, 12),
    'b2-concession-neanmoins': (12, 12),
    'b2-concession-meme-si': (12, 12),
    'b2-passe-simple': (11, 12),
    'c1-absolute-participle': (12, 12),
    'c1-indefinite-tel': (11, 12),
    'c1-adjective-position-meaning': (12, 12),
}
BELOW = {
    'a2-present-irregular': (12, 12),
    'a2-futur-simple': (8, 8),
    'a2-passe-compose-etre': (4, 4),
    'a2-imperative': (11, 12),
    'a2-imperative-pronoun': (6, 6),
    'a2-direct-object-pronouns': (10, 12),
    'a2-cause-parce-que': (4, 4),
    'a2-sequencing': (12, 12),
    'a2-si-present': (4, 4),
    'a2-adjective-preposition': (3, 4),
    'a2-demonstrative-pronouns': (12, 12),
    'a2-tout-toute-tous': (12, 12),
    'a2-dislocation': (9, 9),
    'b1-narrative-tenses': (5, 5),
    'b1-conditional-present': (11, 12),
    'b1-subjunctive-pour-que': (4, 4),
    'b1-indicative-vs-subjunctive': (12, 12),
    'b1-agreement-preceding-object': (4, 4),
    'b1-reported-speech-present': (4, 4),
    'b1-double-pronouns': (3, 3),
    'b1-cleft-emphasis': (12, 12),
    'b1-indefinite-pronouns': (6, 6),
    'b1-negation-aucun-ni': (5, 5),
    'b1-negated-infinitive': (5, 5),
    'a2-cause-car-comme-puisque': (12, 12),
    'b1-opposition-alors-que': (3, 3),
    'a2-nominalisation': (11, 11),
    'b2-indicative-certainty': (10, 10),
    'b2-participle-agreement-special': (12, 12),
    'b2-non-defining-relative': (12, 12),
    'b2-concession-meme-si': (12, 12),
    'b2-passe-simple': (12, 12),
    'c1-absolute-participle': (12, 12),
    'c1-indefinite-tel': (6, 6),
    'c1-adjective-position-meaning': (12, 12),
}
