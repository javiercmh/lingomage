# Story benchmark

Generated stories kept with the exact prompts that produced them, so any test of story text can use the newest ones and compare models or prompt versions. All content is fictional; no learner data.

## Cases

Sixty fixed cases: English, German, Russian and Spanish at A1 to C2, and Japanese at N5 to N1 and C2, each on two topics (railway tickets; `-parcel`: a mixed-up parcel). Each is a new Scene with no learner preferences, sent as the app sends it (language plan, then prose; at C1/C2/N1 also the polish pass, with the draft saved as `draft`). Japanese readings are a separate step; notes are not generated. Cases stay fixed so that scores remain comparable; add cases rather than change them.

## Saved runs

`runs/<prompt version>/` holds:

- `prompts.json`: the plan prompt, and each case's writer prompt and input, with a hash that names the run;
- `<model>-<effort>/<case>.json`: language plan, title, story, model, effort, time and the same hash;
- `<model>-<effort>/readings/<case>.json`: Japanese title and story with kana readings, and the readings prompt;
- `<model>-<effort>/failures.jsonl`: attempts whose reply was unusable, if any.

Keep every run; never edit or regenerate a saved story. `PROMPT_VERSION` also changes for notes or help prompts, so a run counts as current while its plan prompt and its cases' prompts and inputs are unchanged. Cases added later join the current run.

## Use

```sh
node scripts/story-benchmark.mjs status   # which runs match the current story prompts
node scripts/story-benchmark.mjs score    # text measures for the newest run (--run <folder> for another)

# Live, using ChatGPT plan allowance: two requests per missing story (three at C1/N1), one per Japanese story for readings
python3 dev_server.py 8889 --chatgpt
node scripts/story-benchmark.mjs generate --model gpt-6.2-sol --effort low
node scripts/story-benchmark.mjs readings --model gpt-6.2-sol --effort low
```

Test scripts import `latestRun()` from `scripts/evaluation/story-benchmark.mjs` to get the newest stories. After a story or plan prompt changes, `status` reports that no run matches; generate a new one when the user agrees to the requests, and commit it.

## Reading the scores

`score` counts, within each language, the pairs of stories at different levels where the higher level measures as harder. The measures and their limits are in [reading time and difficulty](../../../research/reading-time-difficulty.md#which-measures-follow-the-level). Two stories per cell show large differences only, and levels are what the model was asked for. Scores say nothing about whether a story is correct, natural or enjoyable. Results are summarized in [results.md](../results.md).
