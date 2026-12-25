#!/usr/bin/env python3
"""Collects the reading passages of official DELF and DALF sample papers for ranges.mjs (development only; needs
`pip install pymupdf`).

Usage: python scripts/word-levels/french-texts.py .reference-texts

Writes .reference-texts/levelled/fr-exams.json: [{id, level, group, text}]. The papers are France Éducation
international's, so they stay local and are never committed; they are downloaded once, slowly, from the Fondation
Esprit Francophonie, which publishes them for candidates.

One text is the reading material of one exercise: several notices read for the same questions are one text. Only the
candidate's reading section is used: no instructions, questions, listening or speaking material. Each passage is named
by the words it starts and ends with; a passage whose layout interleaves questions is given in several pieces.
"""
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

import pymupdf

SITE = 'https://www.fondation-esprit-francophonie.ch'
FILES = SITE + '/fileadmin/files/Ressources/Ressources_DELF/Exemples_d_Examen/'

# paper: (level, folder, file, [passage, ...]); passage: [(first words, last words), ...]
PAPERS = {
    'a1-prim': ('A1', 'DELF_A1/A1_PRIM', 'DELF_Prim_A1_Livret_candidat.pdf', [
        [('Bonjour, C’est mon dernier jour', 'À dimanche ! Jules')],
        [('Viens découvrir les activités', 'chaussures de sport.')],
        [('Pour fabriquer un cadeau surprise', 'est prêt !')],
    ]),
    'a1-school-1': ('A1', 'DELF_A1/A1_SJ', 'delf-dalf-a1-sj-candidat-coll-sujet-demo_exemple1.pdf', [
        [('Bonjour à tous !', 'du 2 au 24 février.')],
        [('AIX-EN-PROVENCE', 'numéro 53 du cours Mirabeau…')],
        [('Donne cours', '06.38.77.71.30.')],
        [('NOUVEAU À L’ÉCOLE !', 'Apportez un cahier.')],
    ]),
    'a1-general-1': ('A1', 'DELF_A1/A1_TP', 'delf-dalf-a1-tp-candidat-coll-sujet-demo_exemple1.pdf', [
        [('Bonjour, Je recherche une personne', 'Anna Lemaître')],
        [('B I E N V E N U E', 'le samedi : 8 h - 19 h')],
        [('« Sport plus » cherche', '04 92 21 43 28.')],
        [('Que faire à Paris ?', '(10 h - 18 h).')],
    ]),
    'a1-general-2': ('A1', 'DELF_A1/A1_TP', 'delfa1toutpubliccandidatexemple2.pdf', [
        [('COURS DE FRANÇAIS', 'cours@francais.com')],
        [('Cours de piano', 'jedemenage@net.fr')],
        [('Visitez le Liliom !', 'avant jeudi.')],
    ]),
    'a1-school-2': ('A1', 'DELF_A1/A1_SJ', 'sujetdemodelfjsexemple2candidat_exemple_2.pdf', [
        [('Rendez-vous des lecteurs', 'Contactez M. Martin.')],
        [('Journée internationale des langues', 'à l’entrée de votre classe !')],
    ]),
    'a2-prim': ('A2', 'DELF_A2/A2_PRIM', 'DELF__Prim_A2_Livret_candidat.pdf', [
        [('Salut ! Tu vas bien ?', 'À bientôt ! Clélia')],
        [('Tu es fatigué en hiver ?', 'en face de la machine à café.')],
        [('Chaque année au mois de mars', 'aimé la Fête.')],
    ]),
    'a2-general-1': ('A2', 'DELF_A2/A2_TP', 'a2_ex1_tp_candidat_exemple_2.pdf', [
        [('Loue appartement meublé', '02 60 75 88 36')],
        [('Madame, Monsieur, C’est avec grand', 'L’équipe de voyagemalin.com')],
        [('Quelques modèles :', 'de vidéos et de photos.'), ('Attention : un ordinateur portable', 'Il faut bien le choisir !'),
         ('Utile dans la vie privée', 'nos conseils !'), ('Avant de faire cet achat', 'prix, même mini !')],
        [('Depuis sa création', 'au cinéma.')],
    ]),
    'a2-school-1': ('A2', 'DELF_A2/A2_SJ', 'delf-dalf-a2-sj-candidat-coll-sujet-demo_exemple_2.pdf', [
        [('Menu nº5', 'Prix : 11 euros')],
        [('Bonjour ! Comment ça va ?', 'Bises Gabrielle')],
        [('Recette de la tarte Tatin', 'Pour 8 personnes.')],
        [('Compétition « Expo-sciences », finale', 'au Québec.')],
    ]),
    'a2-school-2': ('A2', 'DELF_A2/A2_SJ', 'delf-sj-a2-coll-candidat_exemple_1.pdf', [
        [('Mars 2199', 'deviennent amis.')],
        [('Salut, C’est bientôt les vacances', 'des appels. Nicolas')],
        [('Écrans et vie de famille', 'c’est prêt !'), ('Bonjour, Je suis au travail', 'Merci ! Marc')],
        [('Sorties en forêt à l’école', 'veulent suivre.')],
    ]),
    'a2-general-2': ('A2', 'DELF_A2/A2_TP', 'sujet_demo_2019_tp_a2_candidat_2_exemple1.pdf', [
        [('Beau jeu de Mike Powell', 'Russie, Mongolie.')],
        [('Chers adhérents,', 'le lundi 4 juin.')],
        [('Règles de propreté', 'de porter des gants.'), ('Bonjour, Merci de me remplacer', 'Merci ! Sylvie'),
         ('Mode d’emploi : machine', 'à l’eau chaude.')],
        [('Jacques Le Cornec', 'office de tourisme de Brest.')],
    ]),
    'b1-general-1': ('B1', 'DELF_B1/B1_TP', 'Sujet_demo_2019_TP_B1_candidat_exemple_1.pdf', [
        [('Au Balcon Depuis la salle', 'Les serveurs sont mal organisés, c’est dommage.'),
         ('Le Bonheur dans l’assiette Dans cet', 'sympas et très attentionnés.'), ('Le Lyon exotique La cuisine', 'en fin de semaine.'),
         ('Le Piano Les deux jeunes', 'les dîners privés.')],
        [('PARLER DEUX LANGUES EST-IL', 'apprenne l’anglais. »')],
        [('C’est un fait inquiétant', 'valises à roulettes.')],
    ]),
    'b1-school-1': ('B1', 'DELF_B1/B1_SJ', 'delf-dalf-b1-sj-candidat-coll-sujet-demo_exemple_2.pdf', [
        [('Au centre Jacques Prévert', 'productions réalisées dans le centre.')],
        [('Lui, brun aux yeux noirs', 'trouvent un maître à guider.')],
    ]),
    'b1-general-2': ('B1', 'DELF_B1/B1_TP', 'delf-dalf-b1-tp-candidat-coll-sujet-demo_exemple_2.pdf', [
        [('Dans ce jardin botanique', 'musée végétal présente'),
         ('une collection de plus de 1 200', 'utilisations des plantes.'), ('Ouvert du lundi au samedi', 'libre.'),
         ('Venez découvrir les salles', 'remontera le'), ('temps et découvrira', 'sur présentation de leur carte.'),
         ('La meilleure manière', 'tourisme propose'), ('des visites guidées les vendredis', 'sont demandées.'),
         ('Fermez les yeux, ne pensez', 'exclusivement pieds nus.')],
        [('À la radio, le journaliste', 'D’après Michel Feltin')],
    ]),
    'b1-school-2': ('B1', 'DELF_B1/B1_SJ', 'delf-sj-b1-exemple1-coll-candidat_exemple_1.pdf', [
        [('Notre association organise', 'vous aideront en cas de besoin.'), ('Les bénévoles de l’association', 'dans plusieurs langues.'),
         ('Vivez le quotidien du travail', 'amusantes en soirée.'), ('Vous avez envie de vous rendre utile', 'de formation particulière.')],
        [('Pourquoi s’intéresser à l’histoire', 'a-t-il conclu.')],
        [('Dans l’ancienne salle de sport', 'nous connaître davantage ».')],
    ]),
    'b2-general-1': ('B2', 'DELF_B2/BS_TP', 'Sujet_demo_2019_TP_B2_candidat_exemple_1.pdf', [
        [('L’interdiction du téléphone portable au collège', 'www.bmftv.com')],
        [('« Il faut arrêter de considérer', 'www.20 minutes.fr')],
        [('Lorsqu’un cinéaste adapte', 'que dans le roman.')],
    ]),
    'b2-general-2': ('B2', 'DELF_B2/BS_TP', 'b2_example1_tp_candidat_exemple_2.pdf', [
        [('En France, les déchets électroniques', 'pour se préparer réellement à les traiter. »')],
        [('Les nouveaux pères ne sont pas des gens', 'http://www.slate.fr')],
    ]),
    'b2-school-1': ('B2', 'DELF_B2/B2_SJ', 'delf-dalf-b2-sj-candidat-coll-sujet-demo_exemple_2.pdf', [
        [('Pourquoi y a-t-il si peu de mathématiciennes ?', 'à vous de jouer !')],
        [('Et si l’on autorisait les bacheliers', 'qu’ont les élèves de l’internet.')],
    ]),
    'b2-school-2': ('B2', 'DELF_B2/B2_SJ', 'delf-sj-b2-exemple1-coll-candidat_exemple_1.pdf', [
        [('L’industrie de la mode', 'les changements de comportement')],
        [('De nouvelles classes arrivent', 'rassure Cécile Gauchou.')],
        [('Je n’aime pas voir des animaux', 'animaux pour leur bien-être.')],
    ]),
    # The C papers are dossiers of articles; each article is one text.
    'c1-general': ('C1', 'DALF_C1', 'dalf-c1_sujet-demo-candidat-coll.pdf', [
        [('Changer de vie, le syndrome', 'leur plan de carrière.')],
        [('La diversité linguistique : un atout', 'les enseignants.')],
        [('La mort d’une langue est-elle', 'transmission des cultures.')],
        [('6 000 langues : un patrimoine', 'est une affaire urgente.'),
         ('Les conséquences de la disparition', 'sur l’environnement. […]')],
    ]),
    'c2-letters': ('C2', 'DALF_C2', 'c2-nouveau_example1_LSH_candidat_PE.pdf', [
        [('Un curseur qu’on a du mal', 'de la culture informatique.'), ('À vrai dire, La main', 'des liens. […]')],
        [('Du fait de la progression', 'n’est pas savante ?')],
        [('On ne peut plus repenser', 'élèves en échec.')],
    ]),
    'c2-sciences': ('C2', 'DALF_C2', 'c2-nouveau_example2_SC_candidat_PE_exemple_2.pdf', [
        [('De façon générale, la question', 'ambivalents ? […]'), ('Bruno Bonnell : Le mot', 'en scène des hommes'),
         ('décérébrés prenant la place', 'également craint…'), ('Aujourd’hui ou demain', 'sans drame social.'),
         ('Brigitte Munier : […] L’image', 'le programmer. […]'), ('Justement, est-ce souhaitable', 'pour l’autre. »')],
        [('Foxconn, le sous-traitant', 'du système économique.')],
        [('Au salon Innorobo à Lyon', 'd’une cinquantaine de minutes...')],
    ]),
}


def clean(line):
    return re.sub(r'\s+', ' ', line).strip()


# Page furniture and answer boxes that fall between two columns of a passage.
JUNK = re.compile(
    r'^(?:[ABC](?: *\[\])?|\(\)|\(?\)?|\.{4,}|…+|[\d,]+ points?|\d|\.\.\. .*points?|Page \d.*|SUJET.DÉMO.*|Sujet.démo.*|'
    r'DOCUMENT R.SERV.*|D O C U M.*|DELF .*(?:public|junior|scolaire|Prim).*|DELF A\d ?|P[MA]{2}\d+s\d+.*|'
    r'DALF C\d.*|Document \d+|Compr[ée]hension des .crits.*)$', re.I)


def passage_lines(pdf):
    lines = []
    for sheet in pymupdf.open(pdf):
        text = re.sub(r'\xad\s*', '', sheet.get_text())
        lines += [line for line in map(clean, text.split('\n')) if line and not JUNK.match(line)]
    return '\n'.join(lines)


def cut(text, first, last):
    def find(words, start):
        return re.compile(r'\s+'.join(map(re.escape, words.split()))).search(text, start)
    begin = find(first, 0)
    end = begin and find(last, begin.start())
    if not end:
        raise SystemExit(f'Passage not found: {first!r} … {last!r}')
    return text[begin.start():end.end()]


def reflow(pieces):
    """Joins the lines that the layout wrapped. A line stays on its own after final punctuation, before a list item, and
    when it is much shorter than its column and a capital follows: that is a heading or a signature."""
    lines = []
    for piece in pieces:
        rows = [row for row in piece.split('\n') if row.strip()]
        width = sorted(len(row) for row in rows)[int(0.8 * (len(rows) - 1))]
        lines += [(row, width) for row in rows]
    out, (last, width) = lines[0][0], lines[0]
    for line, column in lines[1:]:
        apart = (re.search(r'[.!?…:]["»”]?$', out) or re.match(r'[-•♦–]|\d{1,2} ?[.)-]', line)
                 or (len(last) < 0.6 * width and re.match(r'["«“]?[A-ZÀ-ÖØ-Þ]', line)))
        out += ('\n' if apart else ' ') + line
        last, width = line, column
    return out


def fetched(path, url):
    if not path.exists():
        time.sleep(1.5)
        request = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(urllib.request.urlopen(request, timeout=90).read())
    return path


def main(folder):
    texts = []
    for paper, (level, sub, name, passages) in PAPERS.items():
        body = passage_lines(fetched(folder / 'fr' / 'delf' / f'{level}__{name}', f'{FILES}{sub}/{name}'))
        for number, pieces in enumerate(passages, 1):
            text = reflow([cut(body, first, last) for first, last in pieces])
            texts.append({'id': f'{paper}-{number}', 'level': level, 'group': paper, 'text': text})
    (folder / 'levelled' / 'fr-exams.json').write_text(json.dumps(texts, ensure_ascii=False, indent=1), encoding='utf-8')
    for text in texts:
        print(f"{text['id']}: {len(text['text'].split())} words")


if __name__ == '__main__':
    main(Path(sys.argv[1]))
