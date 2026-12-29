#!/usr/bin/env python3
"""Collects the reading passages of official French sample papers for ranges.mjs (development only; needs
`pip install pymupdf`; the one scanned paper also needs the Codex CLI, signed in with `codex login`).

Usage: python scripts/word-levels/french-texts.py .reference-texts

Writes .reference-texts/levelled/fr-exams.json: [{id, level, source, group, text}]. The papers are France Éducation
international's DELF and DALF samples (downloaded from the Fondation Esprit Francophonie and delfdalf.fr, which publish
them for candidates), the C1 and C2 certificate papers of Castilla y León's official language schools and the C2 papers
of Castilla-La Mancha's (each from the region's education portal). They stay local and are never committed; each is
downloaded once, slowly.

One text is the reading material of one exercise: several notices read for the same questions are one text. Only the
candidate's reading section is used: no instructions, questions, listening or speaking material. Each passage is named
by the words it starts and ends with; a passage whose layout interleaves questions is given in several pieces. The
scanned paper is named by the page areas of its columns instead, and a model transcribes each passage once (ChatGPT
plan allowance); the transcript is kept beside the download and reused, so later runs give the same text. C2 has few complete texts, so
its cloze texts are used too, with the gaps filled from the paper's own answer key.
"""
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unicodedata
import urllib.request
import zipfile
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


DELFDALF = 'http://www.delfdalf.fr/_media/'
CYL = 'https://www.educa.jcyl.es/es/temas/idiomas-bilinguismo/ensenanzas-idiomas-eoi/'
CYL_2020 = CYL + 'evaluacion-pruebas-certificacion.ficheros/'
CYL_2021 = CYL + 'evaluacion-pruebas-certificacion/modelos-pruebas-certificacion-2020-2021.ficheros/'
CYL_2022 = CYL + 'evaluacion-pruebas-certificacion/modelos-pruebas-certificacion-castilla-leon.ficheros/'

# paper: (level, source, URL, [passage, ...]), passages as above
MORE_PAPERS = {
    'c1-old-1': ('C1', 'delf-exams', DELFDALF + 'exemple-1-sujet-complet-dalf-c1-3.pdf', [
        [('Après les écoles littéraires', 'sa valeur d’ensemble.'), ('On comprend qu', 'tempérament qui s’analyse.')],
        [('Au cours des années 1970', 'conforment à celles-ci.')],
        [('Rosalie Little Thunder', 'nous survivrons.»')],
    ]),
    'c1-old-2': ('C1', 'delf-exams', DELFDALF + 'exemple-2-sujet-complet-dalf-c1-3.pdf', [
        [('Plaisir. Le voilà', 'à 50 ans. […]'), ('L’indispensable travail', 'dans l’existence: 30 ans, l’entrée'),
         ('dans l’âge adulte, et 70 ans', 'qu’on se le dise ! […]')],
        [('Si tout se passe bien', 'frappent à sa porte.')],
        [('Plusieurs organisations veulent', 'est donc nécessaire ! […]')],
        [('L’eau martienne. Voilà', 'on devrait le voir.»')],
        [('Entretien avec Marcello Coradini', 'pour les bactéries. […]')],
        [('De l’eau. Gelée', 'affirmer le chercheur.[…]')],
    ]),
    'c1-old-3': ('C1', 'delf-exams', DELFDALF + 'exemple-3-sujet-dalf-c1-document-candidat-production-ecrite-sciences.pdf', [
        [('C’est une nouvelle façon de rechercher', 'un ancêtre commun. […]')],
        [('Le code-barre génétique', 'en éviter les pièges ?')],
    ]),
    'c2-old-1': ('C2', 'delf-exams', DELFDALF + 'exemple-1-sujet-complet-dalf-c2-3.pdf', [
        [('Abandonnez sans état', 'Jeux pour s’entraîner'), ('à raisonner (Retz)', 'd’être en vacances !')],
        [('A qui profite le temps estival', 'reste un écolier !')],
        [('« L’oubli est normal', 'plus facilement accessible ».')],
    ]),
    'c1-cyl-2020': ('C1', 'eoi-exams', CYL_2020 + '1451157-FRANC%C3%89S_C1.pdf', [
        [('De quoi vous réconcilier', 'autant que vous le souhaitez!')],
    ]),
    'c1-cyl-2021': ('C1', 'eoi-exams', CYL_2021 + '1523956-FRANC%C3%89S%20C1%20JUNIO%2021.pdf', [
        [('Plus de la moitié de l’épargne', 'parcours de vie, en somme.')],
    ]),
    'c1-cyl-2022': ('C1', 'eoi-exams', CYL_2022 + '1585298-FRANC%C3%89S%20C1%20JUNIO%2022.pdf', [
        [('Il s’appelle Alexandre Devermont', 'soufre ou la harissa.'), ('Donc il était là', 'déglutir. Non vraiment.')],
    ]),
    'c2-cyl-2021': ('C2', 'eoi-exams', CYL_2021 + '1523958-FRANC%C3%89S%20C2%20JUNIO%2021.pdf', [
        [('Le Figaro. - On évoque', 'symbolisation des conflits. […]')],
        [('Vidocq naît en 1775', 'le pionnier des'), ('agences de détective privé', 'autres billevesées.')],
        [('On les envierait presque', 'pas de vagues...')],
    ]),
    'c2-cyl-2022': ('C2', 'eoi-exams', CYL_2022 + '1585299-FRANC%C3%89S%20C2%20JUNIO%2022.pdf', [
        [('Avec la pandémie, on assiste', 'une immersion totale.'), ('Si ces capacités accrues', 'implicitement…')],
        [('Les milliardaires français savent', 'voire déficitaires…'), ('En 2016, Xavier Niel', 'de grande surface…')],
    ]),
}

CLM = 'https://educacion.castillalamancha.es/sites/default/files/'
# C2 papers of Castilla-La Mancha's language schools: paper: (ZIP file, [passage, ...]). The answer key in each ZIP (SOL)
# prints the texts with their gaps filled and the number of the gap after it.
ANSWER_KEYS = {
    'c2-clm-2020': ('2025-01/FR_C2_ORDINARIA_20.zip', [
        [('Hausse des inégalités et progression', 'du rouleau, la révolte ».')],
        [('Comment surmonter ses échecs ?', 'et ce qui les abat.')],
        [('Abandonner une autre carrière Le', 'carrière solide en tant qu’entrepreneur.')],
    ]),
    'c2-clm-2021': ('2025-01/FR_C2_20_21_ORDINARIA.zip', [
        [('Né en 1606 et mort', 'raisons de voir My Rembrandt.')],
        [('Il fut un temps pas', 'et fonctionner. Et toc !')],
        [('Souvent, lors des interminables réunions', 'à charge et à décharge.')],
    ]),
    'c2-clm-2021-extra': ('2025-01/FR_C2_20_21_EXTRAORDINARIA.zip', [
        [('Face à la morosité qui', ': un sourire aux lèvres.')],
        [('Nous devenons de plus en', 'fondement de tout devenir démocratique.')],
        [('Une génération d’artistes est en', 'peu. Qui n’a pas duré.')],
    ]),
    'c2-clm-2022': ('2025-01/FR_C2_21_22_ORDINARIA.zip', [
        [('Ni surprise ni heurt, mission', 'spectacle au vieux goût d’avant-guerre.')],
        [('« Ne pas coloniser la', 'd’une société en pleine mutation.')],
        [('Néobanques «vertes», plateformes de financement', 'convaincre un ogre de changer…')],
    ]),
    'c2-clm-2022-extra': ('2025-01/Franc%C3%A9s%20C2%20%28Extraordinaria%29%202022.zip', [
        [("Évoqué à l'occasion de la", 'y voir une régression ?')],
        [('Les Français seraient donc prêts', 'laisser sa trace dans l’histoire.')],
        [('Populaire : Qui appartient au', '! C’est Chéri-Bibi ! »')],
    ]),
    'c2-clm-2023': ('2025-01/FR_C2_22_23_ORDINARIA.zip', [
        [('Auréolé d’une indication géographique protégée', 'y a belle lurette ».')],
        [('Avec « Mémoires d’un touriste', 'et l’ailleurs, l’avant et l’après.')],
        [('Est-ce l’effet confinements ou l’univers', 'la fraicheur d’un éternel adolescent.')],
    ]),
    'c2-clm-2023-extra': ('2025-01/FR_C2_22_23_EXTRAORDINARIA.zip', [
        [('Au mois de mai dernier,', 'la création de valeur partagée.')],
        [('Derrière la polémique autour de', '», écrit encore Frédéric-Yves Jeannet')],
        [('Après ce qu’on appelle désormais', 'dire tout et n’importe quoi.')],
    ]),
    'c2-clm-2024': ('2025-01/FR_C2_23_24_ORDINARIA.zip', [
        [('Les néolibéraux ne jurent que', 'non dans l’intérêt commun. (…)')],
        [('En ces temps de pandémie,', 'balle est dans notre camp.')],
        [('Il avait le verbe haut,', 'Elle me serre le cœur.')],
    ]),
    'c2-clm-2025': ('2025-06/FR_C2_24_25_ORDINARIA.zip', [
        [('Depuis quelques années, le célèbre', 'savoir. L’assurance d’un destin ».')],
        [('Le projet de création pour', 'lumière dans ces chapelles latérales.')],
        [('Déserts médicaux, urgences surchargées, crise', 'me choquent, je le dirai.')],
    ]),
    'c2-clm-2025-extra': ('2025-11/FR_C2_24_25_EXTRAORDINARIA.zip', [
        [('Bosseuse et techno, la ministre', 'rigolos ». Il faut suivre.')],
        [('Rendre visite à Alain Finkielkraut,', 'des machines toujours plus performantes.')],
        [('Jean-Pierre Goudaillier, linguiste à l’université', 'ce français contemporain des cités.')],
    ]),
    'c2-clm-2026': ('2026-07/FR_C2_25_26_ORDINARIA.zip', [
        [('Humoriste tardive, la stand-uppeuse pioche', '», analyse amusée Marine Leonardi.')],
        [('Volontaire ou non, le flou', 'et surtout de leurs clients.')],
        [('Au Théâtre du Châtelet, à', 'elle se révèle sans pitié.')],
    ]),
}

# (paper, passage number): the words of gaps 1, 2, … in the answer key. Gap 0 is the example, printed beside its gap.
GAPS = {
    ('c2-cyl-2021', 2): ['et fait du tintouin.', 'mais la discipline ne le botte pas.', 'n’importe quoi',
                         'pour nourrir sa marmaille', 'il se fait la belle', 'c’est un bon gars', 'contre une grâce',
                         'il se nippe en', 'mais respect quand même', 'Malin comme un singe', 'un brin mégalo',
                         'puis acquitté'],
    ('c2-cyl-2021', 3): ['comme bon', 'rien n’y a fait', 'en bonne et due forme', 'en loucedé', 'lequel a créé',
                         'Et ce', 'en catimini', 'contre', 'Et de rappeler'],
    ('c2-cyl-2022', 2): ['à laquelle', 'pourvu', 'quel que soit', 'de rentrer bredouille', 'moins', 'Après', 'que',
                         'repartis'],
}

# The scanned paper: paper: (level, source, URL, [passage, ...]); passage: [(page, (left, top, right, bottom)), ...]
SCANNED = {
    'c2-old-2': ('C2', 'delf-exams', DELFDALF + 'exemple-2-sujet-complet-dalf-c2-3.pdf', [
        [(3, (75, 412, 216, 656)), (3, (220, 412, 363, 656)), (3, (365, 412, 515, 656))],
        [(4, (73, 183, 219, 512)), (4, (231, 183, 378, 512)), (4, (386, 183, 528, 512)),
         (5, (75, 83, 222, 605)), (5, (231, 83, 385, 354)), (5, (388, 83, 533, 198))],
        [(6, (82, 176, 225, 580)), (6, (235, 176, 372, 430)), (6, (385, 176, 523, 372))],
    ]),
}


def clean(line):
    return re.sub(r'\s+', ' ', line).strip()


# Page furniture and answer boxes that fall between two columns of a passage.
JUNK = re.compile(
    r'^(?:[ABC](?: *\[\])?|\(\)|\(?\)?|\.{4,}|…+|[\d,]+ points?|\d{1,3}|DOCUMENT DU CANDIDAT|.PREUVES COLLECTIVES|\.\.\. .*points?|Page \d.*|SUJET.DÉMO.*|Sujet.démo.*|'
    r'DOCUMENT R.SERV.*|D O C U M.*|DELF .*(?:public|junior|scolaire|Prim).*|DELF A\d ?|P[MA]{2}\d+s\d+.*|'
    r'CONSEJER.A DE EDUCACI.N.*|FR / C2 / .*|PRUEBAS (?:ESPEC.FICAS )?DE CERTIFICACI.N.*|FR_C2_CTE_.*|DALF C\d.*|Document \d+|Compr[ée]hension des .crits.*)$', re.I)


def passage_lines(pdf):
    lines = []
    for sheet in pymupdf.open(pdf):
        # Some papers store accents as separate marks.
        text = re.sub(r'\xad\s*', '', unicodedata.normalize('NFC', sheet.get_text()))
        lines += [line for line in map(clean, text.split('\n')) if line and not JUNK.match(line)]
    return '\n'.join(lines)


def cut(text, first, last):
    def find(words, start):
        pattern = r'\s+'.join(map(re.escape, words.split()))
        return re.compile(re.sub("['’]", "['’]", pattern)).search(text, start)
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


class RemoteFile(io.RawIOBase):
    """A file on a server, read in parts: the ZIPs hold about 70 MB of recordings beside a small answer key."""
    def __init__(self, url):
        self.url, self.at = url, 0
        with urllib.request.urlopen(self.request(method='HEAD'), timeout=90) as reply:
            self.size = int(reply.headers['Content-Length'])

    def request(self, **options):
        return urllib.request.Request(self.url, headers={'User-Agent': 'Mozilla/5.0', **options.pop('headers', {})}, **options)

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.at

    def seek(self, offset, whence=0):
        self.at = offset + (0, self.at, self.size)[whence]
        return self.at

    def readinto(self, buffer):
        end = min(self.at + len(buffer), self.size)
        if end <= self.at:
            return 0
        time.sleep(0.3)
        with urllib.request.urlopen(self.request(headers={'Range': f'bytes={self.at}-{end - 1}'}), timeout=90) as reply:
            if reply.status != 206:
                raise SystemExit(f'{self.url}: the server sends whole files only')
            part = reply.read()
        buffer[:len(part)] = part
        self.at += len(part)
        return len(part)


def answer_key(path, url):
    if not path.exists():
        with zipfile.ZipFile(io.BufferedReader(RemoteFile(url), 65536)) as papers:
            names = [name for name in papers.namelist() if re.search(r'CTE.*SOL.*\.pdf$', name)]
            if len(names) != 1:
                raise SystemExit(f'{url}: expected one answer key, found {names}')
            path.write_bytes(papers.read(names[0]))
    return path


def filled(text, words):
    for number, word in enumerate(words, 1):
        text, found = re.subn(rf'_+\s*\(\s*{number}\s*\)(?:\s*_+)?', lambda _: word, text)
        if found != 1:
            raise SystemExit(f'Gap {number} ({word!r}) found {found} times')
    return re.sub(r'_+\s*\(\s*0\s*\)(?:\s*_+)?\s*|(?<=! )0\. ', '', text)


TRANSCRIBER = 'gpt-6-luna'
TRANSCRIPTION = '''The attached images are consecutive columns of one printed French article, in reading order.
Transcribe them exactly as printed, with the same spelling, accents and punctuation. Never translate, correct, summarize
or explain anything, and leave nothing out. Put each heading on its own line. Join the lines of one paragraph into a
single line, also when it runs on into the next column, and join a word that was hyphenated across a line break. Leave
out footnote numbers, bullets, arrows and end-of-article marks. Reply with the transcription only.'''


def transcribed(images):
    codex = shutil.which('codex')
    if not codex:
        raise SystemExit('The scanned paper needs the Codex CLI: install it and run `codex login`.')
    with tempfile.TemporaryDirectory() as temporary:
        # A home of its own, holding only the login: no personal instructions or settings reach the request.
        home, reply = Path(temporary, 'home'), Path(temporary, 'reply.txt')
        home.mkdir()
        login = Path(os.environ.get('CODEX_HOME') or Path.home() / '.codex') / 'auth.json'
        if login.exists():
            shutil.copy(login, home / 'auth.json')
        subprocess.run([codex, 'exec', '--ephemeral', '--skip-git-repo-check', '--sandbox', 'read-only',
                        '--model', TRANSCRIBER, '--cd', temporary, '--output-last-message', str(reply),
                        '--image', *images, '--', '-'],
                       input=TRANSCRIPTION, text=True, encoding='utf-8', check=True, capture_output=True,
                       env={**os.environ, 'CODEX_HOME': str(home)}, timeout=600)
        # A refreshed login goes back, or the next one would be signed out.
        if login.exists():
            shutil.copy(home / 'auth.json', login)
        return reply.read_text(encoding='utf-8').strip() if reply.exists() else ''


def recognised(transcript, pdf, areas):
    """The text of a scanned passage, one paragraph or heading per line, from its columns."""
    if transcript.exists():
        return transcript.read_text(encoding='utf-8')
    pages = pymupdf.open(pdf)
    with tempfile.TemporaryDirectory() as temporary:
        columns = []
        for number, (page, area) in enumerate(areas):
            columns.append(f'{temporary}/{number:02}.png')
            pages[page - 1].get_pixmap(dpi=300, clip=pymupdf.Rect(area)).save(columns[-1])
        text = unicodedata.normalize('NFC', transcribed(columns))
    text = '\n'.join(filter(None, map(clean, text.split('\n'))))
    # A refusal or a cut-off reply is much shorter than the columns it was read from.
    if len(text.split()) < 60 * len(areas):
        raise SystemExit(f'Incomplete transcription of {transcript.stem}: {text[:200]!r}')
    transcript.write_text(text, encoding='utf-8')
    return text


def main(folder):
    texts = []
    def add(paper, level, source, number, pieces):
        texts.append({'id': f'{paper}-{number}', 'level': level, 'source': source, 'group': paper,
                      'text': reflow(pieces)})

    cache = folder / 'fr' / 'delf'
    listed = [(paper, level, 'delf-exams', cache / f'{level}__{name}', f'{FILES}{sub}/{name}', passages)
              for paper, (level, sub, name, passages) in PAPERS.items()]
    listed += [(paper, level, source, cache / f'{level}__{paper}.pdf', url, passages)
               for paper, (level, source, url, passages) in MORE_PAPERS.items()]
    for paper, level, source, path, url, passages in listed:
        body = passage_lines(fetched(path, url))
        for number, pieces in enumerate(passages, 1):
            cuts = [cut(body, first, last) for first, last in pieces]
            if (paper, number) in GAPS:
                cuts = filled('\f'.join(cuts), GAPS[paper, number]).split('\f')
            add(paper, level, source, number, cuts)
    for paper, (name, passages) in ANSWER_KEYS.items():
        body = passage_lines(answer_key(cache / f'C2__{paper}.pdf', CLM + name))
        body = re.sub(r' *\(\d{1,2}\)', '', body)
        for number, pieces in enumerate(passages, 1):
            add(paper, 'C2', 'clm-exams', number, [cut(body, first, last) for first, last in pieces])
            # Questions of an interview and sections of an article carry the letter or number of their answer.
            texts[-1]['text'] = re.sub(r'^(?:[A-Z]|\d{1,2})\. ', '', texts[-1]['text'], flags=re.M)
    for paper, (level, source, url, passages) in SCANNED.items():
        pdf = fetched(cache / f'{level}__{paper}.pdf', url)
        for number, areas in enumerate(passages, 1):
            # Already one paragraph per line: reflow() is for lines a layout wrapped.
            texts.append({'id': f'{paper}-{number}', 'level': level, 'source': source, 'group': paper,
                          'text': recognised(cache / f'{paper}-{number}.txt', pdf, areas)})
    (folder / 'levelled' / 'fr-exams.json').write_text(json.dumps(texts, ensure_ascii=False, indent=1), encoding='utf-8')
    for text in texts:
        print(f"{text['id']}: {len(text['text'].split())} words")


if __name__ == '__main__':
    main(Path(sys.argv[1]))
