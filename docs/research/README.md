# Research and evidence policy

LingoMage's learning design should be grounded in research. That does not mean
every product default is a proven intervention or that generated stories have
demonstrated learning effectiveness.

## Research workflow

1. State a focused question and identify the relevant language, proficiency,
   learner population, and learning outcome.
2. Search the scientific literature to find and cross-check research, then inspect original publications. Any scholarly index will do, such as OpenAlex or Consensus; record which one and the query. Search tools and their summaries are discovery assistance, not evidence. A literature search is required before adopting a new or materially revised research claim (see [learning change policy](#learning-change-policy)).
3. Prioritize relevant reviews and well-designed primary studies; consider
   contradictory findings and limits to applicability.
4. Record the evidence before turning it into a learning rule.
5. Link the resulting decision to the relevant language file or shared product requirement.

## Evidence record

Use [references.bib](references.bib) for shared bibliographic metadata and stable citation keys. Link implemented choices from the [pedagogical decision log](../pedagogy/README.md); research reviews retain study findings and access limitations. Every key in it is cited somewhere in `docs/`, so grepping a key finds where it is used. Some older review notes still cite sources by link only. Where volume, issue, pages or an access date could not be confirmed, the record says so in its `note` field instead of guessing.

Add a Markdown record under this directory for each reviewed topic. Include:

- Research question and review date.
- Authors, year, title, publication, DOI, and source link.
- Access level: full text, abstract only (publisher, Crossref or verbatim Consensus abstract), metadata only, secondary summary (for example an AI-generated Consensus synthesis where the abstract itself was not read, which stays provisional and is not adopted evidence) or unverified. Never infer sample, design or metadata that was not seen.
- Study design, sample, languages, proficiency, intervention, comparison, and outcomes.
- Relevant findings and methodological limitations.
- Applicability to LingoMage; distinguish direct evidence from extrapolation.
- Related design decision and unresolved questions.

Do not infer causal effects from correlational studies or transfer findings from
one language, learner population, or reading intervention without qualification.
Document AI-generated text quality separately from evidence of learning gains.

## Learning change policy

Any change to learning behavior (prompts, reading support, difficulty, a new activity) records in its PED decision or the [future directions](../product/future-directions.md):

- the evidence relied on, with stable bibliography keys and DOI links, and author/year at the claim;
- the assumptions that are product choices rather than findings;
- the intended learning outcome and how it would be evaluated (see the [evaluation gates](../evaluation/learning-evaluation-plan.md#evaluation-gates): reviewed quality, comprehension, delayed retention and transfer are different things, and AI scoring is not proof of learning);
- the conditions under which the decision will be revisited.

Before adopting a new or materially revised research claim, verify it with a search of the scientific literature, including contradictory findings and applicability gaps, then inspect the original abstract (including verbatim abstracts in a scholarly index) or full text. If no scholarly index can be searched, adoption is blocked: record the gap; a general web search or a model's own knowledge does not replace the check. AI-generated summaries without reading the abstract remain provisional secondary summaries and may be cited only with that label.

Review is due when relevant feature work starts, when major new evidence appears, or when an evaluation contradicts a recorded decision. Keep existing bibliography keys stable; add new keys rather than renaming.

## Audit of a candidate synthesis

On 2026-10-19 a user-supplied ChatGPT conversation (a ranked summary of adult L2 methods, with effect sizes blank in the accessible page) was audited against the original sources. It is untrusted candidate material, not evidence, and its ranking is not the roadmap ranking.

| Candidate claim | Audit result |
| --- | --- |
| Spacing: medium-to-large, 48 experiments, 3,411 participants; longer spacing better at delay; equal and expanding similar | Matches the abstract of `kimWebb2022SpacedPractice`; moderators and counter-signals add important limits ([review](spaced-review.md)) |
| Rice & Tokowicz: retrieval plus elaboration beats memorizing translations | Consistent with the abstract (spaced retrieval or user-generated elaboration); laboratory, adult, abstract only |
| Explicit instruction: 28 reports, 3,754 learners, substantial benefit | Matches `liSun2024ExplicitInstruction` (published in the 2024 issue); outcome-measure type moderated effects |
| Extensive reading: small-to-medium benefits across domains | Matches the abstract of `sangersEtAl2025ExtensiveReading`; omitted that effects were larger with limited text choice and accountability; "gradual challenge" has no support in the abstract. A separate, earlier analysis (`hamada2020ExtensiveReadingBias`) found smaller estimates after accounting for selection bias; it does not reanalyze the 2025 synthesis |
| Corrective feedback: 33 studies, medium effect that persists, implicit better maintained | Matches the abstract of `li2010CorrectiveFeedback`; lab, short-treatment and foreign-language-context effects were larger |
| Task-based conversation/writing: large effect, 52 studies | Mischaracterized: it is a program-implementation meta-analysis (d = 0.93) that was reanalyzed to g = 0.61 and described as not yet ripe for relative comparisons |
| Dialogue systems: moderate speaking effect, not equal to human tutors | Effect (g = .61, 16 studies) matches; the article reports no human-tutor comparison and most systems were not generative AI |
| Combination of methods beats any single method; ranking of methods; 60-minute split | Unsupported: no reviewed source compares combined with single methods or tests that allocation. Not repeated in product guidance |
| Learning styles, universal best app | Not relevant; not used |

A second audited excerpt (a research summary on retention, transfer and spontaneous production, with "long-term" labels, a qualitative strength table and an immediate/4-week/3-month design suggestion) is audited in [outcomes and measurement](measuring-learning.md#audit-of-the-supplied-evidence-excerpt). Effect sizes from unlike study pools or metrics (d, g, r, percentage gains) are never compared directly in project documents.

## Research index

Each review states its question, review date, access level for every source and
the decision it informs. Add new reviews to the matching row. Reviews are scoped,
not systematic, unless a review says otherwise.

| Topic | Review | Decision it informs |
| --- | --- | --- |
| Learner self-report and levels | [Reading self-assessment](self-assessment.md), [level descriptors](level-descriptors.md) | [PED-001](../pedagogy/PED-001-learner-self-report.md) |
| Generation at a target level | [Level-guided generation](level-guided-generation.md), [level indicators](level-indicators.md), [story measures](story-measures.md), [measuring level fit against published texts](level-fit-measure.md) | [PED-004](../pedagogy/PED-004-level-guided-generation.md) |
| Grammar by language and level: curricula, exam lists and studies | [Grammar by language and level](grammar-by-level.md), [draft goals](grammar-goals-draft.md) (not reviewed by teachers) | [PED-004](../pedagogy/PED-004-level-guided-generation.md) |
| Communicative goals by level in curricula | [Communicative goals by level](communicative-goals.md) | [PED-004](../pedagogy/PED-004-level-guided-generation.md) |
| Topics by level in curricula and exams, and offering topics to choose from | [Topics by level](topics-by-level.md) | [PED-011](../pedagogy/PED-011-story-ideas.md) |
| Quality of generated stories for learners: level fit, cohesion, naturalness, engagement, structure, emotion, and how to judge them reliably | [Learner text quality](learner-text-quality.md), [story quality](story-quality.md), [judging text quality](quality-judging.md) | [Text quality measures](../evaluation/generation-tests/text-quality-measures.md) (definitions; judge questions not yet validated) |
| Reading support, glossing, extensive reading and repeated encounters | [Reading and glossing](reading-and-glossing.md), [lexical-unit terminology](lexical-units.md) | [PED-002](../pedagogy/PED-002-contextual-reading-support.md) |
| Beyond-definition reading explanations: syntax, reference, connectives, multiword units, aspect and implied meaning per language | [L2 reading explanations](l2-reading-explanations.md) (provisional, Consensus records only) | [PED-002](../pedagogy/PED-002-contextual-reading-support.md) Explain and Define (no change yet) |
| Story memory: rolling summaries, compaction, event importance and graph structure | [Story memory](story-memory.md) | [PED-003](../pedagogy/PED-003-story-memory-and-paths.md) |
| Lookups, probable-reading exposure and learner modeling | [Consultation signals](consultation-signals.md) | [PED-005](../pedagogy/PED-005-consultation-signals.md) |
| Reading time as a sign of text difficulty | [Reading time and difficulty](reading-time-difficulty.md) | [PED-005](../pedagogy/PED-005-consultation-signals.md) (data collection only) |
| Spaced retrieval and review (only optional revisit cards) | [Spaced review](spaced-review.md) | [PED-009](../pedagogy/PED-009-revisit-cards.md), [future directions](../product/future-directions.md) |
| Progress displays, goals, streaks and returning | [Learner motivation](learner-motivation.md) | [PED-008](../pedagogy/PED-008-weekly-reading-rhythm.md), [PED-009](../pedagogy/PED-009-revisit-cards.md) |
| Explicit instruction, corrective feedback, listening and production (not implemented) | [Instruction, feedback, listening and production](instruction-feedback-listening-production.md) | [Future directions](../product/future-directions.md) |
| Retention, transfer, spontaneous production and measurement (not implemented) | [Measuring learning](measuring-learning.md) | [Learning evaluation plan](../evaluation/learning-evaluation-plan.md) |
| Long-term product direction | [Future directions](../product/future-directions.md) | Horizons |

Starting publications for glossing and incidental vocabulary learning:

- [How do different forms of glossing contribute to L2 vocabulary learning from reading?](https://doi.org/10.1017/S0272263119000688)
- [How effective is second language incidental vocabulary learning? A meta-analysis](https://doi.org/10.1017/S0261444822000507)

Research on reading and glosses does not by itself establish that LingoMage's
AI-generated beginner stories improve retention. Specific learning claims require
appropriate evidence, and app-specific effectiveness remains untested.
