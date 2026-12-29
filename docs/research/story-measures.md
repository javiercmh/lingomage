# Story measures: variety, connections and creativity

- **Question:** Which measures, beyond vocabulary level and sentence length, can describe generated stories and compare them with published texts, for level and for quality?
- **Reviewed:** 2026-12-13. Scoped review via Consensus, not systematic. How a story is checked against its level is in [level indicators](level-indicators.md); story quality, learner-text quality and judging are reviewed in [story quality](story-quality.md), [learner text quality](learner-text-quality.md) and [judging text quality](quality-judging.md).
- **Access:** abstracts and Consensus search records, with excerpts for some; no full text read. These findings choose what the benchmark reports. They set no rule for stories or prompts.
- **Used in:** `node scripts/story-benchmark.mjs style` and `dialogue` ([benchmark](../evaluation/generation-tests/story-benchmark/README.md)).

## Findings

| Stable key | Finding | Application and limit |
| --- | --- | --- |
| `lopezSolaEtAl2025LibraryOfBabel` | In 50 Spanish graded readers and 50 literary works, complexity did not rise evenly from level to level. [DOI](https://doi.org/10.1093/applin/amaf017) | Graded readers are a reference, not a standard. |
| `goulart2020GradedReaders` | In 58 English graded readers, the intermediate ones had simpler grammar than the beginner ones because they held more conversation. [DOI](https://doi.org/10.64152/10125/67375) | Narration and speech are measured apart. |
| `nahatame2018PairedSentences` | Second-language readers processed and remembered causally related sentence pairs better. [DOI](https://doi.org/10.1111/modl.12466) | Shared words between neighbouring sentences are only a rough sign of connection; causal links would need a judge. |
| `kleijnEtAl2019Connectives` | For Dutch adolescents, contrastive and causal connectives helped comprehension and additive ones reduced it, mostly in difficult texts. [DOI](https://doi.org/10.1080/0163853x.2019.1605257) | Connecting words are counted by type. First-language readers. |
| `marcoEtAl2025ReaderMetric` | Over 1,471 stories, lay and expert readers valued different features. [DOI](https://doi.org/10.18653/v1/2025.findings-acl.1304) | No single quality score. |
| `payamQuinn2026FormalVariation` | Novels by language models varied less in form than human ones. Preprint. [DOI](https://doi.org/10.48550/arxiv.2608.12630) | Variation of sentence length. |
| `hamiltonMimno2026LowDiversity`, `xuEtAl2025Echoes` | The same few words and names, and the same plot elements, return across generated stories. [DOI](https://doi.org/10.18653/2026.emnlp-main.2013), [DOI](https://doi.org/10.1073/pnas.2504966122) | Names and phrases that return between stories. Plots are not measured yet. |
| `appelEtAl2025IChatGPT` | Readers were less absorbed by AI stories than by human ones; the AI stories held fewer personal pronouns. German, 380 readers. [DOI](https://doi.org/10.1057/s41599-025-06341-2) | Share of personal pronouns, within one language. |
| `berglundDahllof2026Dialogue` | In 500 Swedish novels the share of dialogue depended on genre. [DOI](https://doi.org/10.48694/jcls.4284) | Describes a story; says nothing about its quality. |
| `tianEtAl2024HumanLevelNarratives` | Generated stories were evenly positive and lacked tension. [DOI](https://doi.org/10.18653/v1/2024.emnlp-main.978) | Not measured yet: needs emotion word lists or a judge. |

## Creativity

Creativity has two sides that can move apart: how original one story is, and how different many stories are from each other. With AI ideas, single stories were rated as more creative but resembled each other more (`doshiHauser2024CollectiveDiversity`, [DOI](https://doi.org/10.1126/sciadv.adn5290)).

- **One story.** Divergent semantic integration, the distance in meaning between a story's words, followed human creativity ratings closely over more than 3,500 short narratives (`johnsonEtAl2022DSI`, [DOI](https://doi.org/10.3758/s13428-022-01986-2)). But it scores shuffled text as high as the real story (`saundersEtAl2026NarrativeCreativity`, [DOI](https://doi.org/10.1016/j.physa.2026.132173)), so it measures a spread of topics, and an incoherent story would score well. Sensory detail together with varied meaning also predicted ratings (`orwigEtAl2024LanguageOfCreativity`, [DOI](https://doi.org/10.1002/jocb.636)).
- **AI judges.** They rated AI stories as more creative than experts did (`ismayilzadaEtAl2024CreativeStories`, [DOI](https://doi.org/10.48550/arxiv.2411.02316), preprint), and neither they nor automatic measures matched human judgments well in `tutoneEtAl2026CreativityLimits` ([DOI](https://doi.org/10.48550/arxiv.2608.23705), preprint).
- **Many stories.** Repeated names, phrases and plots are the better-supported weakness of language models, and the one a learner who reads many stories would notice.

So LingoMage reports repetition between stories and has no creativity score. None of these studies tested short stories for learners, where simple language limits originality.

## What the benchmark reports

Medians by language and level band, with the ten published excerpts in `reference/` beside them: words per narrated sentence and its longest tenth; words per sentence of speech; variation of narrated sentence length (standard deviation over mean, from eight narrated sentences on); share of words in speech; share of neighbouring sentences with a content word in common; connecting words of cause, contrast and addition and personal pronouns per 100 words; and names and phrases that return in several stories.

Product assumptions: the word lists in `scripts/evaluation/story-style.mjs`, the length of a phrase, and the limit of three stories on more than one topic. Words are counted by form, so some are counted in another meaning. Compare within one language only. Two excerpts per language, mostly older than 1950, are an orientation and not a target.

## Graded readers

Stories that publishers wrote or adapted for learners show what a level looks like in fiction. The texts stay on the developer's computer.

| Language | Texts | Source and its own levels |
| --- | --- | --- |
| French | 6 sample chapters | [EasyReaders](https://easyreaders.org/product-category/french/), short stories: A1 3, A1–A2 3; only the first chapter of each |
| French | 36 storybooks | [Storybooks UK](https://global-asp.github.io/storybooks-uk/stories/fr/), children's stories of African Storybook (CC BY), in its own levels 1 to 5, not CEFR; very short ones left out |
| German | 184 sample chapters | [Spaß am Lesen Verlag](https://einfachebuecher.de/), novels in Einfache Sprache: A1 52, A2/B1 86, B1 46. Written for adults who find reading hard as well as for learners. Non-fiction, bilingual and unreadable files left out |
| Spanish | 41 stories or chapters | [Serie de lecturas graduadas](https://cdn.cepe.unam.mx/website/publish/pdf/publicaciones/LecGrad1.pdf), CEPE-UNAM, eight books: A1 3, A2 2, B1 4, B2 20, C1 12. The B2 books are closer to diaries and reflections than to stories |
| Spanish | 28 passages | [Lecturas paso a paso](https://cvc.cervantes.es/aula/lecturas/), Centro Virtual Cervantes: inicial 11, intermedio 10, avanzado 7; essays and reports left out |
| Russian | 28 stories, tales and parts | [Reading room](https://rus4chld.pushkininstitute.ru/#/readingroom/a1) of the Pushkin Institute, for children who grow up with Russian abroad: A1 10, A2 4, B1 5, B2 9 (mostly Pushkin) |
| Russian | 514 bundles of about 300 words | [RuAdapt](https://github.com/Digital-Pushkin-Lab/RuAdapt), adapted by Zlatoust: A2 19, B1 495. Paragraphs are shuffled, so connections between sentences mean nothing and the spread between books is understated. B2 is a single play and was left out |
| English | 48 stories or parts | [American Stories](https://learningenglish.voanews.com/z/1581), VOA Learning English: classics retold, one undivided level |
| English | 17 stories | [Open Oregon ESL Readers](https://openoregon.pressbooks.pub/homeandschool/) (Timothy Krause, CC BY 4.0): A1 8 (*Home and School*), A1–A2 9 (*Portland People and Places*) |
| English | 33 books | [Paul Nation's Mid-Frequency Readers](https://www.wgtn.ac.nz/lals/resources/paul-nations-resources/readers) (Victoria University of Wellington, fiction only): 11 classics each at 4,000, 6,000 and 8,000 word families |
| Japanese | 104 books | NPO Tadoku and KC Yomuyomu, as for the [level ranges](level-indicators.md#ranges): N5 43 (very short books left out), N4 34, N3 19, N2 7, N1 1 |
| Japanese | 46 books | [JGR Sakura](https://jgrpg-sakura.com/) (Sakura Tadoku Lab): full library across headword levels A (400w) 7, B (550w) 5, C (750w) 7, D (1,000w) 6, E (1,400w) 8, F (2,100w) 7, G (2,900w) 4, H (4,500w) 2 |
| Japanese | 115 stories | [Tadoku no Hiroba](https://tadoku.info/stories/chottostories/) (*Chotto Stories*, non-ruby PDFs, logic puzzles excluded): word levels L1 11, L2 58, L3 39, L4 7 |
| Japanese | 11 stories | [Tongari Books](https://tongari-books.blogspot.com/): L3 1, L4 6, L5 4 |

Sources were searched in each language. Not used: Yomujp (fiction mostly N6 to N4, older texts for members only), Hueber's shop (refuses automated downloads), Russian university readers (exercises and adapted press), and story sites without named authors.

**Counting.** Sentence lengths here are of narrated sentences only, for readers and for LingoMage's stories; speech has its own column. A joint mean mostly shows how much dialogue a text holds: in Spanish beginner stories speech averages 3 to 7 words a sentence and narration 6 to 11. A sentence that contains any quoted words counts as speech, also a quoted name. The level check in the app counts the same way.

Findings, checked on 2026-12-13 with level check 2026-12-13.3. Mapping publishers' levels to CEFR is ours.

- **The German ranges fit published fiction.** 37 of 52 A1 samples fit A1, 69 of 86 A2/B1 samples fit A2 and 40 of 46 B1 samples fit B1. Nearly all the others have too many words above the level; none has sentences that are too long.
- **The two Spanish publishers differ in style, not in counting.** Medians of words per narrated sentence: Cervantes 8.6 at inicial and 12.4 at intermedio; UNAM 16.9 at A1 (three texts), 22.2 at A2 (two), 19 at B1 (four) and 25.4 at C1. Pages were read against the numbers: UNAM’s authors, teachers rather than fiction writers, join clauses with commas (*No importa en qué país estás, a veces estás aquí o allá, pero…*). Cervantes fits the app's ranges (11 of 11 inicial at A1, 10 of 10 intermedio at B1); UNAM fits in 17 of 41 cases, mostly because its sentences are longer than the levelled texts'. Its A1 and A2 books hold too few texts to say what those levels need, and two of the three A1 texts describe the city rather than tell a story. Its [introduction](https://cdn.cepe.unam.mx/website/publish/pdf/publicaciones/LecGrad1.pdf) says the A1 book is for students who are finishing or have finished A1, so it stays a reference only and sets no limit for [our A1](../pedagogy/PED-004-level-guided-generation.md#decisions).
- **Russian readers hold harder words than the app allows.** None of the 10 A1 stories, 1 of 4 at A2 and 4 of 19 RuAdapt bundles at A2 fit; from B1 on most do (3 of 5, 303 of 495, and 7 of 9 at B2). Folk tales and classics hold old words, so the limit was not raised. RuAdapt's B1 bundles more often exceed the limit for subordinate clauses (135 of 495), which is borrowed from German, English and Spanish.
- **The English set reads as B1**: 44 of 48 fit that range, 30 fit A2 and 29 fit B2.
- **LingoMage's Russian narration stops growing at B1**: 10.9 words per narrated sentence at B1 and 10.2 at B2. Pushkin Institute stories cut to the same length have 9.6 and 14.8. Two LingoMage stories per level.
- **Sentence lengths are more even in LingoMage's Spanish and Russian stories.** Variation is 0.28 in Spanish beginner stories against 0.52 in inicial passages cut to the same length, and 0.35 against 0.62 in Russian at B1. German and English show no clear difference. One to four stories per group.

Level names belong to each publisher and are not comparable between languages or publishers.

## Dialogue

- **Question (2026-12-29):** does what people say in stories get harder with level, and can that be measured?
- **Decision:** it is described, not steered. `node scripts/story-benchmark.mjs dialogue` reports it by level beside graded readers. It has no target, stays out of the narration score, and changes nothing in the app, whose level check already counts hard words in speech.

**What is counted** (`scripts/evaluation/dialogue.mjs`): only the words people say, without quoted titles and, in dash lines, without the narrator's words between them. `style` counts whole sentences that hold a quote, so its figures differ. Reported are the share of speech, words per spoken and per narrated sentence, and `hardSpeech`: spoken words above A2 or N4, one line for all levels. Only words in a graded list count as hard there, because published texts come without a list of their names; rare ungraded words are therefore missed too. Texts of a group are pooled, so long ones weigh more, and under 30 spoken sentences (a product assumption) nothing is reported.

**Findings**

- **Published speech grows with level, less than narration.** German readers go from 5.1 to 6.3 words per spoken sentence between A1 and B1, Sakura readers from 7.1 at A to 11 at H, where narration goes from 9.6 to 19.3. Between single texts, speech length follows level clearly in English (Spearman 0.63) and Sakura (0.68), weakly in German (0.31), and not reliably in the Spanish, French and Russian sets.
- **LingoMage's speech grows from A1 to A2 or B1 and then stays level.** GPT-6.2 Sol low, 12 to 31 stories per level, French 5: speech stays at about 4 to 7 words from A2 to C2, while narration grows from about 8 to 11 words to 12 to 18. Whether that is a fault is open: there are almost no graded stories at C1 and C2, and speech in ten older books for adults varies widely by author.
- **One story is too small a sample.** It has 8 to 15 spoken sentences, so its mean is uncertain by about one word, as much as the step between two levels.
- **Little beyond the narration score.** Once that score is known, speech length still says something about level only in English (partial correlation 0.29, 95% interval 0.14 to 0.44).
- **Not reported:** subordinate clauses and sentences without a verb (need a parser; the second was wrong in up to 8 of 20 samples in French), turns without a speaker (many published files lost their line breaks), and idioms (no lists).

**Literature** (normal search, selected passages read, not whole papers): in 43 English textbooks the kind of text explained about 63% of the variation on the main dimension of style and the level about 3% (`leFoll2021TextbookRegister`, [DOI](https://doi.org/10.1075/rs.20009.lef)). For 100 single English textbook lines, a score from length, grammar and vocabulary correlated 0.95 with the judgments of three experts (`xuEtAl2026DialogueDifficulty`, [DOI](https://doi.org/10.1109/icassp55912.2026.11462256)).

**Before it could steer anything** it needs dialogue with levels from people. Film subtitles exist in large numbers for many languages (`lisonTiedemann2016OpenSubtitles`, [DOI](https://doi.org/10.63317/3fi26b3nobqg); abstract only), but carry no learner level, are often translated, and leave out what the picture shows. They could show how long and how common everyday speech is, not what A2 speech is. Levels would have to come from learners or teachers who compare pairs of excerpts.

## Not adopted

- A single quality or creativity score, and scores by an AI judge.
- Word variety in short stretches, which did not tell children's from adult fiction below about 500 words (`yangTao2026ChildrensFiction`, [DOI](https://doi.org/10.1371/journal.pone.0363365)).
- Age of acquisition and concreteness of words, and length of phrases. They follow level well (`zhangLu2025LinguisticComplexity`, `imperialEtAl2025UniversalCEFR`), but need word norms or a parser for each language; licences and coverage have not been checked.

## Open questions

- Which of these measures match what learners like or understand? This needs readers.
- Do more recent published stories differ from the older ones used here?
- Do plots repeat between LingoMage stories on the same topic?
