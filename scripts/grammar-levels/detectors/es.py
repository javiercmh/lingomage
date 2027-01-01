"""Detectors for data/grammar-topics/es.json (development only), used by ../topics.py.

Verb forms come from the spaCy tags, corrected by endings as in ../spanish.py (whose rules are copied here, because
importing that script would run it). Everything else uses lemmas and closed word lists.
"""
import functools
import re

CLITICS = {'me', 'te', 'se', 'nos', 'os', 'lo', 'la', 'los', 'las', 'le', 'les'}
REFLEXIVES = {'me', 'te', 'se', 'nos', 'os'}
OBJECT = {'lo', 'la', 'los', 'las'}
DATIVE = {'me', 'te', 'le', 'nos', 'os', 'les'}
ARTICLES = {'el', 'la', 'los', 'las'}
NOT_GERUND = {'cuando', 'mando', 'demando', 'comando', 'ando', 'entiendo', 'atiendo', 'enciendo', 'extiendo', 'defiendo', 'tiendo',
              'desciendo', 'trasciendo', 'recomiendo', 'desatiendo', 'enmiendo'}
NOT_PRETERITE = re.compile(r'(?<!hiz)(?<!dij)(?<!pus)(?<!vin)(?<!uv)(?<!pud)(?<!quis)(?<!sup)(?<!hub)(?<!traj)(?<!duj)(?<!cup)(?<!di)(?<!vi)(?<!ri)o$|[áé]is$')
FUTURE = re.compile(r'r(é|ás|á|emos|éis|án)$')
CONDITIONAL = re.compile(r'r[íi]a(s|mos|is|n)?$')
PAST_SUBJUNCTIVE = re.compile(r'(ra|ras|ran|r[ae]is|ramos|semos|seis)$|^[^áéíóú]*[aeo](se|ses|sen)$|(ase|ases|asen|iese|ieses|iesen|yese|yesen)$')
FUTURE_SUBJUNCTIVE = set('fuere fueres fueren hubiere hubieres hubieren tuviere tuvieren hiciere hicieren pudiere pudieren '
                         'quisiere quisieren viniere vinieren dijere dijeren estuviere estuvieren'.split())
ENCLITIC = r'((me|te|se|nos|os)?(lo|la|los|las|le|les)|me|te|se|nos|os)'
INFINITIVE = re.compile(rf'(ar|er|ir|ír)({ENCLITIC})?$')
GERUND = re.compile(rf'(ando|iendo|yendo|ándo|iéndo|yéndo){ENCLITIC}?$')
PARTICIPLE = re.compile(r'(ad|id|íd)[oa]s?$|(hecho|dicho|visto|puesto|escrito|vuelto|abierto|roto|muerto|resuelto|cubierto|descubierto)[as]{0,2}$')


def low(token):
    return token.text.lower()


def lemma(token):
    return token.lemma_.lower().split(' ')[0]


def has(token, **features):
    return all(value in token.morph.get(name) for name, value in features.items())


def at(doc, i):
    """Lower-case text at i, '' outside the text."""
    return doc[i].text.lower() if 0 <= i < len(doc) else ''


def finite(token):
    return token is not None and token.pos_ in {'VERB', 'AUX'} and has(token, VerbForm='Fin')


@functools.lru_cache(maxsize=None)
def _tense(text, lem, mood, tense):
    if text in FUTURE_SUBJUNCTIVE:
        return 'subf'
    if text == 'enfrente':
        return None
    if mood == 'Sub':
        if re.search(r'[aei]r(me|te|se|nos|lo|la|los|las|le|les)$', text):
            return None
        if tense not in {'Imp', 'Past'}:
            ending = r'(e|es|emos|éis|en|é|és|én)$' if lem.endswith('ar') and lem != 'estar' else r'(a|as|amos|áis|an|é|és|én|ás|án)$'
            if not re.search(ending, text):
                return 'pres' if text.endswith(('o', 'a', 'as', 'an', 'amos', 'e', 'es', 'en')) else None
            return 'subp'
        return 'subi' if PAST_SUBJUNCTIVE.search(text) else None
    if mood == 'Cnd':
        if CONDITIONAL.search(text) and not (lem.endswith('rir') and 'rirí' not in text) and not (lem == 'querer' and 'rr' not in text):
            return 'cond'
        return 'subi' if PAST_SUBJUNCTIVE.search(text) else 'imp'
    if mood == 'Imp':
        return 'impv'
    if tense == 'Fut':
        return 'fut' if FUTURE.search(text) else None
    if tense == 'Past':
        return 'pres' if NOT_PRETERITE.search(text) else 'pret'
    return {'Imp': 'imp', 'Pres': 'pres'}.get(tense)


def tense(token):
    """pres, pret, imp, fut, cond, subp, subi, subf, impv or None."""
    if not finite(token):
        return None
    return _tense(low(token), lemma(token), (token.morph.get('Mood') or [''])[0], (token.morph.get('Tense') or [''])[0])


def infinitive(token):
    return token.pos_ in {'VERB', 'AUX'} and has(token, VerbForm='Inf') and bool(INFINITIVE.search(low(token)))


def gerund(token):
    return token.pos_ in {'VERB', 'AUX'} and bool(GERUND.search(low(token))) and low(token) not in NOT_GERUND


def participle(token):
    return bool(PARTICIPLE.search(low(token))) and token.pos_ in {'VERB', 'AUX', 'ADJ'}


def skip(doc, i, words=CLITICS, pos=('ADV',)):
    """First token from i that is neither one of the words nor of these parts of speech."""
    while i < len(doc) and (at(doc, i) in words or doc[i].pos_ in pos):
        i += 1
    return doc[i] if i < len(doc) else None


def compound(token):
    """The participle a form of haber belongs to."""
    if lemma(token) != 'haber':
        return None
    other = skip(token.doc, token.i + 1)
    return other if other is not None and other.i - token.i < 4 and PARTICIPLE.search(low(other)) else None


def simple(token, *names):
    """A finite verb in one of these tenses that is not the auxiliary of a compound form."""
    return tense(token) in names and not compound(token)


def then_infinitive(token, *link):
    """The infinitive that follows the token after these words (pronouns may stand before them)."""
    doc, i = token.doc, token.i + 1
    while at(doc, i) in CLITICS and (not link or at(doc, i) != link[0]):
        i += 1
    for word in link:
        if at(doc, i) != word:
            return None
        i += 1
    return doc[i] if i < len(doc) and infinitive(doc[i]) else None


def then_gerund(token, reach=3):
    doc = token.doc
    for i in range(token.i + 1, min(token.i + 1 + reach, len(doc))):
        if gerund(doc[i]):
            return doc[i]
        if doc[i].pos_ not in {'ADV', 'PRON'}:
            return None
    return None


def verb_after(token, reach=8, stop=',.;:!?¿¡()«»"—–…'):
    """The first finite verb of the clause that starts after the token."""
    for other in token.doc[token.i + 1:token.i + 1 + reach]:
        if other.text in stop or '\n' in other.text:
            return None
        if finite(other):
            return other
    return None


def clause_start(token):
    return token.i == 0 or token.nbor(-1).is_punct or '\n' in token.nbor(-1).text


def sentence_start(doc, i):
    return i == 0 or at(doc, i - 1) in set('.!?¡¿—…«"') or '\n' in at(doc, i - 1)


def clitics(token):
    """Unstressed pronouns before a finite verb (or before its auxiliary)."""
    found, i = [], token.i - 1
    while i >= 0 and (at(token.doc, i) in CLITICS or token.doc[i].pos_ == 'AUX' and lemma(token.doc[i]) == 'haber'):
        if at(token.doc, i) in CLITICS:
            found.insert(0, at(token.doc, i))
        i -= 1
    return found


def enclitics(token):
    """Pronouns attached to an infinitive, gerund or imperative."""
    text = low(token)
    for pattern in (INFINITIVE, GERUND):
        match = pattern.search(text)
        if match and match.group(2) and token.pos_ in {'VERB', 'AUX'}:
            tail = match.group(2)
            return re.findall('los|las|les|nos|os|me|te|se|lo|la|le', tail)
    if has(token, Mood='Imp'):
        match = re.search(r'(me|te|se|nos)?(lo|la|los|las|le|les)$|(me|te|se|nos)$', text)
        if match and len(text) - len(match.group()) > 2 and any(c in 'áéíóú' for c in text):
            return [part for part in match.groups() if part]
    return []


def pronouns(token):
    return clitics(token) + enclitics(token) if token.pos_ in {'VERB', 'AUX'} else []


def agrees(pronoun, verb):
    person, number = verb.morph.get('Person'), verb.morph.get('Number')
    if not person or not number:
        return False
    wanted = {'me': ('1', 'Sing'), 'te': ('2', 'Sing'), 'nos': ('1', 'Plur'), 'os': ('2', 'Plur')}.get(pronoun)
    return (person[0], number[0]) == wanted if wanted else pronoun == 'se' and person[0] == '3'


def phrase(doc, i, *words):
    return all(at(doc, i + step) == word for step, word in enumerate(words))


def each(test):
    return lambda doc: [token.i for token in doc if test(token)]


def words(*forms):
    chosen = set(' '.join(forms).split())
    return each(lambda token: low(token) in chosen)


def phrases(*items):
    split = [item.split() for item in items]
    return each(lambda token: any(phrase(token.doc, token.i, *item) for item in split))


def tensed(*names):
    return each(lambda token: simple(token, *names))


def perfect(*names):
    return each(lambda token: tense(token) in names and bool(compound(token)))


def after(opening, names, reach=8, unless=()):
    """Verbs in these tenses that open a clause introduced by the words."""
    openings = [item.split() for item in opening]

    def find(doc):
        for token in doc:
            for item in openings:
                if phrase(doc, token.i, *item) and at(doc, token.i - 1) not in unless:
                    verb = verb_after(doc[token.i + len(item) - 1], reach)
                    if verb is not None and simple(verb, *names):
                        yield verb.i
    return find


def governed(lemmas, names, negated=False, reach=5):
    """Verbs in these tenses after a verb of the set plus que."""
    def find(doc):
        for token in doc:
            if low(token) != 'que' or not token.i:
                continue
            main = next((other for other in reversed(doc[max(token.i - reach, 0):token.i]) if other.pos_ in {'VERB', 'AUX'}), None)
            if main is None or lemma(main) not in lemmas or any(other.text in '.!?;:,' for other in doc[main.i:token.i]):
                continue
            if negated is not None and negated != any(low(other) == 'no' for other in doc[max(main.i - 3, 0):main.i]):
                continue
            if negated and (any(finite(other) and other.pos_ == 'VERB' for other in doc[max(main.i - 2, 0):main.i])
                            or doc[token.i - 1].pos_ == 'NOUN' and low(doc[token.i - 1]) != 'ojos' or lemma(main) == 'decir' and at(doc, main.i - 1) == 'me'):
                continue
            if at(doc, token.i - 1) in {'lo', 'hasta', 'todo', 'la', 'el'} or lemma(main) != 'gustar' and \
                    any(other.pos_ == 'NOUN' for other in doc[main.i + 1:token.i]) and not negated:
                continue
            verb = verb_after(token)
            if verb is not None and simple(verb, *names) and at(doc, verb.i - 1) != 'cuando':
                yield verb.i
    return find


def join(*finders):
    return lambda doc: [i for finder in finders for i in finder(doc)]


def lemmas(text):
    return set(text.split())


# --- A1 ---

def regular_present(token):
    text, lem = low(token), lemma(token)
    endings = {'ar': 'o as a amos áis an', 'er': 'o es e emos éis en', 'ir': 'o es e imos ís en'}.get(lem[-2:])
    if lem in IRREGULAR and lem != 'comer':
        return False
    if re.search(r'(^ser$|^ir$|hacer|poner|tener|venir|salir|traer|decir|oír|caer|valer|conocer|parecer|ofrecer|conducir|saber|^dar$|^ver$|nacer|crecer|agradecer|producir|traducir)$', lem):
        return False
    return simple(token, 'pres') and bool(endings) and text.startswith(lem[:-2]) and text[len(lem) - 2:] in endings.split()


def ser_identify(token):
    return lemma(token) == 'ser' and finite(token) and token.dep_ == 'cop' and token.head.pos_ in {'NOUN', 'ADJ', 'PROPN'} and not participle(token.head)


def estar_place(token):
    if lemma(token) != 'estar' or not finite(token):
        return False
    other = skip(token.doc, token.i + 1, words=set(), pos=())
    if other is None or then_gerund(token) is not None:
        return False
    if low(other) in {'bien', 'mal', 'aquí', 'allí', 'ahí', 'acá', 'allá', 'cerca', 'lejos', 'dentro', 'fuera', 'en', 'al'}:
        return True
    if low(other) in {'muy', 'un', 'tan', 'bastante'}:
        other = skip(token.doc, other.i + 1, words={'poco'}, pos=())
    return other is not None and other.pos_ == 'ADJ' and not participle(other)


def hay_estar(doc):
    for token in doc:
        if low(token) == 'hay' and at(doc, token.i + 1) != 'que':
            yield token.i
        elif low(token) in {'está', 'están'} and at(doc, token.i + 1) in {'en', 'al', 'aquí', 'allí', 'ahí', 'cerca', 'lejos', 'a'} and then_gerund(token) is None:
            if any(child.dep_ == 'nsubj' and any(low(other) in ARTICLES for other in child.children) for child in [*token.children, *token.head.children]):
                yield token.i


def agreement(token):
    head = token.head
    return token.pos_ == 'ADJ' and token.dep_ in {'amod', 'ROOT', 'conj'} and bool(token.morph.get('Gender')) and (
        head is not token and head.pos_ == 'NOUN' and head.morph.get('Gender') == token.morph.get('Gender')
        or any(child.dep_ == 'nsubj' and child.morph.get('Gender') == token.morph.get('Gender') for child in token.children))


def possessive(token):
    return low(token) in lemmas('mi mis tu tus su sus nuestro nuestra nuestros nuestras vuestro vuestra vuestros vuestras') and \
        token.i + 1 < len(token.doc) and token.nbor().pos_ in {'NOUN', 'ADJ', 'PROPN', 'NUM'}


def gustar(token):
    return lemma(token) == 'gustar' and finite(token) and tense(token) not in {'cond', 'subp', 'subi'} and bool(set(clitics(token)) & DATIVE)


def coordination(token):
    head = token.head
    return low(token) in lemmas('y e o u pero ni') and token.dep_ == 'cc' and (
        finite(head) or any(finite(child) and child.dep_ in {'cop', 'aux'} for child in head.children))


def muy_mucho(token):
    if low(token) == 'muy':
        return True
    return low(token) == 'mucho' and token.pos_ == 'ADV'


def quantifier(token):
    return low(token) in lemmas('poco poca pocos pocas mucho mucha muchos muchas bastante bastantes') and \
        token.i + 1 < len(token.doc) and token.nbor().pos_ in {'NOUN', 'ADJ'} and token.pos_ != 'ADV' and at(token.doc, token.i - 1) not in {'un', 'una'}


PERSON_NOUNS = lemmas('amigo amiga madre padre hermano hermana hijo hija familia niño niña chico chica hombre mujer profesor profesora '
                      'novio novia marido esposa abuelo abuela vecino compañero persona gente señor señora jefe médico alumno '
                      'estudiante primo prima tío tía pareja bebé cliente director directora')


def place_prepositions(doc):
    for token in doc:
        word = low(token)
        if word not in {'a', 'al', 'en', 'de', 'del', 'con'} or not token.i:
            continue
        before = next((other for other in reversed(doc[max(token.i - 3, 0):token.i]) if other.pos_ in {'VERB', 'AUX'}), None)
        following = skip(doc, token.i + 1, words=lemmas('el la los las un una mi mis tu tus su sus'), pos=())
        if following is None or infinitive(following) or following.pos_ not in {'NOUN', 'PROPN', 'PRON'}:
            continue
        if word == 'con':
            if at(doc, token.i - 1) != 'acuerdo' and (following.pos_ == 'PROPN' and following.ent_type_ == 'PER' or lemma(following) in PERSON_NOUNS):
                yield token.i
        elif before is None:
            continue
        elif word in {'a', 'al'} and lemma(before) in lemmas('ir venir volver llegar salir viajar regresar subir bajar'):
            yield token.i
        elif word in {'de', 'del'} and lemma(before) in lemmas('ser venir salir volver llegar regresar') and following.ent_type_ == 'LOC':
            yield token.i
        elif word == 'en' and lemma(before) in lemmas('estar vivir trabajar estudiar quedar comer') and \
                lemma(following) not in lemmas('año mes día verano invierno momento hora siglo'):
            yield token.i


VOSEO = lemmas('vos sos tenés querés podés sabés venís decís hacés vivís pensás sentís andás mirás sabés hablás necesitás')


def ir_a(names):
    return each(lambda token: lemma(token) == 'ir' and tense(token) in names and then_infinitive(token, 'a') is not None)


def estar_gerund(names):
    return each(lambda token: lemma(token) == 'estar' and tense(token) in names and then_gerund(token) is not None)


def obligation(token):
    if low(token) == 'hay':
        return then_infinitive(token, 'que') is not None
    return lemma(token) == 'tener' and token.pos_ in {'VERB', 'AUX'} and then_infinitive(token, 'que') is not None


PRONOMINAL = lemmas('llamar levantar acostar duchar bañar lavar peinar vestir despertar quedar sentir encontrar ir reunir dedicar '
                    'casar divertir aburrir sentar poner quitar maquillar afeitar cepillar relajar preocupar enfadar alegrar mover '
                    'acordar olvidar dormir marchar mudar enamorar separar secar quejar arrepentir atrever arreglar despedir '
                    'sentar acercar inscribir apuntar matricular jubilar portar reír sonreír caer levantar')


def reflexive(token):
    if not simple(token, 'pres'):
        return False
    for pronoun in clitics(token):
        if pronoun in REFLEXIVES and agrees(pronoun, token):
            if pronoun != 'se' and lemma(token) not in {'gustar', 'encantar'}:
                return True
            if pronoun == 'se' and lemma(token) in PRONOMINAL:
                return True
    return False


# --- A2 ---

IRREGULAR = lemmas('pensar querer poder volver dormir pedir empezar entender preferir jugar sentir cerrar costar encontrar recordar '
                   'seguir servir repetir vestir despertar acostar contar mostrar volar mover llover comenzar perder soler morir '
                   'almorzar probar sonar soñar devolver resolver mentir divertir elegir conseguir medir reír sentar encender '
                   'defender merendar nevar calentar doler oler hacer poner salir traer decir oír venir tener conocer dar saber '
                   'ver caer ofrecer parecer conducir traducir valer nacer crecer agradecer coger escoger proteger')


def irregular_present(token):
    text, lem = low(token), lemma(token)
    endings = {'ar': 'o as a amos áis an', 'er': 'o es e emos éis en', 'ir': 'o es e imos ís en'}.get(lem[-2:], '')
    return simple(token, 'pres') and lem in IRREGULAR and not (text.startswith(lem[:-2]) and text[len(lem) - 2:] in endings.split()
                                                             and not re.search(r'[gz]o$', text))


IMPERATIVES = lemmas('ven mira oye haz pon ten di sal escucha toma recuerda disfruta visita descubre imagina piensa apunta anímate '
                     'escribe llama lee abre sigue busca prueba añade corta mezcla deja come bebe sube baja entra gira cruza pasa '
                     'espera corre habla contesta pregunta guarda coge manda envía trae compra usa evita intenta aprende '
                     'venga mire oiga haga ponga tenga diga salga escuche tome recuerde disfrute visite descubra imagine piense '
                     'vengan miren oigan hagan pongan tengan digan salgan escuchen tomen recuerden disfruten visiten descubran '
                     'imaginen piensen acuda llame consulte envíe rellene pulse marque seleccione siga gire cruce suba baje')


def imperative(token):
    text = low(token)
    if token.pos_ not in {'VERB', 'AUX', 'PROPN'} or at(token.doc, token.i - 1) in {'no', 'que', 'se', 'me', 'te', 'le', 'lo'} or infinitive(token) or gerund(token) \
            or re.search(r'([áéí]r|[áé]mo)(me|te|se|nos)?(lo|la|los|las|le|les)?$|émonos$', text):
        return False
    if re.search(r'^\w*[áéíóú]\w*(me|nos|lo|la|los|las|le|les)$', text):
        return token.pos_ == 'VERB' and not participle(token) and tense(token) not in {'pret', 'fut', 'cond', 'imp'}
    if text not in IMPERATIVES or not (sentence_start(token.doc, token.i) or at(token.doc, token.i - 1) in {'favor', 'luego', 'después'}) \
            or any(child.dep_ == 'nsubj' for child in token.children):
        return False
    # *Abre la puerta un hombre* is no order: a form that is also a statement needs a comma, *que* or an exclamation
    return not text.endswith(('a', 'e')) or text in {'venga', 'mire', 'oiga', 'haga', 'ponga', 'tenga', 'diga', 'salga', 'siga'} \
        or at(token.doc, token.i + 1) in {',', 'que', ':'} or next((other.text for other in token.sent if other.i > token.i and other.text in '.!?'), '') == '!'


def direct_object(token):
    if token.pos_ not in {'VERB', 'AUX'} or not set(pronouns(token)) & OBJECT:
        return False
    return lemma(token) not in {'ser', 'estar', 'parecer'}


GUSTAR = lemmas('encantar doler interesar apetecer importar molestar faltar sobrar fascinar apasionar preocupar quedar sorprender '
                'fastidiar convenir caer')


def gustar_verbs(token):
    return lemma(token) in GUSTAR and finite(token) and token.morph.get('Person') == ['3'] and bool(set(clitics(token)) & DATIVE) and 'se' not in clitics(token)


def indirect_object(doc):
    for token in doc:
        if token.pos_ not in {'VERB', 'AUX'} or not set(pronouns(token)) & {'le', 'les'} or lemma(token) in GUSTAR | {'gustar'}:
            continue
        sentence = token.sent
        for other in sentence:
            if low(other) not in {'a', 'al'} or not -8 < other.i - token.i < 8:
                continue
            following = skip(doc, other.i + 1, words=lemmas('el la los las un una mi mis tu tus su sus este esta todos todas'), pos=())
            if following is not None and (following.pos_ == 'PROPN' or lemma(following) in PERSON_NOUNS or low(following) in {'él', 'ella', 'ellos', 'ellas', 'usted', 'ustedes'}):
                yield token.i
                break


def two_pronouns(token):
    return token.pos_ in {'VERB', 'AUX'} and any(
        first in REFLEXIVES and second in OBJECT for found in (clitics(token), enclitics(token)) for first, second in zip(found, found[1:]))


def personal_a(doc):
    chosen = lemmas('ver llamar conocer visitar ayudar invitar buscar esperar querer saludar besar abrazar acompañar encontrar '
                    'cuidar amar odiar escuchar mirar despertar felicitar recoger contratar')
    for token in doc:
        if lemma(token) not in chosen or token.pos_ not in {'VERB', 'AUX'}:
            continue
        i = token.i + 1
        if at(doc, i) not in {'a', 'al'}:
            continue
        following = skip(doc, i + 1, words=lemmas('el la los las un una mi mis tu tus su sus este esta todos todas'), pos=())
        if following is not None and (following.pos_ == 'PROPN' and following.ent_type_ != 'LOC' or lemma(following) in PERSON_NOUNS):
            yield i


def phases(token):
    lem = lemma(token)
    if token.pos_ not in {'VERB', 'AUX'}:
        return False
    link = {'acabar': 'de', 'empezar': 'a', 'comenzar': 'a', 'volver': 'a', 'dejar': 'de'}.get(lem)
    return bool(link) and then_infinitive(token, link) is not None


def compared(doc, i, reach):
    """A *que* of comparison shortly after i, without punctuation or a finite verb in between."""
    for other in doc[i + 1:i + 1 + reach]:
        if other.is_punct or finite(other):
            return False
        if low(other) == 'que':
            return other.pos_ != 'PRON' and at(doc, other.i + 1) not in {'suficiente', 'nada'} and at(doc, other.i - 1) != 'para' \
                and lemma(doc[other.i - 1]) != 'tener'
    return False


def comparison(doc):
    for token in doc:
        word = low(token)
        if word in {'más', 'menos'}:
            if compared(doc, token.i, 4) and at(doc, token.i - 1) not in {'nada', 'no', 'por', 'lo'}:
                yield token.i
        elif word == 'tan':
            if any(low(other) == 'como' for other in doc[token.i + 2:token.i + 5]) and at(doc, token.i + 1) != 'pronto':
                yield token.i
        elif word in {'mejor', 'peor', 'mayor', 'menor', 'mejores', 'peores', 'mayores', 'menores'}:
            if compared(doc, token.i, 3):
                yield token.i


ASKING = lemmas('saber preguntar ver mirar decir comprobar averiguar pensar')


def si_present(doc):
    for token in doc:
        if low(token) == 'si' and at(doc, token.i - 1) not in {'como', 'por'} and not (token.i and lemma(doc[token.i - 1]) in ASKING):
            verb = verb_after(token)
            if verb is not None and tense(verb) == 'pres':
                yield token.i


TIME_WORDS = lemmas('año mes día semana hora minuto siglo tiempo rato entonces lunes martes miércoles jueves viernes sábado domingo '
                    'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre verano invierno '
                    'primavera otoño mañana tarde noche ayer hoy ahora pequeño niño fecha momento década')


def habitual_when(doc):
    for i in after(['cuando'], {'pres'}, 6)(doc):
        token = doc[i]
        if not compound(token) and not any(phrases_at(doc, j, 'vez en cuando') for j in range(max(i - 5, 0), i)) and not (low(token).endswith(('amos', 'imos')) and any(tense(other) == 'pret' for other in token.sent)):
            yield i


def time_spans(doc):
    for token in doc:
        word = low(token)
        if word in {'desde', 'hasta'}:
            following = doc[token.i + 1:token.i + 4]
            if any(low(other) in {'hace', 'entonces'} or lemma(other) in TIME_WORDS or other.like_num for other in following) \
                    or word == 'desde' and at(doc, token.i + 1) == 'que':
                yield token.i
        elif word in {'hace', 'hacía'} and at(doc, token.i - 1) != 'desde' and any(lemma(other) in TIME_WORDS | {'mucho', 'poco'} for other in doc[token.i + 1:token.i + 4]):
            if any(low(other) == 'que' for other in doc[token.i + 2:token.i + 5]):
                yield token.i


def weather(doc):
    nouns = lemmas('frío calor sol viento tiempo fresco grado niebla')
    for token in doc:
        if token.pos_ in {'VERB', 'AUX'} and (lemma(token) in {'llover', 'nevar', 'granizar', 'diluviar'}
                                            or low(token) in {'llueve', 'llovía', 'llovió', 'nieva', 'nevó', 'nevaba', 'lloviendo', 'nevando'}):
            yield token.i
        elif low(token) in {'hace', 'hacía', 'hizo', 'hará'}:
            following = skip(doc, token.i + 1, words=lemmas('mucho muy buen bueno mal un tan bastante poco'), pos=())
            if following is not None and lemma(following) in nouns - {'niebla'} and not (lemma(following) == 'tiempo' and at(doc, token.i + 1) not in {'buen', 'mal'}):
                yield token.i


def consequence(doc):
    for token in doc:
        if phrase(doc, token.i, 'por', 'eso') or phrase(doc, token.i, 'así', 'que') or low(token) == 'entonces' and at(doc, token.i - 1) not in {'desde', 'hasta', 'por', 'de', 'en'}:
            yield token.i


def negative_words(token):
    return low(token) in {'nada', 'nadie', 'nunca', 'jamás', 'alguien', 'algo'} and not (low(token) == 'nada' and at(token.doc, token.i + 1) == 'más') and not (low(token) == 'nada' and at(token.doc, token.i - 1) == 'de') and token.pos_ != 'VERB'


def stressed_possessive(token):
    if low(token) not in lemmas('mío mía míos mías tuyo tuya tuyos tuyas suyo suya suyos suyas nuestro nuestra nuestros nuestras vuestro vuestra') or not token.i:
        return False
    if not low(token).startswith(('nuestr', 'vuestr')):
        return True
    return (at(token.doc, token.i - 1) in ARTICLES | {'lo'} or token.nbor(-1).pos_ == 'NOUN') and (token.i + 1 >= len(token.doc) or token.nbor().pos_ not in {'NOUN', 'ADJ', 'PROPN'})


def exclamation(token):
    return low(token) == 'qué' and at(token.doc, token.i - 1) == '¡'


def modals(token):
    return lemma(token) in {'poder', 'deber', 'saber'} and finite(token) and then_infinitive(token) is not None


def prepositional_pronoun(token):
    word = low(token)
    if word in {'mí', 'ti', 'conmigo', 'contigo', 'consigo'}:
        return word != 'consigo' or token.pos_ == 'PRON'
    return word in lemmas('él ella nosotros nosotras vosotros ellos ellas usted ustedes') and at(token.doc, token.i - 1) in lemmas('a con de para por sin sobre en entre hacia contra según')


def relative_que(names):
    def find(doc):
        for token in doc:
            if low(token) != 'que' or token.i < 2 or token.pos_ != 'PRON':
                continue
            noun = doc[token.i - 1]
            if noun.pos_ == 'ADJ':
                noun = doc[token.i - 2]
            if noun.pos_ not in {'NOUN', 'PROPN'}:
                continue
            verb = verb_after(token, 5)
            if verb is not None and simple(verb, *names):
                yield token.i
    return find


def donde_relative(token):
    if low(token) != 'donde' or token.i < 2:
        return False
    before = token.nbor(-2) if token.nbor(-1).text == ',' else token.nbor(-1)
    return before.pos_ in {'NOUN', 'PROPN', 'ADJ'}


VOSEO_IMPERATIVE = lemmas('vení mirá andá decí contá escuchá hacé tené poné fijate sentate quedate tomá dejá pensá salí pedí seguí '
                          'contame decime mirame escuchame')
VOSEO_IMPERATIVE -= {'salí', 'seguí', 'pedí', 'tomá', 'dejá', 'pensá'}


def voseo_imperative(doc):
    for token in doc:
        if low(token) in VOSEO_IMPERATIVE or low(token) == 'vos' and at(doc, token.i - 1) in {'con', 'para'}:
            yield token.i


# --- B1 ---

def past_interrupted(doc):
    def going(verb):
        return tense(verb) == 'imp' and not compound(verb) and (lemma(verb) == 'estar' and then_gerund(verb) is not None or lemma(verb) not in {'ser', 'tener', 'haber', 'soler'})

    for token in doc:
        if low(token) == 'cuando':
            verb = verb_after(token)
            if verb is not None and tense(verb) == 'pret' and not low(verb).endswith(('amos', 'imos')):
                if any(going(other) for other in doc[max(token.sent.start, token.i - 10):token.i]):
                    yield verb.i
        elif low(token) == 'mientras':
            verb = verb_after(token)
            if verb is not None and going(verb):
                other = next((other for other in doc[verb.i + 1:token.sent.end] if tense(other) == 'pret'), None)
                if other is not None and other.i - verb.i < 15:
                    yield other.i


def past_progressive(token):
    if lemma(token) == 'estar' and tense(token) == 'pret':
        return then_gerund(token) is not None
    if low(token) == 'estado':
        return at(token.doc, token.i - 1) in {'he', 'has', 'ha', 'hemos', 'habéis', 'han'} and then_gerund(token) is not None
    return False


def conditional_verbs(token):
    return simple(token, 'cond') and lemma(token) in {'deber', 'poder', 'querer', 'gustar'}


def wishes(doc):
    markers = after(['ojalá', 'quizá', 'quizás', 'tal vez'], {'subp'}, 6)
    yield from markers(doc)
    yield from governed(lemmas('querer desear esperar'), {'subp'}, negated=False)(doc)
    for token in doc:
        if low(token) == 'ojalá' and at(doc, token.i + 1) == 'que':
            verb = verb_after(doc[token.i + 1])
            if verb is not None and tense(verb) == 'subp':
                yield verb.i


REQUEST = lemmas('pedir aconsejar recomendar rogar sugerir exigir suplicar proponer permitir prohibir ordenar animar invitar decir')


def requests(doc):
    for i in governed(REQUEST, {'subp'}, negated=None)(doc):
        main = next((other for other in reversed(doc[max(i - 10, 0):i]) if lemma(other) in REQUEST and other.pos_ == 'VERB'), None)
        if main is not None and (lemma(main) != 'decir' or set(pronouns(main)) & DATIVE and at(doc, main.i - 1) != 'no'
                                 and at(doc, main.i - 2) != 'no') and not any(low(other) in {'lo', 'para'} for other in doc[main.i + 1:i - 1]):
            yield i
EMOTION = lemmas('gustar encantar molestar alegrar importar preocupar sorprender odiar sentir temer lamentar fastidiar apetecer')
JUDGEMENT = lemmas('bueno malo importante necesario normal lógico posible imposible probable increíble raro extraño curioso fantástico '
                   'estupendo genial maravilloso triste terrible horrible mejor preciso fundamental conveniente interesante vergonzoso '
                   'injusto justo pena lástima sorprendente esencial recomendable indispensable urgente')


def reactions(doc):
    yield from governed(EMOTION, {'subp'}, negated=None)(doc)
    for token in doc:
        if low(token) == 'que' and token.i > 1 and (lemma(doc[token.i - 1]) in JUDGEMENT or low(doc[token.i - 1]) in JUDGEMENT):
            before = doc[max(token.i - 5, 0):token.i - 1]
            if any(lemma(other) in {'ser', 'parecer'} or low(other) == 'qué' for other in before):
                verb = verb_after(token)
                if verb is not None and simple(verb, 'subp'):
                    yield verb.i


def negative_imperative(doc):
    for token in doc:
        if low(token) != 'no' or not (clause_start(token) or at(doc, token.i - 1) in {'y', 'pero'}):
            continue
        verb = skip(doc, token.i + 1, pos=())
        if verb is not None and finite(verb) and tense(verb) in {'subp', 'impv'} and (verb.morph.get('Person') == ['2'] or re.search(r'(es|as|éis|áis)$', low(verb)) or clause_start(token) and doc[token.i - 1].text in '¡!.'):
            yield verb.i


def reported(names, mains, main_tenses):
    def find(doc):
        for token in doc:
            if low(token) != 'que' or not token.i:
                continue
            main = next((other for other in reversed(doc[max(token.i - 3, 0):token.i]) if other.pos_ in {'VERB', 'AUX'}), None)
            if main is None or lemma(main) not in mains or not finite(main) and lemma(main) != 'decir':
                continue
            said = main
            if has(main, VerbForm='Part'):
                said = next((other for other in reversed(doc[max(main.i - 3, 0):main.i]) if lemma(other) == 'haber'), main)
                if tense(said) not in main_tenses:
                    continue
            elif tense(main) not in main_tenses:
                continue
            if names == {'pres', 'fut'} and (said.morph.get('Person') == ['1'] or any(other.pos_ == 'NOUN' for other in doc[main.i + 1:token.i])):
                continue
            verb = verb_after(token)
            if verb is not None and tense(verb) in names:
                yield verb.i
    return find


IMPERSONAL = lemmas('poder deber hablar vender decir necesitar ver hacer usar celebrar comer buscar saber escribir conocer considerar '
                    'utilizar tratar producir alquilar prohibir permitir ofrecer recomendar estimar calcular esperar creer realizar '
                    'organizar cultivar fabricar pretender requerir aceptar admitir servir preparar consumir recoger pagar')


def se_impersonal(token):
    return simple(token, 'pres') and token.morph.get('Person') == ['3'] and lemma(token) in IMPERSONAL and clitics(token)[:1] == ['se'] and len(clitics(token)) == 1


def subjunctive_relative(doc):
    for token in doc:
        if low(token) != 'que' or token.i < 2 or token.pos_ != 'PRON':
            continue
        head = doc[token.i - 1]
        if head.pos_ == 'ADJ':
            head = doc[token.i - 2]
        if head.pos_ in {'NOUN', 'PROPN'} or low(head) in {'algo', 'alguien', 'nada', 'nadie'}:
            if lemma(head) in JUDGEMENT | lemmas('vez hora hecho fin forma manera modo caso menos antes miedo deseo esperanza'):
                continue
            if any(lemma(other) in {'pedir', 'decir'} for other in doc[max(token.i - 7, 0):token.i]) or lemma(head) in {'día', 'causa'} \
                    or low(head) == 'algo' and at(doc, head.i - 1) == 'de':
                continue
            verb = verb_after(token, 5)
            if verb is not None and simple(verb, 'subp', 'subi') and low(verb) not in {low(other) for other in doc[max(token.i - 6, 0):token.i]}:
                yield verb.i


def aunque_indicative(doc):
    yield from after(['aunque'], {'pres', 'pret', 'imp', 'fut', 'cond'})(doc)
    yield from phrases('sin embargo')(doc)


def como_cause(doc):
    for token in doc:
        if token.text == 'Como' and sentence_start(doc, token.i) and at(doc, token.i + 1) != 'cada' and not phrases_at(doc, token.i + 1, 'es habitual', 'es sabido', 'es lógico'):
            verb = verb_after(token, 10)
            if verb is not None and tense(verb) in {'pres', 'pret', 'imp', 'fut'} and verb.morph.get('Person') and \
                    lemma(verb) not in lemmas('describir suceder decir poder ocurrir indicar ver saber señalar explicar mostrar') and \
                    any(other.text == ',' for other in doc[verb.i + 1:token.sent.end]):
                yield token.i


FEELINGS = lemmas('miedo pena vergüenza asco rabia envidia igual risa lástima pereza ganas alegría tristeza coraje grima corte apuro cosa gusto')


def pronominal_emotion(token):
    if not finite(token) and not infinitive(token):
        return False
    lem, found = lemma(token), set(pronouns(token))
    if not found & DATIVE:
        return False
    following = skip(token.doc, token.i + 1, words=lemmas('mucho mucha muy tanto tanta un una bastante'), pos=())
    if following is None:
        return False
    if lem == 'dar':
        return lemma(following) in FEELINGS - {'cosa'}
    if lem == 'poner':
        return following.pos_ == 'ADJ' or low(following) in {'nervioso', 'nerviosa', 'triste', 'furioso'}
    return lem in {'molestar', 'preocupar', 'sorprender', 'fastidiar', 'divertir', 'aburrir', 'alegrar', 'emocionar', 'irritar'} and token.morph.get('Person') == ['3']


def keep_gerund(token):
    return lemma(token) in {'seguir', 'continuar', 'llevar'} and then_gerund(token, 5 if lemma(token) == 'llevar' else 3) is not None


AUXILIARIES = lemmas('estar seguir continuar llevar ir venir andar quedar pasar acabar terminar ser')


def gerund_manner(token):
    if not gerund(token):
        return False
    before = token.doc[max(token.i - 3, 0):token.i]
    if low(token) == 'dependiendo' or re.fullmatch(r'est(oy|á\w*|amos|uv\w+)', at(token.doc, token.i - 1)) \
            or at(token.doc, token.i - 1) == 'y' and any(gerund(other) for other in before):
        return False
    earlier = token.doc[max(token.i - 10, token.sent.start):token.i]
    if not any(finite(other) for other in token.sent) or token.i and token.nbor(-1).pos_ == 'NOUN' \
            or not any(other.text in {',', ';'} for other in earlier) \
            and any(lemma(other) in {'ver', 'oír', 'escuchar'} and other.pos_ in {'VERB', 'AUX'} for other in earlier) \
            or any(lemma(other) == 'estar' for other in earlier[-4:]) and not any(other.is_punct for other in earlier[-4:]):
        return False
    return not any(lemma(other) in AUXILIARIES and all(x.pos_ in {'ADV', 'PRON'} for x in token.doc[other.i + 1:token.i]) for other in before) and \
        lemma(token) not in {'haber', 'ser'}


def aspect(token):
    lem = lemma(token)
    if token.pos_ not in {'VERB', 'AUX'}:
        return low(token) == 'punto' and at(token.doc, token.i - 1) == 'a' and at(token.doc, token.i + 1) == 'de'
    if lem == 'soler':
        return then_infinitive(token) is not None
    if lem == 'poner' and set(pronouns(token)) & REFLEXIVES:
        return then_infinitive(token, 'a') is not None
    return False


def al_infinitive(token):
    return low(token) == 'al' and token.i + 1 < len(token.doc) and bool(INFINITIVE.search(at(token.doc, token.i + 1))) and token.nbor().pos_ in {'VERB', 'AUX'}


CAUSES = lemmas('culpa falta miedo motivo razón amor causa necesidad miedo vergüenza envidia problema crisis interés ayuda '
                'regalo apoyo esfuerzo trabajo euro peso dólar precio')


def por_para(doc):
    """*Por* of cause or exchange (before an infinitive or a noun of cause or price) and *para* of goal or recipient."""
    fixed = lemmas('favor eso ejemplo supuesto fin lo cierto tanto qué que culpa si ello')
    for token in doc:
        word = low(token)
        if word not in {'por', 'para'} or token.i + 1 >= len(doc):
            continue
        following = token.nbor()
        if word == 'por':
            other = skip(doc, token.i + 1, words=lemmas('el la los las un una su sus mi tu este esta'), pos=('NUM',))
            if bool(INFINITIVE.search(low(following))) and following.pos_ in {'VERB', 'AUX'} or other is not None and lemma(other) in CAUSES:
                yield token.i
        elif low(following) not in fixed and not infinitive(following) and following.pos_ in {'NOUN', 'PROPN', 'PRON', 'DET'}:
            yield token.i


VERB_PREPOSITIONS = {
    'pensar': {'en'}, 'creer': {'en'}, 'soñar': {'con'}, 'confiar': {'en'}, 'insistir': {'en'}, 'tardar': {'en'}, 'enamorar': {'de'},
    'acordar': {'de'}, 'depender': {'de', 'del'}, 'tratar': {'de'}, 'ayudar': {'a'}, 'aprender': {'a'}, 'contar': {'con'},
    'consistir': {'en'}, 'casar': {'con'}, 'olvidar': {'de', 'del'}, 'preocupar': {'por', 'de'}, 'quejar': {'de', 'del'},
    'fijar': {'en'}, 'convertir': {'en'}, 'participar': {'en'}, 'interesar': {'por'}, 'jugar': {'a', 'al'}, 'encargar': {'de', 'del'},
    'dedicar': {'a', 'al'}, 'carecer': {'de'}, 'disfrutar': {'de', 'del'}, 'influir': {'en'}, 'acostumbrar': {'a', 'al'}, 'atrever': {'a'},
    'negar': {'a'}, 'arrepentir': {'de'}, 'enterar': {'de', 'del'}, 'despedir': {'de', 'del'}, 'reír': {'de', 'del'}, 'asistir': {'a', 'al'},
    'renunciar': {'a', 'al'}, 'contribuir': {'a', 'al'}, 'basar': {'en'}, 'centrar': {'en'},
}
PRONOMINAL_ONLY = {'acordar', 'enamorar', 'casar', 'olvidar', 'preocupar', 'quejar', 'fijar', 'convertir', 'dedicar', 'acostumbrar', 'negar', 'enterar', 'despedir', 'reír', 'interesar'}


def verb_preposition(doc):
    for token in doc:
        lem = lemma(token)
        if token.pos_ not in {'VERB', 'AUX'}:
            continue
        if lem in VERB_PREPOSITIONS and at(doc, token.i + 1) in VERB_PREPOSITIONS[lem]:
            if lem not in PRONOMINAL_ONLY or set(pronouns(token)) & REFLEXIVES:
                yield token.i
        elif lem == 'dar' and at(doc, token.i + 1) == 'cuenta' and at(doc, token.i + 2) in {'de', 'del'}:
            yield token.i
        elif lem == 'tener' and at(doc, token.i + 1) in {'ganas', 'miedo'} and at(doc, token.i + 2) in {'de', 'del', 'a', 'al'}:
            yield token.i


def ser_estar_meaning(token):
    if token.pos_ not in {'VERB', 'AUX'}:
        return False
    if lemma(token) == 'parecer' and finite(token):
        following = skip(token.doc, token.i + 1, words=lemmas('muy tan un poco bastante más menos'), pos=())
        return following is not None and (following.pos_ == 'ADJ' or low(following) == 'que')
    return lemma(token) == 'estar' and at(token.doc, token.i + 1) == 'de' and at(token.doc, token.i + 2) in \
        lemmas('camarero camarera profesor profesora director directora dependiente becario jefe encargado secretario médico voluntario vigilante portero')


def superlative(doc):
    for token in doc:
        word = low(token)
        if re.search(r'ísim[oa]s?$', word) and word not in {'muchísimo'} or word == 'muchísimo':
            yield token.i
        elif word in {'más', 'menos', 'mejor', 'peor', 'mejores', 'peores'}:
            before = [at(doc, token.i - 1), at(doc, token.i - 2)]
            if (before[0] in ARTICLES or before[1] in ARTICLES and doc[token.i - 1].pos_ == 'NOUN') and \
                    any(low(other) in {'de', 'del'} for other in doc[token.i + 1:token.i + 4]) and at(doc, token.i + 1) not in {'de', 'del'}:
                yield token.i


BODY = lemmas('cabeza mano pie brazo pierna cara ojo boca nariz oreja pelo diente dedo espalda cuello corazón estómago piel rodilla '
              'hombro frente mejilla labio garganta uña chaqueta abrigo zapato camisa ropa bolso cartera móvil coche maleta pantalón sombrero')


def possessive_dative(doc):
    for token in doc:
        if token.pos_ not in {'VERB', 'AUX'} or not set(pronouns(token)) & (DATIVE - {'le', 'les'} | {'le', 'les', 'se'}):
            continue
        article = skip(doc, token.i + 1, words=set(), pos=('ADV',))
        if article is None or low(article) not in ARTICLES or article.i + 1 >= len(doc):
            continue
        if lemma(token) not in {'decir', 'dar', 'unir', 'encantar', 'gustar', 'interesar', 'fascinar'} and lemma(article.nbor()) in BODY and set(pronouns(token)) & (DATIVE | {'se'}):
            yield token.i


# --- B2 ---

def imperfect_subjunctive(token):
    return simple(token, 'subi')


SAYING = lemmas('decir pedir ordenar rogar suplicar aconsejar recomendar exigir sugerir gritar mandar')


def unreal(pluperfect):
    def find(doc):
        for token in doc:
            if low(token) != 'si' or at(doc, token.i - 1) == 'como':
                continue
            verb = verb_after(token)
            if verb is None or tense(verb) != 'subi' or bool(compound(verb)) != pluperfect:
                continue
            if any(tense(other) == 'cond' for other in token.sent):
                yield verb.i
    return find


def pluperfect_subjunctive(token):
    if tense(token) != 'subi' or not compound(token):
        return False
    for other in reversed(token.doc[max(token.i - 7, 0):token.i]):
        if low(other) == 'si' or other.is_punct:
            return False
        if low(other) in {'que', 'ojalá', 'cuando', 'como'}:
            return True
    return False


def future_in_past(doc):
    yield from ir_a({'imp'})(doc)
    for token in doc:
        if low(token) == 'que' and token.i:
            main = next((other for other in reversed(doc[max(token.i - 3, 0):token.i]) if other.pos_ in {'VERB', 'AUX'}), None)
            if main is not None and lemma(main) in lemmas('decir prometer pensar creer asegurar anunciar explicar saber contestar responder') and tense(main) in {'pret', 'imp'}:
                verb = verb_after(token)
                if verb is not None and tense(verb) == 'cond':
                    yield verb.i


def negated_belief(doc):
    yield from governed(lemmas('creer pensar parecer opinar considerar'), {'subp', 'subi'}, negated=True)(doc)
    for token in doc:
        if low(token) == 'que' and token.i > 2 and low(doc[token.i - 1]) in {'cierto', 'verdad', 'seguro', 'evidente'} and any(low(other) == 'no' for other in doc[max(token.i - 4, 0):token.i]):
            verb = verb_after(token)
            if verb is not None and tense(verb) in {'subp', 'subi'}:
                yield verb.i


def como_segun(doc):
    for token in doc:
        word = low(token)
        if word not in {'como', 'donde', 'según'} or at(doc, token.i + 1) == 'si':
            continue
        before = doc[max(token.i - 2, 0):token.i]
        if token.text == 'Como' or word == 'donde' and any(other.pos_ in {'NOUN', 'PROPN'} for other in before) \
                or word == 'como' and at(doc, token.i + 1) in {'estas', 'estos', 'esta', 'este'}:
            continue
        verb = verb_after(token, 4, stop=',.;:!?¿¡()«»"—–…')
        if verb is None:
            continue
        between = doc[token.i + 1:verb.i]
        if not all(other.pos_ in {'PRON', 'ADV'} for other in between):
            continue
        if word == 'según' or tense(verb) == 'subp' and at(doc, token.i - 1) not in {'tanto', 'así', 'tal'} and not sentence_start(doc, token.i) \
                or word == 'como' and lemma(verb) in {'decir', 'saber', 'querer', 'indicar', 'explicar', 'mencionar', 'señalar'} and tense(verb) in {'pres', 'pret', 'imp'}:
            yield token.i


def concessive_mood(doc):
    yield from after(['aunque', 'a pesar de que', 'pese a que', 'aun cuando'], {'subp', 'subi'})(doc)
    yield from phrases('por mucho que', 'por más que')(doc)


def immediacy(doc):
    for token in doc:
        i = token.i
        if phrase(doc, i, 'en', 'cuanto') and at(doc, i + 2) not in {'a', 'al', 'tal'} or phrase(doc, i, 'tan', 'pronto', 'como') \
                or phrase(doc, i, 'una', 'vez', 'que') or phrase(doc, i, 'nada', 'más') and i + 2 < len(doc) and infinitive(doc[i + 2]):
            yield i
        elif low(token) == 'apenas':
            verb = verb_after(token, 4)
            if verb is not None and any(low(other) == 'cuando' for other in doc[verb.i:token.sent.end]):
                yield i


def result_links(doc):
    for token in doc:
        i = token.i
        if phrases_at(doc, i, 'de manera que', 'de modo que', 'con lo que', 'por lo que', 'con lo cual', 'por lo cual') and at(doc, i + 3) not in {'respecta', 'respeta', 'más', 'menos'} \
                and not phrases_at(doc, i + 3, 'se refiere') and (not phrases_at(doc, i, 'con lo que', 'por lo que') or at(doc, i - 1) == ','):
            yield i
        elif low(token) in {'tan', 'tanto', 'tanta', 'tantos', 'tantas'} and at(doc, i - 1) not in {'de', 'los', 'las', 'por', 'un', ','} \
                and not (low(token) == 'tan' and i and doc[i - 1].pos_ == 'NOUN') and not phrases_at(doc, i + 1, 'por', 'de'):
            for other in doc[i + 1:i + 7]:
                if other.text in '.!?;:':
                    break
                if low(other) == 'como':
                    break
                if low(other) == 'que' and other.i > i + 1:
                    before = doc[other.i - 1]
                    if verb_after(other, 5) is not None and low(before) not in {'más', 'menos', 'las', 'los', 'la', 'el', 'lo'} \
                            and lemma(before) not in {'querer', 'cuando'} and before.pos_ != 'ADP' and low(before) not in {'seguro', 'claro'}:
                        yield i
                    break


def phrases_at(doc, i, *items):
    return any(phrase(doc, i, *item.split()) for item in items)


def preposition_relative(doc):
    prepositions = lemmas('a con de del en por para sin sobre entre hacia desde contra tras según')
    for token in doc:
        word = low(token)
        if not token.i:
            continue
        before = at(doc, token.i - 1)
        if word in {'quien', 'quienes'} and before in prepositions and token.i > 1 and doc[token.i - 2].pos_ in {'NOUN', 'PROPN', 'PRON', 'ADJ'}:
            yield token.i
        elif word == 'donde' and before in prepositions - {'según'} and token.i > 1 and doc[token.i - 2].pos_ in {'NOUN', 'PROPN', 'ADJ'}:
            yield token.i
        elif word == 'que' and before in ARTICLES and at(doc, token.i - 2) in prepositions and token.i > 2 and doc[token.i - 3].pos_ in {'NOUN', 'PROPN', 'ADJ'}:
            yield token.i


def relative_quien(doc):
    for token in doc:
        word, before = low(token), at(doc, token.i - 1)
        noun = token.i and doc[token.i - 1].pos_ in {'NOUN', 'PROPN', 'ADJ'}
        if word in {'quien', 'quienes'} and not noun and before != ',':
            if not (before in lemmas('a con de para por') and token.i > 1 and doc[token.i - 2].pos_ in {'NOUN', 'PROPN'}):
                yield token.i
        elif word == 'que' and before in {'el', 'los', 'la', 'las', 'lo'} and token.i > 1:
            two = doc[token.i - 2]
            if before == 'lo' and low(two) in {'con', 'por'}:
                continue
            if two.pos_ in {'NOUN', 'PROPN'} or two.pos_ == 'ADP' and token.i > 2 and doc[token.i - 3].pos_ in {'NOUN', 'PROPN'}:
                continue
            if before != 'lo' and (two.text in {',', '—'} or two.pos_ in {'ADP', 'PRON'}):
                continue
            yield token.i


def neuter_lo(token):
    if low(token) != 'lo' or token.i + 1 >= len(token.doc):
        return False
    following = token.nbor()
    if low(following) in {'más', 'menos'} and token.i + 2 < len(token.doc):
        following = token.doc[token.i + 2]
    if low(following) == 'alto' or at(token.doc, token.i - 1) == 'de' and at(token.doc, token.i + 1) == 'más' \
            or at(token.doc, following.i + 1) in {'que', 'posible'} and low(following) != 'único':
        return False
    return following.pos_ == 'ADJ' and low(following) not in {'que', 'cual', 'mismo', 'ancho', 'largo', 'relativo'} and not low(following).endswith(('s', 'a'))


def nonrestrictive(doc):
    for token in doc:
        if low(token) not in {'que', 'quien', 'quienes', 'donde', 'cual', 'cuales'} or token.i < 3:
            continue
        i = token.i - 1
        if low(token) in {'cual', 'cuales'}:
            i -= 1
        if at(doc, i) != ',':
            continue
        before = doc[i - 1]
        if low(token) == 'que' and token.pos_ != 'PRON' or before.pos_ not in {'NOUN', 'PROPN'}:
            continue
        if verb_after(token, 7) is not None:
            yield token.i


def passive(token):
    if not participle(token):
        return False
    for i in range(token.i - 1, max(token.i - 4, -1), -1):
        other = token.doc[i]
        if lemma(other) == 'ser' and other.pos_ in {'AUX', 'VERB'}:
            return token.pos_ == 'VERB' or at(token.doc, token.i + 1) == 'por'
        if other.pos_ != 'ADV':
            return False
    return False


def result_state(token):
    if lemma(token) != 'estar' or token.pos_ not in {'AUX', 'VERB'}:
        return False
    other = skip(token.doc, token.i + 1, words=lemmas('muy tan un poco bastante totalmente'), pos=('ADV',))
    return other is not None and participle(other) and other.i - token.i < 5


def change_verbs(token):
    lem = lemma(token)
    if lem not in {'poner', 'quedar', 'hacer', 'volver'} or token.pos_ not in {'VERB', 'AUX'} or not set(pronouns(token)) & REFLEXIVES:
        return False
    if not any(agrees(p, token) for p in clitics(token)) and not enclitics(token):
        return False
    following = skip(token.doc, token.i + 1, words=lemmas('muy tan un una poco bastante más cada vez'), pos=())
    if following is None:
        return False
    if lem == 'quedar':
        return following.pos_ == 'ADJ' or participle(following)
    return following.pos_ == 'ADJ' or lem in {'hacer', 'volver'} and following.pos_ == 'NOUN' and lemma(following) in \
        lemmas('amigo famoso millonario médico rico vegetariano adicto loco')


def ser_estar_change(doc):
    changing = lemmas('listo rico malo aburrido verde atento vivo orgulloso despierto delicado interesado')
    events = lemmas('fiesta concierto reunión boda clase examen conferencia partido exposición ceremonia presentación cena función curso')
    for token in doc:
        if lemma(token) not in {'ser', 'estar'} or token.pos_ not in {'AUX', 'VERB'}:
            continue
        following = skip(doc, token.i + 1, words=lemmas('muy tan un poco bastante más'), pos=())
        if following is not None and lemma(following) in changing:
            yield token.i
        elif lemma(token) == 'ser' and at(doc, token.i + 1) in {'en', 'a'} and any(lemma(other) in events for other in doc[max(token.i - 4, 0):token.i]):
            yield token.i


QUESTION = lemmas('qué cómo dónde cuándo quién quiénes cuál cuáles cuánto cuánta cuántos cuántas adónde')


def indirect_questions(doc):
    verbs = lemmas('saber preguntar entender explicar decir averiguar recordar ver comprobar imaginar contar descubrir decidir')
    for token in doc:
        word = low(token)
        if not (word in QUESTION or word == 'si' or phrase(doc, token.i, 'por', 'qué')):
            continue
        main = next((other for other in reversed(doc[max(token.i - 3, 0):token.i]) if other.pos_ in {'VERB', 'AUX'}), None)
        if main is None or lemma(main) not in verbs or not all(other.pos_ in {'PRON', 'ADP', 'ADV'} for other in doc[main.i + 1:token.i]):
            continue
        if word == 'si' and lemma(main) not in {'saber', 'preguntar', 'ver', 'comprobar', 'averiguar', 'decidir'}:
            continue
        yield token.i


def dubitative(doc):
    yield from words('quizá quizás posiblemente probablemente')(doc)
    yield from phrases('tal vez', 'capaz que')(doc)


def topicalized(doc):
    for token in doc:
        if low(token) not in OBJECT or token.i < 2 or token.i + 1 >= len(doc) or not finite(token.nbor()):
            continue
        start = token.sent.start
        while start < token.i and (doc[start].is_punct or doc[start].is_space or low(doc[start]) in {'y', 'pero'}):
            start += 1
        head = doc[start:token.i]
        if not 1 <= len(head) <= 6 or any(finite(other) or other.is_punct and other.text != ',' for other in head):
            continue
        first = low(head[0])
        if first in {'eso', 'esto', 'todo'} and len(head) <= 2 or first in {'a', 'al'} and any(other.pos_ in {'NOUN', 'PROPN'} for other in head) \
                or any(other.dep_ == 'obj' and other.head == token.nbor() and other.pos_ == 'NOUN' for other in head):
            yield token.i


# --- C1 ---

def historic_present(doc):
    """A simple present in the same clause as *en* plus a year."""
    for token in doc:
        if not (re.fullmatch(r'1\d{3}|200\d|201\d', token.text) and at(doc, token.i - 1) == 'en'):
            continue
        for other in doc[max(token.i - 8, token.sent.start):min(token.i + 8, token.sent.end)]:
            between = doc[min(other.i, token.i) + 1:max(other.i, token.i)]
            if simple(other, 'pres') and lemma(other) not in {'poder', 'tener', 'contar', 'haber'} and (lemma(other) != 'ser' or at(doc, other.i + 1) == 'en') \
                    and not any(x.text in ',.;:()' or finite(x) for x in between):
                yield other.i


def regional_preterite(doc):
    """A preterite in the same clause as a word for today."""
    for token in doc:
        if tense(token) != 'pret' or compound(token):
            continue
        for other in doc[max(token.sent.start, token.i - 6):min(token.sent.end, token.i + 7)]:
            between = doc[min(other.i, token.i) + 1:max(other.i, token.i)]
            today = low(other) == 'recién' or low(other) == 'hoy' and at(doc, other.i + 1) != 'en' and at(doc, other.i - 1) != 'que' \
                or phrases_at(doc, other.i, 'esta mañana', 'esta tarde', 'esta semana', 'este año')
            if today and not any(x.text in ',.;:—' or finite(x) for x in between):
                yield token.i
                break


def mood_negation(doc):
    yield from governed(lemmas('creer pensar parecer decir ver recordar sentir notar saber opinar significar querer'.replace(' querer', '')), {'subp', 'subi', 'pres', 'imp', 'pret'}, negated=True)(doc)
    yield from (i for i in phrases('no porque')(doc) if at(doc, i + 2) != ',')


def independent_subjunctive(doc):
    for token in doc:
        if not sentence_start(doc, token.i):
            continue
        word = low(token)
        if word in {'que', 'así', 'quién'}:
            verb = verb_after(token, 5)
            if verb is not None and tense(verb) in ({'subp'} if word != 'quién' else {'subi'}):
                yield verb.i


def como_si(doc):
    yield from phrases('como si')(doc)


REDUPLICATED = re.compile(r'^(como|lo|quien|donde|cuando|que|cueste|adonde)$')


def reduplicated(doc):
    for token in doc:
        i = token.i
        for step in (2, 3):
            if i + step < len(doc) and REDUPLICATED.match(at(doc, i + 1)) and low(doc[i + step]) == low(token) and len(token.text) > 2 \
                    and doc[i + step].pos_ in {'VERB', 'AUX'} and tense(doc[i + step]) in {'subp', 'subi', 'subf', 'impv'}:
                yield i
                break
    yield from (token.i for token in doc if phrase(doc, token.i, 'tanto', 'si'))


def como_condition(doc):
    for token in doc:
        if low(token) == 'como' and (clause_start(token) or at(doc, token.i - 1) in {'y', 'que'}):
            verb = verb_after(token, 5)
            if verb is not None and tense(verb) in {'subp'}:
                yield verb.i


def nonfinite_condition(doc):
    for token in doc:
        if tense(token) == 'impv' or finite(token) and has(token, Mood='Imp'):
            for other in doc[token.i + 1:token.i + 6]:
                if low(other) == 'y':
                    verb = verb_after(other, 4)
                    if verb is not None and tense(verb) == 'fut':
                        yield token.i
        elif gerund(token) and clause_start(token):
            if any(tense(other) in {'fut', 'cond'} for other in doc[token.i + 1:token.sent.end]):
                yield token.i


def absolute_participle(doc):
    for token in doc:
        if phrases_at(doc, token.i, 'una vez') and token.i + 2 < len(doc) and participle(doc[token.i + 2]):
            yield token.i + 2
        elif participle(token) and clause_start(token) and not low(token).startswith('querid') and token.i + 2 < len(doc) and doc[token.i + 1].pos_ in {'DET', 'PROPN'}:
            if any(other.text == ',' for other in doc[token.i + 2:token.i + 9]) and not any(finite(other) for other in doc[token.i + 1:token.i + 4]):
                yield token.i


def predicative(doc):
    chosen = lemmas('llegar volver salir entrar vivir caminar mirar dormir regresar despertar levantar ir venir marchar terminar acabar '
                    'sonreír esperar correr andar nacer morir')
    for token in doc:
        if lemma(token) not in chosen or token.pos_ != 'VERB' or lemma(token) == 'volver' and pronouns(token):
            continue
        other = skip(doc, token.i + 1, words=lemmas('muy tan un poco bastante'), pos=('ADV',))
        if other is not None and other.pos_ != 'PROPN' and at(doc, other.i + 1) not in {'a', 'al'} and low(other) not in {'rápido'} and not low(other).endswith('mente') \
                and not low(token).startswith('fu') and (other.pos_ == 'ADJ' or participle(other)) and other.i - token.i < 4 and \
                (other.i + 1 >= len(doc) or doc[other.i + 1].pos_ not in {'NOUN', 'PROPN'}) and doc[other.i - 1].pos_ != 'DET' \
                and lemma(other) not in lemmas('primero último próximo siguiente solo'):
            yield other.i


def perception(token):
    if lemma(token) not in {'ver', 'oír', 'escuchar', 'sentir', 'mirar', 'observar', 'contemplar'} or token.pos_ not in {'VERB', 'AUX'}:
        return False
    doc = token.doc
    for i in range(token.i + 1, min(token.i + 7, len(doc))):
        if gerund(doc[i]) or infinitive(doc[i]) and doc[i].pos_ == 'VERB':
            between = doc[token.i + 1:i]
            obj = clitics(token) or enclitics(token) or any(other.pos_ in {'NOUN', 'PROPN', 'PRON'} for other in between)
            return bool(obj) and not any(low(other) in {'que', 'para', 'sin', 'al', ',', 'de', 'y', 'por'} or finite(other)
                                         or lemma(token) == 'sentir' and (other.pos_ == 'ADJ' or low(other) == 'a') for other in between)
        if doc[i].is_punct:
            return False
    return False


def nominal_infinitive(token):
    if low(token) not in {'el', 'un'} or token.i + 1 >= len(token.doc):
        return False
    other = token.nbor()
    if other.pos_ == 'ADJ' and token.i + 2 < len(token.doc):
        other = token.doc[token.i + 2]
    return bool(INFINITIVE.search(low(other))) and other.pos_ in {'VERB', 'AUX'} and low(other) not in {'ser'}


def gerund_external(token):
    if not gerund(token) or not gerund_manner(token) and lemma(token) != 'ser':
        return False
    if lemma(token) == 'ser':
        return clause_start(token)
    return clause_start(token) and any(child.dep_ == 'nsubj' and child.i > token.i for child in token.children)


def accidental(token):
    found = pronouns(token)
    return lemma(token) in {'caer', 'olvidar', 'romper', 'perder', 'quemar', 'acabar', 'escapar', 'estropear', 'derramar', 'averiar', 'terminar'} and \
        any(first == 'se' and second in DATIVE for first, second in zip(found, found[1:]))


def interest_dative(token):
    if lemma(token) not in {'comer', 'beber', 'tomar', 'fumar', 'leer', 'tragar', 'zampar', 'saber', 'conocer', 'ganar'} or token.pos_ != 'VERB':
        return False
    found = clitics(token)
    if not (found and found[0] in REFLEXIVES and agrees(found[0], token) or set(enclitics(token)) & REFLEXIVES):
        return False
    following = skip(token.doc, token.i + 1, words=set(), pos=('ADV',))
    return following is not None and (low(following) in {'un', 'una', 'dos', 'tres', 'todo', 'toda', 'todos', 'todas', 'el', 'la'} or following.like_num) \
        or bool(set(found) & OBJECT) and lemma(token) in {'saber', 'comer', 'beber'}


def inceptive(token):
    link = {'echar': 'a', 'romper': 'a', 'llegar': 'a', 'acabar': 'por'}.get(lemma(token))
    if not link or token.pos_ not in {'VERB', 'AUX'}:
        return False
    return (lemma(token) != 'echar' or bool(set(pronouns(token)) & REFLEXIVES)) and then_infinitive(token, link) is not None


def gradual(token):
    lem = lemma(token)
    if token.pos_ not in {'VERB', 'AUX'}:
        return False
    if lem in {'ir', 'venir', 'andar'}:
        return then_gerund(token) is not None
    if lem in {'llevar', 'tener', 'dejar'}:
        other = skip(token.doc, token.i + 1, words=set(), pos=('ADV', 'NUM'))
        return other is not None and participle(other) and other.i - token.i < 4 and other.pos_ == 'VERB'
    return False


def progression(doc):
    yield from phrases('a medida que')(doc)
    for token in doc:
        if low(token) == 'tras':
            yield token.i
        elif low(token) == 'conforme' and verb_after(token, 4) is not None:
            yield token.i


def formal_result(doc):
    yield from phrases('de ahí que', 'así pues', 'por consiguiente')(doc)


SUBJECT_AFTER = lemmas('decir explicar afirmar preguntar responder contestar comentar señalar asegurar exclamar gritar advertir '
                       'llegar aparecer surgir existir venir morir nacer quedar salir ocurrir suceder caer '
                       'vivir fallecer circular sonar brillar entrar')


def word_order(token):
    """Only verbs of saying and verbs without an object, where the noun after them is safely the subject."""
    if lemma(token) not in SUBJECT_AFTER:
        return False
    if not finite(token) and token.dep_ not in {'ROOT'}:
        return False
    if lemma(token) in GUSTAR | {'gustar', 'haber', 'parecer', 'pasar'} or 'se' in clitics(token) or any(other.text in '¿?' for other in token.sent):
        return False
    number, person = token.morph.get('Number'), token.morph.get('Person')
    return finite(token) and person == ['3'] and any(
        child.dep_ == 'nsubj' and child.i > token.i and child.pos_ in {'NOUN', 'PROPN', 'PRON'} and low(child) != 'que'
        and child.i - token.i < 5 and child.morph.get('Number') in ([], number) for child in token.children)


def emphatic_article(token):
    if low(token) != 'lo' or token.i + 2 >= len(token.doc):
        return False
    middle = token.nbor()
    return middle.pos_ in {'ADJ', 'ADV'} and low(middle) not in {'más', 'menos', 'mucho', 'poco', 'único', 'mismo', 'primero', 'último', 'mejor', 'peor', 'antes'} \
        and at(token.doc, token.i + 2) == 'que'


def attribute_lo(token):
    return lemma(token) in {'ser', 'estar', 'parecer'} and finite(token) and 'lo' in clitics(token) and at(token.doc, token.i + 1) != 'que' and \
        (token.i + 1 >= len(token.doc) or token.nbor().is_punct or token.nbor().pos_ in {'ADV', 'CCONJ', 'SCONJ', 'PRON'})


# --- C2 ---

def journalistic(doc):
    for sentence in doc.sents:
        if any(low(token) == 'según' for token in sentence):
            yield from (token.i for token in sentence if tense(token) == 'cond')


def exclamatory_future(doc):
    for token in doc:
        if tense(token) == 'fut':
            before = [other.text for other in doc[token.sent.start:token.i]]
            closing = next((other.text for other in doc[token.i:token.i + 12] if other.text in '!.?'), '')
            if '¡' in before and closing == '!':
                yield token.i


def counterfactual(doc):
    for token in doc:
        if low(token) == 'casi' or phrase(doc, token.i, 'por', 'poco'):
            verb = verb_after(doc[token.i + (low(token) == 'por')], 4)
            if verb is not None and tense(verb) == 'pres' and lemma(verb) in {'caer', 'matar', 'morir', 'perder', 'atropellar', 'chocar', 'romper', 'quedar', 'desmayar', 'ahogar', 'dar'}:
                yield verb.i
        elif phrase(doc, token.i, 'si', 'llego', 'a') or phrase(doc, token.i, 'si', 'llega', 'a') and token.i + 3 < len(doc) and infinitive(doc[token.i + 3]):
            yield token.i


def past_anterior(token):
    return low(token) in {'hube', 'hubo', 'hubiste', 'hubimos', 'hubieron'} and compound(token) is not None


def literary_conditions(doc):
    for token in doc:
        if low(token) == 'de' and clause_start(token) and token.i + 1 < len(doc) and (bool(INFINITIVE.search(at(doc, token.i + 1))) and doc[token.i + 1].pos_ in {'VERB', 'AUX'}):
            end = next((other.i for other in doc[token.i + 2:token.i + 12] if other.text == ','), None)
            if end is not None and any(tense(other) in {'cond', 'fut', 'subi'} for other in doc[end:end + 8]):
                yield token.i
        elif low(token) == 'si':
            verb = verb_after(token)
            if verb is not None and tense(verb) == 'subi':
                other = next((other for other in doc[verb.i + 1:token.sent.end] if other.text == ','), None)
                if other is not None:
                    main = verb_after(other, 4)
                    if main is not None and tense(main) == 'subi':
                        yield main.i


def concessive_literary(doc):
    yield from after(['así', 'porque'], {'subp', 'subi'}, 5, unless={'no'})(doc)
    yield from phrases('a riesgo de')(doc)


def polar(doc):
    for token in doc:
        if phrase(doc, token.i, 'ya', 'sea') or low(token) == 'ya' and clause_start(token) and (verb := verb_after(token, 4)) is not None and tense(verb) == 'subp':
            yield token.i
        elif phrase(doc, token.i, 'o', 'que') and token.i and any(tense(other) == 'subp' for other in doc[max(token.i - 5, 0):token.i]) \
                and (verb := verb_after(doc[token.i + 1], 4)) is not None and tense(verb) == 'subp' and \
                any(low(other) == 'que' for other in doc[max(token.i - 8, 0):token.i]) and sentence_start(doc, token.sent.start) and low(doc[token.sent.start]) == 'que':
            yield token.i


def colloquial_que(doc):
    for token in doc:
        if low(token) == 'que' and token.i > 1 and at(doc, token.i - 1) == ',':
            if any(finite(other) and (has(other, Mood='Imp') or tense(other) == 'impv') and other.sent == token.sent for other in doc[max(token.i - 6, 0):token.i - 1]):
                if verb_after(token, 6) is not None:
                    yield token.i


def exclamative_result(doc):
    for token in doc:
        i = token.i
        if not (phrases_at(doc, i, 'hay una de', 'había una de', 'hay cada', 'hace un', 'tiene una') and any(low(o) == 'que' for o in doc[i + 2:i + 8])):
            continue
        if any(other.text == '¡' for other in doc[max(i - 6, 0):i]) or phrases_at(doc, i, 'hay una de', 'había una de'):
            yield i


def emphatic_exclamation(token):
    return low(token) in {'menudo', 'menuda', 'menudos', 'menudas', 'vaya', 'valiente', 'bonito', 'bonita'} and at(token.doc, token.i - 1) == '¡' \
        and token.i + 1 < len(token.doc) and token.nbor().pos_ in {'NOUN', 'ADJ', 'PROPN'}


def literary_comparison(doc):
    for token in doc:
        if low(token) in {'cual', 'cuales'} and at(doc, token.i - 1) not in ARTICLES | {'lo', 'del', 'al', 'cada', 'tal'} and token.i + 1 < len(doc) and doc[token.i + 1].pos_ in {'NOUN', 'DET', 'PROPN'}:
            yield token.i
        elif low(token) == 'como' and (clause_start(token)):
            if any(phrases_at(doc, other.i, ', así', ', tal') for other in doc[token.i + 2:token.sent.end]):
                yield token.i


def absolute_relative(doc):
    yield from phrases('hecho lo cual', 'dicho lo cual')(doc)
    nouns = lemmas('asunto hecho circunstancia cuestión situación fenómeno aspecto dato detalle decisión actitud cosa extremo')
    for token in doc:
        if low(token) == 'que' and token.i > 1 and lemma(doc[token.i - 1]) in nouns - {'cosa'} and (at(doc, token.i - 2) == ',' or at(doc, token.i - 3) == ','):
            yield token.i


def predicative_relative(doc):
    for token in doc:
        if low(token) != 'que' or token.i < 3:
            continue
        noun = doc[token.i - 1]
        if noun.pos_ not in {'NOUN', 'PROPN'}:
            continue
        head = next((other for other in reversed(doc[max(token.i - 4, 0):token.i - 1]) if lemma(other) in {'ver', 'oír'} and other.pos_ == 'VERB' or low(other) == 'con'), None)
        if head is None or any(other.is_punct for other in doc[head.i:token.i]):
            continue
        verb = verb_after(token, 4)
        if verb is not None and (low(head) != 'con' or sentence_start(doc, head.i)) and tense(verb) in {'pres', 'imp'}:
            yield token.i


def compound_gerund(token):
    return low(token).startswith('habiendo') or low(token) in {'habiéndose', 'habiéndole', 'habiéndolo'}


def independent_nonfinite(doc):
    for sentence in doc.sents:
        tokens = [token for token in sentence if not token.is_space]
        if not tokens or tokens[0].text not in {'¡', '¿', '—', '-'}:
            continue
        inner = []
        for token in tokens[1:]:
            if token.text in {'!', '?'}:
                break
            inner.append(token)
        else:
            continue
        if any(token.text in '¡¿' for token in inner[1:]) or any(finite(token) for token in inner) or len(inner) > 8:
            continue
        for token in inner:
            if (infinitive(token) or gerund(token)) and at(doc, token.i - 1) not in {'a', 'sin', 'para', 'de'}:
                yield token.i
                break


def emphatic_subject(token):
    if low(token) not in {'yo', 'tú', 'él', 'ella', 'ellos', 'ellas'} or token.i < 2:
        return False
    before = token.nbor(-1)
    following = at(token.doc, token.i + 1)
    return (finite(before) and lemma(before) not in {'ser', 'gustar'} or before.pos_ == 'ADJ') and (following in {'', '.', '!', ',', '?'})


def focus_fronting(doc):
    for token in doc:
        if not finite(token) or clitics(token) or lemma(token) in GUSTAR | {'gustar', 'ser', 'estar', 'haber'}:
            continue
        for child in token.children:
            if child.dep_ == 'obj' and child.i < token.i and token.i - child.i < 4 and child.pos_ in {'NOUN', 'PROPN', 'PRON'} \
                    and low(child) not in {'que', 'qué', 'lo', 'cual', 'cuánto', 'quién', 'nada', 'algo'} and child.i >= token.sent.start \
                    and all(low(other) not in QUESTION | {'que', 'cuanto'} for other in doc[token.sent.start:child.i + 1]):
                first = token.sent.start
                while first < child.i and doc[first].is_punct:
                    first += 1
                if child.i - first <= 2:
                    yield token.i


DETECTORS = {
    'a1-present-regular': each(regular_present),
    'a1-ser-identify': each(ser_identify),
    'a1-estar-location-state': each(estar_place),
    'a1-hay-estar': hay_estar,
    'a1-agreement': each(agreement),
    'a1-articles': each(lambda t: low(t) in lemmas('el la los las un una unos unas al del') and t.pos_ in {'DET', 'ADP'}),
    'a1-possessives': each(possessive),
    'a1-demonstratives': words('este esta estos estas ese esa esos esas aquel aquella aquellos aquellas esto eso aquello'),
    'a1-gustar': each(gustar),
    'a1-questions': words('?'),
    'a1-negation': words('no también tampoco'),
    'a1-coordination': each(coordination),
    'a1-porque': join(words('porque'), phrases('por qué')),
    'a1-para-infinitive': each(lambda t: low(t) == 'para' and t.i + 1 < len(t.doc) and infinitive(t.nbor())),
    'a1-infinitive-complement': each(lambda t: lemma(t) == 'querer' and finite(t) and then_infinitive(t) is not None),
    'a1-relative-que': relative_que({'pres'}),
    'a1-subject-pronouns': each(lambda t: low(t) in lemmas('yo tú él ella nosotros nosotras vosotros vosotras ellos ellas usted ustedes') and t.dep_ in {'nsubj', 'nsubj:pass'}),
    'a1-muy-mucho': each(muy_mucho),
    'a1-quantifiers': each(quantifier),
    'a1-place-adverbs': words('aquí acá ahí allí allá'),
    'a1-prepositions': place_prepositions,
    'a1-voseo-present': each(lambda t: low(t) in VOSEO),
    'a1-ir-a': ir_a({'pres'}),
    'a1-estar-gerund': estar_gerund({'pres'}),
    'a1-obligation': each(obligation),
    'a1-reflexive': each(reflexive),
    'a1-present-irregular': each(irregular_present),
    'a2-preterite': tensed('pret'),
    'a2-imperfect': tensed('imp'),
    'a2-perfect': perfect('pres'),
    'a2-imperative-affirmative': each(imperative),
    'a2-direct-object': each(direct_object),
    'a2-indirect-object': indirect_object,
    'a2-gustar-verbs': each(gustar_verbs),
    'a2-se-lo': each(two_pronouns),
    'a2-personal-a': personal_a,
    'a2-acabar-empezar': each(phases),
    'a2-comparisons': comparison,
    'a1-si-present': si_present,
    'a2-temporal-clauses': join(habitual_when, each(lambda t: (phrases_at(t.doc, t.i, 'antes de', 'después de') and t.i + 2 < len(t.doc) and infinitive(t.doc[t.i + 2])))),
    'a2-time-spans': time_spans,
    'a2-weather-impersonal': weather,
    'a1-consequence': consequence,
    'a2-negative-words': each(negative_words),
    'a2-indefinites': words('otro otra otros otras demasiado demasiada demasiados demasiadas todo toda todos todas algún alguno alguna algunos algunas ningún ninguno ninguna'),
    'a2-stressed-possessives': each(stressed_possessive),
    'a2-exclamations': each(exclamation),
    'a2-modals': each(modals),
    'a2-prepositional-pronouns': each(prepositional_pronoun),
    'a2-relative-donde': join(relative_que({'pret', 'imp', 'fut'}), each(donde_relative)),
    'a2-voseo-imperative': voseo_imperative,
    'b1-past-interrupted': past_interrupted,
    'b1-past-progressive': each(past_progressive),
    'b1-pluperfect': perfect('imp'),
    'b1-future': tensed('fut'),
    'b1-conditional': each(conditional_verbs),
    'b1-subjunctive-wishes': wishes,
    'b1-subjunctive-requests': requests,
    'b1-subjunctive-reactions': reactions,
    'b1-cuando-subjunctive': after(['cuando', 'antes de que'], {'subp'}, 6, unless={'y', 'aun'}),
    'b1-para-que': after(['para que'], {'subp'}, 7),
    'b1-negative-imperative': negative_imperative,
    'a2-reported-present': reported({'pres', 'fut'}, {'decir'}, {'pres'}),
    'b1-reported-past': reported({'imp'}, lemmas('decir pensar creer contar explicar responder contestar comentar asegurar'), {'pret', 'imp'}),
    'b1-se-impersonal': each(se_impersonal),
    'b1-subjunctive-relative': subjunctive_relative,
    'b1-aunque-indicative': aunque_indicative,
    'a2-como-cause': como_cause,
    'b1-pronominal-emotion': each(pronominal_emotion),
    'b1-seguir-gerund': each(keep_gerund),
    'b1-gerund-manner': each(gerund_manner),
    'b1-aspect-periphrases': each(aspect),
    'b1-al-infinitive': each(al_infinitive),
    'b1-mientras-hasta': lambda doc: [i for i in after(['mientras', 'hasta que'], {'pres', 'pret', 'imp'})(doc)
                                      if not any(phrases_at(doc, j, 'mientras que') for j in range(max(i - 8, 0), i))],
    'b1-por-para': por_para,
    'b1-verb-prepositions': verb_preposition,
    'b1-ser-estar-meaning': each(ser_estar_meaning),
    'a2-superlative': superlative,
    'b1-possessive-dative': possessive_dative,
    'b2-imperfect-subjunctive': each(imperfect_subjunctive),
    'b2-reported-orders': reported({'subi'}, SAYING, {'pret', 'imp'}),
    'b2-unreal-present': unreal(False),
    'b2-unreal-past': unreal(True),
    'b2-perfect-subjunctive': perfect('subp'),
    'b2-pluperfect-subjunctive': each(pluperfect_subjunctive),
    'b2-future-perfect': perfect('fut'),
    'b2-conditional-perfect': perfect('cond'),
    'b2-future-in-past': future_in_past,
    'b2-negated-belief': negated_belief,
    'b2-como-segun': como_segun,
    'b2-concessive-mood': concessive_mood,
    'b2-temporal-immediacy': immediacy,
    'b2-conditional-links': join(lambda doc: [i for i in phrases('por si', 'siempre y cuando', 'con tal de que', 'a menos que', 'a no ser que', 'en caso de que')(doc)
                                              if not phrases_at(doc, i, 'por si fuera poco')],
                                 lambda doc: [token.i for token in doc if phrases_at(doc, token.i, 'siempre que')
                                              and (verb := verb_after(token.nbor(), 6)) is not None and tense(verb) in {'subp', 'subi'}]),
    'b2-cause-links': phrases('ya que', 'puesto que', 'debido a que', 'dado que'),
    'b2-result-links': result_links,
    'b2-sino': words('sino'),
    'b2-preposition-relative': preposition_relative,
    'b2-relative-quien': relative_quien,
    'b2-neuter-lo': each(neuter_lo),
    'b2-nonrestrictive-relative': nonrestrictive,
    'b2-passive': each(passive),
    'b2-result-state': each(result_state),
    'b2-change-verbs': each(change_verbs),
    'b2-ser-estar-change': ser_estar_change,
    'b2-indirect-questions': indirect_questions,
    'b2-dubitative': dubitative,
    'b2-topicalized-object': topicalized,
    'c1-historic-present': historic_present,
    'c1-preterite-regional': regional_preterite,
    'c1-mood-negation': mood_negation,
    'c1-independent-subjunctive': independent_subjunctive,
    'c1-como-si': como_si,
    'c1-reduplicated-concessive': reduplicated,
    'c1-scalar-concessive': phrases('incluso si', 'aun si', 'ni aunque', 'ni siquiera si'),
    'c1-como-condition': como_condition,
    'c1-nonfinite-condition': nonfinite_condition,
    'c1-neuter-relative': join(phrases('lo cual'), lambda doc: [i for i in phrases('cosa que')(doc) if at(doc, i - 1) == ',']),
    'c1-el-cual': each(lambda t: low(t) in {'cual', 'cuales'} and at(t.doc, t.i - 1) in ARTICLES | {'del', 'al'}),
    'c1-cuyo': words('cuyo cuya cuyos cuyas'),
    'c1-cuanto': each(lambda t: low(t) in {'cuanto', 'cuanta', 'cuantos', 'cuantas'} and at(t.doc, t.i - 1) not in {'en', 'unos', 'unas'}),
    'c1-absolute-participle': absolute_participle,
    'c1-predicative': predicative,
    'c1-perception-clauses': each(perception),
    'c1-nominal-infinitive': each(nominal_infinitive),
    'c1-gerund-external': each(gerund_external),
    'c1-accidental-se': each(accidental),
    'c1-interest-dative': each(interest_dative),
    'c1-aspect-inceptive': each(inceptive),
    'c1-aspect-gerund-participle': each(gradual),
    'c1-temporal-progression': progression,
    'c1-formal-cause-purpose': phrases('a causa de que', 'gracias a que', 'por culpa de que', 'con el fin de que'),
    'c1-formal-result': formal_result,
    'c1-word-order': each(word_order),
    'c1-emphatic-article': each(emphatic_article),
    'c1-attribute-lo': each(attribute_lo),
    'c2-journalistic-conditional': journalistic,
    'c2-exclamatory-future': exclamatory_future,
    'c2-indicative-counterfactual': counterfactual,
    'c2-past-anterior': each(past_anterior),
    'c2-future-subjunctive': each(lambda t: low(t) in FUTURE_SUBJUNCTIVE),
    'c2-ra-indicative': after(['desde que', 'después de que', 'luego que'], {'subi'}),
    'c2-literary-conditions': literary_conditions,
    'c2-concessive-literary': concessive_literary,
    'c2-polar-concessive': polar,
    'c2-indefinite-quiera': words('dondequiera comoquiera cuandoquiera adondequiera'),
    'c2-colloquial-que': colloquial_que,
    'c2-conque': join(words('conque'), phrases('de suerte que')),
    'c2-exclamative-result': exclamative_result,
    'c2-emphatic-exclamations': each(emphatic_exclamation),
    'c2-literary-comparison': literary_comparison,
    'c2-absolute-relative': absolute_relative,
    'c2-predicative-relative': predicative_relative,
    'c2-absolute-gerund': each(compound_gerund),
    'c2-independent-nonfinite': independent_nonfinite,
    'c2-emphatic-subject': each(emphatic_subject),
    'c2-focus-fronting': focus_fronting,
    'c2-ello': words('ello'),
}
UNMEASURED = {
    'b1-future-conjecture': 'a guess and a prediction have the same future form',
    'b1-third-plural': 'an unknown subject looks like any omitted subject named earlier',
    'b2-generic-you': 'generic and addressed tú differ only in meaning',
    'c1-imperfect-modal': 'surprise or excuse is a meaning of the ordinary imperfect',
    'c1-future-concessive': 'conceding and predicting futures before pero have the same form',
    'c2-threat-present': 'a threat is a meaning of the ordinary present',
    'c2-narrative-imperfect': 'a single completed event is a meaning of the ordinary imperfect',
    'c2-colloquial-imperfect': 'replacing the conditional is a meaning of the ordinary imperfect',
    'c2-mood-meaning': 'the shift of meaning needs interpretation of each verb',
    'c2-ironic-purpose': 'irony is not visible in the form of para que',
    'c2-ethical-dative': 'an affected person cannot be told from other datives',
}
PRECISION = {
    'a1-ser-identify': (11, 12), 'a1-estar-location-state': (12, 12), 'a1-hay-estar': (12, 12), 'a1-agreement': (12, 12),
    'a1-articles': (11, 12), 'a1-possessives': (12, 12), 'a1-demonstratives': (12, 12), 'a1-gustar': (12, 12),
    'a1-questions': (12, 12), 'a1-negation': (12, 12), 'a1-coordination': (12, 12), 'a1-porque': (12, 12),
    'a1-para-infinitive': (12, 12), 'a1-infinitive-complement': (12, 12), 'a1-subject-pronouns': (12, 12),
    'a1-muy-mucho': (12, 12), 'a1-quantifiers': (12, 12), 'a1-place-adverbs': (11, 12), 'a1-ir-a': (12, 12),
    'a1-estar-gerund': (12, 12), 'a1-obligation': (11, 12), 'a1-reflexive': (11, 12), 'a1-present-regular': (11, 12),
    'a1-prepositions': (10, 12), 'a1-relative-que': (12, 12), 'a1-present-irregular': (11, 12), 'a2-preterite': (12, 12),
    'a2-imperfect': (12, 12), 'a2-perfect': (12, 12), 'a2-imperative-affirmative': (11, 12), 'a2-direct-object': (12, 12),
    'a2-indirect-object': (11, 12), 'a2-gustar-verbs': (12, 12), 'a2-se-lo': (11, 12), 'a2-personal-a': (12, 12),
    'a2-acabar-empezar': (12, 12), 'a2-comparisons': (11, 12), 'a1-si-present': (12, 12), 'a2-temporal-clauses': (12, 12),
    'a2-time-spans': (11, 12), 'a2-weather-impersonal': (12, 12), 'a1-consequence': (11, 12), 'a2-negative-words': (12, 12),
    'a2-indefinites': (12, 12), 'a2-stressed-possessives': (12, 12), 'a2-exclamations': (12, 12), 'a2-modals': (12, 12),
    'a2-prepositional-pronouns': (12, 12), 'a2-relative-donde': (10, 12), 'b1-past-interrupted': (11, 12),
    'b1-pluperfect': (12, 12), 'b1-future': (12, 12), 'b1-conditional': (12, 12), 'b1-subjunctive-wishes': (12, 12),
    'b1-subjunctive-requests': (10, 12), 'b1-subjunctive-reactions': (12, 12), 'b1-cuando-subjunctive': (12, 12),
    'b1-para-que': (10, 12), 'b1-negative-imperative': (12, 12), 'a2-reported-present': (12, 12), 'b1-reported-past': (12, 12),
    'b1-se-impersonal': (11, 12), 'b1-subjunctive-relative': (10, 12), 'b1-aunque-indicative': (11, 12),
    'a2-como-cause': (10, 12), 'b1-pronominal-emotion': (11, 12), 'b1-seguir-gerund': (12, 12), 'b1-gerund-manner': (12, 12),
    'b1-aspect-periphrases': (12, 12), 'b1-al-infinitive': (12, 12), 'b1-mientras-hasta': (12, 12), 'b1-por-para': (11, 12),
    'b1-verb-prepositions': (12, 12), 'b1-ser-estar-meaning': (12, 12), 'a2-superlative': (12, 12),
    'b1-possessive-dative': (11, 12), 'b2-imperfect-subjunctive': (12, 12), 'b2-perfect-subjunctive': (12, 12),
    'b2-future-in-past': (11, 12), 'b2-como-segun': (12, 12), 'b2-concessive-mood': (12, 12),
    'b2-temporal-immediacy': (12, 12), 'b2-conditional-links': (11, 12), 'b2-cause-links': (12, 12),
    'b2-result-links': (11, 12), 'b2-sino': (12, 12), 'b2-preposition-relative': (10, 12), 'b2-relative-quien': (11, 12),
    'b2-neuter-lo': (12, 12), 'b2-nonrestrictive-relative': (12, 12), 'b2-passive': (11, 12), 'b2-result-state': (12, 12),
    'b2-change-verbs': (10, 12), 'b2-ser-estar-change': (12, 12), 'b2-indirect-questions': (12, 12), 'b2-dubitative': (12, 12),
    'c1-mood-negation': (11, 12), 'c1-como-si': (12, 12), 'c1-neuter-relative': (12, 12), 'c1-el-cual': (12, 12),
    'c1-cuyo': (12, 12), 'c1-absolute-participle': (11, 12), 'c1-predicative': (10, 12), 'c1-perception-clauses': (11, 12),
    'c1-nominal-infinitive': (12, 12), 'c1-accidental-se': (11, 12), 'c1-aspect-inceptive': (12, 12),
    'c1-aspect-gerund-participle': (11, 12), 'c1-temporal-progression': (10, 12), 'c1-word-order': (12, 12),
    'c2-emphatic-subject': (12, 12), 'c2-ello': (12, 12),
}
BELOW = {
    'a1-present-irregular': (12, 12), 'a2-imperative-affirmative': (10, 10), 'a2-se-lo': (5, 5), 'a2-personal-a': (12, 12),
    'a1-si-present': (10, 12), 'a2-temporal-clauses': (12, 12), 'a2-time-spans': (11, 12), 'a2-weather-impersonal': (6, 6),
    'a1-consequence': (12, 12), 'a2-indefinites': (12, 12), 'a2-stressed-possessives': (3, 3), 'a2-exclamations': (8, 8),
    'a2-modals': (12, 12), 'a2-prepositional-pronouns': (12, 12), 'b1-future': (12, 12), 'b1-conditional': (12, 12),
    'b1-negative-imperative': (2, 2), 'a2-reported-present': (12, 12), 'b1-reported-past': (11, 12),
    'b1-se-impersonal': (10, 12), 'a2-como-cause': (12, 12), 'b1-pronominal-emotion': (4, 5), 'b1-gerund-manner': (11, 12),
    'b1-aspect-periphrases': (10, 10), 'b1-por-para': (12, 12), 'b1-verb-prepositions': (12, 12),
    'b1-ser-estar-meaning': (7, 7), 'a2-superlative': (12, 12), 'b1-possessive-dative': (3, 3), 'b2-future-in-past': (11, 12),
    'b2-como-segun': (9, 9), 'b2-concessive-mood': (11, 11), 'b2-cause-links': (12, 12), 'b2-result-links': (10, 12),
    'b2-preposition-relative': (11, 12), 'b2-relative-quien': (12, 12), 'b2-nonrestrictive-relative': (12, 12),
    'b2-result-state': (12, 12), 'b2-change-verbs': (12, 12), 'b2-ser-estar-change': (12, 12),
    'b2-indirect-questions': (12, 12), 'b2-dubitative': (12, 12), 'c1-mood-negation': (10, 12), 'c1-como-si': (12, 12),
    'c1-neuter-relative': (11, 11), 'c1-el-cual': (12, 12), 'c1-absolute-participle': (11, 11), 'c1-predicative': (10, 12),
    'c1-perception-clauses': (12, 12), 'c1-nominal-infinitive': (11, 12), 'c1-accidental-se': (12, 12),
    'c1-aspect-inceptive': (11, 12), 'c1-aspect-gerund-participle': (10, 12), 'c1-temporal-progression': (10, 12),
    'c1-word-order': (12, 12), 'c2-emphatic-subject': (10, 12), 'c2-ello': (12, 12),
}
