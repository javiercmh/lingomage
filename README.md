# LingoMage

**Learn a language by reading stories made for you.** Pick what the story is about and the words you want to practice. LingoMage writes it at your reading level, with help whenever you need it.

Read stories and get help in **English, French, German, Japanese, Russian or Spanish**. LingoMage is a free app for Android 8 or later. **[Download the latest release](https://github.com/javiercmh/lingomage/releases/latest)**.

<p align="center">
  <img src="docs/images/create-mia-story.jpg" width="24%" alt="Creating a Japanese story about Mia buying bread and meeting a friend, at level N5">
  <img src="docs/images/reader-context-examples.jpg" width="24%" alt="Reading a Japanese story with furigana, an open vocabulary note and an explanation below the text">
  <img src="docs/images/check-yourself.jpg" width="24%" alt="Answering a question about the Japanese story in Check yourself, with feedback and one correction">
  <img src="docs/images/profile.jpg" width="24%" alt="Profile with a reached goal of 5 reading days and a chart of the last 7 days, above a revisit card for the looked-up word 公園 with its reading and meaning">
</p>
<p align="center"><sub><b>Create a story</b> · <b>Read with help</b> · <b>Practice with a question</b> · <b>Keep a goal and revisit words</b></sub></p>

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
| 🔁 **Review your lookups** | Revisit words you looked up with quick recall cards, and see every meaning and sentence. |
| 🎯 **Set a reading goal** | Choose how many days a week you want to read, see your last 7 days and turn on reminders. |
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

LingoMage's design is documented in the [research evidence log](docs/research/README.md), [pedagogical decisions](docs/pedagogy/README.md) and [learning evaluation plan](docs/evaluation/learning-evaluation-plan.md). If you are a researcher interested in collaborating on reading difficulty, natural reading behavior or language-learning evaluation with LingoMage, please reach out via the contact details on my [GitHub profile](https://github.com/javiercmh).

## License

LingoMage's own code and content are under the [MIT license](LICENSE). The word lists packaged under `data/` come from other projects and keep their own licenses, which the MIT license does not replace:

- [`data/word-levels/`](data/word-levels/README.md): CC BY-SA 4.0; the English list also asks to be cited as its README does.
- [`data/word-forms/`](data/word-forms/README.md): ODbL 1.0 and CC BY-SA 4.0.
- [`data/word-frequency/`](data/word-frequency/README.md): CC BY-SA 4.0.
- [`data/grammar-topics/`](data/grammar-topics/README.md): our own wording; the Japanese list credits a CC BY 4.0 database.

All of them allow commercial use, as long as the sources are credited and changed versions of a list keep its license.
