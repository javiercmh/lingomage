#!/usr/bin/env python3
"""Collects whole human-graded Russian reading texts for ranges.mjs (development only; needs `pip install pymupdf`).

Usage: python scripts/word-levels/russian-texts.py .reference-texts

Writes .reference-texts/levelled/ru.json: [{id, level, source, text}]. Sources stay local and are never committed:
- MSU Media Library (catalogue.irlc.msu.ru), whole RKI reading texts at A1 to B2 (ru/msu-media/).
- SPbGU official state TRKI exams (testingcenter.spbu.ru), "Чтение" reading passages at B2, C1 and C2 (ru/spbu-trki/).
- Four texts from two C2 sample exams of the University of Warsaw (jezyki.obce.uw.edu.pl), picked by hand into
  ru/warsaw/C2.json.
- The passages of at least 40 words in the three SPbGU A1 samples (A1_demo, A1_demo_v2, TEU), picked by hand into
  ru/spbu-trki/A1.json, because they are short and one sample is a scan with a faulty text layer.
"""
import collections
import html
import json
import re
import sys
from pathlib import Path

import pymupdf

RU = re.compile(r'[А-Яа-яЁё]')
MSU_STOP = re.compile(r'^(?:Ответьте на вопросы|Вопросы|Задания|После текста|Расскажите|Обсудите|Проверьте себя|1\.\s)', re.I)
HEADER_LINE = re.compile(
    r'^(?:СПбГУ\.|Тест по русскому языку|Типовые тесты по русскому|II СЕРТИФИКАЦИОННЫЙ|Субтест\s*\d*\.?\s*Чтение|'
    r'Демонстрационный|вариант\.?$|ЧАСТЬ\s*\d+|ОБРАЗЕЦ$|О$|Б$|Р$|А$|З$|Е$|Ц$|\d{1,3}$)',
    re.I,
)
INSTRUCTION = re.compile(
    r'^(?:Инструкция|Время выполнения|Вам (?:предъявляется|будет предъявлен)|правильное\.$|ответьте на вопросы после|Ваша задача|Внесите|Прочитайте (?:текст|отрывок|статью|интервью|рецензию)|'
    r'Выберите правильный|При выполнении|Результаты |Задания на следующей странице|Вы можете пользоваться|Словарь)',
    re.I,
)
QUESTION_START = re.compile(
    r'^(?:Задани[ея]\s*\d|(?:\d{1,2})\.\s+(?:[А-ЯЁ«"]|Выберите|Определите|Укажите|Закончите)|[АБВГA-D]\)\s|[АБВГ]\.\s)',
)
# A line that names the tasks of the text below it: "Задания 4 – 7. Прочитайте Текст 2."
TASK_HEADING = re.compile(r'^Задани[ея]\s*\d+(?:\s*[-–—]\s*\d+)?\.?\s*Прочитайте', re.I)
INSTRUCTION_END = re.compile(r'инструкцией\.?$', re.I)
NUMBERED = re.compile(r'^\d{1,2}\.(?:\s+(?=[А-ЯЁ«"–—])|$)')
OPTION = re.compile(r'^\(?[АБВГA-D]\)')
MIN_PARAGRAPH = 25


def numbered_text(lines, at):
    """Whether the numbered line at `at` belongs to the text (parts to put in order, clauses of a law, gaps in an
    interview) and not to its questions. A question is short or has answers to choose from; so a number belongs to the
    text if this item, or a later one before the next task, runs on for many words without answers.
    """
    words = None
    for line in lines[at:]:
        if TASK_HEADING.match(line):
            break
        if NUMBERED.match(line):
            if words is not None and words >= MIN_PARAGRAPH:
                return True
            words = 0
            line = NUMBERED.sub('', line)
            if line.startswith('Прочитайте'):
                words = None
        if OPTION.match(line):
            words = None
        if words is not None:
            words += len(line.split())
    return words is not None and words >= MIN_PARAGRAPH


def dehyphenate(text):
    text = re.sub(r'\xad\s*', '', text)
    # Older TRKI PDFs encode line-wrap hyphens as '$' or '%' before whitespace and intra-word hyphens as '$'/'%'.
    text = re.sub(r'(?<=[а-яёА-ЯЁ])[-$%]\s*\n\s*(?=[а-яё])', '', text)
    text = re.sub(r'(?<=[а-яё])[$%](?=[а-яё])', '-', text)
    text = re.sub(r'\.{5,}', ' ', text)
    return text


def msu_texts(folder):
    base = folder / 'ru' / 'msu-media'
    if not base.exists():
        return
    for level in ('a1', 'a2', 'b1', 'b2'):
        lvl_dir = base / level
        if not lvl_dir.exists():
            continue
        for path in sorted(lvl_dir.glob('*.html')):
            raw = path.read_text(encoding='utf-8', errors='ignore')
            main = re.search(r'(?is)<main[^>]*>(.*?)</main>', raw)
            if not main:
                continue
            ps = [re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', p))).strip() for p in re.findall(r'(?is)<p[^>]*>(.*?)</p>', main[1])]
            ps = [p for p in ps if p and not p.startswith('Array (')]
            start = next((i + 1 for i, p in enumerate(ps) if re.search(r'читайте текст', p, re.I)), 0)
            body = []
            for p in ps[start:]:
                if MSU_STOP.match(p) and len(body) >= 2:
                    break
                body.append(p)
            if start == 0:
                body = [p for p in body if len(p.split()) >= 6]
            text = '\n'.join(body).strip()
            if len(RU.findall(text)) >= 200 and len(text.split()) >= 50:
                yield {'id': f'ru-msu-{level}-{path.stem}', 'level': level.upper(), 'source': 'msu-media', 'text': text}


def trki_reading_passages(folder):
    base = folder / 'ru' / 'spbu-trki'
    if not base.exists():
        return
    for pdf in sorted(base.glob('[BC][21]_*.pdf')):
        level = pdf.name[:2]
        if level not in ('B2', 'C1', 'C2'):
            continue
        doc = pymupdf.open(pdf)
        in_reading = False
        pages = []
        for pg in doc:
            t = pg.get_text('text')
            if re.search(r'ОГЛАВЛЕНИЕ|Обращение к тестируемому|Предисловие', t):
                continue
            if re.search(r'СУБТЕСТ\s*\d*\.?\s*ЧТЕНИЕ|Субтест\s*«?Чтение»?', t, re.I):
                in_reading = True
            elif in_reading and re.search(
                r'СУБТЕСТ\s*\d*\.?\s*(?:ПИСЬМО|АУДИРОВАНИЕ|ГОВОРЕНИЕ|ЛЕКСИКА|РАБОЧИЕ МАТРИЦЫ|МАТРИЦА)',
                t,
                re.I,
            ):
                in_reading = False
            if in_reading:
                pages.append(t)
        if not pages:
            continue
        full = dehyphenate('\n\n'.join(pages))
        # Split on "Текст N" or "ЧАСТЬ N" blocks and keep prose paragraphs before questions start.
        blocks = re.split(r'(?m)^(?=(?:Текст\s+\d+|ЧАСТЬ\s+\d+)\b)', full)
        part_num = 0
        for block in blocks:
            lines = [line.strip() for line in block.splitlines()]
            cleaned = []
            in_q = in_task = False
            for at, line in enumerate(lines):
                if not line:
                    if cleaned and cleaned[-1] != '':
                        cleaned.append('')
                    continue
                if TASK_HEADING.match(line):
                    in_q, in_task = False, True
                if in_task:
                    # The instruction runs over up to three lines.
                    in_task = not INSTRUCTION_END.search(line) and any(INSTRUCTION_END.search(item) for item in lines[at:at + 4])
                    continue
                if HEADER_LINE.match(line) or re.match(r'^Текст\s+\d+\.?$', line, re.I):
                    continue
                if INSTRUCTION.match(line):
                    continue
                if NUMBERED.match(line):
                    in_q = in_q or not numbered_text(lines, at)
                    line = NUMBERED.sub('', line)
                    if not line:
                        continue
                elif QUESTION_START.match(line):
                    in_q = True
                    continue
                if in_q:
                    continue
                cleaned.append(line)
            # Rejoin wrapped lines within paragraphs.
            paras, buf = [], []
            for line in cleaned:
                if not line:
                    if buf:
                        paras.append(' '.join(buf))
                        buf = []
                else:
                    if buf and re.search(r'[.!?…»"]$', buf[-1]) and re.match(r'^[А-ЯЁ«—–]', line):
                        paras.append(' '.join(buf))
                        buf = [line]
                    else:
                        buf.append(line)
            if buf:
                paras.append(' '.join(buf))
            # Drop short non-sentence headings/captions and exam-instruction blocks.
            paras = [re.sub(r'\s+', ' ', p).strip() for p in paras if len(RU.findall(p)) >= 25]
            text = '\n'.join(paras)
            if re.search(r'Тест состоит из|На листе с матрицей|ОГЛАВЛЕНИЕ|субтест\s*\d|время выполнения теста', text[:300], re.I):
                continue
            words = len(text.split())
            if words >= 100 and len(RU.findall(text)) >= 400:
                part_num += 1
                yield {'id': f'ru-trki-{pdf.stem}-{part_num:02}', 'level': level, 'source': 'spbu-trki', 'text': text}


def picked_passages(folder):
    for name in ('spbu-trki/A1.json', 'warsaw/C2.json'):
        file = folder / 'ru' / name
        if file.exists():
            yield from json.loads(file.read_text(encoding='utf-8'))


if __name__ == '__main__':
    root = Path(sys.argv[1])
    items = [*msu_texts(root), *trki_reading_passages(root), *picked_passages(root)]
    kept = list({(it['level'], it['text'][:200]): it for it in items}.values())
    out = root / 'levelled' / 'ru.json'
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(kept, ensure_ascii=False), encoding='utf-8')
    counts = collections.Counter((it['source'], it['level']) for it in kept)
    for k in sorted(counts):
        print(f'{k[0]:12s} {k[1]}: {counts[k]}')
    print('Total:', len(kept))
