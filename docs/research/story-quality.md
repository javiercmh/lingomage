# Story quality: what makes a short story good, and how to measure it

- **Question:** Which features make a short fictional text a good story (engaging, coherent, emotionally effective, original, informative), how can each be measured, and which of the benchmark's reading questions have research behind them?
- **Reviewed:** 2026-12-16. Scoped review via Consensus (literature-review workflow, high effort; 112 papers included by the agent), not systematic. Companion reviews: [learner text quality](learner-text-quality.md) and [judging text quality](quality-judging.md). Creativity measures and repetition between stories are in [story measures](story-measures.md) and are not repeated here.
- **Access:** Consensus records. *abstract*: a verbatim abstract passage was read; *excerpt*: a verbatim passage from the body; *record*: title and the agent's summary only (provisional). No full text read. Numbers below are only those seen verbatim.
- **Informs:** the [story benchmark](../evaluation/generation-tests/story-benchmark/README.md#reading-the-stories) questions and the planned quality study. It sets no rule for stories or prompts.

Almost all of this evidence comes from adult first-language readers of English, German or Dutch. Whether it holds for learners reading simple language is an open question.

## Reader experience

| Stable key | Access | Finding | Application and limit |
| --- | --- | --- | --- |
| `busselleBilandzic2009NarrativeEngagement` | abstract, excerpt | Narrative Engagement Scale: understanding, attentional focus, emotional engagement and narrative presence; 12 items, reliability above .80. [DOI](https://doi.org/10.1080/15213260903287259) | Answered by readers, not by a text measure. |
| `appelEtAl2015TransportationShort` | abstract | Six-item Transportation Scale–Short Form, structure and reliability confirmed in three studies. [DOI](https://doi.org/10.1080/15213269.2014.987400) | Short enough for learner studies. |
| `kuijpersEtAl2014StoryWorldAbsorption` | full text | Story World Absorption Scale: 18 items in four parts, attention (α = .91), transportation (.90), emotional engagement (.91) and mental imagery (.80); 7-point agreement, no reversed items. In study 3 (61 adult readers, one story) it explained 76% of the variance in enjoyment and 78% in impact; the transportation scale explained 65% and 58%, the Narrative Engagement Scale 33% and 57%. Understanding the story is assumed as a precondition, not measured by the scale. Dutch students and adult readers. [DOI](https://doi.org/10.1075/ssol.4.1.05kui) | Adapted for German as a foreign language in `ramachersWillems2023ShortStoriesFL`. |
| `vanLaerEtAl2014TransportationMeta` | abstract, excerpt | Meta-analysis of 132 effect sizes from 76 articles. Its model names identifiable characters, an imaginable plot and verisimilitude as story antecedents of transportation; which of them the meta-analysis confirmed was not seen. [DOI](https://doi.org/10.1086/673383) | Candidate text features for a judge; to be checked in the full text. Mostly persuasion research. |
| `appelEtAl2025IChatGPT` | abstract, excerpt | Readers of ChatGPT stories were less transported, with no difference in novelty or entertainment; fewer personal pronouns mediated the gap; positive affect words were unrelated. [DOI](https://doi.org/10.1057/s41599-025-06341-2) | Already counted by `style`. |
| `hartungEtAl2017FictionFact` | abstract, figure caption | First-person perspective raised attention and emotional engagement; framing as fact or fiction did not matter. [DOI](https://doi.org/10.3389/fpsyg.2017.01618) | |

## Structure and characters

| Stable key | Access | Finding | Application and limit |
| --- | --- | --- | --- |
| `chenBornstein2024CausalStructure` | abstract | Narratives are largely defined by causal connections across time; review of how causal structure shapes comprehension and memory. [DOI](https://doi.org/10.1016/j.tics.2024.04.003) | |
| `antonyEtAl2024CausalMemory` | abstract | Recall followed causal and chronological links more than semantic or temporal ones; events with more incoming causes were remembered better. [DOI](https://doi.org/10.1162/jocn_a_02216) | Film, not text. |
| `nahatame2018PairedSentences` | (in [story measures](story-measures.md)) | Second-language readers processed and remembered causally related sentences better. | Causal links matter for learners too. |
| `huangFung2024Identification` | abstract | 12-item identification scale: merging, perspective-taking, understanding, emotional involvement; invariant across two narratives. [DOI](https://doi.org/10.1007/s12144-024-06191-2) | Reader measure. |
| `vanKriekenEtAl2017LinguisticCues` | excerpt | Identification has spatiotemporal, perceptual, cognitive, moral, emotional and embodied dimensions, each evoked by different linguistic cues of the character's viewpoint. [DOI](https://doi.org/10.3389/fpsyg.2017.01190) | Theory; cues a judge could note. |
| `gagarinaEtAl2019MAIN`, `lindgrenEtAl2023MAINOverview` | abstract, excerpt | MAIN assesses story structure and internal state terms in children's narratives in many languages, including German and Russian; its story-structure score counts setting, internal states as initiating event and reaction, goal, attempt and outcome in each episode. [DOI](https://doi.org/10.21248/zaspil.56.2019.414), [DOI](https://doi.org/10.21248/zaspil.65.2023.623) | A coding scheme for goal structure, designed for children's narratives, not for quality. |

## Tension, emotion and endings

| Stable key | Access | Finding | Application and limit |
| --- | --- | --- | --- |
| `bermejoBerrosEtAl2022NarrativeTension` | abstract | The organization of suspense, surprise or curiosity induces narrative tension; curiosity triggers and organizes the other two. [DOI](https://doi.org/10.1016/j.poetic.2022.101664) | Supports the "Curiosity" question. |
| `matlinEtAl2025Suspense` | abstract | Language models can tell whether a text is meant to be suspenseful, but not how much, nor its rise and fall. Preprint. [DOI](https://doi.org/10.48550/arxiv.2508.15794) | A judge can say whether, not how much. |
| `tianEtAl2024HumanLevelNarratives` | (in [story measures](story-measures.md)) | Generated stories were evenly positive and lacked tension. | |
| `bergerEtAl2021EmotionalDynamics` | abstract | Over 4,000 films, more volatile sentiment was rated more positively; experiments supported a causal effect. [DOI](https://doi.org/10.1093/jcr/ucab010) | Films; English sentiment tools. |
| `ohmanEtAl2024EmotionArcs` | abstract | In 9,000 novels, emotional entropy and the shape of emotion arcs correlated with proxies of reception. [DOI](https://doi.org/10.18653/v1/2024.latechclfl-1.7) | Novels; proxies, not readers' ratings. |
| `reaganEtAl2016EmotionalArcs` | abstract, excerpt | Six basic arc shapes in 1,327 Project Gutenberg stories. Books closest to "Icarus" (rise then fall), "Oedipus" (fall, rise, fall) and two "Man in a hole" arcs (fall then rise) had the most downloads; the authors call downloads "only a rough proxy for success". [DOI](https://doi.org/10.1140/epjds/s13688-016-0093-1) | Arc shape is not a quality criterion. Whole books, not scenes. |
| `knightEtAl2024NarrativeReversals` | abstract | Across 30,000 films, TV shows, novels and fundraising pitches, stories with more and sharper reversals (turning points measured as shifts in valence) were more successful. [DOI](https://doi.org/10.1126/sciadv.adl2013) | Supports recording where feelings turn. Long works and success proxies. |
| `somasundaranEtAl2020StudentEmotionArcs` | abstract | Emotion arcs built from the affect of events, not from word lists, followed plot structure in student narratives, and arc features helped indicate narrative quality beyond sentiment features. [DOI](https://doi.org/10.18653/v1/2020.nuse-1.12) | Short narratives; closest to our use. Event-based arcs fit story memory. |
| `vishnubhotlaEtAl2024EmotionDynamics` | abstract | Narration and dialogue in novels express different emotions; arcs of individual characters capture similarities between stories better than one arc for the whole novel. [DOI](https://doi.org/10.18653/v1/2024.findings-acl.150) | Record feelings per character, not per text. |
| `schmidtEtAl2023EmotionalShifts` | abstract | Textual valence matched listeners' retrospective ratings for stories with clearly happy or sad content; immediate responses followed structure such as the climax. Three short audio stories. [DOI](https://doi.org/10.61645/ssol.177) | Some support that text valence reflects readers' feelings; small study. |
| `wangEtAl2025NovelBenchmark` | abstract | Generated fiction showed a "high-starting, low-ending" pattern compared with human fiction. [DOI](https://doi.org/10.18653/v1/2025.findings-acl.1114) | Endings are a known weakness. |
| `hudhaEtAl2026NarrativeClosure` | abstract | A typology of ending techniques in bestselling novels; endings complete the arc while leaving room for interpretation. [DOI](https://doi.org/10.62754/ais.v7i1.1290) | Typology only; says nothing about which ending is better. |
| `wagnerEtAl2025FairPlay` | excerpt | Models achieved surprise or retrospective coherence but rarely both ("fair play"); readers rated real stories higher on fairness, coherence and enjoyment, not on surprise. Preprint. [DOI](https://doi.org/10.48550/arxiv.2507.13841) | A twist must fit what came before. |
| `balint2020Suspense` | abstract | Encyclopedia entry: suspense structures (initiating event, outcome delay, outcome) tell events in order and often share more with the audience than with the character; strong engagement with the character and a valued outcome are preconditions of felt suspense. [DOI](https://doi.org/10.1002/9781119011071.iemp0178) | Theory and review; supports a reader knowing more than a character as a source of suspense, not tested here. |
| `comiskyBryant1982Suspense` | abstract | Film chase: suspense peaked when the hero's chances seemed about 1 in 100 and rose with liking for the hero; it was lowest when the outcome was certain. [DOI](https://doi.org/10.1111/j.1468-2958.1982.tb00682.x) | Film, 1982; about outcome uncertainty, not knowledge gaps. |
| `cabanasEtAl2026DramaticIrony` | abstract | Viewers of silent-film scenes with dramatic irony (the audience knows what a character does not) spontaneously kept track of the character's false belief; viewing took longer at moments of conflict between belief and reality, a sign of extra cognitive effort. [DOI](https://doi.org/10.1111/cogs.70273) | Film, not reading; measures processing, not enjoyment. For learners, the extra effort may cost as much as it engages (an inference). |
| `leavittChristenfeld2011Spoilers`, `danielKatz2018Spoilers` | abstract | Knowing a short story's ending beforehand did not lower enjoyment, and in the first study raised it; for television episodes, spoilers did lower it in some conditions. [DOI](https://doi.org/10.1177/0956797611417007), [DOI](https://doi.org/10.1177/0033294118793971) | Readers knowing more than characters need not spoil a short story. |
| `schiblerEtAl2023Cliffhangers` | abstract | Two experiments with written narratives (n = 202 and 273): a cliffhanger ending raised the wish for a next instalment compared with a resolved ending, with no difference in enjoyment or suspense. [DOI](https://doi.org/10.1080/15213269.2023.2219456) | Supports the writer's "unresolved thread"; written texts, adult readers, not learners. |
| `oneaEtAl2026SuspenseQuestions` | abstract | In two studies, suspense correlated strongly with "potentially inquiry-terminating questions": yes-or-no questions whose one answer would settle a pivotal plot question. [DOI](https://doi.org/10.1017/langcog.2025.10057) | A text-based account of suspense; fits story memory's threads and the "Curiosity" question. |

## Craft rules tested

| Stable key | Access | Finding | Application and limit |
| --- | --- | --- | --- |
| `berksWilliams2026ConflictualDialogue` | abstract | Adding conflictual dialogue changed no rated outcome in two experiments. [DOI](https://doi.org/10.5964/ejop.17499) | Conflict for its own sake did not help; matches the "Conflict" warning sign. |
| `castano2024LessIsMore` | abstract | Hypothesis that showing rather than telling characters' emotions sharpens emotion recognition. [DOI](https://doi.org/10.1177/17540739241232350) | A hypothesis, not a tested quality rule. |

## Generated stories against human ones

| Stable key | Access | Finding |
| --- | --- | --- |
| `chakrabartyEtAl2024ArtOrArtifice` | abstract, excerpt | Torrance Test of Creative Writing: 14 binary tests; expert stories passed 84.7% on average, LLM stories 3 to 10 times fewer; LLM judges did not correlate positively with experts. [DOI](https://doi.org/10.1145/3613904.3642731) |
| `ismayilzadaEtAl2024CreativeStories` | abstract | LLM stories fell short in novelty, surprise and diversity; non-experts and LLM judges rated them more creative, driven by length and complexity, while experts attended to meaning. Preprint. |
| `marcoEtAl2025ReaderMetric` | abstract | Non-expert readers value readability and richness; experts value thematic development, rhetorical variety and sentiment dynamics. |
| `begus2024ExperimentalNarratives` | abstract, excerpt | ChatGPT stories had less imaginative scenarios and rhetoric than crowd-written ones, and leaned to simplistic, moralizing resolutions. [DOI](https://doi.org/10.1057/s41599-024-03868-8) |
| `farrell2026ItalianStories` | abstract | Italian readers slightly preferred AI-written stories; differences were modest. [DOI](https://doi.org/10.26615/issn.2815-4711.2026_001) |
| `kaufmanEtAl2009CAT` | abstract | Experts rated story creativity far more consistently than novices; the two correlated at .71. [DOI](https://doi.org/10.1002/j.2162-6057.2009.tb01316.x) |

Who judges matters as much as what is judged: lay readers and LLM judges reward fluent, rich surface; experts reward meaning, development and surprise that fits. LingoMage's readers are learners, a third audience none of these studies tested.

## Dimensions of story quality (draft)

**Draft of 2026-12-18, not yet agreed.** It orders what the sources above and the ones added here found, so that judge questions can be written for a named dimension. No single source proposes this structure. No judge question is to be written or changed until the map is agreed.

Two layers are kept apart:

- **Reader outcomes** are what a reader experiences. Readers are the reference for them; whether a judge can stand in is to be tested.
- **Text sources** are what is in the story and is thought to cause an outcome. A judge can find them and a person can check the judge.

Published statements to rate, by dimension: [rating items](../evaluation/generation-tests/text-quality-measures.md#published-rating-items).

### Reader outcomes

| Outcome | Parts | How it is measured | Evidence |
| --- | --- | --- | --- |
| Liking and interest | Overall liking; perceived interest | Ratings; the Perceived Interest Questionnaire | `schrawEtAl1995Sources`, `makEtAl2022Routes` |
| Absorption | Attention, transportation, emotional engagement, mental imagery | Story World Absorption Scale | `kuijpersEtAl2014StoryWorldAbsorption` |
| Understanding | Following who does what and why | Comprehension check; the Narrative Engagement Scale's understanding part | `busselleBilandzic2009NarrativeEngagement` |
| Narrative tension | Suspense, curiosity, surprise | Ratings during reading | `brewerOhtsuka1988Structure`, `bermejoBerrosEtAl2022NarrativeTension` |

### Text sources

| Dimension | Subdimension | What it means | Predicts | Strength of support | Today |
| --- | --- | --- | --- | --- | --- |
| **Comprehensibility** | Ease of language | Words and sentences the reader can follow | Interest; in second-language readers, understanding | Readers' own ratings of ease (`schrawEtAl1995Sources`, `brantmeier2006Interest`); that measured words and sentences stand for it is our inference | C1, C3, C4 |
| | Clarity of reference | Who speaks, acts or has what | Understanding | Indirect (cohesion studies) | J9, C5 |
| | Assumed knowledge | Customs and places the reader may not know | Understanding; prior knowledge did not predict interest | Weak for quality | J11 |
| **Coherence** | Causal links | Events depend on earlier events | Comprehension and memory; coherence predicted interest | Strong | J1, C6, C10 |
| **Characters and goals** | Goal and attempt | A character wants something and acts | Story liking with goal importance and difficulty (`jose1988Goals`) | Moderate | J2, C11 |
| | Goal importance and difficulty | The goal matters and is not easy | Liking (`jose1988Goals`) | Moderate; one study | **Not asked** |
| | Identification and empathy | A character the reader can follow from inside | Liking: empathy (`brewerOhtsuka1986Structure`); absorption | Moderate | Pronouns only (C7) |
| **Tension** | Open question (suspense, curiosity) | The reader wants to know something | Liking, interest | Moderate to strong | J4 |
| | Surprise that fits | Unexpected, yet prepared | Enjoyment (`wagnerEtAl2025FairPlay`, preprint) | Partly | J5 |
| **Vividness** | Concrete, picturable detail | Details a reader can see or hear | Interest (with ease of comprehension, 45% of variance in `schrawEtAl1995Sources`); imagery in absorption | Moderate; for second-language readers vividness formed no factor of its own, but its items belonged to factors that predicted interest (`brantmeier2006Interest`) | **Not asked** |
| **Emotion** | Range and change of feeling | Which feelings, and where they turn | Success of long works | Moderate; not short texts | J7, C12 |
| | Amusement and beauty | Funny or beautifully written | Liking (`makEtAl2022Routes`) | One study; reader ratings | **Not asked**; left to people |
| **Meaning** | Thought-provoking theme | Something to think about afterwards | Interest (engagement, thematic complexity) | Weak: engagement added 3% in `schrawEtAl1995Sources`, which the authors did not call practically significant | **Not asked** |

Sameness across stories (C8, C9) is a property of a set, not of a story, and belongs to no dimension here.

**J items without a clear place:** J3 (change) and J6 (conflict) have indirect support at most; conflict added for its own sake changed nothing (`berksWilliams2026ConflictualDialogue`). J8 (said or shown) rests on a hypothesis. J10's ending is a description for sameness. J12 is language correctness, a precondition rather than story quality.

### What the added sources found

| Stable key | Access | Finding |
| --- | --- | --- |
| `schrawEtAl1995Sources` | excerpt | Six sources of interest: ease of comprehension, cohesion, vividness, engagement, emotiveness, prior knowledge. Ease of comprehension and vividness explained about 45% of perceived interest, engagement 3% more. A magazine article, not fiction. [DOI](https://doi.org/10.1080/10862969509547866) |
| `schraw1997LiteraryInterest` | abstract | Literary text: of six text characteristics, suspense, coherence and thematic complexity explained 54% of interest. The other three are not named in the abstract. [DOI](https://doi.org/10.1006/ceps.1997.0944) |
| `brantmeier2006Interest` | excerpt | 104 advanced second-language readers: five sources (cohesion, prior knowledge, engagement, ease of recollection, emotiveness); cohesion (β .23), engagement (β .56) and ease of recollection (β .24) predicted perceived interest. No separate vividness factor: "vivid and exciting details" loaded on engagement (.85) and "easy to picture in my head" on ease of recollection. Not beginners. [Record](https://consensus.app/papers/details/w:45b20ae1-d733-456a-a946-a0e55383a27c/) |
| `makEtAl2022Routes` | excerpt | Liking went with interest, beauty, amusement and suspense, but not reliably with sadness; how much each mattered differed between readers. [DOI](https://doi.org/10.1186/s41235-022-00419-0) |
| `brewerOhtsuka1988Structure` | abstract | American and Hungarian short stories: suspense and just-world beliefs played a large part in liking. [DOI](https://doi.org/10.1016/0304-422x(88)90043-5) |
| `brewerOhtsuka1986Structure` | abstract; method and rating scales | Report: suspense and empathy were the best predictors of liking for American and Hungarian short stories (48 students). [Record](https://consensus.app/papers/details/w:a4038709-25c4-4eab-99f4-22f49cc6fd25/) |
| `jose1988Goals` | abstract | Children and adults: an important goal and difficulty in reaching it raised story liking. [DOI](https://doi.org/10.1080/01638538809544703) |
| `baronBluck2011Quality` | abstract | Lay ratings of 129 stories on several quality dimensions formed one factor (16 raters). People's overall judgements may not separate the dimensions, even where the text features can be told apart. [DOI](https://doi.org/10.1080/01638531003702109) |

Limits: these sources were found by a short targeted search on 2026-12-18, not a systematic one. Only excerpts or abstracts were read. Almost all readers read in their first language, and none were beginners.

## The benchmark's questions against the literature

| Question | Support | Note |
| --- | --- | --- |
| Change | Indirect: goal–outcome structure (`gagarinaEtAl2019MAIN`), character understanding (`huangFung2024Identification`) | No study shows that a character must change. |
| Curiosity | Supported: `bermejoBerrosEtAl2022NarrativeTension` | A judge can say where, not how strongly (`matlinEtAl2025Suspense`). |
| Turn | Partly: surprise and tension research; "fair play" (`wagnerEtAl2025FairPlay`) | Should also ask whether the turn fits what came before. |
| Conflict | Supported as stated: conflict added for its own sake did not help (`berksWilliams2026ConflictualDialogue`) | |
| Ending | Weak: typologies only; generated endings weaker (`wangEtAl2025NovelBenchmark`, `begus2024ExperimentalNarratives`) | "Settles everything" and moralizing endings are the documented weakness. |
| Tone | Supported: positivity of generated stories (`tianEtAl2024HumanLevelNarratives`); emotional variation (`bergerEtAl2021EmotionalDynamics`) | |
| Said or shown | Weak: hypothesis (`castano2024LessIsMore`) | Keep as a description, not a quality rule. |
| Clarity | Indirect: referential cohesion helps learners ([learner text quality](learner-text-quality.md)) | |
| Language | Supported for generated German (`drackertEtAl2025GermanInputTexts`) | Needs native readers. |
| Sameness | Strongly supported (`xuEtAl2025Echoes`, `doshiHauser2024CollectiveDiversity`) | See [story measures](story-measures.md). |

**Well-supported constructs the benchmark lacks:**

- **Causal coherence:** are the events linked by cause, or only listed? Best supported for comprehension and memory, including for L2 readers.
- **Identifiable character with a goal:** antecedent of transportation; a goal and an attempt can be coded.
- **Imaginability and concrete detail:** antecedent of transportation; sensory detail also predicted creativity ratings (`orwigEtAl2024LanguageOfCreativity`).
- **Fit of the turn:** surprise that is consistent in hindsight.
- **Reader experience itself:** absorption or transportation, which only readers can report.

## Measure inventory

Operational definitions: [text quality measures](../evaluation/generation-tests/text-quality-measures.md).

| Construct | Measure | Kind | LingoMage today | Status |
| --- | --- | --- | --- | --- |
| Absorption, transportation, engagement | SWAS, TS-SF, NES | learners | Not measured | Strong; needs a learner study |
| Causal coherence | Events linked by cause; causal connectives | judge; computed in part | Connectives by type in `style` | Strong |
| Character and goal | Goal, attempt, outcome, internal states | judge | Not asked | Moderate |
| Curiosity, suspense | Where the reader wants to know something | judge | "Curiosity" | Moderate; judges weak on degree |
| Reader knows more than a character | Mistaken beliefs, corrected or not by the end (study layer beliefs) | judge; from story memory | Not measured | Weak: theory (`balint2020Suspense`), processing (`cabanasEtAl2026DramaticIrony`), no test of enjoyment |
| Surprise that fits | Turn and its consistency | judge | "Turn" | Moderate |
| Emotional range and arc | Feelings named; sentiment variation per story and set; feelings per event and character, and where they turn (`somasundaranEtAl2020StudentEmotionArcs`, `knightEtAl2024NarrativeReversals`) | judge; computed with word lists or from story memory | "Tone" | Moderate; sentiment lists per language needed; arc studies use long works |
| Personal pronouns | Per 100 words | computed | `style` | Moderate, one study |
| Ending | Kind of ending, across a set | judge | "Ending" | Weak as quality; useful for sameness |
| Originality of one story | Expert judgement; DSI | expert; computed | Not measured ([why](story-measures.md#creativity)) | Contested |
| Sameness across stories | Plot elements, names, phrases | judge; computed | `style` names and phrases | Strong |
| Showing or telling | Named or acted feelings | judge | "Said or shown" | Weak |

## Open questions

- Do learners' absorption and enjoyment follow the same text features as first-language readers'?
- Can causal coherence and goal structure be labelled reliably in short simple stories? The [judging review](quality-judging.md) and the quality study address this.
- Do the published graded readers already compared in [story measures](story-measures.md) differ from generated stories on causal links, character goals and endings?
