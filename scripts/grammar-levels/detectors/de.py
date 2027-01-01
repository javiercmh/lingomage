"""Finds the topics of data/grammar-topics/de.json in texts parsed with de_core_news_md (TIGER tags and dependencies).

Closed-class forms are read from tables, because the model's lemmas, mood and tense are unreliable for them. Clauses
are cut at punctuation, which German sets around every subordinate clause.
"""
import re

# ---------- forms ----------

def forms(text):
    return set(text.split())


SEIN_PRES = forms('bin bist ist sind seid')
SEIN_PAST = forms('war warst waren wart')
SEIN_K1 = forms('sei seist seiest seien seiet')
SEIN_K2 = forms('wäre wärst wärest wären wärt')
SEIN = SEIN_PRES | SEIN_PAST | SEIN_K1 | SEIN_K2
HABEN_PRES = forms('habe hab hast hat haben habt')
HABEN_PAST = forms('hatte hattest hatten hattet')
HABEN_K2 = forms('hätte hättest hätten hättet')
HABEN = HABEN_PRES | HABEN_PAST | HABEN_K2
WERDEN_PRES = forms('werde wirst wird werden werdet')
WERDEN_PAST = forms('wurde wurdest wurden wurdet ward')
WUERDE = forms('würde würdest würden würdet')
WERDEN = WERDEN_PRES | WERDEN_PAST | WUERDE
KOENNEN = forms('kann kannst können könnt')
DUERFEN = forms('darf darfst dürfen dürft')
MUESSEN = forms('muss muß musst mußt müssen müsst müßt')
SOLLEN = forms('soll sollst sollen sollt')
WOLLEN = forms('will willst wollen wollt')
MOECHTE = forms('möchte möchtest möchten möchtet')
MAG = forms('mag magst mögen mögt')
SOLLTE = forms('sollte solltest sollten solltet')
MODAL_PAST = forms('konnte konntest konnten konntet musste musstest mussten musstet mußte mußten wollte wolltest wollten wolltet durfte durftest durften durftet')
MODAL_K2 = forms('könnte könntest könnten könntet müsste müsstest müssten müsstet müßte müßten dürfte dürftest dürften dürftet möchte')
MODAL_K1 = forms('könne könnest können müsse müssen solle sollen dürfe dürfen wolle wollen möge mögen')
MODALS = KOENNEN | DUERFEN | MUESSEN | SOLLEN | WOLLEN | MOECHTE | MAG | SOLLTE | MODAL_PAST | MODAL_K2 | forms('könne müsse solle dürfe wolle möge')
MODAL_INF = forms('können müssen dürfen sollen wollen mögen')
AUX_ALL = SEIN | HABEN | WERDEN | MODALS
FINITE_TAGS = {'VVFIN', 'VAFIN', 'VMFIN', 'VVIMP', 'VAIMP'}
PARTICIPLE_TAGS = {'VVPP', 'VAPP', 'VMPP'}
INF_TAGS = {'VVINF', 'VAINF', 'VMINF', 'VVIZU'}
PUNCT = set(',.!?;:()[]{}"„“”‚‘’»«›‹–—…|/•*') | {'...', '--', ' - ', '-'}

PREFIX = r'(?:ab|an|auf|aus|bei|ein|fest|fort|her|hin|los|mit|nach|vor|weg|weiter|wieder|zu|zurück|zusammen|um|über|unter|durch|herein|heraus|herunter|hinaus|hinein|vorbei|teil|statt|kennen|spazieren|rein|raus|runter|rauf|rüber|be|emp|ent|er|ge|miss|ver|zer)*'
MOTION = re.compile(r'^' + PREFIX + r'(gegangen|gekommen|gefahren|geflogen|geworden|geblieben|gewesen|gelaufen|gestanden|geschlafen|wacht|vergangen|passiert|gestorben|geschehen|gefallen|gestiegen|gesprungen|geschwommen|gewachsen|gereist|gekehrt|gewandert|gerannt|gezogen|gelandet|gestartet|gerutscht|gestürzt|gesunken|geschmolzen|gelungen|begegnet|gefolgt|geklettert|gekrochen|marschiert|gerollt|getreten|geritten|geeilt|geflohen|verschwunden|erschienen|entstanden|aufgewacht|erwacht|gebrochen|geplatzt|geschritten|gerast|geradelt|gesegelt|gejoggt|gebummelt|geflüchtet|verreist|gescheitert|gelaufen|geglückt|gewichen|geströmt|geschlüpft|gehüpft|getaucht|gesaust|geschlichen|erkrankt|eingeschlafen|ertrunken|erfroren|verhungert|verstorben|geflippt|gehauen|angelangt|gelangt|gestoßen|geraten|verwildert)$')
PARTICIPLE = re.compile(r'^(' + PREFIX + r'ge[a-zäöüß]{2,}(t|en|n)|(be|emp|ent|er|ver|zer|miss|über|unter|wider|hinter|voll)[a-zäöüß]{2,}(t|en)|[a-zäöüß]+iert)$')
NOT_PARTICIPLE = forms('gern gerade genug gegen gestern genauso geradeaus gewiss gesamt gemein geheim genau gut verwandt bereit bald beim berühmt bekannt beliebt bewusst echt erst ernst entlang egal entfernt gesund gestresst verrückt verschieden vielleicht verheiratet verliebt verboten interessiert begeistert überzeugt überrascht zufrieden geradezu gelegentlich gemeinsam besonders bereits beinahe')

PLACE = forms('''haus hause schule büro arbeit park stadt dorf land bahnhof flughafen kino theater museum restaurant café cafe supermarkt markt geschäft laden bäckerei apotheke bank post krankenhaus arzt praxis universität uni kindergarten kirche hotel zimmer küche bad wohnung garten balkon keller dach straße platz weg brücke see meer strand berg berge wald wiese fluss insel bett tisch stuhl sofa schrank regal wand boden fenster tür decke tasche koffer auto bus zug bahn schiff flugzeug fahrrad haltestelle kiosk zentrum innenstadt schwimmbad stadion halle club kurs unterricht firma fabrik werkstatt bibliothek mensa kantine wohnzimmer schlafzimmer badezimmer kinderzimmer flur hof gebäude turm schloss burg hafen ufer küste tal ecke kasse eingang ausgang treppe boot kühlschrank ofen herd teller tasse glas flasche korb kiste schublade spiegel bild himmel erde welt ausland urlaub party fest konzert ausstellung sportplatz spielplatz zoo bauernhof altstadt rathaus mitte nähe rand seite raum saal bühne buch zeitung internet''')
TIME = forms('''montag dienstag mittwoch donnerstag freitag samstag sonnabend sonntag januar februar märz april mai juni juli august september oktober november dezember frühling sommer herbst winter morgen vormittag mittag nachmittag abend nacht uhr wochenende woche monat jahr tag stunde minute viertel halb frühstück mittagessen abendessen weihnachten ostern geburtstag urlaub ferien anfang ende pause zeit jahrhundert jahrzehnt mitternacht''')
NUMBERWORD = re.compile(r'^(\d{1,4}([.:]\d\d)?|ein(s)?|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf)\.?$')


# ---------- helpers ----------

def low(t):
    return t.text.lower()


def has(t, name, value):
    return value in t.morph.get(name)


def breaks(t):
    return t.text in PUNCT or t.is_space and '\n' in t.text or t.tag_ in {'$,', '$.', '$('}


def segment(t):
    """The tokens between the punctuation around t."""
    doc, a, b = t.doc, t.i, t.i + 1
    while a and not breaks(doc[a - 1]):
        a -= 1
    while b < len(doc) and not breaks(doc[b]):
        b += 1
    return list(doc[a:b])


def sentences(doc):
    """Sentences cut at . ! ? and line breaks, which is steadier than the parser's."""
    part = []
    for t in doc:
        if t.is_space:
            if '\n' in t.text and part:
                yield part
                part = []
            continue
        if not part and (t.text in PUNCT):
            continue
        part.append(t)
        if t.text in {'.', '!', '?', '…'}:
            yield part
            part = []
    if part:
        yield part


def sentence(t):
    doc, a, b = t.doc, t.i, t.i
    end = lambda x: x.text in {'.', '!', '?', '…'} or x.is_space and '\n' in x.text
    while a and not end(doc[a - 1]):
        a -= 1
    while b < len(doc) - 1 and not end(doc[b]):
        b += 1
    return list(doc[a:b + 1])


def prev(t, n=1):
    return t.doc[t.i - n] if t.i >= n else None


def nxt(t, n=1):
    return t.doc[t.i + n] if t.i + n < len(t.doc) else None


def word(t):
    return low(t) if t is not None else ''


def finite(t):
    if t.tag_ in {'VVFIN', 'VMFIN', 'VVIMP'}:
        return True
    if t.tag_ in {'VAFIN', 'VAIMP'}:
        return True
    return low(t) in (SEIN_PRES | SEIN_PAST | SEIN_K2 | HABEN_PAST | HABEN_K2 | WERDEN_PAST | WUERDE | {'ist', 'hat', 'wird'}) and t.text.islower()


def is_participle(t):
    w = low(t)
    if t.tag_ in PARTICIPLE_TAGS:
        return True
    return t.tag_ in {'ADJD', 'VVFIN', 'VVINF', 'ADV'} and w not in NOT_PARTICIPLE and bool(PARTICIPLE.match(w)) and t.text.islower() and (t.tag_ == 'ADJD' or w.startswith('ge'))


def is_inf(t):
    return t.tag_ in INF_TAGS or t.tag_ in {'VVFIN', 'VAFIN'} and low(t).endswith('n') and nxt(t) is not None and word(nxt(t)) in MODALS | WERDEN


def verb_end(t):
    """The non-finite and finite verbs that go with the auxiliary or modal t: to its right in its clause, or, in a
    verb-final clause, directly before it. Also across commas when the parser ties them to t."""
    seg = segment(t)
    at = seg.index(t)
    right = [x for x in seg[at + 1:]]
    # stop at a coordinator followed by a new subject
    for i, x in enumerate(right):
        if x.tag_ == 'KON' and any(finite(y) for y in right[i + 1:]):
            right = right[:i]
            break
    group = [x for x in right if is_participle(x) or is_inf(x)]
    left = []
    for x in reversed(seg[:at]):
        if is_participle(x) or is_inf(x) or low(x) in MODAL_INF | {'haben', 'sein', 'werden', 'worden', 'zu'}:
            left.append(x)
        else:
            break
    group += left
    group += [c for c in t.children if c.dep_ == 'oc' and (is_participle(c) or is_inf(c)) and c not in group]
    return group


def parts(t):
    return [x for x in verb_end(t) if is_participle(x) and low(x) not in {'worden'}]


def infinitives(t):
    return [x for x in verb_end(t) if is_inf(x) and not is_participle(x)]


def each(condition):
    return lambda doc: [t.i for t in doc if condition(t)]


def words(text):
    chosen = forms(text)
    return each(lambda t: low(t) in chosen)


def pattern(expression, flags=re.I):
    compiled = re.compile(expression, flags)

    def run(doc):
        for match in compiled.finditer(doc.text):
            span = doc.char_span(match.start(), match.end(), alignment_mode='expand')
            if span:
                yield span[0].i
    return run


def subordinator(*chosen):
    """A conjunction opening a clause with its verb at the end."""
    def run(doc):
        for t in doc:
            if low(t) in chosen and opens(t) and verb_final(t):
                yield t.i
    return run


def opens(t):
    """t starts its clause, perhaps after und, aber, a preposition or a particle."""
    p = prev(t)
    if p is None or breaks(p) or p.is_space:
        return True
    return low(p) in {'und', 'aber', 'oder', 'denn', 'auch', 'selbst', 'nur', 'erst', 'schon', 'immer', 'besonders', 'vor', 'allem', 'gerade', 'sogar', 'jedes', 'mal', 'genau', 'dann', 'noch', 'kurz', 'lange', 'gleich', 'an', 'zu', 'bei', 'mit', 'von', 'für', 'auf', 'in', 'aus', 'über', 'nach'} or p.tag_ in {'APPR', 'KON', 'ADV'}


def verb_final(t):
    """The clause that t opens ends in its finite verb."""
    seg = segment(t)
    rest = seg[seg.index(t) + 1:]
    if not rest:
        return False
    for x in reversed(rest):
        if x.tag_ in FINITE_TAGS or low(x) in AUX_ALL or x.pos_ in {'VERB', 'AUX'}:
            return True
        if x is rest[-1] and (len(rest) < 2):
            return False
        break
    # an extraposed phrase may follow the verb
    return any(finite(x) for x in rest[-5:]) and not (rest[0].tag_ in FINITE_TAGS)


def clause(t):
    return segment(t)


def subjects(t):
    return [c for c in t.children if c.dep_ == 'sb']


# ---------- A1 ----------

CHANGED = re.compile(r'^' + PREFIX + r'(fährt|fährst|läuft|läufst|schläft|schläfst|trägt|trägst|wäscht|wäschst|hält|hältst|lässt|läßt|gibt|gibst|nimmt|nimmst|sieht|siehst|liest|isst|ißt|spricht|sprichst|trifft|triffst|hilft|hilfst|wirft|wirfst|stirbt|stirbst|vergisst|empfiehlt|empfiehlst|fängt|fängst|fällt|fällst|rät|rätst|stößt|tritt|trittst|gilt|bricht|brichst|frisst|misst|stiehlt|lädt|lädst|wächst|schlägt|schlägst|gräbt|säuft|wirbt|verdirbt|schmilzt|geschieht|weiß|weißt)$')


def present(t):
    return t.tag_ == 'VVFIN' and has(t, 'Tense', 'Pres') and not has(t, 'Mood', 'Sub') and low(t) not in AUX_ALL \
        and not (PARTICIPLE.match(low(t)) and any(word(x) in HABEN | SEIN | WERDEN for x in segment(t)))


def preterite(t):
    return t.tag_ == 'VVFIN' and has(t, 'Tense', 'Past') and not has(t, 'Mood', 'Sub') and low(t) not in AUX_ALL \
        and bool(re.search(r'(te|test|ten|tet)$', low(t)) and not re.search(r'(arbeite|warte|antworte|starte|biete|achte|koste|rate|halte|leite|richte|bitte|möchte)(st|n|t)?$', low(t)) or STRONG_PAST.match(low(t)))


STRONG_PAST = re.compile(r'^' + PREFIX + r'(kam|kamen|kamst|ging|gingen|gab|gaben|sah|sahen|fand|fanden|stand|standen|fuhr|fuhren|nahm|nahmen|lief|liefen|saß|saßen|lag|lagen|rief|riefen|hielt|hielten|ließ|ließen|blieb|blieben|begann|begannen|sprach|sprachen|traf|trafen|trug|trugen|schrieb|schrieben|las|lasen|aß|aßen|trank|tranken|half|halfen|schlief|schliefen|zog|zogen|flog|flogen|fiel|fielen|fing|fingen|bat|baten|bot|boten|schien|schienen|starb|starben|stieg|stiegen|wusch|wuschen|warf|warfen|wuchs|wuchsen|schloss|schlossen|verlor|verloren|gewann|gewannen|vergaß|vergaßen|trat|traten|tat|taten|hieß|hießen|schlug|schlugen|sang|sangen|schwamm|schwammen|sprang|sprangen|stritt|stritten|verstand|verstanden|entschied|entschieden|griff|griffen|schwieg|schwiegen|schnitt|schnitten|schoss|schossen|bekam|bekamen|erhielt|erhielten|geschah|besaß|besaßen|wandte|dachte|brachte|kannte|nannte|wusste|wussten|mochte|mochten)$')


def a1_regular(t):
    return present(t) and not CHANGED.match(low(t))


def a1_vowel(t):
    return t.tag_ in {'VVFIN', 'ADJD', 'VAFIN'} and t.text.islower() and bool(CHANGED.match(low(t))) and not low(t).startswith('weiß')


def izu(t):
    """An infinitive with zu inside, such as anzusehen. The tagger also gives this tag to angeln and zurückgekommen."""
    return t.tag_ == 'VVIZU' and 'zu' in low(t)[2:] and low(t).endswith('n') and not MOTION.match(low(t))


def zu_before(t):
    return word(prev(t)) == 'zu' or izu(t)


def a1_sein_haben(t):
    w = low(t)
    if w not in SEIN_PRES | HABEN_PRES or not (t.tag_ in {'VAFIN', 'VVFIN'} or w in {'ist', 'bin'}):
        return False
    group = verb_end(t)
    return not any(is_participle(x) or is_inf(x) for x in group)


def a1_war_hatte(t):
    return low(t) in SEIN_PAST | HABEN_PAST and not parts(t) and not any(zu_before(x) for x in verb_end(t))


def perfect(auxiliaries, participle_ok):
    def run(doc):
        for t in doc:
            if low(t) in auxiliaries:
                group = parts(t)
                if group and not any(word(x) in {'werden', 'worden'} for x in verb_end(t)) and any(participle_ok(low(x)) for x in group):
                    yield t.i
    return run


perfect_haben = perfect(HABEN_PRES, lambda w: w not in {'gehabt'} or True)
perfect_sein = perfect(SEIN_PRES, lambda w: bool(MOTION.match(w)))


def perfect_all(doc):
    yield from perfect_haben(doc)
    yield from perfect_sein(doc)


def modal_with_inf(chosen):
    def condition(t):
        return low(t) in chosen and t.tag_ in {'VMFIN', 'VAFIN', 'VVFIN', 'VMINF'} and bool(infinitives(t))
    return each(condition)


def a1_moechte(t):
    if low(t) not in MOECHTE | WOLLEN or t.tag_ not in {'VMFIN', 'VVFIN', 'VAFIN'}:
        return False
    return bool(infinitives(t)) or any(c.dep_ == 'oa' for c in t.children)


def a1_imperative_sie(doc):
    for t in doc:
        n = nxt(t)
        if n is None or n.text != 'Sie' or not (t.pos_ in {'VERB', 'AUX'} or t.tag_ in FINITE_TAGS) or not re.search(r'(en|ern|eln|Seien)$', t.text):
            continue
        p = prev(t)
        start = p is None or p.is_space or p.text in PUNCT or low(p) in {'bitte', 'und'} and (prev(p) is None or breaks(prev(p)) or prev(p).is_space)
        s = sentence(t)
        if start and s[-1].text != '?' and not (p is not None and p.text == ','  and low(s[0]) in {'wenn', 'falls', 'sollten'}):
            yield t.i


def a1_imperative_du(doc):
    for s in sentences(doc):
        if s[-1].text == '?':
            continue
        first = [t for t in s if t.text not in PUNCT]
        if first and low(first[0]) in {'bitte', 'und', 'dann', 'also', 'komm', 'na'} and len(first) > 1 and low(first[0]) != 'komm':
            first = first[1:]
        if not first:
            continue
        t = first[0]
        n = nxt(t)
        if word(n) in {'ich', 'du', 'er', 'wir', 'ihr', 'sie', 'es', 'man', 'die', 'der', 'das'} and t.tag_ not in {'VVIMP', 'VAIMP'}:
            continue
        if word(n) in {'du', 'ich', 'er', 'wir'}:
            continue
        w = low(t)
        if t.tag_ in {'VVIMP', 'VAIMP'} and w not in {'bitte', 'danke', 'äh'} or s[-1].text == '!' and re.match(r'^' + PREFIX + r'(komm|geh|sieh|gib|nimm|lies|iss|hilf|sprich|sei|seid|hör|schau|guck|mach|lass|warte|pass|ruf|hol|bring|sag|frag|denk|vergiss|bleib|steh|setz|lauf|fahr|zeig|schreib|kauf)(e|t|et)?$', w) and w not in {'gehe', 'komme', 'mache', 'sage', 'denke', 'sei'} | forms('geht kommt macht sagt'):
            yield t.i


def a1_separable(t):
    return t.tag_ == 'PTKVZ' and t.head.tag_ in FINITE_TAGS and has(t.head, 'Tense', 'Pres')


def a1_verb_second(doc):
    for s in sentences(doc):
        s = [t for t in s if t.text not in {'"', '„', '“', '»', '«', '–', '-', '•'}]
        if len(s) < 3 or s[-1].text == '?' or s[0].tag_ not in {'ADV', 'APPR', 'APPRART', 'PTKVZ'} or low(s[0]) in {'wenn', 'so', 'da'}:
            continue
        for i, t in enumerate(s[1:7], 1):
            if breaks(t):
                break
            if finite(t):
                after = s[i + 1:i + 3]
                if any(x.dep_ == 'sb' and x.head.i == t.i or low(x) in {'ich', 'du', 'er', 'wir', 'ihr', 'man'} for x in after):
                    yield t.i
                break


W_WORDS = forms('wer was wo wie wann woher wohin warum wen wem welche welcher welches welchen wieso weshalb')


def a1_questions(doc):
    for s in sentences(doc):
        core = [t for t in s if t.text not in PUNCT]
        if s[-1].text != '?' or len(core) < 2:
            continue
        if low(core[0]) in {'und', 'aber', 'also'}:
            core = core[1:]
        if core and (low(core[0]) in W_WORDS or finite(core[0])):
            yield core[0].i


def a1_denn(t):
    return low(t) == 'denn' and t.tag_ == 'KON' and (prev(t) is None or breaks(prev(t)) or prev(t).is_space) and sentence(t)[-1].text != '?'


def a1_dann(doc):
    for t in doc:
        if low(t) in {'dann', 'zuerst', 'danach'} and nxt(t) is not None and finite(nxt(t)):
            before = [low(x) for x in sentence(t) if x.i < t.i]
            if not {'wenn', 'falls'} & set(before):
                yield t.i


def a1_accusative(t):
    if low(t) not in {'den', 'einen'} or t.tag_ != 'ART' or not has(t, 'Case', 'Acc'):
        return False
    n = noun_after(t)
    if n is None or re.match(r'(Moment|Augenblick|Tag|Abend|Morgen|Monat|Sommer|Winter|Nachmittag)(e|en|s)?$', n.text):
        return False
    return t.head.dep_ == 'oa' or t.dep_ == 'oa' or t.head.head.dep_ == 'oa' and t.head.dep_ == 'cj'


def possessive_case(t):
    """'dat', 'gen' or 'direct' (nominative or accusative) for a possessive determiner."""
    p = prev(t)
    w = low(t)
    if word(p) in {'mit', 'von', 'bei', 'zu', 'aus', 'nach', 'seit', 'gegenüber'} or w.endswith('em'):
        return 'dat'
    if w.endswith('es') or has(t.head, 'Case', 'Gen') or has(t, 'Case', 'Gen'):
        return 'gen'
    if has(t.head, 'Case', 'Dat') or has(t, 'Case', 'Dat') or w.endswith('er') and w not in {'unser', 'euer'}:
        return 'dat'
    return 'direct'


def a1_possessives(t):
    return t.tag_ == 'PPOSAT' and bool(re.match(r'(mein|dein|sein|ihr)(e|en|es|er|em)?$', low(t))) and possessive_case(t) == 'direct'


def a2_possessives(t):
    if t.tag_ != 'PPOSAT':
        return False
    return bool(re.match(r'(unser|euer|unsr|eur)', low(t))) or possessive_case(t) == 'dat'


def a1_genitive_name(t):
    n = nxt(t)
    return t.pos_ == 'PROPN' and t.text.endswith('s') and n is not None and n.tag_ == 'NN' and t.head == n and t.dep_ in {'ag', 'pg', 'nk'} \
        and word(prev(t)) not in {'der', 'die', 'das', 'des', 'dem', 'den', 'eines'} and not re.search(r'(es|is|us|as|ss)$', t.text)


def after_preposition(t):
    return prev(t) is not None and prev(t).tag_ in {'APPR', 'APPRART'}


def a1_pron_acc(t):
    w = low(t)
    if t.tag_ not in {'PPER'} or after_preposition(t):
        return False
    return w in {'mich', 'ihn', 'dich'} or w in {'sie', 'es', 'uns', 'euch'} and t.dep_ == 'oa'


def a1_pron_dat(t):
    w = low(t)
    if t.tag_ not in {'PPER', 'PRF'} or after_preposition(t):
        return False
    return w in {'mir', 'dir', 'ihm'} or w in {'ihr', 'ihnen'} and t.dep_ in {'da', 'mo', 'op'}


def a1_demonstrative(t):
    return t.tag_ == 'PDS' and low(t) in {'der', 'die', 'das', 'den', 'dem', 'denen'}


def a1_man_es(t):
    if low(t) == 'man' and t.tag_ == 'PIS':
        return True
    if low(t) != 'es':
        return False
    near = [low(x) for x in segment(t)]
    return bool({'gibt', 'gab', 'regnet', 'schneit', 'geht', 'ging'} & set(near)) or t.head.lemma_ == 'sein' and bool({'kalt', 'warm', 'heiß', 'spät', 'früh', 'uhr', 'sonnig', 'windig', 'schön', 'dunkel', 'hell'} & set(near))


def noun_after(t, reach=4):
    """The first noun or number of the phrase a preposition opens."""
    for step in range(1, reach + 1):
        x = nxt(t, step)
        if x is None or breaks(x):
            return None
        if x.tag_ in {'NN', 'NE', 'CARD'}:
            return x
    return None


def a1_prep_time(t):
    if low(t) not in {'am', 'um', 'im', 'von', 'bis', 'vor', 'nach', 'vom'} or t.tag_ not in {'APPR', 'APPRART', 'KON', 'APPO'}:
        return False
    n = noun_after(t, 3)
    if n is None:
        return False
    w = low(n)
    if w in TIME or re.search(r'(tag|morgen|abend|nachmittag|vormittag|monat|woche|jahr|stunden|minuten|zeit)(s|e|en|es|n)?$', w):
        return True
    if any(word(nxt(n, k)) in {'euro', 'prozent', '%'} for k in (1, 2)) or '%' in w:
        return False
    if n.tag_ == 'CARD' or NUMBERWORD.match(w):
        return low(t) in {'um', 'bis', 'vor', 'nach'} or low(t) == 'von' and any(word(x) in {'bis', 'uhr'} for x in segment(t))
    return False


def place_noun(n):
    return n is not None and (low(n) in PLACE or n.ent_type_ == 'LOC' or bool(re.search(r'(zimmer|platz|straße|hof|haus|raum|laden|markt|schule|park)$', low(n))))


def a1_prep_place(t):
    return low(t) in {'in', 'an', 'auf', 'aus', 'bei', 'zu', 'nach', 'ins', 'zum', 'zur', 'im', 'am', 'beim', 'vom'} and t.tag_ in {'APPR', 'APPRART'} and place_noun(noun_after(t))


def a1_mit(t):
    return low(t) in {'mit', 'für', 'ohne'} and t.tag_ in {'APPR', 'APPRART'}


def a1_seit(t):
    if low(t) != 'seit' or t.tag_ != 'APPR':
        return False
    return any(x.tag_ in FINITE_TAGS and has(x, 'Tense', 'Pres') for x in sentence(t))


def a1_gern(t):
    names = {low(x) for x in segment(t)}
    return low(t) in {'gern', 'gerne'} and not {'hätte', 'hätten', 'würde', 'würden', 'möchte', 'möchten', 'wäre', 'wären', 'geschehen'} & names and any(x.pos_ in {'VERB', 'AUX'} for x in segment(t)) \
        and t.text != 'Gerne' and not {'bereit', 'verfügung', 'helfen'} & names


def a1_doch(t):
    return low(t) == 'doch' and (prev(t) is None or prev(t).is_space or prev(t).text in {'.', '!', '?', '"', '„', ':', '–'}) and nxt(t) is not None and nxt(t).text in {',', '!', '.'}


ORDINAL = re.compile(r'^((ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun)und)?(erst|zweit|dritt|viert|fünft|sechst|siebt|siebent|acht|neunt|zehnt|elft|zwölft|(drei|vier|fünf|sech|sieb|acht|neun)zehnt|zwanzigst|dreißigst|vierzigst|fünfzigst|hundertst|tausendst)(e|en|er|es|em|ens)?$')


def a1_ordinal(t):
    w = low(t)
    if re.match(r'^\d{1,2}\.$', w):
        if prev(t) is None or breaks(prev(t)) or prev(t).is_space:
            return False
        return nxt(t) is not None and nxt(t).tag_ == 'NN' or word(prev(t)) in {'am', 'der', 'den', 'vom', 'zum'}
    return bool(ORDINAL.match(w)) and w not in {'acht', 'erst'} and t.tag_ in {'ADJA', 'ADJD', 'NN', 'ADV'}


def a1_diminutive(t):
    w = low(t)
    return t.tag_ == 'NN' and len(w) > 6 and not has(t, 'Gender', 'Fem') and bool(re.search(r'(chen|lein)s?$', w)) and not re.search(r'(flächen|epochen|sprächen|sprüchen|brüchen|archen|schen|lichen|eichen|kirchen|mädchen|märchen|kuchen|zeichen|knochen|rachen|drachen|brechen|sprechen|keuchen|strichen|kaninchen|bisschen|lachen|suchen|machen|kochen|rauchen|brauchen|reichen|gleichen|weichen|streichen|frischen|tauchen|wachen|fläschchen$|bräuchen|sachen|sprachen|küchen|wochen|deutschen|menschen|zwischen|schlein)s?$', w)


# ---------- A2 ----------

def a2_modals_past(t):
    if low(t) in MODAL_PAST:
        return True
    return low(t) in SOLLTE and past_context(t)


def past_context(t):
    s = sentence(t)
    before = sentence(t.doc[max(s[0].i - 2, 0)]) if s[0].i > 1 else []
    return any(x != t and (preterite(x) or low(x) in SEIN_PAST | HABEN_PAST | MODAL_PAST | WERDEN_PAST) for x in s) \
        or any(preterite(x) or low(x) in SEIN_PAST | WERDEN_PAST for x in before)


# The rule for German A2 stories (docs/languages/german.md): regular verbs and eight irregular ones, also with a separable prefix.
A2_IRREGULAR = re.compile(r'^(?:ab|an|auf|aus|bei|ein|fest|her|hin|los|mit|nach|statt|teil|vor|weg|weiter|wieder|zu|zurück|zusammen|raus|rein|runter|hinaus|hinein|heraus|herein|vorbei)*(kam|ging|gab|fand|sah|stand|blieb|nahm)(st|en|t)?$')
MIXED_PAST = re.compile(r'(dach|brach|kann|nann|rann|brann|wuss|wand|sand|moch)te(st|n|t)?$')


def a2_praeteritum(t):
    w = low(t)
    return preterite(t) and bool(A2_IRREGULAR.match(w) or re.search(r'te(st|n|t)?$', w) and not STRONG_PAST.match(w) and not MIXED_PAST.search(w))


def a2_wuerde(t):
    return low(t) in WUERDE and bool(infinitives(t))


def a2_polite(t):
    w = low(t)
    if w in HABEN_K2:
        return bool({'gern', 'gerne'} & {low(x) for x in segment(t)})
    if w not in forms('könnte könntest könnten könntet dürfte dürften'):
        return False
    s = sentence(t)
    return s[-1].text == '?' and bool({'ich', 'du', 'sie', 'ihr', 'wir'} & {low(x) for x in segment(t)})


def a2_sollte(t):
    return low(t) in SOLLTE and bool(infinitives(t)) and not past_context(t) and low(segment(t)[0]) not in {'sollte', 'sollten', 'wenn', 'falls'}


weil = subordinator('weil')
dass = subordinator('dass', 'daß')


def wenn(doc):
    for t in doc:
        if low(t) == 'wenn' and opens(t) and verb_final(t) and not any(low(x) in SEIN_K2 | HABEN_K2 | WUERDE | MODAL_K2 for x in segment(t)) and word(prev(t)) not in {'als', 'und', 'wie'}:
            yield t.i


ASKING = re.compile(r'^(?:an|auf|aus|nach|mit|über|heraus|fest|be|er|hin|zu)?(frag|weiß|wissen|wusst|wüsst|sag|erklär|zeig|sehen|sieh|siehst|sah|versteh|verstand|überleg|erzähl|erfahr|erfuhr|vergess|vergiss|vergaß|merk|frage|ahnung|klar|interess|lesen|lies|liest|hör|denk|beschreib|schreib|untersuch|prüf|entscheid|egal|unklar|raten|rate|beobacht|lern|informier|bericht|diskutier|sicher|gespannt|neugierig)', re.I)


def indirect(doc, chosen):
    for t in doc:
        p = prev(t)
        if p is None or low(t) not in chosen:
            continue
        if p.tag_ in {'APPR'}:
            p = prev(p)
        if p is None or p.text != ',':
            continue
        before = prev(p)
        if before is None or before.tag_ in {'NN', 'NE'} and low(t) in {'wo', 'was', 'wie', 'wer'} and not ASKING.match(before.text):
            continue
        if word(before) in {'alles', 'etwas', 'nichts', 'das', 'so', 'dort', 'da', 'vieles', 'genauso'}:
            continue
        if verb_final(t) and any(ASKING.match(x.text) for x in segment(before)):
            yield t.i


def a2_indirect_w(doc):
    return indirect(doc, forms('wo wann warum wie was wer wen wem woher wohin weshalb wieso welche welcher welches welchen welchem'))


ob = subordinator('ob')


def a2_ob(doc):
    return [i for i in ob(doc) if word(prev(doc[i])) != 'als']


def a2_deshalb(t):
    n = nxt(t)
    return low(t) in {'deshalb', 'darum', 'deswegen'} and n is not None and finite(n) and not (low(t) == 'darum' and word(n) in {'geht', 'ging', 'handelt'})


TWO_WAY = forms('an auf in vor hinter über unter neben zwischen am ans aufs ins im vorm hinterm unterm übers ums')


def a2_two_way(t):
    if low(t) not in TWO_WAY or t.tag_ not in {'APPR', 'APPRART'}:
        return False
    n = noun_after(t)
    return place_noun(n) and n.ent_type_ != 'LOC' and low(n) not in {'welt', 'buch', 'internet', 'seite', 'zeitung', 'urlaub', 'ausland'}


PLACEMENT = re.compile(r'^' + PREFIX + r'(leg(e|st|t|en|te|ten)?|gelegt|lieg(e|st|t|en)|lag|lagen|gelegen|stell(e|st|t|en|te|ten)?|gestellt|steh(e|st|t|en)|stand|standen|gestanden|setz(e|t|en|te|ten)?|gesetzt|sitz(e|t|en)|saß|saßen|gesessen|häng(e|st|t|en|te|ten)?|gehängt|gehangen|hing|hingen|steck(e|st|t|en|te|ten)?|gesteckt)$', re.I)


def a2_placement(t):
    if t.pos_ not in {'VERB', 'AUX'} or not PLACEMENT.match(t.text) or t.tag_.startswith('N'):
        return False
    if re.match(r'^(ent|be|ver)', low(t)) or any(x.tag_ == 'PTKVZ' and low(x) == 'vor' for x in segment(t)):
        return False
    return any(a2_two_way(x) for x in segment(t)) and not any(word(x) == 'karten' for x in segment(t))


PERSON_OF = {'mich': {'ich'}, 'mir': {'ich'}, 'dich': {'du'}, 'dir': {'du'}, 'uns': {'wir'}, 'euch': {'ihr'}}
RECIPROCAL = re.compile(r'(?<!an)(?<!ange)(treff|getroffen|traf|kennen|kennt|kannte|küss|versteh|verstand|sehen|begrüß|lieb|streit|stritt|unterhalt|unterhielt|verabred|verabschied|umarm|helfen|geholfen|schreiben|geschrieben|wiedersehen|vertrag|begegn|necken|verlieben)', re.I)


def reflexive(t):
    w = low(t)
    if w == 'sich':
        return True
    if w not in PERSON_OF:
        return False
    return any(low(x) in PERSON_OF[w] for x in segment(t))


def reciprocal_use(t):
    if low(t) != 'einander' and after_preposition(t) or low(t) not in {'sich', 'uns', 'euch', 'einander'} or not reflexive(t) and low(t) != 'einander':
        return False
    seg = segment(t)
    names = {low(x) for x in seg}
    plural = bool({'wir', 'und', 'beide', 'beiden', 'alle', 'leute', 'freunde'} & names) or any(x.tag_ in FINITE_TAGS and has(x, 'Number', 'Plur') for x in seg)
    return low(t) == 'einander' or plural and any(RECIPROCAL.search(x.text) for x in seg if x.pos_ in {'VERB', 'AUX'} or x.tag_ == 'PTKVZ')


def accusative_object(seg, t):
    return any(x != t and x.dep_ == 'oa' and low(x) not in {'sich', 'mich', 'dich', 'uns', 'euch'} for x in seg)


def a2_reflexive(t):
    if not reflexive(t) or low(t) in {'mir', 'dir'} or after_preposition(t) or reciprocal_use(t):
        return False
    seg = segment(t)
    names = {low(x) for x in seg}
    if {'lässt', 'lassen', 'ließ', 'ließen'} & names:
        return False
    return not accusative_object(seg, t)


VERB_PREP = [(r'wart', 'auf'), (r'freu', 'auf über'), (r'denk|dacht', 'an'), (r'sprech|sprich|sprach|gesprochen', 'über mit von'), (r'red', 'über mit von'), (r'interess', 'für'), (r'träum', 'von'), (r'erzähl', 'von über'), (r'frag', 'nach'), (r'bitt|bat|gebeten', 'um'), (r'kümmer', 'um'), (r'ärger', 'über'), (r'erinner', 'an'), (r'dank', 'für'), (r'hoff', 'auf'), (r'(teil)?nehm|nimm|nahm|genommen', 'an'), (r'glaub', 'an'), (r'antwort', 'auf'), (r'achte|geachtet', 'auf'), (r'aufpass|passt?$', 'auf'), (r'such', 'nach'), (r'gehör|gehört', 'zu'), (r'besteh|bestand', 'aus'), (r'entschuldig', 'für bei'), (r'beschwer', 'über bei'), (r'diskutier', 'über mit'), (r'streit|stritt', 'über mit um'), (r'verlieb', 'in'), (r'fürcht', 'vor'), (r'beschäftig', 'mit'), (r'anfang|fang|fäng|fing|beginn|begann', 'mit'), (r'aufhör|hör', 'mit'), (r'helfen|hilf|half|geholfen', 'bei'), (r'bewerb|bewirb|beworben|bewarb', 'um bei'), (r'informier', 'über'), (r'lach', 'über'), (r'wein', 'über um'), (r'berichte', 'über von'), (r'leid|litt', 'an unter'), (r'entscheid|entschied', 'für gegen'), (r'gewöhn', 'an'), (r'verzicht', 'auf'), (r'rechne', 'mit'), (r'treff|traf|getroffen', 'mit'), (r'telefonier', 'mit'), (r'einlad|eingeladen|lade', 'zu'), (r'gratulier', 'zu')]
VERB_PREP = [(re.compile(r'^(sich )?' + PREFIX + '(' + verb + ')'), forms(preps)) for verb, preps in VERB_PREP]
PREP_BASE = {'ans': 'an', 'am': 'an', 'aufs': 'auf', 'zum': 'zu', 'zur': 'zu', 'beim': 'bei', 'vom': 'von', 'ins': 'in', 'ums': 'um', 'übers': 'über', 'vorm': 'vor', 'fürs': 'für'}


def a2_verb_prep(doc):
    for t in doc:
        if t.tag_ not in {'APPR', 'APPRART', 'PROAV', 'PWAV'}:
            continue
        w = low(t)
        if t.tag_ in {'PROAV', 'PWAV'}:
            w = re.sub(r'^(dar|da|wor|wo)', '', w)
        w = PREP_BASE.get(w, w)
        for x in segment(t):
            if x.pos_ in {'VERB', 'AUX'} and (x == t.head or t.head.head == x and t.head.pos_ == 'NOUN' and t.dep_ != 'mnr') and any(expression.match(low(x)) and w in preps for expression, preps in VERB_PREP):
                yield t.i
                break


LASSEN = forms('lasse lass lässt läßt lassen lasst ließ ließen ließt')


def a2_lassen(t):
    if low(t) not in LASSEN or not infinitives(t):
        return False
    names = {low(x) for x in segment(t)}
    return not ('sich' in names) and not (low(t) in {'lass', 'lasst', 'lassen'} and 'uns' in names)


GIVE = re.compile(r'^' + PREFIX + r'(geb|gib|gab|gegeben|schenk|geschenkt|zeig|gezeigt|schick|geschickt|erklär|erklärt|bring|brach|gebracht|leih|lieh|geliehen|erzähl|erzählt|sag|gesagt|schreib|schrieb|geschrieben|empfehl|empfiehl|empfahl|empfohlen|kauf|gekauft|send|sandte|gesendet|bezahl|biet|bot|geboten|reich)', re.I)


def a2_dat_acc(doc):
    for t in doc:
        if t.pos_ not in {'VERB', 'AUX'} or not GIVE.match(t.text):
            continue
        group = [t] + ([t.head] if t.dep_ == 'oc' else [])
        deps = {c.dep_ for x in group for c in x.children if low(c) != 'sich' and c.tag_ != 'PRF'}
        if {'da', 'oa'} <= deps:
            yield t.i


def a2_two_pronouns(t):
    n = nxt(t)
    return low(t) in {'es', 'ihn', 'sie'} and t.tag_ == 'PPER' and t.dep_ == 'oa' and word(n) in {'mir', 'dir', 'ihm', 'ihr', 'uns', 'euch', 'ihnen'}


DETERMINERS = {'ART', 'PPOSAT', 'PIAT', 'PDAT', 'PIDAT', 'PWAT', 'APPRART', 'PRELAT'}


def determiner_before(t):
    """The determiner of the phrase that holds the attributive adjective t, or None."""
    x = prev(t)
    while x is not None and (x.tag_ in {'ADJA', 'CARD', 'ADV', 'ADJD', 'KON', 'PTKA'} or x.text == ','):
        x = prev(x)
    return x if x is not None and x.tag_ in DETERMINERS else None


def a2_adjective(t):
    if t.tag_ != 'ADJA' or determiner_before(t) is None or has(t.head, 'Case', 'Gen') or has(t, 'Case', 'Gen'):
        return False
    return bool(re.search(r'(e|en|er|es|em)$', low(t))) and not ORDINAL.match(low(t))


def b1_bare_adjective(t):
    n = nxt(t)
    return t.tag_ == 'ADJA' and determiner_before(t) is None and n is not None and n.tag_ in {'NN', 'ADJA', 'NE'} and bool(re.search(r'(e|en|er|es|em)$', low(t))) \
        and not ORDINAL.match(low(t)) and not re.match(r'(viel|wenig|einig|mehr|ander|all|solch|manch)', low(t))


COMPARATIVE = re.compile(r'^(besser|lieber|mehr|weniger|eher|größer|älter|jünger|länger|kürzer|höher|näher|wärmer|kälter|stärker|schwächer|öfter|häufiger|früher|später|schneller|langsamer|billiger|teurer|schöner|leichter|schwerer|kleiner|weiter|dunkler|heller|härter|weicher)(e|en|er|es|em)?$')


def a2_comparative(t):
    w = low(t)
    if w == 'mehr':
        return any(word(x) == 'als' for x in segment(t) if x.i > t.i)
    if t.tag_ not in {'ADJA', 'ADJD', 'ADV', 'PIAT', 'PIS'}:
        return False
    # 'ein kleiner Raum' has the strong ending, not the comparative
    if t.tag_ == 'ADJA' and w.endswith('er') and not w.endswith('erer') and word(prev(t)) in {'ein', 'kein', 'mein', 'dein', 'sein', 'ihr', 'unser', 'euer'}:
        return False
    if has(t, 'Degree', 'Cmp') or COMPARATIVE.match(w) and w not in {'weiter', 'früher', 'eher'}:
        return w not in {'immer', 'aber', 'oder', 'leider', 'sicher', 'super', 'über', 'wieder', 'hinter', 'unter', 'sauber', 'bitter', 'lecker', 'teuer', 'sauer', 'selber', 'weiter', 'einer'}
    return w.endswith('er') and t.tag_ == 'ADJD' and any(word(x) == 'als' for x in segment(t) if x.i > t.i)


def a2_superlative(t):
    w = low(t)
    if word(prev(t)) == 'am' and re.search(r'sten$', w) and w != 'ersten':
        return True
    return t.tag_ in {'ADJA', 'NN', 'ADJD'} and (has(t, 'Degree', 'Sup') or bool(re.match(r'^(beste|meiste(n|s)?$|größte|älteste|jüngste|höchste|nächste|schönste|liebste|wichtigste)', w))) and not (w.startswith('nächst') and word(prev(t)) != 'am') and not (w.startswith('nächst') and nxt(t) is not None and nxt(t).tag_ == 'NN') and w not in {'meistens', 'mindestens', 'höchstens', 'erst', 'letzte', 'nächste', 'nächsten', 'nächstes', 'nächster', 'meister'} and bool(re.search(r'st(e|en|er|es|em)$', w)) and not ORDINAL.match(w)


def a2_so_wie(t):
    if low(t) not in {'so', 'genauso', 'ebenso'}:
        return False
    n = nxt(t)
    if n is None or n.tag_ not in {'ADJD', 'ADV', 'ADJA', 'PIS', 'PIAT'} or low(n) in {'etwas', 'beispielsweise', 'sauer'}:
        return False
    for x in t.doc[t.i + 2:t.i + 7]:
        if x.text in {'.', '!', '?', '…', '“'}:
            return False
        if word(x) == 'wie':
            return prev(x).tag_ not in {'NN', 'NE'}
    return False


def relative_case(t):
    if after_preposition(t):
        return 'prep'
    w = low(t)
    if w in {'dem', 'denen'}:
        return 'dat'
    if w == 'der' and has(t, 'Case', 'Dat'):
        return 'dat'
    return 'direct'


def a2_relative(t):
    return t.tag_ == 'PRELS' and low(t) in {'der', 'die', 'das', 'den'} and relative_case(t) == 'direct'


def b1_relative_dat(t):
    w = low(t)
    if w not in {'der', 'die', 'das', 'den', 'dem', 'denen', 'welche', 'welcher', 'welchem', 'welchen', 'welches'}:
        return False
    if t.tag_ == 'PRELS':
        return relative_case(t) in {'prep', 'dat'}
    p = prev(t)
    return after_preposition(t) and prev(p) is not None and prev(p).text == ',' and verb_final(t) and w != 'der' and sentence(t)[-1].text != '?' and not any(ASKING.search(x.text) for x in segment(prev(p, 2) or p))


def a2_dieser(t):
    return t.tag_ == 'PDAT' and low(t).startswith('dies')


def a2_quantifiers(t):
    w = low(t)
    if re.match(r'(alle|viele|wenige|einige)n?$', w):
        n = noun_after(t, 3)
        if n is not None and has(n, 'Number', 'Plur'):
            return True
        return w == 'alle' and t.tag_ in {'PIS', 'PIDAT'}
    return w in {'niemand', 'niemanden', 'niemandem'}


def a2_indefinite(t):
    return low(t) in {'jemand', 'jemanden', 'jemandem', 'niemand', 'niemanden', 'niemandem', 'etwas', 'nichts', 'alles'} and t.tag_ == 'PIS'


def a2_einer(t):
    w = low(t)
    return w in {'einer', 'eins', 'eines', 'keiner', 'keins', 'keines', 'welche', 'einen', 'keinen'} and t.tag_ == 'PIS' and word(prev(t)) != 'zum' and not (w == 'einen' and (word(prev(t)) in {'für', 'der', 'die', 'das', 'den', 'dem'} or word(nxt(t)) == 'selbst'))


def a2_zu_adjective(t):
    n = nxt(t)
    return low(t) == 'zu' and n is not None and low(n) not in {'zweit', 'dritt', 'viert', 'fünft'} and not (low(n) == 'kurz' and word(nxt(t, 2)) in {'kommt', 'kam', 'kommen', 'gekommen'}) and (t.tag_ == 'PTKA' or n.tag_ == 'ADJD' and t.tag_ != 'PTKZU' and t.tag_ != 'PTKVZ') and n.tag_ in {'ADJD', 'ADJA', 'ADV', 'PIS', 'PIAT'}


PERSONS = forms('mir dir ihm ihr uns euch ihnen mutter vater eltern bruder schwester freund freundin freunden kollegen kollegin chef nachbarn lehrer lehrerin mann frau kind kinder kindern sohn tochter oma opa familie')


def a2_von(t):
    if low(t) not in {'von', 'vom'} or t.tag_ not in {'APPR', 'APPRART'}:
        return False
    p = prev(t)
    if p is None or p.tag_ not in {'NN', 'NE'} or t.dep_ not in {'pg', 'mnr'}:
        return False
    if p.tag_ != 'NN' or re.match(r'(nachricht|brief|anruf|mail|e-mail|unterstützung|geschichte|stunde|viertelstunde|kilometer|meter|gabe|taufe)', low(p)) or any(word(x) in {'abschauen', 'lernen'} for x in segment(t)):
        return False
    n = noun_after(t, 3)
    return n is not None and (low(n) in PERSONS or n.ent_type_ == 'PER') or word(nxt(t)) in PERSONS


# ---------- B1 ----------

def b1_praeteritum(t):
    return preterite(t) and not a2_praeteritum(t)


def b1_pluperfect(t):
    if low(t) not in HABEN_PAST | SEIN_PAST:
        return False
    group = parts(t)
    if not group or any(word(x) in {'werden', 'worden'} for x in verb_end(t)) and low(t) in HABEN_PAST:
        return False
    return low(t) in HABEN_PAST or any(MOTION.match(low(x)) or word(x) == 'worden' for x in verb_end(t))


GUESS = {'wohl', 'schon', 'sicher', 'bestimmt', 'vermutlich', 'wahrscheinlich'}


def futur(t):
    if low(t) not in WERDEN_PRES or not infinitives(t):
        return False
    return not parts(t)


def b1_futur(t):
    return futur(t) and not {'wohl', 'schon'} & {low(x) for x in segment(t)}


def b1_futur_guess(t):
    return futur(t) and bool({'wohl', 'schon'} & {low(x) for x in segment(t)})


def passive(t):
    """t is a form of werden with a participle."""
    w = low(t)
    if w not in WERDEN | {'worden'} or w in WUERDE:
        return False
    if w == 'worden':
        return False
    if t.tag_ not in {'VAFIN', 'VVFIN'}:
        return False
    return bool(parts(t))


def modal_passive(t):
    if low(t) not in MODALS:
        return False
    group = verb_end(t)
    return any(word(x) == 'werden' for x in group) and any(is_participle(x) for x in group)


def b1_passive_process(t):
    return passive(t) and not any(word(x) in {'haben', 'sein'} for x in verb_end(t)) and not re.match(r'\d', word(nxt(t, 2)))


FEELINGS = forms('überrascht erleichtert begeistert interessiert verheiratet verliebt vertraut verheilt spezialisiert enttäuscht überzeugt gespannt aufgeregt besorgt beeindruckt genervt gelangweilt erschrocken verwirrt gestresst motiviert engagiert qualifiziert erstaunt erkältet asylberechtigt gleichberechtigt gewohnt geboren geschickt geschockt verlegen beschwipst beleidigt')


def b1_passive_state(t):
    if low(t) not in SEIN_PRES | SEIN_PAST:
        return False
    group = parts(t)
    return any(x.text.islower() and low(x) not in FEELINGS and not (low(x) == 'gesehen' and word(prev(x)) == 'so') and (nxt(x) is None or nxt(x).tag_ not in {'ADJA', 'ADJD'}) and not (low(x) == 'gesehen' and word(prev(x)).endswith('isch')) for x in group) \
        and not any(MOTION.match(low(x)) or word(x) in {'worden', 'werden'} for x in verb_end(t))


def b1_konjunktiv2(t):
    w = low(t)
    if w not in SEIN_K2 | HABEN_K2 | WUERDE | forms('könnte könntest könnten könntet'):
        return False
    if parts(t) and w not in WUERDE:
        return False
    names = [low(x) for x in segment(t)]
    if {'wenn', 'ob'} & set(names):
        return False
    if {'wie'} & set(names) and w not in WUERDE:
        return False
    if {'gern', 'gerne', 'lieber', 'doch', 'mal', 'vielleicht', 'schön', 'toll', 'super', 'besser', 'empfehlen', 'vorschlagen'} & set(names):
        return True
    return w.startswith('könnt') and 'wir' in names


def b1_als_wenn(doc):
    for t in doc:
        if low(t) == 'als' and t.tag_ == 'KOUS' and opens(t) and verb_final(t) and word(nxt(t)) not in {'ob', 'wenn'} and any(preterite(x) or low(x) in SEIN_PAST | HABEN_PAST | MODAL_PAST | WERDEN_PAST for x in segment(t)):
            yield t.i
        if low(t) == 'wenn' and (word(prev(t)) == 'immer' or word(prev(t)) == 'mal' and word(prev(t, 2)) == 'jedes'):
            yield t.i


bevor = subordinator('bevor', 'nachdem')


def waehrend(doc):
    return [i for i in subordinator('während')(doc) if doc[i].tag_ == 'KOUS']


def seit_bis(doc):
    for i in subordinator('seit', 'seitdem', 'bis')(doc):
        t = doc[i]
        if t.tag_ == 'KOUS' or low(t) == 'seitdem' and not finite(nxt(t)):
            yield i


def b1_da(doc):
    for i in subordinator('da')(doc):
        if doc[i].tag_ == 'KOUS':
            yield i


def b1_damit(doc):
    for t in doc:
        if low(t) == 'damit' and t.tag_ == 'KOUS' and verb_final(t):
            yield t.i
        if low(t) == 'um' and t.tag_ == 'KOUI':
            yield t.i


def b1_obwohl(t):
    return low(t) == 'obwohl' or low(t) == 'trotzdem'


def b1_so_dass(t):
    w = low(t)
    if w in {'sodass', 'sodaß'}:
        return True
    if w not in {'dass', 'daß'}:
        return False
    if word(prev(t)) == ',' and word(prev(t, 2)) in {'gern', 'gerne'}:
        return False
    if word(prev(t)) == 'so' or word(prev(t)) == ',' and word(prev(t, 2)) == 'so':
        return True
    before = []
    x = prev(t, 2)
    while x is not None and not breaks(x) and len(before) < 12:
        before.append(x)
        x = prev(x)
    return any(low(x) in {'so', 'derart', 'solche', 'solchen', 'solcher', 'solches'} and nxt(x).tag_ in {'ADJD', 'ADJA', 'ADV', 'PIS', 'PIAT', 'NN'} for x in before)


def b1_anstatt(t):
    return low(t) in {'anstatt', 'statt'} and any(word(x) == 'zu' and x.tag_ == 'PTKZU' for x in segment(t))


def to_infinitives(t):
    return izu(t) or low(t) == 'zu' and t.tag_ == 'PTKZU' and nxt(t) is not None and nxt(t).tag_ in INF_TAGS


def b1_infinitive_zu(doc):
    for t in doc:
        if not to_infinitives(t):
            continue
        seg = segment(t)
        names = [low(x) for x in seg if x.i < t.i]
        if {'um', 'ohne', 'statt', 'anstatt'} & set(names):
            continue
        sent = {low(x) for x in sentence(t) if abs(x.i - t.i) < 9}
        if sent & (forms('brauche brauchst braucht brauchen bleibt') | SEIN | HABEN) and not any(x.tag_ in {'ADJD', 'NN'} for x in sentence(t) if x.i < t.i and t.i - x.i < 9):
            continue
        yield t.i


BRAUCHEN = forms('brauche brauchst braucht brauchen brauchte brauchten bräuchte bräuchten gebraucht')


def b1_brauchen(t):
    return low(t) in BRAUCHEN and any(to_infinitives(x) or word(x) == 'zu' for x in sentence(t) if t.i - 8 < x.i < t.i + 10) \
        and bool({'nicht', 'nur', 'kein', 'keine', 'keinen', 'nichts', 'nie', 'kaum', 'erst'} & {low(x) for x in segment(t)}) and any(to_infinitives(x) for x in sentence(t))


def b1_relative_dessen(t):
    return low(t) in {'dessen', 'deren'} and t.tag_ in {'PRELAT', 'PRELS'} and verb_final(t)


def b1_relative_wo(t):
    w = low(t)
    p = prev(t)
    if w not in {'wo', 'was'} or p is None:
        return False
    if w == 'was':
        x = p if p.text != ',' else prev(p)
        return x is not None and (low(x) in {'alles', 'etwas', 'nichts', 'vieles', 'einiges', 'weniges'} or p.text == ',' and x.tag_ == 'NN' and x.text.endswith('es') and word(prev(x)) in {'das', 'etwas'}) and verb_final(t)
    return p.text == ',' and prev(p) is not None and prev(p).tag_ in {'NN', 'NE'} and verb_final(t) and not ASKING.search(prev(p).text)


def b1_da_wo(t):
    if t.tag_ not in {'PROAV', 'PWAV', 'KOUS', 'ADV'}:
        return False
    if not re.match(r'^(da|dar|wo|wor)(an|auf|aus|bei|durch|für|gegen|hinter|in|mit|nach|neben|über|um|unter|von|vor|zu|zwischen)$', low(t)):
        return False
    if low(t) in {'damit', 'darum'} and (t.tag_ == 'KOUS' or finite(nxt(t)) and low(t) == 'darum'):
        return False
    return not (low(t).startswith('wo') and prev(t) is not None and prev(t).text == ',' and sentence(t)[-1].text != '?' and not any(ASKING.search(x.text) for x in segment(prev(t, 2))))


def b1_reflexive_dative(t):
    w = low(t)
    if w not in {'mir', 'dir', 'sich'} or w == 'sich' and t.dep_ != 'da' or not reflexive(t) or after_preposition(t):
        return False
    seg = segment(t)
    for x in seg:
        if x.tag_ == 'KON':
            seg = [y for y in seg if (y.i > x.i if x.i < t.i else y.i < x.i)]
    return accusative_object(seg, t) and any(x.dep_ == 'oa' and x != t and x.head == t.head for x in seg) \
        and not {'fühlen', 'unterhalten', 'fühlt'} & {low(x) for x in seg} and not {'lässt', 'lassen', 'ließ'} & {low(x) for x in seg}


def b1_paired(doc):
    for s in sentences(doc):
        names = [low(t) for t in s]
        for first, second in (('entweder', 'oder'), ('weder', 'noch'), ('sowohl', 'als'), ('sowohl', 'wie'), ('nur', 'sondern')):
            if first in names and second in names[names.index(first) + 1:]:
                at = names.index(first)
                if first != 'nur' or word(prev(s[at])) == 'nicht':
                    yield s[at].i


def b1_je_desto(doc):
    for t in doc:
        w = low(t)
        if w == 'desto' or w == 'umso' and any(word(x) == 'je' for x in sentence(t)):
            yield t.i
        elif w == 'je' and nxt(t) is not None and (has(nxt(t), 'Degree', 'Cmp') or low(nxt(t)) == 'mehr') and not any(word(x) in {'desto', 'umso'} for x in sentence(t)):
            yield t.i


NOMINAL_PERSON = re.compile(r'^(Deutsche|Bekannte|Verwandte|Erwachsene|Jugendliche|Kranke|Arbeitslose|Angestellte|Fremde|Arme|Reiche|Tote|Verletzte|Blinde|Obdachlose|Freiwillige|Vorgesetzte|Verlobte|Selbstständige|Studierende|Reisende|Vorsitzende|Abgeordnete|Beschuldigte|Angeklagte|Gefangene|Behinderte|Anwesende|Einzelne|Gute|Neue|Schöne|Beste|Wichtigste|Ganze)(r|n|s|m)?$')


def b1_nominalised(t):
    if not t.text[:1].isupper():
        return False
    if nxt(t) is not None and nxt(t).tag_ in {'NN', 'NE'}:
        return False
    if NOMINAL_PERSON.match(t.text) and (determiner_before(t) is not None or word(prev(t)) in {'viele', 'alle', 'einige', 'zwei', 'drei'}):
        return True
    return t.text.endswith('es') and word(prev(t)) in {'etwas', 'nichts', 'viel', 'wenig', 'alles', 'was'}


WEAK = forms('herr kollege kunde junge mensch student patient nachbar polizist tourist präsident name löwe affe bär elefant hase neffe experte zeuge bote riese prinz fürst held bauer kamerad spezialist journalist praktikant assistent fotograf architekt psychologe biologe pädagoge soziologe franzose pole russe chinese grieche türke däne schwede buchstabe gedanke friede wille glaube herz demokrat automat planet soldat komponist pianist artist lieferant elektronikfachmann konsument produzent absolvent dozent referent agent interessent dirigent passant doktorand proband')


def b1_n_declension(t):
    w = low(t)
    stem = None
    for ending in ('ns', 'en', 'n'):
        if w.endswith(ending) and w[:-len(ending)] in WEAK:
            stem = w[:-len(ending)]
            break
    if stem is None or t.tag_ not in {'NN', 'NE'}:
        return False
    x = prev(t)
    while x is not None and x.tag_ == 'ADJA':
        x = prev(x)
    d = word(x)
    if d in {'dem', 'einem', 'einen', 'des', 'eines', 'keinen', 'keinem', 'jeden', 'jedem', 'diesem', 'meinem', 'meinen', 'seinem', 'seinen', 'ihrem', 'ihren'}:
        return True
    if d in {'den', 'diesen'}:
        return not has(x, 'Number', 'Plur')
    return stem == 'herr' and w == 'herrn'


def b1_genitive(t):
    if t.tag_ not in {'ART', 'PPOSAT', 'PDAT', 'PIAT'} or not has(t, 'Case', 'Gen') or after_preposition(t):
        return False
    n = noun_after(t, 4)
    if n is None:
        return False
    if low(t) in {'des', 'eines'} or re.search(r'es$', low(t)):
        return True
    return t.head.dep_ == 'ag' or n.dep_ == 'ag'


def genitive_phrase(t):
    n = noun_after(t, 4)
    if n is None:
        return False
    x = nxt(t)
    return low(x) in {'des', 'eines', 'der', 'einer', 'dieses', 'dieser'} or has(x, 'Case', 'Gen') or has(n, 'Case', 'Gen') or low(x).endswith(('er', 'es'))


def b1_genitive_prep(t):
    return low(t) in {'wegen', 'trotz', 'während'} and t.tag_ in {'APPR', 'APPO'} and genitive_phrase(t)


def b1_hin_her(t):
    w = low(t)
    seg = segment(t)
    before = {low(x) for x in seg if x.i < t.i}
    if w == 'rein' and nxt(t) is not None and nxt(t).tag_ in {'ADJD', 'ADJA', 'ADV'} or w == 'hinaus' and {'über', 'sich'} <= before:
        return False
    if w == 'her' and ({'ist', 'war'} & before or 'aus' in before) or w == 'hin' and 'vor' in before or w == 'heraus' and 'aus' in before or 'gesucht' in w:
        return False
    if re.search(r'(gefunden|finde[nt]?|zurichten|richten|wachsen|bricht|stellen|gestellt)$', w) or t.tag_ == 'PTKVZ' and re.match(r'(find|fand|wachs|wächs|brech|brich|stell)', low(t.head)) or w == 'hinaus' and word(prev(t)) == 'darüber':
        return False
    if re.match(r'^(rein|raus|rauf|runter|rüber)$', w) and t.tag_ in {'ADV', 'PTKVZ', 'APZR'}:
        return True
    if re.match(r'^(hinein|hinaus|hinauf|hinunter|hinüber|herein|heraus|herauf|herunter|herüber|dorthin|hierher|dahin|daher_)$', w):
        return True
    if w in {'hin', 'her'} and t.tag_ in {'PTKVZ', 'ADV'}:
        if word(prev(t)) == 'darüber' or re.match(r'(weis|wies|gewies)', low(t.head)) or word(nxt(t)) in {'zu', 'zur', 'zum'}:
            return False
        return word(prev(t)) not in {'hin', 'und'} and word(nxt(t)) != 'und'
    return t.pos_ in {'VERB', 'AUX'} and t.text.islower() and bool(re.match(r'^(rein|raus|rauf|runter|rüber|hinein|hinaus|hinauf|hinunter|herein|heraus|herauf|herunter|herüber|hinge|hergeko|her(ge|zu))', w)) and not w.startswith(('herstell', 'hergestell', 'heraus'+'forder', 'herausge'+'fordert'))


def b1_particles(t):
    w = low(t)
    p, n = prev(t), nxt(t)
    if w not in {'denn', 'doch', 'ja', 'mal', 'eigentlich'} or p is None or breaks(p) or p.is_space or t.tag_ not in {'ADV', 'PTKANT', 'ADJD'}:
        return False
    if w == 'mal':
        return low(p) not in {'noch', 'auch', 'das', 'erste', 'letzte', 'jedes', 'dieses', 'ein', 'zum', 'beim', 'nächste'} and p.tag_ != 'CARD'
    if w == 'denn':
        return sentence(t)[-1].text == '?'
    if w == 'eigentlich':
        return sentence(t)[-1].text in {'?', '!'}
    return True


def b1_lass_uns(t):
    w = low(t)
    if w not in {'lass', 'lasst', 'lassen'}:
        return False
    n = nxt(t)
    return word(n) == 'uns' or word(n) == 'sie' and word(nxt(t, 2)) == 'uns'


def b1_instructions(doc):
    for s in sentences(doc):
        core = [t for t in s if t.text not in PUNCT]
        if len(core) < 2 or s[-1].text == '?' or any(finite(t) or t.tag_ in FINITE_TAGS for t in s):
            continue
        t = core[-1]
        if any(x.dep_ == 'sb' or x.tag_ in {'KOUS', 'PRELS', 'PPER', 'PDS', 'PIS'} for x in s):
            continue
        if t.tag_ in {'VVINF', 'VVIZU'} and t.text.islower() and word(prev(t)) not in {'zu', 'und'} and word(prev(t)) != '':
            yield t.i


# ---------- B2 ----------

def b2_passive_impersonal(t):
    if low(t) not in {'wird', 'wurde', 'kann', 'muss', 'darf', 'soll', 'sollte', 'konnte', 'musste', 'durfte'} or not (passive(t) or modal_passive(t)):
        return False
    seg = segment(t)
    if any(x.dep_ in {'sb', 'ep'} and low(x) != 'es' for x in seg) or any(has(x, 'Case', 'Nom') and x.tag_ in {'NN', 'PPER', 'ART', 'PDS', 'PPOSAT', 'PIS', 'PIAT', 'PRELS', 'PWS'} for x in seg):
        return False
    if any(low(x) in {'was', 'wer', 'der', 'die', 'das'} and x.tag_ in {'PRELS', 'PWS', 'PDS'} for x in seg):
        return False
    first = seg[0]
    if not (first.tag_ in {'APPR', 'APPRART', 'ADV', 'ADJD', 'KOUS', 'PROAV'} or low(first) == 'es'):
        return False
    for x in seg:
        if x.tag_ in {'NN', 'NE', 'PIS'} and not has(x, 'Case', 'Dat') and not has(x, 'Case', 'Gen'):
            y = prev(x)
            while y is not None and y.tag_ in {'ADJA', 'ART', 'CARD', 'PPOSAT', 'PDAT', 'PIAT', 'ADV'}:
                y = prev(y)
            if y is None or y.tag_ not in {'APPR', 'APPRART'}:
                return False
    return not subjects(t) and not any(x.tag_ in {'NN', 'NE'} and x.dep_ in {'sb', 'pd'} for x in seg)


def b2_lassen_sich(t):
    if low(t) not in LASSEN or not infinitives(t):
        return False
    if word(nxt(t)) == 'sie' or {'ich', 'du', 'wir', 'ergehen'} & {low(x) for x in segment(t)}:
        return False
    names = [low(x) for x in segment(t)]
    if {'er', 'sie', 'sehen', 'warten', 'scheiden', 'eltern', 'kinder', 'menschen'} & set(names) or 'hinter' in names or word(prev(t)) == 'sich' and word(prev(t, 2)) == 'für' or 'für sich' in ' '.join(names):
        return False
    return any(word(x) == 'sich' for x in segment(t)) or word(prev(t)) and any(word(x) == 'sich' for x in sentence(t) if abs(x.i - t.i) < 6)


def b2_unreal_present(doc):
    for t in doc:
        if low(t) == 'wenn' and opens(t) and word(prev(t)) not in {'als'}:
            seg = segment(t)
            if any(low(x) in SEIN_K2 | HABEN_K2 | WUERDE | MODAL_K2 - {'möchte'} or x.tag_ == 'VVFIN' and re.match(r'^(gäbe|käme|ginge|wüsste|wüssten|bliebe|fände|ließe|stünde|bräuchte)', low(x)) for x in seg) and not any(is_participle(x) for x in seg):
                yield t.i


def konj2_past(t):
    return low(t) in SEIN_K2 | HABEN_K2 and bool(parts(t))


def wishes_past(t):
    if low(t) not in SEIN_K2 | HABEN_K2:
        return False
    seg = segment(t)
    names = [low(x) for x in seg]
    return bool({'doch', 'bloß', 'nur'} & set(names)) and (names[0] == 'wenn' or seg[0] == t) and sentence(t)[-1].text != '?'


def b2_unreal_past(t):
    return konj2_past(t) and not wishes_past(t) and not {'als'} & {low(x) for x in segment(t)}


def b2_unreal_modal(t):
    if low(t) not in HABEN_K2:
        return False
    return any(word(x) in MODAL_INF for x in verb_end(t))


def b2_wishes(t):
    return wishes_past(t)


def b2_als_ob(t):
    if low(t) != 'als':
        return False
    n = nxt(t)
    return word(n) in {'ob', 'wenn'} and any(low(x) in SEIN_K2 | HABEN_K2 | WUERDE | MODAL_K2 | SEIN_K1 for x in segment(t)) or word(prev(t)) == ',' and word(n) in SEIN_K2 | HABEN_K2 | WUERDE | SEIN_K1


def b2_indem(t):
    return low(t) == 'indem' or low(t) == 'dadurch' and any(word(x) in {'dass', 'daß'} for x in sentence(t) if x.i > t.i)


def b2_ohne(t):
    w = low(t)
    if w not in {'ohne', 'anstatt', 'statt'}:
        return False
    if word(nxt(t)) in {'dass', 'daß'}:
        return True
    return w == 'ohne' and any(to_infinitives(x) for x in segment(t) if x.i > t.i)


falls = subordinator('falls', 'sofern_')


def b2_verb_first(doc):
    for s in sentences(doc):
        core = [t for t in s if t.text not in PUNCT or t.text == ',']
        if not core or s[-1].text != '.':
            continue
        first = core[0]
        commas = [t for t in core if t.text == ',']
        if word(prev(first)) in {'"', '„', '“', '»'} or commas and word(nxt(commas[0])) in {'sagt', 'fragt', 'ruft', 'sagte', 'fragte', 'rief', 'meint'}:
            continue
        if not commas or not finite(first) or low(first) in {'fragt', 'sagt', 'ruft', 'fragte', 'sagte', 'rief', 'meint', 'antwortet'} or first.tag_ in {'VVIMP', 'VAIMP'} or word(nxt(first)) == 'sie' and first.text.endswith('en') and low(first) not in {'sollten'}:
            continue
        after = nxt(commas[0])
        if after is not None and (low(after) in {'so', 'dann'} or finite(after)):
            yield first.i


def b2_wer(doc):
    for s in sentences(doc):
        core = [t for t in s if t.text not in PUNCT]
        if not core or s[-1].text == '?':
            continue
        t = core[0]
        if low(t) in {'wer', 'wen', 'wem', 'was'} and verb_final(t) and any(x.text == ',' for x in s):
            yield t.i


def b2_was_sentence(t):
    p = prev(t)
    if low(t) != 'was' or word(p) != ',' or not verb_final(t) or sentence(t)[-1].text == '?':
        return False
    before = segment(prev(p))
    last = prev(p)
    if low(last) in {'alles', 'etwas', 'nichts', 'das', 'vieles', 'einiges'} or any(ASKING.search(x.text) for x in before):
        return False
    return len(before) > 2 and any(finite(x) or x.tag_ in PARTICIPLE_TAGS for x in before) and not {'alles', 'etwas', 'allem', 'das'} & {low(x) for x in before[-3:]} \
        and any(re.match(r'(bedeute|führ|zeig|erschwer|erleichter|freu|ärger|überrasch|verhinder|heiß|sorg|erklär|dazu|wiederum)', low(x)) for x in segment(t))


PARTICIPLE1 = re.compile(r'^(?!(abend|jugend|tugend|wochenend|dutzend|tausend|elend|während|dringend|spannend$))[a-zäöüß]{2,}(end|ernd|elnd)(e|en|er|es|em)$')


def b2_part1(t):
    w = low(t)
    return t.tag_ == 'ADJA' and bool(PARTICIPLE1.match(w)) and word(prev(t)) != 'zu' and not re.match(r'(folgend|entsprechend|verschieden|bedeutend|anwesend|vorwiegend|umfassend|zahlreich|weitgehend|spannend|anstrengend|aufregend|dringend|hervorragend|ausreichend|glühend_)', w) and not re.match(r'(send|spend|blend|fremd)', w)


def b2_part2(t):
    if t.tag_ != 'ADJA':
        return False
    stem = re.sub(r'(e|en|er|es|em)$', '', low(t))
    return bool(PARTICIPLE.match(stem)) and stem not in NOT_PARTICIPLE and not re.match(r'(gesamt|gewiss|bestimmt|verschieden|gemeinsam|besonder|berühmt|bekannt|beliebt|vergangen|eigen|erst|geehrt|verehrt|unter|über$|entfernt|ernsthaft|betriebsweit|[a-zäöüß]+haft$|bequem|modern|ver?traut|geradlinig|gelb)', stem) and not ORDINAL.match(low(t))


def b2_part_predicative(t):
    if t.tag_ not in {'ADJD', 'VVPP', 'ADV'} or t.dep_ != 'mo' or not t.text.islower():
        return False
    head = t.head
    if head.pos_ != 'VERB' or low(head) in AUX_ALL:
        return False
    w = low(t)
    if w in {'besten', 'vollkommen', 'wütend', 'vermehrt', 'zunehmend', 'erneut', 'verlegen', 'laufend', 'grundlegend', 'bestimmt', 'unbedingt', 'ausgesprochen', 'verstärkt', 'andauernd', 'fortwährend', 'eingehend', 'umgehend'} or w in NOT_PARTICIPLE - {'überrascht', 'begeistert'} or re.match(r'(dringend|entsprechend|während|abend|spannend|ausreichend|gelegentlich|weitgehend|überwiegend|vorwiegend|genügend|anschließend|tausend)', w):
        return False
    return bool(re.match(r'^[a-zäöü]{3,}(end|ernd|elnd)$', w)) or t.tag_ == 'ADJD' and bool(PARTICIPLE.match(w))


def b2_modal_perfect(t):
    if low(t) not in HABEN_PRES | HABEN_PAST:
        return False
    group = verb_end(t)
    if any(word(x) in {'gekonnt', 'gemusst', 'gedurft', 'gewollt', 'gesollt', 'gemocht'} for x in group):
        return True
    return any(word(x) in MODAL_INF and any(y != x and is_inf(y) for y in group) for x in group)


def b2_bare_infinitive(t):
    w = low(t)
    if t.pos_ not in {'VERB', 'AUX'} or not re.match(r'^(gehe|gehst|geht|gehen|ging|gingen|gegangen|sehe|siehst|sieht|sehen|sah|sahen|höre|hörst|hört|hören|hörte|hörten|fühle|fühlt|fühlen|fühlte|fühlten)$', w):
        return False
    if word(prev(t)) == 'gassi' or 'überlegen' in {low(x) for x in segment(t)} or any(low(x) in MODALS for x in sentence(t) if x.i > t.i and x.i - t.i < 5) or not finite(t) and any(low(x) in MODALS for x in segment(t)):
        return False
    inf = [x for x in infinitives(t) if x in segment(t)]
    return any(x.tag_ in {'VVINF', 'VVFIN'} and word(prev(x)) != 'zu' and low(x) not in MODAL_INF | {'werden', 'haben', 'sein', 'lassen'} and low(x).endswith('n') for x in inf)


def zu_construction(auxiliaries):
    def condition(t):
        if low(t) not in auxiliaries or t.tag_ not in {'VAFIN', 'VAINF'}:
            return False
        seg = segment(t)
        # 'es ist besser, ... zu tun' is an infinitive clause, not this passive substitute
        if word(prev(t)) == 'zu' or any(low(x) == 'besser' for x in seg):
            return False
        for x in seg:
            if not (low(x) == 'zu' and x.tag_ == 'PTKZU' and nxt(x) is not None and is_inf(nxt(x)) or izu(x)):
                continue
            verb = x if x.tag_ == 'VVIZU' else nxt(x)
            if low(verb) in {'tun', 'haben', 'sein', 'sagen', 'können', 'müssen'} or is_participle(prev(x) if x.tag_ != 'VVIZU' else x):
                continue
            noun = prev(x) if x.tag_ != 'VVIZU' else prev(x)
            if word(noun) in ABSTRACT | {'art', 'lust', 'bedürfnis', 'etwas', 'viel', 'nichts', 'zeit', 'lage'} or any(finite(y) for y in seg if min(t.i, x.i) < y.i < max(t.i, x.i)):
                continue
            if x.i > t.i and verb == seg[-1]:
                return True
            if x.i < t.i and t.i - verb.i == 1 and (seg[0].tag_ in {'KOUS', 'PRELS', 'PWS', 'PWAV', 'PTKNEG', 'PTKZU', 'ADJD'} or seg[0].tag_ == 'APPR' and seg[1].tag_ == 'PRELS'):
                return True
        return False
    return each(condition)


def futur2(t):
    if low(t) not in WERDEN_PRES:
        return False
    group = verb_end(t)
    return any(word(x) in {'haben', 'sein'} for x in group) and any(is_participle(x) for x in group)


def completion(t):
    return bool({'bis', 'morgen', 'nächste', 'nächsten', 'dann', 'bald'} & {low(x) for x in sentence(t)})


def b2_futur2(t):
    return futur2(t) and completion(t)


def c1_futur2(t):
    return futur2(t) and not completion(t)


FUNCTION_VERBS = [('entscheidung', 'triff|treff|traf|getroffen'), ('frage', 'stell|gestellt|komm|kam|steh'), ('verfügung', 'steh|stand|stell|gestellt'), ('betracht', 'zieh|zog|gezogen|komm|kam'), ('anspruch', 'nehm|nimm|nahm|genommen'), ('kenntnis', 'nehm|nimm|nahm|genommen|setz|gesetzt'), ('abschied', 'nehm|nimm|nahm|genommen'), ('einfluss', 'nehm|nimm|nahm|genommen|üb|ausge'), ('rücksicht', 'nehm|nimm|nahm|genommen'), ('teil_', 'nehm'), ('antrag', 'stell|gestellt'), ('kritik', 'üb|geübt'), ('maßnahme', 'ergreif|ergriff|treff|getroffen'), ('maßnahmen', 'ergreif|ergriff|treff|getroffen'), ('beitrag', 'leist|geleistet'), ('vortrag', 'halt|hält|gehalten|hielt'), ('rede', 'halt|hält|gehalten|hielt'), ('erfahrung', 'mach|gemacht|sammel|gesammelt'), ('erfahrungen', 'mach|gemacht|sammel|gesammelt'), ('bescheid', 'sag|gesagt|geb|gib|gab'), ('auftrag', 'erteil|geb|gab'), ('druck', 'üb|ausge|setz|gesetzt'), ('gespräch', 'führ|geführt|komm|kam'), ('verantwortung', 'übernehm|übernimm|übernahm|übernommen|trag|träg|trug|getragen'), ('frage_', 'x'), ('rolle', 'spiel|gespielt'), ('wert', 'leg|gelegt'), ('lage', 'sein|bin|ist|sind|war|versetz'), ('aussicht', 'stell|gestellt|steh'), ('ordnung', 'bring|brach|gebracht'), ('schutz', 'nehm|nimm|nahm|genommen'), ('angriff', 'nehm|nimm|nahm|genommen'), ('protokoll', 'geb|gab'), ('folge', 'leist|geleistet'), ('hilfe', 'leist|geleistet'), ('abrede', 'stell'), ('erwägung', 'zieh|zog|gezogen'), ('vorschlag', 'mach|gemacht|unterbreit'), ('versuch', 'unternehm|unternimm|unternahm|unternommen'), ('schluss', 'zieh|zog|gezogen|komm|kam'), ('ergebnis', 'komm|kam|gekommen|gelang'), ('verbindung', 'setz|gesetzt|steh|stand')]
ASPECT_VERBS = [('gang', 'komm|kam|gekommen|bring|brach|gebracht|setz|gesetzt|sein|ist'), ('bewegung', 'setz|gesetzt|komm|kam|gerat|geriet|sein|ist|bleib'), ('kraft', 'tret|tritt|trat|getreten|setz|gesetzt|bleib'), ('erfüllung', 'geh|ging|gegangen'), ('vergessenheit', 'gerat|gerät|geriet|geraten'), ('wut', 'gerat|gerät|geriet|geraten|bring'), ('panik', 'gerat|gerät|geriet|geraten'), ('verlegenheit', 'gerat|gerät|geriet|bring'), ('schwierigkeiten', 'gerat|gerät|geriet|geraten|komm|kam|bring'), ('ausdruck', 'komm|kam|gekommen|bring|brach|gebracht'), ('anwendung', 'komm|kam|gekommen|find|fand|bring'), ('abschluss', 'komm|kam|bring|brach|gebracht|find|fand'), ('einsatz', 'komm|kam|gekommen|bring|brach'), ('sprache', 'komm|kam|gekommen|bring|brach|gebracht'), ('entscheidung', 'komm|kam'), ('kenntnis', 'gelang'), ('berücksichtigung', 'find|fand'), ('beachtung', 'find|fand'), ('zustimmung', 'find|fand|stoß|stieß'), ('kritik', 'stoß|stößt|stieß|gestoßen'), ('widerstand', 'stoß|stößt|stieß'), ('vollzug', 'setz'), ('verruf', 'gerat|gerät|geriet|komm|kam'), ('mode', 'komm|kam|gekommen'), ('brand', 'gerat|gerät|geriet|steck|setz'), ('erstaunen', 'versetz|setz'), ('zweifel', 'zieh|zog|gezogen|steh'), ('debatte', 'steh|stand'), ('diskussion', 'steh|stand'), ('gefahr', 'gerat|gerät|geriet|geraten|schweb')]


def function_verbs(table):
    def run(doc):
        compiled = {noun: re.compile(r'^(an|ein|auf|aus|zu)?(' + verbs + r')') for noun, verbs in table}
        for t in doc:
            expression = compiled.get(low(t))
            if expression is None or t.tag_ != 'NN':
                continue
            if table is ASPECT_VERBS and not {word(prev(t)), word(prev(t, 2))} & {'in', 'ins', 'im', 'zu', 'zum', 'zur', 'außer'}:
                continue
            if any(x != t and expression.match(low(x)) and (x.pos_ in {'VERB', 'AUX'}) for x in sentence(t) if abs(x.i - t.i) < 8):
                yield t.i
    return run


def b2_correlate(doc):
    for t in doc:
        if not re.match(r'^dar?(an|auf|aus|bei|für|gegen|in|mit|nach|über|um|unter|von|vor|zu)$', low(t)) or t.tag_ not in {'PROAV', 'ADV'}:
            continue
        for x in doc[t.i + 1:t.i + 9]:
            if x.text == ',':
                rest = segment(nxt(x)) if nxt(x) is not None else []
                if rest and (low(rest[0]) in {'dass', 'daß'} or any(to_infinitives(y) for y in rest) and low(rest[0]) not in {'um', 'ohne'}):
                    yield t.i
                break
            if x.text in PUNCT:
                break


NOUN_ADJ_PREP = {'interesse': 'an für', 'hoffnung': 'auf', 'angst': 'vor um', 'stolz': 'auf', 'lust': 'auf', 'freude': 'an über auf', 'wunsch': 'nach', 'liebe': 'zu', 'bitte': 'um', 'antwort': 'auf', 'recht': 'auf', 'bedarf': 'an', 'mangel': 'an', 'zweifel': 'an', 'einfluss': 'auf', 'nachfrage': 'nach', 'suche': 'nach', 'sorge': 'um', 'ärger': 'über', 'respekt': 'vor', 'vertrauen': 'in zu', 'beziehung': 'zu', 'kritik': 'an', 'teilnahme': 'an', 'frage': 'nach', 'verzicht': 'auf', 'anspruch': 'auf', 'vorteil': 'gegenüber', 'bereitschaft': 'zu', 'fähigkeit': 'zu', 'möglichkeit': 'zu',
                 'stolze': 'auf', 'zufrieden': 'mit', 'interessiert': 'an', 'abhängig': 'von', 'bekannt': 'für', 'beliebt': 'bei', 'böse': 'auf', 'dankbar': 'für', 'eifersüchtig': 'auf', 'einverstanden': 'mit', 'fähig': 'zu', 'froh': 'über', 'glücklich': 'über mit', 'neugierig': 'auf', 'reich': 'an', 'arm': 'an', 'verantwortlich': 'für', 'verheiratet': 'mit', 'verliebt': 'in', 'wütend': 'auf über', 'überzeugt': 'von', 'begeistert': 'von', 'traurig': 'über', 'nett': 'zu', 'typisch': 'für', 'geeignet': 'für', 'gespannt': 'auf', 'sicher_': 'vor', 'bereit': 'zu', 'enttäuscht': 'von über'}


def b2_noun_adj_prep(doc):
    for t in doc:
        preps = NOUN_ADJ_PREP.get(low(t))
        if preps is None or t.tag_ not in {'NN', 'ADJD', 'ADJA', 'VVPP'}:
            continue
        for x in segment(t):
            w = re.sub(r'^(dar|da|wor|wo)', '', low(x)) if x.tag_ in {'PROAV', 'PWAV'} else PREP_BASE.get(low(x), low(x))
            if x.tag_ in {'APPR', 'APPRART', 'PROAV', 'PWAV'} and w in preps.split() and (x.i == t.i + 1 or x.head == t or t.tag_ != 'NN' and abs(x.i - t.i) < 6):
                yield t.i
                break


NOMINALISATION = re.compile(r'(ung|tion|heit|keit|nis|schaft)(en)?$|^(Beginn|Ende|Ankunft|Abreise|Verlust|Anstieg|Rückgang|Bau|Tod|Besuch|Streik|Unfall|Ausfall|Wegfall|Einsatz|Verzicht|Mangel|Wunsch|Angst|Druck|Erfolg|Regen|Stau|Sturm|Krankheit|Wahl|Kauf|Verkauf|Abschluss|Umzug|Anruf|Antrag|Protest|Wandel|Zunahme|Abnahme|Einnahme|Aufnahme|Teilnahme|Übernahme)s?$')


def nominal(preps):
    def condition(t):
        if low(t) not in preps or t.tag_ not in {'APPR', 'APPRART', 'APPO'}:
            return False
        n = noun_after(t, 4)
        # causal 'vor' takes a bare noun of feeling or state; 'vor dem ...' is temporal or governed by a verb
        if low(t) == 'vor':
            bare = nxt(t)
            if bare is not None and low(bare) in EMOTION and t.tag_ == 'APPR':
                return True
            return False
        if word(nxt(t)) == 'allem' or any(re.match(r'(gekennzeichnet|geprägt)', low(x)) for x in segment(t)) or n is not None and n.text.endswith('Zeugnis'):
            return False
        # 'bei' with an event or institution noun names a place or occasion, not a condensed clause
        if low(t) in {'bei', 'beim'} and n is not None and re.search(r'(sprechung|meldung|veranstaltung|ausstellung|sitzung|ernährung|aktion|stiftung|rezeption|schaft)(en|ten)?$', n.text, re.I):
            return False
        # 'nach Einschätzung' means 'according to', and 'suchen nach', 'Wunsch nach' govern the preposition
        if low(t) == 'nach' and (n is not None and re.match(r'(einschätzung|auffassung|meinung|ansicht|angaben|definition|schätzung|aussage)', low(n)) or any(re.search(r'(such|frag|wunsch|sehn|streb|erkundig)', low(x)) for x in segment(t))):
            return False
        if any(re.match(r'(ersetz|schütz|warn)', low(x)) for x in segment(t)):
            return False
        if word(prev(t)) in {'je', 'angst'} or any(re.match(r'(angst|fürcht)', low(x)) for x in segment(t)) or n is not None and re.search(r'(leitung|verordnung|gesellschaft|versicherung|Firma|Verwaltung|Regierung|Organisation)$', n.text, re.I):
            return False
        return n is not None and bool(NOMINALISATION.search(n.text)) and not re.search(r'(Zeitung|Wohnung|Kleidung|Rechnung|Heizung|Umgebung|Abteilung|Richtung|Wirtschaft|Gesellschaft|Mannschaft|Nachbarschaft|Landschaft|Gesundheit|Vergangenheit)(en)?$', n.text)
    return each(condition)


EMOTION = forms('angst freude wut kälte schreck furcht scham aufregung ärger zorn glück neugier mitleid liebe hass eifersucht neid verzweiflung erschöpfung müdigkeit hunger durst schmerz schmerzen stolz rührung entsetzen überraschung langeweile begeisterung dankbarkeit höflichkeit gewohnheit interesse überzeugung trotz verlegenheit erstaunen hitze nervosität erleichterung enttäuschung vorsicht bosheit unwissenheit versehen')


def b2_vor_aus(t):
    n = nxt(t)
    return low(t) in {'vor', 'aus'} and n is not None and low(n) in EMOTION


def b2_einerseits(t):
    return low(t) in {'einerseits', 'andererseits', 'andrerseits'} or low(t) == 'teils'


def b2_connectives(t):
    # 'sonst' connects only at the head of its clause; elsewhere it means 'else' or 'usually'
    if low(t) == 'sonst' and not ((prev(t) is None or breaks(prev(t)) or prev(t).is_space) and nxt(t) is not None and finite(nxt(t))):
        return False
    return low(t) in {'allerdings', 'jedoch', 'nämlich', 'sonst', 'also'} and t.tag_ in {'ADV', 'KON'} and (low(t) != 'also' or not (prev(t) is None or breaks(prev(t)) or prev(t).is_space))


def b2_es_placeholder(doc):
    for s in sentences(doc):
        core = [t for t in s if t.text not in PUNCT]
        if len(core) < 3 or low(core[0]) != 'es' or not finite(core[1]) or low(core[1]) in {'gibt', 'gab', 'geht', 'ging', 'handelt', 'scheint'} | SEIN:
            continue
        if any(low(x) in {'sich', 'gewesen'} for x in segment(core[0])):
            continue
        verb = core[1]
        seg = segment(core[0])
        subject = [x for x in seg[2:] if x.tag_ in {'NN', 'NE'} and x.dep_ == 'sb' or x.tag_ == 'NN' and has(x, 'Case', 'Nom') and x.dep_ in {'sb', 'pd'} and low(verb) not in SEIN | WERDEN]
        if subject or core[0].dep_ == 'ph' and subject:
            yield core[0].i


def b2_particles(t):
    w = low(t)
    p = prev(t)
    if p is None or breaks(p) or p.is_space or t.tag_ not in {'ADV', 'ADJD'}:
        return False
    if w == 'ruhig':
        return bool({'kann', 'kannst', 'können', 'könnt', 'darfst', 'dürfen', 'sie'} & {low(x) for x in segment(t)}) and t.tag_ == 'ADJD'
    if w == 'etwa':
        return sentence(t)[-1].text == '?'
    if w == 'eben':
        return low(p) not in {'gerade', 'so', 'mal'}
    if w == 'überhaupt' and word(nxt(t)) in {'nicht', 'nichts', 'kein', 'keine', 'keinen', 'nur', 'erst', 'kaum'} or w == 'eben' and low(p) == 'mal':
        return False
    return w in {'überhaupt', 'wohl'} and low(p) not in {'sich', 'mich', 'sehr', 'ebenso', 'sowohl'} and not any(low(x).startswith(('fühl', 'gefühlt')) for x in segment(t))


# ---------- C1 ----------

def konj1(t):
    w = low(t)
    if w in SEIN_K1:
        return t.tag_ in {'VAFIN', 'VVFIN', 'VAIMP', 'VAINF'} and not (prev(t) is None or breaks(prev(t)) and w == 'sei')
    if t.tag_ not in FINITE_TAGS or not t.text.islower():
        return False
    singular = [c for c in subjects(t) if c.tag_ in {'NN', 'NE'} and has(c, 'Number', 'Sing') or low(c) in {'er', 'es', 'man'}]
    if 'ich' in {low(x) for x in sentence(t) if abs(x.i - t.i) < 8} or re.match(r'(ließ|gäb|käm|ging|fänd|wüsst|blieb|stünd|hielt|nähm|hätt|wär|würd|möcht)', w):
        return False
    third = bool(singular) or word(prev(t)) in {'er', 'es', 'man'} or word(nxt(t)) in {'er', 'es', 'man'}
    if not third:
        return False
    if w in {'habe', 'werde', 'könne', 'müsse', 'solle', 'dürfe', 'wolle', 'möge', 'wisse'}:
        return True
    return t.tag_ == 'VVFIN' and w.endswith('e') and not re.search(r'(te|de_)$', w) and not preterite(t) and w not in {'möchte', 'würde', 'hätte', 'wäre'}


def c1_modals_reported(t):
    w = low(t)
    if w in {'könne', 'müsse', 'solle', 'dürfe', 'wolle'}:
        return konj1(t)
    return w in {'können', 'müssen', 'sollen', 'dürfen'} and t.tag_ == 'VMFIN' and has(t, 'Mood', 'Sub')


def perfect_infinitive_group(t):
    group = verb_end(t)
    return any(word(x) in {'haben', 'sein'} for x in group) and any(is_participle(x) for x in group)


def c1_modals_claim(t):
    return low(t) in WOLLEN | SOLLEN | {'wollte', 'wollten', 'sollte', 'sollten'} and perfect_infinitive_group(t) and low(t) not in SOLLTE


def c1_modals_inference(t):
    w = low(t)
    modal = w in KOENNEN | MUESSEN | MAG | forms('könnte könnten müsste müssten dürfte dürften')
    if not modal:
        return False
    if 'entweder' in {low(x) for x in segment(t)} or any(to_infinitives(x) for x in sentence(t) if x.i > t.i) or 'zweitens' in {low(x) for x in segment(t)}:
        return False
    if perfect_infinitive_group(t):
        inner = [low(x) for x in verb_end(t)]
        return 'haben' in inner or any(MOTION.match(x) for x in inner)
    group = [low(x) for x in verb_end(t)]
    if 'sein' not in group or any(is_participle(x) for x in verb_end(t)):
        return False
    names = {low(x) for x in segment(t)}
    if {'man', 'ich', 'du', 'nicht'} & names:
        return False
    return w == 'mag' or w.startswith('dürfte') or any(low(x) in {'das', 'es', 'dies', 'wer'} and x.tag_ in {'PDS', 'PPER', 'PWS'} and x.dep_ == 'sb' for x in segment(t))


def c1_sein_zu(doc):
    return zu_construction(SEIN)(doc)


def c1_gerundive(t):
    return t.tag_ == 'ADJA' and (word(prev(t)) == 'zu' and bool(PARTICIPLE1.match(low(t))) or bool(re.match(r'^[a-zäöü]+zu[a-zäöü]+(end|ernd)(e|en|er|es|em)$', low(t))))


def c1_passive_infinitive(t):
    if low(t) != 'zu' or t.tag_ != 'PTKZU':
        return False
    n = word(nxt(t))
    p = prev(t)
    if n == 'werden':
        return is_participle(p)
    return n == 'sein' and word(p) == 'worden'


def c1_passive_past_modal(t):
    if low(t) not in HABEN_K2:
        return False
    group = [low(x) for x in verb_end(t)]
    return 'werden' in group and bool(set(group) & MODAL_INF)


def c1_perfect_infinitive(t):
    if low(t) != 'zu' or t.tag_ != 'PTKZU' or word(nxt(t)) not in {'haben', 'sein'}:
        return False
    return is_participle(prev(t)) and word(prev(t)) != 'worden'


def c1_zu_als_dass(doc):
    for t in doc:
        if low(t) == 'als' and word(nxt(t)) in {'dass', 'daß'}:
            yield t.i
        if low(t) == 'zu' and t.tag_ == 'PTKA' and any(word(x) == 'um' and x.tag_ == 'KOUI' for x in sentence(t) if x.i > t.i):
            yield t.i


c1_es_sei_denn = pattern(r'\bes sei denn\b|\bim Falle?,? dass\b')


def c1_time(doc):
    for i in subordinator('ehe', 'sobald', 'solange')(doc):
        yield i
    for t in doc:
        if low(t) == 'gleich' and word(nxt(t)) == 'nachdem':
            yield t.i


def c1_double_infinitive(t):
    if low(t) not in HABEN | WERDEN_PRES or not verb_final_segment(t):
        return False
    one, two = nxt(t), nxt(t, 2)
    if one is not None and is_inf(one) and two is not None and word(two) in MODAL_INF | {'lassen'}:
        return True
    return two is not None and word(two) in {'haben', 'werden'} and is_inf(one) and word(nxt(t, 3)) in MODAL_INF


def verb_final_segment(t):
    return any(x.tag_ in {'KOUS', 'PRELS', 'PWAV', 'PWS', 'PRELAT'} for x in segment(t) if x.i < t.i)


def c1_concession(doc):
    for s in sentences(doc):
        if s[-1].text == '?':
            continue
        for i, t in enumerate(s):
            start = not [x for x in s[:i] if x.text not in PUNCT] or s[i - 1].text == ',' and low(t) in {'mag', 'mögen', 'sei', 'ist', 'war', 'so'}
            if start and finite(t) and (low(t) in {'mag', 'mögen', 'sei', 'ist', 'war', 'hat', 'kann'} or t.tag_ in FINITE_TAGS):
                seg = segment(t)
                if 'auch' in [low(x) for x in seg[1:]] and len(seg) > 2 and t.tag_ not in {'VVIMP'} and (low(t) in {'mag', 'mögen'} or any(x.text == ',' for x in s[i:])) and i == 0:
                    yield t.i


def c1_womit(t):
    p = prev(t)
    if low(t) not in {'womit', 'wobei', 'worauf', 'wodurch', 'wofür', 'wonach', 'woraufhin', 'wovon', 'weshalb', 'weswegen'} or word(p) != ',' or sentence(t)[-1].text == '?':
        return False
    before = segment(prev(p))
    return not any(ASKING.search(x.text) for x in before) and prev(p).tag_ not in {'NN'} or low(t) in {'wobei', 'woraufhin'}


c1_phrase = nominal(forms('aufgrund infolge trotz nach vor bei während wegen mangels zwecks'))
c1_formal_prep = each(lambda t: low(t) in {'angesichts', 'anhand', 'anlässlich', 'seitens', 'innerhalb', 'bezüglich'} and t.tag_ in {'APPR', 'APPRART'})
c1_derjenige = each(lambda t: bool(re.match(r'^(der|die|das|den|dem|des)jenige[nrs]?$', low(t))))
b1_derselbe = each(lambda t: bool(re.match(r'^(der|die|das|den|dem|des)selbe[nrs]?$', low(t))) or word(prev(t)) in {'am', 'im', 'zum', 'vom', 'beim'} and bool(re.match(r'^selben?$', low(t))))


def c1_es_correlate(doc):
    for t in doc:
        if low(t) != 'es' or t.tag_ != 'PPER':
            continue
        for x in doc[t.i + 1:t.i + 12]:
            if x.text == ',':
                n = nxt(x)
                if n is None:
                    break
                rest = segment(n)
                follows = bool(rest) and (low(rest[0]) in {'dass', 'daß', 'ob', 'wenn', 'wie', 'zu'} or any(to_infinitives(y) for y in rest) and low(rest[0]) not in {'um', 'ohne'})
                main = segment(t)
                if follows and (low(rest[0]) != 'wenn' or any(y.tag_ == 'ADJD' for y in main)):
                    yield t.i
                break
            if x.text in PUNCT:
                break


ABSTRACT = forms('angst frage tatsache gefahr gefühl hoffnung meinung idee eindruck gedanke vorwurf befürchtung sorge behauptung annahme überzeugung nachricht versuch wunsch möglichkeit problem verdacht ansicht erkenntnis vorstellung these argument feststellung zweifel umstand risiko hinweis beweis aussicht vermutung forderung vorschlag regel einsicht bewusstsein grund')


def c1_noun_clause(doc):
    for t in doc:
        if low(t) not in ABSTRACT or t.tag_ != 'NN':
            continue
        comma = nxt(t)
        if comma is None or comma.text != ',':
            continue
        n = nxt(comma)
        if n is not None and (low(n) in {'dass', 'daß', 'ob'} or low(n) in W_WORDS - {'was', 'welche', 'welcher', 'welches', 'welchen', 'wo', 'wer', 'wen', 'wem'}):
            yield t.i


def c1_apposition(t):
    if t.dep_ != 'app' or t.tag_ not in {'NN'}:
        return False
    head = t.head
    left = t.left_edge
    words = {low(x) for x in segment(t)}
    if not any(finite(x) for x in sentence(t)) or 'darunter' in words or 'anderem' in words or low(t) in {'herr', 'frau'} or word(left) in {'herr', 'frau'} or word(head) in {'herr', 'frau'}:
        return False
    if word(left) in {'ihr', 'du', 'nicht'} or word(prev(left, 2)) in {'hi', 'hallo', 'danke'} or word(prev(left, 3)) in {'hi', 'hallo'} or sum(c.dep_ in {'app', 'cj'} for c in head.children) > 1 or head.dep_ in {'app', 'cj'}:
        return False
    after = t.right_edge
    # 'die Fotos, die Oma aussucht' is a relative clause, and 'sogar', 'auch' and the like add a member to a list
    if nxt(after) is not None and finite(nxt(after)) or any(finite(x) for x in t.subtree if x.i < t.i) or words & {'sogar', 'auch', 'selbst', 'dann'}:
        return False
    # three members of a list
    if word(nxt(after)) == 'und' and nxt(after, 2) is not None and nxt(after, 2).tag_ == 'PPOSAT' or word(nxt(after)) in {',', 'und'} and nxt(after, 2) is not None and nxt(after, 2).tag_ == 'ART' and head.tag_ == 'NN' and word(head.left_edge) in {'der', 'die', 'das', 'den'}:
        return False
    return head.i < t.i and word(prev(left)) == ',' and head.tag_ in {'NN', 'NE'}


def c1_double_negation(t):
    n = nxt(t)
    if low(t) == 'nicht':
        return n is not None and (n.tag_ in {'ADJD', 'ADJA'} and low(n).startswith('un') and not re.match(r'(unter|und|unser|uni)', low(n)) or low(n) == 'ohne')
    return low(t) in {'kein', 'keine', 'keinen'} and n is not None and n.tag_ == 'ADJA' and low(n).startswith('un') and not low(n).startswith('unter')


c1_connectives = words('folglich infolgedessen somit stattdessen hingegen andernfalls demzufolge demnach')


def c1_clusters(doc):
    for t in doc:
        w, n = low(t), word(nxt(t))
        if w == 'halt' and t.tag_ == 'ADV' and prev(t) is not None and not breaks(prev(t)):
            yield t.i
        elif t.tag_ != 'KON' and (w, n) in {('doch', 'wohl'), ('doch', 'nur'), ('eben', 'schon'), ('doch', 'mal'), ('ja', 'wohl'), ('doch', 'einfach'), ('nun', 'mal'), ('halt', 'auch'), ('eben', 'auch'), ('denn', 'nur'), ('ja', 'doch'), ('denn', 'eigentlich'), ('ja', 'nun'), ('doch', 'gleich'), ('aber', 'auch_')}:
            yield t.i


# ---------- C2 ----------

def c2_sustained(doc):
    parts_ = list(sentences(doc))
    reported = [any(konj1(t) for t in s) for s in parts_]
    for i in range(2, len(parts_)):
        if reported[i] and reported[i - 1] and reported[i - 2]:
            yield next(t.i for t in parts_[i] if konj1(t))


SAYING = re.compile(r'^(bat|bittet|baten|gebeten|forderte|fordert|verlangt|verlangte|riet|rät|befahl|sagte|sagt|rief|meinte|drängte|ermahnte|schrieb)', re.I)


def c2_reported_requests(t):
    w = low(t)
    if w not in {'solle', 'möge', 'mögen', 'solle', 'sollten', 'sollen'} or w not in {'möge', 'solle'} and not has(t, 'Mood', 'Sub'):
        return False
    if t.tag_ != 'VMFIN' and w not in {'möge', 'solle'}:
        return False
    return any(SAYING.match(x.text) for x in sentence(t))


def c2_nominalised(t):
    if t.tag_ != 'NN' or not re.search(r'ung(en)?$', t.text) or re.search(r'(Ahnung|Belastung|Belasung|Sammlung|Vereinigung|Versammlung|Verzögerung|Bedingung|Ausstattung|Bedeutung|Richtung|Einrichtung|Zeitung|Wohnung|Kleidung|Rechnung|Heizung|Umgebung|Abteilung|Richtung|Regierung|Bevölkerung|Verwaltung|Organisation|Station|Portion)(en)?$', t.text, re.I):
        return False
    n = nxt(t)
    if word(nxt(t, 2))[:1].isdigit():
        return False
    return n is not None and (low(n) in {'des', 'eines', 'der', 'einer', 'dieser', 'dieses', 'seiner', 'ihrer'} and has(n, 'Case', 'Gen') or low(n) == 'von')


def c2_extended(t):
    """A participle between article and noun with its own complements."""
    if not (b2_part1(t) or b2_part2(t)):
        return False
    kids = [c for c in t.children if c.i < t.i and c.tag_ in {'APPR', 'APPRART', 'NN', 'NE', 'PRF', 'KOKOM', 'PPER', 'PROAV'}]
    if not kids:
        return False
    start = min(c.left_edge.i for c in kids)
    return any(c.i < start and c.tag_ in DETERMINERS for c in t.head.children)


def c2_participle_clauses(doc):
    for s in sentences(doc):
        chunks, chunk = [], []
        for t in s:
            if t.text in PUNCT:
                if chunk:
                    chunks.append((chunk, t.text))
                chunk = []
            else:
                chunk.append(t)
        if chunk:
            chunks.append((chunk, ''))
        if len(chunks) < 2:
            continue
        for i, (chunk, mark) in enumerate(chunks):
            if any(low(x) in {'wie', 'deren', 'dessen'} for x in chunk) or any(low(x) in AUX_ALL for x in s if x.i < chunk[0].i):
                continue
            if len(chunk) < 2 or any(finite(x) or x.tag_ in FINITE_TAGS or x.tag_ in {'KOUS', 'KOUI', 'PRELS', 'PTKZU'} or x.tag_ == 'KON' and x == chunk[0] for x in chunk):
                continue
            if not (mark == ',' or i and chunks[i - 1][1] == ','):
                continue
            last, first = chunk[-1], chunk[0]
            # 'bewirkt, dass' is a finite verb, not a participle
            if re.match(r'^(be|er|ver|ent|emp|zer)[a-zäöü]+t$', low(last)) and i + 1 < len(chunks) and low(chunks[i + 1][0][0]) == 'dass':
                continue
            if any(x.tag_ in {'PPER', 'PIS'} or x.dep_ == 'sb' or low(x) in {'bestimmt', 'genannt', 'lange', 'uhr'} for x in chunk) or i and low(chunks[i - 1][0][-1]) in {'nein', 'ja'}:
                continue
            if re.match(r'^[a-zäöü]{3,}(end|ernd|elnd)$', low(last)) and last.tag_ in {'ADJD', 'VVPP'} or any(x.tag_ in {'VVPP'} for x in (first, last)) and any(x.tag_ in {'APPR', 'APPRART', 'ADV', 'NN'} for x in chunk):
                # not the second half of a coordinated perfect
                if not any(x.tag_ == 'KON' for x in chunk) and low(chunks[i - 1][0][-1]) not in PARTICIPLE_TAGS:
                    yield last.i


c2_wohingegen = words('wohingegen obschon wenngleich obgleich gleichwohl')
c2_sofern = pattern(r'\bsofern\b|\bfür den Fall, dass\b|\bgesetzt den Fall\b|\bvorausgesetzt\b')
c2_restrictive = pattern(r'\baußer,? dass\b|\bnur,? dass\b|\binsofern,? als\b|\bsoweit\b(?! (wie|sein))')


def c2_zumal(doc):
    for t in doc:
        if low(t) == 'zumal':
            yield t.i
        if low(t) == 'umso' and any(word(x) in {'als', 'da', 'weil'} and x.tag_ in {'KOUS', 'KOKOM'} for x in sentence(t) if x.i > t.i):
            yield t.i


def c2_nested(doc):
    openers = {'KOUS', 'PRELS', 'PRELAT', 'KOUI'}
    for s in sentences(doc):
        clauses = {t.head.i: t for t in s if t.tag_ in openers}
        for head, t in clauses.items():
            chain, node = {low(t)}, doc[head]
            while node.head != node:
                node = node.head
                if node.i in clauses:
                    chain.add(low(clauses[node.i]))
            if len(chain) >= 3:
                yield t.i


GENITIVE_VERBS = re.compile(r'^(gedenk|gedacht|bedarf|bedürf|bedurf|bezichtig|beschuldig|enthalten_|entledig|bemächtig|erfreu|rühm|schäm_|würdig|harr|annehm|angenommen_|überführ|verdächtig|entsinn|besinn)')


def c2_genitive_objects(doc):
    for t in doc:
        if t.dep_ == 'og' and t.tag_ in {'NN', 'ART', 'PPER', 'PDS', 'PPOSAT'} and (t.tag_ != 'NN' or has(t, 'Case', 'Gen')):
            yield t.i
        elif t.pos_ == 'VERB' and GENITIVE_VERBS.match(low(t)) and any(x.tag_ in {'ART', 'PPOSAT', 'PDAT'} and has(x, 'Case', 'Gen') and x.head.dep_ != 'ag' for x in segment(t)) and not any(x.dep_ == 'og' for x in t.children):
            yield t.i


def c2_dessen(t):
    return low(t) in {'dessen', 'deren'} and t.tag_ in {'PDAT', 'PDS', 'PPOSAT'} and not verb_final(t) and nxt(t) is not None and nxt(t).tag_ in {'NN', 'ADJA'}


c2_formal_prep = each(lambda t: low(t) in {'kraft', 'eingedenk', 'ungeachtet', 'zufolge', 'zuliebe', 'halber', 'willen', 'unbeschadet', 'vermöge'} and (t.tag_ in {'APPR', 'APPO', 'APZR'} or low(t) in {'eingedenk', 'ungeachtet', 'zufolge', 'zuliebe'}))


def c2_aspect(doc):
    for t in doc:
        w = low(t)
        if t.text == 'dabei' and any(word(x) == 'zu' and x.tag_ == 'PTKZU' or izu(x) for x in doc[t.i + 1:t.i + 12]) and any(word(x) in SEIN for x in segment(t)):
            yield t.i
        if w in {'pflegt', 'pflegte', 'pflegen', 'pflegten'} and word(prev(t)) != 'zu' and any(to_infinitives(x) for x in sentence(t) if x.i > t.i):
            yield t.i
        if t.pos_ in {'VERB', 'AUX'} and re.match(r'^weiter(zu)?[a-zäöü]+en$', w) and w not in {'weiterzugeben', 'weiterbilden', 'weiterzubilden', 'weiterleiten', 'weiterempfehlen', 'weitergeben', 'weiterreichen', 'weiterzureichen', 'weiterzuleiten', 'weitergegangen', 'weiterentwickeln'} and has(t, 'VerbForm', 'Inf'):
            yield t.i


c2_directive = pattern(r'\bman (nehme|gebe|lasse|füge|stelle|rühre|schneide|beachte|bedenke|sehe|vergleiche|setze|lege|gieße|denke)\b')


def c2_blunt(doc):
    for s in sentences(doc):
        core = [t for t in s if t.text not in PUNCT]
        if s[-1].text == '!' and 0 < len(core) <= 3 and is_participle(doc[core[-1].i]) | bool(re.match(r'^(auf|an|ab|aus|ein|still|zurück|los)?ge[a-zäöü]+(t|en)$', low(core[-1]))) and not any(t.tag_ in FINITE_TAGS for t in core):
            yield core[-1].i


def c2_requests(doc):
    for t in doc:
        w = low(t)
        if w == 'man' and {'könnte', 'müsste', 'sollte', 'dürfte'} & {low(x) for x in segment(t)} and 'mal' in {low(x) for x in segment(t)}:
            yield t.i
        if w == 'wenn' and {'sie', 'du', 'ihr'} & {low(x) for x in segment(t)} and {'würden', 'würdest', 'könnten', 'könntest', 'wären'} & {low(x) for x in segment(t)} and word(nxt(t)) in {'sie', 'du', 'ihr'}:
            yield t.i


def c2_bleibt(t):
    w = low(t)
    if w not in {'bleibt', 'bleiben', 'blieb', 'gibt', 'gab'}:
        return False
    seg = segment(t)
    if w in {'gibt', 'gab'} and not any(low(x) == 'es' for x in seg):
        return False
    return any(to_infinitives(x) and abs(x.i - t.i) < 6 and (x.head == t or x.head.head == t) for x in seg)


def c2_uninflected(t):
    p, n = prev(t), nxt(t)
    if t.tag_ != 'ADJD' or word(p) != ',' or n is None or prev(p) is None or prev(p).tag_ not in {'NN', 'NE'}:
        return False
    seg = segment(t)
    return len(seg) <= 5 and not any(finite(x) or x.tag_ in FINITE_TAGS | {'KOUS', 'PRELS', 'PTKZU', 'VVPP', 'VVINF'} for x in seg)


c2_function_words = pattern(r'\b([Dd]as|[Ee]in|[Dd]em|[Dd]es|[Ii]m|[Vv]om|[Zz]um|[Oo]hne|[Dd]ie) (Hin und Her|Für und Wider|Wenn und Aber|Auf und Ab|Drum und Dran|Wie und Warum|Warum|Wozu|Woher|Wohin|Jenseits|Diesseits|Nachhinein_|Gegenüber_|Drumherum|Hier und Jetzt|Jetzt|Gestern|Heute|Morgen und|Miteinander|Nebeneinander|Durcheinander|Dafür|Dagegen|Dazwischen|Danach|Davor|Vorher|Nachher|Auseinander|Füreinander)\b', 0)


def c2_expressive(t):
    w = low(t)
    p = prev(t)
    if w not in {'bloß', 'vielleicht'} or p is None or breaks(p) or t.tag_ != 'ADV' or sentence(t)[-1].text != '!':
        return False
    return True


DETECTORS = {
    'a1-present-regular': each(a1_regular),
    'a1-present-vowel-change': each(a1_vowel),
    'a1-sein-haben-present': each(a1_sein_haben),
    'a1-war-hatte': each(a1_war_hatte),
    'a1-perfect-haben': perfect_haben,
    'a1-perfect-sein': perfect_sein,
    'a1-modals-koennen-duerfen': modal_with_inf(KOENNEN | DUERFEN),
    'a1-modals-muessen-sollen': modal_with_inf(MUESSEN | SOLLEN),
    'a1-moechte-wollen': each(a1_moechte),
    'a1-imperative-sie': a1_imperative_sie,
    'a1-imperative-du-ihr': a1_imperative_du,
    'a1-separable-verbs': each(a1_separable),
    'a1-verb-second': a1_verb_second,
    'a1-questions': a1_questions,
    'a1-und-oder-aber': each(lambda t: low(t) in {'und', 'oder', 'aber'} and t.tag_ == 'KON'),
    'a1-denn': each(a1_denn),
    'a1-dann': a1_dann,
    'a1-nicht': words('nicht'),
    'a1-kein': each(lambda t: bool(re.match(r'^kein(e|en|em|es|er)?$', low(t))) and t.tag_ == 'PIAT'),
    'a1-accusative': each(a1_accusative),
    'a1-possessives': each(a1_possessives),
    'a1-genitive-names': each(a1_genitive_name),
    'a1-pronouns-accusative': each(a1_pron_acc),
    'a1-pronouns-dative': each(a1_pron_dat),
    'a1-pronoun-der-die-das': each(a1_demonstrative),
    'a1-man-es': each(a1_man_es),
    'a1-prep-time': each(a1_prep_time),
    'a1-prep-place': each(a1_prep_place),
    'a1-prep-mit-fuer-ohne': each(a1_mit),
    'a1-seit-present': each(a1_seit),
    'a1-gern': each(a1_gern),
    'a1-doch-answer': each(a1_doch),
    'a1-ordinals': each(a1_ordinal),
    'a1-diminutives': each(a1_diminutive),
    'a2-perfect-all': perfect_all,
    'a2-modals-past': each(a2_modals_past),
    'a2-praeteritum-frequent': each(a2_praeteritum),
    'a2-wuerde': each(a2_wuerde),
    'a2-polite-haette-koennte': each(a2_polite),
    'a2-sollte-advice': each(a2_sollte),
    'a1-weil': weil,
    'a2-dass': dass,
    'a2-wenn': wenn,
    'a2-indirect-w-questions': a2_indirect_w,
    'a2-ob': a2_ob,
    'a2-deshalb': each(a2_deshalb),
    'a2-sondern': words('sondern'),
    'a1-two-way-prepositions': each(a2_two_way),
    'a2-placement-verbs': each(a2_placement),
    'a2-reflexive-accusative': each(a2_reflexive),
    'a1-reciprocal-sich': each(reciprocal_use),
    'a2-verbs-with-prepositions': a2_verb_prep,
    'a2-lassen': each(a2_lassen),
    'a2-dative-accusative-objects': a2_dat_acc,
    'a2-two-pronouns': each(a2_two_pronouns),
    'a2-possessives-dative': each(a2_possessives),
    'a1-adjective-endings': each(a2_adjective),
    'a2-comparative': each(a2_comparative),
    'a2-superlative': each(a2_superlative),
    'a2-so-wie': each(a2_so_wie),
    'a2-relative-nom-acc': each(a2_relative),
    'a2-dieser': each(a2_dieser),
    'a1-quantifiers': each(a2_quantifiers),
    'a1-indefinite-pronouns': each(a2_indefinite),
    'a2-einer-keiner': each(a2_einer),
    'a2-zu-adjective': each(a2_zu_adjective),
    'a2-von-for-genitive': each(a2_von),
    'b1-praeteritum-narrative': each(b1_praeteritum),
    'b1-pluperfect': each(b1_pluperfect),
    'b1-futur-werden': each(b1_futur),
    'b1-futur-guess': each(b1_futur_guess),
    'b1-passive-process': each(b1_passive_process),
    'b1-passive-modal': each(modal_passive),
    'b1-passive-state': each(b1_passive_state),
    'b1-konjunktiv2-wishes': each(b1_konjunktiv2),
    'b1-als-wenn': b1_als_wenn,
    'b1-bevor-nachdem': bevor,
    'b1-waehrend': waehrend,
    'b1-seit-bis': seit_bis,
    'b1-da': b1_da,
    'b1-damit-umzu': b1_damit,
    'b1-obwohl-trotzdem': each(b1_obwohl),
    'b1-so-dass': each(b1_so_dass),
    'b1-anstatt': each(b1_anstatt),
    'b1-infinitive-zu': b1_infinitive_zu,
    'b1-nicht-brauchen-zu': each(b1_brauchen),
    'b1-relative-dative-prep': each(b1_relative_dat),
    'b1-relative-dessen': each(b1_relative_dessen),
    'b1-relative-wo-was': each(b1_relative_wo),
    'b1-da-wo-compounds': each(b1_da_wo),
    'a2-reflexive-dative': each(b1_reflexive_dative),
    'b1-paired-connectors': b1_paired,
    'b1-je-desto': b1_je_desto,
    'b1-adjective-no-article': each(b1_bare_adjective),
    'b1-nominalised-adjectives': each(b1_nominalised),
    'b1-n-declension': each(b1_n_declension),
    'b1-genitive': each(b1_genitive),
    'b1-genitive-prepositions': each(b1_genitive_prep),
    'b1-hin-her': each(b1_hin_her),
    'a1-modal-particles': each(b1_particles),
    'b1-lass-uns': each(b1_lass_uns),
    'b1-infinitive-instructions': b1_instructions,
    'b2-passive-impersonal': each(b2_passive_impersonal),
    'b2-lassen-sich': each(b2_lassen_sich),
    'b2-unreal-present': b2_unreal_present,
    'b2-unreal-past': each(b2_unreal_past),
    'b2-unreal-past-modal': each(b2_unreal_modal),
    'b2-wishes-past': each(b2_wishes),
    'b2-als-ob': each(b2_als_ob),
    'b2-indem': each(b2_indem),
    'b2-ohne-dass': each(b2_ohne),
    'b2-falls': falls,
    'b2-verb-first-condition': b2_verb_first,
    'b2-relative-wer': b2_wer,
    'b2-relative-was-sentence': each(b2_was_sentence),
    'b2-participle1-attribute': each(b2_part1),
    'b2-participle2-attribute': each(b2_part2),
    'b2-participle-predicative': each(b2_part_predicative),
    'b2-modal-perfect': each(b2_modal_perfect),
    'b2-bare-infinitive': each(b2_bare_infinitive),
    'b2-haben-zu': zu_construction(HABEN),
    'b2-futur2-completion': each(b2_futur2),
    'b2-function-verbs': function_verbs(FUNCTION_VERBS),
    'b2-correlate-clause': b2_correlate,
    'b2-noun-adjective-prepositions': b2_noun_adj_prep,
    'b2-nominal-prep-phrases': nominal(forms('vor trotz durch wegen')),
    'b2-vor-aus-cause': each(b2_vor_aus),
    'b2-einerseits-teils': each(b2_einerseits),
    'b2-connective-adverbs': each(b2_connectives),
    'b2-es-placeholder': b2_es_placeholder,
    'b2-particles-more': each(b2_particles),
    'c1-konjunktiv1-reported': each(konj1),
    'c1-modals-reported': each(c1_modals_reported),
    'c1-modals-claim': each(c1_modals_claim),
    'b2-modals-inference': each(c1_modals_inference),
    'c1-futur2-assumption': each(c1_futur2),
    'c1-sein-zu': c1_sein_zu,
    'c1-gerundive': each(c1_gerundive),
    'c1-passive-infinitive': each(c1_passive_infinitive),
    'c1-passive-past-modal': each(c1_passive_past_modal),
    'c1-perfect-infinitive': each(c1_perfect_infinitive),
    'c1-zu-als-dass': c1_zu_als_dass,
    'c1-es-sei-denn': c1_es_sei_denn,
    'c1-ehe-sobald-solange': c1_time,
    'c1-verb-first-concession': c1_concession,
    'c1-double-infinitive-order': each(c1_double_infinitive),
    'c1-womit-wobei': each(c1_womit),
    'c1-clause-to-phrase': c1_phrase,
    'c1-genitive-prepositions-formal': c1_formal_prep,
    'c1-derjenige': c1_derjenige,
    'b1-derselbe': b1_derselbe,
    'c1-es-correlate-object': c1_es_correlate,
    'c1-noun-clauses': c1_noun_clause,
    'c1-apposition': each(c1_apposition),
    'c1-double-negation': each(c1_double_negation),
    'b2-connective-adverbs-formal': c1_connectives,
    'c1-particle-clusters': c1_clusters,
    'c2-konjunktiv1-sustained': c2_sustained,
    'c2-reported-requests': each(c2_reported_requests),
    'c2-nominalised-clauses': each(c2_nominalised),
    'c2-extended-attribute': each(c2_extended),
    'c2-participle-clauses': c2_participle_clauses,
    'c2-wohingegen-obschon': c2_wohingegen,
    'c2-sofern': c2_sofern,
    'c2-restrictive-clauses': c2_restrictive,
    'c2-zumal': c2_zumal,
    'c2-nested-clauses': c2_nested,
    'c2-genitive-objects': c2_genitive_objects,
    'c2-dessen-deren-clarity': each(c2_dessen),
    'c2-function-verbs-aspect': function_verbs(ASPECT_VERBS),
    'c2-formal-prepositions': c2_formal_prep,
    'c2-aspect-periphrases': c2_aspect,
    'c2-subjunctive1-directive': c2_directive,
    'c2-blunt-commands': c2_blunt,
    'c2-indirect-requests': c2_requests,
    'c2-bleibt-zu': each(c2_bleibt),
    'c2-uninflected-apposition': each(c2_uninflected),
    'c2-nominalised-function-words': c2_function_words,
    'c2-particles-expressive': each(c2_expressive),
}
UNMEASURED = {
    'b2-sollen-hearsay': 'same form as sollen for duty; hearsay is a difference of meaning',
    'c2-prefix-pairs': 'the topic is the contrast of meaning between like verbs, not the use of one of them',
}
PRECISION = {
    'a1-present-regular': (12, 12),
    'a1-present-vowel-change': (12, 12),
    'a1-sein-haben-present': (12, 12),
    'a1-war-hatte': (12, 12),
    'a1-perfect-haben': (12, 12),
    'a1-perfect-sein': (12, 12),
    'a1-modals-koennen-duerfen': (12, 12),
    'a1-modals-muessen-sollen': (12, 12),
    'a1-moechte-wollen': (12, 12),
    'a1-imperative-sie': (11, 12),
    'a1-imperative-du-ihr': (11, 12),
    'a1-separable-verbs': (11, 12),
    'a1-verb-second': (11, 12),
    'a1-questions': (12, 12),
    'a1-und-oder-aber': (12, 12),
    'a1-denn': (12, 12),
    'a1-dann': (10, 12),
    'a1-nicht': (12, 12),
    'a1-kein': (12, 12),
    'a1-accusative': (12, 12),
    'a1-possessives': (12, 12),
    'a1-genitive-names': (12, 12),
    'a1-pronouns-accusative': (11, 12),
    'a1-pronouns-dative': (12, 12),
    'a1-pronoun-der-die-das': (12, 12),
    'a1-man-es': (12, 12),
    'a1-prep-time': (10, 12),
    'a1-prep-place': (10, 12),
    'a1-prep-mit-fuer-ohne': (12, 12),
    'a1-seit-present': (12, 12),
    'a1-gern': (10, 12),
    'a1-ordinals': (10, 12),
    'a1-diminutives': (12, 12),
    'a2-perfect-all': (12, 12),
    'a2-modals-past': (12, 12),
    'a2-praeteritum-frequent': (12, 12),
    'a2-wuerde': (12, 12),
    'a2-sollte-advice': (10, 12),
    'a1-weil': (12, 12),
    'a2-dass': (12, 12),
    'a2-wenn': (12, 12),
    'a2-indirect-w-questions': (12, 12),
    'a2-ob': (12, 12),
    'a2-deshalb': (11, 12),
    'a2-sondern': (12, 12),
    'a1-two-way-prepositions': (11, 12),
    'a2-placement-verbs': (11, 12),
    'a2-reflexive-accusative': (12, 12),
    'a1-reciprocal-sich': (11, 12),
    'a2-verbs-with-prepositions': (11, 12),
    'a2-lassen': (12, 12),
    'a2-dative-accusative-objects': (11, 12),
    'a2-possessives-dative': (11, 12),
    'a1-adjective-endings': (12, 12),
    'a2-comparative': (11, 12),
    'a2-superlative': (10, 12),
    'a2-so-wie': (12, 12),
    'a2-relative-nom-acc': (12, 12),
    'a2-dieser': (12, 12),
    'a1-quantifiers': (12, 12),
    'a1-indefinite-pronouns': (12, 12),
    'a2-einer-keiner': (11, 12),
    'a2-zu-adjective': (10, 12),
    'a2-von-for-genitive': (11, 12),
    'b1-praeteritum-narrative': (11, 12),
    'b1-pluperfect': (12, 12),
    'b1-futur-werden': (12, 12),
    'b1-passive-process': (12, 12),
    'b1-passive-modal': (12, 12),
    'b1-passive-state': (11, 12),
    'b1-konjunktiv2-wishes': (10, 12),
    'b1-als-wenn': (11, 12),
    'b1-bevor-nachdem': (12, 12),
    'b1-waehrend': (11, 12),
    'b1-seit-bis': (11, 12),
    'b1-da': (11, 12),
    'b1-damit-umzu': (10, 12),
    'b1-obwohl-trotzdem': (12, 12),
    'b1-so-dass': (10, 12),
    'b1-infinitive-zu': (10, 12),
    'b1-relative-dative-prep': (10, 12),
    'b1-relative-dessen': (12, 12),
    'b1-relative-wo-was': (12, 12),
    'b1-da-wo-compounds': (11, 12),
    'a2-reflexive-dative': (11, 12),
    'b1-paired-connectors': (12, 12),
    'b1-adjective-no-article': (12, 12),
    'b1-nominalised-adjectives': (12, 12),
    'b1-n-declension': (11, 12),
    'b1-genitive': (12, 12),
    'b1-genitive-prepositions': (11, 12),
    'b1-hin-her': (11, 12),
    'a1-modal-particles': (12, 12),
    'b2-passive-impersonal': (12, 12),
    'b2-lassen-sich': (11, 12),
    'b2-unreal-past': (11, 12),
    'b2-indem': (12, 12),
    'b2-verb-first-condition': (11, 12),
    'b2-relative-wer': (12, 12),
    'b2-participle1-attribute': (12, 12),
    'b2-participle2-attribute': (12, 12),
    'b2-participle-predicative': (12, 12),
    'b2-bare-infinitive': (11, 12),
    'b2-function-verbs': (12, 12),
    'b2-correlate-clause': (12, 12),
    'b2-noun-adjective-prepositions': (12, 12),
    'b2-nominal-prep-phrases': (11, 12),
    'b2-einerseits-teils': (12, 12),
    'b2-connective-adverbs': (12, 12),
    'b2-particles-more': (10, 12),
    'c1-konjunktiv1-reported': (11, 12),
    'c1-sein-zu': (11, 12),
    'c1-clause-to-phrase': (11, 12),
    'c1-genitive-prepositions-formal': (11, 12),
    'c1-derjenige': (7, 7), 'b1-derselbe': (12, 12), 'b2-modals-inference': (11, 12), 'c2-aspect-periphrases': (7, 8),
    'c1-es-correlate-object': (11, 12),
    'c1-noun-clauses': (12, 12),
    'c1-apposition': (12, 12),
    'b2-connective-adverbs-formal': (12, 12),
    'c1-particle-clusters': (12, 12),
    'c2-nominalised-clauses': (10, 12),
    'c2-extended-attribute': (12, 12),
    'c2-participle-clauses': (12, 12),
}
BELOW = {
    'a2-perfect-all': (12, 12),
    'a2-praeteritum-frequent': (10, 10),
    'a2-wenn': (12, 12),
    'a2-indirect-w-questions': (12, 12),
    'a2-deshalb': (12, 12),
    'a2-placement-verbs': (12, 12),
    'a2-reflexive-accusative': (12, 12),
    'a2-dative-accusative-objects': (12, 12),
    'a2-possessives-dative': (12, 12),
    'a1-quantifiers': (12, 12),
    'a1-indefinite-pronouns': (12, 12),
    'a2-zu-adjective': (12, 12),
    'a2-von-for-genitive': (12, 12),
    'b1-nominalised-adjectives': (12, 12),
    'b2-participle-predicative': (12, 12),
    'b2-function-verbs': (12, 12),
    'b2-connective-adverbs': (12, 12),
    'c1-sein-zu': (12, 12),
    'c1-es-correlate-object': (12, 12),
    'c2-extended-attribute': (12, 12),
    'a1-two-way-prepositions': (11, 12),
    'a1-reciprocal-sich': (11, 12),
    'a2-verbs-with-prepositions': (11, 12),
    'a1-adjective-endings': (11, 12),
    'a2-comparative': (11, 12),
    'a2-superlative': (11, 12),
    'b1-passive-state': (11, 12),
    'a2-reflexive-dative': (11, 12),
    'b1-n-declension': (11, 12),
    'b1-hin-her': (11, 12),
    'b2-unreal-past': (11, 12),
    'b2-bare-infinitive': (11, 12),
    'b2-noun-adjective-prepositions': (11, 12),
    'b2-particles-more': (11, 12),
    'c1-clause-to-phrase': (11, 12),
    'c1-apposition': (11, 12),
    'b1-da-wo-compounds': (6, 10),
    'a1-modal-particles': (10, 12),
    'b2-relative-wer': (10, 12),
    'c2-nominalised-clauses': (10, 12),
    'a1-weil': (10, 10),
    'c2-participle-clauses': (10, 10),
    'a2-so-wie': (2, 2),
    'b1-so-dass': (2, 2),
    'b1-konjunktiv2-wishes': (5, 6),
    'b1-als-wenn': (5, 5),
    'b1-bevor-nachdem': (3, 3),
    'b1-seit-bis': (4, 4),
    'b1-relative-wo-was': (7, 7),
    'c1-genitive-prepositions-formal': (7, 7),
    'b1-genitive-prepositions': (9, 9),
    'b2-connective-adverbs-formal': (2, 2), 'b1-derselbe': (2, 2), 'b2-modals-inference': (6, 7),
    'b2-passive-impersonal': (4, 4),
    'b2-einerseits-teils': (4, 5),
    'c1-particle-clusters': (11, 11),
}
