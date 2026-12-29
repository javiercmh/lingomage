# Learner text quality: what makes a story suitable for second-language readers

- **Question:** Which features make a fictional text suitable for second-language readers, how can each be measured, and which of them do LingoMage's checks and benchmark already cover?
- **Reviewed:** 2026-12-16. Scoped review via Consensus (literature-review workflow, high effort; 115 papers included by the agent), not systematic. Companion reviews: [story quality](story-quality.md) and [judging text quality](quality-judging.md).
- **Access:** Consensus records. For each source, *abstract* means a verbatim abstract passage was read in Consensus, *excerpt* a verbatim passage from the body, *record* only the title and the agent's summary (provisional, not adopted evidence). No full text was read for this review. Numbers below are only those seen verbatim.
- **Informs:** the evaluation of generated stories against graded readers and published fiction. It sets no rule for stories or prompts. Related: [level indicators](level-indicators.md), [story measures](story-measures.md), [reading and glossing](reading-and-glossing.md), [reading time and difficulty](reading-time-difficulty.md).

Text features and learning gains are kept apart: coverage, cohesion and syntax describe a text; comprehension, reading speed, enjoyment and word learning are reader outcomes, and most of the evidence below links the two only by correlation or short experiments.

## Vocabulary

| Stable key | Access | Finding | Application and limit |
| --- | --- | --- | --- |
| `lauferRavenhorstKalovski2010LexicalThreshold` | abstract | Two thresholds: 95% coverage (4,000–5,000 word families) minimal, 98% (8,000) optimal, proper nouns included. [DOI](https://doi.org/10.64152/10125/66648) | English. |
| `nation2006VocabularySize` | abstract | If 98% coverage is needed for unassisted reading, written text needs 8,000–9,000 word families. [DOI](https://doi.org/10.3138/cmlr.63.1.59) | Corpus estimate, not a reading study. |
| `schmittJiangGrabe2011PercentageKnown` | abstract | Comprehension rose roughly linearly with the share of known words; no threshold. [DOI](https://doi.org/10.1111/j.1540-4781.2011.01146.x) | Thresholds are conventions, not steps. |
| `webbEtAl2025CoverageRevisited` | abstract | Advanced readers did not differ at 90%, 95% and 98% coverage; only 100% was clearly higher. [DOI](https://doi.org/10.64152/10125/67517) | Contradicts a hard 98% rule. |
| `hermanLeeser2022LexicalCoverage` | abstract | For beginning learners of Spanish, 98% coverage predicted recall of 8 of 10 main events. [DOI](https://doi.org/10.1111/modl.12761) | One of few non-English studies. |
| `webbMacalister2012ChildrensText` | abstract | Of 688 texts, those written for learners needed 3,000 word families plus proper nouns for 98%, and repeated mid-frequency words more than children's or adult texts. [DOI](https://doi.org/10.1002/tesq.70) | Graded readers recycle words; a comparison point for generated stories. |
| `wenYu2025OnlineGradedLexical` | abstract | Online graded materials needed 3,000 (minimal) and 6,000 (optimal) word families. [DOI](https://doi.org/10.1177/13621688251320465) | English. |
| `uchiharaEtAl2019Repetition` | abstract | Repetition and incidental word learning correlate at r = .34; spacing, engagement and learner variables moderate it. [DOI](https://doi.org/10.1111/lang.12343) | Already in [reading and glossing](reading-and-glossing.md). |
| `webb2007Repetition` | abstract | Ten encounters in context can give sizeable gains; full knowledge may need more. [DOI](https://doi.org/10.1093/applin/aml048) | |
| `pellicerSanchez2015Incidental` | abstract | After eight encounters readers recognized the form of 86% and the meaning of 75% of new words, and recalled 55%. [DOI](https://doi.org/10.1017/s0272263115000224) | Eye tracking; recall lags recognition. |
| `nguyen2026ChatGPTLexicalProfile` | excerpt | ChatGPT texts for A1 and A2 needed the same vocabulary size as B1 texts. [DOI](https://doi.org/10.58304/ijts.260211) | Generated beginner texts drift upward; LingoMage's level check exists for this. |

LingoMage counts words above a level list, not words a reader does not know ([level indicators](level-indicators.md#use-in-the-app)), so coverage thresholds compare only loosely. What the benchmark does not yet report is **recycling**: how often words above the level return within a story, which graded readers do on purpose.

## Readability and level

| Stable key | Access | Finding | Application and limit |
| --- | --- | --- | --- |
| `crossleyGreenfieldMcNamara2008CohMetrix` | abstract | Three Coh-Metrix measures (lexical coreference, syntactic similarity of sentences, word frequency) predicted difficulty for Japanese learners of English better than traditional formulas. [DOI](https://doi.org/10.1002/j.1545-7249.2008.tb00142.x) | English. |
| `crossleyAllenMcNamara2011ReadabilityFormulas` | abstract, excerpt | The Coh-Metrix L2 Reading Index beat traditional formulas but classified only 59% of levels correctly. [DOI](https://doi.org/10.64152/10125/66657) | Better than formulas is not adequate. |
| `nahatame2021ReadabilityEyeTracking` | abstract | Newer formulas often predicted L2 eye movements better than traditional ones. [DOI](https://doi.org/10.1111/lang.12455) | |
| `zhangLu2024ComparativeJudgment` | abstract | Lexical, syntactic and discourse features explained 48% of learners' judged comprehensibility and 55% of reading speed. [DOI](https://doi.org/10.1111/lang.12633) | |
| `zhangLu2025LinguisticComplexity` | abstract | 62.6% exact accuracy over six CEFR levels, 82.6% over three. [DOI](https://doi.org/10.1017/s0272263125101125) | Adjacent levels blur; already used in [level indicators](level-indicators.md). |
| `reynoldsIvie2023JapaneseReadability` | excerpt | Japanese readability depends on type–token ratios, kanji ratios, verbs and sentence length; orthographic variation matters, unlike in other languages. [DOI](https://doi.org/10.4995/eurocall2023.2023.16989) | Japanese needs its own features. |
| `jeonYamashita2014ReadingCorrelates` | abstract | Grammar (r = .85) and vocabulary knowledge (r = .79) correlate most with L2 reading comprehension. [DOI](https://doi.org/10.1111/lang.12034) | Reader knowledge, not text; supports measuring lexical and syntactic load. |
| `koizumi2012LexicalDiversityLength`, `zenkerKyle2020LexicalDiversityLength` | abstract | MTLD and MATTR are least affected by text length; MTLD needs at least 100 tokens. [DOI](https://doi.org/10.7820/vli.v01.1.koizumi), [DOI](https://doi.org/10.1016/j.asw.2020.100505) | Use these, not type–token ratio, for short stories. |

## Cohesion, simplification and naturalness

| Stable key | Access | Finding | Application and limit |
| --- | --- | --- | --- |
| `crossleyYangMcNamara2014Simplified` | abstract | Beginning-level simplified texts were read faster and understood better than intermediate and authentic ones. [DOI](https://doi.org/10.64152/10125/66686) | |
| `crossleyAllenMcNamara2012Simplification` | abstract | Lower-level texts were lexically and syntactically simpler and **more cohesive** than higher-level ones. [DOI](https://doi.org/10.1177/1362168811423456) | Cohesion should fall with level, not stay flat. |
| `hosoda2016Cohesion` | abstract | Cohesion helped recall of explicit ideas at all levels; for relations in the text, low-proficiency readers did better with high cohesion and high-proficiency readers with low cohesion. [DOI](https://doi.org/10.20581/arele.27.0_201) | More cohesion is not always better. |
| `nahatame2017Coherence` | abstract | Lower-proficiency readers judged connection by shared meaning, higher-proficiency readers by cause. [DOI](https://doi.org/10.64152/10125/66729) | |
| `odo2025AISimplified` | abstract | AI- and human-simplified texts were no easier than the original once topic familiarity was accounted for. [DOI](https://doi.org/10.64152/10125/73627) | Simplifying words is not enough. |
| `anEtAl2024BackgroundKnowledge` | abstract | Background knowledge helped comprehension and sometimes speed; on hard topics it could outweigh any single kind of language knowledge. [DOI](https://doi.org/10.1111/ijal.12601) | Topic familiarity is part of difficulty. |
| `drackertEtAl2025GermanInputTexts` | abstract | Generated German reading texts needed fewer nominalizations, lower lexical density, less technical vocabulary and fewer calques from English. [DOI](https://doi.org/10.1017/s0267190525000066) | Direct evidence for German; naturalness errors are specific. |
| `dizonKurose2026ChatGPTJapaneseItems` | abstract | Raters of ChatGPT Japanese test items raised naturalness and cohesion, but saw no major difference overall. [DOI](https://doi.org/10.29140/lea.2026.104152) | Test items, not stories. |
| `parkDerakhshan2026GutenbergEFL` | abstract, excerpt | Vocabulary-controlled generated stories had high vocabulary precision but needed human correction of occasional breaks in coherence and cultural nuance. Learners scored higher on them (d = 1.43), which the authors partly attribute to easier generated questions. [DOI](https://doi.org/10.1186/s40468-026-00429-5) | Not evidence that generated stories are better texts. |
| `maheshwaryEtAl2026StoriesCognitiveDisabilities` | full text | Generated simple stories met readability targets about two-thirds of the time, but only 5% fell in the human range for similarity of neighbouring sentences. [DOI](https://doi.org/10.63317/3b9f4txwp2n2) | Coherence between sentences is a known gap of generated simple text. |

## Engagement of learners

| Stable key | Access | Finding | Application and limit |
| --- | --- | --- | --- |
| `ramachersWillems2023ShortStoriesFL` | excerpt | Dutch adolescents learning German were less absorbed by a German short story than by its translation; absorption and appreciation were strongly related. The adapted Story World Absorption Scale had α = .94. [DOI](https://doi.org/10.1016/j.system.2023.103211) | A validated reader measure that works in a foreign language. |
| `velizCampos2026GradedReadersEngagement` | abstract | Reading enjoyment and self-efficacy correlated (ρ = .66); learners named familiar vocabulary, accessible syntax, engaging plots, suspense and genre, and complained of level mismatch and dull themes. [DOI](https://doi.org/10.1080/10573569.2026.2735881) | Adolescents, English, partly interviews. |
| `tabataSandom2013GradedReadersJapanese` | excerpt | Learners of Japanese engaged with content (top-down comments) in the graded version, but struggled with unfamiliar words in the original. [DOI](https://doi.org/10.64152/10125/66871) | Accessibility frees attention for the story. |
| `yangEtAl2021TextDifficultyER` | abstract | In extensive reading, easier texts (i−1) improved literal comprehension; harder ones (i+1) raised motivation. [DOI](https://doi.org/10.64152/10125/67394) | Easier is not always more motivating. |
| `canningNelson2018SilasMarner` | abstract | An authentic novel afforded meaning-making that graded versions would not. [DOI](https://doi.org/10.5070/l210235419) | Single case; what simplification can lose. |

## Materials checklists

Published materials-evaluation checklists report reliability (for example a Rasch-validated textbook checklist, `robertsEtAl2022MELTEC`, abstract, [DOI](https://doi.org/10.17507/jltr.1301.05)) but evaluate whole textbooks, not single stories. None was found that joins level fit with story quality; the agent named this as a gap.

## Measure inventory

Operational definitions: [text quality measures](../evaluation/generation-tests/text-quality-measures.md).

| Construct | Measure | Kind | LingoMage today | Status |
| --- | --- | --- | --- | --- |
| Lexical load | Share of words above the level; frequency profile | computed | Level check, `score` | Supported; thresholds are conventions |
| Recycling | Returns of words above the level within a story | computed | Not measured | Supported for learning, `webbMacalister2012ChildrensText`; gap |
| Lexical diversity | MTLD or MATTR, 100+ tokens | computed | Variety measured, decides nothing | Supported for short texts |
| Sentence complexity | Narrated sentence length, longest tenth, subordinate clauses | computed | Level check, `style` | Supported |
| Multi-feature level | Model over lexical, syntactic and discourse features | computed | Not used ([why](level-indicators.md#why-the-app-does-not-use-a-regression)) | Supported, adjacent levels blur |
| Cohesion | Content-word overlap, connectives by type | computed | `style` | Supported; should fall with level |
| Causal coherence | Are events linked by cause? | judge | Not measured | Supported ([story quality](story-quality.md)) |
| Naturalness | Calques, nominalizations, unidiomatic phrases | judge or person | "Language" question | Supported for German; needs native readers |
| Clarity of reference | Is it clear who speaks and who has what? | judge | "Clarity" question | Plausible; not tested for L2 |
| Topic familiarity | Is the background known to a learner at this level? | judge | Not measured | Supported as a factor of difficulty |
| Engagement | Story World Absorption Scale, enjoyment | learners | Not measured | Supported; only learners can answer |

## Open questions

- Do recycling counts of LingoMage's stories differ from graded readers of the same level?
- Does cohesion fall from A1 to C1 in generated stories as in graded readers?
- Which naturalness problems recur in each language? This needs native readers, not a judge alone.
- Russian evidence was almost absent from the search.
