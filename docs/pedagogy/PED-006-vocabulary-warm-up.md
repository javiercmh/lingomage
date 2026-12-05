# PED-006: Vocabulary warm-up while a chapter is written

- Date: 2026-12-05
- Status: implemented
- Scope: all learners and target languages; Create, Continue and Rewrite waiting screens
- Evidence basis: product requirement; evidence on pre-reading vocabulary activities not reviewed

## Decision and learner need

Generating a chapter takes from tens of seconds to minutes. The learner asked for an active way to spend that wait. Once the language plan ([PED-004](PED-004-level-guided-generation.md)) is saved, the waiting card shows its vocabulary and grammar focuses as flip cards, one at a time: the headword (with furigana for Japanese) and a prompt to think of the meaning, which a tap reveals; the learner can swipe on without revealing a word they already know. Words come first, then grammar focuses; a card can be listened to with device speech. The warm-up lasts until the chapter can be read; if the learner was warming up, the chapter is offered rather than opened, and the warm-up stays until the learner opens it.

Product assumptions:

- Thinking about a few of the story's words before reading is a pleasant, low-pressure way to wait. It is offered, not required: the learner can ignore it, switch apps or keep reading.
- Nothing is scored, recorded or saved. Revealing a meaning is not a test result, and the app never labels a word as known or unknown (`DESIGN.md` principle "Never label learning state"). The warm-up writes nothing to `data/learning-signals.json` or `data/usage.json`.
- The plan's words are candidates the writer may omit ([PED-004](PED-004-level-guided-generation.md): coverage is not required). By the learner's choice the card carries no caveat line, so it must never imply the words will appear or that the learner will learn them; the heading only calls them this story's words.
- Japanese plan headwords get a kana reading so that kanji are readable at every level, as in the reader. The reading is display support only: one that is missing or unusable is dropped and the headword is shown without furigana; it never fails the plan.

## Evidence and limits

- `puimegeEtAl2025Pretesting` ([DOI](https://doi.org/10.1017/S0272263125100910); [measuring learning](../research/measuring-learning.md)): 143 adults; meaning-recall, meaning-recognition and form-recognition pretests before reading had a small, non-significant effect on incidental vocabulary learning from that reading. Our flip cards resemble a meaning-recall prompt, so this study gives no support for a learning benefit and some reason to expect a small one at most. Abstract summary only; one task and population.
- The broader literature on pre-teaching vocabulary, advance organizers and the pretesting effect has not been reviewed for this decision. No learning or comprehension benefit is claimed; the feature is justified as a waiting experience.
- Plan meanings are model-written English glosses and Japanese readings are model-written; neither is checked against a dictionary. Validators check only shape, size and script.

## Implementation

- `js/generation/vocab-warmup.js` (cards, visibility, furigana segments, flip-card view); painted with the stage checklist by `js/generation/generation-status-ui.js`, so the Create card and the chapter status card share it. Rules in [`DESIGN.md`](../../DESIGN.md#generation-status-and-recovery).
- The plan prompt (`PLAN_INSTRUCTIONS` in `js/generation/prompts.js`) says the learner sees the plan as a warm-up, asks for short glosses, and asks for a whole-headword hiragana `reading` for Japanese headwords with kanji (prompt 2026-12-05.1). `decodePlan` in `js/generation/story-generation.js` keeps a reading only for Japanese headwords containing kanji when it is kana-only; furigana placement reuses the reader's alignment (`japaneseSegments`), so okurigana stays unannotated.
- No new request, stage or stored field outside the plan; saved versions keep the plan as before, now possibly with readings.
- Tests: `tests/vocab-warmup.mjs`.

## Alternatives and revisit conditions

Mockups compared a plain word list, flip cards, multiple-choice guessing and pair matching (2026-12-05). The learner chose flip cards: active without right or wrong answers, and compact on a phone. Guessing and matching would invite a score, and matching was cramped at phone width with ruby text.

Revisit if learners find the warm-up distracting or misleading (for example, planned words often missing from the story), if a review of pre-reading vocabulary evidence suggests a different format, or if a recorded warm-up result is ever wanted (that would need a learner-tracking decision under [PED-005](PED-005-consultation-signals.md)). Evaluation pending.

## Decision history

- 2026-12-05: flip-card warm-up from the language plan, with Japanese plan readings (prompt 2026-12-05.1).
- 2026-12-05: removed the card's helper line (the caveat that words may not appear and that nothing is saved) and shortened the reveal prompt, at the learner's request; behavior unchanged.
- 2026-12-05: revealing is optional; swipe, arrow keys and chevron buttons move between cards, and the controls use the app's chevron and speaker icons, at the learner's request; behavior otherwise unchanged.
- 2026-12-05: at the learner's request, a chapter that becomes readable after its warm-up was shown is offered with a lasting toast instead of opening on its own (new stories and continued chapters; Rewrite unchanged); the checklist collapses to an expandable line while the warm-up shows; the cards show a stack edge and dots without a visible count; the reveal prompt shows until the first reveal.
