# L2 reading explanations beyond word meaning

- **Question:** When adult L2 readers already know—or can look up with Define—the meaning of individual words, what still causes misunderstanding in German, English, Japanese, Russian and Spanish stories, and what kinds of non-lexical explanation help?
- **Reviewed:** 2026-12-07. Scoped Consensus review (not systematic); original publisher pages and full texts were not opened.
- **Informs:** [PED-002](../pedagogy/PED-002-contextual-reading-support.md#explain-selected-text) (Explain vs Define and suggested Explain questions). Related: [reading and glossing](reading-and-glossing.md), [lexical-unit terminology](lexical-units.md).
- **Access status:** Every source below was read as a verbatim Consensus abstract (with open-access full-text excerpts where available), labelled **abstract only (Consensus)** under [docs/research/README.md](README.md#evidence-record). Full texts were not opened; do not infer sample details or effects not stated in the abstract.

## Why word definitions alone are not enough

1. **Syntax predicts comprehension beyond vocabulary.** Grammar/syntactic knowledge correlates strongly with L2 reading comprehension alongside vocabulary (Jeon & Yamashita 2014; Choi & Zhang 2018 qualify that the relative weight shifts by proficiency and measure).
2. **Wrong first parses linger.** Even after L2 readers notice a structural cue and re-parse a sentence, the initial wrong "who did what" interpretation often persists (Fujita & Cunnings 2020, 2021; Gerth et al. 2016 in German).
3. **Multiword expressions made of known words hide in plain sight.** Readers understand texts significantly worse when familiar words form idioms or phrasal verbs, and *overestimate* their comprehension (Martínez & Murphy 2011; Tiv et al. 2019). Because they don't notice the unit, they may Define only one word.
4. **Reference and discourse relations.** Resolving pronouns/omitted subjects (Puebla & Felser 2022; Hao & Zhong 2026) and contrastive/causal connectives (Geva 1992; Zufferey et al. 2015) creates comprehension errors even when words are known.

## What non-definition explanations help (and what hurts)

- **Whole-expression glosses beat single-word glosses:** Glossing a full collocation improved comprehension and retention over glossing individual words (Jung et al. 2022).
- **Elaboration matches simplification:** Making roles and relations explicit via paraphrase helps comprehension roughly as much as simplifying the text while keeping authentic input (Yano et al. 1994; Oh 2001).
- **Grammar glosses ≠ automatic comprehension gains:** An L1 grammar gloss improved learning of the target structure but did not raise reading comprehension (Jung 2015).
- **Do not auto-highlight connectives:** Bolding all conjunctions hurt intermediate readers in Geva (1986).
- **No direct outcome evidence for on-demand AI explanations:** Existing work is mostly lexical or descriptive (Lo et al. 2024).

## Reading bottlenecks by LingoMage target language

Modality: **R** reading, **L** listening, **J** judgment/interpretation.

| Language | Best-supported bottlenecks beyond single-word Define | Modality & L1 caveat |
| --- | --- | --- |
| **German** | Object-first sentences where only **case** (not word order) marks subject vs. object (Jackson 2007, 2008); noticing case online still fails to guarantee the right final reading (Gerth et al. 2016). Object pronoun reference (Puebla & Felser 2022). | **R**; stronger bottleneck when L1 lacks case. |
| **English** | **Idioms, fixed phrases, and split phrasal verbs** read literally (Martínez & Murphy 2011; Tiv et al. 2019; Yu et al. 2025); lingering **garden-path** misparses (Fujita & Cunnings 2020, 2021); object relative clauses and pronoun reference (Hao & Zhong 2026; Tajima 2024). | **R**; best-studied target. |
| **Japanese** | **Pre-nominal relative / noun-modifying clauses** (Mitsugi & Shirai 2015; Moritoki Škof 2023); **word segmentation and opaque kanji compounds** for non-kanji learners (Mori & Nagy 1999; Moritoki Škof 2023); **clause order, grammatical morphemes, and omitted subjects** (Santiar et al. 2019; Yamada & Miyamoto 2017). *(Note: kanji readings are already handled by furigana.)* | **R / J**; strongly L1-dependent. Particle errors appeared in listening, while reading was near ceiling for L1 Chinese (Chen 2025). |
| **Russian** | **Object-first (OVS) sentences** and slow **case** processing (Slioussar & Harchevnik 2024; Cherepovskaia et al. 2021); **perfective vs. imperfective aspect** distinctions (Shkurenko & Cele 2022; Barros García et al. 2026). | **R** for OVS/case; **J** (not story reading) for aspect. |
| **Spanish** | **Preterite vs. imperfect** in ongoing states, persistent even at advanced levels (Domínguez et al. 2017); **regular-verb subjunctive** (Fernández Cuenca & Jegerski 2022); **differential object marker *a*** without a doubling clitic (Jegerski 2015); **object clitics in OVS** (Tight 2012; VanPatten & Borst 2012). | **R / J** for aspect, *a*, subjunctive; mostly **L** for OVS clitics. Strongly L1-dependent. |

## Implications for LingoMage (Explain vs Define)

- **Keep Define lexical; use Explain for structure, form-meaning links, and whole-unit meaning:**
  1. **Whole-unit contextual meaning** — catches idioms, phrasal/separable verbs, prefixed verbs, and opaque kanji compounds that single-word Define misses.
  2. **Why this form?** — connects morphology/tense-aspect-mood/case cues directly to the meaning they add in this sentence.
  3. **Who does what?** — resolves role assignment, clause structure, clitics/particles, and omitted subjects/pronouns.
- **State the plain meaning first:** Because wrong initial parses linger (Fujita & Cunnings 2020, 2021), Explain should state *what the sentence means / who did what* plainly rather than only naming a grammar rule.
- **Avoid assuming the learner's L1:** LingoMage knows only the explanation language, not the learner's L1, so prompts should stay L1-neutral and conditional on what was selected.

## Evidence gaps (hypotheses, not findings)

- No reading-comprehension evidence was found here for: German separable verbs, verb-final clauses, or modal particles; Russian motion verbs, participles, or *свой*; Spanish *ser/estar*, *se*, or *gustar*-type verbs; Japanese *wa/ga*, keigo, or sentence-final particles; English articles.
- No study directly compares on-demand structural/pragmatic explanations against lexical definitions in L2 story reading, or tests whether learners reliably notice structural misparses enough to ask.

## Core sources

All records below were read as verbatim Consensus abstracts on 2026-12-07 (`abstract only (Consensus)`).

| Source | DOI | Focus | Modality |
| --- | --- | --- | --- |
| Jeon & Yamashita 2014, *Language Learning* | [10.1111/lang.12034](https://doi.org/10.1111/lang.12034) | Meta-analysis of L2 reading correlates (grammar vs vocabulary) | R |
| Choi & Zhang 2018, *IRAL* | [10.1515/iral-2017-0033](https://doi.org/10.1515/iral-2017-0033) | Systematic review (19 studies) qualifying grammar vs vocabulary weights | R |
| Fujita & Cunnings 2020, *J Memory and Language* | [10.1016/j.jml.2020.104154](https://doi.org/10.1016/j.jml.2020.104154) | Lingering misinterpretation after garden-path reanalysis (L2 English) | R |
| Fujita & Cunnings 2021, *Bilingualism: L&C* | [10.1017/s1366728921000195](https://doi.org/10.1017/s1366728921000195) | Eye-movement follow-up on lingering misinterpretation | R |
| Martínez & Murphy 2011, *TESOL Quarterly* | [10.5054/tq.2011.247708](https://doi.org/10.5054/tq.2011.247708) | Multiword expressions from known words lower comprehension + overestimation | R |
| Tiv et al. 2019, *Frontiers in Psychology* | [10.3389/fpsyg.2019.01733](https://doi.org/10.3389/fpsyg.2019.01733) | Eye tracking of split phrasal verbs in L2 English | R |
| Yu et al. 2025, *Frontiers in Psychology* | [10.3389/fpsyg.2025.1528821](https://doi.org/10.3389/fpsyg.2025.1528821) | Eye tracking of literal bias in L2 English phrasal verbs | R |
| Jung et al. 2022, *IRAL* | [10.1515/iral-2022-0140](https://doi.org/10.1515/iral-2022-0140) | Whole-collocation glosses beat single-word glosses for comprehension | R |
| Jung 2015, *Language Teaching Research* | [10.1177/1362168815571151](https://doi.org/10.1177/1362168815571151) | Grammar glosses helped structure learning, not reading comprehension | R |
| Yano, Long & Ross 1994, *Language Learning* | [10.1111/j.1467-1770.1994.tb01100.x](https://doi.org/10.1111/j.1467-1770.1994.tb01100.x) | Elaborated vs simplified texts (n = 483) | R |
| Oh 2001, *TESOL Quarterly* | [10.2307/3587860](https://doi.org/10.2307/3587860) | Elaboration matched simplification while preserving authentic input | R |
| Geva 1986, *TESL Canada Journal* | [10.18806/tesl.v3i0.996](https://doi.org/10.18806/tesl.v3i0.996) | Bolding all conjunctions hurt intermediate L2 readers | R |
| Jackson 2007, *Modern Language Journal* | [10.1111/j.1540-4781.2007.00588.x](https://doi.org/10.1111/j.1540-4781.2007.00588.x) | L2 German case vs word order in object-first sentences | R |
| Jackson 2008, *Language Learning* | [10.1111/j.1467-9922.2008.00481.x](https://doi.org/10.1111/j.1467-9922.2008.00481.x) | Intermediate vs advanced L2 German case sensitivity | R |
| Gerth et al. 2016, *Int J Bilingualism* | [10.1177/1367006915604401](https://doi.org/10.1177/1367006915604401) | Noticing German case online did not ensure right final reading | R |
| Puebla & Felser 2022, *Discours* | [10.4000/discours.11720](https://doi.org/10.4000/discours.11720) | Object pronoun resolution in L2 German | R |
| Hao & Zhong 2026, *IRAL* | [10.1515/iral-2025-0185](https://doi.org/10.1515/iral-2025-0185) | Pronoun resolution and syntactic role in L2 English | R |
| Zufferey et al. 2015, *Second Language Research* | [10.1177/0267658315573349](https://doi.org/10.1177/0267658315573349) | Discourse connective sensitivity and L1 transfer | R |
| Mitsugi & Shirai 2015, *J Japanese Linguistics* | [10.1515/jjl-2015-0102](https://doi.org/10.1515/jjl-2015-0102) | Pre-nominal relative clauses in L2 Japanese | R |
| Moritoki Škof 2023, *Acta Linguistica Asiatica* | [10.4312/ala.13.1.35-52](https://doi.org/10.4312/ala.13.1.35-52) | Word segmentation, kanji compounds, noun-modifying clauses in JFL | R |
| Mori & Nagy 1999, *Reading Research Quarterly* | [10.1598/rrq.34.1.5](https://doi.org/10.1598/rrq.34.1.5) | Combining kanji components with context for compound meaning | R |
| Chen 2025, *Linguistics* | [10.1515/ling-2023-0225](https://doi.org/10.1515/ling-2023-0225) | L2 Japanese OSV particles: hard in listening, near ceiling in reading | L, R |
| Slioussar & Harchevnik 2024, *Frontiers in Psychology* | [10.3389/fpsyg.2024.1344366](https://doi.org/10.3389/fpsyg.2024.1344366) | L2 Russian OVS reading times and accuracy | R |
| Cherepovskaia et al. 2021, *Frontiers in Psychology* | [10.3389/fpsyg.2021.652463](https://doi.org/10.3389/fpsyg.2021.652463) | L2 Russian case processing speed and accuracy | R |
| Shkurenko & Cele 2022, *RumeliDE* | [10.29000/rumelide.1222381](https://doi.org/10.29000/rumelide.1222381) | L2 Russian perfective/imperfective interpretation | J |
| Domínguez, Arche & Myles 2017, *Second Language Research* | [10.1177/0267658317701991](https://doi.org/10.1177/0267658317701991) | L2 Spanish preterite vs imperfect in ongoing contexts | J |
| Fernández Cuenca & Jegerski 2022, *SSLA* | [10.1017/s027226312200016x](https://doi.org/10.1017/s027226312200016x) | L2 Spanish subjunctive eye tracking (irregular vs regular verbs) | R |
| Jegerski 2015, *Second Language Research* | [10.1177/0267658314563880](https://doi.org/10.1177/0267658314563880) | L2 Spanish differential object marker *a* | R |
| Tight 2012, *SHLL* | [10.1515/shll-2012-1133](https://doi.org/10.1515/shll-2012-1133) | L2 Spanish OVS clitics and word order | L |
| Lo et al. 2024, *Smart Learning Environments* | [10.1186/s40561-024-00342-5](https://doi.org/10.1186/s40561-024-00342-5) | Systematic review of 70 ChatGPT ESL/EFL studies (only 2 on reading) | — |
