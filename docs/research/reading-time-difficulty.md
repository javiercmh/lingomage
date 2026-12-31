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
- Subjective difficulty is detectable but only modestly. Generalizing to a new reader is the hard part, and the authors' remedy, a few ratings per new user, is a per-learner calibration. Both favor per-learner baselines over shared thresholds.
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

## Which measures predict comprehension scores

Added 2026-12-29 from a Consensus review of 2026-11-27. Its claims were checked against the original abstracts; figures marked * were seen only as excerpts in Consensus. All studies are in English.

| Key | Design | Finding | Limit |
| --- | --- | --- | --- |
| `rafatbakhshAhmadi2023TestDifficulty` ([DOI](https://doi.org/10.1186/s40862-023-00214-4)) | 17,900 test takers, 63 passages of an Iranian university entrance exam, 16 text indices | Only content word overlap and Flesch Reading Ease correlated with observed difficulty; each explained about a tenth of the variance (11.8% and 10.2%*) | Academic texts, advanced learners |
| `ahmedEtAl2025TextAudio` ([DOI](https://doi.org/10.2196/69772)) | 487 participants read or heard a health text, then answered questions and recalled it | Readability formulas followed perceived difficulty, not comprehension scores (Flesch −0.29 and −0.03*). More frequent content words went with better recall | Not a study of language learners; questions written by a model |
| `kuleszEtAl2016ReaderText` ([DOI](https://doi.org/10.1037/edu0000126)) | 1,190 middle and high school students, standardized reading test | Vocabulary and background knowledge mattered most among reader traits, genre among passage features | School students, not L2 |
| `crossleyEtAl2017AdultReadability` ([DOI](https://doi.org/10.1080/0163853x.2017.1296264)) | Adult readers' judgments of comprehension, processing and familiarity | Models with many language features predicted them better than traditional formulas | Judgments, not scores |

**Implications:**
- No single text measure predicts well how much a reader understands; the reader's vocabulary and knowledge count too. `overallDifficulty` orders texts and must not be read as expected comprehension.
- How hard a text feels and how well it is understood are different outcomes. A difficulty rating and answers to questions would each need their own check.
- Frequency remains a reasonable main feature. This gives no reason to bring back a [Flesch score](#adapted-flesch-formulas).
- The review found no direct comparison of mean word frequency or a language model's surprisal with Flesch on comprehension scores.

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

`scripts/reading-analysis/analyze.mjs` (development only, not packaged) joins `stories.json` with `learning-signals.json` and writes CSV, one row per paragraph, chapter version or language (`--unit`). Text features are computed from the saved text at that moment by the app's own modules, `js/analysis/text-features.js` and `js/analysis/word-frequency.js`, so the app could compute the same measures on the device. They are never stored, so a feature can change and be recomputed:

- all languages: words, letters, sentences (`Intl.Segmenter`), words per sentence, letters per word, and word frequency: tokens scored, mean Zipf, `windowZipf`, `windowContentZipf` and `overallDifficulty` (see [Which measures follow the level](#which-measures-follow-the-level)), share of tokens below Zipf 4 and share not in the list (see [Word frequency lists](#word-frequency-lists));
- German, Spanish, Russian: syllables per word (Russian exact; Spanish and German rule-based). No adapted Flesch score is computed (see [Adapted Flesch formulas](#adapted-flesch-formulas));
- Japanese: words in the frequency list's own units (see [Japanese words](#japanese-words)), morae from the stored kana readings, morae per word, kanji share, characters per sentence, comma-to-period ratio and run lengths per script (after Tateisi et al. 1988).

Rows also carry the level and framework, the first reading day, each time field, silent words and characters per minute and lookups per action. Speed uses the silent time of paragraphs read on a single day without chapter audio; chapter and language rows pool it as a ratio of sums. The first-read time is no measure of speed, because it ends when a paragraph counts as read, at 400 wpm; speeds computed from it before 2026-12-28 are invalid. Word frequency uses `data/word-frequency/<language>.txt`, or `--frequency <dir>`; a regional code such as `es-CL` uses its base language's list, and a language without a list gets empty frequency columns. `windowZipf` is empty for texts under 80 words, so use it on chapters rather than paragraphs.

## Adapted Flesch formulas

Checked on 2026-12-06, then dropped from the analysis the same day. Each score only weights words per sentence and syllables per word with constants fitted on other readers, so an analysis fits its own weights on those two parts, next to word frequency. The check is kept for reference. None of the three original publications was accessible (two are dissertations, one a 1959 journal issue), so each constant rests on secondary sources.

| Language | Formula used (ASL words per sentence, ASW syllables per word) | Sources seen | Status |
|---|---|---|---|
| German | Amstad (1978): 180 − ASL − 58.5 × ASW | Sprachspiegel (2015), citing Amstad's Zurich dissertation, with ASL and ASW defined as above; German readability guides agree | Secondary, consistent |
| Spanish | Fernández Huerta, common form: 206.84 − 60 × ASW − 1.02 × ASL | `riosHernandez2009FernandezHuerta` and `law2011FernandezHuerta` both give the original as 206.84 − 0.60 P − 1.02 F, with P syllables and F **sentences** per 100 words | Disputed |
| Russian | Oborneva (2006): 206.835 − 1.3 × ASL − 60.1 × ASW | `kupriyanovEtAl2023ParametricTaxonomy`, citing Oborneva's autoreferat; one popular review gives 206.836 as the constant | Secondary, consistent |

The Spanish case matters. Taken as defined, the original per word is 206.84 − 60 × ASW − 102 / ASL, so longer sentences *raise* the score; Law argues the sentence term is inverted. The common form instead reads F as words per sentence. It equals the original only at 10 words per sentence and keeps longer sentences harder, but it is not what Fernández Huerta published. Szigriszt-Pazos (1993) and the INFLESZ scale (Barrio-Cantalejo et al. 2008) are the usual modern alternatives for Spanish and were not checked.

The Russian formula was calibrated on fiction, and Kupriyanov et al. note that it overrates the readability of other text types. One 2024 source attributes a different formula for academic texts to Oborneva (206.836 − 1.52 × ASL − 65.14 × ASW). That was not confirmed and is not used.

None of the three formulas was validated on graded learner texts or on L2 readers. In `meloFernandezIshimaru2025MultimodalDifficulty`, length and sentence length were held roughly constant on purpose, and word frequency plus predictability carried the objective difficulty. That paper is therefore evidence for frequency features, not for Flesch scores.

## Word frequency lists

Checked on 2026-12-06 for German, Spanish, Russian and Japanese, from each project's own license text where it could be reached:

| List | License | Fit |
|---|---|---|
| `wordfreq` 3.1.1 (Speer), data files | CC BY-SA 4.0 for the data, Apache 2.0 for the code. It includes SUBTLEX-DE by Brysbaert's permission, on condition that the SUBTLEX authors are credited | All four languages. Usable, including commercially, with attribution; a redistributed derived list stays CC BY-SA. Frozen since 2024, with data from before 2022 |
| OpenSubtitles lists (Hermit Dave) | CC BY-SA 4.0 for the content | Subtitles only; usable on the same terms |
| DeReWo (IDS Mannheim) | CC BY-NC per secondary sources; the IDS forbids commercial use and passing it on without its documentation | German only; allowed for non-commercial use, but not needed while `wordfreq` covers German |
| SUBTLEX-DE, -UK, -US, direct | CC BY-NC-ND 3.0 | No derivatives, so no reduced lists; SUBTLEX-DE already reaches us through `wordfreq` |
| Leipzig Corpora Collection | Word lists are described as CC BY, but the site terms say CC BY-NC for its data | Allowed either way for non-commercial use; a fallback if `wordfreq` falls short |
| BCCWJ frequency list (NINJAL) | Terms not found | Not checked further |

LingoMage is non-commercial (decision of 2026-12-06), so non-commercial licenses are acceptable. `wordfreq` is the choice while it is good enough, because one source covers all four languages.

`wordfreq`'s small lists hold every word above Zipf 3 (once per million words). The data is in buckets of 0.01 Zipf; bucket i (counted from 0) is −i centibels, so the Zipf value is 9 − i / 100 (`wordfreq`'s `cB_to_zipf`). `scripts/word-frequency/build.py` writes each list to `data/word-frequency/<language>.txt`, one bucket per line. They are packaged with the app since the [level check](level-indicators.md) uses them (2026-12-12).

| Language | Words | gzip | JSON |
|---|---|---|---|
| German | 39,277 | 186 KB | 489 KB |
| Spanish | 34,925 | 154 KB | 412 KB |
| Russian | 61,193 | 349 KB | 1.2 MB |
| Japanese | 30,215 | 141 KB | 352 KB |

The large lists are 1.2 to 4.5 MB gzip each.

A spot check with `Intl.Segmenter` matched every word in short German, Spanish and Russian sentences. Japanese is the catch: `wordfreq` split its Japanese text with MeCab and IPADIC, while `Intl.Segmenter` cuts verb forms into pieces (食べました → 食, べ, ま, した). Those pieces then match unrelated high-frequency entries.

## Japanese words

Words are taken from the frequency list itself (`speer2022Wordfreq`): `segmentJapanese` picks the most probable split, where each listed word costs its −log frequency (9 − Zipf). That yields the list's own MeCab/IPADIC-style units with no dictionary or library: 食べました → 食べ まし た, 勉強していた → 勉強 し て い た. Text the list does not cover becomes one token per run of kana, katakana or Latin letters (so an unlisted name such as ハナコ stays one word), or one token per kanji, and counts as unlisted. When a list is available, Japanese `words`, words per sentence and morae per word use these units, so they are comparable with the frequency measures. They are still not comparable with German, Spanish or Russian word counts: short units make Japanese "words" short. Compare Japanese with itself, or across languages in characters and morae.

Limits: the split is a unigram model, so it ignores context; on the six Japanese stories of the frozen corpus it finds 99% of MeCab/IPADIC's word boundaries and 98% of its own boundaries match, but the hiragana cost was set on those stories; single kanji fall back to listed entries, so `unlistedShare` is close to 0 in Japanese and says little; and the small list stops at Zipf 3, so rarer words are unlisted rather than ranked.

## Which measures follow the level

Checked on 2026-12-06 with 93 generated stories (German, Spanish, Russian A1/B1/C1; Japanese N5/N3/N1; two topics) from the [generation tests](../evaluation/generation-tests/method.md#evidence-and-archived-raw-runs), whose raw runs are in Git history. For every pair of stories from the same run and language at different levels: did the measure rate the higher level as harder? Chance is half. The new measure was chosen on 24 of the stories, so the other 69 are the fairer test.

| Measure | All 93 | Other 69 |
|---|---|---|
| `windowZipf` | 134 of 139 | 87 of 91 |
| Syllables per word (not Japanese) | 97 of 103 | 61 of 67 |
| Words per sentence | 128 of 139 | 81 of 91 |
| `rareShare` | 102 of 139 | 66 of 91 |
| `meanZipf` | 97 of 139 | 64 of 91 |

`windowZipf` is the mean Zipf of the different words in each 80-word stretch, averaged over all stretches; lower is harder. `meanZipf` and `rareShare` count every repetition, so an easy story that repeats a few topic words or names looks rare. A story of 40 to 79 words is scored as one stretch, and a shorter one gets no score.

### The two scores

Decision of 2026-12-06: use `windowContentZipf` for vocabulary and `overallDifficulty` for a summary. About 40 measures were compared on the 93 older stories and 80 [benchmark](../evaluation/generation-tests/story-benchmark/README.md) stories (40 each from GPT-6.2 Sol and GPT-6 Luna; same topic only). Pairs where the higher level measures as harder:

| Measure | 93 older | 80 benchmark | B2/N2 to C1/N1 only |
|---|---|---|---|
| `windowZipf` | 134 of 139 | 136 of 160 | 9 of 16 |
| `windowContentZipf`: without words at Zipf 6 or above | 132 of 139 | 145 of 160 | 12 of 16 |
| Rarest half of each stretch | 134 of 139 | 143 of 160 | 12 of 16 |
| Words per sentence | 128 of 139 | 138 of 160 | 8 of 16 |
| `windowContentZipf` and words per sentence, standardized per language | 137 of 139 | 150 of 160 | 12 of 16 |

Very common words fill much of any text and hide differences. `overallDifficulty` is the mean of the two standardized parts, with frozen norms from the benchmark stories: 0 is an average benchmark story of that language. Its weights are equal by assumption, and it is comparable within a language only.

Eighty words is a compromise: shorter stretches are noisier (20 words: 127 of 160), longer ones slightly better (150 words: 144) but beginner stories become too short. The whole text does best (157) only because longer texts contain more different words: random words drawn from all the German stories score 5.34 at 160 words and 5.13 at 500, against 5.39 and 5.44 with 80-word stretches.

One story is a noisy sample: the same prompt gave C1/N1 stories whose `windowContentZipf` varied with a standard deviation of about 0.11, more than the usual step between levels (about 0.09). Idioms made of common words count as easy, because words are scored one at a time.

### Level lines

Reading insights draws dotted lines at the median difficulty of texts that people gave each level (`LEVEL_LINES`), computed on 2026-12-30 with `scripts/evaluation/level-scores.mjs` from the texts behind the [level ranges](level-indicators.md#ranges): 593 German, 694 English, 1,199 Spanish, 531 French, 145 Japanese and 1,627 Russian. The app's own stories never define a level. The sources of a level are [balanced](#source-weights).

- **Narration only.** `narrationDifficulty` is `overallDifficulty` with the length of narrated sentences, as in the level check. Speech is short at every level and fills more of a story than of an article. Vocabulary counts all words. Without this step the app's GPT-6.2 Sol stories lay further below the graded texts (German B2: 0.92 against 3.38; now 1.47 against 3.16).
- **One line per level**, where its texts lie, however close to the next (owner decision, 2026-12-29). Two share a line only where the texts put them in the wrong order: N2 and N1 in Japanese. The order of the levels is known, so such a reversal is chance or a difference between sources. Japanese C2 has no published texts and uses the line of N2 and N1.
- **French A1 and A2 no longer share one.** They did until [44 texts](level-indicators.md#picked-texts) were added: the middle A2 text now scores 0.81 higher (95% bootstrap interval, drawing whole exam papers: 0.36 to 1.31), and a random A2 text is harder than a random A1 text 69% of the time. The Kwiziq texts alone still show the reverse.
- **Spanish B2 and C1 have separate lines since the sources are balanced.** Counting every text once, C1 scored 0.05 lower than B2, because more than half of the B2 texts are long Cervantes exam passages and many Cervantes C1 texts are short abstracts and notices. Balanced, C1 lies 0.19 higher (−0.27 to 0.59; above B2 in 80% of draws). The step is not certain, and [the usual form of the method](#source-weights) does not show it. The [exercise types](#spanish-b2-c1) explain part of it.
- <a id="c1-and-c2"></a>**C1 and C2 differ, though not equally clearly.** Until then they shared a line in every language, as did neighbors closer than 0.3. How much higher the middle C2 text scores (95% bootstrap interval), and how often a random C2 text is harder than a random C1 text: French 1.39 (0.42 to 1.82), 77%; Spanish 0.79 (0.33 to 1.42), 65%; English 0.94 (0.23 to 1.46), 66%; German 0.55 (0.24 to 0.99), 61%; Russian 0.68 (0.00 to 1.27), 58%. The intervals use the balanced sources, the percentages count every text once. In Russian the step is the least certain. Part of the others may come from the sources: among exam texts alone the French step is 0.96 (0.12 to 1.73) and the Spanish one 0.32, which may be chance. B2 and C1 lie no further apart: 0.28 in German, 0.52 in English, 0.21 in French, 0.19 in Spanish and 0.11 in Russian.
- **The literature gives no reason to merge.** A search in OpenAlex and Consensus on 2026-12-29 (scoped, not systematic) found no study that recommends merging particular neighboring levels. Studies report that neighbors blur and still keep six. With 1,181 English texts, `zhangLu2025LinguisticComplexity` ([DOI](https://doi.org/10.1017/s0272263125101125), read in parts) placed 60% to 63% of texts at their exact level and 83% in the right one of three broad bands; 26 of 56 C1 texts were taken for B2, so B2 and C1 blur as well. In `uchidaEtAl2024SentenceProfile` sentence length separates neither B2 from C1 nor C1 from C2.
- **How well it separates.** Half of the texts set the lines and three of the others were judged: their mean lands nearest to its own line in 80% (Japanese), 53% (English and German), 52% (Russian), 48% (Spanish) and 46% (French) of draws, and within one line in 80% (Spanish) to 99% (Japanese). More lines make the nearest one harder to hit: Spanish had 54% while B2 and C1 shared a line, Russian 76% with one line from B2 to C2, and French 57% with one for A1 and A2. A single story therefore says little about which of two close levels it belongs to.
- **Stories still land lower.** Most of the texts are articles and exam passages. By the median, Sol stories land on their own line up to B1 in German and Russian, and Japanese ones do at every level. German B2 lands on B1, C1 and C2 on B2. English stories land one line low from A2 to C1 and two at C2; Spanish ones land one line low from A2 to B2, two at C1 and three at C2. In Russian B2 lands on B1 and C2 on C1. Published graded stories do so too: German B1 novels in simple language land on A2. The card therefore says that a story can land below its level. [Separate lines for stories](#stories-and-articles) were tried and not adopted. Up to B1 the gap comes mostly from the yardstick: published stories score lower than [articles of the same level](#stories-and-articles) as well, as one study of English school texts also found (`sheehanEtAl2013TwoStage`, [see the evidence on kinds of text](#spanish-b2-c1)).
- **French stories, and a newer prompt.** French stories rise less than others, with GPT-6 Luna (41 stories) and with GPT-6.2 Sol. Twelve Sol stories of 2026-12-29 (prompt 2026-12-26.5, `-rain` and `-school`, two per level) scored A1 -0.90, A2 -0.17, B1 0.92, B2 0.68, C1 1.21 and C2 1.30, while the DELF and DALF passages rise at every level. The prompt seems to be part of it: on the same two topics, Spanish Sol stories fell from 1.33 (prompt 2026-12-15.3) to 1.05 at B2 and from 2.80 to 1.81 at C1, both C1 stories lower than before; B1 did not fall (0.77 and 0.94). Two stories per level cannot settle it. With a trial line for B2 and C1, “Make the language richer at this level, not the plot more tangled”, close to a rule dropped in prompt 2026-12-16.7, all four C1 stories of the same cases scored higher (French 1.21 to 1.83, Spanish 1.81 to 2.06), but B2 showed no clear change (0.68 to 0.46, 1.05 to 1.42). The benchmark stories placed on the lines above are from prompts up to 2026-12-17.5, so current stories may land lower. The score also sees neither grammar nor idioms made of common words: a French B2 story with past conditionals and subjunctives scored below a B1 one.

<a id="spanish-b2-c1"></a>
### Spanish B2 and C1

Checked on 2026-12-30: do other studies find that Spanish B2 and C1 texts converge, and does the kind of exercise explain it? The search in OpenAlex and Consensus was scoped, not systematic.

- **Reported, but for our own texts.** `penasEtAl2026SpanishExams` ([DOI](https://doi.org/10.3390/info17020159), text and tables on complexity read) describes the Cervantes exams used here, so it does not confirm our result independently. Several measures show "similar values for B2 to C2 levels" in the multiple-choice texts. In the matching and gap-fill exercises C1 is harder on average.
- **Other Spanish evidence is thin.** `lopezSolaEtAl2025LibraryOfBabel` (abstract) finds uneven progress across levels in 50 graded readers and does not name B2 or C1. `jimenezPerezEtAl2024Lecole` ([DOI](https://doi.org/10.18355/xl.2024.17.01.12)) reports formulas that match the exam level of 79% to 82% of B2 and 77% to 88% of C1 texts, without the number of texts or which levels were confused. We found no study that compares the two levels across independent publishers.

Our score (`narrationDifficulty`) by type of Cervantes exercise. The first two rows are the texts behind the lines, the last is not used for them:

| Exercise | B2 median (texts) | C1 median (texts) | C1 − B2 (95% bootstrap interval) |
|---|---|---|---|
| Multiple choice | 4.51 (185) | 4.56 (14) | 0.05 (−1.20 to 0.78) |
| Matching, 80 words or more | 2.79 (40) | 3.91 (41) | 1.12 (0.38 to 1.78) |
| Both together | 4.17 (225) | 4.04 (55) | −0.13 (−0.67 to 0.50) |
| Gap-fill, gaps left out, no copies | 3.77 (4) | 4.15 (7) | 0.38 (−0.21 to 1.82) |

The intervals of the first two rows draw whole exam papers, the others single texts.

- **The mix of exercises hides a step.** Multiple-choice texts score higher than matching texts and are 82% of the B2 texts but 25% of those at C1. With both types counted equally, C1 lies about 0.6 above B2 (−0.13 to 1.07). In multiple choice alone the levels do converge, on few C1 texts from seven papers.
- **Gap-fill texts cannot settle it.** Six of the ten B2 texts also appear in B1 exams of the same data, in the same or nearly the same words, so the published B2 averages for this type partly describe B1 texts. Without them, four B2 texts remain. The data has no answer key, so the removed sentences cannot be put back; with all offered sentences added, wrong ones included, the difference is 1.47 (0.24 to 2.26).
- **The lines stay as they are.** The gap-fill texts are not added: they would move B2 and C1 by less than 0.02. Texts that occur at two levels were already left out everywhere (`withoutCopies`). Balancing the exercise types as well was tried and not adopted, see below.

**Balancing the exercise types** (tried on 2026-12-31). Only B2, C1 and C2 have matching texts of 80 words or more; the Cervantes texts at A1 to B1 are all multiple choice. The sources are balanced as [below](#source-weights) in every row:

| Weights within the Cervantes texts | B1 | B2 | C1 | C2 | C1 − B2 (95% bootstrap interval) | C1 above B2 |
|---|---|---|---|---|---|---|
| By number of texts (in use) | 2.51 | 3.38 | 3.57 | 4.36 | 0.19 (−0.24 to 0.57) | 78% of draws |
| Both types equal | 2.51 | 3.18 | 3.61 | 4.04 | 0.43 (0.00 to 0.75) | 97% |
| Each type as its own source | 2.51 | 3.28 | 3.67 | 4.24 | 0.39 (0.00 to 0.75) | 97% |
| The same mix at every level (82% multiple choice) | 2.51 | 3.39 | 3.63 | 4.47 | 0.24 (−0.24 to 0.64) | 78% |

- **Not adopted.** Equal types lower B2 and C2 against B1 for a reason that has nothing to do with level, since B1 has no matching texts. The same mix at every level avoids most of that and changes little. Every version leans more on 14 C1 multiple-choice texts from seven papers.
- **The order of B2 and C1 depends less on the method than before.** In the [usual form](#source-weights) C1 lay 0.05 below B2; with the types balanced it lies level with it (same mix) or 0.12 to 0.18 above.

**Evidence for balancing kinds of text** (scoped search in OpenAlex and Consensus, 2026-12-31):

- **The problem is well supported.** `sheehanEtAl2013TwoStage` ([paper](https://aclanthology.org/W13-1506/), read in full) compared 934 English passages from school reading tests. At the same average word frequency, literary passages belonged to a higher grade than informational ones, so formulas made of word difficulty and sentence length, as ours is, rate informational texts too hard and literary ones too easy. In Italian, `dellOrlettaEtAl2012Genre` ([paper](https://aclanthology.org/W12-5812/), read in full) told easy from difficult texts in 80% of cases with one model per genre and in 57% to 68% with one for all. In 43 English textbooks the kind of text explained far more of the style than the level did (`leFoll2021TextbookRegister`).
- **The remedy is only indirectly supported.** Both studies model each genre separately; neither reweights texts. Giving groups a fixed share is post-stratification, standard in surveys (`little1993PostStratification`, [DOI](https://doi.org/10.1080/01621459.1993.10476368), abstract). It needs known target shares, which we lack, and small groups make it unstable, for which the paper gives rules for merging them.
- **Not found:** a study that balances exercise types to place CEFR levels. The studies above compare genres, not exercise types; that the two act alike is our assumption.

### Source weights

Until 2026-12-30 every text counted once, so the largest source set the line: Cervantes exams were 81% of the Spanish A2 texts and 56% of those at B2. Counting every source the same is no better, because then 2 texts weigh as much as 225. `scripts/evaluation/source-weights.mjs` balances the two with the weights of a random-effects meta-analysis (`dersimonianLaird1986MetaAnalysis`, [DOI](https://doi.org/10.1016/0197-2456(86)90046-2)):

- **Weight of a source** = 1 / (between² + error²), shared equally among its texts. The line is the weighted median.
- **Error** is how uncertain the source's own middle score is. It shrinks with more texts. Texts of one exam paper resemble each other, so a paper counts as at most two texts (an assumption).
- **Between** is how far the sources of one level really differ, estimated per language over all its levels. It is what remains of the distances between the sources' middle scores after taking off what chance alone would give. More texts cannot reduce it, which caps what a large source can gain.

The sources differ by 0.59 in Spanish and 0.24 in Russian. In German, French and Japanese no difference beyond chance was found, so there the number of texts and papers decides. English has one source per level, so nothing changes. `level-scores.mjs --sources` prints every share.

**Precedents** (scoped search in OpenAlex and Consensus, 2026-12-30). The weights are standard in medicine and psychology and rare in language technology. `sogaard2013EffectSizeDatasets` ([paper](https://aclanthology.org/N13-1068/)) brought them there to combine results over datasets, and they predicted results on new datasets better than plain averages; it notes that meta-analysis "has not been applied very often to NLP". `gries2015MultiLevelModels` ([DOI](https://doi.org/10.3366/cor.2015.0068), abstract) recommends the related mixed-effects models for corpora, because they are unbalanced and layered. That levels from different corpora are often not directly comparable is reported by `liu2026ReadabilityLevelsCorpora` ([DOI](https://doi.org/10.1038/s41598-026-74479-3)). We found no study that weights text sources this way to place CEFR levels.

**Where ours differs.** The usual form takes the weighted mean of the sources' middle scores; ours takes the weighted median of the texts, so that one odd source moves a line less. `mcgrathEtAl2019MetaAnalysisMedians` ([DOI](https://doi.org/10.1002/sim.8013)) supports medians for skewed data, but tested medians of study medians, not our form. Most lines lie within 0.13 of the usual form. The exceptions are Spanish A1 (−0.28, usual form 0.02) and C1 (3.57, usual form 3.31). In the usual form Spanish C1 lies 0.05 below B2, so the two would share a line again.

Limits: the difference rests on few sources and is rough. In Spanish the step from B2 to C1 is 0.04 if it were 0.3 and 0.27 if it were 1. The weights balance size, not quality: an unsuitable source keeps its share. Only the lines are balanced. The published ranges, their unit (`PUBLISHED_DISTANCE`) and the app's [level ranges](level-indicators.md#ranges) still count every text once. Balancing them was tried on 2026-12-30 and changes little: the level check would judge 7 of 875 benchmark drafts differently, and 691 instead of 690 of 854 stories would lie inside the published range.

### Stories and articles

Checked on 2026-12-31: do published stories score lower than published articles of the same level? They do, by 1.14 (95% bootstrap interval 0.98 to 1.31), about the size of a level step.

**Method.** The 3,346 published texts behind the lines (six languages, without the 1,443 short Russian texts of one collection) were labeled by kind: fiction or literary narrative, personal narrative, informational, other. Claude Haiku labeled them from excerpts without seeing level, source or score. Claude Sonnet labeled 290 again without seeing the first labels: 92% agree (Cohen's kappa 0.89), and its labels give the same gap (1.41 against 1.39 on those texts). Fiction is compared only with informational texts of the same language, source and level: 579 stories and 1,594 articles in 45 such groups. The labels and texts are not in the repository.

| Fiction minus informational | Texts | Difference (95% bootstrap interval) |
|---|---|---|
| All | 579 and 1,594 | −1.14 (−1.31 to −0.98) |
| German | 99 and 242 | −1.56 (−1.85 to −1.27) |
| English | 216 and 423 | −1.49 (−1.75 to −1.23) |
| Spanish | 128 and 569 | −1.05 (−1.46 to −0.59) |
| French | 23 and 243 | −0.51 (−0.87 to −0.14) |
| Russian | 66 and 91 | −0.41 (−0.70 to −0.12) |
| Japanese | 47 and 26 | −0.37 (−0.72 to −0.04) |
| A1 and A2 | 177 and 267 | −1.07 (−1.28 to −0.86) |
| B1 | 180 and 333 | −1.68 (−1.93 to −1.41) |
| B2 | 109 and 582 | −1.22 (−1.62 to −0.79) |
| C1 | 19 and 140 | −1.11 (−1.90 to −0.25) |
| C2 | 47 and 246 | −0.09 (−0.79 to 0.72) |

The rows by level leave out Japanese, which has its own levels.

- **Mostly sentence length.** The standardized sentence length is 1.88 lower and the vocabulary part 0.41, although speech is already left out of sentence length.
- **Also within one publisher.** In the Cervantes exams stories score 0.86 lower (0.20 to 1.47): 1.54 at B2, no difference at C2. In the nine stories of the Russian TRKI exams there is no gap (0.40 higher, −0.29 to 1.03).
- **Personal narratives** score 0.89 lower than informational texts (0.75 to 1.02).
- **The app's stories.** In the 16 language levels with at least nine published stories, the middle GPT-6.2 Sol story lies on average 0.96 below the line but 0.34 below the middle published story. In the ten from A1 to B1 the gap goes from 0.53 to 0; in the six from B2 up it goes from 1.67 to 0.94. So the low place of A1 to B1 stories comes mostly from the yardstick, while from B2 up the app's stories are easier by this score than published ones too. That average rests mostly on stories from before prompt 2026-12-29.1, which edits plain drafts more strongly. Three stories per level of that prompt lie at the published ones at B2 (English 2.90 against 2.89, Spanish 2.99 against 2.80) and below them at C2 (3.46 against 4.39, 3.55 against 4.29); with prompt 2026-12-29.10 C2 comes close as well ([later trials](../evaluation/generation-tests/results.md#other-ways-to-enrich-b2-and-c2-2026-12-31)).

Limits: the German and English collections may mix publishers. Few stories stand behind C1 and behind German B2 to C2, Spanish A1, A2 and C1, French, and Russian C1 and C2. The comparison with the app's stories uses plain medians, and those stories are from older prompts.

**Lines for stories** (tried on 2026-12-31, not adopted). Two versions were tested against the lines in use: the median of a level's published fiction where there are at least nine texts, otherwise the line in use; and the line in use plus each level's difference between fiction and line, drawn toward the average difference of its language where texts are few. Japanese was not tested.

- **They fit unseen stories of the same collections better.** Half of the fiction set the lines and the middle of the other half was judged, in 60 random splits of 16 language levels. It missed the line in use by 0.82 on average, the two story lines by 0.48 and 0.42.
- **They mostly fail with other publishers.** The table gives the middle story minus the line, for stories that set none of the lines compared:

| Stories | Texts | Line in use | Fiction median |
|---|---|---|---|
| German B1, readers in simple language | 37 | −0.98 | 0.00 |
| Russian B1, adapted literature (RuAdapt) | 63 | 0.11 | 0.56 |
| Russian A2, the same | 19 | 0.71 | 1.02 |
| Spanish B2, Cervantes exams, lines set without them | 45 | 0.16 | 0.91 |
| Spanish B2, Kwiziq, lines set without them | 15 | −1.34 | −0.90 |
| English A1, Open Oregon | 7 | 0.16 | 0.74 |

- **One correction per language would mostly copy one collection's habits.** The Spanish B2 rows, two publishers at one level, ask for opposite changes.
- **German B1 is the only good candidate**, and it keeps its line. It would fall from 1.15 to 0.17, and 97% instead of 47% of the saved Sol stories would reach it, so fewer drafts would be made harder. Both German sources there are easy-language stories and may be simpler than B1 needs.
- **From B2 up they would change little.** At B2, 17% instead of 12% of the saved Sol stories would reach their line.
- **What would reopen this:** levelled fiction from a second publisher, above all English at every level and German B1 in ordinary language. For English B2 it was found the same day, see below.

The kinds of the graded readers were labeled by GPT-6.2 Sol from excerpts (a sample of the RuAdapt B1 texts), and the same model checked the test and recomputed its main numbers.

**English B2 with a second publisher** (2026-12-31, still not adopted). The British Council's nine graded stories, each in an A2-B1 and a B2-C1 version, set none of the lines. The story line is the median of 28 published B2 stories: 2.86 (95% bootstrap interval 2.10 to 3.98), against 4.07 in use.

| British Council stories, middle score minus the line | Line in use | Story median |
|---|---|---|
| B2-C1 versions (1.85), B2 line | −2.22 | −1.01 |
| A2-B1 versions (0.32), B1 line | −1.56 | 0.19 |
| A2-B1 versions, A2 line | 0.02 | 0.57 |

- **At B2 the story line fits the second publisher better**, and even that line is above all nine stories. The label also covers C1, so they should lie above B2, not below it.
- **It would change little for GPT-6.2 Sol.** All eight saved English B2 drafts lie below both lines and would still be enriched, only told a smaller distance. Their final stories since prompt 2026-12-29.1 average 2.90 (three stories), where the published B2 stories lie. For Gemini 4 Neon it would matter: all three drafts reach the story line and would be kept.
- **An outside measure sees the edit as too much.** RDL2, which the app does not use (higher is easier; middle 80% of published B2 stories 16.2 to 24.8), falls from 18.0 to 16.2 over the edit of Sol's eight drafts: six lie inside that range before it and three after. Neon's three are too hard before and after.
- **Open:** whether a smaller distance in the request gives better B2 stories. This needs the same drafts edited with both lines, and a reader.

Limits: one new publisher, nine plots, eleven drafts from several prompts, and stories sorted from articles by one model (Claude Opus 5.6). [Numbers and script](https://github.com/javiercmh/lingomage-research/blob/main/studies/cefr-prompt-replication/pipeline-comparison.md#british-council-stories-added-2026-12-31).

### Limits

Levels are what the model was asked for, not confirmed by readers; only two topics; pairs share stories, so the counts are not independent; forms are ranked separately, so inflected forms of easy words look rare, most of all in Russian. None of this shows how hard a text feels to a reader.

### Reading speed

`singleReadMs` (`scripts/reading-analysis/analyze.mjs`) takes the silent time of paragraphs read on a single day and never with chapter audio. `paragraphFirstTime` is not a speed: it ends when the paragraph counts as read, which 400 wpm decides, and is shared among the paragraphs on screen, so it gave 400 wpm or a multiple of it.

## Open questions for analysis

- Does silent words per minute, pooled over a learner's paragraphs in one language (a ratio of sums, which steadies as data accumulates), fall when lookups per 100 words rise?
- Does it change with the chapter's level, given that levels may not match perceived difficulty (`arai2022PerceivedDifficulty`)?
- Do characters per minute behave better than words per minute, especially for German and Japanese (`kramerMcLean2019CharacterRate`)?
- Does a learner's pace drift over weeks (`readStarted`), and does that track anything else we can see?
- Would an occasional one-tap difficulty rating after a chapter be a better reference than the level (`nahatameKimuraOgiso2026SubjectiveDifficulty`), as self-reported difficulty was the label in `meloFernandezIshimaru2025MultimodalDifficulty`? That is an interface change and needs its own decision.

All of the evidence above is English as a second language, mostly lab eye tracking with university students. LingoMage measures coarse on-screen time on phones in German, Japanese, Russian and Spanish. Any use beyond collection needs a PED, a full-text check of the sources it relies on, and the [evaluation plan](../evaluation/learning-evaluation-plan.md)'s rule that such signals are orientation, not measurement.
