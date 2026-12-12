# Level descriptions for story generation

- **Question:** What evidence supports short level descriptions for German, Japanese, Russian and Spanish, and how strongly may they be presented?
- **Reviewed:** 2026-10-10. Scoped review via Consensus.
- **Access:** Consensus records and abstracts; full text not inspected.
- **Informs:** [PED-001](../pedagogy/PED-001-learner-self-report.md), [PED-004](../pedagogy/PED-004-level-guided-generation.md).

## Conclusion

Describing observable text features per level (familiarity and concreteness; sentence connection and common forms; broader structures and precise vocabulary) is a reasonable design assumption. The evidence does not show that any set of app bands corresponds to validated proficiency levels, predicts ability or causes learning; CEFR levels themselves have contested empirical grounding. Direct evidence is limited for Japanese and absent here for Russian and Spanish. Never call app labels certified-aligned or infer a learner's level from a selection. Generated language must be evaluated per language and task with human review.

## Sources

1. **Ågren, Bardel & Sayehli (2025)**, "Developing measures of beginner language proficiency in French, German, and Spanish in the Swedish school context", *The Language Learning Journal*. [DOI](https://doi.org/10.1080/09571736.2025.2564704). Written C-test for 144 Swedish 15-year-olds; sensitive to variation among beginners; cross-language interpretation changed with scoring method. School learners and written tests, not generation, Japanese or Russian.
2. **Hulstijn (2014)**, "The Common European Framework of Reference for Languages: A challenge for applied linguistics", *ITL – International Journal of Applied Linguistics* 165, 3–18. [DOI](https://doi.org/10.1075/itl.165.1.01hul). Argues CEFR levels lack empirical support from language-use data and conflate proficiency, development, intellectual ability and communicative vs linguistic competence. Caution against treating labels as measurements.
3. **Tominaga (2014)**, "Validating the scoring inference of the Japanese OPI ratings: The use of extended turns, connective expressions, and discourse organization" ([record](https://consensus.app/papers/validating-the-scoring-inference-of-the-japanese-opi-tominaga/f1d5fb9897375af09c94390318fc436c/)). Conversation analysis of 15 Japanese OPIs: higher levels used connectives more effectively; text-type descriptions did not always match performance, especially lower intermediate. Small oral sample.
4. **Eda, Itomitsu & Noda (2008)**, "The Japanese Skills Test as an on-demand placement test: Validity comparisons and reliability", *Foreign Language Annals* 41, 218–236. [DOI](https://doi.org/10.1111/j.1944-9720.2008.tb03290.x). Validity and reliability for one placement test in a nine-week intensive program (first vs second year). A specific test and context.

## C1 and C2

Consensus follow-up on 2026-12-07. Access: publisher abstract via Crossref, except the CEFR Companion Volume (2018 text read), Webb et al. (open full-text excerpts) and sources marked *provisional* (abstract seen only in a Consensus record). Keys are in [references.bib](references.bib).

### How the levels differ

- [CEFR Companion Volume](https://rm.coe.int/cefr-companion-volume-with-new-descriptors-2018/1680787989), reading as a leisure activity: C1 reads contemporary standard-language literature with little difficulty and other literature with rereading and reference tools; C2 reads virtually all forms, classical or colloquial, appreciating subtle style and implicit meaning.
- Hulstijn (2014, `hulstijn2014CefrChallenge`, [DOI](https://doi.org/10.1075/itl.165.1.01hul)) quotes the CEFR: C2 is not native or near-native competence; many native adults never reach C1 or C2.
- Peña Jiménez et al. (2019, `penaJimenezEtAl2019DeleC2`, [DOI](https://doi.org/10.7764/onomazein.46.05), *provisional*): 176 Spanish university students; the authors conclude that the DELE C2 reading test is too hard even for them. One exam, since revised.
- Uchida et al. (2024, `uchidaEtAl2024SentenceProfile`, [DOI](https://doi.org/10.1075/itl.22018.uch)): in 7,511 graded English sentences, sentence length, sentence depth and word difficulty did not separate C1 from C2; word length separated adjacent levels.
- Paquot (2019, `paquot2019Phraseological`, [DOI](https://doi.org/10.1177/0267658317694221)): word-combination measures separated B2, C1 and C2 English writing; syntactic and lexical ones did not. Production, not reading.
- Webb et al. (2025, `webbEtAl2025CoverageRevisited`, [DOI](https://doi.org/10.64152/10125/67517)): 94 advanced readers understood a story no worse at 90% than at 98% known words; better at 100% than at 90–95%.

### From evidence to the C2 prompts

| Prompt rule | Support | Not shown |
| --- | --- | --- |
| Any voice and register (writer, plan) | CEFR C2 reading descriptor | That voice improves learning |
| Meaning left unsaid | CEFR C2 descriptor | That unstated meaning suits C2 more than C1: C1 also reads implicit attitudes |
| No obscure words or sentences stretched for effect | Uchida et al.; Webb et al. | Uchida et al. is English only |
| Ceiling: an educated native adult reads it without a dictionary | Hulstijn; Peña Jiménez et al. | Where the ceiling lies for a generated story |
| The app suggests the voice | Thennal & Hatzel (2026, `thennalHatzel2026SameStories`, [DOI](https://doi.org/10.48550/arxiv.2606.17350), *provisional*, preprint): AI stories resemble each other, and asking a model to avoid this barely helps. Wan & Kalman (2026, `wanKalman2026Personas`, [DOI](https://doi.org/10.1016/j.chbah.2026.100289), *provisional*): varied personas kept plots diverse | Anything about language learners |
| Later chapters keep the voice | Chen et al. (2023, `chenXuLv2023NarrativeVoice`, [DOI](https://doi.org/10.1080/0163853x.2023.2260247), *provisional*): moving from first to third person slowed reading | Second-language readers or switches between chapters |

### Register by language

Each language's C2 guide names where register can show. These sources show that such choices carry social meaning or are hard for learners; none compares C1 with C2.

- **English:** Ellis et al. (2020, `ellisEtAl2020Irony`, [DOI](https://doi.org/10.1016/j.pragma.2020.11.003), *provisional*): 112 Chinese university students recognized irony markedly less often than 24 native speakers, with no such gap on literal items. Irony stands in for understatement and hedging here; those were not tested.
- **German:** *du* and *Sie* are ambiguous and develop slowly in classroom learners (Belz & Kinginger 2003, `belzKinginger2003AddressForms`, [DOI](https://doi.org/10.1046/j.1467-9922.2003.00238.x)); after instruction, beginner and intermediate learners moved from rules of thumb to what each choice can mean (Kuepper & Feryok 2020, `kuepperFeryok2020DuSie`, [DOI](https://doi.org/10.1558/lst.37359)). Modal particles are hard because their meaning depends on context (Möllering 2001, `moellering2001ModalParticles`, [DOI](https://doi.org/10.64152/10125/44570), *provisional*). No source found for reported-speech subjunctive.
- **Spanish:** in 224 interviews from north-central Spain, speakers switched between *tú* and *usted* with the same person in 42, for reasons including an uncomfortable topic or social distance, but also hesitation (Sampedro Mella 2022, `sampedroMella2022Alternancia`, [DOI](https://doi.org/10.25115/oralia.v25i1.8391)). Native speech, one region of Spain; not evidence for Chilean usage.
- **Russian:** Moskver (2008, `moskver2008RegisterGenre`, [DOI](https://doi.org/10.1111/j.1944-9720.2008.tb03282.x), *provisional*) proposes register and genre as the focus of courses for advanced learners. A course design, not a trial; no source found for address forms, particles or aspect.
- **Japanese:** plain and polite styles index social meanings that native speakers shift to create, and five learners' use changed during a year in Japan (Iwasaki 2010, `iwasaki2010StyleShifts`, [DOI](https://doi.org/10.1093/applin/amn047), *provisional*). Role language identifies character types; a small group of learners knew it mostly from manga and anime (Kato 2019, `kato2019Yakuwarigo`, [DOI](https://doi.org/10.25949/19441742), *provisional*). Japan's [Reference Framework](https://www.bunka.go.jp/koho_hodo_oshirase/hodohappyo/93463101.html) reaches C2; the JLPT's own [CEFR reference](https://jlpt.jp/e/about/cefr_reference.html) stops at C1.

No study found compares C1 and C2 texts in German, Russian or Japanese, or tests C2 teaching methods.

### Narrator variety below C2

Not adopted. No study found tests narrator variety for adult learners.

- Oikawa & Uchihara (2026, `oikawaUchihara2026ContextualDiversity`, [DOI](https://doi.org/10.1017/s0272263126101818)): 124 Japanese learners of English; varied genres and topics helped delayed meaning recognition, more so with larger vocabularies, and may harm weaker learners. Narrators were not varied.
- Panchal (2026, `panchal2026PointOfView`, [DOI](https://doi.org/10.3389/flang.2026.1813257)): 115 primary-school learners of English; third person had a modest overall advantage, first person helped inference.
- Hartung et al. (2016, `hartungEtAl2016Pronouns`, [DOI](https://doi.org/10.1371/journal.pone.0154732), *provisional*): first person increased readers' immersion in fiction. Not language learners.

Learners can already ask for a voice in the story brief.

## Past forms at A2 and N4

Consensus follow-up on 2026-12-12. Access: parts of the full text for the first two sources, abstracts for the others. Every A2 and N4 guide names common past forms, so that stories can tell what has happened. The evidence is about textbooks, graded texts and learners' own language, not about how well A2 readers follow past narration.

- **German:** beginner textbooks start with the present, then add the perfect and the simple past within A1–A2 (Tammenga-Helmantel & Maijala 2018, [DOI](https://doi.org/10.1515/iral-2015-0070)). In graded texts, the perfect of basic verbs marks the easier ones, about A2 (Löfflad et al. 2026, [record](https://consensus.app/papers/details/w:0b65b4cc-e4c0-4d6b-949c-8df4473c76c5/)). Producing these forms comes later: 59 Finnish students mastered the perfect in speech only from B1 (Lahti 2017, [record](https://consensus.app/papers/details/w:bdecf916-ae9c-4c1a-9702-864a67fe668b/)). Most of 32 A2 learner texts had no verb-final clause (Wisniewski 2020, [record](https://consensus.app/papers/details/w:cecbbdca-666b-494f-810a-b289f7f4230e/)), hence short subordinate clauses.
- **Spanish:** three textbooks teach three past tenses at A1–A2 (Gómez-Pablos 2022, [record](https://consensus.app/papers/details/w:9709fe6c-dd08-448d-b427-bea08183bae2/)).
- **Japanese:** past activities already appear in 37 N5 practice texts (Putri et al. 2025, [record](https://consensus.app/papers/details/w:f58c92ef-c48c-407b-ab3d-254d3ddccab0/)).
- **Russian, English:** no source found on the level at which past forms suit readers; the guides follow the other languages.

## Applied design

2026-10-10: Beginner/Intermediate/Advanced with per-language English descriptions (Japanese accounting for kana, kanji and readings; Russian Cyrillic; Spanish broadly understandable). Replaced 2026-10-13 by PED-004 standardized targets with app-authored guides in `data/learning-profiles.json`; the same limits apply.
