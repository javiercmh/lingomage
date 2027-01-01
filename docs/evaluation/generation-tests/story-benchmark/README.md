# Story benchmark

Generated stories kept with the exact prompts that produced them, to tune story prompts and to compare models and prompt versions. All content is fictional; no learner data. Results are in [results.md](../results.md).

## Topics

| Set | Topics | Use |
| --- | --- | --- |
| Validation | Railway tickets (two people, a small problem), `-letter` (one person, mostly narration), `-room` (a girl shows her grandfather her new room: everyday words, no problem in the topic), `-breakfast`, `-dog`, `-cafe` and `-work` (everyday scenes without a problem) | Tune prompts. Read these stories closely. |
| Test | Six everyday topics: `-rain`, `-school`, `-birthday`, `-phone`, `-fishing`, `-bus` | Judge a finished change. |
| Stress | `-parcel` (a mixed-up parcel: long noun phrases), `-tree` (planting a tree: words of one subject) | Watch only; never part of an average. |

Every topic is a scene in English, German, Russian and Spanish at A1 to C2 and in Japanese at N5 to N1 and C2. Runs until 2026-12-31 also hold `-chapter` (a missing cat), a longer story of several scenes that the app no longer writes; the scripts leave it out of comparisons. The topics are in `scripts/evaluation/story-benchmark.mjs`. Never change one, or scores stop being comparable; add topics instead.

## Regions

Every case asks for the app’s default region (`DEFAULT_LOCALES` in `js/core/locales.js`: `de-DE`, `en-US`, `es-419`, `fr-FR`, `ja-JP`, `ru-RU`) in every step, as the app does for a learner who chose none. Ids keep the bare language (`es-B2`). The one-prompt control is fixed and names no region.

**Runs saved before 2026-12-31 name no region.** Where a word shows the region, their English is mostly British and their Spanish from Spain ([counts](../../../research/localization.md#what-models-do)), so a difference from a later run in these two languages may come from the region instead of the prompt. **Spanish stories from before 2026-12-16 are different again:** their requests held the code `es-CL`, without region text, and they came out Latin American. Do not compare them with later Spanish runs on vocabulary. Files, ids and the code in saved prompts were later renamed to `es`; no story text changed.

Why two sets: prompts tuned and judged on the same topics may suit only those. Until 2026-12-14 tickets and parcel did both jobs, and both are a mix-up between two people. Earlier results rest on them. Breakfast, dog, café and work were test topics until their stories led to the ending rule of prompt 2026-12-14.3.

**Parcel stories read longer than they are hard at N5.** They keep saying which of two similar boxes is meant, which adds words but hardly any difficulty. On 2026-12-14, three new ones averaged 8.2 words per narrated sentence, and 23 on other topics 7.2.

**Tree stories need words above the level at A1 and N5.** In prompt 2026-12-13.17's run, four of the five beginner stories read too hard, each only for its words, which the topic itself brings (the hole, the soil, digging).

## Changing a prompt

1. Choose the validation topics that show the problem (`--topics`) and write them twice (`--copies 2`), only for the languages and levels the change affects. The same prompts can give very different stories: two N5 breakfast stories averaged 7.6 and 10 words per sentence.
2. Read them with the [questions below](#reading-the-stories), adjust the prompt and repeat.
3. Once it is finished, write the test topics for those levels. Judge them as a group, never by one story, and compare their [distance from published texts](#distance-from-published-texts) with that of the stories from before the change, per model, language and level and overall.
4. If a test story leads to another prompt change, move its topic to validation. Keep at least six test topics; add new ones if needed.
5. Before a release, test three topics at every level, others than last time.

Live runs use ChatGPT plan allowance: ask first, and say how many stories. Each needs two or three requests; from A1 to B1 and N5 to N3, three or four, where `--effort` is that of the plan and the draft and the edits run at high effort, as in the app.

## Distance from published texts

The published texts that people gave a level ([level lines](../../../research/reading-time-difficulty.md#level-lines)) are the reference for judging the pipeline. `distance` says how stories lie beside them, per model, language and level and overall, and with `--against` the change on the cases both sides wrote. It is one part of judging a prompt change, beside reading the stories. Reasons, sources and limits: [measuring level fit](../../../research/level-fit-measure.md).

- **What is measured.** The difficulty score of a story minus the line of its level, which is the middle score of the published texts of that level, with their [sources balanced](../../../research/reading-time-difficulty.md#source-weights).
- **Unit.** 0 lies exactly on the line. 1 is as far as a published text of the same language typically lies from the line of its own level (`PUBLISHED_DISTANCE`), which makes languages comparable. Gaps between levels are not a unit, because some levels lie close together.
- **As difficult as published texts** is the main number: how many stories lie within the published range, the middle 80% of the published texts of their level. Published texts themselves reach 80%.
- **Error (MAE)** is how far off a single story is, whatever the direction. It starts at 0, which is perfect; published texts have 1.
- **Direction (bias)** is the average with its sign, printed in words. 0 is balanced, not perfect: stories that are too easy and too hard cancel out. It is never larger than the error, so read the two together.
- **What published texts usually get.** Each of the three stands beside the middle 95% of 2,000 random draws of as many published texts from the same languages and levels.
- **Problems.** They name what is worse than in those draws. That none was found is no proof of a fit, least of all with few stories. Under three stories there is none, and levels with under 40 published texts are marked, because their range is rough.
- **Overall figures.** For error and bias, levels count the same within a language, and languages the same overall. Stress topics, chapters and Japanese C2, which has no published texts, are left out.

A change counts as an improvement when the error per case falls by more than its printed margin, or more stories lie inside the range, and no level, language or model gets clearly worse. An error already below that of published texts is no reason to push further. Compare the same cases on both sides, for each model separately.

`level-plot` draws the ranges with every story as a dot, as an SVG for papers and slides. `published-distances.json` in `scripts/evaluation/` holds the distances of all published texts, numbers only; after a change to the difficulty score or the lines, rebuild it with `node scripts/evaluation/level-scores.mjs --write`.

## Grammar above the level

`grammar` counts the structures of a story that the app lists above its level, and looks for the topics its plan chose. It is a measure of its own: it describes, decides nothing and is not part of the difficulty score.

- **What is measured.** Uses per 1,000 tokens of the [grammar topics](../../../../data/grammar-topics/README.md) above the story's level, found by the rules in `scripts/grammar-levels/detectors/`. Only topics count whose uses were read and at least 80% right.
- **Beside published texts.** Their median, and the value that 90% of them stay under (the published range). About 1 story in 10 above it is usual; "few" marks levels with under 40 texts. Unlike in `distance`, sources are not balanced, only capped at 20,000 tokens per level.
- **Left out.** Levels with fewer than ten countable topics above them: C1 and C2 everywhere, B2 in English and French, and all of Japanese but N5. Stories and published texts under 100 tokens too.
- **Planned topics.** Only plans that name a topic of the list, as since prompts 2027-01-01. "Not found" means: read the story. The rules miss uses, most of all where nobody has checked them, and a renamed topic cannot be counted.
- **Reading it.** Most published texts are not stories, so a structure typical of stories, such as the verb before the speaker in Spanish, counts against every story. Low is no fault: simple grammar suits a level.
- **After a change** of a detector or a topic's level the command says that the published counts are out of date. `--published` measures them again from the local `.reference-texts/`; only numbers are saved, in `scripts/evaluation/published-grammar.json`.

It needs Python with spaCy and one model per language ([setup](../../../../scripts/grammar-levels/topics.py)); name that Python with `--python`.

## Reading the stories

Ask what is in the text, not how good it is, and note the passage each answer rests on. There is no total score; describe the set, for example "4 of 20 change nothing".

| Criterion | Question | Warning sign |
| --- | --- | --- |
| Change | What is different at the end for someone: knowledge, feeling, relationship, decision or situation? | Nothing |
| Curiosity | Where does a reader want to know something, and what? | Nowhere |
| Turn | What makes the moment worth telling: an obstacle, choice, discovery, memory, question or surprise? | None |
| Conflict | If something goes wrong, does it come from the idea, from a person's wish or character, or from chance alone? | Chance alone, and the story would work without it |
| Ending | Does the last paragraph stay in the moment, ask an open question, plan another day, settle everything or sum up? | One kind dominates the set |
| Tone | Which feelings occur? | Only warm ones across the set |
| Said or shown | Does the narrator name the main feeling or motive, or do actions show it? | Only named, from B1 or N3 up |
| Clarity | Is it always clear who speaks and who has what? | Any unclear passage |
| Language | Which phrases are wrong or unnatural? | Any |
| Sameness | Do stories on one topic share their turn, ending, central object or relationship? | Most of them do |

Flat stories lack change or curiosity. Sameness shows only when stories on one topic are read side by side. Level, sentence length and returning words are measured by the commands below. Their fixed answers, and new questions on causal links, episode elements and background knowledge, are in [text quality measures](../text-quality-measures.md). These questions are a reading aid from tuning prompts; nobody has tested whether two readers answer them alike.

## One-prompt control

A control for the whole method: the same scenes, asked for in one request that names only the language, the level and the topic, as a learner might ask any chat model. Comparing it with the pipeline (language plan, level guide, prose, level edit) on the same cases shows what the pipeline adds, and both sit beside the graded readers in `compare`.

- **Same cases.** One per case, with the same id, model, effort and copy. Pairs are matched on all four.
- **The prompt.** The request is "Write a story for a learner of ⟨language⟩ at ⟨CEFR or JLPT⟩ level ⟨level⟩. Topic: ⟨topic⟩": JLPT for N5 to N1, CEFR otherwise, Russian and Japanese C2 included. The only other instruction is the reply format: JSON with title, story and the people's names, and the story text alone, without translations or readings, so that they are not measured as story. Both are in `baselineCases()` (`scripts/evaluation/story-benchmark.mjs`) and saved in each control run's `prompts.json`. Never change them; add another variant with its own `BASELINE_VERSION`.
- **One request, no edit.** The script check still applies, unusable replies go to `failures.jsonl`, and the app's level check is saved but changes nothing.
- **Kept apart.** Control runs are saved in `baselines/<version>/`, never in `runs/`, so that they cannot replace pipeline stories of the same case. Git ignores them; runs behind a finding go to the research repository.
- **Judge on the test topics** (`--set test`). The pipeline's prompts were tuned on the validation topics, so a comparison there favors it.

`compare` prints, for the pairs both methods wrote: unusable replies, what the level check finds now (each side with its own names: the plan's or the reply's), pairs of levels where the higher one measures as harder, style medians per band beside published fiction and graded readers, and names and phrases that come back across stories. Japanese measures use readings only where both stories of a pair have them (`readings --baseline` writes the control's).

**Not controlled.** Length: the pipeline asks for a scene's length and the control does not, so `words` there is length, not difficulty. Names come from the plan on one side and from the reply on the other. The [reading questions](#reading-the-stories) are not asked by `compare`; read both sets side by side, ideally blind.

## Variant: draft and vocabulary

A shorter pipeline to compare with the two above, not used by the app: the one-prompt story and a key vocabulary request that does not see it (the two can run in parallel), then one edit that works the words in and, where the level check finds the draft harder or easier than its level, corrects that. No story plan. `scripts/evaluation/draft-vocabulary.mjs` holds its prompts, and takes case ids. `--version` picks its edit prompt: `draft-vocab-2` (default) uses a word only where it can replace or join something the draft says and keeps the tense; `draft-vocab-1` was looser and added sentences to carry words; `draft-vocab-3` edits with the app’s own level editor and the same word rule, on the vocabulary `draft-vocab-2` saved.

```sh
node scripts/evaluation/draft-vocabulary.mjs --model gpt-6.2-sol --effort low de-B1-rain en-B1-rain
```

The draft is the saved control story of the same case, so the two differ only by the second pass; generate the control first. It writes `variants/<version>/` (ignored by Git) and prints the level check of all three methods. `--report` prints without requests. `compare` does not include it.

## Commands

```sh
node scripts/story-benchmark.mjs status             # runs and whether they match the current prompts
node scripts/story-benchmark.mjs score              # text measures of the newest run
node scripts/story-benchmark.mjs distance           # distance from published texts per model, language and level
node scripts/story-benchmark.mjs distance --set test --run <new> --against <old>   # its change on shared cases
node scripts/story-benchmark.mjs level-plot --set test --run <new> --against baselines/one-prompt-1 --labels "pipeline,one prompt" --out level-fit.svg   # --against takes a run name or a path
node scripts/story-benchmark.mjs style              # sentences, connections, speech and repetition
node scripts/story-benchmark.mjs dialogue           # what people say, by level, beside graded readers
node scripts/story-benchmark.mjs grammar --python <python with spaCy>   # grammar above the level, and planned topics
node scripts/story-benchmark.mjs plot --out p.html  # charts of the newest judged run

python3 dev_server.py 8889 --chatgpt                # for the live commands below
node scripts/story-benchmark.mjs generate --model gpt-6.2-sol --effort low --language ja --levels N5 --copies 2
node scripts/story-benchmark.mjs readings --model gpt-6.2-sol --effort low   # furigana, one request per Japanese story
node scripts/story-benchmark.mjs generate --baseline --set test --model gpt-6.2-sol --effort low   # the one-prompt control, one request per story
node scripts/story-benchmark.mjs compare --set test           # the pipeline beside the control
```

`generate`, `score`, `distance`, `style`, `dialogue` and `grammar` use the validation set. Choose another with `--set test`, `stress` or `all`, and single topics with `--topics breakfast,dog`. Comparisons with runs before 2026-12-14 need `--set all`. `--run <folder>` reads another run. `generate` writes only missing stories.

- `score` counts, within each language, the pairs of levels where the higher one measures as harder. C1 (N1) against C2 has its own line, because C2 is not necessarily harder by these measures; totals recorded before 2026-12-12 include those pairs. Measures and limits: [reading time and difficulty](../../../research/reading-time-difficulty.md#which-measures-follow-the-level).
- `distance` and `grammar` read the newest story of every case, or one run or folder of saved stories (`--run`; `distance` also `--against`).
- `style` prints medians per language and level band beside published fiction and graded readers, and recycling of words above the level pooled over each group ([C2](../text-quality-measures.md#computed-measures)). It describes; it does not rate. Measures and limits: [story measures](../../../research/story-measures.md).
- `dialogue` pools what people say by language and level: share, words per spoken and narrated sentence, harder words. It has no target and leaves out figures under 30 sentences. Evidence and limits: [dialogue](../../../research/story-measures.md#dialogue).
- Neither says whether a story is correct, natural or enjoyable, and levels are what the model was asked for.

## Saved files

`runs/<prompt version>/` holds `prompts.json` (the plan prompt, the prompt and input of each case it wrote, and a hash that names the run), `judgements.json` if the run was judged, and one folder per model and effort:

- `<case>.json`, `<case>.2.json` …: plan, draft, language edit (draft-first stories), what the editor was told, story and level check;
- `readings/`: Japanese stories with kana readings;
- `failures.jsonl`: unusable replies.

Never edit or regenerate a saved story. A run is current while its plan prompt and its cases' prompts and inputs are unchanged, even if `PROMPT_VERSION` changes for notes or help; cases added later join it. Git tracks one complete run, named in `.gitignore`. To replace it, name the new one there, untrack the old one (`git rm -r --cached`) and commit. Runs behind a later prompt decision go to the [research repository](../../../../AGENTS.md#this-repository-or-the-research-one); other runs and experiments stay local. Git history holds 2026-12-07.8, the last judged run, up to `256570e`, and earlier ones up to `c584064`.

## Published texts

- `reference/` holds ten public-domain excerpts of fiction, two per language and about as long as a C2 story, each with its source. `reference/judgements.json` scores them beside one run's C1/N1 and C2 stories. Copyrighted texts stay out.
- `reference/readers.json` holds only numbers measured on [graded readers](../../../research/story-measures.md#graded-readers). To measure them again, `python3 scripts/evaluation/published-readers.py .reference-texts` collects the texts (Japanese: see its first lines), then `node scripts/story-benchmark.mjs readers --texts .reference-texts/readers.json`. Git ignores `.reference-texts/`: some licenses forbid changed copies.
