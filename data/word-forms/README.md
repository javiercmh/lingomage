# Word forms

Each line holds one dictionary word and its inflected forms as `stem|ending ending …`. The first ending gives the dictionary word: `g|ehen ing` is *gehen* with the form *ging*. Forms below Zipf 2.5 are left out, and so are words that have no level and are rare. Built by `scripts/word-levels/build.py`; `js/analysis/word-levels.js` joins these files with `data/word-levels/` while the app runs, because the two folders have different licenses.

## Sources and licenses

This folder is licensed differently from the rest of LingoMage.

| File | Source | License of the file |
| --- | --- | --- |
| `de.txt`, `en.txt`, `es.txt`, `fr.txt` | [Lemmatization lists](https://github.com/michmech/lemmatization-lists) by Michal Měchura | [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| `ru.txt` | [OpenRussian.org](https://en.openrussian.org/) through [russian-dictionary](https://github.com/Badestrand/russian-dictionary); a verb also lists the forms of its aspect partner | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `ja.txt` | Units of the wordfreq list (`data/word-frequency/`), given their dictionary form by [MeCab](https://taku910.github.io/mecab/) with the IPADIC dictionary | CC BY-SA 4.0 |

## Changes made here

- French: the list files some verbs as forms of other verbs; those entries are left out where both verbs have a level (`without_stray_verbs` in the build script).
- Japanese: verb stems that MeCab reads as nouns when they stand alone (歩き for 歩く) and a few everyday spellings (友だち for 友達) are added by the build script.
