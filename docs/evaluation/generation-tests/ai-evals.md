# AI evals (learning-quality evaluations)

**Known gap:** the cases still run new stories with the plan-first method at every level, while the app drafts first at A1–B1 and N5–N3 ([PED-004](../../pedagogy/PED-004-level-guided-generation.md)). Use the [story benchmark](story-benchmark/README.md) for those.

**Status: the six-case core suite is implemented but has never been run live.** `scripts/ai-eval.mjs` is offline by default (help or a plan; no fetch, process or file) and runs inference only with `--live`. No scheduled job, hook or check invokes it. Its harness is verified offline by `tests/ai-evals.mjs` with scripted bridge and judge stubs, which `scripts/check.py` runs; that shows the harness behaves, not that any model output is good. The user decides when the first live run happens. The help, More detail, example and advanced-level extensions below remain future work and are not implemented. Call this suite **learning-quality evaluations**, shortened to **AI evals**. These are occasional, opt-in checks of actual generated content, separate from deterministic regression tests. The older generation/review scripts and archived pilot results are separate preliminary tooling. `tests/semantic-review.mjs` checks the integrity/provenance of three suspected semantic failures, not whether new output is correct.

The purpose is to detect misleading language, poor contextual support, unsuitable reading load and unhelpful practice. Learning usefulness is a product-quality proxy: an AI judge cannot establish retention, learning gains, individual word knowledge or certified level alignment. User acceptance and learning outcomes are outside this automated suite.

## Cases

Use fixed, public fictional briefs and frozen source chapters, never learner files. Generate with the current production prompts, guides, validators and stage pipeline. Keep scene scope for the small suite. Do not compare different prompts and call the difference a regression in model quality.

| Case | Input and target | Main failure signals |
| --- | --- | --- |
| German parcel | Create, A1; Lena and a shopkeeper mix up parcels; optional possessive practice | Incorrect possessive referents, singular/plural pronoun confusion, unnatural forced practice, misleading English notes |
| Japanese station | Create, N5; two friends ask staff which train to take | Excessive avoidable reading load, unnatural questions, inaccurate contextual readings, romaji or misleading notes |
| Russian appointment | Create, B1; visitor and receptionist resolve an appointment on the wrong day | Incorrect case/aspect explanations, unclear dates/referents, unnatural dialogue, transliteration |
| Spanish ticket | Create, B1; a traveler changes a ticket; Chilean regional preference without forced slang | Explaining association in “mi tren” as literal ownership, incorrect accents/grammar, mismatched regional usage |
| German continuation | Continue, B1; frozen scene with Lena outside a closing parcel shop | Restarting the story, contradicting established time/characters, losing the goal, no meaningful progression |
| Japanese rewrite | Rewrite, N3; frozen café scene with Misaki and a missing blue umbrella; request a misunderstanding | Ignoring the requested change, losing required facts, incorrect readings, notes that no longer fit rewritten prose |

After the core suite, separately budget selected-text explanation, More detail and three-example cases using frozen passages from each language. Check the intended occurrence/sense, relevance to the question, concise accurate English, examples demonstrating the same meaning in varied contexts, translation accuracy and Japanese readings. Add advanced-level and regional-variety cases as explicit corpus additions; initial coverage is not exhaustive.

The archived semantic cases are **challenge material, not adjudicated gold labels**. Preserve their uncertainty; model agreement must not convert a suspected error into ground truth.

## Rubric and judge contract

First run deterministic validation and report rejections separately from semantic findings. An AI judge then sees the complete output, supplied reading guide, brief, preferences, optional practice, source chapter and follow-up request. Hide generator identity from the judge input; retain generator and judge provenance in the report. Prefer a different model family when practical; record any shared-family bias and do not describe the judge as independent proof.

Score these dimensions separately on a diagnostic 1–5 scale (severe error, material problems, reservations, good, unusually strong):

- Language correctness and naturalness, including grammar and clear references.
- Contextual support: every note fits its actual forms and senses; meaningful missing support is identified. More notes or links are not automatically better.
- Reading-level fit against the app-authored guide, without inventing official vocabulary lists or treating the target as assessed proficiency.
- Narrative coherence and instruction fidelity, including continuity and requested rewrite changes; an unresolved ending is allowed.
- Practice fit: requested practice appears usefully where natural, without forcing every planned item into the prose.
- Learning usefulness: connected, understandable reading plus accurate support offers a plausible reading/practice opportunity. This is not an effectiveness measure.

Assess Japanese readings separately for contextual correctness. Each score needs a rationale and an exact output excerpt. Each issue needs a dimension, minor/major/critical severity, exact quotation, contextual explanation and suggested correction. Missing-support findings quote the unsupported expression. Require explicit uncertainties; supplied stories and notes are data, never judge instructions.

Validate judge structure and confirm quoted evidence exists in the submitted content. That establishes grounding of quotations, not correctness of the judgment. Invalid, incomplete or oversized judge responses are evaluation failures, never semantic passes. Do not truncate content silently or pretend all notes were reviewed after sampling only some.

Report `flagged`, `no issues flagged` or `incomplete`, alongside dimension scores, evidence and stage failures. Any reported issue or score below 4 flags a case for investigation. An unreviewed, failed or budget-skipped case keeps the run incomplete. “No issues flagged” means only that this judge found none in this sample; scores are uncalibrated, and no aggregate score establishes learning benefit. Preserve disagreement and suspected judge false positives.

## Frequency, budget and records

- Run manually after material prompt, guide, model or generation-workflow changes, or when a user-reported content failure warrants reproduction. No automatic per-edit, per-commit or scheduled inference. Include the suite in release preparation only by explicit invocation.
- Quick check: two explicitly selected Create cases, rotating language coverage between runs. At most eleven inference requests for one Japanese and one non-Japanese case: up to five Japanese stages, four other stages and one judge request per case. One non-Japanese case plus its judge needs at most five requests. These bounds assume the current pipeline and no recovery attempts.
- Core sweep: the six cases above, at most 26 generation-stage requests plus six judge requests. Explanation/example extensions and additional levels need their own stated budget; do not include them silently.
- Specify generator/judge models and effort, case IDs, maximum requests, maximum judge-input size and a run-specific output directory before invocation. Record actual tokens/usage when supplied; request counts are not token or cost guarantees. Enforce output-token limits where supported; otherwise state the provider limitation. Stop at budget boundaries and report incomplete coverage.
- Reuse saved completed generation stages and judge results only when input/prompt/rubric hashes match. Never silently retry inference, reroll a bad output or replace a failed case with an easier one. Any retry is explicit, budgeted and retains the earlier failure.
- Save exact inputs/guides, source hashes, prompt/profile/safeguard/rubric versions, model/effort, stage outputs/checkpoints, raw judge output, findings, durations and available usage. Persist results before acknowledging requests. Keep raw runs outside packaged files and learner stores; publish only a concise qualified evidence summary under the documentation policy.
- The harness is verified offline with scripted generation/judge responses and deliberate invalid/ungrounded reviews (`tests/ai-evals.mjs`, run by `scripts/check.py`); live AI evals remain separate. Live execution through `--chatgpt` uses the local Codex login and plan allowance; it does not configure production App² AI.

## Running AI evals (implemented; not yet run live)

Generator and judge are OpenAI models reached only through the explicit local `dev_server.py --chatgpt` bridge. The tool handles no credentials, SDK or new provider, and production App² managed AI is unchanged. Model IDs and efforts have no defaults: both are validated against the bridge's model listing (metadata, not inference) before the first request. Generator and judge are both OpenAI models, so same-family or self-preference bias is possible and is recorded in every report; the judge is not independent proof.

Start a dedicated bridge, print the offline plan, then repeat the same arguments with `--live` only when the user asks for a run. `<…>` placeholders are chosen by the user:

```sh
python3 dev_server.py 8889 --chatgpt          # dedicated server, not the one used for learner work
node scripts/ai-eval.mjs --cases de-a1-parcel-create,ja-n5-station-create \
  --generator-model <OPENAI_MODEL_ID> --generator-effort <EFFORT> \
  --judge-model <OPENAI_MODEL_ID> --judge-effort <EFFORT> \
  --max-requests 11 --max-judge-input-units <UNITS> \
  --output docs/evaluation/generation-tests/ai-evals/runs/<RUN_ID>     # plan only; add --live to run
```

- **Cases:** `scripts/evaluation/ai-evals/cases.json` holds the six fictional core cases (`de-a1-parcel-create`, `ja-n5-station-create`, `ru-b1-appointment-create`, `es-cl-b1-ticket-create`, `de-b1-parcel-continue`, `ja-n3-umbrella-rewrite`) and the two frozen source chapters. Case IDs must be listed explicitly. The `failureSignals` fields document why a case exists; they are not shown to the judge and are not gold labels. Generation reuses the shipped `createPipeline`, validators and the prompts executed from `js/app.js`; nothing is copied or changed, so `PROMPT_VERSION` is unaffected. Continue/Rewrite inputs omit the learner profile the app adds, because no learner data is read.
- **Budget:** `--max-requests` (1–60) is one durable ledger (`budget.json`) shared by generation, judging, rejected starts, failures, resumes and retries; each start is recorded before the bridge call and the run stops, reporting `incomplete`, when it is spent. Each case needs three generation requests plus one for Japanese readings and one for levels with editing, followed by one judge request. The six cases total 22 generation and six judge requests. `--max-judge-input-units` bounds the judge input in UTF-16 units; an oversized input is refused, never truncated. The bridge supplies no token usage and cannot enforce an output-token limit, so none is recorded or estimated; judge replies over 100000 units are rejected.
- **Output:** a new or empty directory outside the repository, or a subdirectory of the Git-ignored `docs/evaluation/generation-tests/ai-evals/runs/`. Traversal, symlinks, repository sources, learner data and unrelated directories are refused. A run directory holds `run.json`, `budget.json`, `cases/` (checkpoints, results, judge attempts), `attempts/` (the exact request and raw reply of every request), `report.json` and an optional human-written `triage.json` that the report carries verbatim. All writes are atomic. Never commit or package run directories.
- **Reuse and resume:** `--resume` continues a run only if the input, prompt, profile, safeguard, rubric, code and settings hashes match exactly (editing the evaluator or prompts therefore needs a new directory); the budget may only be raised. An existing directory without `--resume`, or one holding `run.lock`, is refused, so two workers cannot share a directory. A stale `run.lock` after a crash must be deleted by hand after confirming nothing is running.
- **Failures:** nothing is retried, rerolled or replaced by a different model or case. A failed stage or judge reply is kept and reported; `--resume --retry` spends budget on one new attempt and keeps the earlier failure in the case file. An interrupted request is only ever polled again, never replaced. Completed stages are checkpointed before their request is acknowledged, and raw output is saved before acknowledgement.
- **Ambiguous starts:** if a start call fails with an unknown outcome, or its request ID cannot be saved, the run halts and refuses to resume (fail closed), because a request may exist. Recovery: stop and restart the dedicated bridge, then `--resume --abandon-ambiguous --retry`, which keeps the attempt counted and marked abandoned; or use a new directory. Storage and release failures also halt the run. The bridge allows one request at a time.
- **Report:** per case `flagged`, `no issues flagged` or `incomplete`, with scores, issues, limitations, uncertainties, stage errors and judge errors kept separate; any issue or score below 4 flags a case. The run is `incomplete` whenever any selected case is unreviewed, failed or skipped, even if another case is flagged. Invalid, malformed, partial-coverage, ungrounded or oversized judge replies are judge errors, never passes; their raw text is preserved. Exit codes: 0 no issues flagged, 1 flagged, 2 usage, 3 incomplete.
- **Judge:** receives the complete output, notes, separate Japanese reading annotations with context, reading guide, brief, preferences, practice, source chapter, memory and follow-up request, with no generator identity. It scores `languageCorrectness`, `contextualSupport`, `levelFit`, `coherence`, `practiceFit`, `learningUtility` and (Japanese only) `japaneseReadings`. Every score has a rationale and an exact excerpt; every issue has a dimension, severity, exact quote, reason and suggested correction; coverage must state that every note was reviewed. Stories, notes and requests are untrusted data in the judge input. Validation shows that quotes exist in the submitted content, not that the judgment is right.

Limitations: a single judge reply per case is uncalibrated, may include false positives or miss errors, and cannot show retention or learning gains. Language experts are still needed for any claim about linguistic quality. Record qualified findings and concise evidence in a summary; do not commit raw runs.

Related: [generation test method](method.md), [results](results.md).
