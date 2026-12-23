# PED-005: Lookup history and probable-reading exposure

- Date: 2026-11-08
- Status: implemented (Level 1 lookup ranking and exposure; looked-up words in new stories); proposed (Level 2 LLM analysis)
- Scope: all target languages; reader help (word notes, Explain, follow-ups, examples, Translate, Listen) and reading time on chapters
- Evidence basis: evidence-informed extrapolation; weights and thresholds are product assumptions; no direct evaluation

## Decision and learner need

Learners need practice and level suggestions that reflect what *they* found hard. Until now LingoMage kept no record of this. The only learner choice was the self-selected reading level (PED-004).

The app now keeps a local **lookup history** and a **probable-reading record** for each language in `data/learning-signals.json`.

**What is recorded:**
- Each word note opened, Listen on a note, revealed or listened-to vocabulary warm-up card ([PED-006](PED-006-vocabulary-warm-up.md); once per card and generation run, recorded as a note without a context sentence), saved explanation, saved follow-up, generated example set, and opened device translation. Each word or passage is one item, keyed by its text (NFC, collapsed spaces, case-insensitive), with up to three recent context sentences. Glossary meanings are written per chapter, so they are not part of the identity; a selection of a noted word merges with the note.
- Every glossary meaning an item was looked up with, most recent first, each with its own lookup count, first and last date, and latest sentence. The profile shows only the latest. Keeping them all preserves the evidence needed to split homographs later (see Level 2).
- Paragraphs that stayed on screen long enough to read. Each one adds to the day's words read and to the "seen" count of the items already in the history that it contains.

**Level 1 (implemented)** ranks items with:

```text
weighted lookups × recency × repetition × exposure damping
```

The terms are:
- **Weights:** follow-up 3, explain 2, examples 2, translate 1.5, note 1, warm-up reveal 1 (learner decision, 2026-12-05), listen 0.5.
- **Recency:** the score halves every 14 days since the last lookup.
- **Repetition:** `1 + log2(distinct days looked up)`.
- **Exposure damping:** `1 / (1 + encounters since the last lookup / 4)`.

The profile shows the top 10 items per language with their lookup count. A row opens a read-only detail sheet with every meaning, its count and sentence, the days and last date looked up, and encounters since the last lookup ("seen N times since"). Viewing records nothing.

**Probable reading (implemented)** follows these rules:
- A paragraph counts once its on-screen time reaches its word count at 400 words per minute, and never less than 1.5 s.
- Time accrues only while the page is visible, at least half the paragraph (or half the viewport) is shown, and the learner interacted within the last 60 s or chapter audio is playing.
- Each paragraph counts at most once per chapter version and local day.
- Reading time per paragraph is recorded under the same conditions, with each second shared among the visible paragraphs by visible words and paused while a vocabulary note, dialog, reader menu or panel, or the Continue form covers the story; time while chapter audio plays is kept apart as audio time, and the silent time before a paragraph is first marked probably read is kept as first-read time; for Japanese, the parts read with furigana shown are kept too; story reading time is the sum of each. Lookups are also counted per chapter paragraph, and the first day each chapter version was read is kept. These are collected for later analysis of reading speed and difficulty ([reading time and difficulty](../research/reading-time-difficulty.md)); nothing uses them yet. It is a record only and changes no ranking, level or generation.

**Product assumptions:** the weights, the 14-day half-life, the damping constant, the 400 wpm ceiling, the idle limit, the visibility rule and the word-weighted time split are all unvalidated product choices.

The record means **"looked up" and "probably read"**. It never means *unknown*, *known* or *understood*. It does not change the self-selected level.

**Use in new stories (implemented 2026-12-19, extended to B2+ 2026-12-23, owner decision).** The word planner of any new story ([PED-004](PED-004-level-guided-generation.md): both draft-first and plan-first levels) receives the first 10 items of the same ranking for that language, each with its latest meaning:
- Words, phrases and sentences all count, cut at 200 characters. A phrase or sentence that fits is planned and used as it stands.
- The planner prefers those that belong in a story on the topic at that level, after explicit practice wishes and gaps, within the usual number of words, and may use none. They get no other privilege: in a draft-first story the language edit places every planned word only where the draft has room for it, and in a plan-first story the writer treats them as optional focuses; neither is told which ones were looked up.
- The words go to the AI service with the plan request. They are kept in the checkpoint, not on the saved story, and no other request holds them.
- An unreadable history means no such words; it never stops a story.
- Continue and Rewrite do not use them.
- Pilot of 2026-12-19 (gpt-6-luna, one draft each in German A2, Spanish B1 and Japanese N4; the same draft edited with three lists): words from a list close to the topic or of everyday words were planned five of five, unrelated ones never. The edit added no sentence for any of them. With the six lists that fitted, it put one or two planned words in place of the draft's wording four times, only changed kana to kanji once and changed nothing with them once; most planned words stayed out. The wording then also left the plan empty when nothing in the list fitted; the planner now chooses as if there were no list and lets fitting words take places (prompt 2026-12-19.6: 15 further plans, none empty and none with a word foreign to the topic).
- Basis: repeated encounters support learning (below), but whether this reuse helps has not been tested. Watch for the same words returning in every story: a warm-up reveal counts as a lookup and can keep a planned word near the top, while recency and encounters push it down.

**Level 2 (proposed, not built)** is a learner-initiated analysis:
- **Trigger:** an "Analyse my reading" action in the profile, after enough items. It sends one AI request with a task notification and never retries silently.
- **Input:** a bounded digest, never the whole file:
  - the top ~60 items by Level 1 score, each with at most two sentences and seen/looked-up counts
  - words read and lookups per 1,000 words
  - the self-selected level, the profile text and the previous analysis
- **Output, saved with provenance:**
  - for each item: a category (vocabulary, multiword expression, grammar, script/reading, other), its dictionary form and a short reason
  - for items whose stored meanings name different senses (homographs such as の as question marker and as possessive): the senses, each mapped to the stored meanings it covers. The list can then show one row per sense, and counts per sense come from the per-meaning counts. Per-chapter rewordings of one sense stay one sense. Exact string matching cannot tell rewordings from senses, which is why this is left to Level 2.
  - at most five focus areas
  - a non-binding comment on level
- **Limits:** it must never set the level, and it needs prompt-contract tests before release.
- **Later uses:** generation could reuse focus items so they come up again, and a practice mode could use retrieval and spacing (see [future directions](../product/future-directions.md)).

## Evidence and limits

Full notes are in the [consultation signals review](../research/consultation-signals.md).

- **Lookups are worth recording.**
  - Consulting meanings during reading supports L2 vocabulary learning (`zhangXuZhang2020DictionaryMeta`, [doi](https://doi.org/10.1093/ijl/ecaa010); `knight1994DictionaryReading`, [doi](https://doi.org/10.1111/j.1540-4781.1994.tb02043.x); `yanagisawaWebbUchihara2020Glossing`).
  - The studies are mostly short lab or classroom texts with EFL learners.
- **A lookup is a difficulty signal, not a knowledge test.**
  - Learners vary in how selectively they look things up. About a quarter of lookups in one study were not essential to the text (`prichard2008SelectiveDictionary`, [doi](https://doi.org/10.64152/10125/66820)).
  - A lookup can mislead when the wrong sense is chosen (`luppescuDay1993Dictionaries`, [doi](https://doi.org/10.1111/j.1467-1770.1992.tb00717.x)).
  - Word difficulty is idiosyncratic (`goodingTragut2022PersonalComplexity`, preprint, [doi](https://doi.org/10.48550/arxiv.2205.02564)).
  - Dictionary look-up is usable as a word-complexity signal (`strohmaierEtAl2025DLU`, [doi](https://doi.org/10.18653/v1/2025.conll-1.32)).
  - So the interface says "looked up". Not looking something up is never treated as knowing it.
- **Repetition and spacing.**
  - Encounter frequency predicts incidental learning (`uchiharaEtAl2019Repetition`). Form and meaning recognition grow over roughly 6–10 encounters (`pellicerSanchez2015Incidental`, [doi](https://doi.org/10.1017/s0272263115000224); `rott1999ExposureFrequency`, [doi](https://doi.org/10.1017/s0272263199004039)).
  - This motivates the repetition factor and the exposure damping. Our encounters are inferred, not observed.
- **Recency decay.**
  - Exponential forgetting models are standard in spaced-repetition systems (`settlesMeeder2016HLR`, [doi](https://doi.org/10.18653/v1/p16-1174); `tabibianEtAl2019Memorize`, [doi](https://doi.org/10.1073/pnas.1815156116)).
  - Our fixed half-life is not fitted to recall data, which we do not collect.
  - Simple learner models can predict future performance poorly (`schuetzeEtAl2025KnowledgeTracing`, [doi](https://doi.org/10.1007/s40593-025-00508-3)). The ranking is therefore a list ordering, not a memory prediction.
- **Reading-speed ceiling.**
  - Adult L1 silent reading averages about 238 wpm for non-fiction and 260 wpm for fiction, with most readers of fiction at 200–320 wpm. L2 readers are slower (`brysbaert2019ReadingRate`, [doi](https://doi.org/10.1016/j.jml.2019.104047)). Time on screen faster than 400 wpm is more likely scanning than reading.
  - Dwell and scroll are coarse proxies. Gaze and touch-kinematic signals predict comprehension and engagement better (`guoWang2018MobileReading`, [doi](https://doi.org/10.1145/3242969.3243011); `chenEtAl2023DeepSkimReading`, [doi](https://doi.org/10.1145/3544548.3581174)), but we deliberately do not collect them.
- **Practice later.**
  - Reprocessing looked-up words after reading ("input plus") improves retention (`petersEtAl2009InputPlus`, [doi](https://doi.org/10.1111/j.1467-9922.2009.00502.x); `eckerthTavakoli2012Elaboration`, [doi](https://doi.org/10.1177/1362168811431377)).
  - Cumulative, spaced retrieval with feedback is supported (`nakataEtAl2021CumulativeTests`, `kimWebb2022SpacedPractice`, `liEtAl2024RetrievalFeedbackL3`).
  - Optional recall cards for looked-up words are [PED-009](PED-009-revisit-cards.md); no schedule is fitted.
- **Grammar questions.**
  - Metalinguistic explanations during reading can aid incidental grammar learning (`ryuChoi2024Metalinguistic`, [doi](https://doi.org/10.1177/13621688241286668)). The role of conscious noticing is contested (`truscott1998Noticing`, [doi](https://doi.org/10.1191/026765898674803209)).
  - Classifying free selections as grammar is left to Level 2.
- **LLM analysis.**
  - LLM assessment can be consistent but varies by model and over time (`packEtAl2024LLMScoring`, [doi](https://doi.org/10.1016/j.caeai.2024.100234); `cainesEtAl2023LLMLanguageTeaching`, [doi](https://doi.org/10.48550/arxiv.2307.08393); `alghamdiAlghizzi2026LLMAssessment`).
  - Self-assessment remains the authoritative level choice (`liZhang2021SelfAssessment`).
- **Coverage.**
  - Comfortable reading is associated with about 95–98% known-word coverage (`lauferRavenhorstKalovski2010LexicalThreshold`, [doi](https://doi.org/10.64152/10125/66648); `hermanLeeser2022LexicalCoverage`). Lookups alone cannot estimate coverage.

## Implementation

- **Storage:**
  - `js/core/workspace-storage.js` defines `SIGNALS_PATH` and `validSignals`, and makes the store optional, like usage history.
  - An unreadable file never blocks stories, settings or generation, and is never overwritten.
  - Deleting stories or languages leaves it intact.
  - The repository seed is empty.
- **Tracking:**
  - `js/tracking/consultation-signals.js` holds recording, the two-minute dedupe, exposure counting, ranking and merge-on-repair.
  - `js/tracking/reading-exposure.js` holds paragraphs, `Intl.Segmenter` word counts and the dwell rules.
- **Hooks** (wired in `js/tracking/learner-tracking.js`, called from the reader modules in `js/reader/`):
  - word note open and Listen
  - Explain and follow-ups, recorded after the result is saved
  - examples
  - Translate, recorded after the translator opens
  - title selections are excluded
  - exposure starts with each rendered chapter
- **Interface:** "Most looked up" in the profile; see `DESIGN.md`.
- **Word planner:** `lookedUpWords` in `js/tracking/consultation-signals.js`, captured as `op.lookedUpWords` when a story starts; `planInstructions(…, {lookedUp: true})`.
- **Provenance:** prompt changes are listed in PED-004. Selected text is stored canonically, without furigana.
- **Tests:** `tests/consultation-signals.mjs` and `tests/reading-exposure.mjs`.

## Alternatives and revisit conditions

**Rejected:**
- Gaze, camera or sensor inference of unknown words: privacy, hardware and permission cost.
- A placement or vocabulary-size test: PED-001 and PED-004 keep self-selected levels.
- Storing every token read: there is no lemmatizer, and tokens add little before a vocabulary model exists.
- Automatic Level 2 runs: AI requests stay learner-initiated.

**Revisit when any of these happens:**
- Coverage or vocabulary-size estimates become a requirement. Then add a lemmatizer or frequency bands.
- Learner feedback shows the list misranks items.
- A practice mode needs recall outcomes, which would allow fitting the decay.
- Device checks show the 400 wpm or idle rules misclassify normal reading.

Evaluation is pending.

## Decision history

- 2026-11-08: Level 1 lookup ranking and probable-reading exposure implemented (app 1.3.0); Level 2 proposed.
- 2026-11-08: items keyed by text alone (meanings are written per chapter); every meaning kept per item to allow later homograph splitting; read-only detail sheet in Profile.
- 2026-12-05: vocabulary warm-up reveals (`warmup`, weight 1) and listens count as lookups ([PED-006](PED-006-vocabulary-warm-up.md)), at the learner's request.
- 2026-12-06: reading time per paragraph recorded, story reading time derived from it, at the learner's request; paused while a vocabulary note or other layer covers the story; chapter audio counts as activity and its time is kept apart from silent reading; first-read time is kept apart from rereading; lookups per paragraph and the first reading day are collected for later difficulty analysis; re-renders of the same version keep progress.
- 2026-12-19: the 10 most looked-up words reach the word planner of new stories at A1–B1 and N5–N3, at the owner's request; until then lookups changed no generation.
- 2026-12-19: looked-up phrases and sentences count too, at the owner's request (prompt 2026-12-19.7); the first version sent only words and short expressions. A whole sentence may be used as it stands when it fits (prompt 2026-12-19.8). Untested with a live model.
- 2026-12-23: looked-up words now reach the planner of plan-first new stories (B2, C1, C2, N2, N1) too, at the owner's request (prompt 2026-12-23.1). Untested with a live model.
