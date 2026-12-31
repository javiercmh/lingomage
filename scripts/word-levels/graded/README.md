# Words graded by a language model

Line *i* (counted from 0) of `<language>.txt` holds the words of level *i*, A1 to C2. `build.py` makes `data/word-levels/` from these files. License: CC BY-SA 4.0, because the words come from wordfreq ([sources](../../../data/word-levels/README.md)).

1. `candidates.py` lists the dictionary words of the frequency list in files of about 2,200, in random order.
2. A language model grades each file on its own, without a published list, by the instructions below. Every word must come back once.
3. Words graded X are left out, the others joined into `<language>.txt`.
4. Compare with the list in use on the levelled texts ([word levels](../../../docs/research/level-indicators.md#word-levels)) before replacing it, then rebuild the ranges (`ranges.mjs`).

German was graded on 2026-12-31, with slightly shorter instructions: those on countries, days and months and on French and Russian spelling came later.

## Instructions

Write the output file with the Write tool: every input word, same order and spelling, one per line as `word LEVEL`. LEVEL is A1, A2, B1, B2, C1, C2 or X.

- The level is the lowest at which a typical adult learner of that language as a foreign language would be expected to UNDERSTAND the word in its commonest meaning when reading a story.
- Judge usefulness and how early courses teach it, not only frequency: news words (minister, budget) are common but not beginner words; everyday things (fork, umbrella) are early though rarer.
- Transparent compounds and international words may be one level lower than otherwise.
- Inflected forms get the level of their dictionary word.
- Names of well-known countries, languages, days and months are words, not X.
- X only for names of people, brands and places, abbreviations, foreign words not used in the language, and fragments.
- Expect every level to occur, with C1 and C2 well used.
- French words have œ written oe. Russian words have ё written е.

Judge each word yourself: no script or heuristic to assign levels, no looking up or copying a published word list, no other files, no delegating. Use Bash only at the end to check that line count and words match the input, then fix what is missing. Reply with just the count per level.
