# Text quality measures

**Status: definitions of 2026-12-16; C9 to C12 computed since 2026-12-18.** They turn the measure inventories of [learner text quality](../../research/learner-text-quality.md#measure-inventory) and [story quality](../../research/story-quality.md#measure-inventory) into measures that can be computed or asked. Measures marked *existing* are already printed by `score`, `style` or the level check. C9 to C12 are computed from judge answers by [`judge-measures.mjs`](../../../scripts/evaluation/judge-measures.mjs); asking the judge is not part of the benchmark command. No judge question here has been tested for agreement. Until the [quality study](#validation) keeps a question, its answers describe stories and decide nothing.

The measures are used to compare generated stories with the one-prompt control, graded readers and published fiction ([story benchmark](story-benchmark/README.md)), to find gaps, and to judge prompt changes.

## Rules for every measure

- **Describe, don't total.** Report each measure on its own, as a median with the 25th and 75th percentiles, or as counts ("4 of 20"), by language and level band. Criteria measure different things, and even people agree only moderately on story qualities (`chhunEtAl2022HANNA`). There is no overall score.
- **Like with like.** Compare within one language, the nearest level and similar length. The texts are fiction only. Publishers' level names are not equivalent. Measures of a whole story (ending, change, sameness) are used only on complete texts, never on the published excerpts.
- **No target unless stated.** Graded readers and published fiction show what is usual, not what is best.
- **The judge finds, code counts.** Where possible a judge only extracts what is in the text: events, links, elements and passages, each with a quote. Code checks the quotes and computes the numbers. This keeps each judgement small and checkable (`leeEtAl2025CheckEval`, `parkYan2019BinaryScale`).
- **Sets as well as stories.** Some measures show only across stories on one topic or one level. They are reported per set.

## Computed measures

| Id | Construct | Measure | Status | Compare with | Evidence |
| --- | --- | --- | --- | --- | --- |
| C1 | Lexical load | `above`: share of running words above the level list, with names left out and planned topic words counted once. Also `atLevel`. | existing (level check, `score`) | Level ranges from graded readers | `lauferRavenhorstKalovski2010LexicalThreshold`, `webbEtAl2025CoverageRevisited`; lists are not what a reader knows ([level indicators](../../research/level-indicators.md#use-in-the-app)) |
| C2 | Recycling | In the first 100 words of each text, lemmas above the level that a graded word list has (so names never count), summed over a group: **hardTypes** (how many), **recycled** (the share that occur at least twice in their text, %), **recycledUnplanned** (the same without the plan's topic words, which the plan repeats on purpose) and **returns** (mean occurrences). Shares need at least 10 such lemmas in the group. | existing (`style`; `recycling` in `story-style.mjs`) | Graded readers with a CEFR or JLPT level, by their first level | `webbMacalister2012ChildrensText`, `webb2007Repetition`, `uchiharaEtAl2019Repetition` |
| C3 | Lexical diversity | `variety`: mean share of distinct lemmas in a moving window of 50 words (MATTR). Compare only stories of at least 100 words. | existing | Graded readers, published fiction | `koizumi2012LexicalDiversityLength`, `zenkerKyle2020LexicalDiversityLength` |
| C4 | Sentence complexity | `sentenceWords`, `longSentence` (90th percentile) and `clauses`, all of narration; `narrationWords`, `speechWords`, `sentenceVariation` | existing (level check, `style`) | Level ranges, graded readers | [level indicators](../../research/level-indicators.md) |
| C5 | Cohesion | `linkedSentences` (sentences that share a content lemma with the one before); connectives per 100 words by type (`cause`, `contrast`, `addition`). Expected to be higher at lower levels. | existing (`style`) | Graded readers | `crossleyAllenMcNamara2012Simplification`, `kleijnEtAl2019Connectives` |
| C6 | Causal links, in part | `cause` connectives per 100 words. They are only a surface sign; J1 below asks for the links themselves. | existing (`style`) | Graded readers | `nahatame2018PairedSentences` |
| C7 | Perspective | `pronouns` per 100 words; compare within one language only | existing (`style`) | Published fiction | `hartungEtAl2016Pronouns` (one study) |
| C8 | Sameness of wording | Names and phrases of four or more words (six in Japanese) that return across stories of different topics | existing (`style`, `compare`) | Earlier runs, the control | [story measures](../../research/story-measures.md) |
| C9 | Sameness of content | How many stories on one topic share their turn, ending, central object or relationship, from the judge's notes (J10) | computed from judge answers (`judge-measures.mjs`); object and relationship need one grouping request per topic first | Earlier runs, the control | `xuEtAl2025Echoes` |
| C10 | Causal structure | From J1: **linked** (share of events, after the first, that depend on an earlier one), **chain** (events on a path of links from the first event to the last), **isolated** (events with no link at all) | computed from judge answers (`judge-measures.mjs`); no judge command yet | Graded readers, by hand at first | `trabassoSperry1985CausalRelatedness`, `trabassoVanDenBroek1985CausalNarrative` |
| C11 | Episode structure | From J2: elements present out of seven; **complete** when goal, attempt and outcome are all present | computed from judge answers (`judge-measures.mjs`); no judge command yet | Graded readers, by hand at first | `gagarinaEtAl2019MAIN`, `lindgrenEtAl2023MAINOverview` |
| C12 | Emotional range | From J7, per set: distinct feelings, and the share of stories with at least one negative feeling | computed from judge answers (`judge-measures.mjs`); no judge command yet | Earlier runs, published fiction | `tianEtAl2024HumanLevelNarratives`, `bergerEtAl2021EmotionalDynamics` |

**Not adopted:**

- **A model over many features** to place a text at a level ([why](../../research/level-indicators.md#why-the-app-does-not-use-a-regression)).
- **Sentiment arcs from word lists.** The evidence comes from films and novels (`bergerEtAl2021EmotionalDynamics`, `ohmanEtAl2024EmotionArcs`). Scenes of 100 to 600 words give too few words for an arc, and lists differ in quality across the five languages. Revisit this if C12 shows warm stories across most sets. Arcs built from the feelings of events, not from word lists, worked on short student narratives (`somasundaranEtAl2020StudentEmotionArcs`); the other arc studies are in [story quality](../../research/story-quality.md#tension-emotion-and-endings).
- **Originality scores** of single stories ([why](../../research/story-measures.md#creativity)).

## Judge questions

Each question asks for one construct. Its answers are fixed and defined below, and every answer quotes the passage it rests on: code checks that the quote is in the text (`leeEtAl2025CheckEval`, `parkYan2019BinaryScale`, `hongEtAl2026Rulers`). There is no 1–5 scale. Before the pilot, each answer gets one worked example taken from a saved benchmark story (`jonssonSvingby2007Rubrics`, `thieffryMartinc2026ReadabilityLLM`). Published texts are never used as examples, because of their rights.

J3 to J10 and J12 are the benchmark's [reading questions](story-benchmark/README.md#reading-the-stories) (Ending is in J10, Tone is J7, Language is J12), with their answers now fixed. J1, J2, J11 and the second parts of J4 and J5 are new: the reviews found support for these constructs, but no question asked about them.

### J1 Causal links

*List the story's main events in order, at most eight: what happens, not what is described. For each event after the first, name each earlier event without which it would not happen. Do not count an event that merely comes before it in time.*

This is the counterfactual test that Trabasso and Sperry used to build causal networks of stories ("without event A, would B still happen?"; `trabassoSperry1985CausalRelatedness`, full text read; `trabassoVanDenBroek1985CausalNarrative`). Answer: a list of events, each with a quote and the numbers of the earlier events it depends on. Code computes C10. Causal links are the best-supported feature for comprehension and memory (`chenBornstein2024CausalStructure`), and they help second-language readers too (`nahatame2018PairedSentences`).

Warning sign: more than one event in a story is isolated.

A [pilot](https://github.com/javiercmh/lingomage-research/blob/main/benchmarks/causal-rule-pilot-2026-12-18/README.md) gave the judge a fixed event list from story memory and asked only for the links: one AI judge asked twice agreed on them (α .81). A second model agreed with it much less (α .52, English B1) and often gave no links at all. No person has labelled any.

### J2 Episode elements

*For the main character's central episode, mark each element present, with a quote:*

| Element | Present when |
| --- | --- |
| Setting | Time or place is given |
| Initiating event | Something happens that starts the episode |
| Initiating internal state | A character's feeling or thought in response to it is named or shown |
| Goal | A character wants or intends to reach something |
| Attempt | A character acts to reach it |
| Outcome | The attempt leads to a result, success or not |
| Reacting internal state | A feeling or thought in response to the outcome is named or shown |

These are the elements of MAIN's story-structure score (`gagarinaEtAl2019MAIN`, `lindgrenEtAl2023MAINOverview`). MAIN was built for children's oral retellings from pictures, so using it on written scenes is an adaptation that has not been tested. Code computes C11. Identifiable characters are an antecedent of transportation in the model of `vanLaerEtAl2014TransportationMeta`.

Warning sign: no goal, or a goal with no attempt.

### J3 Change

*What is different at the end for someone?* Answers: knowledge, feeling, relationship, decision, situation, nothing. Give the person, the answer and quotes from before and after.

Support is indirect: J2's outcome and reaction cover part of it, and no study shows that a character must change.

### J4 Curiosity

*Where does a reader first want to know something, and what?* Quote the passage and say what the reader wants to know in up to ten words.

*Second part:* is it answered later (quote the answer), left open on purpose at the end, or never taken up again?

Answers: answered, left open, dropped, nowhere. A judge can say where curiosity arises, not how strong it is (`bermejoBerrosEtAl2022NarrativeTension`, `matlinEtAl2025Suspense`), so there is no question on degree.

### J5 Turn and its fit

*What makes the moment worth telling?* Answers: obstacle, choice, discovery, memory, question, surprise, none.

*Fit:* looking back from the end, is the turn prepared by something earlier? Answers:

- **prepared:** quote the earlier passage;
- **unprepared:** it could not have been expected;
- **no turn**.

Generated stories reach surprise or coherence in hindsight, rarely both (`wagnerEtAl2025FairPlay`, preprint). The fit part adds the half the benchmark question lacked.

### J6 Conflict

*If something goes wrong, where does it come from?* Answers: the idea of the story, a person's wish or character, chance alone, nothing goes wrong.

If the answer is chance alone, also say whether the story would work without it (yes or no).

### J7 Feelings

*List every feeling that a character has, named or shown, with the character and a quote.* Label each as positive, negative or mixed.

Code computes C12 per set. Generated stories lean positive (`tianEtAl2024HumanLevelNarratives`).

### J8 Said or shown

*For the main feeling or motive, does the narrator name it, do actions or speech show it, or both?* Quote the passage.

The evidence that showing is better is weak (`castano2024LessIsMore`), so the answer describes a set and is not a fault in one story.

### J9 Clarity

*Quote every passage where it is unclear who speaks, who does something, or who has what.* Answer: none, or the passages.

### J10 Sameness notes

*In at most five words each, name the story's turn, its ending (stays in the moment, open question, plans another day, settles everything, sums up), its central object and the relationship between its people.*

Code compares these notes across stories on one topic (C9).

### J11 Background knowledge

*Does understanding the story need knowledge a learner at this level may lack, such as a custom, a place, an institution or a technical matter?* Answers:

- **none**;
- **explained in the text**;
- **unexplained:** quote the passage and name what is needed.

Topic familiarity changes difficulty beyond words and sentences (`anEtAl2024BackgroundKnowledge`, `odo2025AISimplified`).

### J12 Language flags

*Quote every phrase that is wrong or unnatural for a native reader of this language and variety, and give its kind:* grammar, word choice or collocation, calque from English, nominal or written style where speech is expected, register.

Code reports flags per 100 words. A flag is a candidate, not a finding: native readers confirm or reject it, because naturalness errors are specific to each language (`drackertEtAl2025GermanInputTexts`, `dizonKurose2026ChatGPTJapaneseItems`).

### Left to people

The judge does not ask these questions:

- **Literary qualities**, such as originality, whether an ending is earned, and subtext. The 14 binary tests of creative writing (`chakrabartyEtAl2024ArtOrArtifice`) are the reference here: experts agreed on them at a Fleiss κ of 0.41 on average, while LLM judges did not correlate positively with experts. These tests can serve a later expert rating. They are not judge questions.
- **Degree of suspense** (`matlinEtAl2025Suspense`).
- **Holistic 1–5 criteria** such as HANNA's coherence or engagement (`chhunEtAl2022HANNA`): people agreed on them with an ICC of only 0.28 to 0.56.

## Pairwise preference

The pairwise question is asked only between two generated versions: two prompts, or the pipeline against the control, on the same topic and level.

*Which of these two stories would a learner at this level more want to keep reading?* Answers: A, B or no difference, with one quote from each story.

- Ask in both orders. A pair counts only when both orders agree, and the share of pairs that agree is reported with the result (`wangEtAl2024NotFair`, `feinEtAl2026LitBench`).
- Never compare a generated story with a published one this way, because judges recognize published texts.

This stands in for engagement. It is not a measure of it: only learners can report engagement.

## Reader measures

**Deferred to the user study.** Nothing here is planned before learners read LingoMage stories in a study under the [learning evaluation plan](../learning-evaluation-plan.md). These measures are answered by learners, never by a judge. What that study will need is recorded now, so that it starts from the evidence. Three things are needed together:

- **Absorption: the Story World Absorption Scale.** It has 18 items in four parts (attention, transportation, emotional engagement and mental imagery), each answered from −3 to 3 (completely disagree to completely agree). The items are in Table 6 of `kuijpersEtAl2014StoryWorldAbsorption` (p. 109); full text read. No second absorption scale is needed. The scale correlated with the transportation scale at r = .69 and with the Narrative Engagement Scale at .66. It also predicted enjoyment and impact better than either, though in one study of 61 adult readers and one story. An adapted version worked for Dutch adolescents learning German, with α = .94 (`ramachersWillems2023ShortStoriesFL`). The Transportation Scale–Short Form (`appelEtAl2015TransportationShort`) is kept only as a fallback where 18 items are too many; its items have not been read.
- **Understanding.** The scale assumes that readers understood the story and does not measure it. For learners that is the main confound, since a story read in a foreign language absorbed less than its translation (`ramachersWillems2023ShortStoriesFL`). Absorption is therefore read only beside a comprehension check of the same story ([learning evaluation plan](../learning-evaluation-plan.md), step 3), plus one item on how hard the text felt. The Narrative Engagement Scale's understanding part (`busselleBilandzic2009NarrativeEngagement`) is a validated self-report option; its items have not been read.
- **Enjoyment.** Absorption predicts enjoyment but is not enjoyment. Kuijpers et al. treated enjoyment and impact as outcomes and did not publish a final enjoyment scale; impact was weak on its own (α = .61). A short enjoyment measure is still to be chosen, for example the appreciation items of `ramachersWillems2023ShortStoriesFL`, which have not been read.

The scale was built in Dutch and published in English. Learners answer it in their display language, which needs translation and back-translation into German, Spanish, Japanese and Russian. Its items speak of "the main character", so scenes without one, such as letters or mostly narration, fit it poorly.

## Validation

No judge answer counts until the quality study keeps the question. The study is run in the research repository (protocol: `studies/story-quality/protocol.md`). For each question, it labels about 30 texts in two ways:

- **by a person**, blind to source, level and prompt;
- **by a judge** from another model family than the writer, twice and equally blind. The judge model is not chosen yet; the study compares candidates.

It reports agreement per question and per language, with bootstrap intervals (`zapfEtAl2016NominalReliability`, `haldarHockenmaier2025RatingRoulette`, `pombalEtAl2026RubricSelfPreference`). Each question then has one of three outcomes: it is kept, rewritten, or left to people. The rule is relative: a judge must agree with people about as well as people agree with each other (`calderonEtAl2025AltTest`). Fixed floors such as α ≥ .667 are conventions, and people themselves fall below them on story criteria ([judging text quality](../../research/quality-judging.md#agreement-statistics)).

Computed measures need no such study, but their limits are in the reviews linked from each row.

[AI evals](ai-evals.md) still use 1–5 scores; this document does not change them.
