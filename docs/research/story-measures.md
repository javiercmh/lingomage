# Story measures: variety, connections and creativity

- **Question:** Which measures, beyond vocabulary level and sentence length, can describe generated stories and compare them with published texts, for level and for quality?
- **Reviewed:** 2026-12-13. Scoped review via Consensus, not systematic. How a story is checked against its level is in [level indicators](level-indicators.md).
- **Access:** abstracts and Consensus search records, with excerpts for some; no full text read. These findings choose what the benchmark reports. They set no rule for stories or prompts.
- **Used in:** `node scripts/story-benchmark.mjs style` ([benchmark](../evaluation/generation-tests/story-benchmark/README.md)).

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

Medians by language and level band, with the ten published excerpts in `reference/` beside them: words per narrated sentence; variation of narrated sentence length (standard deviation over mean, from eight narrated sentences on); share of words in speech; share of neighbouring sentences with a content word in common; connecting words of cause, contrast and addition and personal pronouns per 100 words; and names and phrases that return in several stories.

Product assumptions: the word lists in `scripts/evaluation/story-style.mjs`, the length of a phrase, and the limit of three stories on more than one topic. Words are counted by form, so some are counted in another meaning. Compare within one language only. Two excerpts per language, mostly older than 1950, are an orientation and not a target.

## Not adopted

- A single quality or creativity score, and scores by an AI judge.
- Word variety in short stretches, which did not tell children's from adult fiction below about 500 words (`yangTao2026ChildrensFiction`, [DOI](https://doi.org/10.1371/journal.pone.0363365)).
- Age of acquisition and concreteness of words, and length of phrases. They follow level well (`zhangLu2025LinguisticComplexity`, `imperialEtAl2025UniversalCEFR`), but need word norms or a parser for each language; licences and coverage have not been checked.

## Open questions

- Which of these measures match what learners like or understand? This needs readers.
- Do more recent published stories differ from the older ones used here?
- Do plots repeat between LingoMage stories on the same topic?
