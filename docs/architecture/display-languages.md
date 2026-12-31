# Display languages

The interface is available in English, German, Spanish, French, Japanese and Russian (`DISPLAY_LANGUAGES` in `js/core/i18n.js`). The preferences are App language (Settings → Language) and Explanation language (Settings → My languages), a default plus an optional choice in each language:

| Preference | Field in `data/settings.json` | Covers | Absent means |
| --- | --- | --- | --- |
| App language | `appLanguage`: a language code, or `auto` for the phone's language | Everything the app itself says | English (installs from before the preference). New installs are seeded with `auto`, and the [first launch](../../DESIGN.md#first-launch) asks |
| Explanation language (default) | `explanationLanguage`: a language code, or `app` | AI-written notes, explanations, plan meanings and translations, from the next request on | Same as App language |
| Explanation language (one language) | `explanationLanguages`: a map from the base code of the language being learned (`es` for every region) to a language code | The same, for that language; kept after Stop learning | The default |

Standalone connection rows use the app language. Native credential and permission dialogs, App² screens, the device translator and story text are not affected.

## Interface wording

- **The English wording is the key.** Code calls `t()` (or `tn()` for counted text) with the English text; `js/i18n/<code>.js` maps it to the translation. Missing wording falls back to English. Changing English wording therefore means renaming its key in every catalog.
- `js/main.js` is the entry point. It reads the preference, loads one catalog, translates the static page (`translatePage`: text nodes and accessible attributes matched by exact wording) and only then imports `js/app.js`, so module-level `t()` calls work. An unreadable setting or catalog means English.
- One exception to the catalogs: the first-launch language screen changes wording before any reload, so `js/screens/onboarding.js` holds its few phrases in every language (`INTRO`). The tutorial story itself is in the catalogs; its bracket, brace, asterisk and angle markers must survive translation (`tests/onboarding.mjs`).
- A new App language reloads the page. It is refused while a request runs or something is unsaved.
- **Messages stay English inside the code.** Errors are thrown, compared, classified and saved in English; `localize()` translates them where they are shown: the whole text (exact, then keys with placeholders), then the longest run of sentences it knows. Unknown text, including host and provider messages, is shown unchanged.
- Placeholders: `{n}`, `{m}`, `{k}` are whole numbers; a name ending in `_` is localized itself, and one ending in `__` also stays within a sentence; any other name is kept as it is (titles, learner text).
- Plural entries list the categories of `Intl.PluralRules` for that language, under the plural English key.
- **Regions** (owner decision, 2026-12-31): everything LingoMage says follows the [default regions for stories](../languages/README.md#locale-selector), with words understood throughout them. English, in the interface, prompts, docs and comments, is American (*color, practice, canceled*); Spanish is Latin American (*Configuración, Agregar, Ingresa*; *presionar*, not *pulsar*; the preterite for a finished event). Names fixed by files or other programs, such as `judgements.json` or the host’s `cancelled` field, stay as they are.
- Register: German *du*, neutral Spanish *tú*, French *tu* (with French punctuation spacing as non-breaking spaces), Russian *вы*, Japanese です・ます. App² menu names keep App²'s English wording.

## Explanation language

- `explanationLanguage(state, learning)` in `js/core/i18n.js` resolves it: the language's own choice, then the default, then the App language. Every request passes the language being learned (the story's, or the one picked in Create).
- `inLanguage()` in `js/generation/prompts.js` adapts the prompts. English requests keep their exact wording when learning another language. When the explanation language is the one being learned (including English for English stories), the prompt asks for a simpler, monolingual-dictionary style.
- An operation saves the choice with its configuration, so Resume keeps it. Saved content records it (`explanationLanguage` on versions, help and notes rebuilds; `lang` on notes and lookup meanings); absent means English. Existing content is never rewritten; Rebuild vocabulary notes uses the current choice.
- Validation: English, German, Spanish and French meanings need a Latin letter. Japanese and Russian replies are refused when no note uses that script. The Latin-script languages cannot be told apart this way.

## Adding wording or a language

- New interface text: wrap it in `t()`/`tn()` and add the key to every catalog. `tests/display-languages.mjs` fails on missing keys, placeholders or plural forms. It cannot find text that was never wrapped, or templates passed to `localize()` without a matching key.
- New language: add it to `DISPLAY_LANGUAGES` and `ENGLISH_NAMES`, add its catalog and list it in `manifest.json`, and add it to `INTRO` in `js/screens/onboarding.js`; for explanations, extend the language sets in `js/generation/learning-validation.js`.

In standalone Settings, LingoMage translates “Add AI service” and the connection labels. Provider names retain their branding. The host supplies the text inside native sign-in dialogs.

Translations are drafted by AI and corrected from user feedback; no qualified reviewer has checked them. Region and form of address were checked in all five catalogs by Claude Sonnet 5.6, and the corrections chosen by Claude Opus 5.6 (2026-12-31).
