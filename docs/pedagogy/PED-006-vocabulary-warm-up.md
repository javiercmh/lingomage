# PED-006: Vocabulary warm-up while a chapter is written

- Date: 2026-12-05
- Status: implemented
- Scope: all learners and target languages; Create, Continue and Rewrite waiting screens
- Evidence basis: product requirement; evidence on pre-reading vocabulary activities not reviewed

## Decision and learner need

Generating a chapter takes from tens of seconds to minutes. The learner asked for an active way to spend that wait. Once the language plan ([PED-004](PED-004-level-guided-generation.md)) is saved, the waiting card shows its vocabulary as flip cards (for a draft-first story once its language edit is done, and only the planned words found in the text), one at a time: the headword (with furigana for Japanese) and a prompt to think of the meaning, which a tap reveals; the learner can swipe on without revealing a word they already know. Grammar focuses are not shown (learner decision, 2026-12-05: they are not words, cannot be matched in the text and would not fit the lookup history). A card can be listened to with device speech. Japanese playback uses the card’s kana reading when available so learners hear the same reading the card teaches. The warm-up lasts until the chapter can be read; if the learner was warming up, the chapter is offered on the warm-up card rather than opened, and the cards stay, also after the run ends, until the learner reads or closes them.

Product assumptions:

- Thinking about a few of the story's words before reading is a pleasant, low-pressure way to wait. It is offered, not required: the learner can ignore it, switch apps or keep reading.
- Nothing is scored. Revealing a meaning is not a test result, and the app never labels a word as known or unknown (`DESIGN.md` principle "Never label learning state").
- Revealing a card or listening to it is not a lookup (owner decision, 2026-12-24): the app chose the word, and revealing is how a card is read, so neither shows that the learner met a difficulty. The warm-up writes nothing to the lookup history ([PED-005](PED-005-consultation-signals.md)) or to `data/usage.json`.
- A draft-first story is written before its words are placed, and about a quarter of them do not fit. `plannedWordsUsed` (`js/generation/level-analysis.js`) therefore finds the planned words in the edited text with the packaged word forms, without a request; all parts of an entry must stand in one sentence. A form the lists do not know is missed, so a card can be absent but not invented. The cards come later than in a plan-first story, and a level edit that follows can still replace a word already shown.
- In a plan-first story the plan's words are candidates the writer may omit ([PED-004](PED-004-level-guided-generation.md): coverage is not required). By the learner's choice the card carries no caveat line, so it must never imply the words will appear or that the learner will learn them; the heading only calls them this story's words.
- Japanese plan headwords get a kana reading so that kanji are readable at every level, as in the reader. The reading is display support only: one that is missing or unusable is dropped and the headword is shown without furigana; it never fails the plan.
- Russian headwords show their stress together with the meaning, once the card is tapped (learner decision, 2026-12-29), as on [revisit cards](PED-009-revisit-cards.md). The stress is model-written; one that does not match the headword is dropped and the word stays unmarked.

## Evidence and limits

- `puimegeEtAl2025Pretesting` ([DOI](https://doi.org/10.1017/S0272263125100910); [measuring learning](../research/measuring-learning.md)): 143 adults; meaning-recall, meaning-recognition and form-recognition pretests before reading had a small, non-significant effect on incidental vocabulary learning from that reading. Our flip cards resemble a meaning-recall prompt, so this study gives no support for a learning benefit and some reason to expect a small one at most. Abstract summary only; one task and population.
- The broader literature on pre-teaching vocabulary, advance organizers and the pretesting effect has not been reviewed for this decision. No learning or comprehension benefit is claimed; the feature is justified as a waiting experience.
- Plan meanings are model-written glosses, and Japanese readings and Russian stress are model-written; none is checked against a dictionary. Validators check only shape, size and script.

## Implementation

- `js/generation/vocab-warmup.js` (cards, visibility, furigana segments, flip-card view); painted with the stage checklist by `js/generation/generation-status-ui.js`, so the Create card and the chapter status card share it. Rules in [`DESIGN.md`](../../DESIGN.md#generation-status).
- The plan prompt (`PLAN_INSTRUCTIONS` in `js/generation/prompts.js`) asks for short glosses and one-sentence explanations (since prompt 2026-12-05.2 without telling the model about the warm-up: it needs the format, not the reason), and asks for a whole-headword hiragana `reading` for Japanese headwords with kanji (prompt 2026-12-05.1). `decodePlan` in `js/generation/story-generation.js` keeps a reading only for Japanese headwords containing kanji when it is kana-only; furigana placement reuses the reader's alignment (`japaneseSegments`), so okurigana stays unannotated. For Russian, `reading` is the headword with its stress marked (prompt 2026-12-29.9); `decodePlan` saves it as `stress` positions, as vocabulary notes do, and keeps the headword unmarked.
- No new request or stage; lookups go to `data/learning-signals.json` through the existing tracker (`signals.record`, kind `note`). Saved versions keep the plan as before, now possibly with readings.
- The plan still asks for grammar focuses, which guide the writer.
- Tests: `tests/vocab-warmup.mjs`, `tests/draft-first.mjs`.

## Alternatives and revisit conditions

Mockups compared a plain word list, flip cards, multiple-choice guessing and pair matching (2026-12-05). The learner chose flip cards: active without right or wrong answers, and compact on a phone. Guessing and matching would invite a score, and matching was cramped at phone width with ruby text.

Revisit if learners find the warm-up distracting or misleading (for example, planned words often missing from the story), if a review of pre-reading vocabulary evidence suggests a different format. Evaluation pending.

## Decision history

- 2026-12-05: flip-card warm-up from the language plan, with Japanese plan readings (prompt 2026-12-05.1).
- 2026-12-05: removed the card's helper line (the caveat that words may not appear and that nothing is saved) and shortened the reveal prompt, at the learner's request; behavior unchanged.
- 2026-12-05: revealing is optional; swipe, arrow keys and chevron buttons move between cards, and the controls use the app's chevron and speaker icons, at the learner's request; behavior otherwise unchanged.
- 2026-12-05: at the learner's request, a chapter that becomes readable after its warm-up was shown is offered with a lasting toast instead of opening on its own (new stories and continued chapters; Rewrite unchanged); the checklist collapses to an expandable line while the warm-up shows; the cards show a stack edge and dots without a visible count; the reveal prompt shows until the first reveal.
- 2026-12-05: grammar focuses removed from the warm-up; reveals and listens now count in the lookup history (PED-005), once per card and run, a reveal weighted like a word note; at the learner's request.
- 2026-12-24: reveals and listens no longer count as lookups, at the owner's request. Counts already saved stay.
- 2026-12-05: the plan prompt no longer mentions the warm-up; it asks for the same short glosses and one-sentence explanations directly (prompt 2026-12-05.2), at the learner's request.
- 2026-12-05: the ready offer moved from a lasting toast onto the warm-up card (ready line with Read beside it), and the cards now stay after the run ends instead of disappearing; cards slide in and out; a drag interrupted by the page no longer leaves the card stuck. At the learner's request after testing on a phone.
- 2026-12-06: swiping replaced by a native scroll-snap carousel with only a slight peek of the next card; the stack edges removed; the ready line is green on the chapter card too, and that card no longer shows a second read button. At the learner's request after testing on a phone.
- 2026-12-06: the speaker moved from the bottom row into each card's corner, and the dots light only the current card, at the learner's request.
- 2026-12-13: on Create the form stays hidden while the ready card is shown, at the learner's request: with the form reappearing below it, the card seemed to jump to the top.
- 2026-12-19: draft-first stories (PED-004) show the warm-up after the language edit, with only the planned words the text uses.
- 2026-12-19: the search for planned words in a draft-first story follows how Japanese verbs and adjectives inflect, so 急に is no longer found in 急いで, and knows regular German verb endings.
- 2026-12-29: the ready state keeps the waiting card's layout from start to finish, chosen by the learner from three mockups: the ready line with its small Read button became the card's heading, and Read a full-width button where Cancel was. Cancelling the notes there no longer dismisses the card.
- 2026-12-26: a continued or rewritten chapter no longer shows words planned for the chapters before it, at the learner's request. The planner is told those words (PED-004), and a card it repeats anyway is left out; with none left there is no warm-up.
- 2026-12-29: a tapped Russian card shows the stress of its word, at the learner's request (prompt 2026-12-29.9).
