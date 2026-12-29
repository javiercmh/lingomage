# Measuring level fit against published texts

- **Question:** How should the benchmark say whether generated stories fit their level, and which error is acceptable?
- **Review date:** 2026-12-29. Five Consensus searches (level control of generated texts, human variability as a ceiling, distances between text distributions, reference intervals, equivalence testing). For precedents: five more Consensus searches and two in OpenAlex (seven keyword wordings and one in plain language, from 2021). Scoped, not systematic.
- **Informs:** [level fit in the story benchmark](../evaluation/generation-tests/story-benchmark/README.md#distance-from-published-texts). It changes nothing in the app.

## Reasoning

An error of 0.7 says nothing by itself. Published texts of one level differ from each other too, so the fair question is not whether a story lies exactly on the middle of its level, but whether it lies where published texts lie. The same error is therefore computed for every published text, and the stories are read against it. Laboratory medicine does this with a reference interval: the values of most healthy people tell which result is unusual.

| Choice | Why |
| --- | --- |
| Middle 80% of the published texts of a level, not lowest to highest | One odd text would stretch the full range: the most distant Spanish A2 text lies 8.2 units off, 90% of them within 1.4. Laboratory practice takes 95%, which needs more texts than most levels have. 80% is our choice; the app's [level ranges](level-indicators.md#ranges) use the same percentiles |
| Signed range, not only a range of errors | Published texts spread unevenly: Spanish A1 runs from 0.62 too easy to 1.34 too hard. An absolute error hides that |
| Share inside the range as the main number | Readable without knowing the unit, and it has a natural target: published texts themselves reach 80% |
| Mean absolute error, not squared | With few stories per level, squaring lets one outlier decide. On the 144 birthday stories the squared error gave the same ranking |
| Bias reported in words and never alone | Stories that are too easy and too hard cancel out. A signed number beside the error was misread as lying on the error's scale |
| Compared with as many published texts of the same languages and levels | A mean of 6 stories varies more than one of 36. Random draws show how much |
| No verdict under three stories; levels with under 40 published texts marked | Both limits are ours; the second follows the reported loss of precision in small reference groups |

**Bias catches what the range misses.** Every story can lie inside the range and still all lean to one side. Gemini 4 Neon's birthday stories had 28 of 36 inside and an ordinary error, but were too hard on the whole.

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

| Key | What it did | What differs here |
| --- | --- | --- |
| `maheshwaryEtAl2026StoriesCognitiveDisabilities` | Counted how many of 120 generated English stories lay between the lowest and highest of 7 human stories (67.5% for one readability formula), and gave the mean signed difference. [DOI](https://doi.org/10.63317/3b9f4txwp2n2) | **Closest for the share inside a human range.** No language levels; lowest to highest instead of a percentile range; no value that human stories themselves would reach |
| `uchida2025GenerativeAiCefr` | Compared 300 generated English passages with the averages of textbooks per CEFR level on four indicators: too easy at A1 and A2, too hard from B2. [DOI](https://doi.org/10.29140/vli.v14n1.2078) | **Closest for published teaching texts per level.** Averages only, so textbooks' own spread is not considered; one language |
| `niethEtAl2026RegisterAware` | Compared generated and human texts per register, with the distance between two human samples as the baseline. [DOI](https://doi.org/10.18653/2026.emnlp-main.34) | **Closest for what as many human texts would get.** Human-likeness, not difficulty or levels; English |
| `alvaManchegoEtAl2025Tsar` | Shared task on simplifying to a CEFR level, scored by the squared error between the target and a classifier's level. [DOI](https://doi.org/10.18653/v1/2025.tsar-1.8) | Treats levels as evenly spaced; no human range |
| `rabihEtAl2026ArabicCefr` | Compared generated Arabic texts with the average linguistic profile of each CEFR level. [DOI](https://doi.org/10.63317/48v7mxywgfja) | Averages only; one language |
| `murphyOdo2026CefrPrompts` | 500 passages from five tools, A1 to B2. States that without human texts graded by CEFR it can show that tools respond to the level, not that they hit it. [DOI](https://doi.org/10.17323/jle.2026.42984) | Names the gap that this measure addresses |

**Not found:** a paper that reads generated texts against percentile ranges of published texts per language level, in several languages on one scale, beside the values that as many published texts would get. That is a result of this search, not proof that none exists.

## Limits

- It measures sentence length and word frequency only, so it says nothing about grammar, coherence or whether a story is good. Quality is to be judged separately ([judging text quality](quality-judging.md)).
- Most published texts are articles and exam passages. A story may rightly be somewhat easier.
- The middle and the range of a level come from the same texts, so published texts look slightly closer to their level than new ones would.
- French C2 has 17 texts, Japanese 21 to 46 per level. Japanese C2 has none and borrows the range of N1.
- The app's level check steers the pipeline's edits with sentence length and vocabulary too, so an advantage over one prompt on this measure is partly by design.

## Open questions

- With several stories per level, does their spread match that of published texts, or are they more alike? A distance between the two distributions would show it; single stories cannot.
- How wide may a difference be before a reader notices? An equivalence test needs that margin, chosen before looking at the data.
- Do people's level ratings follow this measure?
