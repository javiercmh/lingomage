# Word levels

Line *i* (counted from 0) of each file holds the words of level *i*: A1 to C2 for German, English, French and Russian, A1 to C1 for Spanish, N5 to N1 for Japanese. Words are separated by spaces and normalized as in `js/analysis/word-frequency.js`. Built by `scripts/word-levels/build.py`; used by `js/analysis/word-levels.js`. These are orientation lists, not official level inventories.

## Sources and licenses

This folder is licensed differently from the rest of LingoMage. The Spanish, French and Russian files are for **non-commercial use only**.

| File | Source | License of the file |
| --- | --- | --- |
| `de.txt` | Words of [wordfreq](https://github.com/rspeer/wordfreq) 3.1.1 by Robyn Speer, graded for LingoMage by a language model; notices in [word frequency](../word-frequency/README.md) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `en.txt` | The CEFR-J Wordlist Version 1.5, compiled by Yukio Tono, Tokyo University of Foreign Studies ([CEFR-J](http://www.cefr-j.org/download.html)), and the Octanove Vocabulary Profile C1/C2 1.0 by [Octanove Labs](http://www.octanove.com/), both through [Open Language Profiles](https://github.com/openlanguageprofiles/olp-en-cefrj) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), the license of the Octanove list. The CEFR-J list is © Tono Laboratory at TUFS and free for research and commercial use when cited as here |
| `es.txt` | [ELELex](https://cental.uclouvain.be/cefrlex/), François and De Cock (2018) | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| `fr.txt` | [FLELex](https://cental.uclouvain.be/cefrlex/), François et al. (2014), its Beacco-adapted TreeTagger list | CC BY-NC-SA 4.0 |
| `ru.txt` | [KELLY Russian list](https://ssharoff.github.io/kelly/), Kilgarriff et al. (2014), published under CC BY-NC-SA 2.0 | CC BY-NC-SA 4.0 |
| `ja.txt` | Jonathan Waller's [JLPT Resources](http://www.tanos.co.uk/jlpt/) (CC BY), through [JLPT_Vocabulary](https://github.com/Bluskyo/JLPT_Vocabulary) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

## Changes made here

- German: each word was graded on its own, without any published list; names, abbreviations and foreign words are left out. No person has reviewed the grades.
- Spanish and French: the sources give a word's frequency in textbooks of each level. A word gets the first level where it occurs at least 10 times per million words and at least 15% as often as at its most frequent level; other words are left out. Parts of speech are merged; French *œ* is written *oe*.
- English: the lists' own levels; a word with several, by part of speech or list, keeps the lowest. Spellings given together (*colour/color*) each get the level, and entries of several words are left out.
- Russian: the list's own levels; a word with several levels keeps the lowest; ё is written е.
- Japanese: the list's own levels, for the word and for readings longer than two characters. Particles, auxiliaries, endings and a few greetings are added at N5 (`JAPANESE_BASICS` in the build script). The official JLPT publishes no vocabulary lists.
- All but Japanese: a short list of numbers, pronouns and question words is added at A1 (`BASICS` in the build script).
