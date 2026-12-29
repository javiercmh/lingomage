# Judging text quality: rubrics, AI judges and agreement

- **Question:** How should questions about story and learner-text quality be built and checked, for people and for AI judges, so that their answers can be trusted?
- **Reviewed:** 2026-12-16. Scoped review via Consensus (literature-review workflow, high effort; 111 papers included by the agent), not systematic. Companion reviews: [learner text quality](learner-text-quality.md), [story quality](story-quality.md).
- **Access:** Consensus records. *abstract*: verbatim abstract passage read; *excerpt*: verbatim passage from the body; *record*: title and agent summary only (provisional). No full text read.
- **Informs:** the planned quality study (reliability before use) and the [story benchmark](../evaluation/generation-tests/story-benchmark/README.md#reading-the-stories) questions. The benchmark adopts no AI-judge score until that study shows agreement ([story measures](story-measures.md#not-adopted)).

## Questions for people

| Stable key | Access | Finding | Application and limit |
| --- | --- | --- | --- |
| `jonssonSvingby2007Rubrics` | abstract | Rubrics make scoring more reliable, especially analytic, task-specific ones with exemplars or rater training; they do not by themselves make judgements valid. [DOI](https://doi.org/10.1016/j.edurev.2007.05.002) | One question per construct, with examples. |
| `parkYan2019BinaryScale` | abstract | A binary analytic scale improved rater consensus and consistency over a holistic scale and reduced raters' burden. [DOI](https://doi.org/10.58379/nkdc1529) | ESL placement essays. |
| `bouwerEtAl2023ComparativeJudgement` | abstract | Benchmark rating and pairwise comparative judgement were highly consistent and measured the same construct; benchmark ratings drifted to the middle. [DOI](https://doi.org/10.17239/jowr-2024.15.03.03) | |
| `kinnearEtAl2025CJMeta` | abstract | Over 101 datasets, about ten comparisons per text sufficed; scale separation reliability should exceed .8. [DOI](https://doi.org/10.3758/s13428-025-02744-w) | For "which is better" questions such as engagement. |
| `prestonColman2000ResponseCategories` | abstract | Rating scales with 2–4 points were less reliable and valid than longer ones, up to about 7. [DOI](https://doi.org/10.1016/s0001-6918(99)00050-5) | Questionnaires, not text rubrics; does not argue against fixed categorical answers about what a text contains. |
| `knochChapelle2017RatingValidation` | abstract | In an argument-based validation, rating research backs several inferences (that the scale matches the construct, extrapolation, decisions), not only rater reliability. [DOI](https://doi.org/10.1177/0265532217710049) | Agreement is necessary, not sufficient. |
| `chhunEtAl2022HANNA` | abstract, excerpt | Six criteria for generated stories: relevance, coherence, empathy, surprise, engagement, complexity; agreement between raters (ICC) was 29% to 56%. [DOI](https://doi.org/10.48550/arxiv.2208.11646) | Even people agree only moderately on story qualities. |

## AI judges

| Stable key | Access | Finding | Application and limit |
| --- | --- | --- | --- |
| `chhunEtAl2024LLMStoryEval` | abstract, excerpt | LLM ratings matched humans well when ranking systems (0.70 against 0.73 between people) but weakly per story; asking for explanations changed little, detailed guidelines lowered agreement, and 31% of explanations made claims not backed by the story. [DOI](https://doi.org/10.1162/tacl_a_00689) | Judges can compare prompt versions, not grade one story. |
| `chakrabartyEtAl2024ArtOrArtifice` | excerpt | On 14 binary creativity tests, experts agreed moderately (0.41 on average); LLM judges correlated with experts close to zero. [DOI](https://doi.org/10.1145/3613904.3642731) | Literary judgements are hardest. |
| `feinEtAl2026LitBench` | abstract | Best off-the-shelf judge agreed with human preferences in 73% of story pairs, trained reward models in 78%; distilled chain of thought made verification worse. [DOI](https://doi.org/10.18653/v1/2026.eacl-long.362) | Pairwise is where judges do best. |
| `harelCanadaEtAl2024PsychologicalDepth` | abstract | Judges reached Spearman 0.51 with humans on psychological depth, 0.68 for empathy. [DOI](https://doi.org/10.18653/v1/2024.emnlp-main.953) | Varies by dimension. |
| `leeEtAl2025CheckEval` | abstract | Breaking criteria into binary checklist questions raised agreement between judge models by 0.45 and reduced variance. [DOI](https://doi.org/10.18653/v1/2025.emnlp-main.796) | Supports fixed questions over 1–5 scores. |
| `hongEtAl2026Rulers` | abstract | Agreement with people depended on fixed criteria, traceable evidence and calibrated interpretation together. [DOI](https://doi.org/10.18653/2026.emnlp-main.566) | Supports quoting the passage; the effect of quoting alone was not isolated. |
| `haldarHockenmaier2025RatingRoulette` | abstract | The same judge gave different scores across runs (low intra-rater reliability). [DOI](https://doi.org/10.18653/v1/2025.findings-emnlp.1361) | Repeat each judgement. |
| `matlinEtAl2025Suspense` | abstract | Judges detect intended suspense but not its amount or course. | See [story quality](story-quality.md). |

## Biases of AI judges

| Stable key | Access | Finding |
| --- | --- | --- |
| `panicksseryEtAl2024SelfRecognition` | abstract | Judges recognize their own outputs, and the more they do, the more they prefer them. [DOI](https://doi.org/10.52202/079017-2197) |
| `wataokaEtAl2024SelfPreference` | abstract | Judges rate low-perplexity, familiar text higher than humans do, self-generated or not. Preprint. [DOI](https://doi.org/10.48550/arxiv.2410.21819) |
| `pombalEtAl2026RubricSelfPreference` | abstract | Even with objectively checkable rubrics, judges were up to 50% more likely to pass a failed criterion in their own output. [DOI](https://doi.org/10.52202/087202-0670) |
| `tutoneEtAl2026CreativityLimits` | abstract | LLM judges preferred AI-written stories over the unpredictability of human ones. Preprint. |
| `wangEtAl2024NotFair` | abstract | Changing the order of two answers could reverse the verdict; averaging both orders helped. [DOI](https://doi.org/10.18653/v1/2024.acl-long.511) |
| `liEtAl2026ScoringBias` | abstract | Order of rubric items, score labels and reference answers bias scores. [DOI](https://doi.org/10.1007/978-981-92-0372-7_2) |

Product choices that follow: the judge must come from another model family than the writer, and also than the model that wrote the prompts; published texts and generated ones must be judged blind and mixed; pairs are judged in both orders.

## Other languages and learner texts

| Stable key | Access | Finding |
| --- | --- | --- |
| `fuLiu2025MultilingualJudge` | abstract, excerpt | Judges' consistency across languages averaged Fleiss κ ≈ 0.3, better for European languages (Spanish and German κ 0.30–0.61 on one task); multilingual training or size did not fix it. [DOI](https://doi.org/10.18653/v1/2025.findings-emnlp.587) |
| `comellesEtAl2026CEFRPrompting` | abstract | Prompted CEFR rating was moderate and variable; fine-tuning was much better. [DOI](https://doi.org/10.26342/2026-77-34) |
| `thieffryMartinc2026ReadabilityLLM` | abstract | Reasoning and one labelled example per level improved readability rating; more examples added little. Preprint. [DOI](https://doi.org/10.48550/arxiv.2609.24650) |
| `oritaEtAl2026JapaneseAttitudes` | abstract | LLM judges reproduced the direction of Japanese raters' bias against non-native texts, understated one dimension and invented differences between learners' first languages. Preprint. [DOI](https://doi.org/10.48550/arxiv.2608.01629) |

Agreement must be checked per language; a pooled figure over five languages hides the weak ones. Level is better left to the computed [level check](level-indicators.md) than to a judge.

## Agreement statistics

`zapfEtAl2016NominalReliability` (abstract, [DOI](https://doi.org/10.1186/s12874-016-0200-9)): for nominal answers, Fleiss' κ and Krippendorff's α with bootstrap confidence intervals are equally suitable. Rare answers make κ unstable; report how often each answer occurs. Comparative judgement reports scale separation reliability (`kinnearEtAl2025CJMeta`).

**Thresholds are conventions.** The usual floors for chance-corrected agreement, .80, or .667 for tentative conclusions, match power simulations in most content-analysis settings. Small samples or small expected effects need more than .80 (`geiss2021PowerContentAnalysis`, abstract, [DOI](https://doi.org/10.5117/ccr2021.1.003.geis)). Story criteria fall well below these floors even between people: ICC .28 to .56 for HANNA's criteria (`chhunEtAl2022HANNA`), Fleiss κ .41 on average for experts on the creative-writing tests (`chakrabartyEtAl2024ArtOrArtifice`). A fixed floor applied to agreement between a judge and one person would therefore reject most story questions, partly because of the person's own noise.

**Relative tests compare the judge with people.** The alternative annotator test asks whether an LLM agrees with the other annotators at least as well as each human annotator does. It needs a modest annotated subset and several human annotators (`calderonEtAl2025AltTest`, abstract, [DOI](https://doi.org/10.18653/v1/2025.acl-long.782)). Across 20 tasks, judges' agreement with people varied with the property judged, the raters' expertise and whether the text was generated. The authors advise validating a judge on each task before use (`bavarescoEtAl2025JudgeBench`, abstract and excerpts, [DOI](https://doi.org/10.18653/v1/2025.acl-short.20)).

## What this means for the quality study

Status: recommendations from the literature, not yet tried.

1. Keep fixed answers with a quoted passage, one construct per question (`leeEtAl2025CheckEval`, `parkYan2019BinaryScale`, `hongEtAl2026Rulers`). Give one worked example per answer (`jonssonSvingby2007Rubrics`, `thieffryMartinc2026ReadabilityLLM`).
2. No total score; criteria measure different things (`chhunEtAl2022HANNA`).
3. Use pairwise comparison for engagement and overall preference, judged in both orders (`feinEtAl2026LitBench`, `wangEtAl2024NotFair`).
4. Judge from another model family, run at least twice per text; report self-agreement (`haldarHockenmaier2025RatingRoulette`, `pombalEtAl2026RubricSelfPreference`).
5. Report κ or α with bootstrap intervals per question and per language. Fix the decision rule before labelling, and prefer one relative to agreement between people over a fixed floor (`zapfEtAl2016NominalReliability`, `knochChapelle2017RatingValidation`, `calderonEtAl2025AltTest`).
6. Thirty texts can show whether a question works in the reader's languages, not across five.
7. Literary qualities (originality, suspense degree) stay with people (`chakrabartyEtAl2024ArtOrArtifice`, `matlinEtAl2025Suspense`).

## Naturalness and flow: no new question

**Decision, 2026-12-29:** people rate stories with the existing questions; none is added for naturalness or flow. J numbers refer to the [text quality measures](../evaluation/generation-tests/text-quality-measures.md).

| Asked for | Already covered by | Why no separate rating |
| --- | --- | --- |
| Naturalness | J12, phrases that are wrong or unnatural for a native reader | A quoted phrase can be checked; a general impression cannot |
| Flow, as how the text hangs together | J1 causal links, J9 clarity; computed C5 linked sentences | See the evidence below |
| Flow, as the reader's absorption | Nothing, on purpose | It describes the reader, not the text, so it belongs in a study with learners |

| Stable key | Access | Finding | Application and limit |
| --- | --- | --- | --- |
| `chhunEtAl2022HANNA` | excerpt | Story studies use coherence, narrative flow, overall quality and others, with no consensus on a set; agreement on its own six criteria was only moderate. | No established flow question to adopt. |
| `maimonTsarfaty2023CoheSentia` | abstract | On 500 generated paragraphs, annotators agreed more when they scored coherence sentence by sentence, with reasons, than with one overall score. [DOI](https://doi.org/10.18653/v1/2023.emnlp-main.324) | If a question is ever needed, mark the breaks. Size of the difference not read. |
| `bursteinEtAl2014InnerAnnotator` | abstract | **Against:** substantial agreement on a 4-point scale of discourse coherence, with annotators' own protocols. [DOI](https://doi.org/10.3115/v1/w14-4906) | Essays, not stories: an overall rating can be reliable, so agreement alone does not rule it out. |
| `thissenEtAl2018ReadingFlow` | abstract | The Reading Flow Short Scale measures the reader's flow state; it relates to reading pleasure and to the fit between skill and challenge. [DOI](https://doi.org/10.3389/fpsyg.2018.02542) | 229 readers of self-chosen novels; a candidate for the learner study. |

**Certainty:** moderate. The main reason is that the questions exist already; the evidence on agreement is mixed and comes from other kinds of text. The coverage by J1 and J9 is our judgement and untested.

**Revisit** if raters in the quality study report breaks between sentences that J1, J9 and J12 do not catch. Then ask them to mark each break and say why.

**Search, 2026-12-29:** Consensus, three queries (human evaluation of generated text and stories; cohesion and naturalness in second-language reading; processing fluency and narrative flow), first 20 results each; OpenAlex, seven wordings on coherence, naturalness, flow and rater agreement, first 25 of 64. Scoped, not systematic.

## Open questions

- Does quoting the passage, on its own, raise agreement with people?
- Which questions reach agreement in German, Spanish, Russian and Japanese, not only English?
- Do learners' judgements of a story agree with those of a fluent reader?
