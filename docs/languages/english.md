# English

Shared rules: [languages README](README.md).

## Current requirements

- A1 favors direct questions and stays in present forms. A2 adds simple past narration: the app picks the tense of a new story, the past for 20% ([why](../research/grammar-by-level.md#present-or-past-at-a2)). See [beginner editing](../pedagogy/PED-004-level-guided-generation.md).
- **C1 and C2** ([PED-004](../pedagogy/PED-004-level-guided-generation.md)): the same vocabulary range; C2 adds a distinct narrator and unstated meaning, and contrasts register through understatement, hedging, politeness that cools or warms, and plain against formal words (Ellis et al. 2020, `ellisEtAl2020Irony`, provisional, on irony). Sources and limits: [register by language](../research/level-descriptors.md#register-by-language).
- Regional variety is chosen via the shared [locale selector](README.md#locale-selector), defaulting to `en-US` (United States), with Australia (`en-AU`), Canada (`en-CA`), India (`en-IN`), Ireland (`en-IE`), United Kingdom (`en-GB`) and United States (`en-US`) available. `localeGuide(locale)` asks for regional words, spelling, forms of address and grammar without heavy slang, fillers or phonetic spelling, and without setting the story there unless requested. Free-text language preferences and story briefs keep priority.
- Natural word order, articles, tense/aspect, phrasal verbs and spelling consistent with the chosen locale (product assumption).
- Vocabulary notes at Standard and More ([PED-002](../pedagogy/PED-002-contextual-reading-support.md)): articles, personal and demonstrative pronouns, auxiliary *be/have/do*, basic negation and yes/no words, numerals, common prepositions and conjunctions are not noted on their own; main-verb uses and phrasal/particle verbs are noted. Split phrasal verbs follow the shared particle-verb anchor rule.
- When the explanation language is also English ([display languages](../architecture/display-languages.md)), `inLanguage()` asks for simpler, monolingual learner's-dictionary wording and paraphrases rather than repeating the noted word.

## Open questions

- How to present regional lexical and spelling distinctions in monolingual English notes.
- Whether additional regional varieties (for example New Zealand or South Africa) are needed.

## Content review criteria

Naturalness and consistency with any requested variety (spelling and vocabulary), tense/aspect, articles, phrasal-verb glossing, monolingual clarity when explanations are in English, and readability for the level. Validators cannot certify regional usage.
