# PED-009: Optional revisit cards for looked-up words

- Date: 2026-12-23
- Status: implemented; learning benefit untested
- Scope: all learners and target languages; Profile → Worth another look
- Evidence basis: evidence-informed extrapolation; selection rules are product assumptions

## Decision and learner need

Looked-up words are a record of what was hard. The learner asked for a way to meet them again. When a language has eligible words, its cards are already open (learner decision, 2026-12-23): the word in the sentence it was looked up in, the learner recalls the meaning, a tap shows it with the headword (learner decision, 2026-12-28). After the reveal the learner can answer whether they remembered it (learner decision, 2026-12-23). It is optional and nothing is scored: the answer describes that one attempt, is used only to decide when the word returns, and is never shown as a word's state (`DESIGN.md` principle "Never label learning state").

- **Cards and the list are separate tabs**, because the list's meanings would give the answers away. The learner chooses the language (learner decision, 2026-12-28); until then the first one with eligible words shows.
- **The sentence is the one saved with the shown meaning**, never another one, which could show another sense. It is used only when the word's form can be marked in it; otherwise the card shows the word alone. A sentence can give the meaning away, so remembering it there is easier than remembering the word alone.
- **More after a round:** the next eligible words can follow at once, so the limit of five is the size of a round, not of a day. Going through the same cards again saves nothing, because their meanings were just on screen.
- **Japanese readings show on the answer side only** (learner decision, 2026-12-23): the reading in the context the shown meaning comes from, on the headword when it stood in that form, otherwise on the form it had; the readings of the whole sentence wait for the answer too. Russian stress does the same on the marked form (learner decision, 2026-12-28), when the chapter is still saved and its note has the stress of that form. The furigana setting applies. A lookup saved without a reading shows none until the word is looked up again.
- **Help after a miss** (learner decision, 2026-12-24): after “not remembered” the card stays, with the sentence the word was looked up in and a way to read on from there, and on request a longer explanation or three examples of the word there. It is offered, never required, and shows again whenever the learner pages back to that card in the same round (learner decision, 2026-12-24); the answer buttons return only through undo, an icon on an answered card that restores the word's saved run to what it was before the answer (learner decision, 2026-12-24). The sentence is shown because it needs no request and is the learner's own context; a word without a saved sentence (a warm-up card) has only the two requests. Both reuse the reader's help prompts (PED-002) and are saved with the word, asked again only when its meaning or the explanation language changed.
- **Eligible:** words and passages with a saved meaning, neither looked up nor revisited today, and not resting. At most five in a round, longest since revisited first, then in [PED-005](PED-005-consultation-signals.md) order.
- **Resting:** not remembered, or revealed without an answer, returns the next day. Remembered rests 7 days, doubling with each remembered answer in a row up to 56, counted from the last answer or the last time the word was read past, whichever is later (owner decision, 2026-12-24). A lookup ends the rest and the run of remembered answers.
- **A reveal stores its date, an answer also the run of remembered answers.** Neither is a lookup, so no counter rises and revisiting cannot keep a word on top. A remembered answer moves the word down in the [PED-005](PED-005-consultation-signals.md) order, and so in the list and the words sent to new stories, until it is looked up again (owner decision, 2026-12-24). Each answer is also saved, one per day, with the counters it was given on, when the word was last met and the earlier revisit date; undo removes it. A miss moves the word up in that order until it is remembered (owner decision, 2026-12-24). Listening stores nothing. A card passed without a reveal stays eligible.

## Evidence and limits

- Repeated encounters in reading support learning (`uchiharaEtAl2019Repetition`, [DOI](https://doi.org/10.1111/lang.12343)). No reviewed study postpones a review because a word was read past, and the encounter is inferred from time on screen, so a common word may rarely return as a card.

- Reprocessing looked-up words after reading improved retention (`petersEtAl2009InputPlus`, [DOI](https://doi.org/10.1111/j.1467-9922.2009.00502.x); `eckerthTavakoli2012Elaboration`, [DOI](https://doi.org/10.1177/1362168811431377)). Their tasks were richer than a flip card.
- Spaced practice has a medium-to-large effect overall (`kimWebb2022SpacedPractice`, [DOI](https://doi.org/10.1111/lang.12479); [spaced review](../research/spaced-review.md)). That review says no interval or daily dose should be taken from it; the gaps, their doubling and the limit of five are product assumptions.
- Self-rating after a reveal is not a test: learners can misjudge what they recalled. Its accuracy here was not reviewed.
- Retrieval during reading raised learning after one gloss (`barcroft2015RetrievalReading`, [DOI](https://doi.org/10.1111/flan.12139)), but was no better than inference in small laboratory studies (`vanDenBroekEtAl2022RetrievalContext`, [DOI](https://doi.org/10.1111/cogs.13135)).
- Explanations and examples are model-written and unchecked. Their benefit after a missed revisit is untested.
- Meanings are model-written and unchecked against a dictionary. Readings are the chapter's model-written furigana, unchecked.

## Implementation

- `revisitItems` and `revisit` in `js/tracking/consultation-signals.js` (optional item fields `revisited`, a local date, `knew`, the run of remembered answers, and `answers`).
- `cardSentence` in `js/screens/word-help.js` finds the sentence and the form to mark.
- Cards reuse the warm-up carousel (`js/generation/vocab-warmup.js`, [PED-006](PED-006-vocabulary-warm-up.md)); languages, tabs and rounds in `js/screens/stats-view.js`. The card itself makes no request.
- Help under a missed card: `js/screens/word-help.js`; saved in the item's optional `help`. No prompt change.
- Tests: `tests/profile-rhythm.mjs`, `tests/word-help.mjs`.

## Alternatives and revisit conditions

A fitted schedule was left out: it needs a recall history and a validated model. Anki's [FSRS](https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm) ships default parameters and could set due dates from the saved answers, but takes no account of words met while reading, and how its defaults suit these cards is untested; which FSRS version Anki currently ships was not confirmed (documentation checked 2026-12-24, source code not read). Revisit if self-ratings or the gaps prove misleading, or once a delayed comparison with re-reading exists ([evaluation gates](../evaluation/learning-evaluation-plan.md#evaluation-gates)). Evaluation pending.

## Decision history

- 2026-12-23: implemented.
- 2026-12-23: answer buttons added at the learner's request; remembered words rest longer.
- 2026-12-23: cards open by default instead of the list, and readings saved with lookups, at the learner's request.
- 2026-12-24: help added under a missed card (sentence, explanation, examples), at the learner's request.
- 2026-12-24: the sentence is shown as a piece of its story page, to make reading on from there the obvious step, at the learner's request.
- 2026-12-24: paging back to a missed card shows its help again instead of the pressed answer, which read as something to press once more.
- 2026-12-24: undo added on answered cards, at the learner's request.
- 2026-12-24: remembered answers lower the lookup order and answers are saved, at the owner's request.
- 2026-12-24: fixed: a remembered word revealed without an answer now returns the next day, as decided; the heading is now Worth another look.
- 2026-12-24: reading past a remembered word restarts its wait, at the owner's request.
- 2026-12-28: cards ask about the word in its sentence, the learner chooses the language, the list has its own tab, and more words can follow a round, at the learner's request.
