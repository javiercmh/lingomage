# Level indicators

- **Question:** Which measures can tell LingoMage, on the device, that a story is too hard or too easy for its level, and which parts to change?
- **Reviewed:** 2026-12-12; Japanese ranges, Spanish exams and further measures 2026-12-13; Japanese N2–N1 and Russian A2–C1 whole-text ranges 2026-12-15. Scoped review via Consensus, not systematic.
- **Access:** Consensus. Full text read for the first two sources, `weissMeurers2022SentenceReadability` and `zhangLu2025LinguisticComplexity`; abstracts and search records only for the rest.
- **Informs:** [PED-004](../pedagogy/PED-004-level-guided-generation.md).

## Sources

| Stable key | Finding | Application and limit |
| --- | --- | --- |
| `jeongEtAl2026RightAtMyLevel` | Language models miss easy levels: the best prompted model kept only 45.1% of content words within A1 in English, and less in other languages. [DOI](https://doi.org/10.18653/v1/2026.acl-long.1086) | Asking for a level is not enough. Simplified encyclopedia text, not stories. |
| `jinEtAl2026BeginnerFriendly` | The share of words above the learner's level followed perceived difficulty (ρ = .78) where a readability formula did not (−.17). [DOI](https://doi.org/10.18653/v1/2026.findings-eacl.47) | Main measure here. Six learners of Japanese, in conversation; a detailed prompt still left many words not understood. |
| `lauferRavenhorstKalovski2010LexicalThreshold` | University students of English: about 95% coverage, names included, matched reading with guidance and 98% independent reading. [DOI](https://doi.org/10.64152/10125/66648) | Full text. Academic exam texts, so the 95% does not carry over to beginners. Coverage was estimated from vocabulary size. |
| `hermanLeeser2022LexicalCoverage` | 50 second-semester learners of Spanish reading graded texts: 98% known words predicted recall of 8 of 10 main events. [DOI](https://doi.org/10.1111/modl.12761) | The closest match to A2/N4 stories. Abstract only; small, one language. |
| `songReynolds2022GenreCoverage` | 234 university students of English: no threshold; 98% was reasonable for stories. [DOI](https://doi.org/10.1016/j.jeap.2022.101154) | Abstract only; coverage predicted comprehension only weakly. |
| `schmittJiangGrabe2011PercentageKnown`, `webbEtAl2025CoverageRevisited` | Comprehension rises gradually with coverage (n = 661); 94 advanced learners reading a story did not differ significantly between 90%, 95% and 98%. [DOI](https://doi.org/10.1111/j.1540-4781.2011.01146.x), [DOI](https://doi.org/10.64152/10125/67517) | No percentage is a cliff, and none is established for every level. |
| `weissMeurers2022SentenceReadability` | The hardest sentences say more about a German text's difficulty than its average. [DOI](https://doi.org/10.18653/v1/2022.bea-1.19) | Name sentences to rework instead of asking for an easier text. |
| `zhangLu2025LinguisticComplexity` | Over English texts with CEFR levels, vocabulary measures followed the level best, then sentence and clause measures; experts disagreed on over a third of texts. [DOI](https://doi.org/10.1017/s0272263125101125) | Words first, sentences second. No measure replaces reading the story. |
| `uchidaEtAl2024SentenceProfile`, `lopezSolaEtAl2025LibraryOfBabel` | Sentence length did not separate B2 from C1 or C1 from C2 in English sentences; complexity did not rise evenly across levels in 50 Spanish graded readers. [DOI](https://doi.org/10.1075/itl.22018.uch), [DOI](https://doi.org/10.1093/applin/amaf017) | Abstracts only. Expect weak steps at the upper levels, whatever is measured. |
| `paquot2019Phraseological`, `wuEtAl2025ChinesePhraseology` | How strongly words belong together separated B2 to C2 in learners' writing where grammar and vocabulary did not; variety of word combinations was among the best predictors of level in 700 Chinese texts. [DOI](https://doi.org/10.1177/0267658317694221), [DOI](https://doi.org/10.1111/modl.12994) | Abstracts only. The best untested candidate for C1 and C2; needs a collocation list per language. |
| `plakansBilki2016Cohesion` | Most cohesion measures barely differed between 27 English textbooks of three levels. [DOI](https://doi.org/10.64152/10125/66716) | Abstract only. Agrees with our test: repeated words between sentences do not show the level. |
| `hanckeEtAl2012GermanReadability` | Word-formation and inflection features help classify German texts. [Record](https://consensus.app/papers/details/w:a85e7f37-6b8c-4d24-83a5-c213a3c3c050/) | Not measured here yet. Texts for children and adults, not learners. |
| `reynoldsIvie2023JapaneseReadability` | Vocabulary variety, kanji variety and sentence length carried most information. [DOI](https://doi.org/10.4995/eurocall2023.2023.16989) | 34 documents only. |
| `wuEtAl2026NoOneFitsAll` | Working through English helps low-resource languages and little elsewhere. [DOI](https://doi.org/10.18653/v1/2026.findings-acl.1864) | No expected gain from English for these five languages; the English story plan is a practical choice. Benchmarks, not fiction. |
| `drackertEtAl2025GermanInputTexts` | German exam texts by ChatGPT showed literal English wording and heavy noun style. [DOI](https://doi.org/10.1017/s0267190525000066) | The plan holds notes, never sentences to translate. |

No study found tests whether giving such findings to a model improves its edit. That part is a hypothesis.

## Word levels

`js/analysis/word-levels.js` gives each word the easiest of three readings: its own entry in the graded list, the entry of its dictionary form, and a level from how frequent all its forms are together. Frequency is needed because textbook lists miss everyday words by chance (Spanish *boleto*). A Spanish verb with attached pronouns (*buscarla*, *dímelo*) takes the level of the verb, but at least A2 when an object pronoun is attached, since level check 2026-12-13.7: the Instituto Cervantes [grammar inventory](https://cvc.cervantes.es/ensenanza/biblioteca_ele/plan_curricular/niveles/02_gramatica_inventario_a1-a2.htm) lists object pronouns after infinitives, gerunds and commands at A2, and only reflexive verbs at A1. A lone *me, te, se* or *nos* can be reflexive and leaves the level alone. Commands written without their accent are missed. The graded lists and their licences are described in [word levels](../../data/word-levels/README.md) and [word forms](../../data/word-forms/README.md).

The frequency limits (Zipf 5.3, 4.9, 4.4, 3.8 and 3.3 for the first five levels) are product assumptions. With them, the share of words above A1 rises clearly from A2 to B2 in German and English texts levelled by people and only slightly in Spanish. English A1 texts do not score below A2 ones, and English C2 texts do not score above C1 ones.

Known weaknesses: one form can belong to two words, and the easier one wins; a new compound counts as unknown; an easy word in a rare meaning passes; fixed expressions are not recognized.

## Ranges

`data/level-ranges.json` holds the 10th to 90th percentile of each measure in texts that people gave a level, so the app's own stories never define what a level is. At A1 and N5 the upper limits are medians instead, because those levels are written for people who start from zero ([PED-004](../pedagogy/PED-004-level-guided-generation.md#decisions)). Built by `scripts/word-levels/ranges.mjs`, which downloads the texts; they are not stored here. Line breaks are kept, because speech can open with a dash at the start of a line and a heading is no part of the next sentence; Kwiziq breaks lines by sense, so there they are joined.

| Language | Reading texts (`imperialEtAl2025UniversalCEFR`) |
| --- | --- |
| German | 509 from the European Language Grid |
| English | European Language Grid and Cambridge exams, about 900 after removing duplicates |
| Spanish | Kwiziq and HablaCultura, about 700, no C2; and 759 reading passages of at least 80 words from Instituto Cervantes exams (`penasEtAl2026SpanishExams`, [data](https://zenodo.org/records/15790139), for non-commercial use): 39 at A1, 195 at A2, 123 at B1, 219 at B2, 55 at C1 and 128 at C2 |
| Japanese | 157 free graded readers: 50 at N5, 41 at N4, 24 at N3, 21 at N2 and 21 at N1, from [NPO Tadoku](https://tadoku.org/japanese/free-books/), the Japan Foundation’s [KC Yomuyomu](https://www.jpf.go.jp/j/kansai/clip/yomyom/), [JGR Sakura](https://jgrpg-sakura.com/) (46 books across levels A–H, mapped empirically to N4–N1), and [Tadoku no Hiroba](https://tadoku.info/) (7 level-4 texts at N1). Sentence lengths only |
| Russian | 7,322 fragments of 15 to 30 words from [RU-CEFR-Short](https://github.com/Digital-Pushkin-Lab/RU-CEFR-Short) (`glazkovaEtAl2026RussianCefr`, for non-commercial research, bundled five at a time) for vocabulary at every level and A1 sentences; plus 168 whole human-graded texts from the [MSU IRYaK Media Library](https://catalogue.irlc.msu.ru/media-texts-catalogue/) (A1–B2: 8, 44, 60, 28) and [SPbGU official TRKI exams](https://testingcenter.spbu.ru/ekzameny/russia/trki.html) (B2: 8, C1: 15, C2: 5) for sentences, clauses and variety from A2 to C1 |

**Japanese.** The first version borrowed sentence lengths from the other languages times 1.6, a guess about shorter Japanese words. The readers show that this was far too long: the middle 80% of N4 books average 6.9 to 12.5 words per narrated sentence, where the borrowed range began at 11.7. Good N4 stories were therefore sent back as too easy. Tadoku's own [level table](https://tadoku.org/japanese/levels/) names N5, N4 and N3 for its levels 1 to 3 (level 0 shares level 1's words and grammar); the KC books are marked A1 and A2 and are taken as N5 and N4. Official JLPT questions of 2012 point the same way: 15.3 characters per sentence at N5, 19.6 at N4, 25.5 at N3, 27.3 at N2 and 27.9 at N1 (`nakamachiEtAl2022JLPTSentences`, [paper](https://anlp.jp/proceedings/annual_meeting/2022/pdf_dir/E4-4.pdf), table 2).

Since level check 2026-12-13.9 only full statements count as Japanese narration: sentences that close with 。 after a verb, an adjective or です/だ. The readers print picture labels, exclamations and speech without quotation marks, which had been counted as very short sentences and pulled the limits down. The middle N5 book averages 6.5 words instead of 5.8, N4 10.4 instead of 8.8 and N3 12.6 instead of 11.8, and sentence length tells the levels apart better (N5/N4 0.87 instead of 0.82, N4/N3 0.84 instead of 0.79). All six Japanese N5 stories of prompts 2026-12-06.2 and 2026-12-07.8 are still marked too hard. Names in hiragana from the story plan count as one word; the books have no such list, so some of their names are still split.

Still assumptions for Japanese: N2 (21 texts: 7 Tadoku/KC + 6 Sakura D + 8 Sakura E) and N1 (21 texts: 1 Tadoku/KC + 13 Sakura F–H + 7 Tadoku no Hiroba L4) are now measured directly for sentence lengths (`sentenceWords` `[12.3, 19.9]` at N2 and `[15.1, 19.9]` at N1, `longSentence` `[21, 33]` and `[25, 33]`). Only C2 remains assumed, scaling its lower end from N1 and keeping a wide upper end because adult native fiction runs longer than graded readers. The vocabulary measures stay borrowed at every level: picture books explain rare words with pictures and names count as hard words, so their own limit would let hard stories through. About a quarter of the 149 Tadoku/KC books hold their text as images or in an unreadable font and were left out.

**Spanish.** Until level check 2026-12-13.5 the Spanish ranges came from two websites whose levels differ little from B1 on, with 21 texts at A1 and none at C2. The exams are set by the body that certifies the levels. With them, the A1 limit for words above the level falls from 9.4% to 4.4%, because the website texts were harder, and the sentence limit from 12.3 to 10 words. Limits: the exam texts are articles, notices and letters, not stories, and their sentences from B2 on are long (up to 33 words on average at B2), so those upper limits are generous. The C1 passages come from seven exams. The values that Japanese and Russian borrow still use the websites only, so that these articles do not stretch them.

**Russian.** Until level check 2026-12-13.4 every Russian value was borrowed from the other languages. Adding 168 whole texts from the MSU IRYaK Media Library (A1–B2) and SPbGU official TRKI reading subtests (B2–C2) on 2026-12-15 replaced the borrowed sentence, clause and variety ranges from A2 through C1 (B2 `sentenceWords` `[8.8, 15.2]` against `[11.6, 22.4]` borrowed; C1 `[9.1, 18.5]` against `[11.9, 23.1]`). Only A1 `variety` and C2 sentences/clauses/variety (5 TRKI-4 passages, below the 15-text threshold) remain borrowed. Names are recognized by a capital inside a sentence.

Limits: most are articles, notices and exam texts, not fiction with dialogue, so their sentences are longer. Names count as hard words in the German texts but not in stories, which makes the German vocabulary limit generous. The open Russian set (`readme_ru`) rates social-media and news sentences for readers in general and was not used. Learner essays were left out. Published stories for learners mostly fit the German and Spanish ranges ([story measures](story-measures.md#graded-readers)). The Spanish sources differ widely in sentence length.

## How well the measures tell levels apart

Chance that a text of the higher level scores higher than one of the level below (0.5 is a coin toss, 1 is perfect), on the texts above; checked on 2026-12-13 with `scripts/evaluation/level-measures.mjs` and `level-measures.py`. Clauses are counted with a parser, not with the app’s word list. *Regression* joins sentence length, long sentences, subordinate and chained clauses, word variety and hard words, judged on texts it has not seen: first with one set of weights per language, then with weights of its own for each step.

| Levels | Sentence length | Hard words | Subordinate clauses | Regression, shared / own weights |
| --- | --- | --- | --- | --- |
| A1/A2 | es 0.75, de 0.87, en 0.66, ru 0.84, ja 0.87 | es 0.67, de 0.70, en 0.58, ru 0.77, ja 0.57 | es 0.69, de 0.80, en 0.84, ru 0.70, ja 0.80 | es 0.80 / 0.84, de 0.86 / 0.89, en 0.76 / 0.82, ru 0.83 / 0.89, ja 0.88 / 0.90 |
| A2/B1 | es 0.69, de 0.69, en 0.75, ru 0.72, ja 0.84 | es 0.81, de 0.62, en 0.75, ru 0.89, ja 0.51 | es 0.59, de 0.68, en 0.71, ru 0.45, ja 0.83 | es 0.87 / 0.87, de 0.76 / 0.76, en 0.78 / 0.82, ru 0.94 / 0.94, ja 0.79 / 0.79 |
| B1/B2 | es 0.68, de 0.76, en 0.74, ru 0.61 | es 0.54, de 0.78, en 0.80, ru 0.84 | es 0.69, de 0.59, en 0.69, ru 0.45 | es 0.64 / 0.70, de 0.85 / 0.87, en 0.85 / 0.85, ru 0.85 / 0.87 |
| B2/C1 | es 0.42, de 0.64, en 0.52, ru 0.61 | es 0.56, de 0.42, en 0.78, ru 0.60 | es 0.39, de 0.61, en 0.45, ru 0.56 | es 0.50 / 0.68, de 0.59 / 0.62, en 0.75 / 0.82, ru 0.71 / 0.73 |
| C1/C2 | es 0.68, de 0.46, en 0.68, ru 0.48 | es 0.65, de 0.76, en 0.53, ru 0.64 | es 0.64, de 0.42, en 0.68, ru 0.50 | es 0.74 / 0.72, de 0.65 / 0.75, en 0.64 / 0.73, ru 0.63 / 0.58 |

Read as JLPT N5/N4 and N4/N3 for Japanese, whose sentence lengths are those of level check 2026-12-13.9; its regression still used the earlier ones. Clauses help mainly at the first step, vocabulary above it. In Spanish the source matters as much as the measure: with own weights the exams alone give 0.94, 0.92, 0.79, 0.87 and 0.76 for the five steps, the websites alone 0.67, 0.70, 0.56 and 0.50. The 0.87 rests on seven C1 exams with legal and administrative texts, so it may show the subject rather than the level. Some weights make no sense (shorter sentences count towards C1 in English), a sign that the model also learns the kind of text. Samples are small at the ends (25 English A1, 19 Japanese N3, 30 Russian C2 texts), the Russian values are flattered by the selection described above, and publishers differ within a level.

### Further measures tried

Tried once on 2026-12-13, on texts cut to about 200 words, with a parser, general word frequencies and a small language model; the code was not kept.

- **Helped:** variety of verb forms at A1/A2 (over twelve verbs: Spanish exams 0.90, Russian 0.77, English 0.69, German 0.61); how common the content words are and how long words are, at A2/B1 in Spanish and Russian and at B1/B2 in German; how predictable the wording is to a language model, at B1/B2 in Russian (0.82) and C1/C2 in German (0.78) and, weakly, Spanish (0.65).
- **Did not help:** words repeated between sentences, the share of subjunctives and the share of content words. Japanese gained nothing, on few texts.

### Why the app does not use a regression

A model with one score per text was built from the app's own measures plus word length and word frequency, trained on A1 to B2, and compared with the separate limits on 2026-12-13. On published texts it had not seen it was better at A2: with equal false alarms it caught 84% of Spanish B1 texts instead of 75%, 96% instead of 85% in Russian, 64% instead of 59% in German and 67% instead of 64% in English. At B1 only Russian gained.

On the app's stories it failed. Of 24 A1 stories from prompts 2026-12-06.2 to 2026-12-07.8, the period whose A1 stories the learner reported as far too hard, it called none too hard. One score lets short sentences make up for hard words. Separate limits cannot be traded against each other, and each names what the editor should change. With the Spanish exams in the ranges they mark 17 of the 24, against 11 before: 7 of the 8 Spanish ones instead of 1. All 8 final Spanish A1 stories of prompts 2026-12-12.3 to 2026-12-13.5 still fit.

The A1 limits together also reject 83% to 90% of published A1 texts, because each is a median and one is enough. That is strict on purpose, since A1 is written for people who start from zero. Looser rules were tried, such as requiring two measures over their limit or limits that half of the published texts pass; each let more of those 24 through. A1 drafts are edited either way.

## Use in the app

The share of words above the level, sentence length, the longest sentences and subordinate clauses can mark a text as too hard. A text is too easy only when both its vocabulary and its sentences fall below the range, because plain sentences alone are a style. All three sentence measures count narration only, in the ranges and in the drafts alike, since level check 2026-12-13.3; the title counts for its words alone. Lines of speech are short at every level and make up a third or more of the app’s sentences, so before that they hid narration that was too long: 8 of the 12 Japanese test stories of 2026-12-13 read as fitting with speech included, and 2 of 12 with narration alone. Speech is still checked for hard words. With fewer than four sentences of narration, what stands around the quotes is measured too, since level check 2026-12-13.7: a Japanese N4 story of Gemini 4 Neon put a quote into every long sentence and passed unmeasured. That number can only show a text as too hard, because the words around a quote are often just who speaks. A story told almost only in speech is still not judged by its sentences. The ranges use whole sentences of narration only. Vocabulary variety is measured but decides nothing. Names do not count, and a planned topic word counts once. Japanese names missing from the plan are recognized by a title such as さん. A German *der/die/das* after a comma counts as a subordinate clause unless a verb follows directly and the clause goes on (*Ja, das ist mein Paket*); form alone cannot settle every case.

`sentenceAim` in the ranges is the median sentence length of published A2, B1, N4 or N3 texts. A draft over the upper limit is shortened towards it, because the limit itself is the end of the level.

At A2 and N4 a draft inside its range is kept, whatever its share of hard words. Until prompt 2026-12-13.3 a draft with more than 2% was edited, after the 98% found with beginners; but studies count words a reader does not know, while the app counts words above a level list, and the edit harmed or barely changed the stories.

## Open questions

- Do learners find edited stories easier, and do they still enjoy them?
- Is an English story plan as good as a plan in the story's language?
- Which levelled Russian C2 texts could replace the remaining assumed sentence limits at C2 (5 SPbGU TRKI-4 passages so far; 15 needed)? RuFoLa (Laposhina, 2,600+ RKI texts on Sketch Engine) covers A1–C2 but requires academic access.
- Which levelled Japanese texts could replace the assumed vocabulary limits (and check whether C2 should stay anchored on native short fiction such as Aozora Bunko)? The [corpus](https://github.com/reynoldsnlp/japanese_readability_corpus) of Reynolds & Ivie was no longer available on 2026-12-13.
