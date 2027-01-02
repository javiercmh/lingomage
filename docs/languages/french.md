# French

Shared rules: [languages README](README.md). French was added on 2026-12-24 (prompt 2026-12-24.2). No qualified French reviewer has read the guides, the interface wording or the stories.

## Current requirements

- CEFR A1–C2 ([PED-004](../pedagogy/PED-004-level-guided-generation.md)). The guides in `data/learning-profiles.json` are a product assumption built from common course progression, not from an official inventory.
  - A1 stays in the present, also for what has just happened, with *aller* and an infinitive for what comes next.
  - A2 to B2 tell past events in the *passé composé* and the *imparfait*, not the *passé simple*. At A2 and B1 the draft request says so too, and at B1 leaves it to the story whether it is told in the present or the past. At A2 the app picks the tense of a new story, the past for 25% ([why](../research/grammar-by-level.md#present-or-past-at-a2)).
  - C1 and C2 may use the *passé simple* for a literary narrator; C2 contrasts register (*tu* and *vous*, *on* and *nous*, a dropped *ne*).
- Regional variety is chosen via the shared [locale selector](README.md#locale-selector): France (`fr-FR`, default), Belgium (`fr-BE`), Canada (`fr-CA`) and Switzerland (`fr-CH`).
- Correct accents, *œ*, apostrophes, gender, agreement and elision; the locale's quotation marks and punctuation spacing.

## How the app handles the text

- **Spacing:** the app sets the spaces French puts inside guillemets and before `: ; ? !` as non-breaking ones, in generated, imported and example text, and in French explanations, notes, translations and answer feedback for any language (`frenchSpacing` in `js/core/locales.js`). It never adds or removes a space, so a text written without them stays without them, and positions in the text do not move.
- **Sentences:** read-aloud and the level check keep a closing guillemet with its sentence.
- **Elision:** an elided article or pronoun (*l’, d’, j’, qu’*) is a unit of its own for notes, and is left off for word lists, lookups, names and the story memory's name check. A few fixed expressions beginning with *d’* or *l’* keep it in lookups.
- **Spelling:** *œ* and *oe* are looked up as the same word.
- **Level check:** clauses are counted by a list of conjunctions and relatives; *est-ce que* is not one.

## Vocabulary notes

The shared rules of [PED-002](../pedagogy/PED-002-contextual-reading-support.md#vocabulary-notes) apply. At Standard and More the auxiliaries *avoir* and *être* are not noted on their own.

## Open questions

- Grammar progression by level ([evidence so far](../research/grammar-by-level.md)).
- The level check separates A1 from A2 poorly on the texts levelled by people ([level indicators](../research/level-indicators.md#french)); the ranges at C2 are assumed.
- How the passé composé rule at A1 behaves when a learner asks to practice a past tense.
- *Tu* and *vous* across chapters: one live continuation had a character answer the neighbor who had said *tu* with *vous*. No rule asks a new chapter to keep the address between two characters, in any language.
- Dialogue tags: some generated stories put the tag after a quoted line without inverting verb and subject, which French prose requires. No rule asks for it yet; it needs a check on topics other than the benchmark test topics before the guides change.

## Content review criteria

Accents, agreement, elision, conjugation, tense choice for the level, consistent *tu*/*vous*, naturalness and consistency with any requested variety, glossary meanings and readability. Validators cannot certify regional usage.
