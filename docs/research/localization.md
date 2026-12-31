# Localization: regional varieties in generated stories

- **Question:** Which regional variety does a model write when none is named, does naming one help, and which should a learner read?
- **Reviewed:** 2026-12-31. Normal search, not systematic. OpenAlex: keyword wordings joining language models with dialect, variety, pluricentric, American and British English, regional Spanish and language learning; also neutral Spanish. Consensus: "large language models default to American or British English and Peninsular or Latin American Spanish when no variety is specified" and "exposure to multiple regional language varieties in second language teaching materials: which variety to teach learners, comprehension and attitudes".
- **Used in:** the [region rule](../languages/README.md#locale-selector) (what the app sends), [PED-004](../pedagogy/PED-004-level-guided-generation.md) and the [benchmark](../evaluation/generation-tests/story-benchmark/README.md#regions).

## What models do

| Stable key | Finding | Access and limit |
| --- | --- | --- |
| `nayeemRafiei2026EnglishDefault` | Asked in plain English, most models gave 65–80% American answers. Asked for British English, American still rarely fell below 40%. [DOI](https://doi.org/10.48550/arxiv.2604.04204) | Preprint, parts read. 600 questions, answers of 50 words; no stories. |
| `hwangLee2026GlobalSouthSpanish` | GPT-5 wrote all five Spanish varieties when told to. From indirect cues only, Argentinian and Peruvian markers almost disappeared. [DOI](https://doi.org/10.21811/eh.119.89) | Abstract only. 5,400 outputs, one model. |
| `ferreiraEtAl2026P3B3` | Without a stated variety, most models leaned to Brazilian Portuguese; some large recent ones were more balanced. Models that started out weak in European Portuguese drifted to Brazilian over a conversation. [DOI](https://doi.org/10.18653/v1/2026.mellm-1.23) | Parts read. Conversations. |
| `mayorRocherEtAl2025SpanishVarieties` | Nine models recognised the Spanish of Spain best of seven varieties. [DOI](https://doi.org/10.48550/arxiv.2504.20049) | Preprint, full text. 30 multiple-choice questions, so results vary by chance; recognising is not writing. |
| `kawasaki2026GeographicLexical` | Of 21 countries, ten models knew the words of Spain best and those of Chile worst in multiple choice. [DOI](https://doi.org/10.48550/arxiv.2602.09346) | Preprint, abstract and parts read. 934 items; tests knowledge, not writing. |
| `smithEtAl2026StandardLanguage` | Describes how producing a "standard" variety by default strengthens it, and how imitating other varieties can turn into stereotypes. [DOI](https://doi.org/10.1145/3805689.3806504) | Abstract and parts read. A taxonomy, not a measurement. |

**Our stories** (exploratory; word lists written and checked by Claude Opus 5.6, no native reader). Of 124 English benchmark stories without a region, 56 held British words, 17 American ones, none both, and 51 neither; from B2 up it was 40 against 2. That is the opposite of the American default above. The app's prompts were in British spelling then, which may have contributed, but a one-prompt control without it was also more often British (9 against 4 of 24). Of 54 Spanish stories without a region, 11 held words or forms of Spain, none Latin American ones, and 43 neither. In 62 others the request data held the code `es-CL` with no instruction about it: 22 were Latin American and 2 from Spain. German, French, Russian and Japanese showed no words from elsewhere in a short search. Naming the region removed the drift in small trials.

## What learners should read

- Four coursebook series of English and German, 20 volumes from A1 to C1, gave national varieties a marginal place, mostly as vocabulary (`huber2022Pluricentricity`, [DOI](https://doi.org/10.58423/2786-6726/2022-2-180-218); abstract and parts read). Spanish coursebooks in Germany and Portugal treated cultural variety more than linguistic variety (`cruzMeloPfeifer2022SpanishPluricentricity`, [DOI](https://doi.org/10.18848/2327-0136/cgp/v29i01/43-65); abstract only).
- Among teachers of Spanish in the United Kingdom, what they said they knew about varieties did not go together with how they taught (`barkanyiFuertesGutierrez2019Dialectal`, [DOI](https://doi.org/10.1080/23247797.2019.1676980); abstract only).
- Neutral Spanish, belonging to no country, is an established practice in dubbing, technical translation and international media (`gomezFont2022EspanolNeutro`, [DOI](https://doi.org/10.4324/9780429294259-53); abstract only). That shows it is workable, not that it helps learners.

None of these studies compares learning from one variety with learning from several.

## Decision

By owner decision, 2026-12-31; a product choice, with the evidence above as support for the first point only.

1. **Every request that writes the language names a region.** The model would otherwise choose one unseen.
2. **Default regions**, which the learner can change where the app offers others: see the [locale selector](../languages/README.md#locale-selector).
3. **Words understood throughout the region**, unless the story is set in a place with its own usage or has people from there.
4. **Someone abroad may stay neutral**, as people do when their own words would not be understood.
5. **LingoMage's own texts follow the same regions**: see [interface wording](../architecture/display-languages.md#interface-wording).

## Limits and open questions

- Does the sentence asking for widely understood words do anything? Six Spanish stories with and without it showed no visible difference.
- Local words appear unevenly: clear in Santiago, Buenos Aires, London, Osaka and Vienna, hardly in Montréal and Minsk (one story each).
- Did British spelling in the prompts cause any of the British stories? They are in American spelling since prompt 2026-12-31.4; nothing was generated to compare.
- Do native readers find the words right for their region, and the local ones natural rather than stereotyped?
- Should learners meet other varieties on purpose at higher levels? Not studied here.

**Revisit** when native readers have judged the stories, when a paired test with several models exists, or when a region is added.
