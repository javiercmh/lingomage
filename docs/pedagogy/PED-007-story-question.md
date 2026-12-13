# PED-007: A question about the story after reading, and no learning goal

- Date: 2026-12-13
- Status: implemented
- Scope: all learners and target languages; Create, Continue, Rewrite and the reader
- Evidence basis: research on tasks around reading, abstracts only; the design itself is untested

## Decision and learner need

The learner was unhappy with the learning goal of [PED-004](PED-004-level-guided-generation.md): a blank field that asked them to know what to practise, and a label in the reader that asked nothing of them. Both are gone. Instead, every new chapter comes with one question about what happened.

- The question waits behind a button beside New chapter. Nothing opens on its own and a new chapter never depends on it.
- The learner answers aloud or in writing, with up to four words from the chapter as a help, and can then open the story's own sentences with those words to compare.
- Create, Continue and Rewrite ask only what the story should be. A learner who wants to practise something can still say so there, and the story then has to use it.
- A goal saved with an older chapter stays visible in its brief. Rewriting that chapter puts the goal into the request, where the learner can change it. New chapters do not inherit it.

Product assumptions:

- The question is in the explanation language, so that understanding it is never the difficulty.
- It comes after reading only. Showing it before was built and then dropped at the learner's request.
- The answer is neither corrected, saved nor sent to the AI, because feedback accuracy has not been reviewed and a wrong correction would do harm.
- Words come only from notes whose place in the finished chapter is known. A planned word the writer left out is not asked for.

## Evidence and limits

All abstract only; details in [tasks around reading](../research/instruction-feedback-listening-production.md#tasks-around-reading).

- For a task after reading: learners who did an output task with the new words learned more of them than learners who only read (`huangEtAl2012InvolvementLoad`, [DOI](https://doi.org/10.1111/j.1540-4781.2012.01394.x)), and word-focused activities helped also without a teacher (`kangEtAl2023WordFocused`, [DOI](https://doi.org/10.1177/13621688231206905)). Those tasks were set by researchers and targeted words; ours is a free answer that learners may skip.
- For dropping the goal: no study we found shows that displaying a goal helps by itself. Goal setting went together with achievement in a taught programme (`moellerEtAl2012GoalSetting`, [DOI](https://doi.org/10.1111/j.1540-4781.2011.01231.x)), which is a correlation, and raised engagement but not proficiency in `heLoewen2022GoalsFeedback` ([DOI](https://doi.org/10.1016/j.system.2021.102719)). The removal is the learner's choice, not a finding.
- No study tested model-written questions about AI-written stories.

Known limits: the question comes from the plan, so a story that departs from its plan may not answer it. The compared sentences hold the suggested words, not necessarily the answer.

## Implementation

- `question` in the language plan (`planInstructions` in `js/generation/prompts.js`); the writer and the simplifying editor are told to keep what answers it. `decodePlan` drops an unusable question and never fails the plan for it. No extra AI request.
- Reader: `js/reader/story-question.js`. Older and imported chapters have no question, so no button.
- Practice wishes in the idea or the request are not optional for the writer, unlike the plan's own focuses. In a live A2 test of a wish for the German Perfekt, the plan chose it and the story had no Perfekt, because beginner prompts treat every focus as optional.
- Layout rules: [`DESIGN.md`](../../DESIGN.md#reader). Tests: `tests/story-question.mjs`, `tests/chapter-brief.mjs`.

## Alternatives and revisit conditions

Also built or mocked up on 2026-12-13: suggested goals, the question shown before reading, and a focus kept over several stories. The learner preferred no goal and the question at the end.

Intended outcome: learners check what they understood and use some of the chapter's language themselves. Evaluate with comprehension and delayed use of noted words, with and without the question, and with how often it is opened.

Revisit if questions give the answer away or cannot be answered from the story, if the button is rarely used, or once feedback on learner writing has passed a qualified review.

## Decision history

- 2026-12-13: learning goal removed, question after every chapter, at the learner's request (prompt 2026-12-13.16).
