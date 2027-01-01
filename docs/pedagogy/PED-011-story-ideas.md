# PED-011: Story ideas for each level

- Date: 2026-12-31
- Status: implemented
- Scope: all learners and target languages; Create
- Evidence basis: product requirement; themes from published curricula; no direct evaluation

## Decision and learner need

A learner without an idea met an empty field. The owner asked for a wide range of topics per level, matching what learners are expected to handle, with a few to choose from.

- **Three ideas for the chosen level**, each from another theme, and a way to see others. All are shown once before any returns, and ideas that already became a story on this device, in the App language or the language being learned, are left out while others remain.
- **Ideas come before the story field.** A picked idea fills the field in the language being learned, and the learner makes it personal from there, in any language. The ideas stay visible with the picked one marked, so its meaning in the App language stays in view.
- **An idea replaces the learner's own text**, which comes back with one tap until they edit the field.
- **The level of the ideas is the level of the story**, chosen in one place. Changing it, or asking for other ideas, leaves the field as it is.
- **One list for all languages**, with 24 ideas each at A1, A2 and B1, 18 at B2 and 15 each at C1 and C2. N5 to N1 use the lists of A1 to C1; Japanese C2 uses C2.
- **A1 to B1 are concrete situations; B2 to C2 are more abstract.** Up to B2 the themes come from the curricula. At C1, where few are named, and C2, where none are, they are mostly our choice.
- **The cards follow the App language**, like the rest of the interface. An idea the learner has not edited follows a change of the language being learned.

They are presented as ideas for a level, never as a syllabus, a requirement or something the learner should know.

## Evidence and limits

Full notes: [topics by level](../research/topics-by-level.md).

- Curricula and exams agree on the themes at A1 to B1, less from B2. They describe what learners should cope with, not which stories help.
- Interest helped vocabulary learning (`leePulido2016TopicInterest`, [DOI](https://doi.org/10.1177/1362168816637381)), but its effect on comprehension is mixed (`carrellWise1998PriorKnowledge`, [DOI](https://doi.org/10.1017/s0272263198003015)), and chosen texts were not understood better than assigned ones in a small study (`deloachEtAl2026StudentChoice`, [DOI](https://doi.org/10.1080/02702711.2026.2614447)).
- More options do no harm on average (`scheibehenneEtAl2010ChoiceOverload`, [DOI](https://doi.org/10.1086/651235)), but weigh more on people who do not know what they want (`chernevEtAl2015ChoiceOverload`, [DOI](https://doi.org/10.1016/j.jcps.2014.08.002)), which describes this learner.
- Examples can narrow people's own ideas (`sioEtAl2015Fixation`, [DOI](https://doi.org/10.1016/j.destud.2015.04.004)). Hence few at a time and varied themes. Offering them before the learner's own text, as the owner chose, may add to this effect.

Assumptions: the number three, the wording of each idea, the C1 and C2 themes, one list for all languages and regions, and the match between JLPT and CEFR levels. No teacher has reviewed the list. The translations were written by Claude Opus 5.6 and have not been checked by native readers, which matters more now that learners read them as the language they are learning. That starting from a sentence in that language leads learners to write more in it is also an assumption, and an idea's wording is not fitted to the level.

## Implementation

`js/core/story-ideas.js` holds the ideas by level and theme and chooses among them; `js/screens/story-ideas.js` shows them. The wordings in the language being learned are those of its interface catalog, so no request is made. The idea is sent as the story's topic, exactly as if typed, so prompts and provenance do not change. Nothing about which ideas were shown is saved.

## Alternatives and revisit conditions

- **Ideas written by the AI:** could draw on the learner's stories, but cost a request and a wait before the first story.
- **A browsable list of all topics:** more to read for someone who wants a quick start.

Revisit if stories from an idea miss their level more often than others, if stories from one idea resemble each other too much, if learners rarely use the ideas, or if a teacher finds ideas at the wrong level. The intended outcome is starting a story more easily, not learning more; evaluation is pending.

## Decision history

- 2026-12-31: implemented at the owner's request, with three ideas that left once the learner wrote.
- 2027-01-01: four ideas that stay visible, with undo, the level chosen on the same screen instead of in a sheet, and a drawing for each idea, at the owner's request. The drawings are by GPT-6.3 Astra.
- 2027-01-01: ideas first, then the learner's own words, starting from the idea in the language being learned, at the owner's request.
- 2027-01-01: Japanese ideas can be switched between kanji and kana, kanji first at every level, at the owner's request ([Japanese](../languages/japanese.md)). The kana versions were written by Claude Opus 5.6 and have not been checked by a native reader.
- 2027-01-01: a picked idea is only marked among the others, instead of opening in a card of its own with language and level folded away, at the owner's request: the whole screen moved.
- 2027-01-01: three ideas instead of four: one swipe shows them all on a phone, they fit side by side on wide screens, and every level's list divides into even rounds.
