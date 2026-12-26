# LingoMage

**Learn a language by reading stories made for you.** Pick what the story is about and the words you want to practise. LingoMage writes it at your reading level, with help in English, German, Spanish, French, Japanese or Russian whenever you need it.

Supports **English, French, German, Japanese, Russian and Spanish**. LingoMage is a free app for Android 8 or later. **[Download the latest release](https://github.com/javiercmh/lingomage/releases/latest)**.

<p align="center">
  <img src="docs/images/tutorial.jpg" width="24%" alt="The first-launch tutorial, a short story with underlined words and highlighted phrases, with a gap in the text filled with Japanese as the language to learn">
  <img src="docs/images/create-mia-story.jpg" width="24%" alt="Creating a Japanese story about Mia buying bread and meeting a friend, at level N5">
  <img src="docs/images/explain-selection.jpg" width="24%" alt="Explaining the selected Japanese form 青く, highlighted in its sentence with furigana, with an optional question box">
  <img src="docs/images/reader-context-examples.jpg" width="24%" alt="Reading a Japanese story with furigana, an open vocabulary note and an explanation below the text">
</p>
<p align="center"><sub><b>Learn by reading</b> · <b>Create a story</b> · <b>Ask about any passage</b> · <b>Read with help</b></sub></p>

## Get started

1. On your phone, open the [latest release](https://github.com/javiercmh/lingomage/releases/latest), download the file ending in `.apk` and open it. Android may ask you to allow installs from your browser.
2. Open LingoMage and follow the short tutorial. It helps you choose your languages and levels and connect an AI service.
3. Create your first story.

You can change these later in **Profile → My languages** and **Settings → AI services and models**.

Later versions install over it and keep your data.

### Use it inside App²

LingoMage also runs in [App²](https://github.com/javiercmh/appapp), which lets you inspect and change its code. In App², tap **New app**, paste `https://github.com/javiercmh/lingomage`, and connect an AI provider under **Settings → AI**. The two installs keep separate data.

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

Code lives in `js/`: `app.js` starts and wires the app, `bridge.js` talks to App², and the modules are grouped in `analysis/`, `core/`, `generation/`, `i18n/`, `reader/`, `screens/` and `tracking/` ([architecture overview](docs/architecture/overview.md#modules)).

Contributors and coding agents start with [AGENTS.md](AGENTS.md). See also the [pedagogical decisions](docs/pedagogy/README.md) and the [development tools](docs/architecture/overview.md#development-tools) for reading data, word lists and story tests.

## Scientific collaboration

LingoMage's design is documented in the [research evidence log](docs/research/README.md), [pedagogical decisions](docs/pedagogy/README.md) and [learning evaluation plan](docs/evaluation/learning-evaluation-plan.md). If you are a researcher interested in collaborating on reading difficulty, natural reading behaviour or language-learning evaluation with LingoMage, please reach out via the contact details on my [GitHub profile](https://github.com/javiercmh).

## Licence

LingoMage's own code and content are under the [MIT licence](LICENSE). The word lists packaged under `data/` come from other projects and keep their own licences, which the MIT licence does not replace:

- [`data/word-levels/`](data/word-levels/README.md): CC BY-NC-SA 4.0 (German, English, Spanish, French, Russian; **non-commercial use only**) and CC BY-SA 4.0 (Japanese).
- [`data/word-forms/`](data/word-forms/README.md): ODbL 1.0 and CC BY-SA 4.0.
- [`data/word-frequency/`](data/word-frequency/README.md): CC BY-SA 4.0.

The app as a whole is therefore for non-commercial use while it includes the `word-levels` files. To use the code commercially, remove or replace them.
