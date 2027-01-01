# Japanese

Shared rules: [languages README](README.md).

## Current requirements

- N5 favors basic kanji, non-past forms, short sentences and consistent speech style. N4 uses common past forms and allows simple verb links. Both keep omitted subjects easy to recover, also in dialogue ([evidence](../research/level-descriptors.md#constructions-that-hinder-readers)). See [beginner editing](../pedagogy/PED-004-level-guided-generation.md).
- **Polite (`です/ます`) vs plain style left unspecified (owner decision, 2026-12-29):** prompts intentionally do not force `です/ます` or plain narration at N5 or N4. In practice, narration stays consistent (0 mixed-narration errors across 105 GPT-6.2 Sol N5/N4 stories and 12 benchmark scenes across Sol and Gemini 4 Neon), N5 narration defaults almost always to `です/ます` (56/59 on Sol; 6/6 in benchmark `2026-12-29.1`), N4 narration varies by model (44/46 plain on Sol; 3/3 polite on Gemini), and dialogue naturally uses casual plain forms between friends/family and polite forms with strangers or shopkeepers. Plain narration at N4 or casual dialogue at N5/N4 is expected and not a politeness/keigo defect; do not add a constraint unless learner evidence shows a problem ([evidence](../research/level-guided-generation.md#japanese-polite-and-plain-style-at-n5-and-n4-2026-12-29)).
- **Furigana shown by default** (product requirement): kana readings above the kanji they annotate; hiragana and katakana for the rest; kanji are preserved (a kana-only rewrite or a glossary reading does not satisfy the requirement). The reader shows furigana on the chapter title as well as the story. Learners can turn furigana off for both in the reader's Aa panel; the choice is saved in `readingPreferences`. Supporting the display is a product decision, not a claim about its learning effect.
- **C2 above N1** (product decision, 2026-12-07): Japan's [Reference Framework](https://www.bunka.go.jp/koho_hodo_oshirase/hodohappyo/93463101.html) describes Japanese from A1 to C2, and the JLPT's CEFR reference stops at C1. The app shows it as N1+ (owner decision, 2027-01-01), which fits the N levels beside it without naming a JLPT test that does not exist, as N0 would. Saved stories, prompts and these docs keep the ID C2; every screen that prints a level goes through `levelName` (`js/core/story-ideas.js`) or the level's label. N1 asks for nuance and implied meaning; C2 adds what a change of register reveals ([PED-004](../pedagogy/PED-004-level-guided-generation.md)). Its register resources include plain and polite style (Iwasaki 2010, `iwasaki2010StyleShifts`, provisional) and role language (Kato 2019, `kato2019Yakuwarigo`, provisional). No study tests this division. Sources and limits: [register by language](../research/level-descriptors.md#register-by-language).
- **Story ideas in kanji or kana** (product requirement): a Japanese idea picked in Create starts in kanji at every level, and the learner can switch its words to kana, spaced by phrase, and back. The choice is saved in `readingPreferences.kanaIdeas`. The learner's own words stay as typed. The request always carries the idea in kanji, so that kana is not read as a spelling mistake, and the story's script does not change.
- **No romaji** anywhere in stories or examples. Kana literacy is assumed at every level; kanji familiarity is described by the level.
- **Canonical text vs annotations:** canonical title and story are stored as plain strings; `titleSegments`/`storySegments` are ordered `{text, reading}` annotations for display. Selection, glossary matching, copy, speech and accessibility use canonical text. Concatenated segment text must reproduce canonical text exactly.
- **Reading placement:** readings only on contiguous kanji runs, whole compounds kept together (学校/がっこう); kana, okurigana, punctuation and whitespace unannotated (行/い + きます; 食/た + べ + 物/もの). Katakana anchors may match their hiragana equivalents during alignment.
- **Example highlights:** Japanese examples anchor highlights in canonical sentence text before furigana is added. A saved three-character highlight shifted one character to the right of a quoted という selection is corrected at display time when the sentence has that construction.
- **App-owned readings stage:** after canonical prose and notes validate, the app scans code points by the Han script property, extracts contiguous kanji runs from title, story or example sentences with unique occurrence IDs, section, UTF-16 offsets and context (repeated spellings get separate IDs for contextual pronunciation), and asks the model only for kana readings. It requires exactly one valid nonempty kana reading per ID, rejects missing, duplicate or unknown IDs, aligns readings against the fixed written text, and builds segments itself. Missing, invalid or ambiguous alignments reject the stage without automatic retry or partial saving. Kana-only content skips the call. Glossary popover headwords are not annotated.
- **Legacy display normalization:** saved annotations (including sentence-wide readings) are normalized for display only when alignment is unique; ambiguous ones keep their original display. Stored data and provenance are unchanged.
- **Story memory budgets:** chapter pieces for summaries and the recent prose sent to the writer are budgeted in estimated tokens, counting kana, kanji and CJK punctuation as one each, so a Japanese piece holds about 2000 characters (German about 8000) and ends at 「。！？」 without needing a following space ([PED-003](../pedagogy/PED-003-story-memory-and-paths.md)).
- **Warm-up readings** ([PED-006](../pedagogy/PED-006-vocabulary-warm-up.md)): plan headwords with kanji carry a model-written hiragana reading for the waiting card's flip cards, placed over the kanji only with the reader's alignment (買/か + う). A missing or non-kana reading shows the headword without furigana; the reader's furigana setting applies. Warm-up audio uses the whole-headword reading even when furigana is hidden, with the written headword as the fallback.
- **Reader:** each annotated segment stays together at line breaks with room for the reading; scalable text must not clip annotations; screen readers must not repeat content. Glossary entries with kanji include the kana reading and a contextual English meaning.
- **Vocabulary notes at Standard and More** ([PED-002](../pedagogy/PED-002-contextual-reading-support.md)): case and topic particles (は, が, を, に, で, と, も, の, へ, から, まで), the copula だ/です, polite ます endings and the demonstratives これ/それ/この/その are not noted on their own; their role is explained inside the noted word's note (a verb note names its ます form). Content words, including the most basic nouns and verbs at N5, are noted.

## Rationale and limits

- Model-controlled segmentation was unreliable (see Earlier designs); app-owned extraction removes model control of boundaries and kana/kanji classification. It costs one extra inference call when kanji are present. It does not certify that a supplied pronunciation is correct.
- Annotating only kanji runs follows the standard display convention and avoids implying kana should be read twice; it is a correctness choice, not a measured learning benefit.

## Earlier designs

- **Android prompt 2026-10-09.1–.2:** 8–12 short sentences, polite です/ます, every kanji annotated in one model response. Version .1 allowed readings over whole inflected words (行きます/いきます); the learner found this looked like double reading, so .2 annotated only kanji runs.
- **2026-10-09.3:** removed the duplicate model-generated `text`/`title` copy; canonical text was concatenated from segments so the two could not disagree.
- **2026-10-09.4:** complete examples, required `reading` on every segment, NFC and whitespace trimming, distinct diagnostics for missing, non-kana and oversized segments.
- **2026-10-09.5:** a device error showed the model grouping 駅 with kana (`ホテルは駅`) and omitting its reading even with stronger prompts. Generation split into canonical generation plus app-extracted kanji readings, the basis of the current stage.
- **App² 2026-10-12.3:** returned to one request with app-side alignment; superseded by the current separate readings stage (2026-10-12.4).
- **2026-10-10:** three broad reading bands with free-text self-assessment; replaced by PED-004 standardized targets (2026-10-13).

## Open questions

- Which kana and kanji knowledge each level should assume.
- Which grammar and lexical constraints give readable beginner prose without unnatural Japanese (grammar lists: [evidence so far](../research/grammar-by-level.md)).
- How compounds and inflections should connect to learner-chosen vocabulary.

## Content review criteria

Contextual kana readings, kanji-to-reading alignment, natural script use, glossary accuracy, grammar and readability for the level; multi-character compounds, punctuation, long annotations, wrapping and large fonts on a device. Record reviewer qualifications and unresolved issues.
