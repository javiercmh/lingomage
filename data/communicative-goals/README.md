# Communicative goals

What people do with language at each level, such as making a complaint. `goals.json` holds 88 goals from A1 to C2 for every language; `ja.json` holds 75 for N5 to N1, from Japanese sources, because JLPT levels do not match CEFR levels one to one. Japanese C2 uses the shared list. The planner of a story chooses at most one, then words and grammar that serve it ([PED-004](../../docs/pedagogy/PED-004-level-guided-generation.md)); `js/generation/grammar-topics.js` reads the lists.

**Unreviewed.** AI agents compiled the lists on 2027-01-01 from the sources named in each file. No teacher has reviewed them, and they are not official. What the sources are worth and where they disagree is in [communicative goals by level](../../docs/research/communicative-goals.md).

| Field | Meaning |
| --- | --- |
| `id` | Level and a short name; saved with a story's plan, so never reuse one for something else |
| `goal` | What someone in the story does. Only this and `id` reach the planner |
| `sources` | Abbreviation from the file's `sources`, with page or section |

The wording is LingoMage's own, under the license of the repository.
