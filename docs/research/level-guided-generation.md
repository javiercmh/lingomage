# Level-guided generation

- **Question:** What evidence supports generating stories at a self-selected level with optional planned language, and what may be claimed?
- **Reviewed:** 2026-10-13. Scoped review via Consensus.
- **Access:** Consensus records and abstracts; full methods and results not independently reviewed. Glossing evidence uses the publisher abstract recorded in [reading and glossing](reading-and-glossing.md). CALM is an arXiv preprint, not peer reviewed.
- **Informs:** [PED-004](../pedagogy/PED-004-level-guided-generation.md).

## Sources

| Stable key | Finding | Application and limitation |
| --- | --- | --- |
| `liZhang2021SelfAssessment` | 67 studies; self-assessment/performance correlation r=.466. [DOI](https://doi.org/10.1177/0265532220932481) | A selected level is useful orientation, not measured proficiency or an individual known-word inventory. |
| `ashton2014ReadingSelfAssessment` | German/Japanese/Urdu reading self-assessment showed common factors and language-specific progression. [DOI](https://doi.org/10.1016/j.system.2013.11.006) | Use reading-specific, language-sensitive descriptions. Adult app users and shortened descriptors were not validated. |
| `hermanLeeser2022LexicalCoverage` | 50 beginning Spanish learners; lexical coverage related to comprehension; 98% predicted recall of eight of ten main events. [DOI](https://doi.org/10.1111/modl.12761) | Minimize unnecessary unfamiliar vocabulary. Coverage concerns known running-word tokens, not glossary size; no personal coverage estimate follows from a level selection. |
| `crossleyAllenMcNamara2012Simplification` | Analysis of 300 graded news texts found differences in lexical/syntactic sophistication and cohesive features. [DOI](https://doi.org/10.1177/1362168811423456) | Guide cohesion as well as syntax and lexis. This observational text analysis does not demonstrate this app's learning effect. |
| `odo2025ModifiedInput` | Review/network meta-analysis: 34 studies, n=4742; simplification and elaboration improved comprehension relative to authentic texts; risk of bias unclear. [DOI](https://doi.org/10.18823/asiatefl.2025.22.2.4.253) | Use accessible surrounding language and contextual paraphrase. Does not determine optimum narrative length or validate generated fiction. |
| `glandorfMeurers2024GrammarControl` | Grammar-pattern detectors and ranking improved control in English educational generation. [Record](https://consensus.app/papers/towards-finegrained-pedagogical-control-over-english-glandorf-meurers/17f1501f56d65358904e9a22f594501a/) | Use explicit grammar guidance. Two prompts do not reproduce their detector/ranking method; findings cannot establish equivalent four-language control. |
| `malikEtAl2024CALM` | Compared prompting, fine-tuning and RL; CALM outperformed compared strategies, with small human evaluation. [DOI](https://doi.org/10.48550/arxiv.2406.03030) | Requested level is not verification. This app neither trains CALM nor uses a validated independent difficulty scorer. |
| `yanagisawaWebbUchihara2020Glossing` | 42 studies, 3802 participants; glossed reading benefited vocabulary learning; L1 glosses outperformed L2 glosses. [DOI](https://doi.org/10.1017/S0272263119000688) | Retain contextual English notes. English is not every learner's L1; glossary formats and AI note quality remain limitations. |

## Standards and product choices

Official orientation sources (stable keys `councilEuropeCEFRLevels`, `jlptLevelSummary`, `spbpuTORFLLevels`): [CEFR levels and self-assessment](https://www.coe.int/en/web/common-european-framework-reference-languages/level-descriptions), [JLPT reading summaries](https://www.jlpt.jp/e/about/levelsummary.html), [TORFL terminology](https://english.spbstu.ru/education/programs/short-term-programs/russian-language-studies/testing-center-russian-as-foreign-language/). CEFR webpage and retrieved official search excerpts were reviewed; JLPT summary full-page fetch timed out. [JLPT FAQ](https://www.jlpt.jp/e/faq/) explains that exhaustive vocabulary/grammar specifications are not published. The app's English summaries paraphrase expectations; they are not official scored instruments or official curricula.

A two-call language-plan/writing pipeline, maximum five practice vocabulary candidates and two grammar focuses, and one scene per chapter are product assumptions. No cited study validates those counts or stages. Removing the former story-length quota gives context room to develop; it is not a research claim that longer or unrestricted texts are better. Candidates may be omitted to preserve natural prose. There is no reader-feedback or automatic advancement feature.

## Scene-specific vocabulary

Consensus follow-up on 2026-11-17. Reviewed the vocabulary-selection paper and the reading-study abstracts.

- `hidalgoRufat2022VocabularySelection` compared corpus frequency, native-speaker lexical availability and Instituto Cervantes thematic inventories. The sources covered different needs. The published pilot reports body parts and draws its native-speaker sample from Spain. This supports consulting complementary sources and checking regional usage when selecting examples. [Paper](https://dialnet.unirioja.es/descarga/articulo/8816136.pdf)
- `pulido2007LexicalInferencing` studied 35 adult L2 Spanish learners reading narratives with invented target words. Topic familiarity and knowledge of the surrounding vocabulary were associated with successful inference. [DOI](https://doi.org/10.1093/applin/aml049)
- `kaivanpanahRahimi2017ContextualClues` studied 67 learners of English. More contextual clues and topic familiarity helped, with about 56% inference accuracy overall. The two reading studies used human-authored texts. Accessible clues in generated prose are an evidence-informed design choice awaiting qualified review across the four languages. [DOI](https://doi.org/10.30827/digibug.53951)

## Text length and scope (2026-11-26)

Consensus search records; abstracts only unless stated.

- More reading of the same story gives more encounters: a book-length treatment produced more incidental word learning and a higher pick-up rate than shorter tasks (`horstCobbMeara1998ClockworkOrange`); number of exposures was the strongest predictor of learning while reading five novel chapters (`godfroidEtAl2017NaturalReading`); words met fewer than eight times in a graded reader were not retained after three months (`waringTakaki2003GradedReader`). Learning across several sessions helped delayed retention (`webbEtAl2023IncidentalMetaAnalysis`), which favors a story continued over chapters.
- Short texts: one small study of 7th graders and one conference paper on AI-generated texts favor shorter passages; weak evidence.
- Language models follow vague length instructions poorly and degrade on longer targets (`zhangEtAl2025LIFEBench`, preprint); plain prompts met strict length targets under 30% of the time (`xieLee2025ExactLength`, preprint).
- No study sets a chapter length for language learners. The app wrote two lengths, Scene and Chapter, until 2026-12-31 and writes only scenes since (owner decision, not evidence that shorter is better); it pairs the structure with a soft range, not a validated quota. The ranges are product choices, except for beginner scenes since 2026-12-29 (next section).

## Beginner scene lengths (2026-12-29)

No study was found that sets a length for beginning readers (search above: abstracts only, not systematic). The scene lengths of A1, A2, N5 and N4 therefore follow publishing practice. Measured with `node scripts/evaluation/scene-lengths.mjs` on the published texts in `.reference-texts/`.

- **Upper end:** the length of a typical complete text of the level: the median of each source, then the median of those, so that no large source dominates. A1: 138.5 words over 12 sources (medians 80 to 304). A2: 186 words over 9 (96 to 804). Rounded down to 135 and 185.
- **Lower end:** 60% of the upper end, about the spread of the other ranges. A product choice.
- **Japanese:** converted from words, so that every language gets about the same amount of story. In 27 children’s stories that Global Storybooks has in all six languages, a word is 2.7 Japanese characters (median; middle half 2.5 to 3.2). Their share of kanji is close to that of our N5 and N4 stories. N5 ends at 365 characters; the medians of the two N5 reader collections are 348 and 380. At N4 those are 465 and 831, for whole booklets, against 500 here.
- **Left out:** ELG texts (cut to a fixed size), HablaCultura (single paragraphs) and RuAdapt (fragments bundled by our script). Exam passages of the Instituto Cervantes count from 80 words.

Limits: the sources mix exam passages, sample chapters and whole booklets, some with two or three texts. The rule was chosen after seeing the figures. It describes what publishers do and says nothing about comprehension, motivation or learning.

## Japanese polite and plain style at N5 and N4 (2026-12-29)

Normal OpenAlex and Consensus search (not a systematic review). Hmeljak Sangawa (2016) and Tabata-Sandom (2013) were read via Consensus full-text excerpts; all other studies below were read as abstracts only.

- **No direct study** was found comparing `です/ます` vs plain (`だ/である`) narration, or an all-polite vs mixed diet of stories, on N5/N4 reading comprehension or learning.
- **Beginner simplification and graded readers** favor `です/ます` first for readability: Hmeljak Sangawa (2016, [DOI](https://doi.org/10.4312/ala.6.1.9-33)) found that JFL textbook rewriters prefer standard polite forms learned early in formal courses over colloquial/plain morphology learned later; graded-reader research (Tabata-Sandom 2013, [DOI](https://doi.org/10.64152/10125/66871); Mohar 2024, [DOI](https://doi.org/10.64152/10125/67468)) and NPO Tadoku guidelines similarly center early levels on `です/ます` and introduce plain narration progressively. Our published reference texts reflect this (N5: 41/49 polite, 6 mixed, 2 plain; N4: 31/33 polite, 1 mixed, 1 plain).
- **Style consistency within a text:** Sumida (2026, [record](https://seika.repo.nii.ac.jp/records/2000213)) analyzed native polite/plain alternation in writing and argued that strict style unification remains effective at beginner and intermediate levels, reserving deliberate narration-level alternation for advanced learners.
- **Pragmatics and written-register exposure:** Iwasaki (2008, [DOI](https://doi.org/10.1093/applin/amn047)), Ishida (2007, [PDF](http://nflrc.hawaii.edu/CJKProceedings/ishida/ishida.pdf)), Taguchi & Yoshimi (2019, [DOI](https://doi.org/10.4324/9781315177021-7)), Iwasaki (2016, [DOI](https://doi.org/10.1057/978-1-137-49892-2_7)) and Konishi (2024, [DOI](https://doi.org/10.15084/0002000277)) show that over-relying on `です/ます` alone leaves learners underprepared for plain forms, style-shifting and written registers.
- **App decision:** leave N5/N4 narration style unspecified (the edit rule that kept it, `KEEP_REGISTER`, was removed on 2026-12-31). Measured outputs show 0 mixed-narration errors across 105 GPT-6.2 Sol N5/N4 stories (N5: 56/59 polite; N4: 44/46 plain) and 12 benchmark `2026-12-29.1` scenes (Sol and Gemini 4 Neon), with casual plain dialogue between friends/family and polite dialogue toward strangers or shopkeepers. No prompt change is warranted without learner evidence.

## Open validation

Qualified review across all four languages and low, middle and high levels; usability evaluation; learner comprehension and retention. Offline fixtures verify engineering behavior, not language suitability.
