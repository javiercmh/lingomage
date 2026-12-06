# Story benchmark

Generated stories kept with the exact prompts that produced them, so any test of story text can use the newest ones and compare models or prompt versions. All content is fictional; no learner data.

## Cases

Twelve fixed cases: German, Russian and Spanish at A1, B1 and C1, and Japanese at N5, N3 and N1. Each is a new Scene on the same railway-ticket topic with no learner preferences, sent as the app sends it (language plan, then prose). Notes and Japanese readings are not generated. Cases stay fixed so that scores remain comparable; add cases rather than change them.

## Saved runs

`runs/<prompt version>/` holds:

- `prompts.json`: the plan prompt, and each case's writer prompt and input, with a hash of all of them;
- `<model>-<effort>/<case>.json`: language plan, title, story, model, effort, time and the same hash;
- `<model>-<effort>/failures.jsonl`: attempts whose reply was unusable, if any.

Keep every run; never edit or regenerate a saved story. `PROMPT_VERSION` also changes for notes or help prompts, so the hash, not the version, decides whether a run still matches. If only other prompts changed, the existing run stays current.

## Use

```sh
node scripts/story-benchmark.mjs status   # which runs match the current story prompts
node scripts/story-benchmark.mjs score    # text measures for the newest run (--run <folder> for another)

# Live: two requests per missing story, using ChatGPT plan allowance
python3 dev_server.py 8889 --chatgpt
node scripts/story-benchmark.mjs generate --model gpt-6.2-sol --effort low
```

Test scripts import `latestRun()` from `scripts/evaluation/story-benchmark.mjs` to get the newest stories. After a story or plan prompt changes, `status` reports that no run matches; generate a new one when the user agrees to the requests, and commit it.

## Reading the scores

`score` counts, within each language, the pairs of stories at different levels where the higher level measures as harder. The measures and their limits are in [reading time and difficulty](../../../research/reading-time-difficulty.md#which-measures-follow-the-level). One story per cell shows large differences only, and levels are what the model was asked for. Scores say nothing about whether a story is correct, natural or enjoyable. Results are summarized in [results.md](../results.md).
