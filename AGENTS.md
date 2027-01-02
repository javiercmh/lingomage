# LingoMage contributor instructions

LingoMage is a plain HTML/CSS/JavaScript App² subapp at the repository root (no native app, build step or dependencies; the Python server is development-only). Read this file first, then the doc for the area you change.

## Where to look

Every doc, what it contains, and when to read or update it. Update the matching doc in the same change as the code.

**App behavior (read before changing code)**

| File | What you'll find | Read or update when |
| --- | --- | --- |
| [`DESIGN.md`](DESIGN.md) | General design guidelines: principles (look, words, behavior, access), shared patterns and the intent of each screen | Any UI, copy, layout or accessibility change |
| [`docs/architecture/overview.md`](docs/architecture/overview.md) | Platform, module responsibilities, version constants, how to run tests, development tools | Adding or moving a module; changing test or development tooling |
| [`docs/architecture/data-and-storage.md`](docs/architecture/data-and-storage.md) | Every `data/*.json` file, required vs optional stores, invalid-file and save-failure rules, Library activity stamps | Touching saved data, validators or storage errors |
| [`docs/architecture/generation-pipeline.md`](docs/architecture/generation-pipeline.md) | Generation stages, checkpoints, recovery, validation bounds, memory, help requests, background AI sessions | Changing prompts' plumbing, AI requests, retries or recovery |
| [`docs/architecture/display-languages.md`](docs/architecture/display-languages.md) | App language and explanation language, translation catalogs, how messages are localized | Adding or changing any interface text or error message; changing the language of explanations |
| [`docs/architecture/learner-tracking.md`](docs/architecture/learner-tracking.md) | Time tracking and lookup history/probable reading: counting rules and file formats | Changing what is counted or recorded about the learner |
| [`docs/architecture/safeguards.md`](docs/architecture/safeguards.md) + `data/language-safeguards.json` | Registered language and generation safeguards and their tests | Changing generation or validation |
| [`PACKAGING.md`](PACKAGING.md) | Manifest ownership, Chimera standalone build (`chimera.json`), App² updates, packaging, host APIs (AI, translation), local preview | Adding files, changing the manifest or host calls |

**Learning design and evidence (read before changing learning behavior)**

| File | What you'll find | Read or update when |
| --- | --- | --- |
| [`docs/pedagogy/`](docs/pedagogy/README.md) | One PED per pedagogical decision: decision, evidence table, assumptions, revisit conditions, history | Changing prompts, reading aids, levels or learner tracking |
| [`docs/research/`](docs/research/README.md) | Evidence reviews per topic with sources, access levels and limits; `references.bib` holds citation keys | Citing or adding evidence |
| [`docs/languages/`](docs/languages/README.md) | Per-language rules (script, readings, orthography), earlier designs, review criteria | Changing anything language-specific |

“Search the literature” (or “ask the literature”) means a normal search: a scholarly index such as OpenAlex or Consensus, then read the best few papers, in full text where it is open, and answer with links, saying what was read only as an abstract. Run a full literature review, or a tool that writes one, only when asked for a “literature review”; if a question seems to need one, ask first. Evidence rules: [research policy](docs/research/README.md).

Before calling a source, construct or measure new or missing, grep `docs/research/` (reviews and `references.bib`) and [`text-quality-measures.md`](docs/evaluation/generation-tests/text-quality-measures.md), including its "Not adopted" list, and say what you searched. That file's Evidence column maps each measure to its sources.

**Product scope and evaluation**

| File | What you'll find | Read or update when |
| --- | --- | --- |
| [`docs/product/features.md`](docs/product/features.md) | What the app does now, confirmed requirements, defaults, what is out of scope | Adding or removing a feature |
| [`docs/product/future-directions.md`](docs/product/future-directions.md) | Research-linked ideas not yet built (reading, retrieval, listening, writing, feedback) | Proposing a new learning feature |
| [`docs/product/ios-publishing.md`](docs/product/ios-publishing.md) | Prerequisites, signing, build/upload steps and App Store Connect requirements for publishing the iOS Chimera | Preparing or handing off an iOS App Store / TestFlight release |
| [`docs/evaluation/learning-evaluation-plan.md`](docs/evaluation/learning-evaluation-plan.md) | How learning would be measured: outcomes, evaluation gates, in-app check design, protocol (nothing implemented) | Making or testing any learning claim |
| [`docs/evaluation/generation-tests/`](docs/evaluation/generation-tests/method.md) | Live model and prompt comparisons: `method.md`, `results.md`, `ai-evals.md` (opt-in learning-quality evals), `text-quality-measures.md` (what is computed or asked of a judge), `notes-prompt-experiment/` (pending), [`story-benchmark/`](docs/evaluation/generation-tests/story-benchmark/README.md) (saved stories per prompt version) | Running or interpreting model, prompt or AI-eval tests |
| [`docs/README.md`](docs/README.md) | Documentation policy | Writing or reorganizing docs |

## This repository or the research one

Research lives in a separate private repository, `../lingomage-research`. Before writing a document, saving a run or planning an evaluation, ask: **does someone changing LingoMage need this to understand, follow or justify a decision?** Yes: here. No: there. One task often needs both, so split it without being asked:

| Here | Research repository |
| --- | --- |
| Prompts, decisions and reasons (PEDs), evidence that supports them | Paper ideas, manuscripts, presentations |
| Benchmark code, topics, criteria and how to use them | Saved runs behind a prompt decision, with the LingoMage commit, and their findings |
| The learning evaluation plan and evaluation gates | Study protocols, rating pages, labels, analyses |

Say in the plan or report what goes where. Commit each repository separately, each under its own rules. Downloaded texts still under copyright go in neither. Without access to the research repository, name what belongs there instead of adding it here.

Manuals, papers and other sources kept for reference go in the gitignored `.private-library/` at the repository root; its README lists them. A worktree does not have it, so look in the main checkout. Search it before fetching a source again, and never commit its files.

## Product and content

- The interface and AI-written explanations are available in English, German, Spanish, French, Japanese and Russian. Write interface text in English, wrap it in `t()`/`tn()`, and add it to every `js/i18n/` catalog ([display languages](docs/architecture/display-languages.md)). Targets: English, French, German, Japanese, Russian, Spanish; learners request regional varieties in language preferences.
- Docs describe interface text; they never paste it. Wording (labels, helpers, prompts, toasts, errors) lives only in the code, with tests pinning it where it matters; `DESIGN.md` says what a message must convey and how long it may be (its "Write guidelines, not copy" rule). Control and section names may be named. `tests/docs-copy.mjs` fails when a sentence-like interface string appears verbatim in the docs.
- Label product assumptions and evidence limits. Where the evidence gives a range and no exact value, choose a simple value that fits it and teaches well, and say in the docs that it is a teaching choice, with the figures and their limits. Never claim certified CEFR alignment or proven learning effectiveness.
- Never hard-code example words, phrases or sentences in a prompt: describe the rule instead, since a model copies examples into stories and notes. Grammar terms and closed-class forms that are the rule itself may be named.
- Never add a prompt rule against a problem nobody has seen. A rule that forbids or warns needs an output that shows the problem, from a model used for that task; name it in the PED history. A problem seen only with a light model is no reason for a rule in a story prompt.
- When prompts or learning behavior change: update the PED and language docs, increment `PROMPT_VERSION` in `js/generation/prompts.js` (where all prompts except story memory live), and preserve saved-story provenance. Tune story and plan prompts on the [story benchmark](docs/evaluation/generation-tests/story-benchmark/README.md#changing-a-prompt)'s validation topics and judge the finished change on its test topics, for the levels it affects, partly by how it changes the [distance from published texts](docs/evaluation/generation-tests/story-benchmark/README.md#distance-from-published-texts) per model, language and overall; offer those runs, since they use plan allowance. Never write benchmark or comparison stories with the light models Gemini Hydrogen or GPT Luna; use them only for tests that check that the app works.
- Japanese canonical text stays separate from furigana; copy and reader speech omit readings, and vocabulary warm-up speech uses valid headword readings. Russian uses Cyrillic without transliteration.

## Code rules

- Structure: `index.html`, `css/style.css`, `js/main.js` (entry), `js/app.js`, `js/bridge.js`, area folders `js/core/`, `js/generation/`, `js/reader/`, `js/screens/`, `js/tracking/`, `js/i18n/`, `manifest.json`, `data/`. Keep `manifest.json` `files` and `app2Update` current.
- `js/app.js` only composes the app: state (every field declared upfront), the shared `runtime` bindings and one `create…(deps)` call per UI module in dependency order. Follow the module convention in [overview](docs/architecture/overview.md#module-convention) before moving code between modules. Shared mutable bindings go on `runtime`, never in accessor/setter pairs.
- Test module behavior through its factory with `tests/support/factory-harness.mjs`, never by slicing source text.
- Only `js/bridge.js` calls host APIs. No dependencies, no build step.
- Development scripts must not depend on one operating system: no platform-only tools or APIs.
- App² provides native functionality through the bridge; LingoMage draws the interface. Build new host-backed features as LingoMage screens over bridged calls with typed results and error codes, and show those codes as LingoMage's own translated messages. No App² screens: the only native screens left are Android's own (system permission prompts, the package installer, file pickers), the ChatGPT browser sign-in, and App²'s screens as the fallback on hosts without the bridged calls ([PACKAGING.md](PACKAGING.md)). Consent is LingoMage's job where it sets its own permissions: adding an AI service is the consent to use it (one notice before the first), and it asks before turning on notifications or paid models.
- Third-party data may have a non-commercial license, because LingoMage is non-commercial, but not a no-derivatives one if we change it. Keep it in its own folder with a README naming source, license and changes, package that README, and list the folder under [License](README.md#license).
- Domain data lives in inspectable JSON under `data/`, never in opaque host preferences. Optional stores (`data/usage.json`, `data/learning-signals.json`) must never block stories, settings or generation and are never overwritten while unreadable. Saved records must stay readable; there is no general migration.
- AI only through the App² managed `ai` bridge (providers in App² Settings → AI). Never store credentials or request headers. Every `ai.start` passes `title`/`body` from `js/core/ai-notification.js`. Save completed data before acknowledging a request. Never retry inference silently. Two automatic resends exist: a start the host refused with `session_idle` before any inference (`js/core/ai-session.js`), and, by the learner's product decision, automatic resends of a failed generation step (unreadable or invalid reply, provider or network error, timeout, failed start), at most three per stage or part, when Settings → Advanced → Retry failed steps automatically is on (default); never while offline, after a rate limit (`usage_limit`), a cancellation, or errors a resend cannot fix (`NO_RESEND`). These are never silent: each one is announced (toast and "retry N of 3" in progress) and counted in `op.retried`; after the limit recovery is explicit (`js/generation/generation-pipeline.js`).
- Active multi-request operations must advance through promises, never timer delays or animation frames. `ai.wait` listens for pushed host completion/errors; polling remains a fallback and is required for persisted IDs after page recreation. Keep session and hidden-page guards intact; optional background story-context preparation remains unsessioned. See [generation pipeline](docs/architecture/generation-pipeline.md#background-operation-sessions).
- Keep host error codes and useful reasons. Use `failureInfo` for bounded diagnostics and displayed host messages: sensitive fragments are omitted without `[redacted]` placeholders. Never infer cancellation, a provider cause or a time limit from an unknown failure; preserve explicit recovery and saved progress. `DESIGN.md` says what a recovery message must convey.
- 44px touch targets, safe-area insets, no `alert()`/`confirm()`, user and model text via `textContent` or text nodes.

## Safeguards

- The current app is the specification; legacy code is not a curriculum spec.
- Account for every registered safeguard. Weakening or retiring one needs a documented product decision and matching test changes; never replace enforcement with a prompt silently.
- Every deterministic safeguard has behavioral tests; prompt requirements have prompt-contract tests and stated semantic limits.
- Completed intermediate stages go to `data/generation-checkpoints.json` before releasing requests. Never publish or package learner checkpoints; seed empty. Resume and retry are explicit; completed stages never regenerate.

## Development and verification

- Run `python3 dev_server.py --mock-ai` and open `http://localhost:8888` (deterministic, no external requests). Optional live testing: `codex login`, then `python3 dev_server.py --chatgpt` (uses ChatGPT plan allowance; development only). It runs Codex with a private temporary `CODEX_HOME` that links only `auth.json`, so a global `~/.codex/AGENTS.md` or `config.toml` never reaches LingoMage requests; do not work around the instruction-source check. For live tests that write data, run the server from a throwaway copy of the app (as `scripts/browser_smoke.py` builds), never against an existing `.dev-data/`. Agent live tests use the newest GPT Luna model (currently `gpt-6-luna`) for both the story model and the light tasks model (the app picks the effort): seed the throwaway `.dev-data/data/settings.json` with `{"providerId":"chatgpt","model":"gpt-6-luna","lightModel":"gpt-6-luna"}` before opening the app, and confirm the selection in Settings.
- The server keeps learner files in the gitignored `.dev-data/`, seeded from `seedDefaults`; committed seeds never change. Delete `.dev-data/` for a fresh install. Never commit learner data.
- For documentation-only changes, run `git diff --check` and verify any changed links against their destinations. Run `node tests/docs-copy.mjs` when editing prose covered by that check. Skip the full suite for documentation-only changes unless the user requests it.
- For changes to code, tests, configuration or packaged app files, run `python3 scripts/check.py` (Node 26, Python 3.12+) before completing the change. It uses the first `node` on PATH and prints its version. Record that version with the checks (see [overview → Testing](docs/architecture/overview.md#testing)).
- For interface or copy changes, inspect screenshots at desktop and narrow mobile widths, including affected loading, error and recovery states, furigana, large reading text, keyboard focus and disclosures (spacing, wrapping, hierarchy, clipping, touch targets); DOM checks are not enough. Share before and after screenshots with the requester in the conversation, not just a description, and record what was inspected in the commit message.
- When the requester asks for UI options, match the mockup to the question. For a new direction, two or three quick sketches are fine: say they are sketches, use realistic content and the app's tokens, and keep them different enough to choose between. Before building, show the chosen one on the real app: a throwaway copy with sample data (as `scripts/browser_smoke.py` builds), its own markup and `css/style.css` plus the proposed changes, in dark and light and at a narrow phone width. Let them choose before implementing.
- Follow `DESIGN.md`'s Patterns for new interface; add a pattern there when a decision would apply beyond one screen.
- Keep `DESIGN.md` general: it guides decisions and never specifies one control. Change it only when a guideline changes, not with every UI change. Pin exact behavior (what a control shows, truncation, which text fills a field, when it hides) with a test instead.
- Use `python3 scripts/browser_smoke.py` for disposable screenshot fixtures; never reset an existing `.dev-data/` workspace to prepare screenshots. Frozen-timer and fake-host tests verify app behavior, not Android lifecycle or host compatibility on a device.
- LingoMage has no Android tests. Verify everything with unit tests and the Python dev server. Host behavior (bridge, storage, AI requests and notifications, speech, translation, selection menus, insets, Back, WebView lifecycle) is tested in [App²](https://github.com/javiercmh/appapp) on its emulator, following App²’s AGENTS.md “Android emulator and device testing”. Only when emulator checks are insufficient does the agent in that conversation ask the human to try a specific step on their device. A change depending on new host behavior ships with its App² prompt including those emulator checks.
- Record checks actually run, and what remains unverified, in the commit message. Results never go in docs.
- AI evals (`scripts/ai-eval.mjs`) are opt-in and never part of checks, hooks, CI or packaging; without `--live` they make no request. See `docs/evaluation/generation-tests/ai-evals.md`.
- Never log or export credentials, tokens, callback URLs or account identifiers.

## Branches and releases

- All changes, including these instructions and release fixes, go through `dev`. `main` moves only on publication.
- Release: bump `version` in `manifest.json` on `dev` and add its learner-facing notes to `app2Update.whatsNew` ([release notes](PACKAGING.md#release-notes)), then `git merge --ff-only dev` into `main` and push both, so they point to the same commit. No separate copies of a change on both branches and no release-only commits on `main`; bring any unavoidable main-only fix back into `dev` first.
- Host requirement: when a change cannot work without a newer App² (a host API it uses without feature detection), set `app2Update.minimumHostVersionCode` in `manifest.json` to the App² `HostCompatibility.LEVEL` that introduced it, in the same commit. Older App² then refuses the update and its update sheet locks LingoMage behind the App² update; otherwise App² only warns. Feature-detected APIs (`ai.imagesSupported()`, `updates.status()` returning null) need no raise.
- Version numbers are semantic: **minor** for a new feature, **patch** for fixes or polish only, **major** only for a change that breaks saved learner data (removing or reworking a rarely used option is not major). Docs-only or tooling-only changes don't bump.
- Commit and push only on explicit instruction. Local changes reach App² users only once published.
- Authorship: the human responsible for the work, with their own name and email. Never list an AI tool as author or co-author.
