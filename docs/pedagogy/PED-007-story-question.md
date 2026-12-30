# PED-007: Questions about the story after reading, with feedback on the answer, and no learning goal

- Date: 2026-12-13
- Status: implemented
- Scope: all learners and target languages; the reader; Create, Continue and Rewrite for the removed goal
- Evidence basis: research on tasks around reading and on corrective feedback, abstracts only; the design itself and the accuracy of AI feedback are untested

## Decision and learner need

The learner was unhappy with the learning goal of [PED-004](PED-004-level-guided-generation.md): a blank field that asked them to know what to practise, and a label in the reader that asked nothing of them. Both are gone. Instead, the learner can ask for questions about what happened in any chapter.

- A question is written only when the learner opens the card, from the finished chapter. The plan, the writer and the editor know nothing of it, so it cannot bend the story toward an answer.
- The learner can ask for as many questions as they like. Each is about another moment, and all stay with the chapter.
- The card waits behind a button beside New chapter. Nothing opens on its own and a new chapter never depends on it.
- The learner answers aloud or in writing. Help comes before the answer is checked, so that trying comes first: two to four words to use, each with its meaning on a tap, and a hint with the story's own sentences that answer the question, with a way to read them in place.
- Check ends the attempt. With a typed answer, the AI says whether it fits the story (fits, partly, or not what the story says), in a short remark in the explanation language, and points out at most two clear language mistakes, each quoting the learner's words with the fix and a short reason. The sample answer, which uses the words and can be listened to, shows with it. With nothing typed, for an answer said aloud, Check only shows the sample answer and sends nothing. Editing the answer marks the feedback as out of date and offers a new check.
- Create, Continue and Rewrite ask only what the story should be. A learner who wants to practise something can still say so there, and the story then has to use it.
- A goal saved with an older chapter stays visible in its brief. Rewriting that chapter puts the goal into the request, where the learner can change it. New chapters do not inherit it.

Product assumptions:

- The question is in the target language at the story's level, with a Listen button and an optional translation toggle in the explanation language so understanding the question never blocks answering.
- It comes after reading only. Showing it before was built and then dropped at the learner's request.
- Feedback on the learner's answer is the learner's own product decision (2026-12-16), taken before any review of its accuracy. Meaning is judged against the chapter, never against the sample's wording, so that an answer in other words still fits. Corrections are limited to two clear mistakes that matter for being understood, never style, and must quote the answer exactly; any other is dropped. An answer in another language is judged for meaning only, with a suggestion to answer in the target language.
- The answer is sent to the AI only when the learner taps Check, and neither it nor the feedback is saved: both stay in memory until the app closes.
- The words are those the sample answer uses, so they always fit the question. Noted words of the chapter are preferred, in the meaning noted there, and show that note's meaning instead of a new one. The learner meets one definition per word, and looking it up from either place counts for the same word.
- The sample answer is one possible answer that sticks to the story level's grammar and vocabulary, not a correction of the learner's.

## Evidence and limits

All abstract only; details in [tasks around reading](../research/instruction-feedback-listening-production.md#tasks-around-reading).

- For a task after reading: learners who did an output task with the new words learned more of them than learners who only read (`huangEtAl2012InvolvementLoad`, [DOI](https://doi.org/10.1111/j.1540-4781.2012.01394.x)), and word-focused activities helped also without a teacher (`kangEtAl2023WordFocused`, [DOI](https://doi.org/10.1177/13621688231206905)). Those tasks were set by researchers and targeted words; ours is a free answer that learners may skip.
- For feedback on the answer: corrective feedback had medium, durable effects in syntheses of human-delivered feedback (`li2010CorrectiveFeedback`, [DOI](https://doi.org/10.1111/j.1467-9922.2010.00561.x); `lysterSaito2010OralFeedback`, [DOI](https://doi.org/10.1017/S0272263109990520)). Neither establishes that automated written feedback from a model helps, or that it is accurate ([corrective feedback](../research/instruction-feedback-listening-production.md#corrective-feedback)).
- For dropping the goal: no study we found shows that displaying a goal helps by itself. Goal setting went together with achievement in a taught programme (`moellerEtAl2012GoalSetting`, [DOI](https://doi.org/10.1111/j.1540-4781.2011.01231.x)), which is a correlation, and raised engagement but not proficiency in `heLoewen2022GoalsFeedback` ([DOI](https://doi.org/10.1016/j.system.2021.102719)). The removal is the learner's choice, not a finding.
- No study tested model-written questions about AI-written stories.

Known limits: opening the card for the first time, and every check, needs an AI request and a short wait. Nothing checks that the verdict is right or that a correction is correct and at the story's level; corrections may miss mistakes or call correct regional usage wrong. Feedback accuracy per language has not been reviewed by qualified speakers. The model names the sentences that answer its question; nothing checks that they do, or that the sample answer is correct or at the story's level. Questions made with prompts 2026-12-13.16 and 2026-12-13.17 were saved without help; opening Hint or tapping Check writes and saves it.

## Implementation

- Request: `questionInstructions` in `js/generation/prompts.js`, sent by `js/reader/story-question.js` with the chapter's title, level, level guide, numbered sentences and noted words, and the questions already asked. The reply holds the target-language question, its translation in the explanation language, the few sentences that answer it, and the sample answer with its words; for Japanese also readings for both the question and the sample. It uses the model for light tasks. An unusable or repeated question, or one without a needed translation, an answering sentence or a sample that uses its words, is refused, and only the learner can retry.
- Check: `checkInstructions` in `js/generation/prompts.js`, one `check` request with the chapter's numbered sentences, level and level guide, the question, the numbers of its answering sentences, the sample and the learner's answer. `decodeCheck` refuses a reply without a known verdict or a remark and drops any correction that does not quote the answer or does not change it. The finished request is released as soon as the feedback is shown; there is nothing to save. A failed check is shown in the card and Check itself retries; nothing is resent automatically.
- Saved as `questions` on the chapter version ([data and storage](../architecture/data-and-storage.md)). It works for older and imported chapters too. A question that came with a plan (prompt 2026-12-13.16) stays the first one.
- Practice wishes in the idea or the request are not optional for the writer, unlike the plan's own focuses. In a live A2 test of a wish for the German Perfekt, the plan chose it and the story had no Perfekt, because beginner prompts treat every focus as optional.
- Layout rules: [`DESIGN.md`](../../DESIGN.md#reader). Tests: `tests/story-question.mjs`, `tests/chapter-brief.mjs`.

## Alternatives and revisit conditions

Also built or mocked up on 2026-12-13: suggested goals, the question shown before reading, and a focus kept over several stories. The learner preferred no goal and the question at the end.

Intended outcome: learners check what they understood and use some of the chapter's language themselves. Evaluate with comprehension and delayed use of noted words, with and without the question, and with how often it is opened and checked. Before any learning claim, qualified speakers of each target language review a sample of verdicts and corrections for accuracy.

Revisit if questions give the answer away or cannot be answered from the story, if the button is rarely used, or if a review finds verdicts or corrections wrong often enough to mislead; then drop corrections first and keep the verdict, or return to the sample answer alone.

## Decision history

- 2026-12-13: learning goal removed, question after every chapter, at the learner's request (prompt 2026-12-13.16).
- 2026-12-13: questions are written on request from the finished chapter, and there can be several (prompt 2026-12-13.17). The learner did not want a question to influence the story.
- 2026-12-13: words with meanings, a hint from the sentences that answer the question, and a sample answer replace the comparison with the story (prompt 2026-12-13.18).
- 2026-12-14: questions moved to the target language with a Listen button and a translation toggle, and both question and sample answer follow the level's grammar and vocabulary guide (prompt 2026-12-14.1).
- 2026-12-16: Check replaces the Sample answer row: AI feedback on a typed answer (verdict, remark, at most two corrections) with the sample answer, or the sample alone when nothing is typed. Reverses the earlier rule that the answer is never sent to the AI or corrected, at the learner's request; still never saved (prompt 2026-12-16.1).
- 2026-12-16: After 12 live checks (German, Spanish, Russian, Japanese; right, partly and wrong answers each, light model, low reasoning), the note praises only true details that help answer the question, an answer giving a different fact is wrong even when it names the right person or place, and the language suggestion applies only to answers in another language (prompt 2026-12-16.2).
- 2026-12-30: the line saying that feedback may be mistaken was removed from the card, at the owner's request: learners know that an AI app can make mistakes. The accuracy limits above still stand.
