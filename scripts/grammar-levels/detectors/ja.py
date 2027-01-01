"""Japanese grammar topics of data/grammar-topics/ja.json, for topics.py.

Most patterns are written in kana and kanji and cross several tokens, so they are regular expressions over doc.text,
mapped back to the token where they start, with tests on the tokens around (Sudachi part of speech and conjugation).
Meaning differences that only a word list can approximate (ている as action or state, てくる as change, らしい as
typical) are decided that way; PRECISION and BELOW say how well it works.
"""
import bisect
import re

PUNCT = '。．！？!?」』\n'


def tag(t, *starts):
    return t is not None and t.tag_.startswith(starts)


def form(t):
    """Conjugation form, such as 連用形-一般."""
    return ''.join(t.morph.get('Inflection')).split(';')[-1]


def verb(t):
    return tag(t, '動詞') or tag(t, '助動詞') and t.lemma_ in {'れる', 'られる', 'せる', 'させる', 'てる', 'でる', 'ちゃう', 'じゃう', 'とく'}


def adjective(t):
    return tag(t, '形容詞')


def stem(t):
    return verb(t) and form(t).startswith('連用形')


def predicate(t):
    return t is not None and (verb(t) or adjective(t) or tag(t, '助動詞'))


def finite(t):
    """A verb, adjective or auxiliary in a form that can end a clause or modify a noun."""
    return predicate(t) and form(t).startswith(('終止形', '連体形'))


def past(t):
    return tag(t, '助動詞') and t.lemma_ == 'た' and form(t).startswith(('終止形', '連体形'))


def prev(t, n=1):
    return t.doc[t.i - n] if t.i >= n else None


def after(t, n=1):
    return t.doc[t.i + n] if t.i + n < len(t.doc) else None


def text_of(t):
    return '' if t is None else t.text


def lemma_of(t):
    return '' if t is None else t.lemma_


def token_at(doc, offset):
    starts = doc.user_data.get('starts')
    if starts is None:
        starts = doc.user_data['starts'] = [t.idx for t in doc]
    return doc[bisect.bisect_right(starts, offset) - 1]


def matches(doc, pattern, before=None, test=None, whole=True):
    """Yields (token, match) for each match; the token is the one at group k, or at the start. `whole` asks for a token
    boundary there, `before` tests the token in front of it and `test` the token and the match."""
    for match in re.finditer(pattern, doc.text):
        at = match.start('k') if 'k' in match.re.groupindex else match.start()
        token = token_at(doc, at)
        if whole and token.idx != at:
            continue
        if before and not ((other := prev(token)) is not None and before(other)):
            continue
        if test and not test(token, match):
            continue
        yield token, match


def R(pattern, before=None, test=None, whole=True):
    return lambda doc: (token.i for token, _ in matches(doc, pattern, before, test, whole))


def any_of(*detectors):
    return lambda doc: (i for detect in detectors for i in detect(doc))


def tokens(test):
    return lambda doc: (t.i for t in doc if test(t))


def ends_past(doc, end):
    """Whether the sentence that goes on at the character `end` closes in the past (quoted speech left out)."""
    rest = re.match(r'(「[^」]*」|[^。．！？!?\n」])*', doc.text[end:])
    last = token_at(doc, end + max(rest.end() - 1, 0))
    while last.i and (tag(last, '助詞', '補助記号') or last.lemma_ in {'の', 'ん', 'だ', 'です'} and last.lemma_ != 'た'):
        last = last.nbor(-1)
    return last.idx >= end and last.lemma_ == 'た'


def sentence_rest(doc, end):
    """The text from the character `end` to the end of the sentence."""
    return re.match(r'[^。．！？!?\n」』]*', doc.text[end:]).group()


def te(t):
    """て or で that joins a verb or adjective to what follows."""
    return t is not None and t.text in {'て', 'で'} and tag(t, '助詞-接続助詞') and predicate(prev(t))


# N5

def desu_masu(t):
    rest = ''.join(x.text for x in t.doc[t.i:t.i + 4])
    if tag(t, '助動詞') and t.lemma_ == 'です':
        return t.text == 'です' and not re.search('かった$', t.doc[max(t.i - 2, 0):t.i].text)
    if tag(t, '助動詞') and t.lemma_ == 'ます':
        return (t.text == 'ます' and form(t).startswith(('終止形', '連体形'))) or rest.startswith('ません') and not rest.startswith(('ませんでし', 'ませんか'))
    return False


def question_uses(doc):
    asked = re.compile('何|なに|なん|誰|だれ|どこ|いつ|どう|どんな|どれ|どの|どっち|どちら|いくら|いくつ|なぜ')
    for token, _ in matches(doc, r'か(?=[。？?」』\n]|$)', test=lambda t, m: tag(t, '助詞') and predicate_or_noun(prev(t))):
        if not re.search(r'そう(です|だ|なの(です)?)?$', doc.text[max(token.idx - 7, 0):token.idx]):
            yield token.i
    for match in re.finditer(r'[^。．！？?!\n「」『』]*[？?]', doc.text):
        sentence = match.group()
        if asked.search(sentence) and not re.search(r'か[？?]$', sentence):
            yield token_at(doc, match.end() - 1).i


def predicate_or_noun(t):
    return predicate(t) or tag(t, '名詞', '代名詞', '形状詞', '助詞-準体助詞')


def basic_particle(t):
    if t.text in {'は', 'も'}:
        return tag(t, '助詞-係助詞') and predicate_or_noun(prev(t)) and not te(prev(t))
    return t.text in {'が', 'を', 'の'} and tag(t, '助詞-格助詞')


def ni_de(t):
    if t.text not in {'に', 'で'} or not tag(t, '助詞-格助詞') or not tag(prev(t), '名詞', '代名詞', '接尾辞'):
        return False
    rest = t.doc.text[t.idx:t.idx + 8]
    if re.match('に(つい|とって|対|よ[っりる]|なる|なっ|なり|する|し[てたま]|関|違い|過ぎ|すぎ|おい|おけ|も[かか]|は(ならな|いか))', rest):
        return False
    if t.text == 'で' and (re.match('で(は|も)?(な[いくか]|あ[るりっろ]|す)', rest) or prev(t).text == 'それ'):
        return False
    if lemma_of(prev(t)) in {'よう', 'ため', 'そう', '風', '一緒', 'いっしょ', 'わけ', 'もの', 'とも'}:
        return False
    # に also marks recipients, results and agents: keep times, and places or goals of being and moving
    return t.text == 'で' or TIME.search(prev(t).text) is not None or any(x.lemma_ in PLACE_VERBS for x in t.doc[t.i + 1:t.i + 5])


TIME = re.compile('(時|分|日|月|年|頃|ころ|ごろ|夜|朝|夕方|昼|休み|曜|春|夏|秋|冬|前|後|歳|才|週|午[前後]|今)$')
PLACE_VERBS = set('いる 居る ある 有る 行く 来る くる 帰る 入る はいる 着く 住む 向かう 戻る もどる 出る 乗る 座る 置く 登る 上る のぼる 泊まる 通う 勤める 立つ 残る 落ちる 集まる 届く 移る 寄る'.split())


def kara_made(t):
    if t.text not in {'から', 'まで'} or not tag(t, '助詞'):
        return False
    if prev(t).text in {'さん', '彼', '彼女', '私', '僕', 'ぼく'}:  # the giver or the viewpoint, no time or place
        return False
    if prev(t).text in {'心', '男性', '女性', '人', '友だち', '先生', '母', '父'} or t.text == 'から' and (prev(t).text == 'それ' or re.match('から[^。、]{0,12}(もら|聞[いくか]|教|借り)', t.doc.text[t.idx:])):
        return False
    return tag(prev(t), '名詞', '代名詞', '接尾辞') and not re.match('から(こそ|には|といって|見|みる|みれ)', t.doc.text[t.idx:])


DEMONSTRATIVES = set('これ それ あれ どれ この その あの どの ここ そこ あそこ どこ こちら そちら あちら どちら こっち そっち あっち どっち こんな そんな あんな どんな'.split())


def demonstrative(t):
    return t.text in DEMONSTRATIVES and not tag(t, '感動詞', '接続詞') and not re.match('それ(で|から|に[、。]|とも|どころ)|どこ(ろ)', t.doc.text[t.idx:t.idx + 5])


ABSTRACT = set('こと 事 必要 可能 意味 問題 傾向 影響 関係 はず わけ 訳 よう の ん もの 恐れ おそれ 必要性 可能性 力 違い 特徴 効果 理由 経験 自信 興味 感じ 気 方 価値 面 点 性質 ところ 特徴 方法 歴史'.split())


def existence(t):
    if t.lemma_ not in {'ある', 'いる', '有る', '居る', '在る'} or not tag(t, '動詞') or t.text.startswith(('要', '入')):
        return False
    before = prev(t)
    if before is None or te(before) or text_of(before) in {'で', 'て', 'と', 'つつ'} or text_of(before) in {'は', 'も'} and text_of(prev(t, 2)) == 'で':
        return False
    if text_of(before) in {'が', 'も', 'は', 'に', 'しか'}:
        noun = prev(before)
        if text_of(after(t)) == 'こと' and before.text == 'は' or t.i > 2 and ('助数詞' in prev(t, 2).tag_ or tag(prev(t, 2), '接尾辞', '名詞-数詞') and tag(prev(t, 3), '名詞-数詞')):
            return False
        return noun is not None and not predicate(noun) and noun.lemma_ not in ABSTRACT and not (noun.text in {'性', '化'})
    return before.lemma_ in {'たくさん', '沢山', 'いっぱい', '少し', '何', '誰', 'まだ', 'も'}


def counter(t):
    if tag(t, '名詞-数詞') and not tag(prev(t), '名詞-数詞'):
        i = t.i
        while i < len(t.doc) and (tag(t.doc[i], '名詞-数詞') or t.doc[i].text in {',', '，', '.', '．'}):
            i += 1
        unit = t.doc[i] if i < len(t.doc) else None
        return unit is not None and (tag(unit, '接尾辞-名詞的') or '助数詞' in unit.tag_ or unit.text in {'円', '時', '分', '月', '日', '年', '人', '歳', '個', '本', '枚', '回', 'つ', '階', '匹', '冊', '台', '番', '度', '％', '%', 'か月', 'ドル', 'メートル'})
    return bool(re.fullmatch(r'(一|二|三|四|五|六|七|八|九)つ|ひとつ|ふたつ|みっつ|一人|二人|ひとり|ふたり', t.text))


def adjective_polite(t):
    rest = t.doc.text[t.idx + len(t.text):t.idx + len(t.text) + 14]
    if adjective(t) and t.lemma_ not in {'ない', '無い', 'よろしい'}:
        if form(t).startswith('終止形') or form(t).startswith('連体形'):
            return rest.startswith('です')
        return re.match(r'(かったです|く(は)?(ない|なかった)です|く(は)?ありません)', rest) is not None
    if tag(t, '形状詞') and not tag(t, '形状詞-助動詞語幹'):
        return re.match(r'(です|でした|じゃないです|じゃなかったです|じゃありません|ではありません|ではないです)', rest) is not None
    return False


def te_adjective(t):
    # after an adjective of feeling or lack (痛くて泣いた) て gives a cause, not one quality more
    if t.text == 'て' and adjective(prev(t)) and prev(t).lemma_ not in {'ない', '無い', 'うれしい', '嬉しい', '痛い', '悲しい', '寂しい', '怖い', '眠い', '少ない', '苦しい', '恥ずかしい'} and form(prev(t)).startswith('連用形'):
        return not re.match('て(も|は|た|か)', t.doc.text[t.idx:])
    if t.text == 'で' and tag(t, '助動詞') and tag(prev(t), '名詞', '形状詞', '接尾辞'):
        following = after(t)
        if adjective(following) or tag(following, '形状詞'):
            return True
        # a noun with で、 is mostly a place, so only nouns for people and ages count
        return text_of(following) in {'、', '，'} and (tag(prev(t), '形状詞') or re.search('[人者生員歳才師]$', prev(t).text) is not None)
    return False


def adverb_form(t):
    following = after(t)
    if adjective(t) and form(t).startswith('連用形') and t.text.endswith('く'):
        return tag(following, '動詞') and following.lemma_ not in {'なる', 'ある', 'する', '成る', '為る'} and t.lemma_ not in {'ない', '無い', '多い', '近い', '遠い'}
    if tag(t, '形状詞-一般') and text_of(following) == 'に' and t.text not in {'本当', '特', '実', '非常', '一緒', '次', '更', 'さら', 'すぐ', 'まれ', '急'}:
        main = after(t, 2)
        return tag(main, '動詞') and main.lemma_ not in {'なる', 'する', '成る', '為る'}
    return False


def likes_wants(t):
    if t.lemma_ in {'好き', '大好き', '嫌い', '大嫌い', 'きらい', 'すき'} and tag(t, '形状詞'):
        return text_of(prev(t)) in {'が', 'は', 'も', 'の', 'こと'} or text_of(prev(t)) in {'何'}
    return t.lemma_ in {'欲しい', 'ほしい'} and not te(prev(t)) and text_of(prev(t)) != 'で'


NOT_SEQUENCE = {'よる', '因る', '依る', 'つく', '就く', 'とる', '取る', '対する', '関する', 'する', '通す', '比べる', '向ける', '従う', '続ける', 'どうする', '基づく', '伴う', '応じる', 'したがう', '従う'}
AFTER_TE = {'いる', 'ある', 'おく', 'みる', '見る', 'しまう', 'くださる', '下さる', 'もらう', 'くれる', 'あげる', 'いく', '行く', 'くる', '来る', 'ほしい', '欲しい', 'いただく', '頂く', 'やる', 'みせる', '居る', '置く', '仕舞う', '貰う', '呉れる', 'いい', '良い', 'よい', 'いける', 'ならない', 'からこそ'}


def te_sequence(t):
    if not (te(t) and verb(prev(t))):
        return False
    verb_ = prev(t)
    if verb_.lemma_ in NOT_SEQUENCE - {'する'} or verb_.lemma_ in {'なる', 'ある', 'いる', '違う', 'すぎる', 'れる', 'られる'}:
        return False
    if verb_.lemma_ == 'する' and text_of(prev(verb_)) in {'と', 'に', 'そう', 'こう', 'どう'}:
        return False
    following = after(t)
    if following is None or following.lemma_ in AFTER_TE or following.text in {'も', 'は', 'から', 'の', 'ください', '以来', 'こそ', 'ばかり', 'です', '。', '」'}:
        return False
    rest = sentence_rest(t.doc, t.idx + 1)
    return any(verb(x) and x.lemma_ not in AFTER_TE for x in t.doc[t.i + 1:t.i + 1 + 20] if x.idx < t.idx + 1 + len(rest))


# て-form verbs whose ている describes the state a change has left rather than an action going on.
STATE = set('''知る 分かる わかる 住む 持つ 結婚 死ぬ 開く 開ける 閉まる 付く 点く つく 消える 落ちる 壊れる 割れる 入る 並ぶ 着る 履く はく 被る かぶる 座る 立つ
乗る 残る 決まる 始まる 終わる 出る 行く 来る 帰る 太る 痩せる 疲れる 汚れる 止まる 晴れる 曇る 空く 似る 優れる 勤める 起きる 生きる 覚える 掛かる かかる 置く 載る
倒れる 折れる 破れる 乾く 濡れる 冷える 増える 減る 変わる できる 出来る 生まれる 集まる 掛ける 含む 異なる 慣れる 困る 驚く 喜ぶ 怒る 掛かる 閉じる 建つ 溢れる
あふれる 満ちる 咲く 枯れる 実る 積もる 凍る 混む 治る 治まる 離れる 結ぶ 満足 存在 一致 関係 共通 安定 独立 発達 普及'''.split())


def stative(main):
    return main.lemma_ in STATE or main.lemma_ in {'れる', 'られる'} or main.lemma_ == 'する' and lemma_of(prev(main)) in STATE


def iru(doc, state):
    for t in doc:
        if t.lemma_ in {'いる', '居る', 'おる'} and te(prev(t)):
            main = prev(t, 2)
        elif t.lemma_ in {'てる', 'でる'} and tag(t, '助動詞'):
            main = prev(t)
        else:
            continue
        # 言われている and 考えられている report opinion: neither an action going on nor a state left behind
        if main is not None and main.lemma_ in {'れる', 'られる'} and lemma_of(prev(main)) in {'言う', 'いう', '考える', '思う'}:
            continue
        if main is not None and predicate(main) and stative(main) == state:
            yield t.i


def tari(doc):
    last = -100
    for t in doc:
        if t.text in {'たり', 'だり'} and tag(t, '助詞', '助動詞'):
            if t.i - last > 14 or any(x.text in PUNCT for x in doc[last:t.i]):
                yield t.i
            last = t.i


def naru(t):
    if t.lemma_ not in {'なる', '成る'} or not tag(t, '動詞'):
        return False
    before = prev(t)
    if adjective(before) and before.text.endswith('く'):
        return True
    if text_of(before) != 'に':
        return False
    noun = prev(before)
    return tag(noun, '名詞', '形状詞', '接尾辞') and noun.lemma_ not in {'よう', 'こと', '事', '気', 'ため', 'そう', 'わけ', '訳', '為', 'お世話', '世話', '楽しみ', 'あて', '手'} and not tag(prev(noun), '接頭辞')


def kara_reason(t):
    if re.search(r'(^|[。．！？!?\n「」『』 　])(だ|です)$', t.doc.text[:t.idx]):  # だから and ですから that open a sentence
        return False
    return t.text == 'から' and tag(t, '助詞-接続助詞') and (finite(prev(t)) or text_of(prev(t)) in {'ん', 'だ'}) and not re.match('から(こそ|には|といって|と言って)', t.doc.text[t.idx:])


def ga_contrast(t):
    if t.text not in {'が', 'けど', 'けれど', 'けれども', 'けども'} or not tag(t, '助詞-接続助詞'):
        return False
    return re.search(r'(すみません|失礼です|申し訳(ありません|ないの?です)|です?けれど)$|(すみません|失礼ですが|申し訳ないん?です)', t.doc.text[max(t.idx - 10, 0):t.idx]) is None and re.match(r'(けど|けれども?|が)[。…」』？！\n]', t.doc.text[t.idx:] + '\n') is None


PURPOSE_NOUNS = '買い物|お花見|花見|旅行|散歩|食事|見物|釣り|迎え|遊び|手伝い|お見舞い|留学|勉強|仕事|泳ぎ|デート|ハイキング|ドライブ'


def mou_mada(doc):
    for token, match in matches(doc, r'もう(?!一|ひと|少し|すぐ|ちょっと|[0-9０-９二三]|ひとつ|1)[^。！？\n」]{0,30}?(た|だ|ました)(?=[。！？?」\n、]|か|よ|ね|の|ん|し)', test=lambda t, m: tag(t, '副詞')):
        yield token.i
    for token, match in matches(doc, r'まだ[^。！？\n」]{0,25}?[てで](い)?(ない|ません|なかった|ませんでした)'):
        yield token.i


def plain_form(doc):
    """Quoted speech that ends in a plain form with a closing particle or a question mark."""
    for match in re.finditer(r'「([^」]{1,120})」', doc.text):
        for part in re.finditer(r'[^。！？!?…]+[。！？!?…]*', match.group(1)):
            sentence = part.group()
            if re.search(r'です|でし|ます|まし|ません|ください|ございま|でしょ|いらっしゃ|ねえ', sentence):
                continue
            end = re.search(r'(?:よ|ね|の|な|わ|ぞ|ぜ|かな|かい|じゃん)(?=[。！？!?…ー～]*$)|[？?]+$', sentence)
            if not end or not end.start():
                continue
            token = token_at(doc, match.start(1) + part.start() + end.start())
            before = prev(token)
            if predicate(before) or tag(before, '助詞-終助詞', '代名詞', '名詞', '形状詞', '助詞-準体助詞'):
                yield token.i


# N4

FORMAL_NOUNS = set('こと 事 の ん とき 時 ため 為 よう そう ほう 方 はず わけ 訳 まま 前 後 あと ところ 所 つもり うち 間 たび ばかり だけ くらい ぐらい ほど まで かぎり 限り べき もん みたい 上 以上 一方 反面 おかげ せい くせ 通り とおり 度 際 場合 ゆえ 故 次第 ほか 他'.split())


def noun_modifier(t):
    if not tag(t, '名詞', '代名詞') or t.lemma_ in FORMAL_NOUNS or t.text in FORMAL_NOUNS:
        return False
    before = prev(t)
    if not (finite(before) and form(before).startswith(('終止形', '連体形'))):
        return False
    if past(before):
        before = prev(before)
    elif before.lemma_ == 'ない':
        before = prev(before)
    if text_of(prev(t)) == 'ある' and text_of(prev(t, 2)) not in {'が', 'の', 'に'}:  # "a certain"
        return False
    return verb(before) and before.lemma_ not in {'という', 'いう', '言う', 'よる', '対する', '関する'} and text_of(prev(before)) != 'と'


POTENTIAL = set('''行ける いける 読める 書ける 話せる 飲める 買える 会える 逢える 作れる 造れる 使える 聞ける 持てる 取れる 言える いえる 歩ける 泳げる 遊べる 休める 住める 乗れる
勝てる 待てる 働ける 歌える 笑える 選べる 呼べる 撮れる 出せる 返せる 直せる 走れる 戻れる 帰れる 登れる 上れる 座れる 送れる 渡れる 歌える 踊れる 飛べる 学べる 喜べる
楽しめる 払える 払える 残せる 守れる 救える 治せる 起こせる 思い出せる 眠れる 泊まれる 通える 着られる 入れる 売れる もらえる 貰える いただける 頂ける 打てる 弾ける
探せる 手伝える 頑張れる 過ごせる 落ち着ける 許せる 信じれる 食べれる 見れる 来れる 寝れる 起きれる 出られる 居られる 描ける 保てる 育てられる 示せる 生み出せる
暮らせる 動かせる 動ける 減らせる 増やせる 引き出せる 超える'''.split()) - {'入れる', '超える'}
POTENTIAL_ICHIDAN = set('食べる 見る 寝る 起きる 着る 出る 来る 覚える 信じる 調べる 答える 決める 続ける やめる 借りる 浴びる 忘れる 逃げる 受ける 変える 生きる いる 教える 避ける 抜ける 止める 得る 付ける 伝える 育てる 入れる 捨てる 数える 任せる'.split())


def potential_rareru(t):
    """られる read as potential: an ichidan verb that is negated, or whose clause has no agent or passive marker."""
    main = prev(t)
    if not main or main.lemma_ not in POTENTIAL_ICHIDAN:
        return False
    clause = re.split(r'[、。！？\n]', t.doc.text[max(t.idx - 30, 0):main.idx])[-1]
    negated = text_of(after(t)) in {'ない', 'なく', 'なかっ', 'ませ', 'ず'}
    if 'に' in clause and not negated:
        return False
    return negated or main.lemma_ in {'食べる', '寝る', '起きる', '来る', '着る', '浴びる'} or re.search('(が|も|でも|なら)$', clause) is not None


def potential(t):
    if t.lemma_ in {'できる', '出来る'} and tag(t, '動詞'):
        before = prev(t)
        if tag(before, '名詞-普通名詞-サ変'):
            return True
        noun = prev(before) if before is not None else None
        # できる also means "be made", so the noun must name an ability or an action
        return text_of(before) in {'が', 'も', 'は'} and noun is not None and (tag(noun, '名詞-普通名詞-サ変') or noun.lemma_ in {'こと', '事', '料理', '運動', '水泳'} or noun.text.endswith('語'))
    if t.lemma_ == 'られる' and tag(t, '助動詞'):
        return potential_rareru(t)
    if t.lemma_ == 'いける' and re.search('(は|ちゃ|じゃ|と|ば)$', t.doc.text[:t.idx]):  # 〜てはいけない
        return False
    return tag(t, '動詞') and t.lemma_ in POTENTIAL and not re.search('かもしれ$', t.doc.text[max(t.idx - 4, 0):t.idx + 2])


def volitional(doc):
    for t in doc:
        if verb(t) and form(t) == '意志推量形' and t.lemma_ not in {'ある', 'だ'} and not re.search('どう$', doc.text[:t.idx]) and re.match(r'([。！!」』、]|と(思|おも|考え|心)|$)', doc.text[t.idx + len(t.text):]):
            yield t.i
    yield from R(r'つもり(だ|です|で[はいすあ]|な[のん]|(?=[。」]))', lambda x: finite(x) and not past(x))(doc)


def permission(t, match):
    """なくてはいけない is an obligation, and でも after a noun (何でもいい) is no て-form."""
    before = match.string[:match.start()]
    if before.endswith('なく'):
        return 'も' in match.group()
    return match.group()[0] != 'で' or te(t)


def imperative(t):
    if verb(t) or tag(t, '動詞'):
        if form(t) == '命令形':
            if t.lemma_ in {'くださる', '下さる', 'いらっしゃる', 'おっしゃる', 'くれる'}:
                return False
            if re.search('(に|と|いずれに)$', t.doc.text[max(t.idx - 5, 0):t.idx]) and t.lemma_ in {'する', 'ある'}:
                return False
            following = t.doc.text[t.idx + len(t.text):]
            if re.search('(ごめん|おやすみ)$', t.doc.text[:t.idx]) or not re.match(r'([。！？!?」、…\nよとぞ]|$)', following):
                return False
            if t.text == 'しろ' and tag(prev(t), '名詞') and not tag(prev(t), '名詞-普通名詞-サ変'):  # 城 (castle) in kana
                return False
            return t.lemma_ not in {'ある', 'いる'}
    if t.text == 'な' and tag(t, '助詞-終助詞'):
        before = prev(t)
        return verb(before) and form(before).startswith('終止形') and before.lemma_ not in {'ある', 'いる', 'れる', 'られる', 'なる'}
    return t.lemma_ in {'なさる'} and form(t) == '命令形'


def conditional_tara(doc):
    for t in doc:
        if t.lemma_ == 'た' and t.text in {'たら', 'だら'} and predicate(prev(t)):
            if doc.text[:t.idx].endswith(('もしかし', 'そうし')):  # もしかしたら and そうしたら are adverbs
                continue
            if not ends_past(doc, t.idx + 2) or re.match('たら(いい|どう)', doc.text[t.idx:]):
                yield t.i


def to_clause(t):
    return t.text == 'と' and tag(t, '助詞-接続助詞') and finite(prev(t)) and not past(prev(t))


def ba_nara(doc):
    for t in doc:
        rest = doc.text[t.idx:t.idx + 12]
        if t.text == 'ば' and tag(t, '助詞-接続助詞'):
            if re.match('ば(よかっ|良かっ|いいのに|[^。、]{0,12}ほど|なら|いけ|それまで)', rest) or re.search('(ね|いえ|例え)$', doc.text[max(t.idx - 3, 0):t.idx]):
                continue
            yield t.i
        elif t.text == 'なら' and t.lemma_ == 'だ' and not re.match('なら(ば?[なぬず]|では)', rest):
            yield t.i
        elif to_clause(t) and not re.search('(によ|(^|[。！？」\\n])する)$', doc.text[:t.idx]) and not ends_past(doc, t.idx + 1) and not re.match('と(いい|いう|言|思|は|の|も)', rest) and not re.search('ない$', doc.text[t.idx - 2:t.idx] if re.match('と(いけ|だめ|ダメ)', rest) else ''):
            yield t.i


def temo(t):
    if not (t.text == 'も' and te(prev(t)) or t.text in {'ても', 'でも'} and tag(t, '助詞-接続助詞')):
        return False
    start = prev(t).idx if t.text == 'も' else t.idx
    rest = t.doc.text[start:start + 10]
    if re.match('[てで]も(いい|よい|良い|よろし|かまわ|構わ|ら|大丈夫|OK)', rest) or re.search('(どうし|と|たとえ[^。]{0,20})$', t.doc.text[max(start - 22, 0):start]):
        return False
    return not re.search('(にし|とし|なくし|につい|にとっ|によっ|に対し)$', t.doc.text[max(start - 3, 0):start])


def node_noni(doc):
    yield from R(r'(?<![もこそあど])ので(?!あ[るりっろ]|は|な|す|し|き)', finite)(doc)
    yield from R(r'(?<![もこそあど])のに(?!は|必要|便利|使|役|時間|かか|苦労|十分|ちょうど|大切|もっとも|最適)', finite)(doc)


def explanatory_n(t):
    if t.text in {'の', 'ん'}:
        following = text_of(after(t))
        if tag(t, '助詞-準体助詞') and predicate(prev(t)):
            return lemma_of(after(t)) in {'だ', 'です'}
        if t.text == 'の' and tag(t, '助詞-終助詞') and predicate(prev(t)):
            return following in {'？', '?'}
    return False


def passive(t):
    if t.lemma_ not in {'れる', 'られる'} or not tag(t, '助動詞'):
        return False
    main = prev(t)
    if main is None or main.lemma_ in {'せる', 'させる', '思う', '考える', '感じる', 'いらっしゃる', '思える'} or t.lemma_ == 'られる' and potential_rareru(t):
        return False
    return not re.search('[わかがさたなばまらせ]さ$', t.doc.text[max(t.idx - 2, 0):t.idx] if main.lemma_.endswith('す') and main.text.endswith('さ') and main.lemma_ in CAUSATIVE_SHORT else '')


CAUSATIVE_SHORT = set('待たす 行かす 飲ます 読ます 言わす 歌わす 書かす 働かす 持たす 立たす 聞かす 泣かす 踊らす 走らす 座らす 払わす 手伝わす 付き合わす 作らす 待たされる 聞かされる 言わされる 行かされる 飲まされる 読まされる 働かされる 持たされる 立たされる 歌わされる 書かされる 踊らされる'.split())
REQUEST = r'([てで](くだ|下さ|もら|貰|いただ|頂|ほしい|欲しい|くれ))'


# サ変 nouns whose させる only makes the verb transitive: nobody is made or let to act.
TRANSITIVIZED = set('乾燥 両立 実現 完成 発生 成功 充実 向上 発展 増加 減少 反映 定着 回復 安定 成立 発達 普及 変化 低下 上昇 悪化 改善 一致 統一'.split())


def causative(t):
    if t.lemma_ not in {'せる', 'させる'} or not tag(t, '助動詞', '動詞'):
        return False
    rest = t.doc.text[t.idx:t.idx + 12]
    main = prev(t)
    if lemma_of(main) in {'知る', '生じる', '生ずる'} or lemma_of(main) == 'する' and lemma_of(prev(main)) in TRANSITIVIZED or lemma_of(main) in TRANSITIVIZED:
        return False
    return not re.match(r'さ?せ(られ|' + REQUEST + ')', rest)


def giving(t):
    if not tag(t, '動詞'):
        return False
    if t.lemma_ in {'くれる', '呉れる', 'もらう', '貰う', 'さしあげる', '差し上げる'}:
        return not re.match('くれ[。！」]', t.text) 
    if t.lemma_ in {'あげる', '上げる'}:
        return t.text.startswith(('あげ', 'あが')) and (te(prev(t)) or text_of(prev(t)) in {'を', 'も'} and lemma_of(prev(t, 2)) not in {'声', '手', '顔', '例', '頭', '目', '腰', 'スピード'})
    return False


def te_state(doc):
    yield from iru(doc, True)
    for t in doc:
        if t.lemma_ in {'ある', '有る'} and te(prev(t)) and verb(prev(t, 2)):
            yield t.i


def te_followed(t, lemmas):
    return t.lemma_ in lemmas and te(prev(t)) and verb(prev(t, 2))


def oku_miru(t):
    if t.lemma_ == 'とく' and tag(t, '助動詞'):
        return True
    if te_followed(t, {'おく', '置く'}):
        return True
    return te_followed(t, {'みる', '見る'}) and t.text.startswith('み') and not re.match('て(は|も)', t.doc.text[prev(t).idx:])


def shimau(t):
    return t.lemma_ in {'ちゃう', 'じゃう', 'ちまう'} or te_followed(t, {'しまう', '仕舞う'})


def sou_appearance(t):
    return t.text == 'そう' and tag(t, '形状詞-助動詞語幹')


def hearsay(doc):
    for t in doc:
        if t.text == 'そう' and tag(t, '名詞-助動詞語幹') and finite(prev(t)):
            yield t.i
    yield from R(r'と(言|い)って(い)?(た|ました|いました)')(doc)
    yield from R(r'(?<=[るいただん])って(?=[。！？?」よ]|さ[。」])', test=lambda t, m: tag(t, '助詞'))(doc)


def conjecture(doc):
    yield from R(r'でしょう|だろう', test=lambda t, m: tag(t, '助動詞'))(doc)
    yield from R(r'かも(しれ|知れ)(な|ませ)|かも(?=[。」！…\n])')(doc)


def clause_end(doc, t):
    return re.match(r'(だ|です|でした|だった|である|だろう|でしょう)?(ね|よ|が|けど|し|な)?[。」！？、\n]|$', doc.text[t.idx + len(t.text):]) is not None


def evidential(doc):
    for t in doc:
        before = prev(t)
        if before is None:
            continue
        clause = re.split('[。！？\n]', doc.text[max(t.idx - 60, 0):t.idx])[-1]
        if 'まるで' in clause:
            continue
        if t.text in {'よう', 'みたい'} and predicate(before) and form(before).startswith(('終止形', '連体形')) and clause_end(doc, t):
            if re.match(r'.{2,3}(な|に)', doc.text[t.idx:]) is None:
                yield t.i
        elif t.lemma_ == 'らしい' and (predicate(before) or tag(before, '名詞', '形状詞') and re.match(r'らし(い|く|かった)(です)?[。」、！？が\n]', doc.text[t.idx:]) and clause_end(doc, t)):
            yield t.i


def purpose(doc):
    yield from R(r'ため(に)?(?!な[るっ])', lambda x: verb(x) and x.lemma_ not in {'れる', 'られる'} and form(x).startswith(('終止形', '連体形')), lambda t, m: not re.match('ため(だ|です|である)', t.doc.text[t.idx:]))(doc)
    yield from R(r'の(?P<k>ため)に', test=lambda t, m: tag(prev(t, 2) if t.i > 1 else None, '名詞-普通名詞-サ変'))(doc)
    yield from R(r'ように(?![なすし言い頼注伝祈思見見命])', lambda x: finite(x) and not past(x) and x.lemma_ not in {'いる', '居る', 'ある', 'てる', 'ます'}, lambda t, m: not re.search('(の|まるで[^。]*)$', t.doc.text[max(t.idx - 20, 0):t.idx]))(doc)


def comparison(doc):
    # より before ～ or a closing mark names a source ("from"), not a comparison
    yield from R(r'より(?!一層|よ[いく]|[～〜~）)」。\n]|$)', lambda x: predicate_or_noun(x), lambda t, m: tag(t, '助詞-格助詞'))(doc)
    yield from R(r'の(?P<k>ほう|方)が(?!いい|良い|よい|よろし)')(doc)
    yield from R(r'どちら(の(ほう|方))?が|どっち(の(ほう|方))?が|いちばん|一番(?!上|下|前|後|目)')(doc)


HONORIFIC = set('いらっしゃる おっしゃる 召し上がる めしあがる 参る まいる 申す もうす 伺う うかがう 存じる ご存じ なさる 拝見 拝聴 拝借 ご覧 おいで お越し 承る'.split())


def honorific_basic(doc):
    for t in doc:
        if t.lemma_ in HONORIFIC and not t.text.startswith(('いらっしゃい', 'なさい')):
            if t.text == '申し' and re.match('申し(込|訳|出)', doc.text[t.idx:]):
                continue
            if t.lemma_ in {'参る', 'まいる'} and not re.match('(参り|まいり)(ます|まし)', doc.text[t.idx:]):
                continue
            yield t.i
    for token, _ in matches(doc, r'[おご御](?P<k>[^、。\nをがは]{1,5}?)(に(な[るりっ]|なさ)|(し|す)(ます|まし|る|た)(?!い))', whole=False):
        head = prev(token)
        if tag(head, '接頭辞') and head.text in {'お', 'ご', '御'} and token.text != 'どり' and tag(token, '動詞', '名詞-普通名詞-サ変'):
            yield token.i


def accompanying(doc):
    yield from R(r'まま', past)(doc)
    yield from R(r'ないで(?!くだ|下さ|ほし|欲し|いい|よい|すむ|済|は|す|し[たょ]|もら|くれ|おく)', lambda x: verb(x))(doc)
    yield from R(r'ずに(?!は(いられ|おか|すま)|すむ|済)', lambda x: verb(x))(doc)


def nominalizer(doc):
    for t in doc:
        before = prev(t)
        if not (finite(before) and verb(prev(before) if past(before) or before.lemma_ == 'ない' else before)):
            continue
        following = text_of(after(t))
        if t.text == 'の' and tag(t, '助詞-準体助詞') and following in {'が', 'は', 'を', 'も', 'に'}:
            if not re.match('の(に|にも)', doc.text[t.idx:]):
                yield t.i
        elif t.text in {'こと', '事'} and following in {'が', 'は', 'を', 'も', 'に', 'で'}:
            if not re.match(r'(こと|事)(が(でき|出来|あ[るりっ]|な[いかく])|は(な[いかく]|あ[りる])|も(あ|な|でき)|に(す|し|な[るりっ])|でき)', doc.text[t.idx:]):
                yield t.i


def embedded_question(doc):
    yield from R(r'か(どう|否)か')(doc)
    yield from R(r'(何|なに|なん|誰|だれ|どこ|いつ|どう|どんな|どれ|どの|どちら|いくら|いくつ|なぜ)[^。、！？\n」]{0,25}?(?P<k>か)(?!どう|否)(を|は|が|も|、)?(、)?(わか|分か|判|知|し[らりっ]|覚え|聞|考え|教え|決め|調べ|忘れ|確か|尋ね|理解|想像|不明|気に)', test=lambda t, m: tag(t, '助詞'))(doc)


def yasui_sugiru(t):
    if t.lemma_ in {'やすい', 'にくい', 'づらい', '易い', '難い', '辛い'}:
        return stem(prev(t))
    return t.lemma_ in {'すぎる', '過ぎる'} and (stem(prev(t)) or adjective(prev(t)) or tag(prev(t), '形状詞'))


def compound(auxiliaries, lexical=None):
    """Verb stem + a second verb, written as two tokens or one."""
    def detect(doc):
        for t in doc:
            if t.lemma_ in auxiliaries and tag(t, '動詞') and stem(prev(t)):
                yield t.i
            elif lexical and tag(t, '動詞') and re.fullmatch(lexical, t.lemma_):
                yield t.i
    return detect


PHASES = compound({'始める', 'はじめる', '続ける', 'つづける', '終わる', 'おわる', '終える'}, r'.{2,}(始める|はじめる|続ける|つづける|終わる|終える)')

# N3


ONSET = '泣く 笑う 歩く 走る 降る 動く 叫ぶ 歌う 怒る 鳴く 鳴る 震える 燃える 騒ぐ 踊る 流れる 吹く しゃべる 喋る 話す'.split()


def onset(doc):
    for t in doc:
        if t.lemma_ in {'出す', 'だす'} and stem(prev(t)) and prev(t).lemma_ in ONSET:
            yield t.i
        elif re.fullmatch(r'(泣き|笑い|歩き|走り|降り|動き|叫び|歌い|怒り|鳴き|鳴り|震え|燃え|騒ぎ|踊り|流れ|吹き|しゃべり|喋り|話し)(出す|だす)', t.lemma_):
            yield t.i


def causative_passive(doc):
    for t in doc:
        if t.lemma_ in {'れる', 'られる'} and tag(t, '助動詞'):
            main = prev(t)
            if main is not None and (main.lemma_ in {'せる', 'させる'} or main.lemma_ in CAUSATIVE_SHORT):
                yield t.i
        elif t.lemma_ in CAUSATIVE_SHORT and t.lemma_.endswith('される'):
            yield t.i


def te_change(t):
    if t.lemma_ not in {'くる', '来る', 'いく', '行く'} or not te(prev(t)):
        return False
    main = prev(t, 2)
    return main is not None and (main.lemma_ in CHANGE or main.lemma_ in {'れる', 'られる'} or main.lemma_ == 'する' and lemma_of(prev(main)) in CHANGE)


CHANGE = set('なる 成る 増える 減る 変わる 進む 高まる 深まる 広がる 消える 生まれる 見える 聞こえる 育つ 強まる 弱まる 上がる 下がる 分かる わかる 慣れる 近づく 湧く 現れる 染まる 明ける 暮れる 冷える 温まる 伸びる 膨らむ 薄れる 衰える 発展 成長 変化 増加 減少 進化 発達 普及 定着 悪化 回復 してくる'.split())


def ba_hodo(doc):
    yield from R(r'(ば|なら)[^。、！？\n]{0,14}?(?P<k>ほど)')(doc)


def hodo_degree(t):
    if t.text not in {'ほど', 'くらい', 'ぐらい'} or not tag(t, '助詞', '名詞'):
        return False
    before = prev(t)
    if before is None or re.search(r'(ば|なら)[^。、]{0,14}$', t.doc.text[max(t.idx - 18, 0):t.idx]):
        return False
    if tag(before, '名詞-数詞', '接尾辞') or '助数詞' in before.tag_ or before.text in {'どれ', 'どの', 'いくら', 'この', 'その', 'あの', '円', '分', '時間', '年', '日', '人'}:
        return False
    if predicate(before) or before.text in {'それ', 'これ', 'あれ'}:
        return True
    return tag(before, '名詞', '代名詞') and re.match(r'(ほど|くらい|ぐらい)[^。]{0,25}?(ない|ません|なかった)', t.doc.text[t.idx:]) is not None


def likeness(doc):
    for t in doc:
        if t.text not in {'よう', 'みたい'}:
            continue
        clause = re.split('[。！？\n]', doc.text[max(t.idx - 60, 0):t.idx])[-1]
        before = prev(t)
        if 'まるで' in clause or 'かの' == doc.text[max(t.idx - 2, 0):t.idx]:
            yield t.i
        elif t.text == 'みたい' and tag(before, '名詞', '代名詞'):
            yield t.i
        elif t.text == 'よう' and text_of(before) == 'の' and lemma_of(prev(before)) not in {'次', '以下', '以上', '下記', '上記', '右', '左', 'いつも', '今', '前', '通常', '例', '図', '表'} and re.match('よう(な|に|だ|です)', doc.text[t.idx:]):
            yield t.i


def rashii_ppoi(doc):
    yield from R(r'らし(い|く|さ|かっ)', lambda x: tag(x, '名詞', '代名詞', '接尾辞'), lambda t, m: not re.match(r'らし(い|かった)(です)?[。」、！？が\n]', t.doc.text[t.idx:]))(doc)
    yield from R(r'(男|女|子供|子ども|春|夏|秋|冬|自分|学生|日本|人間)らし(い|く|さ)', whole=False)(doc)
    yield from R(r'っぽ(い|く|か)', whole=False)(doc)


def keigo(doc):
    yield from R(r'[てで](?P<k>いただ|頂)[かきくけこい]', test=lambda t, m: te(prev(t)))(doc)
    yield from R(r'[てで](?P<k>くださ|下さ)([るっらろ]|い(ま|ませ))', test=lambda t, m: te(prev(t)))(doc)
    yield from R(r'でいらっしゃ', whole=False)(doc)
    for t in doc:
        if t.lemma_ in {'いたす', '致す'} and (tag(prev(t), '名詞-普通名詞-サ変') or stem(prev(t))):
            yield t.i


def casual_talk(doc):
    yield from R(r'っけ(?=[。？?」！\n])')(doc)
    yield from R(r'じゃない(の)?(?=[！!])|じゃん(?=[。！？?」\n])')(doc)
    yield from R(r'って(?!言|い[うっいわえ]|思|おも|聞|呼|書|考)', lambda x: tag(x, '名詞', '代名詞'), lambda t, m: tag(t, '助詞-副助詞', '助詞-係助詞', '助詞-格助詞'))(doc)


def adversative_nagara(doc):
    yield from R(r'ながら', test=lambda t, m: t.i > 0 and (re.match('ながらも', t.doc.text[t.idx:]) or adjective(prev(t)) or tag(prev(t), '形状詞') or prev(t).lemma_ in {'いる', '居る', 'ある', '知る', 'ない', 'てる', '分かる', 'わかる', '持つ', '思う'}) and prev(t).lemma_ not in {'残念', '涙', '昔', '生まれる'} and not t.doc.text[t.idx - 2:t.idx].endswith('生れ'))(doc)
    yield from R(r'にもかかわらず|にも関わらず|にも拘らず', whole=False)(doc)


def nagara(t):
    if t.text != 'ながら' or not tag(t, '助詞-接続助詞') or not stem(prev(t)):
        return False
    return prev(t).lemma_ not in {'いる', 'ある', '居る', '知る', 'てる', '分かる', 'わかる', '残念'} and not re.match('ながら(も|の)', t.doc.text[t.idx:])


def discovery(doc):
    for t in doc:
        if (to_clause(t) or t.lemma_ == 'た' and t.text in {'たら', 'だら'} and predicate(prev(t))) and ends_past(doc, t.idx + len(t.text)):
            if not re.match('(と|たら)(いい|どう|言|いう|思|よかっ)', doc.text[t.idx:]) and not re.search('(によ|もしかし|(^|[。！？」\\n])(そう)?する)$', doc.text[:t.idx]):
                yield t.i


def suffix(lemmas, before=None):
    return tokens(lambda t: t.lemma_ in lemmas and (before is None or t.i > 0 and before(prev(t))))


plainV = lambda x: verb(x) and form(x).startswith(('終止形', '連体形'))
modifying = lambda x: finite(x) or text_of(x) in {'の', 'な', 'で'}

DETECTORS = {
    'n5-desu-masu': tokens(desu_masu),
    'n5-polite-past': R(r'まし(?=た)|でし(?=た)', test=lambda t, m: tag(t, '助動詞')),
    'n5-questions': question_uses,
    'n5-basic-particles': tokens(basic_particle),
    'n5-ni-de-particles': tokens(ni_de),
    'n5-kara-made': tokens(kara_made),
    'n5-demonstratives': tokens(demonstrative),
    'n5-existence': tokens(existence),
    'n5-counters': tokens(counter),
    'n5-adjectives': tokens(adjective_polite),
    'n5-te-adjective': tokens(te_adjective),
    'n5-adverb-form': tokens(adverb_form),
    'n5-likes-wants': tokens(likes_wants),
    'n5-tai': tokens(lambda t: t.lemma_ == 'たい' and tag(t, '助動詞') and stem(prev(t))),
    'n5-masenka': R(r'ませんか(?!ら)'),
    'n5-mashou': R(r'ましょう', test=lambda t, m: tag(t, '助動詞')),
    'n5-te-sequence': tokens(te_sequence),
    'n5-te-kudasai': R(r'(?<!ない)[てで](?P<k>ください|下さい)(?!ま)'),
    'n5-naide-kudasai': R(r'ないで(ください|下さい)', whole=False),
    'n5-te-iru': lambda doc: iru(doc, False),
    'n5-tari': tari,
    'n5-naru': tokens(naru),
    'n5-kara-reason': tokens(kara_reason),
    'n5-ga-contrast': tokens(ga_contrast),
    'n5-ni-iku': any_of(
        R(r'に(?=(行[かきくけこっ]|い[きくっ]|来|き[まて]|帰[らりるっ]|出か))', stem, lambda t, m: tag(t, '助詞-格助詞')),
        R(rf'({PURPOSE_NOUNS})(?P<k>に)(行|い[きくっ]|来|きま|出か)')),
    'n5-toki': R(r'(とき|時)(?!々|代|間|期)', lambda x: finite(x) or text_of(x) == 'の' or text_of(x) == 'な', lambda t, m: t.lemma_ in {'とき', '時'}),
    'n5-mae-ato': any_of(
        R(r'前(に|、|の)', lambda x: plainV(x) and not past(x)),
        R(r'(後|あと)(で|に|、|から)?', past, lambda t, m: t.text in {'後', 'あと'}),
        R(r'(?<![そこあ])の(?P<k>後|あと)(で|に|、)'),
        R(r'(食事|授業|試験|仕事|出発|旅行|結婚)の(?P<k>前)(に|、)')),
    'n5-nagara': tokens(nagara),
    'n5-mou-mada': mou_mada,
    'n5-plain-form': plain_form,

    'n4-noun-modifier': tokens(noun_modifier),
    'n4-potential': tokens(potential),
    'n4-experience': R(r'[ただ](?P<k>こと|事)(が|は|も)?(一度も|まだ)?(あ[るりっ]|な[いかく]|ありませ)', past, whole=False),
    'n4-volitional': volitional,
    'n4-obligation': R(r'(な(ければ|くては|くちゃ|いと)(な[らり]|いけ|だめ|ダメ)|なきゃ(?![っ])|なくちゃ(?!いけ)|ねば(な[らり])|なければと)', whole=False),
    'n4-permission': R(r'(?<!と)(?<!とっ)[てで](も(いい|よい|良い|よろし|かまわ|構わ|大丈夫|OK)|は(いけ|だめ|ダメ|ならな|ならず|なりませ))|(ちゃ|じゃ)(いけな|だめ|ダメ)', whole=False,
                      test=lambda t, m: permission(t, m)),
    'n4-hou-ga-ii': R(r'(ほう|方)が(いい|良い|よい|よかっ|よろし|安全)', lambda x: finite(x), whole=False),
    'n4-imperative': tokens(imperative),
    'n4-conditional-tara': conditional_tara,
    'n4-conditional-ba-nara': ba_nara,
    'n4-temo': tokens(temo),
    'n4-node-noni': node_noni,
    'n4-explanatory-n': tokens(explanatory_n),
    'n4-passive': tokens(passive),
    'n4-causative': tokens(causative),
    'n4-giving': tokens(giving),
    'n4-te-state': te_state,
    'n4-te-oku-miru': tokens(oku_miru),
    'n4-te-shimau': tokens(shimau),
    'n4-sou-appearance': tokens(sou_appearance),
    'n4-hearsay': hearsay,
    'n4-conjecture': conjecture,
    'n4-evidential': evidential,
    'n4-purpose': purpose,
    'n4-change-decision': any_of(R(r'ように(な[らりるっれ]|し[てたま]|する|しよ)', finite, whole=False),
                                 R(r'こと(に(し[てたまよ]|する))', lambda x: finite(x) and not past(x))),
    'n4-comparison': comparison,
    'n4-honorifics-basic': honorific_basic,
    'n4-accompanying-state': accompanying,
    'n4-bakari': R(r'(?<=[ただてで])ばかり(?!に)', lambda x: past(x) or te(x)),
    'n4-nominalizer': nominalizer,
    'n4-embedded-question': embedded_question,
    'n4-yasui-sugiru': tokens(yasui_sugiru),
    'n4-aspect-phases': PHASES,

    'n3-causative-passive': causative_passive,
    'n3-causative-request': R(r'(さ)?せ[て](?=(くだ|下さ|もら|貰|いただ|頂|ほしい|欲しい|くれ))', whole=False),
    'n3-you-to-suru': R(r'と(?=(し[てたまな]|する|すれ|した))', lambda x: verb(x) and form(x) == '意志推量形'),
    # Only verbs whose 出す means an onset: 思い出す, 取り出す and 作り出す are other words.
    'n3-aspect-dasu': onset,
    'n3-te-kuru-iku': tokens(te_change),
    'n3-reported-request': R(r'ように(?=(言[いうっわえ]|いっ|いわ|いい|頼[みんむま]|たの[みん]|伝え|注意|命じ|お願いし))', finite),
    'n3-te-hoshii': R(r'(?<=[てで])(ほし|欲し)(い|く|かっ)'),
    'n3-hazu': R(r'はず(?!れ|み|し)', modifying),
    'n3-beki': R(r'べ(き|きで)(?!る)', whole=False),
    'n3-ni-chigainai': R(r'に(違いな|ちがいな|違いありませ|ちがいありませ|決まって|きまって|決まってる)', test=lambda t, m: not re.search('(で|と|ように|会議)$', t.doc.text[max(t.idx - 3, 0):t.idx])),
    'n3-wake-ga-nai': R(r'(わけ|訳)(が|は)?(な[いく]|ありませ)(?!と)|っこな[いく]', lambda x: finite(x) or text_of(x) in {'の', 'な'}, whole=False),
    'n3-to-wa-kagiranai': R(r'とは(限|かぎ)(らな|らず|りませ)|からと(いって|言って)|からって', whole=False),
    'n3-shikanai': R(r'しか(な[いくか]|ありませ)', lambda x: plainV(x) and not past(x)),
    'n3-you-na-simile': likeness,
    'n3-rashii-ppoi': rashii_ppoi,
    'n3-gachi-gimi': R(r'がち(?!が|ゃ|り|ん)|気味(?!が|の悪|悪)', lambda x: tag(x, '名詞', '動詞')),
    'n3-darake': R(r'だらけ', whole=False),
    'n3-okage-sei': R(r'(おかげ|お陰)(で|だ|です|か|さま)?|(?<=[のたないる])せい(で|だ|です|か|に)', whole=False),
    'n3-uchi-ni': R(r'(うち|内)(に|は)(?!帰|来|遊|は)', lambda x: finite(x) or text_of(x) in {'の', 'な'}, lambda t, m: not re.search('(私|僕|ぼく|君|自分|さん|人|[0-9０-９つ])の$', t.doc.text[max(t.idx - 5, 0):t.idx])),
    'n3-tabi-ni': R(r'(たび|度)に', modifying),
    'n3-discovery-to-tara': discovery,
    'n3-regret-ba-yokatta': R(r'(ば|たら)(よかっ|良かっ)|ば(いい|よい|良い)(のに|のだが|んだが|のにな)|なきゃよかっ', whole=False),
    'n3-kawari-ni': R(r'(かわり|代わり|代り)に', modifying),
    'n3-hodo-degree': tokens(hodo_degree),
    'n3-ba-hodo': ba_hodo,
    'n3-sae': tokens(lambda t: t.text == 'さえ' and tag(t, '助詞')),
    'n3-emotion-overflow': R(r'[てで](しょうがな|仕様がな|しかたがな|仕方(が)?な|たまらな|仕方ありませ)|ずにはいられ|ないではいられ|[てで]仕方が', whole=False),
    'n3-ni-totte': R(r'にとって'),
    'n3-ni-yotte-taishite': R(r'に(ついて|つき(?=まして|、)|対し|対する|よって|より(?![もは])|よる(?!と))', test=lambda t, m: tag(prev(t) if t.i else None, '名詞', '代名詞', '接尾辞', '助詞-準体助詞', '補助記号')),
    'n3-tokoro-timing': R(r'ところ(だ|です|でし|だっ|に|へ|を|な[のん])', plainV),
    'n3-honorific-keigo': keigo,
    'n3-casual-talk': casual_talk,
    'n3-wake-niwa': R(r'(わけ|訳)に(は|も)(いか|ゆか|いき|参り)', whole=False),
    'n3-koto-wa-nai': R(r'(こと|事)は(な[いく]|ありませ)', lambda x: plainV(x) and not past(x) and x.lemma_ not in {'れる', 'られる'}),
    'n3-kiru-kake': any_of(compound({'切る', 'きる'}, r'(使い|食べ|読み|売り|疲れ|走り|出し|言い|やり|信じ|数え|飲み|登り|分かり|わかり)(切る|きる)'),
                           R(r'(?<=[べみりにいきしち])かけ(の|だ|です|て[いあ]|た)', stem, lambda t, m: prev(t).lemma_ not in {'話す', '呼ぶ', '働く', '出る', '追う', '問う', '語る', '見る', '押す'})),
    'n3-kuseni': R(r'くせに', whole=False),
    'n3-ppanashi': R(r'っぱなし', whole=False),

    'n2-zaru-wo-enai': R(r'ざるを(得|え)', whole=False),
    'n2-kagiri': R(r'(限り|かぎり)(?!だ|です|な[いく])', lambda x: finite(x) or text_of(x) in {'の', 'な'}, lambda t, m: not re.search('(の|た)$', t.doc.text[max(t.idx - 1, 0):t.idx])),
    'n2-wake': R(r'(わけ|訳)(だ|です|である|では|じゃ|で[、あ])(?!け)', modifying),
    'n2-kanenai': R(r'かねな(い|く)|かねませ|(おそれ|恐れ|虞)(が|も)(ある|あり|あっ)', whole=False),
    'n2-gatai-kaneru': any_of(suffix({'がたい', '難い'}, stem), R(r'がたい|がたく', stem), R(r'かね(る|ます|ました|て(い|、)|た)(?!い)', stem)),
    'n2-you-ga-nai': R(r'よう(が|も|の)(な[いくか]|ありませ)', stem),
    'n2-tsutsu': R(r'つつ(?!じ|ま)', stem),
    'n2-monono': R(r'(とはいう|とは言う)?ものの(?!な)', finite),
    'n2-nimo-kakawarazu': adversative_nagara,
    'n2-nishitewa-warini': R(r'にしては(?!いけ|なら|どう)|(わり|割)(に(は)?|と)(?=[^合])', test=lambda t, m: tag(prev(t) if t.i else None, '名詞', '動詞', '形容詞', '助動詞', '形状詞') or text_of(prev(t) if t.i else None) == 'の'),
    'n2-dokoroka': R(r'どころ(か|で(は|も)?な|じゃな)', whole=False),
    'n2-dake-ni-atte': R(r'だけ(あって|に(?=[、あ]))', lambda x: finite(x) or tag(x, '名詞')),
    'n2-bakari-ni': R(r'ばかりに(?!な)', lambda x: past(x) or text_of(x) in {'たい', 'ない'}),
    'n2-kara-koso': R(r'からこそ', whole=False),
    'n2-karaniwa-ijou': R(r'からには|以上(は|、)', finite),
    'n2-mono-excuse': any_of(R(r'(もの|もん)(だから|ですから|で、)', finite), R(r'(もの|もん)(?=[。！」]|だ[。」]$)', lambda x: finite(x) and (x.lemma_ in {'だ', 'です', 'ん', 'ない'} or x.text == 'ん'), lambda t, m: tag(t, '助詞-終助詞'))),
    # もの after という, ような or a past is mostly the noun "thing"; ことだ after a topic は says what something is.
    'n2-monoda': any_of(R(r'(もの|もん)(だ|です|ですね|ですねえ)(?=[。！」ねよなあ])', lambda x: finite(x) and not past(x) and x.lemma_ not in {'だ', 'です', 'いう', 'という'}),
                        R(r'(こと|事)だ(?!から|ろ|っ|が)(?=[。よね」])', lambda x: plainV(x) and not past(x) and x.lemma_ not in {'いう', 'という'},
                          lambda t, m: 'は' not in re.split('[。！？「\\n]', m.string[:m.start()])[-1])),
    'n2-monoka': R(r'(もの|もん)か(?=[。！」\n]|よ)', finite),
    'n2-mono-nara': R(r'(もの|もん)なら', finite),
    'n2-kurai-nara': R(r'(くらい|ぐらい)なら', plainV),
    'n2-naikoto-niwa': R(r'ないことには|[てで]からで(ないと|なければ)|[てで]からじゃないと', whole=False),
    'n2-tatoe-toshitemo': any_of(R(r'たとえ(?!ば|る|て|ら|話)[^。\n]{0,25}?(ても|でも|とも)', test=lambda t, m: tag(t, '副詞')), R(r'(とし|にし)ても', finite)),
    'n2-sue-ageku': R(r'(末(に|の)?|あげく|挙句|挙げ句)', lambda x: past(x) or text_of(x) == 'の' and tag(prev(x) if x.i else None, '名詞-普通名詞-サ変')),
    'n2-shidai-uede': any_of(R(r'次第(?!に|で(す|は)?[。、])', stem), R(r'(上|うえ)で(?!は)', lambda x: past(x) or text_of(x) == 'の' and tag(prev(x) if x.i else None, '名詞-普通名詞-サ変'))),
    'n2-quick-succession': R(r'かと(思うと|思ったら|おもうと|思えば)|か[^。、]{1,8}?ないかのうち', whole=False),
    'n2-irai': R(r'(?<=[てで])以来', whole=False),
    'n2-totan': R(r'(とたん|途端)', past),
    'n2-kiri': R(r'(?<=[ただ])(きり|っきり)', past),
    'n2-amari': R(r'あまり(に|の)?(?![なあ])', lambda x: text_of(x) == 'の' or finite(x), lambda t, m: t.i > 1 and (finite(prev(t)) or tag(prev(t, 2), '名詞'))),
    'n2-nuku': compound({'抜く', 'ぬく'}, r'(生き|耐え|守り|やり|考え|走り|知り|戦い|困り|悩み)(抜く|ぬく)'),
    'n2-ge': any_of(tokens(lambda t: t.text == 'げ' and tag(t, '接尾辞')), tokens(lambda t: re.fullmatch(r'(楽し|悲し|寂し|さびし|苦し|嬉し|うれし|不安|満足|得意|恥ずかし|懐かし|自慢|意味あり|訳あり|心配|自信)げ', t.text) is not None)),
    'n2-tate-burui': any_of(tokens(lambda t: t.text == 'たて' and tag(t, '接尾辞') and stem(prev(t))), R(r'(焼き|炊き|揚げ|でき|出来|取れ|採れ|生まれ|入社し|覚え|作り)たて', whole=False), tokens(lambda t: t.lemma_ in {'ぶる', '大人ぶる', '偉ぶる', '上品ぶる'} and (tag(t, '接尾辞') or t.lemma_ != 'ぶる'))),
    'n2-wo-megutte': R(r'をめぐ|を巡(っ|る(?=[^。]{0,8}(問題|議論|争|論)))', whole=False),
    'n2-ippou-hanmen': R(r'(一方(?!だ|です|的|通行)|反面|半面)', lambda x: finite(x) or text_of(x) in {'の', 'な', 'ある'}, lambda t, m: text_of(prev(t)) != 'の'),
    'n2-nitsure': any_of(R(r'に(つれ(て|、)|したがって|従って|従い|したがい)', finite), R(r'とともに|と共に', lambda x: finite(x) or lemma_of(x) in {'増加', '減少', '発展', '成長', '変化', '発達', '普及', '進歩', '経過', '進行', '上昇'})),
    'n2-ni-suginai-hoka': R(r'に(すぎ(な|ず|ませ)|過ぎ(な|ず|ませ)|ほかならな|ほかならず|他ならな|他ならず|ほかなりませ)', whole=False),
    'n2-tsumori-koto-ni': any_of(R(r'つもりで', past), R(r'ことに(する|し[てたよ])', past)),
    'n2-te-naranai': R(r'[てで]ならな(い|かっ)', whole=False, test=lambda t, m: t.text in {'て', 'で'} and predicate_or_noun(prev(t)) and not re.search('なく$', m.string[max(m.start() - 2, 0):m.start()]) and (te(t) or tag(prev(t), '形状詞'))),

    'n1-ya-inaya': any_of(R(r'や否や|やいなや|が早いか', whole=False), R(r'なり(?=、)', lambda x: plainV(x) and not past(x), lambda t, m: tag(t, '助詞', '副詞'))),
    'n1-sobakara': R(r'そばから', finite),
    'n1-ga-saigo': R(r'が最後', past),
    'n1-kato-omoikiya': R(r'と(思|おも)いきや', whole=False),
    'n1-nagara-ni': R(r'ながら(に|の)(?!して)', test=lambda t, m: lemma_of(prev(t)) in {'涙', '昔', '生まれる', '居る', 'いる', '生まれ'}),
    'n1-tsu-tsu': R(r'(行き|持ち|抜き|浮き|追い|差し|押し|組み|見え)つ(戻り|持た|抜かれ|沈み|追われ|さされ|押され|ほぐれ|隠れ)', whole=False),
    'n1-tomonaku': R(r'ともな(く|しに)(?!な)', whole=False),
    'n1-gatera': R(r'がてら|かたがた(?!の)|(?<=[るの])かたわら(?!に)', whole=False),
    'n1-tekara-toiumono': R(r'[てで]からというもの', whole=False),
    'n1-wo-kawakiri': R(r'を(皮切り|かわきり)', whole=False),
    'n1-toatte': R(r'とあって|こととて', finite),
    'n1-yue': R(r'(?<![なにわ縁])(ゆえ|故)(に|の|、|だ|で)', test=lambda t, m: t.lemma_ in {'ゆえ', '故', 'ゆえに', '故に', 'それゆえ'}, whole=False),
    'n1-beku': any_of(R(r'べく(?!も)', lambda x: plainV(x) or text_of(x) == 'す', whole=False), R(r'んがため', whole=False)),
    'n1-bekarazu': R(r'べから(ず|ざる)|まじき', whole=False),
    'n1-gotoki': R(r'ごと(く|き|し)(?![ら])', test=lambda t, m: t.lemma_ in {'ごとし', '如し', 'ごとく', 'ごとき'} or text_of(prev(t)) == 'の'),
    'n1-nbakari': R(r'んばかり', lambda x: verb(x) and form(x).startswith('未然形'), whole=False),
    'n1-meku': tokens(lambda t: (t.lemma_ == 'めく' and tag(t, '接尾辞')) or t.lemma_ in {'春めく', '秋めく', '謎めく', '冗談めく', '皮肉めく', '言い訳めく'}),
    'n1-zukume-mamire': R(r'まみれ|ずくめ', whole=False),
    'n1-sura': tokens(lambda t: t.text in {'すら', 'だに'} and tag(t, '助詞')),
    'n1-wa-oroka': R(r'はおろか|もさることながら', whole=False),
    'n1-tomo-nareba': any_of(R(r'ともなる(と)|ともなれば', whole=False), tokens(lambda t: t.text == 'たる' and tag(prev(t) if t.i else None, '名詞'))),
    'n1-narade-wa': R(r'ならでは', whole=False),
    'n1-iedomo': R(r'と(いえども|言えども|はいえ|は言え)', whole=False),
    'n1-uga-maiga': any_of(R(r'(よ|ろ|こ|ご|そ|と|も|お)うが(?![なで])|まい(が|と)(?!な)', whole=False), R(r'(?<!の)であれ(?!ば)(?=[、…]|[^。]{0,12}であれ)', whole=False), R(r'(?<=う)と(?=[^。]{0,15}まいと)')),
    'n1-tokorode': R(r'(?<=[ただ])ところで', past),
    'n1-soremade': R(r'ばそれまで|(?<=[る])までだ(?=[。よが」])|(?<=た)までだ(?=[。よ」])', whole=False),
    'n1-nimo-nai': R(r'(よう|おう|こう|そう|とう|のう|もう|ろう|ぼう|ごう)にも[^。、]{1,10}?な[いく]|(泣く|言う|引くに|やめる|笑う|寝る)に[泣言引や笑寝]', whole=False),
    'n1-wo-yogi': R(r'を?余儀なく', whole=False),
    'n1-zuniwaokanai': R(r'(ずには|ないでは)(おか|置か|すま|済ま)', whole=False),
    'n1-wo-yoso-ni': R(r'をよそに|をものともせ', whole=False),
    'n1-kirai-shimatsu': R(r'きらいが(ある|あり|あっ)|始末(だ|です|で[。、]|であ)', test=lambda t, m: finite(prev(t)) or text_of(prev(t)) == 'の'),
    'n1-toittara': R(r'といったら(な[いか]|ありゃし|ありはし|ありませ)|(極ま(りな|る|って(いる)?)|きわま(りな|る))|の至り|(?<=[いなの])限り(だ|です)', whole=False),
    'n1-tokitara-monowo': any_of(R(r'ときたら(?!、?いい)', lambda x: tag(x, '名詞', '代名詞', '接尾辞')), R(r'ものを(?=[。、…])', finite)),
    'n1-janaiarumaishi': R(r'(じゃ|では|でも|や)あるまいし', whole=False),
    'n1-naimademo': R(r'ないまでも', whole=False),
    'n1-nakushite': R(r'なくして(は)?(?![いしまみ])|あっての', whole=False, test=lambda t, m: tag(prev(t) if t.i else None, '名詞', '代名詞', '接尾辞')),
    'n1-nari-ni': R(r'なり(に|の)', lambda x: tag(x, '名詞', '代名詞', '接尾辞', '形容詞'), lambda t, m: tag(t, '助詞', '接尾辞') and lemma_of(prev(t)) not in {'いい', 'お', 'わけ'}),
    'n1-tewa-miseru': R(r'[てで](?P<k>みせる|みせます|みせよう|やる(?=[。！ぞ」よ])|やろう(?=[。！ぞ」]))', test=lambda t, m: te(prev(t))),
}
UNMEASURED = {}
PRECISION = {name: (right, 12) for right, names in (
    (12, '''n4-imperative n4-comparison
n5-desu-masu n5-polite-past n5-basic-particles n5-kara-made n5-demonstratives n5-existence
n5-counters n5-adjectives n5-adverb-form n5-likes-wants n5-tai n5-mashou n5-te-kudasai n5-tari
n5-naru n5-kara-reason n5-ni-iku n5-toki n5-nagara n5-plain-form n4-noun-modifier n4-potential
n4-experience n4-permission n4-conditional-tara n4-temo n4-node-noni n4-explanatory-n n4-passive
n4-giving n4-te-oku-miru n4-te-shimau n4-sou-appearance n4-hearsay n4-purpose n4-change-decision
n4-honorifics-basic n4-nominalizer n4-embedded-question n4-yasui-sugiru n4-aspect-phases
n3-you-to-suru n3-te-kuru-iku n3-you-na-simile n3-hodo-degree n3-ni-yotte-taishite'''),
    (11, '''n5-questions n5-te-sequence n4-volitional n4-obligation n4-conditional-ba-nara
n4-te-state n4-conjecture n4-accompanying-state n3-discovery-to-tara'''),
    (10, '''n5-ni-de-particles n5-te-adjective n5-te-iru n5-ga-contrast'''),
) for name in names.split()}
BELOW = {'n4-volitional': (6, 6), 'n4-comparison': (6, 6), 'n4-honorifics-basic': (5, 5)}
