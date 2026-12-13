# Story benchmark

Generated stories kept with the exact prompts that produced them, so any test of story text can use the newest ones and compare models or prompt versions. All content is fictional; no learner data.

## Cases

Seventy fixed cases. Sixty are scenes: English, German, Russian and Spanish at A1 to C2, and Japanese at N5 to N1 and C2, each on two topics (railway tickets; `-parcel`: a mixed-up parcel). Each case is a new story with no learner preferences, sent as the app sends it (language plan, then prose, then an edit where the level or its check asks for one, with the draft saved as `draft`, what the editor was told as `findings` and the measurements as `levelCheck`). Japanese readings are a separate step; notes are not generated. Ten are chapters (`-chapter`, since 2026-12-13): one per language at A2 or N4 and at B1 or N3, about a missing cat, to show whether a longer story stays consistent and at its level. They are left out of the level comparison below. Cases stay fixed so that scores remain comparable; add cases rather than change them.

## Saved runs

`runs/<prompt version>/` holds:

- `prompts.json`: the plan prompt, and each case's writer prompt and input, with a hash that names the run;
- `<model>-<effort>/<case>.json`: language plan, title, story, model, effort, time and the same hash;
- `<model>-<effort>/readings/<case>.json`: Japanese title and story with kana readings, and the readings prompt;
- `judgements.json`, for a judged run: each judge's scores and note per story, and the instructions they followed;
- `<model>-<effort>/failures.jsonl`: attempts whose reply was unusable, if any.

Never edit or regenerate a saved story. Git tracks only the newest complete run, the one `.gitignore` names; older runs and experiment stories stay local (those from before 2026-12-07.8 are also in Git history up to commit `c584064`). `PROMPT_VERSION` also changes for notes or help prompts, so a run counts as current while its plan prompt and its cases' prompts and inputs are unchanged. Cases added later join the current run.

## Published fiction

`reference/` holds ten public-domain excerpts, two per language and about as long as a C2 story, each with author, title, year and source: Joyce, Mansfield, Kafka, Mann, Quiroga, Arlt, Chekhov, Ilf and Petrov, and two by Dazai. They are scenes chosen to stand alone, mostly from the middle or end of a work. `reference/judgements.json` scores them together with one run's C1/N1 and C2 stories. Copyrighted texts stay out. Larger downloads for comparison, such as graded readers, belong in `.reference-texts/` at the root, which Git ignores: some licences do not allow changed copies, and the files are large.

`reference/readers.json` holds only numbers measured on such graded readers (10th percentile, median, 90th percentile), by language and the source's own level; groups under five texts are left out. `scripts/evaluation/published-readers.py` collects the texts and names the sources. What they show and their limits: [story measures](../../../research/story-measures.md#graded-readers).

## Use

```sh
node scripts/story-benchmark.mjs status   # which runs match the current story prompts
node scripts/story-benchmark.mjs score    # text measures for the newest run (--run <folder> for another)
node scripts/story-benchmark.mjs style    # sentences, connections, speech and repetition, beside published fiction
python3 scripts/evaluation/published-readers.py .reference-texts   # collect graded readers (Japanese: see its first lines)
node scripts/story-benchmark.mjs readers --texts .reference-texts/readers.json   # measure them again
node scripts/story-benchmark.mjs plot --out plots.html   # charts of the newest judged run, by language and level

# Live, using ChatGPT plan allowance: two or three requests per missing story, one per Japanese story for readings
python3 dev_server.py 8889 --chatgpt
node scripts/story-benchmark.mjs generate --model gpt-6.2-sol --effort low
node scripts/story-benchmark.mjs readings --model gpt-6.2-sol --effort low
```

Test scripts import `latestRun()` from `scripts/evaluation/story-benchmark.mjs` to get the newest stories. After a story or plan prompt changes, `status` reports that no run matches; generate a new one when the user agrees to the requests, name it in `.gitignore` in place of the old one, stop tracking the old one (`git rm -r --cached`) and commit.

## Reading the scores

`style` reads the newest saved version of every case (or `--run`) and prints medians per language and level band, with the published excerpts and the graded readers as their own rows, then names and phrases that return in several stories. It describes; it does not rate. Measures, evidence and limits: [story measures](../../../research/story-measures.md).

`score` counts, within each language, the pairs of stories at different levels where the higher level measures as harder. C1 (N1) against C2 is counted on its own line, because C2 is not necessarily harder by these measures; totals recorded before 2026-12-12 that cover C2 include those pairs. The measures and their limits are in [reading time and difficulty](../../../research/reading-time-difficulty.md#which-measures-follow-the-level). Two stories per cell show large differences only, and levels are what the model was asked for. Scores say nothing about whether a story is correct, natural or enjoyable. Results are summarized in [results.md](../results.md).
