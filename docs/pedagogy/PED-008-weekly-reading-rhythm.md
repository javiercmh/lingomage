# PED-008: Weekly reading days and an optional goal in Profile

- Date: 2026-12-23
- Status: implemented
- Scope: all learners and target languages; Profile
- Evidence basis: product requirement, with evidence-informed extrapolation from other domains; no direct evaluation

## Decision and learner need

Profile showed time totals but nothing that encouraged the learner to return. The learner asked for progress to be motivating, chose this design from rendered options (2026-12-23), and keeps the totals below it.

- **Reading days this week**, Monday to Sunday, with a bar per day. A reading day has at least one minute of reading time, all languages together.
- **After a break**, a week with no reading day yet shows last week's figures and the days left; after two weeks or more it shows no figure. It never shows a zero or a lost streak, and a week without reading shows no goal count.
- **A run of consecutive days** is one quiet line, only while intact and from three days.
- **A weekly goal** of one to seven days, off unless the learner sets it. The current week shows the count against it; a missed goal is never reported once the week is over, and goal history is not kept.
- **Continue reading** opens the story opened last. This is a design choice with no research claim.

The figures are facts about use. They are never presented as learning or progress in the language.

## Evidence and limits

Full notes: [learner motivation review](../research/learner-motivation.md).

- Monitoring progress helped people reach goals in randomized studies, mostly outside language learning (`harkinEtAl2016Monitoring`, [DOI](https://doi.org/10.1037/bul0000025)), and goal setting had a small effect, stronger for difficult, public or group goals (`eptonEtAl2017GoalSetting`, [DOI](https://doi.org/10.1037/ccp0000260)). Ours is private.
- **Against an average effect:** offering an optional goal of days per week changed nothing across a large app population (`bowenBeam2026GoalMeditation`, [DOI](https://doi.org/10.2196/85801)), and other goal components had null or session-bound effects (`asbergEtAl2025GoalSetting`, `wongEtAl2021GoalPlanning`). The goal is offered for learners who want one, not because it is expected to raise use.
- Showing broken streaks lowered later engagement relative to intact ones (`silvermanBarasch2022Streaks`, [DOI](https://doi.org/10.1093/jcr/ucac029)); slack helped persistence after a miss (`sharifShu2019EmergencyReserves`, [DOI](https://doi.org/10.1016/j.obhdp.2019.01.004)). Counting days in a week is our extrapolation from these.
- Goals and dashboards have not been shown to raise test scores (`heLoewen2022GoalsFeedback`, `kaliisaEtAl2024Dashboards`).
- [PED-007](PED-007-story-question.md) removed a displayed reading goal at the learner's request. That goal was a purpose for one story; this one is a count of days the learner sets.

## Implementation

- `weekSummary` in `js/tracking/usage-stats.js`; the card in `js/screens/stats-view.js`. No new tracking: it reads `data/usage.json`.
- Settings `weeklyReadingDays` and `lastReadStoryId` ([data and storage](../architecture/data-and-storage.md)).
- Rules in [`DESIGN.md`](../../DESIGN.md#profile); tests in `tests/profile-rhythm.mjs`. No prompt change.

## Alternatives and revisit conditions

Mockups compared daily minute bars, a reading-day calendar led by a streak, estimated words read and a weekly goal alone. Words read rests on inferred reading; the streak-led calendar shows broken runs.

Revisit if learners find the goal or the run stressful or ignore them, if reading days prove misleading (for example an idle open reader counting), or if a study of optional goals in language or reading apps changes the picture. Evaluation pending; the figures cannot evaluate themselves.

## Decision history

- 2026-12-23: implemented.
