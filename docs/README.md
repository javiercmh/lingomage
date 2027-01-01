# LingoMage documentation

Two audiences: coding agents changing the app (start at [`AGENTS.md`](../AGENTS.md)) and a future paper about the app's methods. Retired material lives only in Git history.

## Map

The full catalog, with what each file contains and when to read it, is in [`AGENTS.md`](../AGENTS.md#where-to-look). Folders:

| Folder | Holds |
| --- | --- |
| [architecture/](architecture/overview.md) | How the app works: overview, data and storage, generation pipeline, learner tracking, safeguards |
| [pedagogy/](pedagogy/README.md) | Pedagogical decisions (PED-NNN): why the app teaches the way it does |
| [research/](research/README.md) | Evidence reviews and `references.bib` |
| [languages/](languages/README.md) | Per-language rules |
| [product/](product/features.md) | Current features, future directions, [iOS publishing guide](product/ios-publishing.md); the privacy policy is [PRIVACY.md](../PRIVACY.md) |
| [evaluation/](evaluation/learning-evaluation-plan.md) | Learning evaluation plan, generation tests |

For a paper: decisions and rationale in `pedagogy/`, evidence in `research/`, methods and results of model and prompt tests in `evaluation/generation-tests/`, planned learning evaluation in `evaluation/learning-evaluation-plan.md`, system description in `architecture/`. Manuscripts, studies and their data are [kept elsewhere](../AGENTS.md#this-repository-or-the-research-one).

## Policy

**Docs hold decisions, evidence and current rules, not activity.** A file earns its place if a future contributor or paper author needs it.

- **Current state, concise.** Describe how things are now, one purpose per file, rules stated directly. Do not repeat a rule held elsewhere; link it. Numbers and exact behavior belong only in the doc that owns them: indexes, feature lists and design guidelines name the thing and link, so that changing a detail changes one file. Replace outdated text instead of appending dated sections; Git is the archive.
- **Methodological record.** PEDs and research reviews keep every decision, its rationale, citation keys with DOIs, study characteristics, access levels and stated limits, plus a one-line decision history per material change. Condense wording, never evidence.
- **Labels.** Distinguish confirmed requirements, product assumptions, research-supported findings and open questions. Product preferences and AI output are not evidence. Never claim certified level alignment or proven learning effectiveness.
- **Name the AI that checked.** When research evidence that a paper could use rests on a check, review or judgment by an AI, say which model did it, with version and effort if known: “checked by Claude Opus 5.6”, “judged by GPT-6.2 Sol, low effort”, never just “an AI”. If several took part, say who did what; if the model is not recorded, say so instead of guessing. Commit messages and everyday reports do not need it. It describes a method; it does not make the model an author.
- **Same-change updates.** A changed design guideline → `DESIGN.md`; exact UI behavior → tests. Prompts, reading aids, levels or tracking → the PED and language file, plus `PROMPT_VERSION`. Safeguards → `architecture/safeguards.md` and `data/language-safeguards.json`. Data, modules, pipeline or tracking → the matching `architecture/` file.
- **Checks go in commits.** Tests run, screenshots inspected and what remains unverified go in the commit message. No file accumulates a history of done and pending checks.
- **Evaluation evidence** gets a durable summary (method, results, limits) under `evaluation/`; raw outputs are archived to Git history and referenced by commit.
- **Plans are temporary.** Keep them in the conversation or PR; move lasting rationale into `DESIGN.md` or a PED once implemented.
- **Delete superseded docs** and fix inbound links in the same change.
- **Images** only when a kept document shows them.
- **Privacy.** Never record credentials, tokens, callback URLs, account or device identifiers.
