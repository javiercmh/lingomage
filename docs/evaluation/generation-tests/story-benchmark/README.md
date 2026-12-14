# Story benchmark

Generated stories kept with the exact prompts that produced them, to tune story prompts and to compare models and prompt versions. All content is fictional; no learner data. Results are in [results.md](../results.md).

## Topics

| Set | Topics | Use |
| --- | --- | --- |
| Validation | Railway tickets (two people, a small problem), `-letter` (one person, mostly narration), `-room` (a girl shows her grandfather her new room: everyday words, no problem in the topic), `-breakfast`, `-dog`, `-cafe` and `-work` (everyday scenes without a problem), `-chapter` (a missing cat) | Tune prompts. Read these stories closely. |
| Test | Six everyday topics: `-rain`, `-school`, `-birthday`, `-phone`, `-fishing`, `-bus` | Judge a finished change. |
| Stress | `-parcel` (a mixed-up parcel: long noun phrases), `-tree` (planting a tree: words of one subject) | Watch only; never part of an average. |

Every topic is a scene in English, German, Russian and Spanish at A1 to C2 and in Japanese at N5 to N1 and C2. Only `-chapter` is a chapter, at A2 or N4 and B1 or N3, to show whether a longer story stays consistent. The topics are in `scripts/evaluation/story-benchmark.mjs`. Never change one, or scores stop being comparable; add topics instead.

Why two sets: prompts tuned and judged on the same topics may suit only those. Until 2026-12-14 tickets and parcel did both jobs, and both are a mix-up between two people. Earlier results rest on them. Breakfast, dog, café and work were test topics until their stories led to the ending rule of prompt 2026-12-14.3.

**Parcel stories read longer than they are hard at N5.** They keep saying which of two similar boxes is meant, which adds words but hardly any difficulty. On 2026-12-14, three new ones averaged 8.2 words per narrated sentence, and 23 on other topics 7.2.

**Tree stories need words above the level at A1 and N5.** In prompt 2026-12-13.17's run, four of the five beginner stories read too hard, each only for its words, which the topic itself brings (the hole, the soil, digging).

## Changing a prompt

1. Choose the validation topics that show the problem (`--topics`) and write them twice (`--copies 2`), only for the languages and levels the change affects. The same prompts can give very different stories: two N5 breakfast stories averaged 7.6 and 10 words per sentence.
2. Read them, adjust the prompt and repeat.
3. Once it is finished, write the test topics for those levels. Judge them as a group, never by one story.
4. If a test story leads to another prompt change, move its topic to validation. Keep at least six test topics; add new ones if needed.
5. Before a release, test three topics at every level, others than last time.

Live runs use ChatGPT plan allowance: ask first, and say how many stories. Each needs two or three requests.

## Commands

```sh
node scripts/story-benchmark.mjs status             # runs and whether they match the current prompts
node scripts/story-benchmark.mjs score              # text measures of the newest run
node scripts/story-benchmark.mjs style              # sentences, connections, speech and repetition
node scripts/story-benchmark.mjs plot --out p.html  # charts of the newest judged run

python3 dev_server.py 8889 --chatgpt                # for the two live commands below
node scripts/story-benchmark.mjs generate --model gpt-6.2-sol --effort low --language ja --levels N5 --copies 2
node scripts/story-benchmark.mjs readings --model gpt-6.2-sol --effort low   # furigana, one request per Japanese story
```

`generate`, `score` and `style` use the validation set. Choose another with `--set test`, `stress` or `all`, and single topics with `--topics breakfast,dog`. Comparisons with runs before 2026-12-14 need `--set all`. `--run <folder>` reads another run. `generate` writes only missing stories.

- `score` counts, within each language, the pairs of levels where the higher one measures as harder. C1 (N1) against C2 has its own line, because C2 is not necessarily harder by these measures; totals recorded before 2026-12-12 include those pairs. Measures and limits: [reading time and difficulty](../../../research/reading-time-difficulty.md#which-measures-follow-the-level).
- `style` prints medians per language and level band beside published fiction and graded readers. It describes; it does not rate. Measures and limits: [story measures](../../../research/story-measures.md).
- Neither says whether a story is correct, natural or enjoyable, and levels are what the model was asked for.

## Saved files

`runs/<prompt version>/` holds `prompts.json` (the plan prompt, the prompt and input of each case it wrote, and a hash that names the run), `judgements.json` if the run was judged, and one folder per model and effort:

- `<case>.json`, `<case>.2.json` …: plan, draft, what the editor was told, story and level check;
- `readings/`: Japanese stories with kana readings;
- `failures.jsonl`: unusable replies.

Never edit or regenerate a saved story. A run is current while its plan prompt and its cases' prompts and inputs are unchanged, even if `PROMPT_VERSION` changes for notes or help; cases added later join it. Git tracks one complete run, named in `.gitignore`. To replace it, name the new one there, untrack the old one (`git rm -r --cached`) and commit. Other runs and experiments stay local. Git history holds 2026-12-07.8, the last judged run, up to `256570e`, and earlier ones up to `c584064`.

## Published texts

- `reference/` holds ten public-domain excerpts of fiction, two per language and about as long as a C2 story, each with its source. `reference/judgements.json` scores them beside one run's C1/N1 and C2 stories. Copyrighted texts stay out.
- `reference/readers.json` holds only numbers measured on [graded readers](../../../research/story-measures.md#graded-readers). To measure them again, `python3 scripts/evaluation/published-readers.py .reference-texts` collects the texts (Japanese: see its first lines), then `node scripts/story-benchmark.mjs readers --texts .reference-texts/readers.json`. Git ignores `.reference-texts/`: some licences forbid changed copies.
