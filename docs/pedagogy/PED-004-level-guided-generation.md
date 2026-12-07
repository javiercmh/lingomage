# PED-004: Standardized reading targets and planned story language

- Date: 2026-10-13
- Status: implemented; language and pedagogical validation pending
- Supersedes: [PED-001](PED-001-learner-self-report.md) for new settings and generation
- Scope: German and Spanish CEFR A1–C2, Japanese JLPT N5–N1, Russian Elementary/Basic/TORFL-I–IV (with A1–C2 references)
- Evidence basis: evidence-informed extrapolation; no direct evaluation

## Decisions

- **Level:** one self-selected Reading level per language with a short English reading-task description, plus separate regional and tone preferences; per-story and per-version overrides. Labels orient generation; they do not measure proficiency. CEFR names are explanatory shorthand; JLPT and TORFL keep their own labels. New generation requires an explicit selection; no conversion from old bands is guessed.
- **Scope with structure and soft ranges:** Scene (default) or Chapter, with no validated length (safeguard LANG-001 stays retired). The writer receives `scopeGuide` as scopeDescription: Scene is one place and one continuous stretch of time around a single event, with no scene breaks; Chapter is three to five connected scenes linked by transitions, clearly longer than a scene. Each adds a soft range by level band (beginner A1/A2/N5/N4, intermediate B1/B2/N3/N2, advanced C1/C2/N1): Scene 120–200, 250–400 or 400–600 words; Chapter 400–700, 800–1,200 or 1,200–2,000 words; Japanese 250–450, 500–900 or 900–1,400 characters per scene and 900–1,600, 1,800–2,800 or 2,800–4,500 per chapter. The range is guidance, not a quota: structure comes first and nothing rejects a text for its length. Product decision of 2026-11-26 at the learner's request, accepted because the ranges are guidelines backed by structure rather than a bare number. Longer passage was dropped because it was hard to distinguish from Chapter; saved `longer` reads as Chapter. A 30000-unit technical bound remains.
- **Language plan:** a bounded optional plan first (at most five vocabulary candidates and two grammar focuses, possibly none), then natural prose, then contextual notes ([PED-002](PED-002-contextual-reading-support.md)), then Japanese readings. Focuses are optional practice targets, not an allowed-language list or a repetition schedule; coherence and suitable surrounding language take priority over coverage. The five candidates do not cap the glossary. Underlines are support links, not measured unknown-word coverage.
- **Polish pass at C1, C2 and N1:** at these levels the writer prompt drops the beginner/intermediate "familiar surrounding narration" and in-prose contextual-clue scaffolding, and a second request rewords the draft as fiction for adult native readers (idioms, set phrases, exact verbs, denser sentences) while keeping the plot and length, because prompting the writer alone did not make these levels clearly harder ([tests](../evaluation/generation-tests/results.md#c1-rewrite-pass-2026-12-06)). It follows the learner's preferences and brief. Richer wording is a product target; no learning effect is claimed.
- **Scene vocabulary:** use familiar surrounding narration and keep everyday terms that fit the scene. At beginner levels, support a potentially unfamiliar term essential to understanding events with a nearby clue in simpler language. At higher levels, allow more precision and subtler cues. This evidence-informed writing rule is a product assumption. See the [research review](../research/level-guided-generation.md#scene-specific-vocabulary).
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
| `yanagisawaWebbUchihara2020Glossing` ([DOI](https://doi.org/10.1017/S0272263119000688)) | Contextual glosses | Format and L1 limits |
| `uchiharaEtAl2019Repetition` ([DOI](https://doi.org/10.1111/lang.12343)), `sangersEtAl2025ExtensiveReading` ([DOI](https://doi.org/10.1007/s10648-025-10068-6)) | Optional focuses rather than a repetition schedule; modest reading effects | No encounter count established; neither tests generated stories |

| `horstCobbMeara1998ClockworkOrange` ([DOI](https://doi.org/10.64152/10125/66953)), `godfroidEtAl2017NaturalReading` ([DOI](https://doi.org/10.1017/s1366728917000219)), `waringTakaki2003GradedReader` ([DOI](https://doi.org/10.64152/10125/66776)) | Longer chapters give unknown words more encounters | No study sets a chapter length for learners; ranges are product choices |
| `zhangEtAl2025LIFEBench` ([DOI](https://doi.org/10.48550/arxiv.2505.16234)), `xieLee2025ExactLength` ([DOI](https://doi.org/10.48550/arxiv.2508.13805)) | Vague length wording is followed poorly, so structure is paired with a soft range | Preprints; English/Chinese benchmarks, not our prompts |

**Product assumptions:** the stage split, focus bounds, simplified descriptors, app-authored level guides, narrative scopes and their soft length ranges. Script prerequisites are product requirements. No certified CEFR/JLPT/TORFL alignment, measured lexical coverage or learning effect is claimed.

## Implementation

- Definitions: `data/learning-profiles.json`. Prompts: `js/generation/prompts.js`. Orchestration: `js/generation/story-generation.js`, `js/generation/generation-pipeline.js`, `js/generation/learning-validation.js`, `js/screens/create-flow.js`, `js/reader/continue-flow.js`, `js/generation/checkpoint-recovery.js`.
- Settings keep old enablement and self-assessment values and add standardized selections. Each generated version keeps plan, level and framework, scope, exact learner context and provider, model, prompt and profile provenance.
- Active safeguards LANG-002–009 and GEN-001–004 ([register](../architecture/safeguards.md)); Russian stress allowed when requested.
- Tests: `tests/story-generation-regression.cjs`, `tests/learning-safeguards.mjs`.

## Open experiment

A candidate planning/writing prompt (development `prose` suite) uses `guidance` to identify likely vocabulary and construction load and accessible phrasings, and checks avoidable difficulty against the level guide while keeping natural language. Same schemas, stages and request counts. Not shipped; requires notes-prompt selection, separate level-fit, naturalness and continuity review, and a new `PROMPT_VERSION`. See the [comparison instructions](../evaluation/generation-tests/notes-prompt-experiment/README.md).

## Revisit when

Level choices confuse learners, generated prose is consistently unsuitable for the chosen level, or a measured placement requirement emerges.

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
