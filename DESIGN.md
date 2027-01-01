# LingoMage design

Guidelines for how LingoMage looks, reads and behaves. They say what to aim for, not how each control works: exact behavior lives in the code and its tests, technical contracts in the [architecture docs](docs/architecture/overview.md), learning decisions in the [pedagogy log](docs/pedagogy/README.md).

- **Keep it general.** Add a rule only when it will guide more than one decision. If it describes a single control, write a test instead.
- **Write guidelines, not copy.** Say what a message must convey, never its exact wording.
- **Assumptions, not evidence.** These are product choices; never present one as a finding.

## Principles

### Look

- **The story comes first.** A calm slate and blue interface that stays out of the way of reading.
- **Dark and light are equal.** Design and check both. Take colors, fills and shadows from the tokens in `css/style.css`.
- **Content sits on the page.** Use a card for a separate object or a group of rows, not around a whole screen, and avoid cards inside cards. Separate with space first, then a line, then a fill.
- **Two levels of depth.** Content is flat; only what stays above it floats, such as the navigation bar, the player, sheets and popovers. No decorative gradients, glows or glass.
- **One emphasis per screen.** The main action or the content the learner is waiting for. Everything else stays quiet, including icon buttons, which need no box.
- **Color means something.** Blue for the main action and what is on or current, amber for a problem to fix, red for deletion, green for ready. Never color alone.
- **Few text sizes.** The system font on a short scale (12, 14, 16, 20, 24, 30px), nothing smaller. Sentence case, no all-caps labels.
- **Consistent shapes.** Cards 18px, fields and buttons 12px, floating bars fully round; an inner corner is tighter than the one around it.
- **One icon set.** Stroked icons, filled when current, the same icon for the same action everywhere. No emoji.

### Words

- Say what the learner needs to decide or recover: what happened, what is kept, what an action does.
- Short, plain and calm. No blame, no exclamation marks, no promises the platform cannot keep.
- Prefer a clear label over an instruction, and leave out what is obvious.
- Everything the app says follows the App language; explanations follow the explanation language ([display languages](docs/architecture/display-languages.md)). Leave room for longer translations.

### Behavior

- **Don't move the learner.** Results and updates never take away their place, focus, selection or open panel. Navigate only when they asked for it or are watching the thing that finished.
- **Answer every action at once.** Show the press immediately and the result where it belongs.
- **Undo or confirm.** Confirm only what cannot be undone, naming exactly what is lost and what stays.
- **AI work is the learner's choice.** It starts from their action or an option they can turn off, shows its progress, can be canceled and keeps what was finished.
- **Motion explains.** Short, in response to an action, never decorative.
- **Reuse before inventing.** Build from the shared components and the patterns below.

### Access

- WCAG 2.2 AA in both themes is the minimum.
- Touch targets are at least 44px. Every gesture has an equivalent with taps and with the keyboard.
- Design for a narrow phone first, then check large text, wide screens and safe areas. Nothing hides behind a floating bar or scrolls sideways.
- Icon-only buttons have an accessible name, status changes are announced quietly, and text in the learned language is marked as such.
- Respect reduced motion. Never use system alerts. Fields use at least 16px text, or iOS zooms the page.

## Patterns

### Navigation bar

- One floating, rounded bar with the three main destinations, icon above label, in a fixed order. It holds no actions.
- A soft accent shape and a filled icon mark the current one. Content scrolls under the bar, and the bar hides while typing.

### Page header

- Title at the start, one or two quiet actions at the end, in the same place on every tab.

### Sheets, dialogs, popovers and menus

- **Sheet:** choices or a short form, from the bottom edge, with one main action. Rarely changed settings fold away.
- **Dialog:** a confirmation or a single short question. The safe choice has focus.
- **Popover and menu:** brief help or actions next to what opened them, without moving the content. Menu rows have an icon and a short label, grouped by purpose, with deletion last.
- One layer at a time where possible. Back, Escape and a tap outside close the top one and return to what opened it.

### Lists, cards and disclosures

- A row that leads somewhere has a chevron; a row that opens in place says whether it is open.
- Fold away technical details and rare options.
- A carousel shows a little of the next item and where the learner is. A reveal card never forces an answer.
- Selecting several items replaces the item actions with one toolbar and a clear way out.

### Choices

- A switch applies at once. A small set of options is shown side by side; a long one opens a sheet.
- Use good defaults, show the current value, and explain an option only by its benefit, condition or cost.
- Ask for a permission when the learner turns on what needs it, never at startup.

### Feedback

- Report each event once, as close as possible to where it happened: in place, else in the status bar, else as a toast.
- A toast is brief and never holds something the learner must do. Errors and unsaved work stay until handled.

### Loading

- Show progress where the result will appear and keep the rest usable. Name the current step; time left is a rough figure.

### Recovery

- Unfinished or failed work has one place, where it belongs, that says what happened, what is kept and what to do next.
- Report only what is known: never guess a cause or claim that nothing was lost.
- Actions say what they do. Nothing is resent or discarded without the learner, apart from limited automatic retries, which are shown.
- Waiting for a connection is not an error. An unfinished task never blocks reading.

### Listening

- The same speaker icon wherever something can be heard; tapping it again stops. Only one thing plays at a time.

## Screens

Only the intent of each screen. If a rule applies to more than one, it belongs above.

### First launch

- Teaches by doing, inside a short story that looks like the reader, one action at a time.
- Asks only for what the first story needs: app language, language to learn, level and an AI service, which can wait.
- Can be skipped, resumed and replayed, and keeps what was already chosen.

### Create

- One question, one optional text field and one main action, on one screen without scrolling.
- Ideas come first, then the learner's own words. Picking an idea starts the text in the language being learned, with its meaning in the App language beside it, so making it personal is already practice.
- Once an idea is picked, what was already decided folds into one line that can be opened again, and everything else leaves. Going back loses nothing.
- Every part has the same form: a short label, then one control. No borders and no helper text that is not needed.
- Language and level come before the topic, each changed in one place, with a few words on what the level means. Something missing is pointed out before the learner presses Generate.
- A learner without an idea gets a few to choose from. Each has a simple flat drawing on a colored card; these colors are decoration and carry no meaning. All cards and drawings have the same height. An idea that replaces the learner's own text can be undone. They never push the main action off the screen.
- Importing a story is a quiet, labeled action in the header, shown only before an idea is picked.

### Library

- The most recent story first and most visible, then the rest as a simple list with title, language and date.
- Filter and sort appear only when there is enough to filter or sort.

### Reader

- Full screen, a comfortable line length and as few controls as possible. The learner sets the text size.
- Help stays attached to the text: notes open at the word, explanations link back to their passage, and marks in the text stay subtle.
- Selecting text offers the reading tools next to it. The story remains readable and still while help is loading.
- During listening, the text follows the voice until the learner scrolls away.
- Questions and practice are optional and start only when asked for.
- Changes to a story keep earlier versions as storylines unless the learner chooses to replace or delete.

### Generation status

- One status for each task, visible wherever the learner is, that leads back to its story.
- A chapter can be read as soon as its text is ready; notes may follow. It opens by itself only when the learner is waiting for it.

### Profile

- The learner's reading first, then words worth another look, then languages. Settings are one tap away.
- Charts answer one question each, in a sentence before the picture.

### Settings

- Grouped by what the learner wants to change, most used first. Technical options stay folded.
- A change applies at once and says if it could not be saved.
- Data the app cannot read is never overwritten; say what is affected and offer to try again.
