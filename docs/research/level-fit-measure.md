# Measuring level fit against published texts

- **Question:** How should the benchmark say whether generated stories fit their level, and which error is acceptable?
- **Review date:** 2026-12-29. Five Consensus searches (level control of generated texts, human variability as a ceiling, distances between text distributions, reference intervals, equivalence testing). These were scoped, not systematic. For precedents: a [systematic search](#precedents) in OpenAlex on 2026-12-29.
- **Informs:** [level fit in the story benchmark](../evaluation/generation-tests/story-benchmark/README.md#distance-from-published-texts). It changes nothing in the app.

## Reasoning

An error of 0.7 says nothing by itself. Published texts of one level differ from each other too, so the fair question is not whether a story lies exactly on the middle of its level, but whether it lies where published texts lie. The same error is therefore computed for every published text, and the stories are read against it. Laboratory medicine does this with a reference interval: the values of most healthy people tell which result is unusual.

| Choice | Why |
| --- | --- |
| Middle 80% of the published texts of a level, not lowest to highest | One odd text would stretch the full range: the most distant Spanish A2 text lies 8.0 units off, 90% of them within 1.3. Laboratory practice takes 95%, which needs more texts than most levels have. 80% is our choice; the app's [level ranges](level-indicators.md#ranges) use the same percentiles |
| Signed range, not only a range of errors | Published texts spread unevenly: Spanish A1 runs from 0.72 too easy to 1.30 too hard. An absolute error hides that |
| Share inside the range as the main number | Readable without knowing the unit, and it has a natural target: published texts themselves reach 80% |
| Mean absolute error, not squared | With few stories per level, squaring lets one outlier decide. On the 144 birthday stories the squared error gave the same ranking |
| Bias reported in words and never alone | Stories that are too easy and too hard cancel out. A signed number beside the error was misread as lying on the error's scale |
| Compared with as many published texts of the same languages and levels | A mean of 6 stories varies more than one of 36. Random draws show how much |
| No verdict under three stories; levels with under 40 published texts marked | Both limits are ours; the second follows the reported loss of precision in small reference groups |

**Bias catches what the range misses.** Every story can lie inside the range and still all lean to one side. Gemini 4 Neon's birthday stories had 29 of 35 inside and an ordinary error, but were too hard on the whole.

## Evidence

Read as verbatim abstracts in Consensus.

| Key | Finding | Use here |
| --- | --- | --- |
| `geffreEtAl2009ReferenceValues` | Review: reference intervals usually hold 95% of healthy individuals; recommended are percentiles of at least 120. Limits from few individuals may be highly imprecise. [DOI](https://doi.org/10.1111/j.1939-165x.2009.00179.x) | The method, and its weakness for small levels |
| `leBoedec2019SmallReferenceIntervals` | Simulation with 20 to 120 individuals: parametric limits are best for data close to normal, percentiles otherwise and with about 20. [DOI](https://doi.org/10.1111/vcp.12725) | Percentiles for every level |
| `carloTakeuchi2026Calf` | Learner essays against model texts for the same prompts, A2 to C1: level explained 2.9% of the variance in people's texts and 10.6% in the models'. Neighbouring levels lay further apart in model texts, which the authors link to low-variance production. [DOI](https://doi.org/10.1515/dsll-2025-0019) | Compare the spread too, not only the middle. Learners' writing, not reading texts |
| `drackertEtAl2025GermanInputTexts` | ChatGPT texts for a German reading exam compared with the real exam texts by linguistic features and three experts: useful starting points that need adjusting. [DOI](https://doi.org/10.1017/s0267190525000066) | Published exam texts as the benchmark |
| `pillutlaEtAl2022Mauve` | Compares the distributions of human and generated text rather than single texts; agrees with human judgements. Preprint. [DOI](https://doi.org/10.48550/arxiv.2212.14578) | Precedent for comparing whole distributions |
| `lakensEtAl2018Equivalence` | A non-significant difference is no evidence of equality; test against the smallest difference that matters. [DOI](https://doi.org/10.1177/2515245918770963) | Why the report says that no problem was *found* |
| `lindeEtAl2023EquivalenceDecisions` | Common equivalence tests often need over 250 cases per condition to be useful. [DOI](https://doi.org/10.1037/met0000402) | Why there is no equivalence test yet |

## Precedents

Each part of the measure has been used before. Access: the parts named in `references.bib` were read in full text.

**Search.** OpenAlex, titles and abstracts, 2019 to 2026: 1,347 records. A model sorted them by title and abstract, and the 277 kept and 166 unclear ones were checked a second time; no person has screened them. The 60 that seemed to use published or graded texts, or a human range, were read more closely: 38 in full text, 20 as abstracts, 2 by title only. Works that cite or are cited by the closest papers were followed as well. All ten papers known before were found. One database and a single screening pass, so a study may have been missed.

| Key | What it did | What differs here |
| --- | --- | --- |
| `maheshwaryEtAl2026StoriesCognitiveDisabilities` | Counted how many of 120 generated English stories lay between the lowest and highest of 7 human stories (67.5% for one readability formula), and gave the mean signed difference. [DOI](https://doi.org/10.63317/3b9f4txwp2n2) | **Closest for the share inside a human range.** No language levels; lowest to highest instead of a percentile range; no value that human stories themselves would reach |
| `uchida2025GenerativeAiCefr` | Compared 300 generated English passages with the averages of textbooks per CEFR level on four indicators: too easy at A1 and A2, too hard from B2. [DOI](https://doi.org/10.29140/vli.v14n1.2078) | **Closest for published teaching texts per level.** Averages only, so textbooks' own spread is not considered; one language |
| `bezirhanVonDavier2023ReadingPassages` | Kept only generated passages whose difficulty lay within one standard deviation of published grade 4 reading-test passages; raters then judged both kinds. [DOI](https://doi.org/10.1016/j.caeai.2023.100161) | **Closest for a range of published texts of one level.** Used to choose passages, not to judge a generator; one school grade, English; no value for how many published passages would pass |
| `niethEtAl2026RegisterAware` | Compared generated and human texts per register, with the distance between two human samples as the baseline. [DOI](https://doi.org/10.18653/2026.emnlp-main.34) | **Closest for what as many human texts would get.** Human-likeness, not difficulty or levels; English |
| `alvaManchegoEtAl2025Tsar` | Shared task on simplifying to a CEFR level, scored by the squared error between the target and a classifier's level. [DOI](https://doi.org/10.18653/v1/2025.tsar-1.8) | Treats levels as evenly spaced; no human range |
| `rabihEtAl2026ArabicCefr` | Compared generated Arabic texts with the average linguistic profile of each CEFR level. [DOI](https://doi.org/10.63317/48v7mxywgfja) | Averages only; one language |
| `imperialEtAl2024Standardize` | Compared generated stories with the average features of graded texts per CEFR level, and with a classifier whose accuracy on human texts is given (0.91). [DOI](https://doi.org/10.18653/v1/2024.emnlp-main.94) | Averages and a classifier, no range; English |
| `shenEtAl2025ReadingPractice` | Checked whether the average Lexile score of a tool's passages fell within the middle half expected for a school grade. [DOI](https://doi.org/10.1177/09388982251352564) | One average per tool, not a share of texts; school grades, English |
| `milickaEtAl2026Variation` | Measured the shift of generated texts against the difference between the two halves of human texts. [DOI](https://doi.org/10.1075/ijcl.25151.mil) | Human baseline without levels or difficulty |
| `payamQuinn2026FormalVariation` | Generated novels differed less from each other than human novels, even where the averages matched. Preprint. [DOI](https://doi.org/10.48550/arxiv.2608.12630) | Spread without levels; supports comparing spread as well |
| `murphyOdo2026CefrPrompts` | 500 passages from five tools, A1 to B2. States that without human texts graded by CEFR it can show that tools respond to the level, not that they hit it. [DOI](https://doi.org/10.17323/jle.2026.42984) | Names the gap that this measure addresses |

**Not found:** a study that reads generated texts against ranges of published texts per language level and gives the values that published texts themselves reach, in one language or several. For the 22 studies known only by abstract or title this could not be checked fully. Say "we found no study that", not "the first".

## Limits

- It measures sentence length and word frequency only, so it says nothing about grammar, coherence or whether a story is good. Quality is to be judged separately ([judging text quality](quality-judging.md)).
- Most published texts are articles and exam passages. A story may rightly be somewhat easier.
- The line balances the [sources](reading-time-difficulty.md#source-weights), while the range counts every text once. A large source therefore still shapes the range, and the published texts of a level do not centre exactly on 0.
- The middle and the range of a level come from the same texts, so published texts look slightly closer to their level than new ones would.
- Japanese has 18 to 46 texts per level. French C2 has 50, all exam passages and no fiction. With 17 texts and a line shared with C1, its range started almost at that line, which was put down to the few texts. That was wrong: with 50 it still did. French C2 texts are harder than C1 ones, and with [a line of its own](reading-time-difficulty.md#c1-and-c2) the range runs from 1.16 below to 1.64 above.
- **Japanese ends at N1**, as the JLPT does. C2 stories have no range and are left out. N2 and N1 rest on exam passages only and share a line, because the score does not tell them apart ([Japanese texts](level-indicators.md#ranges)).
- The app's level check steers the pipeline's edits with sentence length and vocabulary too, so an advantage over one prompt on this measure is partly by design.

## Open questions

- With several stories per level, does their spread match that of published texts, or are they more alike? A distance between the two distributions would show it; single stories cannot.
- How wide may a difference be before a reader notices? An equivalence test needs that margin, chosen before looking at the data.
- Do people's level ratings follow this measure?
