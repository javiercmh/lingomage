# Language-specific decisions

| Language | File | Level scale (PED-004) |
| --- | --- | --- |
| English | [english.md](english.md) | CEFR A1–C2 |
| French | [french.md](french.md) | CEFR A1–C2 |
| German | [german.md](german.md) | CEFR A1–C2 |
| Japanese | [japanese.md](japanese.md) | JLPT N5–N1, then C2 |
| Russian | [russian.md](russian.md) | Elementary, Basic, TORFL-I–IV (with A1–C2 references) |
| Spanish | [spanish.md](spanish.md) | CEFR A1–C2 |

## Shared rules (all languages)

- Interface and glossary meanings in the learner's [display languages](../architecture/display-languages.md), English by default.
- Generation follows [PED-004](../pedagogy/PED-004-level-guided-generation.md): a self-selected standardized reading target, one scene per chapter instead of numeric length quotas, an optional language-planning stage, and learner preferences (regional variety, register) from My languages. Level definitions and app-authored guides live in `data/learning-profiles.json`. A self-selected level is orientation, not certified alignment or evidence of individual vocabulary knowledge.
- For all languages, prefer familiar surrounding prose and keep natural scene vocabulary, including expressions suited to the requested regional variety. Give beginners a nearby clue in simpler language when a potentially unfamiliar term matters to the events. This is an evidence-informed product assumption ([PED-004](../pedagogy/PED-004-level-guided-generation.md)).
- Vocabulary notes ([PED-002](../pedagogy/PED-002-contextual-reading-support.md#vocabulary-notes)) cover words and fixed expressions that may be difficult for a learner who has just started the selected level; vocabulary of that level itself counts, and doubtful words are noted. Free combinations of ordinary words (a verb with its regular object or prepositional phrase, a noun with its article, a clause) are not noted; a split separable or particle verb is noted on its attested verb form.
- Every chapter needs useful integrated learning notes, validated target-script forms and technical bounds. Correct orthography and natural grammar are requested; the retired beginner curriculum (fixed word counts, tense limits, regional defaults) is not reinstated. Adopted, adapted and rejected legacy rules are in the [safeguard audit](../architecture/safeguards.md).
- Validators check structure and script; they cannot establish that an inflected form belongs to a lemma, that a reading is correct in context, or that usage is natural. Qualified human language review remains a requirement for every language.
- Saved stories keep their original text and prompt provenance; new rules never rewrite them. Rebuild story memory recreates summaries from canonical text in every language, preserving readings and notes (PED-003).

## Maintaining these files

- Keep only language-specific rules here; link shared rationale (PED IDs) instead of repeating it. Do not copy a rule between languages without checking it applies (Japanese ruby is not German noun capitalization).
- For each rule, state whether it is a confirmed requirement, product assumption, research-supported finding or open question, with evidence or an explicit "product assumption".
- When a rule changes, replace it and add one line under "Earlier designs" saying what changed and why. Source records follow the [research policy](../research/README.md).
- Legacy Android prompt sources are pinned at commit `f8fef12` (`android/app/src/main/assets/prompts/`).

## Locale selector

Shared across every language via `js/core/locales.js` (adding a regional variety is one entry in `LANGUAGE_LOCALES`; single-locale languages hide the picker). Defaults: `de-DE` (Germany), `en-US` (United States), `es-419` (Latin America), `fr-FR` (France), `ja-JP` (Japan), `ru-RU` (Russia). `localeGuide(locale)` in `js/generation/prompts.js` is sent on every request that writes the target language (plan, first draft, prose, polish and examples), and notes/Define/Explain/detail interpret words according to that locale. New stories store the chosen locale in `story.language` so Continue, Rewrite, help and TTS keep the same variety even if Profile changes later; bare legacy codes resolve to their defaults. Free-text preferences and story briefs keep priority.

**Neutral within the region** (owner decision, 2026-12-31; no native reader has checked the results). For a country, `localeGuide` asks for words understood throughout it and against terms that only some of its regions use; for `es-419`, the same across Latin America ([Spanish](spanish.md)). A story set in another country where the language is spoken, or in a region with its own usage, or with people from there, uses that place’s everyday words and forms of address, enough to be recognised. The rule against heavy slang and phonetic spelling still holds. Without a region the model chooses one itself: Spanish came out as in Spain and English often as in Britain; German, French, Russian and Japanese stories showed no such drift in a search for a short list of regional words.

The story plan is in English for every language, and the writer composes in the story's language from it; review stories for literal English wording. The level check needs a frequency list, a graded list and word forms for each language, and a range per level. Russian and Japanese ranges are borrowed from the other languages. See [PED-004](../pedagogy/PED-004-level-guided-generation.md) and [level indicators](../research/level-indicators.md).
