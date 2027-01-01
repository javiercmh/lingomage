# Features and scope

What LingoMage does now, its confirmed requirements and its defaults. Design guidelines: [`DESIGN.md`](../../DESIGN.md). Rationale and evidence: [pedagogy log](../pedagogy/README.md). Each entry names a feature or a default; how it works, with its numbers, is in the linked doc. Long-term research directions: [future directions](future-directions.md).

## Learner-facing features

| Area | Feature | Decision |
| --- | --- | --- |
| First launch | Display language, then a short tutorial story that teaches notes and explanations and sets one or several learning languages, a level for each and an AI service; can be replayed from Settings | [`DESIGN.md`](../../DESIGN.md#first-launch) |
| Create | Story from an optional story idea (any language mix) and level; while no AI service is connected or no story model is chosen, a card that leads to the setup | [PED-002](../pedagogy/PED-002-contextual-reading-support.md), [PED-004](../pedagogy/PED-004-level-guided-generation.md) |
| Create | Illustrated story ideas for the chosen level, as a start for the learner's own text | [PED-011](../pedagogy/PED-011-story-ideas.md) |
| Story generation | Story practice based on the learner’s writing. Likely errors in target-language prompts guide which correct forms appear in the story. | [PED-004](../pedagogy/PED-004-level-guided-generation.md#decisions) |
| Levels | One self-selected standardized reading level per language, per-story override | [PED-004](../pedagogy/PED-004-level-guided-generation.md) |
| Reader | Canonical text, furigana (Japanese), text size, vocabulary notes at first occurrence | [PED-002](../pedagogy/PED-002-contextual-reading-support.md) |
| Reader | Bookmarks in the chapter text, listed per storyline; draggable scrollbar with bookmark ticks | `DESIGN.md` (navigation only) |
| Help | Explain a selection, with follow-up questions and examples; Define a word as a saved vocabulary note; device Translate; Speak | [PED-002](../pedagogy/PED-002-contextual-reading-support.md) |
| Listening | Chapter listening with a sentence player | [PED-002](../pedagogy/PED-002-contextual-reading-support.md) |
| Reader | Chapter brief: the chapter's request under the title, with a read-only sheet that opens Rewrite filled in | [PED-004](../pedagogy/PED-004-level-guided-generation.md#decisions) |
| Reader | Check yourself: optional, unscored questions about the chapter, with help and AI feedback on a typed answer | [PED-007](../pedagogy/PED-007-story-question.md) |
| Story growth | Continue, Rewrite as alternate paths, each with its own request, delete single chapters, a chapter and its successors, or paths, rebuild derived story memory from saved chapters | [PED-003](../pedagogy/PED-003-story-memory-and-paths.md) |
| Library | Local stories, latest-activity hero, sort, language filter, rename, bulk delete | `DESIGN.md` (navigation only) |
| Profile | Reading days with an optional goal and reminders | [PED-008](../pedagogy/PED-008-weekly-reading-rhythm.md) |
| Profile | Reading insights by language and period | [PED-010](../pedagogy/PED-010-reading-insights.md) |
| Profile | Worth another look: looked-up words by language, which can also go into a new story, with optional revisit cards | [PED-005](../pedagogy/PED-005-consultation-signals.md), [PED-009](../pedagogy/PED-009-revisit-cards.md) |
| Profile | My languages: languages, levels and preferences | [PED-004](../pedagogy/PED-004-level-guided-generation.md) |
| Recovery | Checkpointed generation with explicit Resume, Retry, Edit request, Discard | [runtime](../architecture/generation-pipeline.md#generation) |
| Waiting | Time left while running, estimated from earlier chapters on this device; opt-in ready notification | [runtime](../architecture/generation-pipeline.md#timing-and-estimates) |
| Waiting | Vocabulary warm-up: flip cards with words planned for the chapter | [PED-006](../pedagogy/PED-006-vocabulary-warm-up.md) |
| Sharing | A chapter or whole story as text, or a story file without the learner's reading data | [sharing](../architecture/data-and-storage.md#story-export) |
| Import | A shared story file, or a text file whose wording stays as written and gets vocabulary notes only if the learner asks | [import](../architecture/data-and-storage.md#story-import) |
| Report | Opens a new public issue on LingoMage's GitHub in the browser, with the story's language and no story text; needs a GitHub account | — |

## Confirmed requirements

- Target languages English, French, German, Japanese, Russian and Spanish. Interface and explanations in the same six languages, chosen separately ([display languages](../architecture/display-languages.md)).
- Language-specific presentation rather than one template, with a choice of region ([languages](../languages/README.md)): Japanese furigana by default and no romaji; Russian Cyrillic without transliteration. No full-story translation.
- Pulling down from the top of Create opens the host update check when App² updates are supported. The gesture is enabled by default and can be disabled under Settings → App updates.
- AI only through App²'s managed connection; providers and accounts belong to the App² library.
- Everything is saved locally on the device in inspectable JSON.
- No learning languages are enabled at first; the first-launch tutorial offers to choose one. Without one, Create shows a dismissible prompt (linking to My languages) and still allows generation, but always requires an explicit level.
- Canceling a generation in the app discards the unfinished attempt and keeps the form; any other interruption keeps the finished steps ([checkpoints](../architecture/generation-pipeline.md#generation)).
- Never claim certified CEFR/JLPT/TORFL alignment, map one framework to another, or claim proven learning effectiveness. Model-suggested vocabulary and difficulty are estimates.

## Defaults (product assumptions)

What applies until the learner changes it, or what the app decides for them.

| Area | Default | Details |
| --- | --- | --- |
| Length | One scene per chapter, with nothing to choose; a story gets longer by continuing it | [PED-004](../pedagogy/PED-004-level-guided-generation.md) |
| Writing | The level decides how a story is planned, drafted and edited | [PED-004](../pedagogy/PED-004-level-guided-generation.md) |
| Vocabulary notes amount | Standard; Fewer and More in Settings | [PED-002](../pedagogy/PED-002-contextual-reading-support.md) |
| Reading while notes are written | A chapter opens before all its notes are written; splitting the notes and concurrent requests are on and can be turned off | [PED-002](../pedagogy/PED-002-contextual-reading-support.md), [runtime](../architecture/generation-pipeline.md#generation) |
| Background story context | On; uses AI requests for every new chapter, also when it is never continued | [runtime](../architecture/generation-pipeline.md#reader-memory-and-help) |
| Failed steps | Resent automatically a few times, never after a rate limit or a refusal; can be turned off | [runtime](../architecture/generation-pipeline.md#generation) |
| No connection | The request is saved and waits for Retry | [runtime](../architecture/generation-pipeline.md#generation) |
| Light model | Same as the story model; a second model can take over chosen tasks, never plans or story prose | [runtime](../architecture/generation-pipeline.md#reader-memory-and-help) |
| Reasoning effort | Chosen by the app; the learner chooses models only | [Recommended models](#recommended-models) |

### Recommended models

Settings → AI models tags these, each used at its recommended effort. The story models of ChatGPT and Gemini and the light model of ChatGPT rest on [tests](../evaluation/generation-tests/results.md); the maintainer chose the others without a test.

| Provider | Stories | Light tasks | Photo import |
| --- | --- | --- | --- |
| ChatGPT | GPT-6.2 Sol, low (preselected on first use when offered) | GPT-6.1 Terra, medium | GPT-6 Luna, low |
| Gemini | Gemini 4 Neon, medium | Gemini 4 Helium, medium | Gemini 3.5 Flash-Lite, low |
| Claude | Opus 5.6, low | Sonnet 5.6, medium | Haiku 5.5, low |

- The Recommended setup card applies a provider's models in one tap. If one is missing from the models chosen for this app, the card offers to add it; that list changes only on the tap. Photo models are offered only when the host can send images and the model is not reported as text only.
- Other models use low effort for stories, the lowest offered for photos and the provider default for light tasks; light models recommended earlier keep theirs. A level the model does not offer is never sent. The edits of a story have [their own effort](../architecture/generation-pipeline.md#generation).
- A light model the provider no longer offers falls back to the story model; changing provider clears it.
- Where the host has its own text recognition (the standalone iOS app, Apple's Vision), that reads photos by default instead of an AI model: it needs no AI service, costs nothing, works offline and keeps photos on the device. LingoMage joins its lines into paragraphs by layout; columns, vertical Japanese and handwriting may come out poorly. The learner checks the text either way.

## Not in scope

- **Deferred features:** images, cloud sync, more languages.
- **Research candidates** (not commitments): scheduled or graded review beyond the revisit cards, reuse across stories, contextual instruction, story-linked listening, writing or speaking tasks, learner-language feedback, an in-app evaluation capability. They need evidence review, language review, usability checks and the [evaluation gates](../evaluation/learning-evaluation-plan.md#evaluation-gates) before any learning claim. Intended outcomes: [learning evaluation plan](../evaluation/learning-evaluation-plan.md).
- **Formal learning trials** have not been run.
