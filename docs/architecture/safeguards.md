# Current language safeguards and legacy audit

The current App² product is the specification. The former Kotlin application supplies selected implementation techniques and test cases, not a curriculum to reinstate. Its last retained source is [commit f8fef125](https://github.com/javiercmh/lingomage/tree/f8fef1255e608240301a13202168d4f6c41a1fea/android). Git preserves it; no copied native source is needed in the subapp.

Register version 2026-12-16.1 keeps all active IDs; example highlights that differ from their sentence only in letter case are accepted. Beginner editing allows a reduction of up to 60% of draft length to remove incidental detail. The ratio checks for extreme loss or expansion only. It cannot verify meaning or level.

The LANG-008 prompt-contract test checks scene vocabulary guidance in planning and in Create, Continue and Rewrite. Whether an output uses natural terms and gives accessible clues requires qualified language review.

## Adopted, adapted and rejected decisions

| Legacy candidate | Decision | Current behavior and rationale |
| --- | --- | --- |
| Canonical text distinct from readings; kanji-only ruby | Adopted | Plain text remains authoritative for copy, speech and offsets. Display normalization never rewrites saved annotations. |
| App-owned Japanese spans and contextual readings | Adopted | Separate occurrence IDs, contextual kana, exact coverage and UTF-16 offsets prevent model-owned annotation boundaries. Stories and examples use this pipeline. |
| Mandatory Japanese glossary-headword readings | Rejected | Keep current word-note headword presentation unchanged; only title, story and examples receive readings. |
| Fixed 100–150 words / 8–12 Japanese sentences | Adapted | Retired by PED-004 during integration: scene/chapter narrative scope replaces numerical quotas; technical bounds remain active. |
| Japanese without romaji; Russian Cyrillic without Latin transliteration | Adopted | Script checks include canonical title, story, headwords/forms and examples; names use the target script. Text the learner imports is exempt: it stays as written. |
| Unconditional Russian stress-mark ban | Rejected | Default normal spelling in prose and examples, with stress allowed on request. Russian vocabulary notes annotate headword stress separately. The validator does not claim to infer learner intent or linguistic correctness. |
| Exact real story forms; no substring coverage trick | Adopted | Notes use the same exact forms and word-boundary matching as reader underlines; generated notes also name their occurrences (LANG-010). |
| Exactly one glossary entry per selected vocabulary item | Rejected | Practice is optional freeform context, not a required vocabulary list. Every new chapter instead requires at least one useful valid learning note. |
| Vocabulary suggestion confirmation and 5–10 distinct words | Rejected | That workflow is absent from the current app. |
| Old beginner tense, clause, register and address restrictions | Rejected | Current standardized reading target and preferences guide language complexity and register. |
| German orthography, Spanish accents/punctuation, French accents and elision, natural grammar | Adapted | Correctness guidance applies at every level without reintroducing curriculum sequencing. Semantic correctness needs language review. |
| Chilean Spanish vocabulary and tú/ustedes as universal defaults | Rejected | Current Spanish defaults to neutral Latin American usage ([Spanish](../languages/spanish.md)); learner preferences can choose another variety. |
| Old field limits (120-character titles, 600-character meanings, 20-character compounds) | Rejected | Current generous technical bounds support longer chapters and explanations; see the validator for exact maxima. |
| Native canonical fallback synthesized from segment text | Rejected for new output | New generation requires explicit canonical strings. Existing saved App² records remain readable. |
| Failure preserves input; save retry without inference retry | Adopted | Durable stage checkpoints, explicit Resume/Discard and idempotent final application. |
| Native OAuth, tokens, networking, Room, DataStore, Gradle/MVVM | Rejected as subapp ownership | App² owns production AI connection and host features; JSON owns learning data. The Python server is development-only. |

## Enforcement and regression coverage

[data/language-safeguards.json](../../data/language-safeguards.json) is the versioned register. `js/generation/learning-validation.js` enforces structural content rules. `js/generation/generation-pipeline.js` saves validated stages before releasing requests. `js/screens/create-flow.js` and `js/reader/continue-flow.js` capture context, `js/generation/checkpoint-recovery.js` exposes recovery and `js/generation/generation-results.js` applies results using operation IDs.

Every active register ID must be emitted by a passing behavioral or prompt-contract test. `python3 scripts/check.py` runs those tests, existing reader/memory/host-bridge regression harnesses, manifest checks and Python server checks. CI runs the same command on Node 26 and Python 3.12 for pull requests, pushes to `main` and `v*` release tags; other branch pushes rely on local checks. It needs no third-party test dependencies or production build step.

`tests/ai-background.mjs` exercises pushed completion and error events with frozen page timers and pending result replies, persisted-ID polling, waiter cleanup and competing completion paths. It also runs staged generation through the real bridge and session wrapper with a fake host, including Japanese enrichment's one-request-host fallback, Cancel during an active wait (no later stage starts and a late completion applies nothing), and story-memory `summary` and `memory-compact` requests through the production `readerAi` and save-then-release code. Active stage transitions require no timer callback; validated checkpoints and memory records still precede acknowledgement. These simulations do not establish Android lifecycle behavior; host checks belong in App².

`tests/ai-session.mjs` covers service recovery for `response_too_large` (answer-text size), `incomplete` (early model termination) and `timeout` (connection, streamed inactivity or request duration). Their bounded host messages remain visible with sensitive fragments and legacy redaction placeholders omitted, completed prose remains preserved and inference requires explicit Retry. Host limits do not replace LANG-004's app-owned content bounds. `invalid_response` describes malformed answers. Idle-session recovery uses wording valid across host versions; background interruptions retain saved stages. `tests/background-context.mjs`, `tests/memory-rebuild.mjs` and `tests/reader-regression.cjs` check that story-context failures outside a checkpoint (background toast, Continue or Rewrite before the operation exists, memory rebuild dialog, status and toast) show the host reason without URLs or identifiers, within the `failureInfo` bound, with their explicit retry wording. See [generation pipeline](generation-pipeline.md#background-operation-sessions).

Migrated cases from `StoryValidatorTest`, `JapaneseReadingPlanTest`, `FuriganaPlacementTest` and `StoryViewModelTest` cover fictitious/substring glossary forms, scripts, length, contextual/repeated/supplementary kanji, exact ID coverage, decomposed kana normalization, okurigana, ambiguous legacy display, cancellation and save/release recovery. Suggestion and unconditional stress-rejection cases are deliberately retired.

Register coverage does not certify arbitrary future tests: reviewers must verify that assertions still exercise the stated behavior. Migrations must account for every safeguard. Retiring or weakening one requires a documented, explicit product decision and corresponding test updates.

## Evidence limits

Structural validity cannot establish whether a concept is new, whether a reading or English explanation is correct, or whether a chapter teaches effectively. Prompt tests verify the learning instruction, not model compliance. This work carries forward the evidence limitations and stable citations in PED-001 and PED-002; it adds no claim of certified proficiency alignment or measured learning benefit.

## Integration decision — 2026-10-13

LANG-001 is explicitly retired by the learner-requested [PED-004](../pedagogy/PED-004-level-guided-generation.md) decision to remove numerical length quotas. Since 2026-11-26 the writer gets soft length ranges with the Scene and Chapter structure; they are prompt guidance only and LANG-001 remains retired. Short and longer valid content are now accepted within LANG-004 technical maxima. Other registered safeguards remain active and tested. Generation adds a durable language-planning stage before prose; Japanese reading extraction and exact occurrence-ID coverage remain app-owned. Inline notes display once per explanation per chapter version, while validation still checks every form. This integration adds no certification or effectiveness claim.


## Separate notes — 2026-10-13

Register version 2026-10-13.4 retains every active safeguard ID. LANG-003 is enforced after the separate notes request against already validated fixed prose; final stories still require at least one valid note. GEN-001–004 cover the additional durable stage, note-only recovery, explicit retry, unchanged captured inputs and no partial chapter publication. Technical and script validation apply before saving prose, then to notes before merging them, and again to completed content. Broad note coverage is prompt guidance with semantic limitations, not a deterministic guarantee or measured learner knowledge.


## Explicit size-bound decision — 2026-10-13

The learner explicitly requested replacing the 100-note cap with a total-response size bound. LANG-004 now enforces 1000000 UTF-16 units for raw AI responses and assembled content, while retaining canonical title/story, headword, meaning, form and per-note form bounds. Nonempty glossaries remain required. Note count itself does not establish quality or suitability, and a longer story may appropriately have more definitions. This replaces one resource policy rather than relaxing exact-form or script enforcement. Tests accept 250 distinct attested notes, exercise the exact payload boundary and oversize rejection, and compare the optimized matcher with the prior matcher across 150 deterministic overlap/boundary cases. Historical count-cap failures are retained in evaluation records and separately revalidated against the new size policy; they are not language-quality failures.


## Note-form repair — 2026-10-14

Register version 2026-10-14.1 retains every active safeguard ID. Saved evaluation records show the notes stage failing a whole chapter because a note listed a form the prose does not contain: a plural or case form when only the singular appears (`Fahrkarten`, `билета`), a conjugation the story does not use (`miró`, `arreglen`), a lemma in place of the used inflection, a lowercase form of a capitalized quotation (`до Казани` for `«До Казани»`), or a discontinuous verb (`winkte ... herüber`). LANG-003 now repairs instead of rejecting: each listed form is resolved to exact chapter text (literal match, otherwise case, NFC, ё/е, quote, dash and whitespace folding with the same word-boundary rule as reader underlines; a discontinuous form becomes its attested parts), unattested forms are dropped, a note left without forms is recovered only from its own headword (with a German, Spanish or French article removed) when that appears in the chapter, and otherwise the note is dropped. The stored glossary therefore still contains only literal chapter substrings, so no unsupported note can reach the reader and no substring coverage trick is admitted. The chapter still fails, with prose preserved for explicit retry, if no note survives, and script, size, shape and meaning checks are unchanged. Limitation: repair cannot judge whether a surviving note's explanation fits the form that remains. Regression cases in `tests/glossary-repair-regression.mjs` come from the saved failures.

## One place per note — 2026-12-06

Register version 2026-12-06.1 retains every active safeguard ID and narrows LANG-010: each generated note keeps one occurrence, the first listed one that resolves and that no earlier note claimed. Notes that listed every occurrence with their meaning also covered occurrences of a different dictionary word or sense in about 2% of notes; one place per note removed this on hand-labelled probes ([results](../evaluation/generation-tests/results.md#note-over-grouping-comparison-2026-12-06)).

## Occurrence anchors — 2026-12-05

Register version 2026-12-05.1 adds LANG-010 and retains every active safeguard ID. The learner reported one tap showing two explanations of one word: notes named spellings, and two parts of a split chapter explained *drehte* (*umdrehen*) in different words. Generated notes now name numbered occurrences inside the part they were requested for, and the validator gives each chapter range at most one generated note, so homographs keep separate notes while one word never gets two. LANG-003's exact-form rule still applies to every occurrence's form; LANG-004 adds a per-note occurrence bound. A live comparison chose word numbers over quoted context and over numbering only repeated words ([results](../evaluation/generation-tests/results.md#note-anchoring-comparison-2026-12-05)).

## Draft-first stories — 2026-12-19

New stories at A1–B1 and N5–N3 are drafted beside the language plan and then edited ([PED-004](../pedagogy/PED-004-level-guided-generation.md)), so they do not receive the plan-first story instructions that `tests/learning-safeguards.mjs` checks. Every active safeguard ID still applies: the draft and each edit pass the same script and bound validation before they are saved, and GEN-001–004 cover the added stages. `tests/draft-first.mjs` covers this method's prompts, order, recovery and cancellation.
