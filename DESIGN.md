# LingoMage design

Design guidelines for the interface. **Principles** and **Patterns** apply to every UI change: build new interface from the existing patterns, and when a decision would apply elsewhere, add it here as a pattern rather than to one screen. **Screens** record only what is specific to each screen and point to the patterns they use. Update this file in the same change as the UI.

Every rule here is a product assumption, not evidence of usability or learning effect; never present one as a finding. Technical contracts live in the architecture docs ([overview](docs/architecture/overview.md), [data and storage](docs/architecture/data-and-storage.md), [generation pipeline](docs/architecture/generation-pipeline.md)); how to verify a UI change is in [`AGENTS.md`](AGENTS.md).

**Write guidelines, not copy.** Describe what a message must say, its tone and its limits; never paste exact interface strings (labels, helpers, toasts, notifications, error text). The wording lives in the code, and tests pin it where it matters. Control and section names may be used to identify them.

## Principles

- **Visual language:** follow the App² starter style and host slate palette in dark and light themes (one theme across the whole app, no separate reader theme). Use the tokens in `css/style.css` (`--paper`, `--card`, `--line`, `--field`, `--ink`, `--muted`, `--accent`, `--accent-strong`, `--tint`; `--accent-fill` behind white text, so labels keep AA contrast in both themes), subtle borders and restrained elevation.
- **Corners:** cards 18px, nested surfaces inside a card 16px, popovers and toolbars 14px, fields and buttons 12px, sheets 20px on their top edge. An inner corner is never larger than its container's.
- **Visual weight:** each surface has at most one emphasized element (the hero card, the main action, the content the learner is waiting on). Secondary controls, options and status stay quiet: muted text, no filled box, smaller switch. Colour marks state (accent for on or current, amber for an actionable problem, red for destruction, green for ready), never decoration.
- **Shared components:** use the shared classes, never feature-specific replacements: `small-btn` for row actions (`small-btn-quiet` borderless for a secondary text action, `small-btn-strong` accent-tinted for a row's main action), `round-btn` for close, `icon-btn` for icon-only actions, and the shared fields, `switch` and `settings-check` (see [Switch or checkbox](#switch-or-checkbox)).
- **Icons:** one stroked SVG set: the shared speaker for every listen action, the reader's chevrons for previous, next, disclosure, back and navigation rows, the app's share glyph for every share action, × for close and cancel. No emoji. Every icon-only button has an English accessible name that states its scope; an icon never carries an action, error cause, destructive consequence or unavailable feature alone.
- **Copy:** say what learners need to decide or recover: what happened, what is kept, what an action does, consequences they cannot infer. Prefer a clearer label, visible state or familiar symbol over instructions. Short, plain and calm; no exclamation marks or blame. Never promise what the platform cannot guarantee (background work finishing, nothing lost). Interface and glossary text are English.
- **Never label learning state:** no wording that calls the learner's progress started, completed, known, unknown, learned, correct or mastered, and no "last studied". Time figures are factual counts. Words carry no lookup count or score. The one exception is the learner's own answer after revealing a revisit card: it rates that attempt and never appears as a word's state.
- **Don't move the learner:** results, background updates and repaints keep the learner's scroll position, focus, selection and open layer. Navigate only when the learner asked for it or is visibly watching the thing that finished. Never auto-scroll to loading content, and never rebuild under an open note, menu or selection: defer the update until it closes.
- **Controls:** at least 44px touch targets (also at 320px width and enlarged text), visible keyboard focus, accessible labels in the App language, reduced motion respected (instant scrolls, no pulses or shimmer). No system `alert()`/`confirm()`. Render learner and model text with `textContent` or text nodes.
- **Layout:** mobile first. Combine host and browser safe-area insets, reserve space for the bottom bar and any floating bar so the last content stays reachable, never cause horizontal page scrolling. Browser pinch zoom works everywhere; reader text size is a separate preference.
- **Field groups:** label, control and helper form one group: 6px from control to helper, 22px after the group. Generic field margins must not push a helper toward the next label. Textareas have internal vertical padding. A helper hides with its field.
- **Live regions:** status that changes because of the learner's action is announced politely, rewritten only when its text changes, and never takes focus. Figures that tick (timers, time left, practice totals) are not live regions.
- **Text selection:** only story text and title (with the LingoMage toolbar) and fields, explanation text, the chapter brief sheet's text, the note popover and form errors (with the native menu) are selectable; labels, buttons, cards, dialogs and toasts are not. Story body and title are not spellchecked; fields are.

## Patterns

### Carousel

- A native horizontal scroll-snap row: one item fills the row and a sliver (about 20px) of the next peeks in at the right edge, so it is clear there is more. The phone's own momentum scrolls it, one item at a time.
- The current item follows the scroll position. Below the row: icon-only previous and next buttons with the shared chevrons, and position dots in which **only the current item's dot is lit** (dots never fill up as the learner advances). The position is also given to screen readers.
- Previous is disabled on the first item; next on the last item returns to the first. Arrow keys and the buttons scroll to the neighbour (instantly with reduced motion). Tapping the peeking item scrolls it in instead of activating it.
- The learner's place survives repaints and moves of the same content; new content starts at its first item.

### Reveal card

- A card that shows a prompt side and reveals its answer when tapped, with the answer announced in a polite live region; tapping again hides it. Revealing is never required to move on.
- A short hint that tapping reveals the answer shows only until the learner has revealed one card in the session. A revisited card starts hidden again. No questions or instructions beyond the hint.
- Card controls (such as Listen) sit beside the card's button, positioned over its corner, never inside it, so they don't flip the card.

### Disclosure

- A full-width header button (44px) with `aria-expanded` and a chevron: down when collapsed, up when expanded (or the shared 30px round tinted chevron, accent while open). Collapsed by default unless it holds the only content.
- Open state persists across refreshes and filter changes; after a rebuild focus returns to the same header.
- Technical details are always a collapsed disclosure.

### Switch or checkbox

- An option that applies immediately uses the shared `switch` (a native checkbox with `role="switch"` in a `switch-row` label). A saved preference in Settings uses `settings-check`.
- **Quiet switch:** where the option is secondary to what the surface is for, use the same switch smaller and muted (pale blue when on, no box around the row), so it never draws attention from the main content.
- A switch that mirrors a Settings option stays in sync with it both ways.

### Dialogs, sheets, popovers and menus

- **Confirmation:** an app-styled dialog that names exactly what is affected and the consequence the learner cannot undo (permanent removal, what stays elsewhere). Cancel starts focused; the confirm button is disabled while it runs; a failure stays in the dialog with the reason and a retry. No trash or undo.
- **Sheet:** the shared dialog panel anchored to the bottom edge (20px top corners, safe-area padding, at most 520px wide) with a heading, a short subtitle and the shared × close. Backdrop tap and Escape close it. Actions are filled borderless rows of the same shape (56px, 18px corners) that act immediately: no radio choice and submit. A sheet that holds a form pins one main button at the bottom, puts errors above it and folds settings that rarely change into one row showing their values.
- **Popover:** a labelled nonmodal dialog anchored to its trigger, within the viewport and safe area, flipping above near the bottom bar, never shifting content. Opening focuses its first control; Escape closes it and returns focus to the trigger; an outside press, scroll, resize or focus leaving closes it. One at a time.
- **Menu:** a popover of native buttons (no `role=menu`); destructive entries come last after a divider, in red. An entry that cannot run now is disabled with a short reason.
- Closing any layer returns focus to what opened it, also after the screen behind it was rebuilt. Android Back closes the topmost layer first.

### Feedback channel

- Report each event once, in the most local channel that is visible: inline at the place it happened (a field, a card, the open sheet), else the status bar, else a toast. Never two channels for one event (no toast when a visible bar or card already says it).
- A toast is brief and confirms or reports; it never holds an action the learner needs. Errors, recovery and unsaved work never time out: an error toast stays, with the shared × close, until closed or replaced.
- Copy confirms in place (the icon becomes a check for a moment, plus a polite announcement); Android confirms clipboard writes itself, so no app toast.

### Loading

- Loading shows where the result will appear: a compact cancellable panel or a skeleton of the result's shape, never a blocking overlay. Existing content stays visible and interactive.
- Progress names the current step and counts parts when work is split; time left is one rounded figure, never a seconds countdown.
- A press shows its highlight immediately and its busy state lasts only until the action's own completion point (the clipboard write, the opened note, the started request, the end of playback).

### Recovery panel

- Unfinished or failed work gets one panel at the place it belongs, with a summary naming the action, the failed stage when known and what is kept, then its actions (44px targets) and a collapsed Technical details disclosure with bounded error text and the host error code.
- The unfinished-generation card has a 16px radius, a leading icon (warning after a failure, pause otherwise) and two equal action columns (8px gap). Technical details and a quiet Discard share the last row, Discard in the second column under the second action.
- Neutral card surface for unfinished work, interruptions and failed requests; the amber warning surface only for save failures and failed cleanup. Colour supplements the reason and actions.
- Actions say exactly what they do: Retry requests the failed stage again, Resume continues saved progress, Save keeps completed content, Discard removes it, Edit request drops the failed attempt and reopens what was asked, filled in. Never infer a cause, a cancellation or a time limit the host did not report; an unidentified failure stays unidentified.
- A refused request says that the service declined it and offers Retry and a way to change it; nothing is resent on its own. Edit request appears only when changing the request can help (refused or unusable reply) and no text the learner has seen would be lost. Where nothing was typed, the message offers only trying again.
- One way to reach recovery per screen: never add a second warning or shortcut when the panel is already on that screen, even below the fold.

### Permission request

- Ask only in context, when the learner turns on what needs the permission; never at startup.
- While the permission is missing, one quiet line says what is off and offers to allow it. When asking again would not show a prompt (the platform stops prompting after refusals), the action becomes opening the system settings instead.
- If the platform does not report the answer, re-check for a while after asking and whenever the learner returns.

### Listen buttons

- Every listen action uses the shared speaker icon in a 44px icon-only button whose accessible name states what it reads. It plays the canonical text (no readings) in the story locale.
- While playing it shows a pressed, muted stop state; tapping again stops. Starting other speech replaces it.
- Without App² speech, listen buttons are hidden, or disabled with a reason saying listening needs App² where the button is part of a fixed layout.

### Selection mode

- Long press, or Select from an item's menu, enters selection: checkbox marks in 44px targets replace item actions, and a toolbar shows the count and trash (plus a select-all checkbox where useful). Tapping an item toggles it; clearing the last selection, Escape or Cancel exits.
- A long press is cancelled when the pointer leaves, moves past a threshold, is released or the page scrolls.
- Trash confirms with the count and the consequence; Cancel keeps the selection.

## Screens

### Navigation

- Standalone Settings lists connected AI services as model rows. A single “Add AI service” disclosure reveals available providers and disappears when all are connected. Device controls use the same row style.
- Before the first AI service is added, one [confirmation](#dialogs-sheets-popovers-and-menus) says what is sent to it and that requests can cost money there. It never appears again once accepted, and not to someone who already has a service.
- Bottom tab bar: Create, Library, Profile, icons above labels. Settings is a separate view reached from the Profile gear.
- Android Back closes the topmost layer: a dialog or sheet (one step at a time where it has steps), an open note, then a menu or panel, then the reader (returning to Library; closing it any way keeps the Library where it was scrolled). Outside the reader it also closes the story menu, selection mode and Settings (one page up; My languages opened from Profile or Create returns there). Only with nothing open does it leave the app.
- Rotation keeps the active view, reader and open reader panels; page recreation restores the current tab and reader.

### Create

- **One screen:** the default state fits a phone without scrolling. There is no intro above the card. Notices, errors, recovery, large text and the keyboard may make it scroll; never lock the height.
- **Order:** the question that heads the card labels the optional multiline story idea field, then the learning-preferences setup notice (when no learning languages are enabled), then the Story settings row, then Generate.
- **Story idea:** one short note between the question and its textarea says what to describe, that it may stay empty, and that any language works. Say it once; never imply writing correction. The field takes spare height on taller screens.
- **Story settings row:** a quiet full-width row without a box, showing the active language, reading level and story length, with a small accent badge only when the length or level differs from defaults. It opens a bottom sheet.
- **Story settings sheet:** language quick-pick chips from My languages (hidden when only one language is enabled; with a link to the My languages page) and a fallback language select when none are enabled, then this story's Reading level and Story length. When the chosen level differs from the saved default, a quiet switch offers to save it as the default. Changes apply at once; one pinned Done button, close, backdrop and Back all keep them.
- **Story length:** a segmented radiogroup, Scene (default) and Chapter, 44px tall, with a one-line helper that follows the selection and describes the shape of each (one focused event; several linked scenes). Once a level is chosen, the helper also names the approximate length for that language and level, and follows changes to either; without one it describes the shape alone. The length is always worded as approximate, because it is a soft target.
- **Reading level:** the same per-language options as My languages (PED-004). Generating without one is a form mistake, not a stopped generation: the Story settings sheet opens calmly, only the Reading level field is marked and says so beneath it and takes focus; nothing starts and no Technical details appear.
- **Under Generate:** one quiet line naming the story model that will write, or, with no connected service, where to connect one in this host. It never names App² inside a standalone build.
- **Progress:** Create's own progress card is the only indicator on the tab, also when resumed from recovery. See [Generation status](#generation-status).
- Checkpoint recovery is one panel directly above Generate, keeping the brief, language, level and scope after reload without a duplicate form error.

### Library

- **Header:** title with a story count (the filtered share when filtered) and a compact session-only sort select (recent activity, default; newest created), wrapping below on narrow screens.
- **Import:** a 44px secondary button with a plus icon beside sort, always shown, opens a bottom sheet with two rows: a text file, and a story file from a friend or saved earlier. Each row says in one line what it takes and where its notes come from, then opens the file picker. Cancelling is silent; a rejected file toasts the reason and changes nothing; focus returns to the button.
  - **Story file:** success closes the sheet, adds the story as the hero and a toast names it.
  - **Photos:** when supported, the chooser also offers photos. Where the device has text recognition of its own (the standalone iOS app), the Photo import model sheet starts with it in place of Same as story model, as the recommended default with a helper line saying it is free, offline and keeps photos on the device; no AI model is tagged for photos there, and the Recommended setup card names it on its photo line. Reading uses a compact sheet with a status for each photo, the active model named during extraction, and a secondary cancel action. Review is a bottom sheet like the other steps, with the text editor, correction guidance, and one main action leading to details.
  - **Typed or pasted text:** a bottom sheet like the other steps, with the text box, one main action leading to details and a file picker below. A paste button appears only where it can read the clipboard. Pasting fills the box without focusing it, so the keyboard stays closed until the learner taps the text. This screen and the photo text review have a header button that fills the screen and shrinks it again; each visit starts as a sheet, and using the button leaves the keyboard as it was.
  - **Text file:** one step per screen in the same sheet: details (file, title, language, reading level), then the chapters when there are several or the file is HTML. The language is suggested; the level must be chosen. A plain back arrow left of the heading, centred on the heading line, replaces × after the first screen; going back keeps what was entered. The page status bar is hidden in the sheet so it never covers the main button. Importing opens the reader.
  - **Chapters:** every chapter is listed with its length and a checkbox; text before the first heading starts unchecked. Tapping one lets the learner rename it, split it at a paragraph or join it with the one before. The split rule is named above the list; changing it offers only the rules the file supports, each with its chapter count and first titles, plus the learner's own line beginning with a live count. No regular expressions or tag names.
- **Language chips** (All plus languages present) scroll in their own row, hidden with one language; a filter that matches nothing returns to All.
- **Hero:** the story with the latest saved activity, whatever the sort, with an eyebrow naming it and its language. The only emphasized card: soft accent tint and a decorative read pill inside the same control. Other stories follow once in a labelled list; a single story shows only the hero; no stories, one empty state.
- **Cards:** up to two title lines, language, one date line; no prompts, practice words or topics.
- **Dates:** relative for the last week, then day and short month (year when different), in `<time>` elements with full accessible dates. Show updated when activity is later than creation, otherwise created; missing dates omit the segment.
- **Actions:** a visible 44px Actions button beside each card's open control opens a [menu](#dialogs-sheets-popovers-and-menus) with Select, Rename, Share and Delete; filter, sort and opening a story also close it. Rename opens a small dialog with the current name selected; it changes the name in the Library, never chapter titles, and an empty name cannot be saved. Delete confirms by name and warns that all chapters, versions and explanations are removed.
- **Selecting stories:** [selection mode](#selection-mode) with a sticky toolbar; sorting is disabled meanwhile.
- **Background updates:** a request finishing in the background re-renders a visible Library, deferred while a selection, menu or Share sheet is open.

### Reader

#### Frame and navigation

- Full-screen dialog, centered column at most 780px, no top bar.
- **Title card:** a meta line (language, chapter position, storyline when several exist), the selectable title with Listen right after it (vertically centered, also for multiline titles) and a borderless Story actions kebab at the far right. Long titles wrap and long names truncate visually with the full text accessible.
- **Chapter brief:** quiet full-width chips between the title and the navigation row, one per piece of the chapter's brief (the request, and the learning goal an older chapter was given), each a stroked icon plus one truncated line. A chip opens a read-only [sheet](#dialogs-sheets-popovers-and-menus) with the full text and one action that opens Rewrite filled in with that text (a first chapter without a request of its own starts from its story idea, which is sent once, as the idea, while that text is unchanged), so editing stays in one place. No brief, no chips.
- **Navigation row:** one nonwrapping row of Previous, Chapter picker, Next, Bookmark and Aa. When the title scrolls away only this row floats at the top as a separate rounded surface; sticking never changes sizes, moves focus or shifts the text.
- **Panels:** nonmodal [popovers](#dialogs-sheets-popovers-and-menus), one at a time. The Chapter picker holds Storyline (when several exist) and Chapter selects plus branch details, then the storyline's bookmarks when there are any; choosing a chapter closes it, choosing a storyline refreshes it. Aa holds the 15–30px text-size slider and, for Japanese, Furigana. Reader scroll closes chapter navigation but not reading preferences.
- **Text size and furigana:** size previews while dragging and saves on release; hidden readings keep their space so toggling never rewraps text. The reading location stays at the middle of the view through size, furigana and rotation changes.
- **Bookmarks:** one tap on the navigation row marks the passage near the top of the visible text, never a line the row covers, and the same button, filled while a marked passage is there, removes it. A small accent ribbon in the margin marks the line; the ribbon and the filled icon are the only confirmation. The Chapter picker lists each bookmark with its opening words and chapter, and a × to remove it.
- **Scrollbar:** replaces the native one. A handle on the right edge appears while the text scrolls and fades shortly after, with an accent tick per bookmark; with a mouse it stays faintly visible. Dragging shows the place and its first words beside the handle and stops on ticks. It covers the story text, not the explanations below, and short texts have none.
- **Check yourself** ([PED-007](docs/pedagogy/PED-007-story-question.md)): a button to the left of New chapter, both with a quiet second line that says what happens, because a name alone was read as asking the app or as returning to one's place. On a phone the two share the row equally. It shows and hides one quiet card below the row. The first opening writes a question, with a progress line and Cancel in the card; a failure is explained there and the same button retries. From top to bottom the card holds: the place among the saved questions with previous and next, only when there are several; the question in the target language, its largest text, with a [listen button](#listen-buttons) to its right and a quiet translation disclosure directly beneath it (hidden when no translation applies); the words to use as pills, where a tap opens the same note popover as a noted word in the story; the text area and one line that says Check sends the answer to the AI and never saves it; one grouped surface with the Hint disclosure row (an icon, a quiet second line and a chevron); the right-aligned Check button, the card's one accent button; the result surface; and a quiet button for another question. Hint quotes the answering sentences with Show in text, which marks them in the story and floats a button back to the question. Check names what it will do: show the sample answer when nothing is typed (an answer said aloud, no request), check the answer when something is typed, check again after an edit; it hides while the result already matches. While a check runs, the progress line with Cancel takes its place; a failure is explained in the card and Check retries. The result surface holds, when an answer was checked, the verdict with a small colored dot (fits, partly, not what the story says; never a score), a short remark, at most two corrections as the learner's crossed-out words, the fix and a quiet reason, a line once the answer was edited, and a quiet line that AI feedback can be wrong; then, always, a small uppercase label and the sample answer, which marks the words it uses and has a [listen button](#listen-buttons). Feedback stays with its question for the session and is never saved. The translation, Hint and the result start closed for each question, unless it was checked in this session; for a question saved without help, Hint or Check writes it first, with the progress line in their place. It never opens on its own, scores, counts or reminds.
- **Below the story:** one right-aligned New chapter button (Rewrite lives in the chapter brief and the story actions menu), then status and recovery, then one Explanations section in text order.
- **Story actions menu:** New chapter, Rewrite, Share, Rebuild vocabulary notes, Rebuild story memory, then one destructive entry, Delete. Pending AI work or unsaved results disable it with a reason.
- **Rebuilds:** each confirms what is replaced and what stays (notes: the chapter number and current amount, Define notes stay; memory: the story, path and model, that saved summaries are cleared and chapters, notes and explanations stay). Progress uses the status bar, a stop leaves a [recovery panel](#recovery-panel), completion is a toast that keeps the reading position.
- **Delete:** a [sheet](#dialogs-sheets-popovers-and-menus) lists only what applies, from smallest to largest: this chapter, this chapter and all after it, this storyline (when several exist), the whole story. Each row says what it covers and, with several storylines, names the one affected. When only the whole story applies, the sheet is skipped. Every choice is confirmed; with several storylines the confirmation says the others don't change. Afterwards show the chapter that took the deleted one's place (else the preceding one), or open the oldest remaining storyline at its start.

#### Story text and vocabulary notes

- **Paragraphs:** line breaks as written; any run of blank lines shows as one half-line gap. Display only: saved text, offsets, copy and speech keep the original.
- **Readings:** Japanese readings are ruby above contiguous kanji runs (kana, okurigana and punctuation plain). Legacy annotations are normalized only when they align uniquely; never guess. Russian notes show stress only on the wording from the text, in the note heading.
- **Glossary links:** a subtle dotted underline on the occurrence each note was written for, on every part of it (both *füge* and *hinzu* in *Ich füge Salz hinzu*, each opening the same note); other occurrences stay plain and selectable. One tap never shows two explanations of one meaning; homographs keep separate notes. A Japanese match across ruby segments is one button (PED-002).
- **Note popover:** a [popover](#dialogs-sheets-popovers-and-menus) anchored to the word with a [listen button](#listen-buttons) per headword. A tap on story text while it is open only closes it.
- **Saved explanations** are highlighted with a soft blue background and solid underline, distinct from the glossary underline; the newest owns overlapping text. Tapping a highlight reveals and pulses its card.
- **Vocabulary first:** a tap on text with a note opens the note even when an explanation overlaps; the note then ends with one button that reveals that explanation. Nothing opens while a selection exists or in explanation-selection mode.

#### Selection toolbar

- A compact floating toolbar (14px corners, 44px targets) centered above the selection, below it when there is no room, clamped to the viewport and above floating bars. Actions: Speak, Translate, Define, Explain, Copy; all five fit one row at 320px. Title selections omit Define and Explain. No Select all.
- Actions follow [Loading](#loading)'s press and busy rules. Copy clears the selection on success; failures keep it and show an error.
- **Translate** sends only the selected text to the device translator after a tap; it is disabled until availability is confirmed. **Speak** reads the selection in the story locale.

#### Explanations and follow-ups

- **Define** writes one note for the selection: while it runs the popover shows a skeleton of the note (the selection as heading, a cancel × where Listen will be, shimmering lines) and the word's underline draws itself in; the saved note replaces the skeleton in place. Failure shows the summary and Retry in the popover.
- **Explain** opens a bottom sheet (matching Share and Continue) showing the selected text highlighted inside its surrounding sentence, an optional question field, and a 2×2 grid of quick-prompt buttons that immediately request that focused explanation without copying the prompt into the field. Submitting with an empty field runs a general explanation; closing the sheet makes no request. Overlapping a saved explanation first asks to replace it, warning that its follow-ups go too.
- **Cards:** bordered cards under one Explanations heading: the model's source excerpt with an accent rule (only the learner's selection highlighted), an optional context translation, then one short paragraph. A Show in text footer button scrolls the highlight to mid-screen and pulses it.
- **Revealing a card** (View result, Show in text, highlight taps): scroll only as far as needed to show the card's bottom above floating bars; a visible card does not scroll; focus without scrolling and pulse its border.
- **Explain further** reveals one optional question with Cancel and submit; opening or cancelling makes no request. **Examples** are three short sentences with the relevant form highlighted, a translation and a [listen button](#listen-buttons) each. A quiet **Regenerate** button (↻ and label, 44px) sits in each Examples heading and replaces that set; the card's button reads **Generate examples** until a set exists, then **More examples**, and adds another set. The explanation itself has no Regenerate. Each **Explain further** answer has a quiet Regenerate button under it that opens the follow-up edit form prefilled with its question (optional when the answer had none); submitting replaces that answer and, as for any edit, removes the follow-ups after it, which the form warns about.
- **Editing follow-ups:** a ⋮ beside a saved question opens Edit and Delete. The saved thread stays until the regenerated answer is saved; a failure keeps the draft for retry.
- **Selecting explanations:** [selection mode](#selection-mode) from a long press on a card's non-text surface, with a floating bar 12px above the bottom safe area.

#### Listening

- **Title Listen** reads the title, a pause, then the whole chapter as one playback, following [Listen buttons](#listen-buttons). Closing the reader, changing chapter or other speech stops it; it never resumes later.
- **Player:** floats under the navigation row. Collapsed: a pill with previous sentence, Pause/Resume (the one filled control), next sentence, position, Stop and an expand chevron. Expanded: a sentence slider, speed and Follow; it collapses after a few idle seconds or a tap in the text.
- The spoken sentence is highlighted without changing the text. Follow keeps it in view and turns off for that playback when the learner scrolls. Position is announced only after the learner moves it.

#### Storylines

- The interface says storylines. The first unbranched one is the main story and others are numbered in order; every mention uses the same label. With several, the navigation popover lists them as compact cards with origin chapter and chapter count.
- Rewrite creates and switches to a new storyline ending at the rewritten chapter, confirmed with a toast. Both open one [sheet](#dialogs-sheets-popovers-and-menus) for the request; Continue on the last chapter opens it directly, on an earlier chapter another sheet first offers a parallel chapter on a new storyline, appending at the end, or replacing later chapters (destructive styling, applied only once the result is saved).
- **Prompts** for Continue and Rewrite are optional, say ideas may be in any language or left blank. The sheet asks for the request first, then the goal, and folds reading level and scope. Closing it without sending keeps changes for that chapter while the app stays open. Storyline switching is disabled during generation.
- Reopening a story returns to the last chapter and reading location of each storyline.

#### Share sheet

- Reader Story actions → Share and Library Actions → Share open one [sheet](#dialogs-sheets-popovers-and-menus) headed by the story title.
- **Story file:** a Share row when App² can share and a Save on device row; only the first available row's icon is accent-tinted and focused. The group is never empty.
- **Text:** rows for the whole story and, from the reader, the current chapter, each with quiet Copy and Share icon buttons naming the scope, then a switch for including vocabulary notes, remembered in settings. Readings are omitted.
- **Feedback** follows the [feedback channel](#feedback-channel): Copy stays open with a check; a finished download closes with a toast; a launched share closes silently; cancellation is silent; a failure toasts what failed and never falls back to another delivery.

### Generation status

- **Status bar:** covers every AI task from start to finish and follows its story: the reader bar inside that story, a page-level bar of the same design elsewhere. A compact centered opaque pill (48px, a spinner while working) with its action as a smaller pill nested evenly inside, neutral for Cancel and accent-tinted for actions that lead somewhere, never split by a divider. It wraps long messages into balanced lines, reserves scroll space and lifts toasts and the selection toolbar. Only one is visible.
- **Bar and card:** the bar hides while its own status card (Create's progress card, chapter status, explanation loading or recovery) is visible; scrolled away, its message scrolls back to the card.
- **States:** working (with Cancel) only while a request is live; cancelling shows cleanup, then briefly confirms. A failure offers Review, which focuses the recovery panel. A saved non-chapter result offers View result and hides after a few seconds (paused while hovered, focused or hidden). A ready chapter the learner has not opened keeps a dismissible bar (× or horizontal swipe) offering to open it.
- **Chapter requests:** submitting closes the sheet and shows a status card with an action-specific heading, the target, Cancel and the step checklist. The current chapter stays visible; a failed prompt is kept: its sheet reopens with the reason, unless a recovery panel covers the failure or something else is open.
- **Progress:** the checklist lists steps in order with the unfinished step last; split steps count their parts. Time left is one quiet line under the checklist, shown only once enough earlier runs exist; it says when the chapter will be ready to read, or that the run is taking longer than usual, and disappears once the chapter opens.
- **Waiting note:** under the time left, while the wait is unknown or at least a minute, one [quiet switch](#switch-or-checkbox) row with a muted bell offers a notification when it's ready. It mirrors Settings and follows [Permission request](#permission-request).
- **Vocabulary warm-up** ([PED-006](docs/pedagogy/PED-006-vocabulary-warm-up.md)): from the saved language plan until the chapter can be read (for a new story that is drafted first, from its language edit, with only the words it uses), the plan's words show as [reveal cards](#reveal-card) in a [carousel](#carousel) directly under the progress bar, under a short heading presenting them as this story's words. The checklist collapses to one muted line with a chevron, and the waiting note moves below the cards.
  - Each card: the headword, or a phrase or sentence in smaller type (with furigana per the reader setting), the meaning on the back, and a [listen button](#listen-buttons) in its corner. Grammar focuses are never shown.
  - Revealing or listening adds nothing to Worth another look (PED-006).
  - No warm-up without a plan, for Examples or rebuilds, or while cancelling.
  - When the chapter becomes readable it never opens on its own: a green ready line at the top names what is ready, with Read and close (no toast; the card's own read button is hidden). After the run the warm-up stays in a card (Create: in the progress card's place, with the form hidden so nothing appears to jump; reader: below chapter status) until Read, close or opening the story another way.
- **Results:** a finished explanation or follow-up keeps the learner's current scroll. A continued chapter opens automatically only when the learner is watching its status card with nothing else open; otherwise the bar and card offer to open it. Rewrite switches to its new storyline at the top of the rewritten chapter, once, when its text is ready; Create opens its story.
- **Reading while notes are written:** the chapter opens (as in Results) once its opening paragraph has notes; underlines then appear in place without moving the reading position, the bar keeps counting parts, and Define works meanwhile, its note winning over a generated one. Completion confirms that notes are ready. If notes stop, the chapter stays readable with the notes so far.
- **Imported chapters:** one full-width secondary button above the text adds notes (for Japanese its label names furigana too, which come with them); a line below appears only while another request keeps it disabled. Nothing starts by itself, so chapters that are never read use no AI. The chapter stays readable meanwhile; after a cancel or failure the button returns.
- **Story context in background:** after a new chapter is saved and the ready message has gone, the bar says context is being prepared, with Cancel. Cancelling or pausing is not reported; a real failure is a brief toast saying the next Continue prepares it instead.
- **Ready notifications** (opt-in): only while LingoMage is in the background, once per chapter, as soon as it can be read (vocabulary notes may still be on their way). The title says what is ready; the body is the story title. A run that stops sends one saying finished steps are kept. Examples and explanations send none.
- **Progress notification:** App² shows one while a request runs, with a short title naming the step; it never promises the whole operation finishes in the background.

### Recovery

- **Checkpoint recovery** uses the [recovery panel](#recovery-panel): on Create above Generate, in the reader beside chapter status, and on Profile. It shows the status of each stage; inputs are frozen. A running operation uses its status card instead.
- **Actions:** running, only Cancel; idle, Resume or Save and Discard (Retry for a failed stage). Cancel discards the unfinished attempt without confirmation, keeps form values and restores editing; saved stories, chapters and memory stay.
- **Elsewhere:** when the unfinished task belongs to another story (or is a new story), a notice beside the blocked generation controls names the task, story and destination and offers to review it; submit stays disabled meanwhile.
- **Failed cleanup** keeps progress locked, names what could not be cleared and offers to try again (never Resume), also after reload.
- Partial prose is never shown as a finished chapter. A notes failure says the prose is kept and Retry reuses it.
- **Automatic resends:** each one toasts the step, what went wrong and the attempt count, and its checklist item shows the count. After the limit, the summary says how often LingoMage already retried, with Retry.
- **Rate limits:** the summary says a request limit was reached, what is saved and when Resume can work (after a minute, or when a plan quota resets).
- **Host failures and background stops:** show the host's useful reason, bounded and without sensitive fragments, and say earlier steps are saved; never claim nothing was lost or blame Android for an unknown stop. Each stop reason gets its own honest wording ([generation pipeline](docs/architecture/generation-pipeline.md#generation)).
- **Explanations:** failures offer Retry beside their source or question; cancelling keeps existing explanations and the question.
- **Refused requests:** say what is in the way (which thing is still being written, a stopped generation, unreadable saved data, or concurrent requests being off) and what to do when waiting is not enough. Never tell the learner how to change a setting: where one is in the way, offer a button that changes it and retries. Where a setting is one way out and waiting another, offer both. Check yourself says it in its card, with Retry; other tools use a toast that stays until closed.

### Profile

- One scrollable page: a plain Profile heading with a 48px gear for Settings, then checkpoint recovery (when present), My practice, Worth another look and one My languages destination row. Profile shows the learner's progress first; settings come after it.
- **Last 7 days** ([PED-008](docs/pedagogy/PED-008-weekly-reading-rhythm.md)), first under My practice: reading days of the last 7 days with one bar per day, today last with its name emphasized and only the longest bar labelled; with a goal, a bar under the count with one part per day of the goal; then a row showing the goal that opens a [sheet](#dialogs-sheets-popovers-and-menus), where tapping a seven-part bar sets the goal at once and a quiet button removes it. Under it, reading reminders are one switch; when on, a missing permission is named with its action, then seven weekday toggles, a time and the skip switches. The row on the card says whether a reminder is set. A reminder is short, the same every time, and never mentions missed days or counts.
  - Never show a zero, a broken streak or a goal missed: 7 days without reading show no figure, and a goal that opens again as a day leaves them is not announced. A run of days is one helper line, only while intact.
  - Figures describe use, never learning, and nothing celebrates or scolds.
- **Stories** ([PED-008](docs/pedagogy/PED-008-weekly-reading-rhythm.md)), below it: a period drop-down beside the heading, then three figures side by side for stories generated, started and finished. No card before the first generated story; a period with nothing says so in one line instead of showing zeros.
- There are no time totals, period tabs or explanatory footer (learner decision, 2026-12-23): the chart is the record of time. An unreadable usage file shows an amber notice with Retry, never blocking other screens.
- **Worth another look** (PED-005): one [disclosure](#disclosure) per language (a single language starts open) with the top 10 rows: the word and its latest meaning on one line. A row opens a detail sheet with Listen, the last lookup date and every meaning with its last sentence; opening it records nothing.
  - **Revisit** ([PED-009](docs/pedagogy/PED-009-revisit-cards.md)): eligible words are open when the learner arrives, as [reveal cards](#reveal-card) in a [carousel](#carousel) with Close, in place of the whole list and its footer, since the list shows the answers. After Close or the last answer the list shows, offering eligible words above it. Japanese readings appear only once a card is revealed. After a reveal, two equal quiet buttons record whether the learner remembered; remembering moves on and the last answer closes the cards with a toast. After a miss the card stays and, in place of the answers (paging stays, and coming back to a missed card shows them again; an answered card has an undo icon in the corner opposite its speaker, which brings the two answers back), equal tabs offer the word's sentence (shown at once as a piece of its story page when the story is saved: muted text around it and the screen's one filled button to read on from there; its words can be selected, so only the button opens the story), examples and an explanation, above one button to move on. Choosing a tab asks for it; a failure says so with Retry. Nothing is scored.
  - Clear (per language) swaps in an inline confirmation. A footer explains the ordering; the empty state says looked-up words appear here.

### Settings

- The Profile gear opens a Settings overview. Group display language with the link to the My languages page. Follow with theme, then vocabulary and reading preferences. Keep notification permission status beside the ready notification preference.
- Use titled groups and compact destination rows for AI services and models and App updates. The App updates summary labels the installed version and, in accent, an available update, naming whether it is for LingoMage or for App² so the two versions are never confused. Style group headings as small, muted uppercase labels to distinguish them from page titles and row labels, mark them up as headings on every Settings page, and never repeat the page title or the single row below as a group heading. Destination and navigation rows share the model row's height and SVG chevron; the Back button uses the chevron glyph, not a text character. The automatic-saving footnote sits below every Settings page, not under one group. Place card dividers between visible groups. Place Backup & restore last in Services and maintenance when the host supports it. Its secondary text explains that the action covers app data. On hosts with the bridged calls it opens LingoMage's own bottom sheet: Export data (primary) and Restore from a file, a privacy note, then a separate confirmation before data is replaced. Host failures appear as specific messages in the sheet; success is a toast (after a restore, on the reloaded page). Back restores focus and scroll to the originating row, then returns to the Profile gear.
- Group service connections above model choices, with connection and enabled state beside each service. Use spacing between the story and light model rows. Keep technical options in a closed Advanced [disclosure](#disclosure) below the models. Connecting a key-based service or custom endpoint opens LingoMage's key form: the key is masked with a show toggle, a link opens the provider's key page, and the save button checks the key with a busy state, then either a specific inline message or a toast. The App updates row opens LingoMage's update sheet: the version card, warnings for older versions, other sources and files the user edited, release notes, where it comes from, then Install with a progress bar; App²'s own update follows in the same sheet.
- **My languages** (PED-004) is a Settings page, also reached from the Profile row and the Create links. Back returns to the screen that opened it, at the same position. The destination row lists the languages in order; a single one adds its level and region, and with none it asks to add one. Enabled languages come first, as [disclosure](#disclosure) rows with a level summary (plus the active region when that language has several, and the language it is explained in only when that differs from the default; it may wrap), holding Reading level, Region (plain-language names sorted alphabetically; omitted for single-locale languages), Explanation language, language preferences and a red stop-learning action that keeps settings. Remaining languages are dashed add rows.
  - The default explanation language has its own card below the languages, each language listed by its own name. A language without its own choice says it follows the app, or the default once that is a specific language, with the resulting language in brackets ([display languages](docs/architecture/display-languages.md)).
  - With several languages each row has a 44px drag grip (also Arrow Up/Down, announcing the position); the order applies in Create. No position numbers.
- Reader preferences stay in the reader. Helpers explain benefits, conditions and extra AI requests.
- **Language:** Display language, each language listed by its own name. A refused App language change keeps the old value and says what to finish first ([display languages](docs/architecture/display-languages.md)).
- **Appearance:** Theme (dark, light or following the phone's theme), applied immediately across the whole app without reloading.
- **AI models:** one row each for Story model, Light model and Photo import model (only when the host can send images or has text recognition of its own), showing the current model. The app chooses the reasoning effort, so no effort is shown or offered. A row opens a [sheet](#dialogs-sheets-popovers-and-menus) with the models grouped by provider; at most one recommended model per provider carries a tag, and the chosen one shows a check. Choices apply immediately; the sheet closes after a choice, except for a light model, whose tasks are left to choose. The Light model sheet starts with Same as story model; once a separate model is chosen, its card holds the Use it for checkboxes, so they stay beside the selection however many models are listed. The ticks belong to the light model role, not to one model, and carry over when another is chosen. A failed save closes the sheet so its notice is visible. Above the rows, a Recommended setup card offers the recommended story and light model of each connected provider with one tap, switching provider when several are connected. A connected provider never silently disappears from the card: a recommended model the app cannot use is named on its line with the reason. If the provider offers it and only this app's model list leaves it out, the main action adds it and applies the setup; if a story or light model cannot be added, there is no action, only where to look; the card keeps the provider switch and model preview available after applying a setup and indicates when the previewed setup is in use.
- **Vocabulary notes:** a notes-per-chapter segmented selector with short labels that fit narrow screens; the helper says it applies to new chapters.
- **While you read:** background story context (on by default) and ready notifications (off by default; also turned on from the waiting note; when on but not allowed, a second helper says where to allow them).
- **Advanced:** split vocabulary notes, concurrent requests and automatic retries, each on by default with its cost in the helper.

### Workspace recovery

- **Unreadable required store:** a persistent panel before the active view naming the file, saying the original is kept, with Retry loading (never an automatic reset). Generation and settings edits are blocked; stories, Profile and Settings stay readable.
- **Preference save failure:** every affected control returns to its saved value without moving focus or losing typed text, and a persistent notice names the file, says the previous settings apply and offers Retry save. In the reader it sits above the safe area and any bar; only the visible copy is announced, once.
- Retry loading reloads only when no request, unsaved response or preference would be lost; otherwise it says what to finish first.
