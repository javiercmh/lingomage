"""Finds the topics of data/grammar-topics/ru.json in spaCy docs (ru_core_news_md), for topics.py.

Forms are compared in lower case with ё written as е. Where the tagger is often wrong (lemmas of sentence-initial verbs,
imperatives) pymorphy3, which the model already depends on, is asked again. A use is one token, so a construction is
reported at its marker word.
"""
import functools
import re

import pymorphy3

MORPH = pymorphy3.MorphAnalyzer()
NOMINAL = {'NOUN', 'PROPN', 'PRON'}
BREAK = {',', '.', '!', '?', ';', ':', '—', '–', '…', '(', ')', '«', '»', '"', '“', '”', '„', '-'}
END = {'.', '!', '?', '…'}


def words(text):
    return frozenset(text.split())


# ---------------------------------------------------------------- tokens

def low(token):
    return token.lower_.replace('ё', 'е')


@functools.lru_cache(maxsize=None)
def parses(word):
    return MORPH.parse(word)


@functools.lru_cache(maxsize=None)
def normal(word, lemma, verbal):
    """The tagger's lemma, unless it left a verb as it was."""
    if verbal and lemma == word:
        for parse in parses(word):
            if parse.tag.POS in {'VERB', 'INFN', 'PRTF', 'PRTS', 'GRND'}:
                return parse.normal_form.replace('ё', 'е')
    return lemma


def lem(token):
    return normal(low(token), token.lemma_.lower().replace('ё', 'е'), token.pos_ in {'VERB', 'AUX'})


def feat(token, name):
    values = token.morph.get(name)
    return values[0] if values else None


def case(token):
    return feat(token, 'Case')


def verb(token):
    return token.pos_ in {'VERB', 'AUX'}


def inf(token):
    return feat(token, 'VerbForm') == 'Inf'


def fin(token):
    return verb(token) and feat(token, 'VerbForm') == 'Fin'


def past(token):
    return fin(token) and feat(token, 'Tense') == 'Past'


def perf(token):
    return feat(token, 'Aspect') == 'Perf'


def short(token):
    return feat(token, 'Variant') == 'Short' or feat(token, 'StyleVariant') == 'Short'


def person(token):
    """A person or a pronoun standing for one."""
    if token.pos_ == 'PRON':
        return low(token) not in words('что чего чему чем это этого этому этим том все всего')
    return feat(token, 'Animacy') == 'Anim' or lem(token) in words('врач мама папа бабушка дедушка друг подруга')


def nb(token, step):
    return token.doc[token.i + step] if 0 <= token.i + step < len(token.doc) else None


def nlow(token, step):
    other = nb(token, step)
    return low(other) if other is not None else ''


def boundary(token):
    return token.text in BREAK or '\n' in token.text


@functools.lru_cache(maxsize=4096)
def layout(doc):
    """(clause of each token, sentence of each token, the lower-cased text, token at each character)."""
    clauses, sentences, clause, sentence = [], [], [], []
    for token in doc:
        clause.append(token)
        sentence.append(token)
        newline = '\n' in token.text
        if boundary(token):
            clauses += [clause] * len(clause)
            clause = []
        if token.text in END or newline or token.text in {'?!', '...'}:
            sentences += [sentence] * len(sentence)
            sentence = []
    clauses += [clause] * len(clause)
    sentences += [sentence] * len(sentence)
    parts, at = [], []
    for token in doc:
        piece = ' ' + low(token)
        parts.append(piece)
        at += [token.i] * len(piece)
    return clauses, sentences, ''.join(parts) + ' ', at


def clause(token):
    return layout(token.doc)[0][token.i]


def sentence(token):
    return layout(token.doc)[1][token.i]


def question(token):
    return any(other.text.startswith('?') for other in sentence(token)[-2:])


def first(token):
    """Nothing but punctuation stands before it in its sentence."""
    return all(not any(char.isalnum() for char in other.text) for other in sentence(token) if other.i < token.i)


def clause_start(token):
    return all(other.is_punct or other.is_space or low(other) in words('а и но да') for other in clause(token) if other.i < token.i)


def obj(adposition):
    """The word a preposition governs, looking past its modifiers."""
    modifier = None
    for step in range(1, 7):
        other = nb(adposition, step)
        if other is None or boundary(other) and other.text not in {'«', '"', '“', '„', '-'}:
            break
        if other.pos_ in {'NOUN', 'PROPN'} or other.pos_ == 'PRON' and lem(other) not in words('этот тот такой какой мой твой свой наш ваш весь'):
            return other
        if other.pos_ in {'ADJ', 'DET', 'NUM', 'PRON', 'VERB'}:
            modifier = other
        elif other.pos_ not in {'ADV', 'PUNCT', 'PART', 'CCONJ'}:
            break
    return modifier


def pp(token, prepositions, cases):
    """The object of `token` if it is one of the prepositions and its object stands in one of the cases."""
    if low(token) not in prepositions:
        return None
    other = obj(token)
    return other if other is not None and case(other) in cases else None


def preposition(token):
    """The preposition of a nominal, if any."""
    for child in token.children:
        if child.dep_ == 'case':
            return child
    for step in range(1, 5):
        other = nb(token, -step)
        if other is None:
            return None
        if other.pos_ == 'ADP':
            return other
        if other.pos_ not in {'ADJ', 'DET', 'NUM', 'ADV'}:
            return None
    return None


# ---------------------------------------------------------------- builders

def each(test):
    return lambda doc: [token.i for token in doc if test(token)]


def phrase(pattern):
    """A regular expression over the lower-cased tokens joined by spaces; the use is its first token."""
    regex = re.compile(r'(?<= )(?:' + pattern + r')(?= )')

    def find(doc):
        _, _, text, at = layout(doc)
        return [at[match.start()] for match in regex.finditer(text)]
    return find


def both(*finders):
    return lambda doc: sorted({at for finder in finders for at in finder(doc)})


def governed(prepositions, cases, test=lambda token, noun: True):
    def match(token):
        noun = pp(token, prepositions, cases)
        return noun is not None and test(token, noun)
    return each(match)


def lemma_in(lemmas, test=lambda token: True):
    return each(lambda token: verb(token) and lem(token) in lemmas and test(token))


def in_clause(token, test):
    return any(test(other) for other in clause(token) if other is not token)


def lemmas_of(tokens):
    return {lem(token) for token in tokens}


def before(token, count=8):
    """Words of the sentence in front of the token."""
    return [other for other in sentence(token) if token.i - count <= other.i < token.i]


def governor(token):
    """The nearest verb of the clause, the one before preferred."""
    verbs = [other for other in clause(token) if verb(other)]
    earlier = [other for other in verbs if other.i < token.i]
    return (earlier[-1] if earlier else verbs[0] if verbs else None)


def near_verb(token, lemmas):
    return any(verb(other) and lem(other) in lemmas for other in clause(token))


# ---------------------------------------------------------------- word lists

MOTION = words('идти пойти ходить походить ехать поехать ездить съездить прийти приходить приехать приезжать уйти уходить уехать '
               'уезжать выйти выходить выехать войти входить зайти заходить бежать побежать бегать прибежать отправиться '
               'отправляться вернуться возвращаться лететь полететь летать прилететь подойти подходить дойти доехать сходить '
               'спуститься подняться переехать проехать добраться')
SPEECH = words('сказать говорить спросить спрашивать ответить отвечать сообщить сообщать рассказать рассказывать объяснить '
               'объяснять заявить заметить написать писать добавить признаться предупредить повторить уверять утверждать')
KNOW = SPEECH | words('знать узнать думать подумать понять понимать помнить вспомнить видеть увидеть слышать услышать считать '
                      'решить решать чувствовать почувствовать надеяться верить забыть показать показывать интересоваться '
                      'интересно известно ясно понятно казаться оказаться сомневаться догадаться бояться')
TIME = words('секунда минута час день сутки неделя месяц год век время мгновение миг утро вечер ночь лето зима весна осень '
             'полчаса столетие десятилетие полгода каникулы')
MONTHS = words('январь февраль март апрель май июнь июль август сентябрь октябрь ноябрь декабрь')
WEEKDAYS = words('понедельник вторник среда четверг пятница суббота воскресенье выходной')
EMOTIONS = words('радость страх злость гнев обида стыд удивление любопытство уважение жалость ревность зависть ужас горе '
                 'счастье волнение смущение восторг досада отчаяние скука ненависть любовь благодарность вежливость '
                 'осторожность жадность гордость нетерпение неожиданность смех возмущение тоска испуг')
ABSTRACT_IN = words('отличие связь результат основное принцип частность течение план смысл случай качество целое порядок ход '
                    'процесс честь пример положение состояние форма вид жизнь момент отношение степень мера итог зависимость '
                    'соответствие действительность последнее возраст настроение восторг курс ряд первый второй конец начало '
                    'середина продолжение период эпоха детство молодость юность старость будущее прошлое настоящее время '
                    'деле самом общем целом том этом чем нем него них всем котором который ответ знак память пользу')
TRANSPORT = words('автобус машина поезд самолет метро трамвай троллейбус такси велосипед корабль лодка мотоцикл электричка пароход '
                  'катер автомобиль маршрутка грузовик вертолет теплоход яхта самокат поезде')


# ---------------------------------------------------------------- A1

def present(token):
    return fin(token) and feat(token, 'Mood') == 'Ind' and feat(token, 'Tense') == 'Pres' and lem(token) not in words('быть есть дать хотеть')


def past_l(token):
    return (past(token) and bool(re.search(r'л[аои]?(с[ья])?$', low(token)))
            and not any(low(other) in {'бы', 'б', 'чтобы', 'чтоб'} for other in clause(token)))


def future(token):
    if fin(token) and feat(token, 'Tense') == 'Fut' and perf(token):
        return True
    if low(token) in words('буду будешь будет будем будете будут'):
        return any(inf(other) and not perf(other) for other in clause(token) if other.i != token.i)
    return False


IMPERATIVE_LOOK = re.compile(r'([йьи]|[йьи]те)(с[ья])?$')


def imperative(token):
    word = low(token)
    if not IMPERATIVE_LOOK.search(word) or word in words('пожалуй'):
        return False
    options = parses(word)
    if not any(parse.tag.mood == 'impr' for parse in options):
        return False
    if verb(token) and feat(token, 'Mood') == 'Imp':
        return True
    return first(token) and options[0].tag.mood == 'impr' and options[0].score > 0.9


def motion_plain(token):
    if not (verb(token) and lem(token) in words('идти ходить ехать ездить')):
        return False
    near = {lem(other) for other in clause(token)}
    return not near & words('дождь снег речь время дело фильм урок год разговор спектакль час день работа жизнь слух кровь пар мысль')


def motion_po_pri(token):
    if not (verb(token) and lem(token) in words('пойти поехать прийти приехать')):
        return False
    text = ' '.join(low(other) for other in clause(token))
    return not re.search(r'в голову|в себя|к выводу|на ум|в восторг|в ужас|к власти|в норму|на пользу|на лад|в негодность|к мысли|к заключению|к мнению|речь', text)


def nominative_adjective(token):
    if token.pos_ != 'ADJ' or case(token) != 'Nom' or short(token) or feat(token, 'Degree') == 'Cmp':
        return False
    if not re.search(r'(ый|ий|ой|ая|яя|ое|ее|ые|ие)$', low(token)):
        return False
    head = token.head
    if head is not token and head.pos_ in NOMINAL and case(head) == 'Nom' and abs(head.i - token.i) <= 4:
        return True
    return any(child.dep_.startswith('nsubj') and case(child) == 'Nom' for child in token.children)


SHORT_SET = words('рад рада рады занят занята заняты должен должна должны должно болен больна больны')


def short_four(token):
    return low(token) in SHORT_SET and not (low(token) == 'должно' and nlow(token, 1) == 'быть') and not in_clause(token, lambda other: case(other) == 'Ins' and preposition(other) is None and other.dep_ != 'nsubj' and lem(token) == 'занять')


def possession(token, noun):
    if not person(noun):
        return False
    others = [other for other in clause(token) if other is not noun]
    if any(verb(other) and lem(other) not in {'быть', 'есть'} for other in others):
        return False
    if any(low(other) in {'нет', 'не'} for other in others):
        return False
    return any(low(other) == 'есть' or lem(other) == 'быть' or other.pos_ in NOMINAL and case(other) == 'Nom' for other in others)


def net_genitive(token):
    if low(token) != 'нет' or nlow(token, 1) == '-' or nlow(token, -1) == '-':
        return False
    return any(other.pos_ in NOMINAL | {'NUM'} and case(other) == 'Gen' and (preposition(other) is None or low(preposition(other)) != 'у' or other.i > token.i)
               for other in clause(token))


def genitive_of(token):
    if token.pos_ not in {'NOUN', 'PROPN'} or case(token) != 'Gen' or preposition(token) is not None:
        return False
    head = token.head
    if head.pos_ not in {'NOUN', 'PROPN'} or not 0 < token.i - head.i <= 4 or token.dep_ not in {'nmod', 'appos'}:
        return False
    between = token.doc[head.i + 1:token.i]
    if any(other.pos_ in {'ADP', 'NUM', 'PUNCT', 'CCONJ', 'VERB'} for other in between):
        return False
    if lem(head) in words('много мало несколько сколько стакан чашка бутылка кусок килограмм литр тысяча миллион раз тонна пара ряд количество большинство множество часть'):
        return False
    return not any(child.pos_ == 'NUM' for child in token.children)


def from_place(token, noun):
    if noun.pos_ == 'PRON' and lem(noun) not in {'это'}:
        return False
    if lem(noun) in TIME | MONTHS | WEEKDAYS | words('детство начало дерево металл бумага'):
        return False
    verbs = [other for other in clause(token) if verb(other)]
    if any(lem(other) in MOTION | words('прибыть прибывать улететь выбежать вылететь приплыть уплыть вылезти вынуть достать вытащить слезть встать') for other in verbs):
        return True
    return not verbs and noun.pos_ == 'PROPN' and low(token) == 'из'


def counted(token):
    if token.pos_ != 'NUM' and low(token) not in words('один одна одно'):
        return False
    noun = None
    for step in range(1, 4):
        other = nb(token, step)
        if other is None or boundary(other):
            return False
        if other.pos_ == 'NOUN':
            noun = other
            break
        if other.pos_ not in {'ADJ', 'DET', 'NUM'}:
            return False
    if noun is None or nb(token, 1).pos_ == 'NUM' or preposition(token) is not None and case(noun) not in {'Gen', 'Acc', 'Nom'}:
        return False
    word = low(token)
    if lem(token) == 'один':
        return word in {'один', 'одна', 'одно', 'одну'} and case(noun) in {'Nom', 'Acc'}
    last = re.search(r'\d+$', word)
    if last:
        return case(noun) == 'Gen' and (preposition(token) is None or low(preposition(token)) in {'в', 'на', 'за', 'через'})
    plain = word in words('два две три четыре полтора пять шесть семь восемь девять десять двадцать тридцать сорок пятьдесят сто двести триста тысяча') or word.endswith(('надцать', 'десят', 'сот'))
    return plain and case(noun) == 'Gen'


def dative_bare(token):
    return case(token) == 'Dat' and token.pos_ in NOMINAL and preposition(token) is None


def addressee(token):
    if not dative_bare(token) or not person(token) or token.pos_ == 'PRON' and lem(token) in {'себя'}:
        return False
    gives = words('звонить позвонить писать написать дать давать подарить дарить сказать говорить рассказать рассказывать показать показывать '
                  'ответить отвечать объяснить объяснять предложить предлагать посоветовать советовать обещать пообещать пожелать желать передать '
                  'передавать отправить отправлять прислать присылать принести приносить сообщить сообщать отдать отдавать читать прочитать вернуть '
                  'задать задавать купить покупать послать шепнуть крикнуть напомнить протянуть вручить заплатить платить')
    head = token.head
    if verb(head) and lem(head) in gives:
        return True
    return any(verb(other) and lem(other) in gives and abs(other.i - token.i) <= 2 for other in clause(token))


def age(token):
    if low(token) not in words('год года лет месяц месяца месяцев годик годика'):
        return False
    part = clause(token)
    if not any(other.pos_ == 'PRON' and case(other) == 'Dat' and preposition(other) is None for other in part):
        return False
    if not any(other.pos_ == 'NUM' or low(other) in {'сколько', 'год', 'один'} for other in part if other.i != token.i):
        return False
    return not any(verb(other) and lem(other) not in words('быть исполниться исполняться') for other in part)


NEED = words('надо нужно')


def dative_with(token, modals, pronouns_only):
    """A modal with a dative and an infinitive in its clause."""
    if low(token) not in modals:
        return False
    part = clause(token)
    if not any(inf(other) for other in part):
        return False
    return any(dative_bare(other) and (other.pos_ == 'PRON' if pronouns_only else person(other)) and low(other) != 'дедушку' for other in part)


def k_person(token, noun):
    return person(noun) and any(lem(other) in MOTION for other in clause(token) if verb(other))


def accusative_object(token):
    return token.dep_ == 'obj' and case(token) == 'Acc' and token.pos_ in NOMINAL and verb(token.head) and preposition(token) is None


def direction(token, noun):
    if lem(noun) in WEEKDAYS and low(token) in {'в', 'во'}:
        return True
    if lem(noun) in ABSTRACT_IN | TIME:
        return False
    verbs = MOTION | words('пригласить приглашать сесть садиться положить класть поставить ставить повесить вешать бросить бросать взять отвезти отнести '
                           'отправить отправлять поступить поступать переехать посмотреть повести отвести привести прилететь улететь опоздать записаться')
    return near_verb(token, verbs)


CLOTHES = words('платье костюм пальто шляпа очки куртка юбка брюки джинсы рубашка майка свитер халат шуба шапка платок сапоги туфли ботинки кепка пиджак плащ фуражка шинель фартук мундир перчатки галстук кофта кроссовки футболка валенки тулуп косынка берет маска купальник пижама сарафан блузка жилет лохмотья')


def location(token, noun):
    if noun.pos_ == 'PRON' or lem(noun) in ABSTRACT_IN | TIME | MONTHS | WEEKDAYS | TRANSPORT or low(noun) in ABSTRACT_IN:
        return False
    if lem(noun) in CLOTHES | words('условие труд телефон число спор антропология наука литература искусство язык культура экономика политика сфера общество разговор опрос конкурс соревнование') or nlow(token, -1).startswith('похож'):
        return False
    if noun.pos_ == 'ADJ' or re.search(r'(ни[ия]|сти|стве)$', low(noun)) and lem(noun) not in words('здание общежитие область гости'):
        return False
    return low(noun) not in words('годах веках году веке')


MANNER = words('удовольствие радость интерес труд помощь точка время уважение нетерпение цель учет удивление улыбка трудом каждый этим тем чем '
               'удовольствием любовь внимание гордость надежда уверенность сожаление')


def company(token, noun):
    if lem(noun) in MANNER | EMOTIONS or low(noun) in {'этим', 'тем', 'чем'}:
        return False
    if near_verb(token, words('связать связывать сравнить сравнивать поздравить поздравлять справиться согласиться согласить случиться бороться спорить')):
        return False
    if person(noun):
        return True
    return nb(token, -1) is not None and nb(token, -1).pos_ == 'NOUN'


PROFESSIONS = words('врач учитель учительница преподаватель студент студентка ученик инженер директор офицер солдат композитор писатель поэт художник артист актер актриса музыкант пианист пианистка певец певица '
                    'астроном химик биолог физик математик историк геолог палеонтолог журналист социолог психолог экономист юрист адвокат судья клоун боксер спортсмен футболист чемпион игрок почтальон шофер водитель летчик космонавт моряк капитан '
                    'бухгалтер менеджер программист дизайнер архитектор строитель рабочий крестьянин фермер продавец купец повар официант парикмахер медсестра доктор хирург профессор ученый академик министр президент депутат губернатор посол царь император '
                    'король князь заместитель руководитель начальник председатель секретарь сотрудник член путешественник переводчик библиотекарь бизнесмен предприниматель священник монах слуга няня домохозяйка смотритель лесничий кузнец')


def byt_profession(token):
    if not (token.pos_ == 'NOUN' and case(token) == 'Ins' and feat(token, 'Animacy') == 'Anim' and preposition(token) is None):
        return False
    if lem(token) not in PROFESSIONS or any(feat(other, 'VerbForm') == 'Part' for other in clause(token)):
        return False
    return any(low(other) in words('был была было были буду будешь будет будем будете будут быть будь будьте') for other in clause(token))


def modal_inf(modals):
    return each(lambda token: low(token) in modals and any(inf(other) for other in clause(token)))


def negative(token):
    if low(token) not in words('никто никого никому никем ничего ничто ничему ничем'):
        return False
    if nlow(token, 1) == 'себе':
        return False
    return any(low(other) in {'не', 'нет', 'нельзя'} for other in clause(token))


QUESTION_WORDS = r'(что|где|куда|откуда|когда|как|почему|зачем|кто|сколько|какой|какая|какое|какие|чей|чем|кого|кому)'


def object_clause(verbs, markers):
    regex = re.compile(markers + '$')

    def match(token):
        if not regex.match(low(token)) or low(token) == 'как' and nlow(token, 1) == 'будто' or low(token) == 'где' and nlow(token, 1) == 'это':
            return False
        previous = nb(token, -1)
        if previous is None:
            return False
        offset = 2 if previous.text in {',', ':'} else 3 if nb(token, -2) is not None and nb(token, -2).text == ',' else 0
        if not offset:
            return False
        earlier = [other for other in sentence(token) if token.i - offset - 5 <= other.i <= token.i - offset]
        if not earlier or low(earlier[-1]) in words('потому то тем того') or nlow(token, -1) == 'потому':
            return False
        return any(lem(other) in verbs and (verb(other) or other.pos_ in {'ADJ', 'ADV'}) for other in earlier[-4:])
    return each(match)


def kogda(token):
    if low(token) != 'когда' or nlow(token, 1) in {'-', 'нибудь'}:
        return False
    previous = nb(token, -2)
    if nlow(token, -1) == ',' and previous is not None and (previous.pos_ == 'NOUN' and lem(previous) in TIME or lem(previous) in KNOW):
        return False
    return not (question(token) and clause_start(token) and not any(other.text == ',' for other in sentence(token)))


def kotoryi(token, cases_wanted):
    if lem(token) != 'который':
        return False
    if question(token) and clause_start(token) and token.i == sentence(token)[0].i:
        return False
    bare_nominative = case(token) == 'Nom' and preposition(token) is None
    if cases_wanted == 'nominative':
        return bare_nominative
    return not bare_nominative


def purpose_infinitive(token):
    if not (verb(token) and lem(token) in MOTION):
        return False
    if low(token) in words('пошло вошло идет будет') or {lem(other) for other in clause(token)} & words('мысль мода снег дождь время'):
        return False
    for other in clause(token):
        if 0 < other.i - token.i <= 5 and inf(other):
            return not any(low(mid) in words('чтобы чтоб и или') or verb(mid) for mid in token.doc[token.i + 1:other.i])
    return False


# ---------------------------------------------------------------- A2

def successive(token):
    return (past(token) and perf(token) and token.dep_ == 'conj' and past(token.head) and perf(token.head)
            and not any(low(other) in {'бы', 'чтобы'} for other in sentence(token)) and nlow(token, -1) != 'не')


def oblique_adjective(token):
    if token.pos_ != 'ADJ' or short(token) or case(token) in {None, 'Nom'} or feat(token, 'Degree') == 'Cmp':
        return False
    if not re.search(r'(ого|его|ому|ему|ым|им|ом|ем|ой|ей|ую|юю|ых|их|ыми|ими|ый|ий|ая|яя|ое|ее|ые|ие)$', low(token)):
        return False
    head = token.head
    return head is not token and head.pos_ in {'NOUN', 'PROPN'} and case(head) == case(token) and abs(head.i - token.i) <= 4


def comparative_word(token):
    word = low(token)
    if word in words('более менее далее дальше раньше позже скорее больше меньше чаще реже ближе'):
        return False
    if feat(token, 'Degree') != 'Cmp':
        return False
    if any(other.tag.POS == 'COMP' for other in parses(word)) is False:
        return False
    head = token.head.head if token.dep_ == 'conj' else token.head
    if nlow(token, 1) in {'бы', '—'}:
        return False
    return not (verb(head) and head is not token and lem(head) not in words('быть стать становиться казаться оказаться выглядеть'))


def determiner(token):
    word, lemma = low(token), lem(token)
    if lemma == 'сам' and word != 'самый':
        return nlow(token, -1) != 'само' and nlow(token, 1) not in words('собой по')
    if lemma in {'весь', 'все'} and token.pos_ == 'DET':
        head = token.head
        return head is not token and head.pos_ in NOMINAL and case(head) == case(token)
    return False


def leaving(token):
    if not (verb(token) and lem(token) in words('уйти уходить уехать уезжать убежать убегать улететь улетать уплыть выйти выходить выехать выезжать выбежать выбегать '
                                               'вылететь войти входить въехать въезжать вбежать вбегать влететь влетать')):
        return False
    text = ' '.join(low(other) for other in clause(token))
    if re.search(r'замуж|из себя|в голову|из строя|в моду|из моды|на пенсию|в свет|в силу|в привычку|в число|из головы|из ума', text):
        return False
    if low(token) in {'выходит', 'вышло', 'выйдет', 'выходило', 'входит', 'входят', 'входило'}:
        return False
    subject = [lem(child) for child in token.children if child.dep_.startswith('nsubj')]
    return not set(subject) & words('книга журнал фильм газета время год день закон альбом номер статья')


def carry(token):
    if not (verb(token) and lem(token) in words('нести носить везти возить лететь летать')):
        return False
    text = ' '.join(low(other) for other in sentence(token))
    return not re.search(r'горе и зло|ответственност|службу|чушь|ерунду|вздор|очки|платье|костюм|шляп|пальто|джинс|бород|усы|маск|ботинк|обув|одежд|кольц|прическ|украшен|форм|время лете|имя|фамилию|название|характер|повезло|везет|везло|повезет', text)


RECIPROCAL = words('встречаться встретиться видеться увидеться знакомиться познакомиться обниматься обняться целоваться поцеловаться ссориться поссориться мириться '
                   'помириться переписываться советоваться посоветоваться договариваться договориться здороваться поздороваться прощаться попрощаться умываться умыться '
                   'одеваться одеться раздеваться раздеться причесываться причесаться бриться побриться купаться искупаться мыться помыться вымыться вытираться вытереться '
                   'переодеваться переодеться готовиться подготовиться защищаться защититься прятаться спрятаться обуваться разуваться краситься накраситься общаться '
                   'обменяться обмениваться делиться поделиться созвониться переглянуться собраться собираться расстаться расставаться жениться пожениться развестись '
                   'разводиться ругаться поругаться драться подраться сражаться бороться перешептываться переговариваться укрыться укрываться')


def sya_reciprocal(token):
    if not (verb(token) and lem(token) in RECIPROCAL):
        return False
    return not (lem(token) in {'собираться', 'собраться'} and any(inf(other) for other in clause(token)))


def date(token):
    if low(token) not in words('января февраля марта апреля мая июня июля августа сентября октября ноября декабря'):
        return False
    day = nb(token, -1)
    if day is None or not (re.fullmatch(r'\d{1,2}(-?го)?', low(day)) or re.search(r'(ого|его|ье)$', low(day))):
        return False
    earlier = nlow(token, -2)
    return earlier not in words('с со до после к на от по около')


def around_event(token):
    word = low(token)
    if word == 'после':
        noun = obj(token)
        return noun is not None and case(noun) == 'Gen' and lem(noun) != 'тот' and low(noun) != 'того'
    if word in {'во', 'в'}:
        return nlow(token, 1) == 'время' and nb(token, 2) is not None and case(nb(token, 2)) == 'Gen'
    if word != 'до':
        return False
    noun = obj(token)
    events = TIME - words('метр километр') | words('обед завтрак ужин урок занятие война работа праздник экзамен свадьба отъезд приезд смерть рождение конец начало '
                                                   'революция встреча операция сон лекция полночь полдень рассвет темнота старость')
    return noun is not None and case(noun) == 'Gen' and (lem(noun) in events or re.search(r'(ни[яе]|ти[яе])$', low(noun)) is not None)


def visit(token):
    word = low(token)
    noun = pp(token, {'у', 'от', 'до'}, {'Gen'})
    if noun is None:
        return False
    if word == 'у':
        if not person(noun):
            return False
        if near_verb(token, words('жить пожить гостить побывать остаться оставаться сидеть посидеть отдыхать ночевать переночевать обедать ужинать')):
            return True
        return (any(low(other) in words('был была были буду будешь будет будем будете будут бывал бывала бывали бываю бываем бывает') for other in clause(token))
                and any(low(other) in words('я ты он она мы вы они') for other in clause(token)))
    if word == 'от':
        return person(noun) and near_verb(token, MOTION | words('получить получать узнать услышать взять'))
    return lem(noun) not in TIME | words('сих пор свидание того') and near_verb(token, MOTION)


def quantity(token):
    if token.pos_ not in {'NOUN', 'PROPN', 'PRON'} or case(token) != 'Gen':
        return False
    quantifiers = words('много мало несколько немного сколько столько немало побольше поменьше чуть полный стакан стакана стакане чашка чашку чашки бутылка бутылку бутылки '
                        'кусок куска кусочек килограмм килограмма килограммов литр литра пачка пачку тарелка тарелку ложка ложку банка банку коробка коробку часть '
                        'большинство множество количество толпа толпу куча кучу')
    for step in range(1, 4):
        other = nb(token, -step)
        if other is None or boundary(other):
            break
        if low(other) in quantifiers:
            return True
        if other.pos_ not in {'ADJ', 'DET'}:
            break
    head = token.head
    return verb(head) and perf(head) and lem(head) in words('выпить съесть налить купить попить поесть принести') and preposition(token) is None and low(token) in words('чаю сахару воды хлеба молока супу соку кофе сыра мяса вина')


def past_absence(token):
    if not (low(token) == 'не' and nlow(token, 1) == 'было'):
        return False
    return any(other.pos_ in NOMINAL and case(other) == 'Gen' and (preposition(other) is None or low(preposition(other)) == 'у') for other in clause(token))


def path(token, noun):
    places = words('улица город парк лес дорога коридор комната берег площадь двор река лестница тротуар поле страна мир квартира сад дом пляж тропинка тропа аллея '
                   'набережная бульвар зал музей центр деревня горы гора море озеро трава снег песок пол асфальт магазин рынок вагон палуба рельсы мост проспект переулок окрестность '
                   'кабинет класс этаж россия европа свет земля вода лужа крыша потолок стена щека лицо спина')
    if lem(noun) not in places and noun.pos_ != 'PROPN':
        return False
    return near_verb(token, MOTION | words('гулять погулять бродить путешествовать плыть плавать ползти нестись мчаться течь катиться кататься шагать прогуливаться прогуляться скользить бить стучать гладить хлопать'))


def means(token, noun):
    channels = words('телефон радио телевизор телевидение почта интернет скайп телеграф факс мобильный видеосвязь канал')
    subjects = words('экзамен урок учебник лекция занятие курс тест специалист учитель преподаватель семинар пособие словарь задание работа олимпиада контрольная зачет доклад кружок консультация профессор эксперт конференция')
    if lem(noun) in channels:
        return not {lem(other) for other in before(token, 4)} & words('комитет министерство')
    if lem(noun) in WEEKDAYS | TIME | words('дом душа слово болезнь'):
        return False
    return any(lem(other) in subjects for other in token.doc[max(token.i - 2, 0):token.i])


PREDICATIVES = words('холодно жарко тепло душно весело грустно скучно интересно хорошо плохо приятно неприятно стыдно страшно больно легко тяжело трудно обидно жаль жалко '
                     'удобно неудобно странно смешно спокойно неловко тоскливо радостно одиноко плохо дурно лучше хуже совестно досадно противно горько сладко уютно '
                     'любопытно тревожно неуютно тесно сыро прохладно')


def state(token):
    if low(token) not in PREDICATIVES or case(token) is not None and not short(token) and token.pos_ == 'ADJ':
        return False
    part = clause(token)
    if any(other.pos_ == 'NOUN' and case(other) == 'Nom' for other in part):
        return False
    if any(fin(other) and lem(other) not in words('быть стать становиться сделаться') for other in part):
        return False
    return any(dative_bare(other) and person(other) for other in part)


def nravitsya(token):
    return verb(token) and lem(token) in words('нравиться понравиться') and any(dative_bare(other) for other in sentence(token))


def needed(token):
    if low(token) not in words('нужен нужна нужно нужны'):
        return False
    part = clause(token)
    if any(inf(other) for other in part):
        return False
    return any(other.pos_ in NOMINAL | {'ADJ', 'NUM'} and other is not token and case(other) == 'Nom' and preposition(other) is None for other in part) and not any(case(other) == 'Gen' and other.pos_ == 'NOUN' and other.i == token.i + 1 for other in part)


def duration(token):
    if token.pos_ != 'NOUN' or preposition(token) is not None:
        return False
    lemma = lem(token)
    if lemma not in TIME | words('раз') or lemma in {'время'} and nlow(token, -1) not in words('все некоторое долгое какое'):
        return False
    if nlow(token, 1) in words('назад спустя') or token.dep_.startswith('nsubj'):
        return False
    previous = nb(token, -1)
    if previous is None:
        return False
    word = low(previous)
    if lemma in {'год', 'час', 'минута'} and not any(verb(other) and lem(other) not in words('быть исполниться исполняться родиться') for other in clause(token)):
        return False
    if nlow(token, -2) in words('часов часа час возрасте возраст'):
        return False
    if lemma == 'век' and word not in words('весь целый несколько'):
        return False
    if lemma == 'раз':
        return previous.pos_ == 'NUM' or word in words('каждый один несколько много сколько столько')
    if case(token) == 'Acc':
        if word in words('этот эту это тот ту то следующий прошлый следующую прошлую один одну') and token.dep_ != 'obl':
            return False
        return word in words('весь всю все целый целую каждый каждую каждое долгий долгие долгую несколько один одну') or previous.pos_ == 'NUM' or token.dep_ == 'obl' and lemma in words('час минута неделя месяц год секунда сутки')
    if case(token) == 'Gen':
        return previous.pos_ == 'NUM' or word in words('несколько много сколько столько пару')
    return False


def month_week(token, noun):
    if low(token) in {'в', 'во'}:
        return lem(noun) in MONTHS | {'месяц'}
    return lem(noun) == 'неделя'


def beside(token):
    word = low(token)
    if word in {'над', 'под', 'надо', 'подо'}:
        noun = obj(token)
    elif word == 'рядом' and nlow(token, 1) in {'с', 'со'}:
        noun = obj(nb(token, 1))
    else:
        return False
    if noun is None or case(noun) != 'Ins' or nlow(noun, 2) == 'верх':
        return False
    if lem(noun) in words('шуба название руководство влияние предлог впечатление угроза контроль власть давление присмотр задача вопрос проблема работа этим тем чем имя звук аккомпанемент музыка ноль действие защита наблюдение надзор'):
        return False
    return not near_verb(token, words('понимать подразумевать подшутить подшучивать взять брать смеяться работать думать подумать издеваться трудиться шутить подшучивать господствовать биться одержать'))


def stat_ins(token):
    if case(token) != 'Ins' or preposition(token) is not None or token.pos_ not in NOMINAL | {'ADJ'}:
        return False
    verbs = words('стать становиться работать поработать интересоваться заинтересоваться')
    previous = [other for other in clause(token) if verb(other) and (0 < token.i - other.i <= 4 or other.i == token.i + 1) and lem(other) in verbs]
    if not previous or lem(token) in TIME:
        return False
    return lem(previous[0]) not in words('работать поработать') or person(token)


def indefinite_personal(token):
    if not fin(token) or feat(token, 'Number') != 'Plur' or feat(token, 'Mood') != 'Ind' or token.dep_ in {'conj', 'xcomp'}:
        return False
    if feat(token, 'Tense') != 'Past' and feat(token, 'Person') != 'Third':
        return False
    if parses(low(token))[0].tag.mood == 'impr' or any(child.dep_.startswith('nsubj') for child in token.children) or lem(token) == 'быть':
        return False
    span = sentence(token)
    if feat(token, 'Tense') == 'Past' and clause_start(token):
        return False
    if any(any(parse.tag.POS == 'NOUN' and parse.tag.case == 'nomn' and parse.tag.number == 'plur' and parse.tag.animacy == 'anim' for parse in parses(low(other))) for other in span if other.i > token.i):
        return False
    start = span[0].i
    context = token.doc[max(0, start - 30):span[-1].i + 1]
    if any(other.pos_ in NOMINAL and case(other) == 'Nom' and (feat(other, 'Number') == 'Plur' or low(other) in words('они мы вы все')) for other in context):
        return False
    return not any(other.pos_ in {'NOUN', 'PROPN'} and case(other) == 'Nom' or low(other) in words('я ты он она мы вы они кто все') for other in span)


def real_if(token):
    return low(token) == 'если' and not any(low(other) in {'бы', 'б'} for other in sentence(token)) and nlow(token, -1) not in {'даже', 'как'}


REQUEST = words('просить попросить хотеть захотеть сказать говорить требовать потребовать велеть приказать предложить предлагать мечтать желать пожелать советовать посоветовать умолять настаивать напомнить написать писать крикнуть передать нужно надо хотеться важно')
FEAR = words('бояться опасаться испугаться страх боязнь')


def chtoby(token, wanted):
    if low(token) not in {'чтобы', 'чтоб'}:
        return False
    earlier = before(token, 9)
    request = any(lem(other) in REQUEST for other in earlier[-6:]) and any(past(other) for other in clause(token)) and not any(inf(other) for other in clause(token)) and nlow(token, -1) not in {'того'} and not {low(other) for other in earlier[-4:]} & {'такого', 'такой', 'уровня'}
    if wanted == 'request':
        return request
    if request or nlow(token, -2) == 'главное' or any(lem(other) in FEAR for other in earlier):
        return False
    return nlow(token, -1) not in {'того'} or nlow(token, -2) in {'для', 'с'}


def ailment(token, noun):
    if not person(noun):
        return False
    ills = words('грипп температура насморк кашель настроение боль болеть заболеть ангина простуда аллергия жар давление головокружение депрессия стресс бессонница слабость озноб сердцебиение болезнь приступ грусть тоска аппетит самочувствие истерика')
    return any(lem(other) in ills for other in clause(token))


def li_indirect(token):
    if low(token) != 'ли' or nlow(token, -1) in words('вряд едва чуть'):
        return False
    part = clause(token)
    if question(token) or part[0].i and token.doc[part[0].i - 1].text in {'«', '"', '“'} or any(other.text in {'«', '“'} for other in token.doc[max(part[0].i - 2, 0):token.i]):
        return False
    earlier = [other for other in before(token, 14) if other.i < part[0].i]
    return any(lem(other) in KNOW | words('проверить посмотреть выяснить неизвестно вопрос спрашиваться') for other in earlier)


# ---------------------------------------------------------------- B1

def wish_would(token):
    if low(token) not in {'бы', 'б'}:
        return False
    if any(low(other) in words('если кабы чтобы') for other in sentence(token)):
        return False
    if nlow(token, -1) == 'хотя':
        return False
    near = {low(other) for other in clause(token) if abs(other.i - token.i) <= 2}
    if near & words('мог могла могли смог смогли') and any(low(other) in {'вы', 'ты'} for other in sentence(token)):
        return True
    return bool(near & words('хотел хотела хотели хотелось стоило следовало надо нужно лучше вот желал желала мечтал предпочел предпочла пора'))


def comparison_than(token):
    if feat(token, 'Degree') != 'Cmp' or not any(other.tag.POS == 'COMP' for other in parses(low(token))):
        return False
    following = nb(token, 1)
    if following is None or low(following) in words('всего всех данные') or low(token) == 'ниже' and nlow(token, -1) == 'данные':
        return False
    if case(following) == 'Gen' and following.pos_ in NOMINAL and low(token) not in words('больше меньше более менее'):
        return True
    later = [other for other in sentence(token) if 0 < other.i - token.i <= 8]
    return any(low(other) == 'чем' for other in later) and not any(low(other) == 'тем' for other in later) and nlow(token, -1) != 'тем'


def superlative(token):
    word = low(token)
    if re.search(r'(ейш|айш)(ий|ая|ее|ие|его|ей|ему|ую|им|ем|их|ими)(ся)?$', word):
        return token.pos_ == 'ADJ' and not lem(token).startswith('дальнейш')
    if lem(token) == 'самый' and token.pos_ in {'ADJ', 'DET'} and nlow(token, -1) not in words('тот та то те того той тому тем та же же'):
        following = nb(token, 1)
        return following is not None and (following.pos_ == 'ADJ' or following.pos_ == 'VERB' and feat(following, 'VerbForm') == 'Part')
    return False


def collective(token):
    return low(token) in words('двое двоих двоим двоими трое троих троим троими четверо четверых четверым пятеро пятерых шестеро шестерых семеро семерых')


OBLIQUE_NUMERAL = re.compile(r'^(двух|трех|четырех|двум|трем|четырем|двумя|тремя|четырьмя|пяти|шести|семи|восьми|девяти|десяти|двадцати|тридцати|сорока|пятидесяти|ста|'
                             r'пятью|шестью|семью|восемью|восьмью|девятью|десятью|двадцатью|тридцатью|двухсот|трехсот|пятисот|тысяч[еи]|обоих|обеих|обоим|обеим|обоими|обеими|'
                             r'\w+надцати|\w+надцатью|нескольких|нескольким|несколькими)$')


def declined_numeral(token):
    return token.pos_ == 'NUM' and bool(OBLIQUE_NUMERAL.match(low(token))) and case(token) not in {'Nom', 'Acc', None}


def wished_genitive(token):
    if case(token) != 'Gen' or token.pos_ not in NOMINAL or preposition(token) is not None or nlow(token, -1) in words('много мало несколько'):
        return False
    head = token.head
    return verb(head) and not person(token) and low(token) != 'ничего' and lem(head) in words('хотеть захотеть желать пожелать ждать дожидаться дождаться ожидать просить попросить искать жаждать') and not any(other.pos_ == 'NUM' for other in token.children)


def quality_genitive(token):
    if case(token) != 'Gen' or preposition(token) is not None or lem(token) not in words('рост цвет размер форма возраст вид тип характер качество сорт национальность вес профессия телосложение нрав ум вкус толщина высота длина ширина'):
        return False
    previous = nb(token, -1)
    if previous is None or previous.pos_ not in {'ADJ', 'DET', 'NUM'}:
        return False
    head = nb(token, -2)
    return head is not None and (head.pos_ in {'NOUN', 'PROPN'} or head.text == ',' or lem(head) == 'быть')


DEVERBAL = re.compile(r'(ание|ение|ятие|ытие|итие|утие)$')
LEXICAL = words('здание население расстояние название значение отношение состояние настроение задание сознание происхождение помещение растение желание внимание знание '
                'предложение образование явление учреждение поколение направление издание сочинение произведение выражение ощущение впечатление мгновение '
                'объявление заведение угрызение мание мания мнение знамение несовпадение совпадение удостоверение управление отделение владение столетие десятилетие событие понятие изобретение представление заявление указание '
                'содержание уравнение уважение терпение воспитание основание правление соглашение положение отопление варенье предупреждение')
ACTION = words('проведение использование изучение создание приготовление улучшение раскрытие предание защита охрана поиск выбор прием продажа покупка уборка подготовка проверка разработка постройка обработка '
               'отмена замена отправка доставка хранение чтение накопление уменьшение увеличение понимание ограничение нарушение сохранение освоение получение выполнение оказание предоставление оформление '
               'обеспечение повышение снижение укрепление рассмотрение соблюдение несоблюдение распространение запоминание написание принятие открытие закрытие изготовление производство строительство '
               'возрождение слушание усиление исследование анализ уничтожение восстановление приобретение достижение воспитание лечение применение')
INTRANSITIVE = words('приезд приход уход отъезд прибытие появление исчезновение возвращение наступление рост падение выступление поведение смех крик плач пение развитие существование приближение начало окончание прилет вылет восход заход смерть рождение возникновение')


def verbal_noun(token):
    """The genitive after a noun of a transitive action."""
    return case(token) == 'Gen' and token.pos_ in NOMINAL and preposition(token) is None and verbal_head(token) in ACTION


def verbal_head(token):
    for step in (1, 2, 3):
        other = nb(token, -step)
        if other is None:
            return None
        if other.pos_ in {'NOUN', 'PROPN'}:
            return lem(other)
        if other.pos_ not in {'ADJ', 'DET'}:
            return None
    return None


def verbal_subject(token):
    return case(token) == 'Gen' and token.pos_ in NOMINAL and preposition(token) is None and verbal_head(token) in INTRANSITIVE - {'начало', 'окончание'}


def cause_b1(token):
    word = low(token)
    if word in {'из-за'} or word == 'из' and nlow(token, 1) == '-' and nlow(token, 2) == 'за':
        noun = obj(token if word == 'из-за' else nb(token, 2))
        return noun is not None and lem(noun) not in words('стол угол дерево дверь спина граница гора туча куст поворот занавеска ширма парта забор')
    if word == 'благодаря':
        noun = obj(token)
        return noun is not None and case(noun) == 'Dat' and lem(noun) != 'тот'
    noun = pp(token, {'от'}, {'Gen'})
    return noun is not None and lem(noun) in EMOTIONS | words('холод жара боль усталость голод шум мороз солнце болезнь грипп жажда слабость духота запах дым ветер дождь удар свет крик волнение напряжение скука переутомление недосыпание стресс рана старость')


def condition_pri(token, noun):
    if lem(noun) in words('условие температура случай наличие отсутствие необходимость желание свет встреча выбор использование помощь') - words('помощь свет'):
        return True
    return re.search(r'(нии|тии)$', low(noun)) is not None and lem(noun) not in words('здание общежитие')


def weekly(token, noun):
    return feat(noun, 'Number') == 'Plur' and lem(noun) in (WEEKDAYS | TIME - words('час день')) | words('утро вечер ночь праздник')


def delay(token, noun):
    if lem(noun) not in TIME - words('утро вечер ночь'):
        return False
    if low(token) == 'на' and nlow(token, 1) == 'новый' or low(token) == 'через' and lem(noun) in {'столетие', 'век'} and nlow(noun, 1) == 'ко':
        return False
    if low(token) == 'на' and (nlow(token, 1) in words('следующий следующую другой третий четвертый второй') or lem(noun) in {'время'} and nlow(token, 1) == 'это'):
        return False
    if low(token) == 'за':
        return any(other.pos_ == 'NUM' or low(other) in words('несколько один одну два день час неделю месяц год это эти последние полчаса') for other in token.doc[token.i + 1:noun.i + 1])
    return True


def behind(token, noun):
    if near_verb(token, words('следить наблюдать ухаживать гнаться смотреть присматривать охотиться')):
        return False
    if {lem(other) for other in before(token, 4)} & words('страх закономерность связь барьер разница граница отношение конфликт диалог различие'):
        return False
    if nlow(token, -1) == 'другом' or nlow(token, -2) == 'друг':
        return False
    if lem(noun) in TIME | words('рассвет закат свадьба конец начало праздник поездка полет старт операция сон обед завтрак ужин урок отъезд экзамен смерть война выбор собой это тем чем они мы ними нами разница связь отношение дружба конфликт диалог разговор различие'):
        return False
    if low(token) in {'перед', 'между'} and re.search(r'(ни|ти|ост)[а-я]{1,3}$', low(noun)) and lem(noun) not in words('здание гость кость'):
        return False
    if low(token) == 'за':
        return near_verb(token, MOTION | words('стоять сидеть находиться висеть лежать жить спрятаться прятаться послать сбегать поехать сесть'))
    if low(token) == 'перед' and person(noun):
        return near_verb(token, words('стоять сидеть остановиться появиться встать оказаться лежать идти'))
    if low(token) == 'между':
        return feat(noun, 'Animacy') != 'Anim'
    return not near_verb(token, words('извиниться извиняться отвечать оправдываться преклоняться'))


def notwithstanding(token):
    return low(token) == 'несмотря' and nlow(token, 1) == 'на' and nlow(token, 2) not in {'то'}


def tool(token):
    if token.pos_ != 'NOUN' or case(token) != 'Ins' or preposition(token) is not None or token.dep_.startswith('nsubj'):
        return False
    tools = words('ручка карандаш нож вилка ложка рука нога палец топор молоток мыло вода полотенце ключ палка камень мел кисть краска игла нитка лопата пила щетка расческа '
                  'платок салфетка тряпка веревка лента замок гвоздь клей ножницы зуб губа локоть кулак ладонь голова плечо хвост клюв лапа рог оружие пистолет ружье меч шпага '
                  'кнут прут веник метла одеяло простыня компьютер фонарь бинт вата спирт йод крем порошок снег земля песок пыль кровь грязь слеза пот цветок флаг')
    if lem(token) == 'вода' and any(low(other) in {'с', 'со'} for other in before(token, 6)):
        return False
    return lem(token) in tools and any(verb(other) for other in clause(token))


def short_passive(token):
    return (verb(token) or token.pos_ == 'ADJ') and any(parse.tag.POS == 'PRTS' for parse in parses(low(token))[:1]) and low(token) not in SHORT_SET


NOT_GERUND = words('несмотря благодаря начиная спустя включая судя исключая молча хотя погодя')


def gerund(token):
    return feat(token, 'VerbForm') == 'Conv' and low(token) not in NOT_GERUND and any(parse.tag.POS == 'GRND' for parse in parses(low(token)))


def reflexive_pronoun(token):
    word = low(token)
    if word not in words('себя себе собой собою'):
        return False
    return not (word == 'себе' and nlow(token, -1) in words('ничего так') or word == 'собой' and (nlow(token, -1) in words('само сам') or any(lem(other) == 'представлять' for other in clause(token))))


PREFIXED = re.compile(r'^(пере|про|за|о|обо|подо|под|от|ото|до)(йти|ходить|ехать|езжать|бежать|бегать|лететь|летать|плыть|плывать)$')


def crossing(token):
    if not (verb(token) and PREFIXED.match(lem(token))) or low(token).startswith('подходящ'):
        return False
    if lem(token) in {'походить', 'обходиться', 'доходить'} and any(low(other) in {'на', 'без', 'того'} for other in clause(token)):
        return False
    subject = {lem(child) for child in token.children if child.dep_.startswith('nsubj')}
    abstract = words('время год день неделя месяц час минута урок речь разговор концерт жизнь лето зима ночь утро вечер боль мысль солнце дело экзамен срок война обед праздник все это что')
    text = ' '.join(low(other) for other in clause(token))
    if lem(token) == 'перейти' and 'в' in {low(other) for other in clause(token) if other.i == token.i + 1} or any((case(other) == 'Nom' or lem(token) == 'пройти') and lem(other) in abstract | words('граница фильм картина парад год') for other in clause(token)):
        return False
    return not subject & abstract and not re.search(r'прошло|пройдет|речь|дело до|в голову|на ум|без дела|до того, что|экран| курс', text)


PREDICATE_LINK = words('быть стать казаться оказаться выглядеть являться оставаться становиться бывать')


def predicate_adjective(token):
    if token.pos_ != 'ADJ' or feat(token, 'Degree') == 'Cmp':
        return False
    if short(token):
        pass
    elif case(token) not in {'Nom', 'Ins'} or not re.search(r'(ый|ий|ой|ая|яя|ое|ее|ые|ие|ым|им|ыми|ими)$', low(token)):
        return False
    return any(child.dep_.startswith('nsubj') for child in token.children)


def place_relative(token):
    if low(token) not in words('где куда откуда когда') or nlow(token, -1) != ',':
        return False
    previous = nb(token, -2)
    if previous is None or previous.pos_ not in {'NOUN', 'PROPN'} or lem(previous) in KNOW or feat(nb(token, 1) or token, 'Degree') == 'Cmp':
        return False
    return low(token) != 'когда' or lem(previous) in TIME | words('момент праздник масленица случай пора эпоха период детство')


# ---------------------------------------------------------------- B2

def negated_genitive(token):
    if case(token) != 'Gen' or token.pos_ not in NOMINAL or preposition(token) is not None:
        return False
    head = token.head
    if not verb(head) or lem(head) in words('быть бояться хотеть ждать ожидать касаться достичь достигать избегать желать требовать просить искать стоить лишить лишиться добиться слушаться стесняться придерживаться держаться хватать хватить лишать лишаться добиваться стоять помогать помочь'):
        return False
    if nlow(head, -1) != 'не' or token.dep_ not in {'obj', 'nsubj', 'nsubj:pass', 'obl', 'iobj'}:
        return False
    if feat(token, 'Animacy') == 'Anim' or low(token).replace('\xad', '') in words('ничего никого их его ее меня нас вас тебя') or lem(head) in {'существовать', 'бывать'} or nlow(token, -1) in {'насчет', 'насчёт'}:
        return False
    return not any(child.pos_ == 'NUM' for child in token.children) and nlow(token, -1) not in words('много мало несколько') and lem(token) not in TIME


MODAL = words('надо нужно можно нельзя пора должен должна должно должны приходиться прийтись следует стоит хотеться захотеться удаться удаваться предстоять следовать остаться оставаться '
              'необходимо невозможно возможно трудно легко интересно приятно нечего некого некуда негде некогда незачем хочется удалось придется пришлось хорошо плохо лучше не́когда '
              'весело скучно стыдно страшно жаль жалко полезно вредно опасно важно разрешить разрешать позволить позволять велеть приказать просить предложить помогать помочь советовать')


def dative_infinitive(token):
    if not inf(token) or parses(low(token))[0].tag.POS != 'INFN' or token.dep_ in {'xcomp', 'acl', 'advcl', 'obl', 'nmod'}:
        return False
    part = clause(token)
    if any(low(other) in {'чтобы', 'чтоб', 'если'} for other in part) or lem(token) in words('мешать помогать верить служить'):
        return False
    if any(fin(other) and lem(other) != 'быть' for other in part) or any(low(other) in MODAL or lem(other) in MODAL for other in part):
        return False
    if any(short(other) or other.pos_ == 'ADJ' for other in part if other is not token and case(other) in {None, 'Nom'}):
        return False
    return any(dative_bare(other) and person(other) and low(other) != 'себе' and other.i < token.i for other in part)


def sensation(token):
    if not (verb(token) and lem(token) in words('тошнить знобить тянуть клонить лихорадить трясти мутить рвать морозить укачать укачивать пробрать осенить передернуть бросить потянуть стошнить вырвать прорвать подмывать корежить')):
        return False
    if feat(token, 'Number') != 'Sing' or past(token) and feat(token, 'Gender') != 'Neut' or not past(token) and feat(token, 'Person') not in {'Third', None}:
        return False
    part = clause(token)
    if any(other.pos_ in NOMINAL and case(other) == 'Nom' for other in part):
        return False
    return any(other.pos_ in NOMINAL and case(other) == 'Acc' and preposition(other) is None and person(other) for other in part)


def attitude(token, noun):
    heads = words('отношение относиться отнестись любовь интерес готовиться подготовиться подготовка готовый готов готова готовы уважение ненависть равнодушный равнодушен внимание внимательный '
                  'строгий добрый добр жалость зависть доверие недоверие симпатия неприязнь презрение нежность привязанность страсть требовательный чуткий безразличный безразличие интересный подход привыкнуть привыкать '
                  'благодарность чувство жестокий милосердие терпимость претензия вкус склонность способность стремление')
    return bool(lemmas_of(before(token, 5)) & heads)


def ins_government(token):
    if case(token) != 'Ins' or preposition(token) is not None or token.pos_ not in NOMINAL or token.dep_.startswith('nsubj'):
        return False
    verbs = words('руководить восхищаться восхититься управлять гордиться увлекаться увлечься пользоваться воспользоваться владеть овладеть наслаждаться любоваться командовать дорожить заниматься заняться рисковать жертвовать пожертвовать злоупотреблять пренебрегать распоряжаться заведовать дирижировать торговать восторгаться')
    return any(verb(other) and lem(other) in verbs and abs(other.i - token.i) <= 4 for other in clause(token))


def manner_time(token):
    if preposition(token) is not None:
        return False
    word = low(token)
    if word in words('утром днем вечером ночью летом зимой весной осенью'):
        return token.pos_ in {'ADV', 'NOUN'}
    if token.pos_ != 'NOUN' or case(token) != 'Ins' or token.dep_ != 'obl':
        return False
    return lem(token) in words('поезд самолет автобус пароход теплоход электричка такси шепот голос толпа ряд шаг бег рысь галоп пора утро вечер ночь пешком тон образ способ')


def partner(token):
    if low(token) not in {'с', 'со'}:
        return False
    noun = obj(token)
    if noun is None or case(noun) != 'Ins' or not person(noun):
        return False
    if nlow(token, -1) in words('мы вы они нас вас них нам вам им'):
        return True
    return near_verb(token, words('поссориться ссориться разговаривать поговорить беседовать побеседовать встретиться встречаться познакомиться знакомиться договориться договариваться спорить поспорить дружить подружиться переписываться танцевать обняться целоваться поцеловаться помириться ругаться поругаться расстаться общаться советоваться посоветоваться разойтись развестись попрощаться поздороваться прощаться драться играть'))


def feeling_cause(token, noun):
    return lem(noun) in EMOTIONS


INDEFINITE = re.compile(r'^((кто|кого|кому|кем|ком|что|чего|чему|чем|как|какой|какая|какое|какие|какого|какому|каким|какую|каких|какими|какой|чей|чья|чье|чьи|где|куда|откуда|когда|почему|зачем|сколько)-(то|нибудь|либо)|кое-\w+|кой-\w+)$')


def joined(token):
    """A hyphenated word the tokenizer may have split."""
    if nlow(token, 1) == '-' and not token.whitespace_:
        following = nb(token, 2)
        if following is not None and not nb(token, 1).whitespace_:
            return low(token) + '-' + low(following)
    return low(token)


def indefinite(token):
    return bool(INDEFINITE.match(joined(token)))


def participle_phrase(token):
    if feat(token, 'VerbForm') != 'Part' or short(token):
        return False
    options = parses(low(token))
    if not any(parse.tag.POS == 'PRTF' for parse in options) or lem(token) in words('следовать быть настоящий'):
        return False
    return any(child.dep_ not in {'punct', 'cc', 'conj', 'case', 'amod', 'det'} for child in token.children)


def sya_passive(token):
    if not (verb(token) and re.search(r'с[ья]$', low(token)) and not perf(token) and feat(token, 'Voice') == 'Pass'):
        return False
    if lem(token) in RECIPROCAL | words('нравиться являться оставаться становиться казаться находиться заниматься бояться смеяться улыбаться стараться надеяться оказываться начинаться кончаться продолжаться случаться получаться делаться задаваться переводиться'):
        return False
    return any(child.dep_ == 'nsubj:pass' or case(child) == 'Ins' and preposition(child) is None for child in token.children)


def instead_of_clause(token):
    word = low(token)
    if word in words('после до перед при благодаря вследствие ввиду из-за'):
        noun = obj(token)
    elif word == 'в' and nlow(token, 1) in words('связи результате случае') or word == 'по' and nlow(token, 1) in words('причине окончании прибытии приезде'):
        following = nlow(token, 1)
        if following in words('окончании прибытии приезде'):
            return True
        after = nb(token, 2)
        noun = obj(after) if after is not None and low(after) in {'с', 'со'} else after
    else:
        return False
    if noun is None or lem(noun) in LEXICAL:
        return False
    return DEVERBAL.search(lem(noun)) is not None or lem(noun) in words('отсутствие наличие приезд отъезд приход уход прибытие рост падение выбор ремонт авария болезнь смерть покупка проверка отмена замена')


def derived(token):
    word, one, two = low(token), nlow(token, 1), nlow(token, 2)
    if word == 'в':
        following = nb(token, 2)
        return one in {'течение', 'продолжение'} and following is not None and case(following) == 'Gen' or one == 'течение'
    if word == 'по':
        return one == 'мере' and two != ','
    if word in {'при', 'с'}:
        return one == 'помощи' and word == 'при' or one == 'помощью'
    return word == 'посредством'


def since_for(token):
    word = low(token)
    if word == 'ибо':
        return True
    if word != 'раз' or not clause_start(token):
        return False
    following = nb(token, 1)
    return following is not None and (following.pos_ == 'PRON' or low(following) in words('уж так ты вы он она они мы я') or low(following) == 'уж') and any(verb(other) or short(other) for other in sentence(token))


def either_or(token):
    word = low(token)
    if word == 'однако':
        return True
    return word == 'либо' and sum(low(other) == 'либо' for other in sentence(token)) >= 2


def if_then(token):
    if low(token) != 'то' or nlow(token, -1) != ',':
        return False
    return any(low(other) == 'если' for other in before(token, 25))


def emphatic(token):
    word = low(token)
    if word in {'же', 'ж'}:
        return nlow(token, -1) not in words('тот та то те того той тому тем том тех теми ту так такой такая такие такого таких таком такому такую там тогда тут здесь туда все всего сразу опять')
    if word in {'лишь', 'ну'}:
        return True
    return word == 'то' and nlow(token, -1) == '-' and not indefinite(nb(token, -2) if nb(token, -2) is not None else token) and nlow(token, -2) not in words('какой когда кто что где как чей почему куда откуда зачем сколько такой такого такому таком такую такие таких')


def quantity_subject(token):
    word = low(token)
    if word not in words('ряд большинство часть множество около несколько половина масса') or nlow(token, -1) in words('в на из к с'):
        return False
    if word == 'около':
        following = nb(token, 1)
        if following is None or not (following.pos_ == 'NUM' or low(following) in words('половины трети тысячи сотни')):
            return False
    part = clause(token)
    ahead = {lem(other) for other in token.doc[token.i + 1:token.i + 5]}
    if re.fullmatch(r'\d+|[ivxl]+', nlow(token, 1)):
        return False
    if word in {'несколько', 'около'} and (ahead & (TIME | words('раз')) or nlow(token, -1) == 'через'):
        return False
    if word == 'около' and (any(case(other) == 'Dat' for other in part) or nlow(token, 1) in words('пяти шести семи восьми девяти десяти')):
        return False
    if not any(fin(other) or short(other) for other in part):
        return False
    if nlow(token, 1) in words('первая вторая третья четвертая') or any(low(other) in words('я ты он она мы вы они') or fin(other) and feat(other, 'Person') in {'First', 'Second'} for other in part):
        return False
    if any(case(other) == 'Nom' and other.pos_ in NOMINAL and other.i < token.i for other in part):
        return False
    return word == 'около' and any(feat(other, 'Gender') == 'Neut' or feat(other, 'Number') == 'Plur' for other in part if fin(other)) or word != 'около' and any(fin(other) and other.i > token.i for other in part)


def formal_link(token):
    if not verb(token) or lem(token) not in words('являться явиться представляться представиться'):
        return False
    return any(case(other) == 'Ins' and preposition(other) is None and other.pos_ in NOMINAL | {'ADJ'} and other.i != token.i for other in clause(token))


def noun_infinitive(token):
    if not inf(token):
        return False
    for step in (1, 2, 3):
        other = nb(token, -step)
        if other is None or boundary(other):
            return False
        if other.pos_ == 'NOUN':
            return lem(other) in words('решение желание возможность шанс способ попытка право привычка намерение обещание мечта предложение просьба приказ готовность умение необходимость потребность стремление идея повод причина надежда план мысль разрешение совет цель обязанность способность охота смелость силы сила')
        if other.pos_ not in {'ADJ', 'DET', 'ADV', 'PRON', 'PART'}:
            return False
    return False


# ---------------------------------------------------------------- C1

PHASE = words('начать начинать стать продолжать продолжить кончить кончать закончить заканчивать перестать переставать бросить бросать приняться приниматься')


def phase_or_ban(token):
    if low(token) == 'нельзя':
        return any(inf(other) for other in clause(token))
    if not (verb(token) and lem(token) in PHASE):
        return False
    return any(inf(other) and 0 < other.i - token.i <= 5 for other in clause(token))


def never_perfective(doc):
    found = []
    for at in phrase(r'ни за что|никак не')(doc):
        if any(verb(other) and perf(other) for other in clause(doc[at])):
            found.append(at)
    return found


def watch_out(token):
    if low(token) not in {'смотри', 'смотрите'} or nlow(token, 1) not in {'не', ','}:
        return False
    return any(low(other) == 'не' and imperative(nb(other, 1)) for other in sentence(token) if other.i > token.i and nb(other, 1) is not None)


def took_and(token):
    if lem(token) not in {'взять'} or nlow(token, 1) not in {'и', 'да'}:
        return False
    step = 2 if nlow(token, 2) != 'и' else 3
    following = nb(token, step)
    return following is not None and verb(following) and feat(following, 'Tense') == feat(token, 'Tense') and feat(following, 'Mood') == feat(token, 'Mood')


def fear_bare(token):
    if low(token) != 'не':
        return False
    following = nb(token, 1)
    return following is not None and inf(following) and perf(following) and 'бы' in {nlow(token, 2), nlow(token, 3)}


def imposed(token):
    if not imperative(token):
        return False
    return any(low(other) in words('я он она мы они все') and case(other) == 'Nom' and 0 < token.i - other.i <= 3 for other in clause(token))


def not_your_place(token):
    if low(token) != 'не' or nlow(token, 1) not in words('мне тебе вам ему ей им нам'):
        return False
    return any(inf(other) and 1 < other.i - token.i <= 5 for other in clause(token)) and not any(fin(other) or low(other) in MODAL for other in clause(token))


def nothing_to(token):
    word = low(token)
    if word in words('нечего некого нечему нечем некуда негде некогда незачем'):
        if word == 'некогда' and not any(inf(other) for other in clause(token)):
            return False
        return any(inf(other) for other in clause(token))
    return word == 'не' and nlow(token, 1) in words('у с о от к за на про') and nlow(token, 2) in words('кого кому кем ком чего чему чем') and any(inf(other) for other in clause(token))


def hardly_when(token):
    return low(token) == 'стоило' and any(inf(other) for other in clause(token)) and any(low(other) == 'как' and other.i > token.i and nlow(other, -1) == ',' for other in sentence(token))


def such_that(token):
    if low(token) not in {'что', 'чтобы'} or nlow(token, -1) != ',':
        return False
    previous = nb(token, -2)
    if previous is None or low(previous) in words('то тем того рад рада рады клянусь') or nlow(token, 1) in {'ж', 'такое'} or nlow(token, -3) == 'так' and nlow(token, -2) == 'случилось':
        return False
    earlier = [other for other in clause(previous) if other.i < token.i - 1 and not (low(other) == 'такая' and nlow(other, -1) == 'кто')]
    for other in earlier:
        if lem(other) == 'такой':
            return True
        if low(other) in {'так', 'настолько'} and nb(other, 1).pos_ in {'ADJ', 'ADV', 'VERB'}:
            return True
    return any(low(other) == 'степени' for other in earlier)


def made_of(token):
    noun = pp(token, {'из', 'для', 'от'}, {'Gen'})
    head = nb(token, -1)
    if noun is None or head is None:
        return False
    materials = words('дерево металл золото серебро стекло бумага камень шерсть шелк кожа пластмасса глина железо сталь хлопок мех кирпич мрамор лед снег фарфор хрусталь бронза медь ткань картон овощи фрукты ягода мясо рыба мука тесто')
    if low(token) == 'из':
        return lem(noun) in materials
    if head.pos_ != 'NOUN':
        return False
    if low(token) == 'от':
        return lem(head) in words('таблетка лекарство крем средство мазь ключ крышка ручка замок пуговица капли')
    return not person(noun) and noun.pos_ == 'NOUN'


def so_extreme(token, noun):
    return lem(noun) in words('страх горе радость голод холод непривычка досада скука перепуг стыд тоска злость зависть отчаяние испуг похмелье усталость жара жажда') or low(noun) in {'голоду', 'холоду', 'перепугу', 'страху', 'горя', 'дуру'}


def placed(token):
    word = joined(token)
    if word not in words('вдоль мимо напротив из-под из-за'):
        return False
    noun = obj(nb(token, 2) if word != low(token) else token)
    if noun is None or case(noun) != 'Gen':
        return False
    if word == 'из-за':
        return lem(noun) in words('стол угол дерево дверь спина граница гора туча куст поворот занавеска ширма парта забор облако плечо лес дом')
    return True


def roughly(token):
    word = low(token)
    if word in {'около', 'накануне'}:
        noun = obj(token)
        if noun is None or case(noun) != 'Gen':
            return False
        return word == 'накануне' or noun.pos_ == 'NUM' or lem(noun) in TIME | words('метр километр тысяча миллион полночь полдень половина процент килограмм рубль доллар человек') or any(other.pos_ == 'NUM' for other in token.doc[token.i + 1:noun.i + 1])
    if word in {'с', 'со'}:
        return nlow(token, 1) in words('неделю месяц минуту час год километр полчаса минут метр тысячу сотню')
    return False


def about_or_for(token):
    noun = pp(token, {'про', 'за'}, {'Acc'})
    if noun is None or nlow(token, 1) in {'себя', 'центов'}:
        return False
    return low(token) == 'про' or near_verb(token, words('бороться побороться драться сражаться голосовать проголосовать выступать выступить стоять постоять воевать агитировать ратовать заступиться заступаться биться'))


def route(token):
    if token.pos_ != 'NOUN' or case(token) != 'Ins' or preposition(token) is not None:
        return False
    if lem(token) not in words('лес поле берег дорога тропинка тропа улица море переулок аллея коридор двор огород степь путь сторона река'):
        return False
    return near_verb(token, MOTION | words('пробираться брести плыть мчаться шагать поплыть двинуться пуститься направиться свернуть'))


def known_for(token):
    if case(token) != 'Ins' or preposition(token) is not None or token.pos_ not in NOMINAL | {'ADJ'}:
        return False
    return any(verb(other) and lem(other) in words('обладать отличаться отличиться считаться') and other.i != token.i for other in clause(token))


def attire(token, noun):
    if low(token) in {'в', 'во'}:
        clothes = words('платье костюм пальто шляпа очки куртка юбка брюки джинсы рубашка майка свитер халат шуба шапка платок сапоги туфли ботинки кепка пиджак плащ фуражка шинель фартук мундир перчатки галстук кофта кроссовки футболка валенки тулуп косынка берет маска купальник пижама сарафан блузка жилет лохмотья')
        uniform = lem(noun) == 'форма' and any(re.match(r'(военн|школьн|спортивн|парадн)', low(other)) for other in token.doc[token.i + 1:noun.i])
        return (lem(noun) in clothes or uniform) and not near_verb(token, words('лежать положить быть находиться'))
    return low(token) == 'при' and lem(noun) in words('свет свеча луна гость посторонний свидетель виде лампа огонь свидетели ребенок посторонние')


def its_time(token):
    return low(token) == 'пора' and any(inf(other) or dative_bare(other) for other in clause(token))


# ---------------------------------------------------------------- C2

def rally(token):
    if not (past(token) and perf(token) and feat(token, 'Number') == 'Plur' and first(token)):
        return False
    if low(token) not in words('пошли поехали начали побежали полетели взяли двинулись тронулись взялись выпили легли встали разошлись построились'):
        return False
    following = nb(token, 1)
    return following is not None and following.text[0] in '!.,…' and not any(other.pos_ in NOMINAL and case(other) == 'Nom' for other in sentence(token))


def same_noun(token):
    if token.pos_ != 'NOUN' or case(token) != 'Nom' or nlow(token, 1) not in {'так', 'как'}:
        return False
    following = nb(token, 2)
    return following is not None and low(following) == low(token)


def rhetorical_will(token):
    if low(token) not in words('стану станешь станет станем станете станут'):
        return False
    if nlow(token, 1) not in words('я ты он она мы вы они') or nlow(token, -1) in words('если когда кем чем'):
        return False
    return any(inf(other) for other in sentence(token))


def scorn(doc):
    return both(phrase(r'тоже мне'), phrase(r'и это (ты |вы )?называ\w+'))(doc)


def echo(doc):
    found = phrase(r'еще (какой|какая|какое|какие)|еще чего')(doc)
    found += [at for at in phrase(r'еще бы|еще как')(doc) if clause_start(doc[at]) and nb(doc[at], 2) is not None and nb(doc[at], 2).is_punct]
    found += [token.i for token in doc if low(token) == 'чего' and clause_start(token) and inf(nb(token, 1) or token)]
    return found


GENERIC = words('город река озеро деревня село газета журнал фирма компания остров гора роман фильм улица площадь станция театр гостиница кинотеатр ресторан повесть рассказ поэма опера спектакль кафе поселок пьеса песня картина сказка')


def named(token):
    if token.pos_ != 'NOUN' or lem(token) not in GENERIC:
        return False
    following = nb(token, 1)
    if following is None:
        return False
    if following.text in {'«', '"', '“', '„'}:
        return True
    return following.text.istitle() and (following.pos_ == 'PROPN') and case(following) in {case(token), 'Nom'}


def numeral_adjective(token):
    word = joined(token)
    if re.match(r'^\d+-(летн|дневн|часов|этажн|метров|километров|минутн|месячн|кратн|тысячн|недельн)', word):
        return True
    return token.pos_ == 'ADJ' and bool(re.match(r'^(одно|двух|трех|четырех|пяти|шести|семи|восьми|девяти|десяти|двадцати|тридцати|сорока|пятидесяти|сто|двухсот|\w+надцати)(летн|дневн|часов|этажн|метров|километров|минутн|месячн|кратн|недельн|комнатн|годичн|местн|томн|разов|значн|угольн|колесн|сменн|слойн)', word)) and not word.startswith('одно')


# ---------------------------------------------------------------- tables

DETECTORS = {
    'a1-present-conjugation': each(present),
    'a1-past-agreement': each(past_l),
    'a1-future-two-forms': each(future),
    'a1-imperative': each(imperative),
    'a1-motion-one-many': each(motion_plain),
    'a1-motion-po-pri': each(motion_po_pri),
    'a1-gender-adjective-agreement': each(nominative_adjective),
    'a1-short-adjectives': each(short_four),
    'a1-u-genitive-possession': governed({'у'}, {'Gen'}, possession),
    'a1-net-genitive': each(net_genitive),
    'a1-genitive-of': each(genitive_of),
    'a1-iz-s-genitive': governed({'из', 'с', 'со'}, {'Gen'}, from_place),
    'a1-numerals-nouns': each(counted),
    'a1-dative-addressee': each(addressee),
    'a1-dative-age': each(age),
    'a1-dative-need': each(lambda token: dative_with(token, NEED, True)),
    'a1-k-dative-person': governed({'к', 'ко'}, {'Dat'}, k_person),
    'a1-accusative-object': each(accusative_object),
    'a1-v-na-accusative': governed({'в', 'во', 'на'}, {'Acc'}, direction),
    'a1-v-na-prepositional': governed({'в', 'во', 'на'}, {'Loc'}, location),
    'a1-o-prepositional': governed({'о', 'об', 'обо'}, {'Loc'}),
    'a1-na-transport': governed({'на'}, {'Loc', None}, lambda token, noun: lem(noun) in TRANSPORT),
    'a1-s-instrumental': governed({'с', 'со'}, {'Ins'}, company),
    'a1-byt-instrumental': each(byt_profession),
    'a1-mozhno-nelzya': modal_inf({'можно', 'нельзя'}),
    'a1-nikto-nichego': each(negative),
    'a1-coordination': both(each(lambda token: low(token) in {'и', 'а', 'но', 'или'} and token.pos_ == 'CCONJ'), phrase(r'не только')),
    'a1-potomu-chto': phrase(r'потому( ,)? что|поэтому'),
    'a1-reported-what-where': object_clause(KNOW, QUESTION_WORDS),
    'a1-kogda': each(kogda),
    'a1-kotoryi-basic': each(lambda token: kotoryi(token, 'nominative')),
    'a1-infinitive-purpose': each(purpose_infinitive),
    'a2-aspect-sequence': each(successive),
    'a2-adjective-declension': each(oblique_adjective),
    'a2-comparative-forms': each(comparative_word),
    'a2-svoi': each(lambda token: lem(token) == 'свой'),
    'a2-sam-ves': each(determiner),
    'a2-motion-u-vy-v': each(leaving),
    'a2-carry-fly': each(carry),
    'a2-reflexive-sya': each(sya_reciprocal),
    'a2-date-genitive': each(date),
    'a2-do-posle-vovremya': each(around_event),
    'a2-u-ot-do': each(visit),
    'a2-bez-genitive': governed({'без', 'безо'}, {'Gen'}),
    'a2-genitive-quantity': each(quantity),
    'a2-past-absence': each(past_absence),
    'a2-po-dative-path': governed({'по'}, {'Dat'}, path),
    'a2-po-dative-means': governed({'по'}, {'Dat', None}, means),
    'a2-dative-states': each(state),
    'a2-nravitsya': each(nravitsya),
    'a2-nado-nuzhno-dative': each(lambda token: dative_with(token, NEED | {'нельзя'}, False)),
    'a2-nuzhen-nominative': each(needed),
    'a2-accusative-duration': each(duration),
    'a2-time-prepositional': governed({'в', 'во', 'на'}, {'Loc'}, month_week),
    'a2-instrumental-place': each(beside),
    'a2-instrumental-stat': each(stat_ins),
    'a2-indefinite-personal': each(indefinite_personal),
    'a2-esli-real': each(real_if),
    'a2-chtoby-purpose': each(lambda token: chtoby(token, 'purpose')),
    'a2-chtoby-request': each(lambda token: chtoby(token, 'request')),
    'a2-neuzheli-razve': each(lambda token: low(token) in {'неужели', 'разве'} and (question(token) or low(token) == 'неужели')),
    'a2-u-state': governed({'у'}, {'Gen'}, ailment),
    'a2-li-indirect': each(li_indirect),
    'a2-kotoryi-cases': each(lambda token: kotoryi(token, 'oblique')),
    'b1-conditional-wish': each(wish_would),
    'b1-esli-by': phrase(r'(если|кабы) (бы|б)|если( [^ .!?,]+){1,3} (бы|б)'),
    'b1-comparison': each(comparison_than),
    'b1-superlative': each(superlative),
    'b1-chem-tem': phrase(r'чем [^.!?]{1,80}?, тем'),
    'b1-collective-numerals': each(collective),
    'b1-numeral-declension': each(declined_numeral),
    'b1-genitive-wish': each(wished_genitive),
    'b1-genitive-quality': each(quality_genitive),
    'b1-verbal-noun-genitive': each(verbal_noun),
    'b1-cause-iz-za-ot': each(cause_b1),
    'b1-pri-condition': governed({'при'}, {'Loc'}, condition_pri),
    'b1-po-dative-plural-time': governed({'по'}, {'Dat'}, weekly),
    'b1-cherez-za-na-time': governed({'через', 'за', 'на'}, {'Acc', 'Gen'}, delay),
    'b1-za-pered-mezhdu': governed({'за', 'между', 'перед', 'передо'}, {'Ins'}, behind),
    'b1-nesmotrya-na': each(notwithstanding),
    'b1-instrumental-tool': each(tool),
    'b1-passive-short-participle': each(short_passive),
    'b1-gerund-time': each(gerund),
    'b1-sebya': each(reflexive_pronoun),
    'b1-motion-prefixes': each(crossing),
    'b1-short-full-predicate': each(predicate_adjective),
    'b1-time-do-posle-togo': phrase(r'(после того|перед тем|до того|после этого)( ,)? как'),
    'b1-poka-poka-ne': each(lambda token: low(token) == 'пока' and (token.pos_ == 'SCONJ' or clause_start(token) and any(other.text == ',' for other in sentence(token)) and any(fin(other) for other in clause(token))) and nlow(token, 1) not in {'что', 'еще'}),
    'b1-concession-khotya': both(each(lambda token: low(token) == 'хотя' and nlow(token, 1) not in {'бы', 'б'}), phrase(r'несмотря на то( ,)? что')),
    'b1-relative-gde-kuda': each(place_relative),
    'b1-reported-speech': object_clause(SPEECH, r'(что|чтобы|где|куда|откуда|когда|как|почему|зачем|кто|сколько|какой|какая|какое|какие)'),
    'b2-genitive-negated-verb': each(negated_genitive),
    'b2-verbal-noun-subject': each(verbal_subject),
    'b2-dative-infinitive': each(dative_infinitive),
    'b2-impersonal-accusative': each(sensation),
    'b2-k-dative-attitude': governed({'к', 'ко'}, {'Dat'}, attitude),
    'b2-instrumental-government': each(ins_government),
    'b2-instrumental-manner-time': each(manner_time),
    'b2-s-instrumental-partner': each(partner),
    'b2-cause-iz-ot-feeling': governed({'из', 'от'}, {'Gen'}, feeling_cause),
    'b2-indefinite-pronouns': each(indefinite),
    'b2-participle-phrases': each(participle_phrase),
    'b2-passive-sya': each(sya_passive),
    'b2-prepositional-phrase-relations': each(instead_of_clause),
    'b2-derived-prepositions': each(derived),
    'b2-prezhde-po-mere': phrase(r'прежде( ,)? чем|по мере того( ,)? как'),
    'b2-raz-ibo': each(since_for),
    'b2-compound-cause': phrase(r'(благодаря тому|из-за того|из - за того)( ,)? что'),
    'b2-odnako-libo': each(either_or),
    'b2-esli-to': each(if_then),
    'b2-emphatic-particles': each(emphatic),
    'b2-quantity-agreement': each(quantity_subject),
    'b2-yavlyatsya': each(formal_link),
    'b2-infinitive-attribute': each(noun_infinitive),
    'c1-aspect-modals-phase': each(phase_or_ban),
    'c1-ni-za-chto-perfective': never_perfective,
    'c1-smotri-ne-perfective': each(watch_out),
    'c1-vzyal-i': each(took_and),
    'c1-ne-by-infinitive': each(fear_bare),
    'c1-imperative-obligation': each(imposed),
    'c1-infinitive-not-your-place': each(not_your_place),
    'c1-nechego-nekogo': each(nothing_to),
    'c1-stoilo-kak': each(hardly_when),
    'c1-kak-ni-dazhe': phrase(r'как ни|даже если'),
    'c1-boyatsya-chtoby-ne': each(lambda token: (low(token) in {'чтобы', 'чтоб'} and nlow(token, 1) == 'не' or low(token) == 'как' and nlow(token, 1) == 'бы' and nlow(token, 2) == 'не') and any(lem(other) in FEAR for other in before(token))),
    'c1-to-li-ne-to': phrase(r'то ли [^.!?]{1,80}? то ли|не то [^.!?]{1,60}?, не то'),
    'c1-degree-takoi-chto': each(such_that),
    'c1-genitive-material-purpose': each(made_of),
    'c1-genitive-cause-so': governed({'с', 'со'}, {'Gen'}, so_extreme),
    'c1-genitive-place': each(placed),
    'c1-approximate-time-measure': each(roughly),
    'c1-pro-za-accusative': each(about_or_for),
    'c1-instrumental-route': each(route),
    'c1-instrumental-quality': each(known_for),
    'c1-appearance-prepositional': governed({'в', 'во', 'при'}, {'Loc'}, attire),
    'c1-dative-infinitive-schedule': each(its_time),
    'c2-past-as-call': each(rally),
    'c2-tak-ya-i': phrase(r'так (я|ты|он|она|мы|вы|они) и [^ ]+(л|ла|ло|ли)(сь|ся)?'),
    'c2-net-net-da-i': phrase(r'нет( -)? ?нет( ,)? да и|нет-нет( ,)? да и'),
    'c2-voz-mi-i': phrase(r'(я|он|она|мы|они) (возьми|возьмись) (и|да)'),
    'c2-stanet-rhetorical': each(rhetorical_will),
    'c2-tak-kak-evaluation': each(same_noun),
    'c2-tozhe-mne': scorn,
    'c2-echo-replies': echo,
    'c2-parentheticals-stance': phrase(r'по-видимому|по - видимому|разумеется|впрочем|пожалуй'),
    'c2-apposition-names': each(named),
    'c2-numeral-compound-adjectives': each(numeral_adjective),
}

UNMEASURED = {
    'a1-aspect-process-result': 'every past verb has an aspect; whether it tells process, habit or result is meaning',
    'b1-aspect-imperative-infinitive': 'one-time result against process or repetition is a difference of meaning',
    'b1-word-order-focus': 'which part of a sentence is new information cannot be read from its form',
    'b2-aspect-negation': 'no action against a result not reached is a difference of meaning',
    'b2-gerund-cause-condition': 'same form as time gerunds (b1-gerund-time); cause or condition is meaning',
    'c1-inversion': 'neutral word order in Russian depends on context, so marked order cannot be told apart',
    'c2-existential-est': 'the topic is the contrast between saying that something exists and what kind it is',
}

PRECISION = {
    'a1-present-conjugation': (12, 12),
    'a1-past-agreement': (12, 12),
    'a1-future-two-forms': (11, 12),
    'a1-imperative': (11, 12),
    'a1-motion-one-many': (12, 12),
    'a1-motion-po-pri': (11, 12),
    'a1-gender-adjective-agreement': (11, 12),
    'a1-short-adjectives': (12, 12),
    'a1-u-genitive-possession': (11, 12),
    'a1-net-genitive': (12, 12),
    'a1-genitive-of': (12, 12),
    'a1-iz-s-genitive': (11, 12),
    'a1-numerals-nouns': (12, 12),
    'a1-dative-addressee': (11, 12),
    'a1-dative-age': (12, 12),
    'a1-dative-need': (12, 12),
    'a1-k-dative-person': (11, 12),
    'a1-accusative-object': (12, 12),
    'a1-v-na-accusative': (11, 12),
    'a1-v-na-prepositional': (11, 12),
    'a1-o-prepositional': (12, 12),
    'a1-na-transport': (11, 12),
    'a1-s-instrumental': (10, 12),
    'a1-byt-instrumental': (12, 12),
    'a1-mozhno-nelzya': (12, 12),
    'a1-nikto-nichego': (12, 12),
    'a1-coordination': (12, 12),
    'a1-potomu-chto': (12, 12),
    'a1-reported-what-where': (11, 12),
    'a1-kogda': (12, 12),
    'a1-kotoryi-basic': (12, 12),
    'a1-infinitive-purpose': (12, 12),
    'a2-aspect-sequence': (12, 12),
    'a2-adjective-declension': (12, 12),
    'a2-comparative-forms': (12, 12),
    'a2-svoi': (12, 12),
    'a2-sam-ves': (12, 12),
    'a2-motion-u-vy-v': (11, 12),
    'a2-carry-fly': (10, 12),
    'a2-reflexive-sya': (12, 12),
    'a2-date-genitive': (12, 12),
    'a2-do-posle-vovremya': (12, 12),
    'a2-u-ot-do': (11, 12),
    'a2-bez-genitive': (12, 12),
    'a2-genitive-quantity': (12, 12),
    'a2-past-absence': (11, 12),
    'a2-po-dative-path': (12, 12),
    'a2-po-dative-means': (11, 12),
    'a2-dative-states': (12, 12),
    'a2-nravitsya': (12, 12),
    'a2-nado-nuzhno-dative': (12, 12),
    'a2-nuzhen-nominative': (11, 12),
    'a2-accusative-duration': (12, 12),
    'a2-time-prepositional': (12, 12),
    'a2-instrumental-place': (12, 12),
    'a2-instrumental-stat': (12, 12),
    'a2-indefinite-personal': (10, 12),
    'a2-esli-real': (12, 12),
    'a2-chtoby-purpose': (12, 12),
    'a2-chtoby-request': (12, 12),
    'a2-neuzheli-razve': (12, 12),
    'a2-u-state': (12, 12),
    'a2-li-indirect': (11, 12),
    'a2-kotoryi-cases': (12, 12),
    'b1-esli-by': (12, 12),
    'b1-comparison': (11, 12),
    'b1-superlative': (12, 12),
    'b1-collective-numerals': (12, 12),
    'b1-numeral-declension': (12, 12),
    'b1-genitive-wish': (11, 12),
    'b1-genitive-quality': (11, 12),
    'b1-verbal-noun-genitive': (11, 12),
    'b1-cause-iz-za-ot': (11, 12),
    'b1-po-dative-plural-time': (12, 12),
    'b1-cherez-za-na-time': (12, 12),
    'b1-za-pered-mezhdu': (11, 12),
    'b1-instrumental-tool': (12, 12),
    'b1-passive-short-participle': (12, 12),
    'b1-gerund-time': (12, 12),
    'b1-sebya': (12, 12),
    'b1-motion-prefixes': (11, 12),
    'b1-short-full-predicate': (12, 12),
    'b1-time-do-posle-togo': (12, 12),
    'b1-poka-poka-ne': (12, 12),
    'b1-concession-khotya': (12, 12),
    'b1-relative-gde-kuda': (10, 12),
    'b1-reported-speech': (11, 12),
    'b2-genitive-negated-verb': (12, 12),
    'b2-verbal-noun-subject': (12, 12),
    'b2-dative-infinitive': (10, 12),
    'b2-k-dative-attitude': (12, 12),
    'b2-instrumental-government': (12, 12),
    'b2-instrumental-manner-time': (12, 12),
    'b2-s-instrumental-partner': (12, 12),
    'b2-indefinite-pronouns': (12, 12),
    'b2-participle-phrases': (10, 12),
    'b2-passive-sya': (12, 12),
    'b2-prepositional-phrase-relations': (11, 12),
    'b2-derived-prepositions': (12, 12),
    'b2-odnako-libo': (12, 12),
    'b2-esli-to': (12, 12),
    'b2-emphatic-particles': (12, 12),
    'b2-quantity-agreement': (12, 12),
    'b2-yavlyatsya': (12, 12),
    'b2-infinitive-attribute': (12, 12),
    'c1-aspect-modals-phase': (12, 12),
    'c1-nechego-nekogo': (11, 12),
    'c1-degree-takoi-chto': (11, 12),
    'c1-genitive-material-purpose': (11, 12),
    'c1-genitive-place': (12, 12),
    'c1-approximate-time-measure': (11, 12),
    'c1-pro-za-accusative': (12, 12),
    'c1-instrumental-quality': (12, 12),
    'c1-appearance-prepositional': (12, 12),
    'c2-parentheticals-stance': (12, 12),
    'c2-apposition-names': (12, 12),
    'c2-numeral-compound-adjectives': (12, 12),
}
BELOW = {
    'a2-sam-ves': (12, 12),
    'a2-motion-u-vy-v': (12, 12),
    'a2-reflexive-sya': (11, 12),
    'a2-date-genitive': (10, 11),
    'a2-do-posle-vovremya': (11, 12),
    'a2-u-ot-do': (11, 12),
    'a2-bez-genitive': (11, 11),
    'a2-genitive-quantity': (12, 12),
    'a2-past-absence': (6, 6),
    'a2-po-dative-path': (11, 11),
    'a2-po-dative-means': (10, 10),
    'a2-dative-states': (7, 7),
    'a2-nravitsya': (12, 12),
    'a2-accusative-duration': (12, 12),
    'a2-time-prepositional': (4, 4),
    'a2-indefinite-personal': (11, 11),
    'a2-esli-real': (12, 12),
    'a2-u-state': (2, 2),
    'a2-kotoryi-cases': (2, 2),
    'b1-esli-by': (5, 6),
    'b1-comparison': (12, 12),
    'b1-superlative': (12, 12),
    'b1-collective-numerals': (6, 6),
    'b1-numeral-declension': (12, 12),
    'b1-genitive-wish': (11, 12),
    'b1-po-dative-plural-time': (4, 4),
    'b1-cherez-za-na-time': (10, 12),
    'b1-za-pered-mezhdu': (12, 12),
    'b1-sebya': (12, 12),
    'b1-motion-prefixes': (10, 12),
    'b1-short-full-predicate': (10, 12),
    'b1-time-do-posle-togo': (4, 4),
    'b1-relative-gde-kuda': (12, 12),
    'b1-reported-speech': (11, 12),
    'b2-genitive-negated-verb': (12, 12),
    'b2-verbal-noun-subject': (12, 12),
    'b2-dative-infinitive': (12, 12),
    'b2-k-dative-attitude': (12, 12),
    'b2-instrumental-government': (11, 12),
    'b2-instrumental-manner-time': (12, 12),
    'b2-s-instrumental-partner': (12, 12),
    'b2-indefinite-pronouns': (12, 12),
    'b2-prepositional-phrase-relations': (11, 12),
    'b2-derived-prepositions': (10, 10),
    'b2-esli-to': (12, 12),
    'b2-emphatic-particles': (11, 12),
    'b2-quantity-agreement': (6, 6),
    'c1-aspect-modals-phase': (12, 12),
    'c1-nechego-nekogo': (12, 12),
    'c1-degree-takoi-chto': (12, 12),
    'c1-genitive-material-purpose': (10, 12),
    'c1-genitive-place': (12, 12),
    'c1-approximate-time-measure': (11, 12),
    'c1-pro-za-accusative': (12, 12),
    'c1-instrumental-quality': (11, 12),
    'c1-appearance-prepositional': (12, 12),
    'c2-parentheticals-stance': (12, 12),
    'c2-apposition-names': (12, 12),
    'c2-numeral-compound-adjectives': (12, 12),
}
