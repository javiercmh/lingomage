# Level indicators

- **Question:** Which measures can tell LingoMage, on the device, that a story is too hard or too easy for its level, and which parts to change?
- **Reviewed:** 2026-12-12; Japanese ranges 2026-12-13. Scoped review via Consensus, not systematic.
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
| `hanckeEtAl2012GermanReadability` | Word-formation and inflection features help classify German texts. [Record](https://consensus.app/papers/details/w:a85e7f37-6b8c-4d24-83a5-c213a3c3c050/) | Not measured here yet. Texts for children and adults, not learners. |
| `reynoldsIvie2023JapaneseReadability` | Vocabulary variety, kanji variety and sentence length carried most information. [DOI](https://doi.org/10.4995/eurocall2023.2023.16989) | 34 documents only. |
| `wuEtAl2026NoOneFitsAll` | Working through English helps low-resource languages and little elsewhere. [DOI](https://doi.org/10.18653/v1/2026.findings-acl.1864) | No expected gain from English for these five languages; the English story plan is a practical choice. Benchmarks, not fiction. |
| `drackertEtAl2025GermanInputTexts` | German exam texts by ChatGPT showed literal English wording and heavy noun style. [DOI](https://doi.org/10.1017/s0267190525000066) | The plan holds notes, never sentences to translate. |

No study found tests whether giving such findings to a model improves its edit. That part is a hypothesis.

## Word levels

`js/analysis/word-levels.js` gives each word the easiest of three readings: its own entry in the graded list, the entry of its dictionary form, and a level from how frequent all its forms are together. Frequency is needed because textbook lists miss everyday words by chance (Spanish *boleto*). A Spanish verb with attached pronouns (*buscarla*, *dímelo*) takes the level of the verb; commands written without their accent are missed. The graded lists and their licences are described in [word levels](../../data/word-levels/README.md) and [word forms](../../data/word-forms/README.md).

The frequency limits (Zipf 5.3, 4.9, 4.4, 3.8 and 3.3 for the first five levels) are product assumptions. With them, the share of words above A1 rises clearly from A2 to B2 in German and English texts levelled by people and only slightly in Spanish. English A1 texts do not score below A2 ones, and English C2 texts do not score above C1 ones.

Known weaknesses: one form can belong to two words, and the easier one wins; a new compound counts as unknown; an easy word in a rare meaning passes; fixed expressions are not recognized.

## Ranges

`data/level-ranges.json` holds the 10th to 90th percentile of each measure in texts that people gave a level, so the app's own stories never define what a level is. Built by `scripts/word-levels/ranges.mjs`, which downloads the texts; they are not stored here. Line breaks are kept, because speech can open with a dash at the start of a line and a heading is no part of the next sentence; Kwiziq breaks lines by sense, so there they are joined.

| Language | Reading texts (`imperialEtAl2025UniversalCEFR`) |
| --- | --- |
| German | 509 from the European Language Grid |
| English | European Language Grid and Cambridge exams, about 900 after removing duplicates |
| Spanish | Kwiziq and HablaCultura, about 700; no C2 |
| Japanese | 103 free graded readers: 50 at N5, 34 at N4 and 19 at N3, from [NPO Tadoku](https://tadoku.org/japanese/free-books/) and the Japan Foundation’s [KC Yomuyomu](https://www.jpf.go.jp/j/kansai/clip/yomyom/). Sentence lengths only |
| Russian | None suitable, so the mean of the first three is used and marked `assumed` |

**Japanese.** The first version borrowed sentence lengths from the other languages times 1.6, a guess about shorter Japanese words. The readers show that this was far too long: the middle 80% of N4 books average 5.8 to 12.3 words per narrated sentence, where the borrowed range began at 11.7. Good N4 stories were therefore sent back as too easy. Tadoku's own [level table](https://tadoku.org/japanese/levels/) names N5, N4 and N3 for its levels 1 to 3 (level 0 shares level 1's words and grammar); the KC books are marked A1 and A2 and are taken as N5 and N4. Official JLPT questions of 2012 point the same way: 15.3 characters per sentence at N5, 19.6 at N4, 25.5 at N3, 27.3 at N2 and 27.9 at N1 (`nakamachiEtAl2022JLPTSentences`, [paper](https://anlp.jp/proceedings/annual_meeting/2022/pdf_dir/E4-4.pdf), table 2).

Still assumptions for Japanese: N2 has seven books, too few to measure, so it scales the borrowed values by what N3 shows, which agrees with those seven (12.7 to 17.1 words); N1 and C2 scale the lower end the same way and keep a wide upper end, because fiction for adults has longer sentences than any graded reader. The vocabulary measures stay borrowed at every level: these books explain rare words with pictures and their names count as hard words, so their own limit would let hard stories through. About a quarter of the 149 books hold their text as images or in an unreadable font and were left out, and the folk tales, travel and daily-life texts are not matched to the app's topics.

Limits: most are articles, notices and exam texts, not fiction with dialogue, so their sentences are longer. Names count as hard words in the German texts but not in stories, which makes the German vocabulary limit generous. The open Russian set (`readme_ru`) rates social-media and news sentences for readers in general and was not used. Learner essays were left out. Published stories for learners mostly fit the German and Spanish ranges ([story measures](story-measures.md#graded-readers)). The two Spanish publishers differ widely in sentence length.

## Use in the app

The share of words above the level, sentence length, the longest sentences and subordinate clauses can mark a text as too hard. A text is too easy only when both its vocabulary and its sentences fall below the range, because plain sentences alone are a style. All three sentence measures count narration only, in the ranges and in the drafts alike, since level check 2026-12-13.3; the title counts for its words alone. Lines of speech are short at every level and make up a third or more of the app’s sentences, so before that they hid narration that was too long: 8 of the 12 Japanese test stories of 2026-12-13 read as fitting with speech included, and 2 of 12 with narration alone. Speech is still checked for hard words. With fewer than four sentences of narration, sentences are not judged. Vocabulary variety is measured but decides nothing. Names do not count, and a planned topic word counts once. Japanese names missing from the plan are recognized by a title such as さん. A German *der/die/das* after a comma counts as a subordinate clause unless a verb follows directly and the clause goes on (*Ja, das ist mein Paket*); form alone cannot settle every case.

At A2 and N4 a draft inside its range is kept, whatever its share of hard words. Until prompt 2026-12-13.3 a draft with more than 2% was edited, after the 98% found with beginners; but studies count words a reader does not know, while the app counts words above a level list, and the edit harmed or barely changed the stories.

## Open questions

- Do learners find edited stories easier, and do they still enjoy them?
- Is an English story plan as good as a plan in the story's language?
- Which levelled Russian reading texts could replace the assumed ranges? Adapted fiction from RuAdapt ([story measures](story-measures.md#graded-readers)) averages 8.9 to 14 words per sentence at A2 and 8.6 to 14.1 at B1, inside the assumed ranges but for 0.2 words at the lower end of B1. It was not adopted: its paragraphs are shuffled, only 19 pieces are A2, and its sentences are no longer at B1 than at A2. The Pushkin Institute's reading room has whole stories whose sentences do grow (medians 6.9, 6.6, 9.4 and 11.7 words from A1 to B2), but only 4 to 10 per level. Laposhina ([dissertation](https://www.pushkin.institute/science/dissovet/dis_laposhina.pdf), table 9) reports the average share of words above the level's official list in 802 textbook texts: 12% at A1, 18% at A2, 17% at B1, 10% at B2 and 7% at C1, without names. These are averages, not ranges, and use other word lists than the app, so they were not adopted; the texts themselves would be needed.
- Which levelled Japanese texts could replace the assumed vocabulary limits, and the sentence lengths at N2 and above? The [corpus](https://github.com/reynoldsnlp/japanese_readability_corpus) of Reynolds & Ivie was no longer available on 2026-12-13.
