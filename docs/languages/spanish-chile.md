# Spanish

Shared rules: [languages README](README.md). (The file name reflects the earlier Chilean default; the language code remains `es-CL`.)

## Current requirements

- Neutral Latin American Spanish by default, understandable everywhere: widely shared vocabulary, *tú* and *ustedes*, no local slang, fillers (such as Chilean *po*) or verb forms, also in dialogue. The level guides say so; the AI still receives `es-CL`, which left one of five test stories with Chilean towns but no local language ([results](../evaluation/generation-tests/results.md#neutral-spanish-2026-12-06)). Apply a regional variety, register or address form the learner requests in language preferences, and keep learner-supplied wording from their variety.
- Correct accents, punctuation, agreement and conjugation.
- Vocabulary notes at Standard and More ([PED-002](../pedagogy/PED-002-contextual-reading-support.md)): articles, personal pronouns (including clitics *me, te, se, lo*), auxiliary *haber*, common prepositions and conjunctions (*a, de, en, con, por, para, y, o, pero, que*) and *no/sí* are not noted on their own; *ser* and *estar* are content verbs and are noted. *Su* (his, her, their, your) is noted with its referent in context.

## Earlier designs

- **Android prompt 2026-10-09.2: Chilean preference.** Contextual Chilean vocabulary as examples, not obligatory words (palta, maní with its accent, computador, auto); tú and plural ustedes, avoiding vosotros and vos for consistent beginner address (a simplification that does not represent every Chilean variety); no dense slang or phonetic spelling; 100–150 words, short clauses, present tense. Lexicographic support: ASALE *Diccionario de americanismos* records Chilean usage of [palta](https://www.asale.org/damer/palta), [maní](https://www.asale.org/damer/man%C3%AD) and [computador](https://www.asale.org/damer/computador) (usage references, not teaching-effectiveness evidence; auto was a requested product example). Stories saved with that prompt keep its provenance. Replaced by learner-chosen variety in App².
- **Until prompt 2026-12-06.3: no fixed variety.** The guides only said not to assume Chilean Spanish; every benchmark ticket story was set in Chile and one test story used *po*.
- **2026-10-10:** reading bands, self-assessment and free-text expectations; replaced by CEFR targets (2026-10-13).

## Open questions

- Letting learners choose the Spanish variety: see the [locale selector](README.md#locale-selector-planned). With a locale chosen, the neutral rule must leave the level guides and the polish prompt.
- Grammar progression by level.
- How to present regional meanings in English notes.

## Content review criteria

Accents, punctuation, agreement, conjugation, address consistency, naturalness and consistency with any requested variety, glossary meanings and readability for the level. Validators cannot certify regional usage.
