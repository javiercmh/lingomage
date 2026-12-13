# LingoMage

**Learn a language by reading stories made for you.** Pick what the story is about and the words you want to practise. LingoMage writes it at your reading level, with help in English, German, Spanish, Japanese or Russian whenever you need it.

Supports **English, German, Japanese, Russian and Spanish**. LingoMage runs inside [App²](https://github.com/javiercmh/appapp) on Android.

<p align="center">
  <img src="docs/images/create-mia-story.jpg" width="31%" alt="Creating a Japanese story about Mia buying bread and meeting a friend, at level N5">
  <img src="docs/images/explain-selection.jpg" width="31%" alt="Explaining the selected Japanese form 青く highlighted in its sentence with furigana, one-tap prompt buttons and an optional question box">
  <img src="docs/images/reader-context-examples.jpg" width="31%" alt="Reading Chapter 3 with furigana, a vocabulary note and an explanation with examples">
</p>
<p align="center"><sub><b>Create a story</b> · <b>Ask about any passage</b> · <b>Read with help</b></sub></p>

## Get started

1. Install [App²](https://github.com/javiercmh/appapp/releases/latest).
2. In App², tap **New app** and paste `https://github.com/javiercmh/lingomage`.
3. Connect an AI provider in App² under **Settings → AI**.
4. Open LingoMage, set your languages and levels in **Profile**, and create your first story.

## What you can do

| | |
| :--- | :--- |
| ✍️ **Make it personal** | Choose the story idea, practice topics, regional variety, reading level and length. |
| 📖 **Read and listen** | Change text size, toggle Japanese furigana, listen to chapters with follow-along audio, and tap **Define** for on-demand word notes. |
| 💡 **Get explanations** | Select any passage and tap **Explain** for one-tap focused prompts, custom questions, follow-ups and examples. |
| ➕ **Continue and branch** | Add chapters, start parallel storylines or rewrite a chapter while keeping the original. |
| 🔁 **Review your lookups** | See the words you look up most, with every meaning and sentence. |
| 📴 **Read offline and share** | Stories and explanations are saved on your phone and can be shared or backed up. |

Reading levels are targets you choose, not official assessments.

## For developers

Plain HTML, CSS and JavaScript, with no build step. To preview in your browser (Python 3.12+), run:

```sh
python3 dev_server.py --mock-ai
```

Then open [localhost:8888](http://localhost:8888). Your test stories and settings are kept in `.dev-data/`, which Git ignores. To run all checks (also needs Node.js 26):

```sh
python3 scripts/check.py
```

To turn saved stories and reading data into CSV for analysis (development only; reads a folder with `stories.json` and `learning-signals.json`, such as `.dev-data/data`):

```sh
node scripts/reading-analysis/analyze.mjs --data .dev-data/data --unit chapter --out chapters.csv
```

`--unit` is `paragraph`, `chapter` or `language`. Word frequency comes from `data/word-frequency/` (`wordfreq` data, CC BY-SA 4.0; regenerate with `scripts/word-frequency/build.py`). See [reading time and difficulty](docs/research/reading-time-difficulty.md#analysis-script).

The level check's word lists are regenerated with `scripts/word-levels/build.py` and its ranges with `scripts/word-levels/japanese-readers.py` and then `node scripts/word-levels/ranges.mjs`, both on `.reference-texts/levelled`. That folder keeps downloaded published texts on your computer; it is ignored by Git. The lists have their own licences: see [Licence](#licence).

Code lives in `js/`: `app.js` starts and wires the app, `bridge.js` talks to App², and the modules are grouped in `analysis/`, `core/`, `generation/`, `i18n/`, `reader/`, `screens/` and `tracking/` ([architecture overview](docs/architecture/overview.md#modules)).

Contributors and coding agents start with [AGENTS.md](AGENTS.md). See also the [pedagogical decisions](docs/pedagogy/README.md).

## Licence

LingoMage's own code and content are under the [MIT licence](LICENSE). The word lists packaged under `data/` come from other projects and keep their own licences, which the MIT licence does not replace:

- [`data/word-levels/`](data/word-levels/README.md): CC BY-NC-SA 4.0 (German, English, Spanish, Russian; **non-commercial use only**) and CC BY-SA 4.0 (Japanese).
- [`data/word-forms/`](data/word-forms/README.md): ODbL 1.0 and CC BY-SA 4.0.
- [`data/word-frequency/`](data/word-frequency/README.md): CC BY-SA 4.0.

The app as a whole is therefore for non-commercial use while it includes the `word-levels` files. To use the code commercially, remove or replace them.
