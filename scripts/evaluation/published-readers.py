#!/usr/bin/env python3
"""Turns downloaded graded readers into one file for `node scripts/story-benchmark.mjs readers` (development only;
needs curl and `pip install pymupdf`).

Usage: python scripts/evaluation/published-readers.py .reference-texts

The texts stay in that folder, are never committed and must not be passed on; only numbers measured on them are kept in
docs/evaluation/generation-tests/story-benchmark/reference/readers.json. Japanese needs levelled/ja.json first
(scripts/word-levels/japanese-readers.py). Missing pages are downloaded, slowly. Sources:
- German: Spaß am Lesen Verlag, free sample chapters of novels in Einfache Sprache, the publisher's levels A1 to B1.
- Spanish: CEPE-UNAM, Serie de lecturas graduadas, A1 to C1; and Centro Virtual Cervantes, Lecturas paso a paso,
  passages of published graded readers in three levels of its own.
- English: VOA Learning English, American Stories: classic stories retold for learners, one undivided level;
  Open Oregon Pressbooks ESL readers (CC BY 4.0, A1 and A1-A2); and Paul Nation's Mid-Frequency Readers
  (4000, 6000 and 8000 word families, fiction only, dropped into open-readers/nation/).
- Russian: the reading room of the Pushkin Institute's "Русский язык для наших детей", A1 to B2; and RuAdapt (A2 and B1),
  fiction adapted for learners by Zlatoust, published as shuffled paragraphs with a level each.
- Japanese: NPO Tadoku and KC Yomuyomu (from levelled/ja.json); JGR Sakura NoRuby EPUBs and saved reader MHT/MHTML pages (jp/JGR Sakura/, levels A to H);
  Tadoku no Hiroba "Chotto Stories" non-ruby PDFs (jp/tadoku-info/, levels L1 to L4, logic puzzles excluded); and
  Tongari Books (jp/tongari/feed.xml, levels L3 to L5).
- French: EasyReaders, free sample chapters of short stories, the publisher's levels A1 and A1-A2; and Storybooks UK,
  children's storybooks of African Storybook (CC BY), in its own levels 1 to 5.
"""
import collections
import csv
import email
import gzip
import html
import json
import re
import subprocess
import sys
import time
import unicodedata
import urllib.parse
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

import pymupdf

SPASS = 'https://einfachebuecher.de/sitemap.xml'
UNAM = 'https://cdn.cepe.unam.mx/website/publish/pdf/publicaciones/LecGrad{}.pdf'
UNAM_LEVELS = ['A1', 'A2', 'B1', 'B1', 'B2', 'B2', 'B2', 'C1']
PUSHKIN = 'https://rus4chld.pushkininstitute.ru'
CERVANTES = 'https://cvc.cervantes.es/aula/lecturas/'
VOA = 'https://learningenglish.voanews.com'
RUADAPT = 'https://raw.githubusercontent.com/Digital-Pushkin-Lab/RuAdapt/HEAD/Adapted_literature/zlatoust_paragraph_aligned_with_CATS.csv'
VOA_STORIES = r'/a/[^"]*(?:american-stor|part-(?:one|two|three|four)|poe|hawthorne|henry|twain|bierce|crane|london|harte|irving)[^"]*\.html'
MOST_STORIES, RU_WORDS = 60, 300
EASYREADERS = 'https://easyreaders.org/wp-content/uploads/2016/'
# Sample chapter of each French title and the level printed in it.
EASYREADERS_SAMPLES = {
    'coup-de-ciseaux': ('11/Coup-de-ciseaux-SAMPLE.pdf', 'A1'),
    'la-surprise': ('11/La-surprise-SAMPLE.pdf', 'A1'),
    'monique': ('09/Monique_sample_chapter.pdf', 'A1'),
    'le-restaurant': ('09/Le_restaurant_sample_chapter.pdf', 'A1-A2'),
    'le-jongleur': ('09/Le_jongleur_sample_chapter.pdf', 'A1-A2'),
    'mystere-au-cirque-fournier': ('11/Mystère-au-Cirque-Fournier-SAMPLE.pdf', 'A1-A2'),
}
STORYBOOKS = 'https://global-asp.github.io/storybooks-uk/stories/fr/'
# Essays and reports among the passages, and VOA pages about the writers.
NOT_STORIES = {'es-intermedio-01', 'es-avanzado-02', 'es-avanzado-04', 'es-avanzado-07', 'es-avanzado-09', 'es-avanzado-11'}
# One UNAM story writes its dialogue like a play; a short finished line ends a speech there.
SPEAKER = re.compile(r'(?:Yo|Mi amiga|Policía): ')
ABOUT_WRITERS = re.compile(r'one-of-americas-best|museum|eyewitness')


PRESENTER = re.compile(r'^We present |VOA Learning English|^Our story |^Today’s story |^It might have first been known|^Generation')
CREDIT = re.compile(r'^How well do you|adapted (?:by|for|it|this)|^The (?:storyteller|producer|narrator) ')
NATION_NONFICTION = re.compile(r'Modest-Proposal|Art-of-War|Free-Culture|Glimpses-of-Unfamiliar-Japan|Prince-Adapted|frederick-douglass', re.I)
JAPANESE = re.compile(r'[\u3040-\u30ff\u4e00-\u9fff々]')
SAKURA_SKIP = re.compile(r'(?:^|/)(?:nav|toc|cover|colophon|okuduke|titlepage)\b|奥付', re.I)


def fetched(path, url):
    if not path.exists():
        time.sleep(1.5)
        data = subprocess.run(['curl', '-fsSL', '-m', '60', urllib.parse.quote(url, safe=':/?&=%')], capture_output=True, check=True).stdout
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return path


def page(path, url, encoding='utf-8'):
    if not path.exists():
        path.write_text(fetched(path, url).read_bytes().decode(encoding, 'ignore'), encoding='utf-8')
    return path.read_text(encoding='utf-8')


def pdf_lines(path):
    """(page, font size, bold, text) of every line; a tab before the text marks an indented line, the start of a paragraph."""
    for sheet in pymupdf.open(path):
        lines = [line for block in sheet.get_text('dict')['blocks'] for line in block.get('lines', []) if ''.join(span['text'] for span in line['spans']).strip()]
        margin = collections.Counter(round(line['bbox'][0]) for line in lines).most_common(1)[0][0] if lines else 0
        for line in lines:
            text = ''.join(span['text'] for span in line['spans']).strip()
            yield sheet.number, round(line['spans'][0]['size']), bool(re.search('(?i)bold', line['spans'][0]['font'])), ('\t' if 5 < line['bbox'][0] - margin < 40 else '') + text


def joined(lines):
    text = re.sub(r'\xad\s*', '', ' '.join(lines))
    return re.sub(r'\s+', ' ', re.sub(r'(?<=[a-zäöüßáéíóúñ])-\s+(?=[a-zäöüßáéíóúñ])', '', text)).strip()


def paragraphs(lines):
    # Speech that opens with a dash is recognized by paragraph.
    parts = []
    for line in lines:
        if not parts or line[0] in '\t—–':
            parts.append([])
        parts[-1].append(line.strip())
    return '\n'.join(joined(part) for part in parts)


def german(folder):
    start = page(folder / 'de' / 'sitemap.xml', SPASS)
    if not (folder / 'de' / 'pages.txt').exists():
        packed = fetched(folder / 'de' / 'sitemap.xml.gz', re.search(r'https://[^<]*\.xml\.gz', start)[0]).read_bytes()
        found = re.findall(r'<loc>([^<]*978[^<]*)', gzip.decompress(packed).decode())
        (folder / 'de' / 'pages.txt').write_text('\n'.join(sorted({url.replace('www.', '') for url in found})), encoding='utf-8')
    for url in (folder / 'de' / 'pages.txt').read_text(encoding='utf-8').split():
        name = url.split('/')[-1]
        source = page(folder / 'de' / f'{name}.html', url)
        about = plain(source)
        sample = re.search(r'https://einfachebuecher\.de/media/[^"]*lese[^"]*\.pdf', source, re.I)
        level, topic = (re.search(rf'\n{key}:\s*(.*)', about) for key in ('Leseniveau', 'Thema'))
        # Non-fiction, lives of famous people and bilingual editions.
        if not sample or not level or re.search('Sachb|Persönlichkeit', topic[1] if topic else '') or re.search('BILINGUAL|UKR|ARAB', url):
            continue
        try:
            lines = [(*line[:3], line[3].strip()) for line in pdf_lines(fetched(folder / 'de' / f'{name}.pdf', sample[0]))]
        except (subprocess.CalledProcessError, pymupdf.FileDataError):
            continue
        sizes = collections.Counter()
        for _, size, _, text in lines:
            sizes[size] += len(text.split())
        if not sizes:
            continue
        body = sizes.most_common(1)[0][0]
        # The book starts after the imprint, the cast and the contents.
        front = [number for number, _, _, text in lines if re.search(r'ISBN|Alle Rechte|^Inhalt|Wörterliste|^Personen|Originalausgabe', text) and number < 8]
        text = joined(text for number, size, bold, text in lines if size == body and not bold and number > max(front, default=-1) and not text.isdigit())
        # Some files hold their text in an unreadable font or as pictures.
        if re.search(r'\b(?:der|die|das|und)\b', text) and not re.search('[а-яء-ي]', text):
            yield {'id': f'de-{name}', 'language': 'de', 'source': 'spass', 'level': re.match('[ABC12/]+', level[1])[0].replace('/', '-'), 'text': text}


def french(folder):
    for name, (file, level) in EASYREADERS_SAMPLES.items():
        lines = list(pdf_lines(fetched(folder / 'fr' / 'easyreaders' / f'{name}.pdf', EASYREADERS + file)))
        # The first chapter runs from the link to its recording to its glossary, in one type size.
        start = next(number for number, line in enumerate(lines) if 'soundcloud' in line[3])
        chapter = lines[start + 1:next(number for number in range(start, len(lines)) if lines[number][3].strip().startswith('Glossaire'))]
        body = collections.Counter(line[1] for line in chapter).most_common(1)[0][0]
        yield {'id': f'fr-{name}', 'language': 'fr', 'source': 'easyreaders', 'level': level, 'text': joined(line[3].strip() for line in chapter if line[1] == body)}
    books = sorted(set(re.findall(r'/stories/fr/(\d+)/', page(folder / 'fr' / 'storybooks' / 'list.html', STORYBOOKS))))
    for book in books:
        source = page(folder / 'fr' / 'storybooks' / f'{book}.html', f'{STORYBOOKS}{book}/')
        parts = re.findall(r'(?s)level(\d)-txt def"><h3>(.*?)</h3>', source)
        if parts:
            yield {'id': f'fr-storybook-{book}', 'language': 'fr', 'source': 'storybooks', 'level': parts[0][0], 'text': '\n'.join(re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', text))).strip() for _, text in parts)}


def plain(part):
    # Windows-1252 dashes, quotes and dots, as bytes or numeric references. A lost dash would turn speech into narration.
    part = re.sub(r'&#(1[2-5]\d);', lambda match: chr(int(match[1])), part)
    part = re.sub(r'[\x80-\x9f]', lambda match: match[0].encode('latin-1').decode('cp1252', 'ignore'), part)
    part = re.sub(r'(?is)<(script|style)\b.*?</\1>', ' ', part)
    part = re.sub(r'\s+', ' ', part)
    part = re.sub(r'(?i)<(?:br|/p|/div|/tr|/h\d)\b[^>]*>', '\n', part)
    text = html.unescape(re.sub(r'<[^>]+>', '', part)).replace('\xa0', ' ')
    return '\n'.join(line for line in (re.sub(r' +', ' ', line).strip() for line in text.split('\n')) if line)


def spanish(folder):
    for level, count in (('inicial', 11), ('intermedio', 11), ('avanzado', 12)):
        for number in range(1, count + 1):
            name = f'{level}-{number:02}'
            text = plain(page(folder / 'es' / f'{name}.html', f'{CERVANTES}{level}/lectura_{number:02}/texto/', 'latin-1'))
            lines = [line for line in text.split('\n') if not re.match(r'CVC\.|\||Centro Virtual|Nivel |©|Enviar', line)]
            text = re.split(r'(?:\*\s*)*Tomado de|\nTexto de ', '\n'.join(lines))[0]
            if f'es-{name}' not in NOT_STORIES:
                yield {'id': f'es-{name}', 'language': 'es', 'source': 'cervantes', 'level': level, 'text': text.strip()}


def unam(folder):
    for number, level in enumerate(UNAM_LEVELS, 1):
        story, part, reading, speech = [], 0, False, False
        lines = list(pdf_lines(fetched(folder / 'es' / f'unam{number}.pdf', UNAM.format(number))))
        for sheet, size, bold, text in [*lines, (0, 14, True, 'Glosario')]:
            if bold and size >= 14:
                text = text.strip()
                # The third A1 story follows an introduction instead of the usual heading.
                if re.match(r'Lee\b|[IVX]+$|Ahora, leeremos una historia', text) and sheet > 12:
                    story, reading = [], True
                elif re.match(r'Antes|Desp|Dep|Clave|Glosario|Actividades', text):
                    if reading and story:
                        part += 1
                        yield {'id': f'es-unam-{number}-{part:02}', 'language': 'es', 'source': 'unam', 'level': level, 'text': re.sub(r'^Disfruta el cuento.*?necesario\. (?:Incompatibles A Pablo )?', '', paragraphs(story))}
                    reading = False
            elif reading and size in (11, 13):
                speaker, after_speech = SPEAKER.match(text), bool(story) and speech and len(story[-1]) < 45 and story[-1][-1] in '.?!'
                speech = bool(speaker) or speech and not after_speech and text[0] != '\t'
                story.append('— ' + text[speaker.end():] if speaker else '\t' + text.strip() if after_speech else text)


def english(folder):
    start = page(folder / 'en' / 'z.html', f'{VOA}/z/1581')
    links, seen = list(dict.fromkeys(re.findall(r'href="(/a/[^"]+\.html)"', start))), set()
    while links and len(seen) < MOST_STORIES:
        link = links.pop(0)
        name = link.split('/')[-1]
        if name in seen:
            continue
        seen.add(name)
        source = page(folder / 'en' / name, VOA + link)
        links += re.findall(rf'href="(?:{VOA})?({VOA_STORIES})"', source)
        body = re.search(r'(?s)<div[^>]+class="wsw"[^>]*>(.*?)(?:<div class="[^"]*(?:c-mmp__overlay|footer-toolbar|comments)|</main>|$)', source)
        text = plain(body[1]) if body else ''
        # What follows the story: credits, the word list and questions.
        text = re.split(r'\n_{5,}|\nWords in This Story|\n(?:Now (?:it’s|it\'s) your turn|Download activities|To download|Lesson Plan|Quiz - |We want to hear|You have (?:just )?heard)|Your storyteller was', text)[0]
        text = text.split('Pop-out player\n')[-1]
        # The presenter's introduction, when it ends by handing over to the storyteller.
        text = re.split(r'^(?:.*\n){0,6}.*\bHere is .{3,60} with .*\n', text)[-1]
        lines = text.replace('\u200b', '').split('\n')
        while lines and PRESENTER.search(lines[0]):
            lines.pop(0)
        while lines and CREDIT.search(lines[-1]):
            lines.pop()
        text = '\n'.join(lines)
        if not ABOUT_WRITERS.search(link):
            yield {'id': f'en-{link.split("/")[-2]}', 'language': 'en', 'source': 'voa', 'level': 'learner', 'text': text}


def pushkin(folder):
    for item in json.loads(page(folder / 'ru' / 'pushkin' / 'list.json', f'{PUSHKIN}/modules/readingroom')):
        if item['subsection'] not in ('story', 'tale') or not item['url']:
            continue
        source = page(folder / 'ru' / 'pushkin' / f"{item['url']}.html", f"{PUSHKIN}/storage/{item['url']}/index.htm")
        parts = [re.search(r'(?s)<!\[CDATA\[(.*?)\]\]>', part) for part in re.findall(r'(?s)<text id="text"[^>]*>(.*?)</text>', source)]
        # Without stress marks; й and ё stay.
        text = unicodedata.normalize('NFC', '\n'.join(plain(part[1]) for part in parts if part).replace('\u0301', ''))
        yield {'id': f"ru-{item['url']}", 'language': 'ru', 'source': 'pushkin', 'level': item['level'][0].upper(), 'text': text}


def russian(folder):
    source = folder / 'ru' / 'cats.csv'
    page(source, RUADAPT)
    csv.field_size_limit(10**9)
    parts = {}
    with source.open(encoding='utf-8') as lines:
        # B2 is left out: it is a single play, speaker names and stage directions included.
        for row in csv.DictReader(lines):
            if row['level'] in ('a2', 'b1') and len(row['target'].split()) > 1:
                parts.setdefault(row['level'], {})[row['target'].strip()] = True
    for level, found in parts.items():
        bundle, number = [], 1
        for paragraph in found:
            bundle.append(paragraph)
            if sum(len(item.split()) for item in bundle) >= RU_WORDS:
                yield {'id': f'ru-{level}-{number:03}', 'language': 'ru', 'source': 'ruadapt', 'level': level.upper(), 'text': '\n'.join(bundle)}
                bundle, number = [], number + 1


def openoregon(folder):
    base = folder / 'open-readers' / 'openoregon'
    if not base.exists():
        return
    for slug, level in (('homeandschool', 'A1'), ('portlandpeopleandplaces', 'A1-A2')):
        book = base / slug
        if not book.exists():
            continue
        for path in sorted(book.glob('*.html')):
            raw = path.read_text(encoding='utf-8', errors='ignore')
            match = re.search(r'(?s)<section[^>]+data-type="chapter"[^>]*>(.*?)</section>', raw)
            if not match:
                continue
            body = re.sub(r'(?is)<header>.*?</header>', '', match[1], count=1)
            body = re.split(r'<div[^>]+class="textbox', body)[0]
            text = plain(body)
            yield {'id': f'en-openoregon-{slug}-{path.stem}', 'language': 'en', 'source': 'openoregon', 'level': level, 'text': text}


def nation(folder):
    base = folder / 'open-readers' / 'nation'
    if not base.exists():
        return
    for path in sorted(base.iterdir()):
        if path.suffix.lower() not in ('.pdf', '.txt') or NATION_NONFICTION.search(path.name):
            continue
        level_match = re.search(r'(1200|4000|6000|8000)', path.name)
        if not level_match:
            continue
        if path.suffix.lower() == '.txt':
            raw = path.read_text(encoding='utf-8', errors='ignore')
        else:
            try:
                raw = '\n'.join(sheet.get_text('text') for sheet in pymupdf.open(path))
            except pymupdf.FileDataError:
                continue
        raw = re.sub(r'file:///[^\n]+', '', raw)
        # Drop single page-number lines and the short adaptation blurb on the cover page.
        lines = [line.strip() for line in raw.splitlines() if line.strip() and not re.match(r'^\d{1,4}$', line.strip())]
        while lines and re.search(r'Mid-Frequency Reader|Paul Nation|Sonia Millett|adapted to suit|Gutenberg|This (?:reader|book)', lines[0], re.I):
            lines.pop(0)
        text = '\n'.join(lines)
        if len(text) >= 500:
            yield {'id': f'en-nation-{path.stem}', 'language': 'en', 'source': 'nation', 'level': level_match[1], 'text': text}


def _norm_sakura_title(title):
    title = re.sub(r'【[^】]*】', '', title)
    title = re.sub(r'^JGRさくら\s*レベル[A-HＡ-Ｈ][：:]\s*', '', title)
    title = title.replace('（その一）', '1').replace('（その二）', '2').replace('（その三）', '3')
    return re.sub(r'\s+', '', title).translate(str.maketrans('１２３４５６７８９０', '1234567890'))


def jgr_sakura(folder):
    base = folder / 'jp' / 'JGR Sakura'
    if not base.exists():
        return
    catalog_path = base / 'catalog.json'
    catalog_items = json.loads(catalog_path.read_text(encoding='utf-8')) if catalog_path.exists() else []
    catalog = {_norm_sakura_title(item['title']): item['level'] for item in catalog_items}
    catalog_by_id = {item['id']: item['level'] for item in catalog_items}
    for epub in sorted(base.glob('*.epub')):
        with zipfile.ZipFile(epub) as archive:
            names = archive.namelist()
            opf = next((name for name in names if name.endswith('.opf')), None)
            xml = archive.read(opf).decode('utf-8', 'ignore') if opf else ''
            title_match = re.search(r'(?s)<dc:title[^>]*>(.*?)</dc:title>', xml)
            title = html.unescape(title_match[1]).strip() if title_match else epub.stem
            level = catalog.get(_norm_sakura_title(title))
            if not level:
                lvl_match = re.search(r'レベル\s*([A-HＡ-Ｈ])', xml)
                level = lvl_match[1].translate(str.maketrans('ＡＢＣＤＥＦＧＨ', 'ABCDEFGH')) if lvl_match else None
            if not level:
                continue
            # Follow OPF spine order when available, falling back to sorted XHTML files.
            manifest = dict(re.findall(r'<item\b[^>]*\bid="([^"]+)"[^>]*\bhref="([^"]+)"', xml))
            spine_ids = re.findall(r'<itemref\b[^>]*\bidref="([^"]+)"', xml)
            prefix = f"{opf.rsplit('/', 1)[0]}/" if opf and '/' in opf else ''
            ordered = [prefix + manifest[item_id] for item_id in spine_ids if item_id in manifest and (prefix + manifest[item_id]) in names]
            if not ordered:
                ordered = sorted(name for name in names if name.endswith(('.xhtml', '.html', '.htm')))
            parts = []
            for name in ordered:
                if SAKURA_SKIP.search(name):
                    continue
                raw = archive.read(name).decode('utf-8', 'ignore')
                raw = re.sub(r'(?is)<(?:rt|rp)\b[^>]*>.*?</(?:rt|rp)>', '', raw)
                body = re.search(r'(?is)<body[^>]*>(.*?)</body>', raw)
                text = plain(body[1] if body else raw)
                if text and not re.search(r'奥付|発行日|クリエイティブ・コモンズ|JGRプロジェクト', text[:120]):
                    parts.append(text)
            full = '\n'.join(parts)
            if len(JAPANESE.findall(full)) >= 60:
                yield {'id': f'ja-sakura-{epub.stem}', 'language': 'ja', 'source': 'sakura', 'level': level, 'text': full}
    for mht in sorted(path for path in base.iterdir() if path.suffix.lower() in ('.mht', '.mhtml')):
        msg = email.message_from_bytes(mht.read_bytes())
        raw = next((part.get_payload(decode=True).decode('utf-8', 'ignore') for part in msg.walk() if part.get_content_type() == 'text/html' and part.get_payload(decode=True)), '')
        if not raw:
            continue
        body_id = re.search(r'(?i)<body[^>]*\bid="([^"]+)"', raw)
        book_num = re.search(r'/books/0*(\d+)/', raw)
        book_id = f"{int(book_num[1]):04d}_{body_id[1]}" if book_num and body_id else (body_id[1] if body_id else mht.stem)
        area_match = re.search(r'(?is)<div[^>]*\bid="bookArea"[^>]*>(.*?)(?:<!--\s*/\s*div#bookArea\s*-->|<form\b|</body>|$)', raw)
        area = area_match[1] if area_match else raw
        level = catalog_by_id.get(int(book_num[1])) if book_num else None
        if not level:
            titles = [html.unescape(t).strip() for t in re.findall(r'(?is)<title[^>]*>(.*?)</title>', area)]
            title = next((t for t in titles if t and t != 'JGRさくら'), mht.stem)
            level = catalog.get(_norm_sakura_title(title))
        if not level:
            lvl_match = re.search(r'レベル\s*([A-HＡ-Ｈ])', raw)
            level = lvl_match[1].translate(str.maketrans('ＡＢＣＤＥＦＧＨ', 'ABCDEFGH')) if lvl_match else None
        if not level:
            continue
        area = re.sub(r'(?is)<title[^>]*>.*?</title>', '', area)
        area = re.sub(r'(?is)<div[^>]*\bclass="colo"[^>]*>.*?</div>', '', area)
        area = re.sub(r'(?is)<(?:rt|rp)\b[^>]*>.*?</(?:rt|rp)>', '', area)
        full = plain(area)
        if len(JAPANESE.findall(full)) >= 60:
            yield {'id': f'ja-sakura-{book_id}', 'language': 'ja', 'source': 'sakura', 'level': level, 'text': full}


def tadoku_info(folder):
    base = folder / 'jp' / 'tadoku-info'
    index_path = base / 'index.json'
    if not index_path.exists():
        return
    for item in json.loads(index_path.read_text(encoding='utf-8')):
        if item.get('is_puzzle'):
            continue
        pdf = base / item['file']
        if not pdf.exists():
            continue
        try:
            doc = pymupdf.open(pdf)
        except pymupdf.FileDataError:
            continue
        sizes, page_spans = collections.Counter(), []
        for sheet in doc:
            spans = []
            for block in sheet.get_text('dict')['blocks']:
                for line in block.get('lines', []):
                    line_txt = ''.join(span['text'] for span in line['spans']).strip()
                    if not line_txt or re.match(r'^(?:たどくのひろば|https?://tadoku\.info|\d{1,2})$', line_txt):
                        continue
                    for span in line['spans']:
                        size = round(span['size'])
                        if JAPANESE.search(span['text']):
                            sizes[size] += len(JAPANESE.findall(span['text']))
                        spans.append((size, span['text']))
                    spans.append((None, '\n'))
            page_spans.append(spans)
        if not sizes:
            continue
        body = sizes.most_common(1)[0][0]
        pages = []
        for spans in page_spans:
            buf = [text if size is None else text for size, text in spans if size is None or 0.8 * body <= size <= 1.2 * body]
            txt = re.sub(r'\n{2,}', '\n', re.sub(r'(?<!\n)\n(?!\n)', '', ''.join(buf))).strip()
            if txt:
                pages.append(txt)
        full = '\n'.join(pages)
        if len(JAPANESE.findall(full)) >= 60:
            yield {'id': f"ja-tadokuinfo-{pdf.stem}", 'language': 'ja', 'source': 'tadoku-info', 'level': item['word_level'], 'text': full}


def tongari(folder):
    feed = folder / 'jp' / 'tongari' / 'feed.xml'
    if not feed.exists():
        return
    root = ET.fromstring(feed.read_bytes())
    ns = {'a': 'http://www.w3.org/2005/Atom'}
    for idx, entry in enumerate(root.findall('a:entry', ns), 1):
        cats = [cat.attrib.get('term', '') for cat in entry.findall('a:category', ns)]
        stars = max((cat.count('★') for cat in cats), default=0)
        if not stars:
            continue
        content = entry.findtext('a:content', '', ns)
        content = re.sub(r'(?is)<(?:rt|rp)\b[^>]*>.*?</(?:rt|rp)>', '', content)
        text = re.sub(r'\n?【完】\s*$', '', plain(content)).strip()
        if len(JAPANESE.findall(text)) >= 60:
            yield {'id': f'ja-tongari-{idx:02}', 'language': 'ja', 'source': 'tongari', 'level': f'L{stars}', 'text': text}


if __name__ == '__main__':
    root = Path(sys.argv[1])
    texts = [
        *german(root), *unam(root), *spanish(root), *english(root),
        *openoregon(root), *nation(root), *french(root),
        *pushkin(root), *russian(root),
        *jgr_sakura(root), *tadoku_info(root), *tongari(root),
    ]
    japanese = json.loads((root / 'levelled' / 'ja.json').read_text(encoding='utf-8'))
    texts += [{'id': item['id'], 'language': 'ja', 'source': 'tadoku-kc', 'level': item['level'], 'text': item['text']} for item in japanese]
    # VOA sometimes publishes one story twice; include level so multi-level adaptations of one book stay distinct.
    kept = list({(item['language'], item['source'], item['level'], item['text'][:200]): item for item in texts if len(item['text']) >= 200}.values())
    (root / 'readers.json').write_text(json.dumps(kept, ensure_ascii=False), encoding='utf-8')
    for key in sorted({(item['language'], item['source'], item['level']) for item in kept}):
        print(*key, sum((item['language'], item['source'], item['level']) == key for item in kept))
