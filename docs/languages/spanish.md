# Spanish

Shared rules: [languages README](README.md). (The storage key remains `es-CL` for existing learner data.)

## Current requirements

- A1 stays in the present tense and repeats nouns only where a possessive or pronoun would be unclear. A2 allows past narration while limiting pronoun chains; the app picks the tense of a new story, the past for 20% ([why](../research/grammar-by-level.md#present-or-past-at-a2)). See [beginner editing](../pedagogy/PED-004-level-guided-generation.md).
- **C1 and C2** ([PED-004](../pedagogy/PED-004-level-guided-generation.md)): the same vocabulary range; C2 adds a distinct narrator and unstated meaning, and contrasts register through forms of address (Sampedro Mella 2022, `sampedroMella2022Alternancia`, on switching between *tú* and *usted*), diminutives, mood and tense, and spoken against formal phrasing (product choices). Sources and limits: [register by language](../research/level-descriptors.md#register-by-language).
- Regional variety is chosen via the shared [locale selector](README.md#locale-selector), defaulting to `es-419` (Latin America), with Argentina (`es-AR`), Chile (`es-CL`), Colombia (`es-CO`), Latin America (`es-419`), Mexico (`es-MX`) and Spain (`es-ES`) available. `localeGuide(locale)` asks for regional words, spelling, forms of address and grammar without heavy slang, fillers or phonetic spelling, and without setting the story there unless requested. `es-419` alone also asks for words understood throughout Latin America and against terms that only some countries use (neutral Spanish; a product choice, not checked by native readers). A story set in a specific country, or with people from one, uses that country’s everyday words and forms of address, enough to be recognized. Someone abroad may stay neutral, as people do when their own words would not be understood (owner decision, 2026-12-31): that is not a fault to fix. Free-text language preferences and story briefs keep priority. The first draft of a draft-first story carries the same region text.
- Speech prefers a voice of the story's country, then another Latin American one (US Spanish included), then any Spanish voice.
- Correct accents, punctuation, agreement and conjugation.
- Vocabulary notes at Standard and More ([PED-002](../pedagogy/PED-002-contextual-reading-support.md)): articles, personal pronouns (including clitics *me, te, se, lo*), auxiliary *haber*, common prepositions and conjunctions (*a, de, en, con, por, para, y, o, pero, que*) and *no/sí* are not noted on their own; *ser* and *estar* are content verbs and are noted. *Su* (his, her, their, your) is noted with its referent in context.

## Earlier designs

- **Android prompt 2026-10-09.2: Chilean preference.** Contextual Chilean vocabulary as examples, not obligatory words (palta, maní with its accent, computador, auto); tú and plural ustedes, avoiding vosotros and vos for consistent beginner address (a simplification that does not represent every Chilean variety); no dense slang or phonetic spelling; 100–150 words, short clauses, present tense. Lexicographic support: ASALE *Diccionario de americanismos* records Chilean usage of [palta](https://www.asale.org/damer/palta), [maní](https://www.asale.org/damer/man%C3%AD) and [computador](https://www.asale.org/damer/computador) (usage references, not teaching-effectiveness evidence; auto was a requested product example). Stories saved with that prompt keep its provenance. Replaced by learner-chosen variety in App².
- **Prompt 2026-12-06.3–4: neutral Latin American rule in guides and polish.** Replaced by the shared locale selector (`es-CL` default, `es-419` selectable) so regional locales never conflict with a hardcoded neutral rule.
- **Prompt 2026-12-06.5 until 2026-12-31.2: `es-CL` default.** Replaced by `es-419` at the owner’s request: Latin American Spanish with no single country. Stories keep the locale they were saved with; learners who never picked a region, or picked Chile while it was the default, now get `es-419`.
- **Until prompt 2026-12-06.3: no fixed variety.** The guides only said not to assume Chilean Spanish; every benchmark ticket story was set in Chile and one test story used *po*.
- **2026-10-10:** reading bands, self-assessment and free-text expectations; replaced by CEFR targets (2026-10-13).

## Open questions

- Grammar progression by level ([evidence so far](../research/grammar-by-level.md)).
- How to present regional meanings in English notes.

## Content review criteria

Accents, punctuation, agreement, conjugation, address consistency, naturalness and consistency with any requested variety, glossary meanings and readability for the level. Validators cannot certify regional usage.
