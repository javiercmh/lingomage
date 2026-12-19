# Features and scope

What LingoMage does now, its confirmed requirements and its defaults. Interaction details: [`DESIGN.md`](../../DESIGN.md). Rationale and evidence: [pedagogy log](../pedagogy/README.md). Long-term research directions: [future directions](future-directions.md).

## Learner-facing features

| Area | Feature | Decision |
| --- | --- | --- |
| Create | Story from an optional story idea (any language mix), level and scope | [PED-002](../pedagogy/PED-002-contextual-reading-support.md), [PED-004](../pedagogy/PED-004-level-guided-generation.md) |
| Story generation | Story practice based on the learner’s writing. Likely errors in target-language prompts guide which correct forms appear in the story. | [PED-004](../pedagogy/PED-004-level-guided-generation.md#decisions) |
| Levels | One self-selected standardized reading level per language, per-story override | [PED-004](../pedagogy/PED-004-level-guided-generation.md) |
| Reader | Canonical text, furigana (Japanese), text size, vocabulary notes at first occurrence | [PED-002](../pedagogy/PED-002-contextual-reading-support.md) |
| Reader | Bookmarks in the chapter text, listed per storyline; draggable scrollbar with bookmark ticks | `DESIGN.md` (navigation only) |
| Help | Explain a selection, Define a word as a saved vocabulary note, Explain further, edit and delete saved follow-up questions, examples (Generate or More examples, Regenerate an example set or a Explain further answer), device Translate, Speak | [PED-002](../pedagogy/PED-002-contextual-reading-support.md) |
| Listening | Chapter listening with a sentence player | [PED-002](../pedagogy/PED-002-contextual-reading-support.md) |
| Reader | Chapter brief: the chapter's request under the title, with a read-only sheet that opens Rewrite filled in | [PED-004](../pedagogy/PED-004-level-guided-generation.md#decisions) |
| Reader | Check yourself: optional, unscored questions about the chapter, written on request, beside New chapter, with words to use, a hint from the story, and Check, which gives AI feedback on a typed answer (whether it fits the story, up to two corrections; never saved) beside a sample answer | [PED-007](../pedagogy/PED-007-story-question.md) |
| Story growth | Continue, Rewrite as alternate paths, each with its own request, delete single chapters, a chapter and its successors, or paths, rebuild derived story memory from saved chapters | [PED-003](../pedagogy/PED-003-story-memory-and-paths.md) |
| Library | Local stories, latest-activity hero, sort, language filter, rename, bulk delete | `DESIGN.md` (navigation only) |
| Profile | Time in LingoMage, Most looked up with detail sheet, language list and levels | [PED-005](../pedagogy/PED-005-consultation-signals.md) |
| Recovery | Checkpointed generation with explicit Resume, Retry, Discard | [runtime](../architecture/generation-pipeline.md#generation) |
| Waiting | Time left while running, estimated from earlier chapters on this device; opt-in ready notification | [runtime](../architecture/generation-pipeline.md#timing-and-estimates) |
| Waiting | Vocabulary warm-up: the plan's words as flip cards (furigana for Japanese, listen, swipe); reveals and listens count as lookups, nothing scored | [PED-006](../pedagogy/PED-006-vocabulary-warm-up.md) |

Stories can be shared from the reader or Library: canonical chapter or selected-path whole-story text, with optional vocabulary notes, or a complete JSON story file. The Share sheet offers each action directly: Share or Save on device of the story file, and Copy or Share chapter or whole-story text. A story file, shared or saved on the device, never holds the learner's reading data, reading profile, explanations or follow-up questions. A story file is never copied. Library → Import story adds a shared story file back as a new story, never replacing an existing one, or turns a TXT, Markdown or HTML file into a story: the learner checks its chapters, the text stays as written, and the learner decides chapter by chapter whether AI adds vocabulary notes (and kanji readings).

## Confirmed requirements

- Target languages English, German, Japanese, Russian and Spanish. Interface and explanations in English, German, Spanish, Japanese or Russian, chosen separately, explanations also per language being learned ([display languages](../architecture/display-languages.md)).
- Language-specific presentation rather than one template ([languages](../languages/README.md)): Japanese furigana above kanji by default and no romaji; Russian Cyrillic without transliteration; per-language regional locales (`de-DE`, `en-US`, `es-CL`, `ja-JP`, `ru-RU` defaults) with matching text-to-speech voices when installed. No full-story translation.
- Pulling down from the top of Create opens the host update check when App² updates are supported. The gesture is enabled by default and can be disabled under Settings → App updates.
- AI only through App²'s managed connection; providers and accounts belong to the App² library.
- Everything is saved locally on the device in inspectable JSON.
- No learning languages are enabled at first. Create then shows a dismissible prompt (Open Profile) and still allows generation, but always requires an explicit level. Dismissal persists as `languageSetupDismissed`.

- In-app generation cancellation discards the unfinished attempt and retains form inputs. External interruptions preserve completed steps for explicit recovery. Failed cancellation cleanup remains visible and retryable without inference.

## Defaults (product assumptions)

- Scope Scene (default) or Chapter. The approximate length for the chosen language and level is shown with it; it is a soft target, not a quota ([ranges](../pedagogy/PED-004-level-guided-generation.md)).
- New stories from A1 to B1 and N5 to N3 are drafted freely while the language plan is made, then edited twice at most: once to work in the planned words that fit, and once more only when the level check finds the text outside its level. Continue and Rewrite plan first at every level.
- At C1, C2 and N1, a second writing request makes the chapter's language richer; it adds about 20 seconds. C2 stories differ from C1 in voice, register and unstated meaning, not in rarer words.
- Language plan of up to five vocabulary candidates and two grammar focuses, possibly none. Mistakes in an idea written in the language being learned choose these focuses first; they are never shown or corrected ([PED-004](../pedagogy/PED-004-level-guided-generation.md)).
- Notes only for words and fixed expressions likely to be difficult for a learner just starting the selected level, noting doubtful words (never free word combinations), no density cap.
- The learner chooses models only. The app chooses the reasoning effort: the recommended effort of a recommended model; for other models, low for stories, the lowest offered for photos and the provider default for light tasks. The two edits of a new story from A1 to B1 and N5 to N3 use high effort (medium where high is missing). It never sends a level the model does not offer. Models are stored in `data/settings.json`, not per account; effort choices saved by earlier versions stay in the file unused.
- Settings → AI models tags recommended models, each used at its recommended effort: for stories, GPT-6.2 Sol at low effort (ChatGPT; preselected on first use when offered) and Gemini 4 Neon at medium effort (Gemini); for light tasks, GPT-6.1 Terra at medium effort (ChatGPT) and Gemini 4 Hydrogen at low effort (Gemini). Claude has a recommendation too, Opus 5.5 at low effort for stories and Sonnet 5.5 at medium effort for light tasks, chosen by the maintainer without a test. The Recommended setup card at the top of the section applies a provider's story and light recommendations in one tap. For the Photo import model the card also offers GPT-6 Luna (ChatGPT), Gemini 3.5 Flash-Lite (Gemini) and Claude Haiku 5.5 at low effort, the cheapest vision-capable tier of each provider. The Photo import model sheet tags them as recommended, but no test has compared them: the maintainer chose them. The card shows the photo line only when the host can send images and the model is not reported as text only. Where the host has its own text recognition (the standalone iOS app, Apple's Vision), that is the default and recommended photo reader in place of any AI model: it needs no AI service, costs nothing, works offline and keeps photos on the device. LingoMage joins its lines into paragraphs by layout (gaps, indents, short sentence-final lines, hyphenation); columns, vertical Japanese and handwriting may come out poorly, and the learner checks the text either way. Specific AI options sit in a collapsed Advanced section.
- Retry failed steps automatically (Advanced, on by default): a failed step (unreadable or invalid reply, provider or network error, timeout) is resent automatically, at most three times per step or part, with a notice each time; never after a rate limit. After that, Retry is explicit.
- Vocabulary notes amount (Settings → Vocabulary notes, default Standard): Fewer notes only likely difficult words; Standard aims for near-complete support for a learner who has just started the level, noting nearly every content word at A1/N5 and fewer common words at higher levels; More notes every content word and fixed expression except closed-class grammar words. Applies to chapters started afterwards; see PED-002.
- Reading while notes are written: a new story, chapter or branch opens once its opening paragraph has notes (and, for Japanese, furigana; the rest of the furigana arrives with each block's notes); vocabulary notes appear as their parts finish, with progress and Cancel in the status bar. Define works meanwhile; a Define note stays and wins over a generated note for the same occurrence.
- Rebuild vocabulary notes (reader ⋮ menu): rewrites the notes of the chapter version being read with the current Vocabulary notes amount and notes model, keeping notes added with Define; text, readings and explanations stay.
- Split vocabulary notes (Settings → Advanced, on by default): long chapters get notes in paragraph parts of about 1,000 UTF-16 units (400 for Japanese), at most 8, plus a short lead part for the opening paragraph of a new chapter, each with the whole chapter as context. Off gives one notes request. Allow concurrent requests (Settings → Advanced, on by default) runs up to six parts at once; off runs them one at a time. Rate limits stop with saved parts and explicit Resume; they are never retried automatically.
- Light model (Settings → AI models, default Same as story model): a second model, with **Use it for** checkboxes choosing its tasks: vocabulary notes (including Define), Japanese readings, story context summaries and condensing (on by default), explanations and follow-ups, and examples (off by default). Language plans and story prose always use the story model. A light model the provider no longer offers falls back to the story model; changing provider clears it.
- Background story context (Settings → Story memory, on by default): each new chapter's story memory is summarized while the learner reads, so Continue usually starts with planning. Costs one AI request per new chapter, also when never continued.
- New stories save their chosen locale in `story.language` (`es-CL` default for Spanish, `de-DE` for German, `en-US` for English, `ja-JP` for Japanese, `ru-RU` for Russian) so continuing, rewriting, help and speech keep that variety; existing stories with bare codes keep working.

Never claim certified CEFR/JLPT/TORFL alignment, map one framework to another, or claim proven learning effectiveness. Model-suggested vocabulary and difficulty are estimates.

## Not in scope

- **Deferred features:** images, cloud sync, more languages.
- **Research candidates** (not commitments): retrieval or spaced review, reuse across stories, contextual instruction, story-linked listening, writing or speaking tasks, learner-language feedback, an in-app evaluation capability. They need evidence review, language review, usability checks and the [evaluation gates](../evaluation/learning-evaluation-plan.md#evaluation-gates) before any learning claim. Intended outcomes: [learning evaluation plan](../evaluation/learning-evaluation-plan.md).
- **Formal learning trials** have not been run.
