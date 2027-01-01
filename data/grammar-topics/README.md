# Grammar topics

One file per language: the grammar taught at each level, A1 to C2, or N5 to N1 for Japanese. The planner of a story chooses its grammar from them ([PED-004](../../docs/pedagogy/PED-004-level-guided-generation.md)); `js/generation/grammar-topics.js` reads them.

**Unreviewed.** Claude Sonnet 5.6 compiled the lists on 2027-01-01 from the sources named in each file, and Claude Opus 5.6 read them through. No teacher has reviewed them. They are not official, and Japanese has no official grammar list at all. What the sources are worth, and where they disagree, is in [grammar by language and level](../../docs/research/grammar-by-level.md).

| Field | Meaning |
| --- | --- |
| `id` | Level and a short name; saved with a story's plan, so never reuse one for something else |
| `topic`, `use` | The structure, and what it does for a speaker or narrator. Only these and `id` reach the planner. No example words or sentences: they would end up in every story |
| `sources` | Abbreviation from the file's `sources`, with page or section |
| `agreement` | `agree`: two or more sources place it here. `single`: one source. `disagree`: they differ, see `range`. `estimate`: our judgment |
| `movedFrom` | The level it had before published texts were counted: they use it lower, and a source allows that |
| `regions` | Only for learners of these regions |

Each topic stands at one level. Where sources differ, the base source decides unless others, or counts in published texts, clearly point elsewhere. The [comparison with published texts](../../docs/research/grammar-by-level.md#check-the-apps-lists-in-published-texts) moved 26 topics down.
## Sources and license

The wording is LingoMage's own, under the license of the repository. The choice of Japanese patterns and their levels also draw on the Nihongo Bunkei Database by Prashant Pardeshi and Yuriko Sunakawa, NINJAL ([DOI](https://doi.org/10.15084/0002000610)), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), changed: selected, grouped and described in English.
