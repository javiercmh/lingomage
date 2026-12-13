# PED-004: Standardized reading targets and planned story language

- Date: 2026-10-13
- Status: implemented; language and pedagogical validation pending
- Supersedes: [PED-001](PED-001-learner-self-report.md) for new settings and generation
- Scope: German and Spanish CEFR A1–C2, Japanese JLPT N5–N1 and C2, Russian Elementary/Basic/TORFL-I–IV (with A1–C2 references)
- Evidence basis: evidence-informed extrapolation; no direct evaluation

## Decisions

- **Level:** one self-selected Reading level per language with a short English reading-task description, plus separate regional and tone preferences; per-story and per-version overrides. Labels orient generation; they do not measure proficiency. CEFR names are explanatory shorthand; JLPT and TORFL keep their own labels. New generation requires an explicit selection; no conversion from old bands is guessed.
- **Scope and length.** A scene covers one continuous event. A beginner chapter follows three short connected scenes with a small cast. Other chapters use three to five linked scenes. Structure takes priority over the following experimental ranges, which are soft targets. LANG-001 remains retired. Saved `longer` means Chapter. The technical maximum remains 30,000 UTF-16 units.

  | Level | Scene | Chapter |
  | --- | --- | --- |
  | A1 | 50–90 words | 150–250 words |
  | A2 | 100–160 words | 300–500 words |
  | B1 | 200–320 words | 600–1,000 words |
  | B2 | 250–400 words | 800–1,200 words |
  | C1/C2 | 400–600 words | 1,200–2,000 words |
  | Japanese N5 | 100–200 characters | 300–550 characters |
  | Japanese N4 | 200–350 characters | 650–1,100 characters |
  | Japanese N3/N2 | 500–900 characters | 1,800–2,800 characters |
  | Japanese N1/C2 | 900–1,400 characters | 2,800–4,500 characters |

- **Story plan in English.** Before writing, the plan also lists the facts of the scene or chapter: names, characters, goal, problem, events and open thread. They are short English notes for every story language, never sentences, so the writer composes in the story's language instead of translating. People and events are limited by level. Below C2, speaking characters get names and every event needs a cause the reader can see. A missing story plan never stops a story. Planning in English is a practical choice, not a proven gain; compare it later with a plan in the story's language and keep whichever is better for each language.
- **Level check on the device.** The finished draft is measured without AI: words above the level, sentence length, the hardest sentences and subordinate clauses, compared with texts that people gave that level ([level indicators](../research/level-indicators.md)). The editor receives the words and sentences found in this draft, never fixed example phrases. The edited story is measured again. Both measurements are saved with the version; nothing is rewritten a second time, and no learner sees a score.

  | Level | What the check does |
  | --- | --- |
  | A1, N5 | Always edited, with the findings |
  | A2, N4 | Edited when the draft reads harder than its level, with the findings, or easier, to join choppy narration. A draft that fits is kept, even with some hard words: vocabulary notes support those. Edited when the check is unavailable |
  | B1, B2, N3, N2 | Edited only when the draft reads harder or easier than its level |
  | C1, N1 | Always polished; told when the draft reads too easy |
  | C2 | Always polished; the check never steers it |

- **A1 and N5 start from zero.** Many learners open the app as their first contact with the language, so these levels are written for someone who has just begun, not for someone finishing the level. Texts for the end of A1 are references, never a reason to raise a limit. Product decision of 2026-12-13.
- **Beginner editing.** At A1/N5 the planner, writer and editor prioritize a concrete event, repeated vocabulary and short independent sentences. A2/N4 ask for connected sentences rather than rows of very short ones, and the editor must not go below the level. Practice and detected gaps are optional at these levels, without a repetition quota. The editor may cut details and reorganize paragraphs while preserving continuity. A planned word above the level may stay if it is repeated and clear from the action. These are product assumptions.
- **Language plan:** a bounded optional plan first (at most five vocabulary candidates and two grammar focuses, possibly none), then natural prose, then contextual notes ([PED-002](PED-002-contextual-reading-support.md)), then Japanese readings. Focuses are optional practice targets, not an allowed-language list or a repetition schedule; coherence and suitable surrounding language take priority over coverage. The five candidates do not cap the glossary. Underlines are support links, not measured unknown-word coverage.
- **Language gaps from the learner's own writing:** when the story idea, or the request for a Continue or Rewrite, is written in the target language, the plan looks for mistakes in it (forms, syntax, spelling, word choice) and makes those its first focuses; above beginner levels the story then uses the correct forms several times where they fit. One slip counts as a gap. The learner is never corrected, told about a mistake or shown an analysis, and the plot stays theirs. Explicit practice wishes come first, and a correct idea, or one in another language, is planned as before. It adds no request or stored learner record beyond the saved plan. An empty Continue or Rewrite request uses the original idea again. Learner-requested product decision (2026-12-08); whether meeting the forms in a story closes the gap is untested.
- **Learning goal per chapter, apart from the story idea:** Create, Continue and Rewrite each have an optional learning goal field (words, grammar, communication situations or skills to practise) next to the story idea or the chapter request. The goal is sent as `goal`, saved on each version and carried over to the next chapter, where the learner can change it; the plan puts its words and grammar first, and the writer makes room for it through events and dialogue without naming it or turning the story into a lesson. The reader shows the chapter's goal and request under the title. Product decision of 2026-12-12 at the learner's request. Evidence is indirect and limited (abstracts only: metacognitive prompts and a stated reading purpose; see the [research question](../product/future-directions.md#horizon-1-strengthen-reading)); whether showing or editing the goal helps learning is untested. Older stories mixed goal and idea in one brief, so `topic` stays a freeform brief.
- **Polish pass at C1, C2 and N1:** at these levels the writer prompt drops the beginner/intermediate "familiar surrounding narration" and in-prose contextual-clue scaffolding, and a second request rewords the draft as fiction for adult native readers (idioms, set phrases, exact verbs, denser sentences) while keeping the plot and length, because prompting the writer alone did not make these levels clearly harder ([tests](../evaluation/generation-tests/results.md#c1-rewrite-pass-2026-12-06)). It follows the learner's preferences and brief. Richer wording is a product target; no learning effect is claimed.
- **C2 is range, not rarity:** C2 (`LITERARY_LEVELS`) keeps vocabulary at least as rich as C1's, whatever the voice, with developed sentences, and differs in a distinct narrative voice, contrasting registers and meaning left unsaid, chosen in the language plan's guidance and kept by the writer and polish. Ceiling: an educated adult native reader enjoys it without a dictionary; difficulty from obscure words or confusing action is a fault. C2 notes may explain tone and register but never reveal what the story leaves unstated. The app suggests one of `NARRATIVE_VOICES` for each new story, because the model left alone repeats one; later chapters and rewrites keep the story's voice. Learner wishes about style come first. Japanese C2 sits above N1 ([Japanese](../languages/japanese.md)). Evidence: [C1 and C2](../research/level-descriptors.md#c1-and-c2); the design itself is an untested inference. The CEFR gives C2 readers virtually all forms and subtle style where C1 has contemporary standard language; English C1 and C2 sentences differ in neither sentence length nor word difficulty (Uchida et al. 2024, `uchidaEtAl2024SentenceProfile`, [DOI](https://doi.org/10.1075/itl.22018.uch)); and C2 is not native competence (Hulstijn 2014, `hulstijn2014CefrChallenge`, [DOI](https://doi.org/10.1075/itl.165.1.01hul)). Each rule's support and the register sources per language are in that review. Other levels get no suggested voice ([why](../research/level-descriptors.md#narrator-variety-below-c2)). Revisit after qualified readers compare C1 and C2 stories, or if learners find C2 hard to follow.
- **Easy action below C2:** unless the learner asks for an intricate plot, the writer keeps few, clearly different people and objects and at most one simple misunderstanding, so that higher levels have richer language rather than more tangled plots. A product choice; in [tests](../evaluation/generation-tests/results.md#all-levels-with-a-second-judge-2026-12-07) it also left less unsaid at B2 and C1. C2 has its own rule.
- **Scene vocabulary:** use familiar surrounding narration and above beginner levels keep everyday terms that fit the scene. At beginner levels, first replace avoidable unfamiliar words, then support a potentially unfamiliar term essential to understanding events with a nearby clue in simpler language. At higher levels, allow more precision and subtler cues. This evidence-informed writing rule is a product assumption. See the [research review](../research/level-guided-generation.md#scene-specific-vocabulary).
- **No adaptive progression:** no reader feedback or automatic level change. Lookup signals ([PED-005](PED-005-consultation-signals.md)) never change the level, guidance or plan.
- Stages are checkpointed before acknowledgement; retries are explicit ([runtime](../architecture/generation-pipeline.md#generation)).

## Evidence

Source records: [level-guided generation review](../research/level-guided-generation.md), [level descriptors](../research/level-descriptors.md).

| Key | Motivates | Limit |
| --- | --- | --- |
| `liZhang2021SelfAssessment` ([DOI](https://doi.org/10.1177/0265532220932481)) | Cautious self-selection | Moderate correlation; not placement |
| `ashton2014ReadingSelfAssessment` ([DOI](https://doi.org/10.1016/j.system.2013.11.006)) | Reading-specific, language-sensitive descriptions | Does not validate our descriptions |
| `hermanLeeser2022LexicalCoverage` ([DOI](https://doi.org/10.1111/modl.12761)) | Limiting unnecessary unfamiliar vocabulary | Cannot identify individual knowledge |
| `crossleyAllenMcNamara2012Simplification` ([DOI](https://doi.org/10.1177/1362168811423456)), `odo2025ModifiedInput` ([DOI](https://doi.org/10.18823/asiatefl.2025.22.2.4.253)) | Accessible syntax, cohesion and elaboration | Not generated text |
| `glandorfMeurers2024GrammarControl` ([record](https://consensus.app/papers/towards-finegrained-pedagogical-control-over-english-glandorf-meurers/17f1501f56d65358904e9a22f594501a/)) | Explicit grammar guidance in generation | Does not validate our planning method |
| `malikEtAl2024CALM` ([DOI](https://doi.org/10.48550/arxiv.2406.03030)) | Evaluating actual outputs | Not our languages or prompts |
| `jinEtAl2026BeginnerFriendly` ([DOI](https://doi.org/10.18653/v1/2026.findings-eacl.47)), `weissMeurers2022SentenceReadability` ([DOI](https://doi.org/10.18653/v1/2022.bea-1.19)), `lauferRavenhorstKalovski2010LexicalThreshold` ([DOI](https://doi.org/10.64152/10125/66648)) | Counting words above the level and naming the hardest sentences | Small or different samples; none tests an editing step ([review](../research/level-indicators.md)) |
| `yanagisawaWebbUchihara2020Glossing` ([DOI](https://doi.org/10.1017/S0272263119000688)) | Contextual glosses | Format and L1 limits |
| `uchiharaEtAl2019Repetition` ([DOI](https://doi.org/10.1111/lang.12343)), `sangersEtAl2025ExtensiveReading` ([DOI](https://doi.org/10.1007/s10648-025-10068-6)) | Optional focuses rather than a repetition schedule; modest reading effects | No encounter count established; neither tests generated stories |

| `horstCobbMeara1998ClockworkOrange` ([DOI](https://doi.org/10.64152/10125/66953)), `godfroidEtAl2017NaturalReading` ([DOI](https://doi.org/10.1017/s1366728917000219)), `waringTakaki2003GradedReader` ([DOI](https://doi.org/10.64152/10125/66776)) | Longer chapters give unknown words more encounters | No study sets a chapter length for learners; ranges are product choices |
| `zhangEtAl2025LIFEBench` ([DOI](https://doi.org/10.48550/arxiv.2505.16234)), `xieLee2025ExactLength` ([DOI](https://doi.org/10.48550/arxiv.2508.13805)) | Vague length wording is followed poorly, so structure is paired with a soft range | Preprints; English/Chinese benchmarks, not our prompts |

**Product assumptions:** the stage split, focus bounds, simplified descriptors, app-authored level guides, narrative scopes and their soft length ranges. Script prerequisites are product requirements. The level check's limits and ranges are assumptions too, and that findings improve an edit is untested. No certified CEFR/JLPT/TORFL alignment, coverage of a learner's own vocabulary or learning effect is claimed.

## Implementation

- Definitions: `data/learning-profiles.json`. Prompts: `js/generation/prompts.js`. Orchestration: `js/generation/story-generation.js`, `js/generation/generation-pipeline.js`, `js/generation/learning-validation.js`, `js/generation/level-analysis.js`, `js/analysis/level-check.js`, `js/screens/create-flow.js`, `js/reader/continue-flow.js`, `js/generation/checkpoint-recovery.js`.
- Settings keep old enablement and self-assessment values and add standardized selections. Each generated version keeps plan, level and framework, scope, exact learner context and provider, model, prompt and profile provenance.
- Active safeguards LANG-002–009 and GEN-001–004 ([register](../architecture/safeguards.md)); Russian stress allowed when requested.
- Tests: `tests/story-generation-regression.cjs`, `tests/learning-safeguards.mjs`, `tests/polish-stage.mjs`, `tests/level-check.mjs`.

## Open experiment

A candidate planning/writing prompt (development `prose` suite) uses `guidance` to identify likely vocabulary and construction load and accessible phrasings, and checks avoidable difficulty against the level guide while keeping natural language. Same schemas, stages and request counts. Not shipped; requires notes-prompt selection, separate level-fit, naturalness and continuity review, and a new `PROMPT_VERSION`. See the [comparison instructions](../evaluation/generation-tests/notes-prompt-experiment/README.md).

## Revisit when

Level choices confuse learners, the level check flags words or sentences that readers find easy, generated prose is consistently unsuitable for the chosen level, or a measured placement requirement emerges.

## Decision history

- 2026-10-13: standardized targets, scope and planning (prompt 2026-10-13.14); LANG-001 retired; cancellation at stage boundaries, script validation and shared glossary matching corrected in an implementation audit; notes split into their own stage.
- 2026-10-14: prose candidate prepared (not shipped).
- 2026-10-19: evidence note on repetition and extensive reading; no behavior change.
- 2026-11-08: lookup signals confirmed not to affect the level.
- 2026-11-17: added scene-specific vocabulary and accessible contextual clues to planning and writing (prompt 2026-11-17.1).
- 2026-11-26: Scene and Chapter get structural definitions plus soft length ranges by level band (prompt 2026-11-26.5), after chapters came out only 1.1–1.7× a scene with the old one-sentence descriptions, ~1.6× with structure alone and ~2.7× with structure plus ranges ([results](../evaluation/generation-tests/results.md#scope-length-comparison-2026-11-26)). LANG-001 stays retired: nothing validates length.
- 2026-12-05: the plan is also shown as a waiting warm-up ([PED-006](PED-006-vocabulary-warm-up.md)); plan glosses kept short and Japanese headwords with kanji get a hiragana reading (prompt 2026-12-05.1).
- 2026-12-05: the plan prompt no longer mentions the warm-up and asks for short glosses and one-sentence explanations directly (prompt 2026-12-05.2).
- 2026-12-06: Spanish guides ask for neutral Latin American Spanish by default, at the learner’s request (prompt 2026-12-06.3; [Spanish](../languages/spanish.md)).
- 2026-12-06: added the polish pass at C1, C2 and N1 at the learner’s request (prompt 2026-12-06.4).
- 2026-12-06: added the shared per-language locale selector (`js/core/locales.js`) with `localeGuide(locale)` across target-language prompts and `es-CL` as default Spanish locale, replacing the hardcoded neutral-Spanish rule in guides and polish (prompt 2026-12-06.5).
- 2026-12-07: added English (CEFR A1–C2, `en-US` default) and dropped in-prose contextual-clue scaffolding at C1/C2/N1 (prompt 2026-12-07.4); a separate C2-only literary polish clause tested in 2026-12-07.3 lowered expression counts in three of four languages and was reverted.
- 2026-12-07: C2 redefined by voice, register and unstated meaning, at the learner’s request (prompt 2026-12-07.5, [results](../evaluation/generation-tests/results.md#c2-voice-and-unstated-meaning-2026-12-07)); 2026-12-07.6 keeps the action easy to follow; 2026-12-07.7 has the app suggest the voice and adds Japanese C2; 2026-12-07.8 makes C2 wording richer and plots below C2 simpler ([results](../evaluation/generation-tests/results.md#all-levels-with-a-second-judge-2026-12-07)).
- 2026-12-08: mistakes in a target-language idea choose the plan's focuses, without correction, at the learner’s request (prompt 2026-12-08.1).
- 2026-12-12: learning goal as its own field in Create, Continue and Rewrite, saved per chapter version and shown with the chapter request under the reader title, at the learner’s request (prompt 2026-12-12.1).
- 2026-12-12: separated beginner planning, writing and simplification, shortened beginner and B1 ranges and revised beginner chapter structure (prompt 2026-12-12.1).
- 2026-12-12: A1/N5 now prioritize a small set of scene terms and demonstrate simpler wording with a language-specific example. Both beginner bands favor dropping incidental details over inventing new ones (prompt 2026-12-12.2).
- 2026-12-12: the plan adds story facts in English; a level check on the device gives the editor the hard words and sentences of each draft; B1–B2 and N3–N2 are edited when outside their range; the fixed example phrases of 2026-12-12.2 are removed, at the learner’s request (prompt 2026-12-12.3).
- 2026-12-12: A2 and N4 drafts that fit or are already easy are no longer edited, because the edit could push them below the level (prompt 2026-12-12.5).
- 2026-12-12: the A2/N4 limit is 2% of words above the level instead of 5%, after checking the coverage evidence; below C2 the plan gives speakers names and checks that events have a visible cause; the German and Russian A2 and Japanese N4 guides name common past forms, as the English and Spanish A2 guides already did; editors correct malformed words (prompt 2026-12-12.6).
- 2026-12-12: guides for B1–C1 and N3–N1 follow the CEFR scale for reading fiction: feelings said openly and a linear story at B1, a strong plot in plain prose at B2, standard contemporary language with implied meaning at C1 ([evidence](../research/level-descriptors.md#b1-b2-and-c1)) (prompt 2026-12-12.7).
- 2026-12-12: the Russian B1 and B2 guides say how to use participial and gerund phrases, following the Russian state standard ([evidence](../research/level-descriptors.md#russian-a1-to-c1)); the German A1 and A2 guides put the subject before the object where they could be mixed up instead of avoiding verb brackets, German B1 prefers relative clauses to long participial phrases, and N5 and N4 keep omitted subjects clear in dialogue ([evidence](../research/level-descriptors.md#constructions-that-hinder-readers)); guide rules without direct evidence are listed as [assumptions](../research/level-descriptors.md#assumptions-without-evidence) (prompt 2026-12-12.8).
- 2026-12-13: A2 and N4 stories join actions with everyday links instead of telling them in rows of very short sentences, and the editor replaces only the hard words of a draft that otherwise fits, because German A2 drafts and edited Japanese N4 stories read too easy in two versions (prompt 2026-12-13.1). For Japanese the sentence-length limit is borrowed from other languages, so that finding is uncertain.
- 2026-12-13: A2 and N4 drafts inside their range are no longer edited, because replacing only their hard words first put long descriptions in place of good words and, once limited to equally short ones, changed almost nothing. Drafts that read too easy are now edited to join choppy narration. The check judges short sentences by narration only, since lines of speech are short at every level. The plan’s names include animals, and Spanish verbs with attached pronouns count as the verb alone. Fixed example words and phrases are removed from the plan, story, notes and example prompts, at the learner’s request (prompt 2026-12-13.3).
- 2026-12-13: the level check measures sentence length, the longest sentences and subordinate clauses in the narration only, for both limits, and the ranges were rebuilt the same way ([level indicators](../research/level-indicators.md#use-in-the-app)). Drafts with long narration between short lines of speech now read as too hard and are edited. The prompts are unchanged: the simplification request does not yet say that sentences are too long (level check 2026-12-13.3).
- 2026-12-13: the Japanese sentence-length ranges for N5 to N3 are measured on 103 graded readers instead of borrowed from other languages, which had asked for sentences that were too long ([evidence](../research/level-indicators.md#ranges)). Prompts are unchanged; more N4 and N5 drafts now count as too hard and none as too easy (level check 2026-12-13.2).
