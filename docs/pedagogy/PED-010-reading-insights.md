# PED-010: Reading insights

- Date: 2026-12-28
- Status: implemented; effect on use or learning untested
- Scope: all learners and target languages; Profile → Reading insights
- Evidence basis: product requirement; form and cautions are evidence-informed extrapolation

## Decision and learner need

The learner asked for a detailed view of their reading that can be filtered, with figures per language and words met, and chose this design from three rendered options (2026-12-28).

- **Questions with answers.** Each figure answers a question a learner might ask, in a sentence, with the chart inside. The alternatives were totals first and vocabulary first.
- **No lists of single words** (learner decision, 2026-12-28): the questions about remembered words and words looked up on several days were removed. Looked-up words have their place in Worth another look ([PED-005](PED-005-consultation-signals.md), [PED-009](PED-009-revisit-cards.md)).
- **Questions ask how much, not whether it got better** (learner decision, 2026-12-28): the one about help presumes no progress.
- **Order** (learner decision, 2026-12-29): how much, what is new, how hard, how much help. The languages belong to the amount, as its division by reading time, not to a card of their own. The amount has the best support below; difficulty stands before help because harder stories raise lookups. The rest is design judgement: no study found compares such an order. It is the same for everyone, so that a question stays where it was.
- **No reading speed** (learner decision, 2026-12-29): it says little about learning (below) and depends on the text. It is still computed for analysis (`scripts/reading-analysis`).
- **What counts as a word is explained** once, below the cards. For Japanese it shows a sentence split as the figures are, because the pieces are shorter than words in a dictionary.
- **Not looking a word up is never shown as knowing it** ([PED-005](PED-005-consultation-signals.md)).
- **Only the learner's own past** is the reference: no other learners, no targets, no lost streaks. Rates are compared within one language only.
- **Only languages being learned** (learner decision, 2026-12-28), as in the revisit cards and the word list. Figures of a stopped language are hidden, not deleted, and return when it is added again. A closed note names the hidden languages, and only when there are any, since it would puzzle everyone else. Reading days stay independent of language ([PED-008](PED-008-weekly-reading-rhythm.md)).
- **The level of the stories, not of the learner** (learner decision, 2026-12-28): the average difficulty of what was read, between dotted lines for the levels ([how](../research/reading-time-difficulty.md#level-lines)). It replaces the share of each level's word list, which measured something close to it. The card says that it describes the stories. The lines come from published texts that people graded, never from the app's own stories (learner decision, 2026-12-28). An info button says so, and that stories can land below the level they were written for, because many of those texts are articles. It mostly follows the level the learner chooses for new stories, so it is no sign of progress.
- **Words carry no count.** Totals of words are shown; a single word never shows how often it was looked up.

## Evidence and limits

All read as abstracts only; details in [learner motivation](../research/learner-motivation.md#gamification-and-dashboards).

- Dashboards have not been shown to raise achievement (`kaliisaEtAl2024Dashboards`, [DOI](https://doi.org/10.1145/3636555.3636884)). This page claims no learning effect.
- In a randomized trial in an online course, a dashboard with actionable feedback raised the share who paid for certification, with mixed effects on engagement and none on grades (`borrellaPonceCueto2025Dashboard`, [DOI](https://doi.org/10.3390/app152111493)). Answers in words instead of bare charts extrapolate from this; a course is not a reading app.
- Words read correlated moderately with reading test scores, and gains in reading speed did not go with gains in scores (`junn2025ReadingSpeed`, [DOI](https://doi.org/10.64152/10125/67485)). So words read comes first and speed is not shown.
- Repeated encounters go with vocabulary learning (`uchiharaEtAl2019Repetition`, [DOI](https://doi.org/10.1111/lang.12343)), with wide variation. The groups once, 2 to 5 and 6 or more are for display, not thresholds.
- Reading time also reflects the text and the reader's purpose ([reading time](../research/reading-time-difficulty.md)).

## Implementation

`js/tracking/reading-insights.js` and `js/screens/insights-view.js`; counting rules in [learner tracking](../architecture/learner-tracking.md#reading-insights). No new tracking, AI request or prompt change. Tests: `tests/reading-insights.mjs`.

## Alternatives and revisit conditions

- Left out: vocabulary size or coverage, which reading and lookups cannot estimate; a forecast of level.
- Revisit if learners read the comparisons as judgement, or if deleted stories make the word counts misleading (counts would then have to be recorded).

## Decision history

- 2026-12-28: created; replaces the Stories card on Profile.
- 2026-12-28: shows only languages being learned, with a note naming hidden ones, at the learner's request.
- 2026-12-28: removed the questions about remembered and repeatedly looked-up words, reworded those about help and speed, and explained what counts as a word, at the learner's request.
- 2026-12-28: numbers stand on the bars instead of in a line above the chart, chosen by the learner from four rendered options. With many bars, a tap shows the number instead, and the explanation of a word stands once below the cards.
- 2026-12-28: speed corrected: it had been computed from a time that ends at 400 words per minute. Help and speed show a line per language that opens its chart, chosen by the learner from four rendered options.
- 2026-12-28: the level of the stories read replaces the words met by level, at the learner's request.
- 2026-12-29: new order, and reading speed removed, at the learner's request. The languages stay, last: the chart of the amount shows only their total.
