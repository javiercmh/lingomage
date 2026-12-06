# Reading time and text difficulty

Question: can a learner's own reading time per chapter, set against text length and lookups, indicate how difficult a text was for that learner? Supports data collection under [PED-005](../pedagogy/PED-005-consultation-signals.md); no learning behavior uses it yet.

Sources were found through the Consensus paper search on 2026-12-06. All DOIs and their titles were checked against doi.org metadata on that date. Only abstracts and excerpts seen in Consensus records were reviewed (secondary summary under the [evidence policy](README.md#evidence-record)), except `meloFernandezIshimaru2025MultimodalDifficulty`, which was read in full from the publisher PDF. Every finding below is provisional and none is adopted evidence for a learning rule.

## Reading time tracks difficulty for L2 readers

| Key | Design | Finding relevant to LingoMage | Limit |
| --- | --- | --- | --- |
| `crossleyYangMcNamara2014Simplified` | Self-paced reading, 48 L2 learners, authentic vs simplified texts | Beginner-level simplified texts were read faster (per length) and understood better than intermediate and authentic versions | The reading-time effect was not significant once proficiency, reading skill and background knowledge were controlled |
| `nahatameKimuraOgiso2026SubjectiveDifficulty` | Eye tracking, L2 English | Subjective difficulty and an LLM difficulty estimate were associated with total reading time; the clearest extra information came from each reader's deviation from the text average | 2026, not yet cited; English only |
| `zhangLu2024ComparativeJudgment` | 90 advanced Chinese learners of English, 180 texts, paired judgments | Linguistic features explained 54.6% of variance in which text learners judged they read faster | A judgment of speed, not measured time |
| `zhangGong2023ProcessingEffort` | Eye-tracking corpora (GECO, MECO), Dutch learners of English | Text features explained 11–37% of variance in processing effort, including reading rate | Corpus texts, advanced readers |
| `nahatame2023ProcessingEffort` | Eye-tracking corpus, L1 and L2 English | Lexical features dominated prediction of processing effort | English only |
| `grutekeKleinEtAl2026ReadabilityEyeTracking` | Eye-tracking benchmark, L1 and L2 adults | Readability formulas, NLP methods and LLMs predicted real-time reading ease worse than word properties used in psycholinguistics | English only |

## Detecting a reader's subjective difficulty

| Key | Design | Finding relevant to LingoMage | Limit |
| --- | --- | --- | --- |
| `meloFernandezIshimaru2025MultimodalDifficulty` | Full text. 30 L2 English readers (B1 to C2 by LexTALE), 30 Provo-corpus paragraphs of similar length and sentence length; objective difficulty = mean of z-scored word predictability and SUBTLEX/`wordfreq` Zipf frequency; 1–5 difficulty rating after each paragraph, grouped low/medium/high; eye tracker and wristband (EDA, temperature, heart); 53 features over 10 s sliding windows plus LexTALE and objective difficulty; SVM and random forest, leave-one-participant-out (LoPo) and leave-one-document-out (LoDo) | Best weighted F1 0.434 (LoPo) and 0.521 (LoDo), with all modalities; gaze-only 0.417 and 0.478; delay shifting did not help. Objective difficulty correlated positively with subjective difficulty for almost every participant and mattered most for unseen readers; proficiency mattered most for unseen texts; pupil size varied by reader; word skipping (omission rate) fell consistently as rated difficulty rose. Authors recommend calibrating each new user with a few rated texts | Ratings were 46.9% medium, 29.1% low, 24.0% high: always answering "medium" would score about 0.47 accuracy (weighted F1 about 0.30), so results beat that baseline on F1 but LoPo accuracy does not; physiology without proficiency and text difficulty was not tested; total reading time was not a separate feature (forward and backward reading durations per window come closest); lab sensors, short English paragraphs |

**Implications:**
- Subjective difficulty is detectable but only modestly. Generalising to a new reader is the hard part, and the authors' remedy, a few ratings per new user, is a per-learner calibration. Both favour per-learner baselines over shared thresholds.
- Text-level difficulty (frequency and predictability) carried across readers, and proficiency carried across texts. Here those roles fall to text features (frequency first) and the self-selected level.
- Rereading and skipping were informative eye measures. LingoMage's first-read versus reread split is a coarse, paragraph-level cousin of forward versus backward reading; skipping has no equivalent without gaze.
- LingoMage has none of the sensors, so accuracy from on-screen time and lookups should be expected to be lower, not similar. Any classifier should be compared against an always-majority baseline and reported with F1, as here.

**Implication:** reading time is a plausible sign of processing effort, and word-level difficulty is its main driver, which is also what lookups record.

## Why speed alone is not difficulty

| Key | Design | Finding | Limit |
| --- | --- | --- | --- |
| `kupermanEtAl2022MECO` | 543 L2 English readers, 12 first languages | L2 reading fluency and comprehension depend on different skills | Advanced readers |
| `kuperman2025LanguageDistance` | MECO, 18 first languages | Distance between first and second language affects fluency and eye movements but not comprehension | Advanced readers of English |
| `taguchiEtAl2024SilentRate` | Reanalysis of classroom data | Silent reading rate varies within a reading and with the reader's purpose; it is a process, not a stable result | Small, reanalysed data |
| `kramerMcLean2019CharacterRate` | 187 Japanese EFL students | Texts with more characters took longer at equal word counts | English graded texts |
| `arai2022PerceivedDifficulty` | 162 Japanese EFL students, 15 graded-reader texts | Perceived difficulty did not reproduce publishers' graded levels | Graded readers, not generated text |
| `elgortBeyersmann2024ReadingTimes` | Eye tracking with novel words | Longer reading times on unfamiliar words reflect different processes, not one kind of difficulty | Word level, lab |

**Implications:** compare a learner only with their own pace in the same language, never across languages or learners; count characters as well as words; treat a slow chapter as "more effort", not "not understood"; do not use the generated level as ground truth for difficulty.

## Toward generation

`sauberliEtAl2026GazeGuided` steered language-model output with a gaze-prediction model and made texts measurably easier or harder (reading times and perceived difficulty), with native and non-native readers. This is the far end of the idea: a learner's own reading signal informing generation. It is an extrapolation and needs its own review before any design.

## What LingoMage collects

From 2026-12-06 (development builds), per language in `data/learning-signals.json` ([format](../architecture/learner-tracking.md#lookup-history-and-probable-reading)):

- silent reading time per paragraph and chapter version, with its first-read part (before the paragraph is first marked probably read) kept apart from rereading;
- time while chapter audio plays, kept apart because the voice sets the pace;
- for Japanese, the parts of silent and first-read time read with furigana shown;
- lookups per paragraph and action;
- the first day each chapter version was read.

Text length in words and characters, the chapter's level and its generation settings are already in the saved story. Collection changes nothing the learner sees.

## Analysis script

`scripts/reading-analysis/analyze.mjs` (development only, not packaged) joins `stories.json` with `learning-signals.json` and writes CSV, one row per paragraph, chapter version or language (`--unit`). Text features are computed from the saved text at that moment by `scripts/reading-analysis/text-features.mjs`, never stored, so a feature can change and be recomputed:

- all languages: words, letters, sentences (`Intl.Segmenter`), words per sentence, letters per word;
- German, Spanish, Russian: syllables per word (Russian exact; Spanish and German rule-based) and the language's adapted Flesch score (see [Adapted Flesch formulas](#adapted-flesch-formulas)); analyses should use words per sentence and syllables per word, which the formulas only combine linearly;
- Japanese: morae from the stored kana readings, morae per word, kanji share, characters per sentence, comma-to-period ratio and run lengths per script (after Tateisi et al. 1988).

Rows also carry the level and framework, the first reading day, each time field, first-read words and characters per minute and lookups per action. Chapter and language rows pool first-read pace as a ratio of sums over paragraphs marked probably read. Word frequency is not computed yet; see [Word frequency lists](#word-frequency-lists).

## Adapted Flesch formulas

Checked on 2026-12-06. None of the three original publications was accessible (two are dissertations, one a 1959 journal issue), so each constant rests on secondary sources. The script records this as `status` on each formula.

| Language | Formula used (ASL words per sentence, ASW syllables per word) | Sources seen | Status |
|---|---|---|---|
| German | Amstad (1978): 180 − ASL − 58.5 × ASW | Sprachspiegel (2015), citing Amstad's Zurich dissertation, with ASL and ASW defined as above; German readability guides agree | Secondary, consistent |
| Spanish | Fernández Huerta, common form: 206.84 − 60 × ASW − 1.02 × ASL | `riosHernandez2009FernandezHuerta` and `law2011FernandezHuerta` both give the original as 206.84 − 0.60 P − 1.02 F, with P syllables and F **sentences** per 100 words | Disputed |
| Russian | Oborneva (2006): 206.835 − 1.3 × ASL − 60.1 × ASW | `kupriyanovEtAl2023ParametricTaxonomy`, citing Oborneva's autoreferat; one popular review gives 206.836 as the constant | Secondary, consistent |

The Spanish case matters. Taken as defined, the original per word is 206.84 − 60 × ASW − 102 / ASL, so longer sentences *raise* the score; Law argues the sentence term is inverted. The common form instead reads F as words per sentence. It equals the original only at 10 words per sentence and keeps longer sentences harder, but it is not what Fernández Huerta published. The script uses the common form and labels it as such. Szigriszt-Pazos (1993) and the INFLESZ scale (Barrio-Cantalejo et al. 2008) are the usual modern alternatives for Spanish and were not checked.

The Russian formula was calibrated on fiction, and Kupriyanov et al. note that it overrates the readability of other text types. One 2024 source attributes a different formula for academic texts to Oborneva (206.836 − 1.52 × ASL − 65.14 × ASW). That was not confirmed and is not used.

None of the three formulas was validated on graded learner texts or on L2 readers. In `meloFernandezIshimaru2025MultimodalDifficulty`, length and sentence length were held roughly constant on purpose, and word frequency plus predictability carried the objective difficulty. That paper is therefore evidence for frequency features, not for Flesch scores.

## Word frequency lists

Checked on 2026-12-06 for German, Spanish, Russian and Japanese, from each project's own licence text where it could be reached:

| List | Licence | Fit |
|---|---|---|
| `wordfreq` 3.1.1 (Speer), data files | CC BY-SA 4.0 for the data, Apache 2.0 for the code. It includes SUBTLEX-DE by Brysbaert's permission, on condition that the SUBTLEX authors are credited | All four languages. Usable, including commercially, with attribution; a redistributed derived list stays CC BY-SA. Frozen since 2024, with data from before 2022 |
| OpenSubtitles lists (Hermit Dave) | CC BY-SA 4.0 for the content | Subtitles only; usable on the same terms |
| DeReWo (IDS Mannheim) | CC BY-NC per secondary sources; the IDS forbids commercial use and passing it on without its documentation | German only; allowed for non-commercial use, but not needed while `wordfreq` covers German |
| SUBTLEX-DE, -UK, -US, direct | CC BY-NC-ND 3.0 | No derivatives, so no reduced lists; SUBTLEX-DE already reaches us through `wordfreq` |
| Leipzig Corpora Collection | Word lists are described as CC BY, but the site terms say CC BY-NC for its data | Allowed either way for non-commercial use; a fallback if `wordfreq` falls short |
| BCCWJ frequency list (NINJAL) | Terms not found | Not checked further |

LingoMage is non-commercial (decision of 2026-12-06), so non-commercial licences are acceptable. `wordfreq` is the choice while it is good enough, because one source covers all four languages.

`wordfreq`'s small lists hold every word above Zipf 3 (once per million words). The data is in buckets of 0.01 Zipf, so the Zipf value is 9 − (bucket index + 1) / 100.

| Language | Words | gzip | JSON |
|---|---|---|---|
| German | 39,277 | 186 KB | 489 KB |
| Spanish | 34,925 | 154 KB | 412 KB |
| Russian | 61,193 | 349 KB | 1.2 MB |
| Japanese | 30,215 | 141 KB | 352 KB |

The large lists are 1.2 to 4.5 MB gzip each.

A spot check with `Intl.Segmenter` matched every word in short German, Spanish and Russian sentences. Japanese is the catch: `wordfreq` split its Japanese text with MeCab and IPADIC, while `Intl.Segmenter` cuts verb forms into pieces (食べました → 食, べ, ま, した). Those pieces then match unrelated high-frequency entries. Japanese frequency would need lemma-level units or a kanji- and katakana-only measure, and that is a design question of its own.

## Open questions for analysis

- Does first-read words per minute, pooled over a learner's paragraphs in one language (a ratio of sums, which steadies as data accumulates), fall when lookups per 100 words rise?
- Does it change with the chapter's level, given that levels may not match perceived difficulty (`arai2022PerceivedDifficulty`)?
- Do characters per minute behave better than words per minute, especially for German and Japanese (`kramerMcLean2019CharacterRate`)?
- Does a learner's pace drift over weeks (`readStarted`), and does that track anything else we can see?
- Would an occasional one-tap difficulty rating after a chapter be a better reference than the level (`nahatameKimuraOgiso2026SubjectiveDifficulty`), as self-reported difficulty was the label in `meloFernandezIshimaru2025MultimodalDifficulty`? That is an interface change and needs its own decision.

All of the evidence above is English as a second language, mostly lab eye tracking with university students. LingoMage measures coarse on-screen time on phones in German, Japanese, Russian and Spanish. Any use beyond collection needs a PED, a full-text check of the sources it relies on, and the [evaluation plan](../evaluation/learning-evaluation-plan.md)'s rule that such signals are orientation, not measurement.
