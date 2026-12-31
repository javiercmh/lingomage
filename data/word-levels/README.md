# Word levels

Line *i* (counted from 0) of each file holds the words of level *i*: A1 to C2, or N5 to N1 for Japanese. Words are separated by spaces and normalized as in `js/analysis/word-frequency.js`. Built by `scripts/word-levels/build.py`; used by `js/analysis/word-levels.js`. These are orientation lists, not official level inventories.

## Sources and licenses

This folder is licensed differently from the rest of LingoMage. All files may be used commercially, with the credits below; changed versions keep the license.

| File | Source | License of the file |
| --- | --- | --- |
| `de.txt`, `es.txt`, `fr.txt`, `ru.txt` | Words of [wordfreq](https://github.com/rspeer/wordfreq) 3.1.1 by Robyn Speer, graded for LingoMage by a language model; notices in [word frequency](../word-frequency/README.md) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `en.txt` | The CEFR-J Wordlist Version 1.5, compiled by Yukio Tono, Tokyo University of Foreign Studies ([CEFR-J](http://www.cefr-j.org/download.html)), and the Octanove Vocabulary Profile C1/C2 1.0 by [Octanove Labs](http://www.octanove.com/), both through [Open Language Profiles](https://github.com/openlanguageprofiles/olp-en-cefrj) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), the license of the Octanove list. The CEFR-J list is © Tono Laboratory at TUFS and free for research and commercial use when cited as here |
| `ja.txt` | Jonathan Waller's [JLPT Resources](http://www.tanos.co.uk/jlpt/) (CC BY), through [JLPT_Vocabulary](https://github.com/Bluskyo/JLPT_Vocabulary) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

## Changes made here

- German, Spanish, French and Russian: a language model graded the words without any published list ([method](../../scripts/word-levels/graded/README.md)); names, abbreviations and foreign words are left out, and so are rare words above B1. No person has reviewed the grades. French *œ* is written *oe*, Russian ё is written е.
- English: the lists' own levels; a word with several, by part of speech or list, keeps the lowest. Spellings given together (*colour/color*) each get the level, and entries of several words are left out.
- Japanese: the list's own levels, for the word and for readings longer than two characters. Particles, auxiliaries, endings and a few greetings are added at N5 (`JAPANESE_BASICS` in the build script). The official JLPT publishes no vocabulary lists.
- All but Japanese: a short list of numbers, pronouns and question words is added at A1 (`BASICS` in the build script).
