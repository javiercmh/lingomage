# PED-008: Weekly reading days and an optional goal in Profile

- Date: 2026-12-23
- Status: implemented
- Scope: all learners and target languages; Profile
- Evidence basis: product requirement, with evidence-informed extrapolation from other domains; no direct evaluation

## Decision and learner need

Profile showed time totals but nothing that encouraged the learner to return. The learner asked for progress to be motivating, chose this design from rendered options (2026-12-23), and keeps the totals below it.

- **Reading days of the last 7 days**, today included, with a bar per day. A reading day has at least one minute of reading time, all languages together.
- **After a break** of 7 days it shows no figure. It never shows a zero or a lost streak.
- **A run of consecutive days** is one quiet line, only while intact and from three days.
- **A reading goal** of one to seven days, off unless the learner sets it, counted over the same 7 days and shown as a bar with one part per day of the goal. The count can fall overnight as a day leaves them, so a reached goal can open again; nothing announces that, and goal history is not kept.
- **Reading reminders**, off unless the learner turns them on: a notification on the chosen weekdays at one time, until turned off. Two skips, both on at first: a reading day already today, and the reading goal met over the last 7 days. The text is the same every time and never mentions missed days or counts.
- **Stories** below the week: chapters generated, started (a paragraph probably read) and finished (reading time on every paragraph, and enough of it for the whole text; [evidence](../research/consultation-signals.md#inferring-reading)), over the last 7 or 30 days (30 first), the last 12 months or all time. Each is counted by its own day; before the first generated story there is no card, and an empty period shows no zeros. Counting rules: [learner tracking](../architecture/learner-tracking.md).

The figures are facts about use. They are never presented as learning or progress in the language.

## Evidence and limits

Full notes: [learner motivation review](../research/learner-motivation.md).

- Monitoring progress helped people reach goals in randomized studies, mostly outside language learning (`harkinEtAl2016Monitoring`, [DOI](https://doi.org/10.1037/bul0000025)), and goal setting had a small effect, stronger for difficult, public or group goals (`eptonEtAl2017GoalSetting`, [DOI](https://doi.org/10.1037/ccp0000260)). Ours is private.
- **Against an average effect:** offering an optional goal of days per week changed nothing across a large app population (`bowenBeam2026GoalMeditation`, [DOI](https://doi.org/10.2196/85801)), and other goal components had null or session-bound effects (`asbergEtAl2025GoalSetting`, `wongEtAl2021GoalPlanning`). The goal is offered for learners who want one, not because it is expected to raise use.
- Showing broken streaks lowered later engagement relative to intact ones (`silvermanBarasch2022Streaks`, [DOI](https://doi.org/10.1093/jcr/ucac029)); slack helped persistence after a miss (`sharifShu2019EmergencyReserves`, [DOI](https://doi.org/10.1016/j.obhdp.2019.01.004)). Counting days in a week is our extrapolation from these.
- Goals and dashboards have not been shown to raise test scores (`heLoewen2022GoalsFeedback`, `kaliisaEtAl2024Dashboards`).
- [PED-007](PED-007-story-question.md) removed a displayed reading goal at the learner's request. That goal was a purpose for one story; this one is a count of days the learner sets.

- **Reminders:** in a trial in an alcohol reduction app, a notification made opening the app within the hour more likely without changing how soon people disengaged (`bellEtAl2023Notifications`, [DOI](https://doi.org/10.2196/38342)); in a four-week habit study, reminders supported repetition and hindered automaticity (`stawarzEtAl2015Reminders`, [DOI](https://doi.org/10.1145/2702123.2702230)). Neither concerns reading or language learning, so reminders are offered for learners who want them.

## Implementation

- `weekSummary` in `js/tracking/usage-stats.js`; the card in `js/screens/stats-view.js`. No new tracking: it reads `data/usage.json`.
- Setting `weeklyReadingDays` ([data and storage](../architecture/data-and-storage.md)).
- Reminders: `js/tracking/reading-reminders.js`, setting `readingReminder`. The host schedules single notifications, and a met goal lapses as days leave the last 7, so LingoMage schedules each date for 8 weeks ahead and tops up while it runs; after 8 weeks closed they stop. Android delivery is approximate (host level 17): a reminder can arrive up to an hour late (longer under battery restrictions), and reading with LingoMage open before it arrives cancels it. Older hosts need exact-alarm access as well as notification permission. Tests in `tests/reading-reminders.mjs`.
- Rules in [`DESIGN.md`](../../DESIGN.md#profile); tests in `tests/profile-rhythm.mjs`. No prompt change.

## Alternatives and revisit conditions

Mockups compared daily minute bars, a reading-day calendar led by a streak, estimated words read and a weekly goal alone. Words read rests on inferred reading; the streak-led calendar shows broken runs.

Revisit if learners find the goal or the run stressful or ignore them, if reading days prove misleading (for example an idle open reader counting), or if a study of optional goals in language or reading apps changes the picture. Evaluation pending; the figures cannot evaluate themselves.

## Decision history

- 2026-12-23: implemented.
- 2026-12-24: the learner replaced the Monday-to-Sunday week with the last 7 days. Last week's figures after a break, the days left and the week's end went with it.
- 2026-12-24: from rendered options the learner chose a progress bar, a Reading goal row opening a sheet where tapping a bar sets the days, and no row for continuing the last story.
- 2026-12-24: added reading reminders, on set weekdays only; the learner dropped reminders that follow the goal, chose plain wording and both skips.
- 2026-12-24: added the story counts at the learner's request, with a period drop-down chosen from rendered options.
- 2026-12-24: at the learner's request, Finished needs reading time for the whole text instead of a marked last paragraph.
