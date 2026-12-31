# Words graded by a language model

Line *i* (counted from 0) of `<language>.txt` holds the words of level *i*, A1 to C2. `build.py` makes `data/word-levels/` from these files. License: CC BY-SA 4.0, because the words come from wordfreq ([sources](../../../data/word-levels/README.md)).

1. `candidates.py` lists the dictionary words of the frequency list in files of about 2,200, in random order.
2. A language model grades each file on its own, without a published list, by the instructions below. Every word must come back once.
3. `candidates.py … --rare` lists rarer words (Zipf 2.8 to 3.3) in files of about 5,300. A model picks the everyday ones, by the second instructions below; only those up to B1 are kept.
4. Words graded X are left out, the others joined into `<language>.txt`.
5. Compare with the list in use on the levelled texts ([word levels](../../../docs/research/level-indicators.md#word-levels)) before replacing it, then rebuild the ranges (`ranges.mjs`).

All four languages were graded on 2026-12-31. German had slightly shorter instructions: those on countries, days and months and on French and Russian spelling came later.

Spanish was graded twice, the second time from 10 to 69: the first digit is the level, the second how late within it. A level of the first grading counts as its middle (A1 is 15), and the mean of both decides: below 30 is A1, below 38 A2, below 40 B1, below 42 B2, below 52 C1. These cut-offs were set on half of the levelled texts; they sit low because published Spanish texts use many words early. Verbs with attached pronouns are left out, because the app grades them by their verb. Rare words graded 46 or more were dropped.

## Instructions for common words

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

## Instructions for rare words

Read the whole input file (about 5,300 lowercase words, 12 to a line; use several Read calls if it does not fit in one). Write the output file with the Write tool: one line `word LEVEL` for every input word that a typical adult learner of the language as a foreign language would be expected to UNDERSTAND by the end of B2, in its commonest meaning, when reading a story. LEVEL is the lowest such CEFR level: A1, A2, B1 or B2. Leave out all other words: harder than B2, names of people, brands and places, abbreviations, foreign words, fragments.

- Include transparent compounds of easy words, words for food, home, clothes, travel, sport, school, work, animals and nature, and inflected forms of easy words (with the level of their dictionary word).
- Expect to keep something like a tenth to a third of the words. Go through every line; do not stop early or thin out toward the end.
- Copy the spelling exactly. German ß is written ss, French œ is written oe, Russian ё is written е.
- For Spanish only, write a number instead of LEVEL: 10 to 49, first digit the level (1 = A1 … 4 = B2), second digit how late within it.

Judge each word yourself: no script or heuristic to choose or grade words, no looking up or copying a published word list, no other files, no delegating. Use Bash only at the end to check that every output word occurs in the input, and remove those that do not. Reply with just the count per level.
