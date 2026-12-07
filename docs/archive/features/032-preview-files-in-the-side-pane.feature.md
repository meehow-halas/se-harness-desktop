---
id: 032-preview-files-in-the-side-pane
title: Preview file contents in the Files side pane
status: done
type: feature
depends: [031-browse-project-workspace-and-session-files-in-the-side-pane]
relates: []
tracker:
ui: true
---

# Preview file contents in the Files side pane

## Abstract

The Files pane (031) lists directories but cannot show what a file contains. This task splits the Files section vertically: a previewer on the left shows the selected file (one at a time), the directory tree sits on the right. Both parts resize by drag, and the split is remembered. The previewer renders text, Markdown (source and formatted, switched by icon buttons) and source code with syntax colours; image files show as images. Users of the desktop app are engineers who want to check what an agent is working on without leaving the app.

## Requirements

- Layout: inside the Files pane the body is split into two columns, previewer left, tree right. The tree is the right column (031 tree behaviour unchanged).
- The splitter between the two columns is draggable with the pointer and with the keyboard (arrow keys step, as the session side-pane splitter does; `sessionLayout.ts` KEY_STEP_PCT).
- Widths are clamped to a sensible range: each column at least `MIN_PANE_PX` (320 px) and between `MIN_WIDTH_PCT` (25) and `MAX_WIDTH_PCT` (75) of the Files body. Reuse these constants, not new ones.
- The chosen split is stored (app settings key-value store, like the side-pane layout) and restored after relaunch. Unknown or missing stored values fall back to the default (50 %).
- Clicking a file selects it and loads it into the previewer. Arrow keys in the tree move the focus and load the focused file without changing the selection (consultant C3.2). Enter does not open a preview (see the insert rule below). Only one file is shown at a time. Selecting a folder does not change the preview.
- Preview kinds:
  - **Text** (any readable UTF-8 file without a known type): plain text in a monospace view, with line numbers.
  - **Markdown** (`.md`, `.markdown`): two views, switched by an icon-button pair in the previewer header — **Source** (same as text view) and **Formatted** (rendered Markdown). Formatted is the default (user decision Q9). The last choice is remembered per session or app-wide (decision D-M1 below). Rendered HTML must be sanitised; no scripts, no remote resource loads.
  - **JSON** (`.json`): two views switched by an icon-button pair in the previewer header — **Pretty** (parsed and re-indented, two spaces, with syntax colours) and **Raw** (the file text as stored, monospace, no syntax colours: user decision 2026-12-07). Pretty is the default. A file that is not valid JSON shows Raw with a notice "Invalid JSON: <parser message>"; Pretty is then disabled.
  - **CSV** (`.csv`): two views switched by an icon-button pair — **Table** (first row as header, columns aligned, quoted fields and embedded commas or line breaks parsed per RFC 4180, CRLF and LF accepted) and **Raw** (file text, monospace). Table is the default. A row with a different number of fields than the header is shown as is, with the row marked. Table rows are capped at 5 000 (decision D-C1); beyond that a notice states the cap and Raw shows the full text.
  - **Code** (source files with a known language: `.ts .tsx .js .jsx .mjs .cjs .html .css .cs .py .go .rs .java .kt .swift .rb .php .sh .yml .yaml .toml .xml .sql .c .h .cpp`): monospace view with syntax colours. Colours come from theme tokens (see Architectural decisions).
  - **Image** (`.png .jpg .jpeg .gif .webp .svg .ico .bmp`): displayed scaled to fit the previewer.
  - **Unsupported / binary** (anything containing NUL bytes in its first 8 KB, or too large): no content; shows the file name, size and modification time and the text "No preview for this file" (and, for too-large text, the size limit).
- Size limit for content: 1 MB per file (decision D-S1). Larger files show the metadata state with the limit stated.
- The previewer has three states: loading, empty (no file selected: "Select a file to preview"), and error (unreadable file, file vanished, outside-root path: message from the main process, shown as text).
- Content refreshes when the file changes on disk while it is shown (the folder watcher from 031 already fires for the folder; the previewer re-reads the shown file when its folder changes).
- Insert path into session (Enter, menu, drag) keeps working from the tree. Enter in the tree stays "Insert path into session" (031 seam rule); opening a preview is by selection, not by Enter.
- The previewer is read-only. No editing, no writes.
- Side-pane shortcuts follow Claude Code muscle memory (user request): on macOS **Cmd+J** toggles the Terminal pane (the existing `toggleShell` action, today Cmd+Shift+T) and **Cmd+Shift+F** stays the Files chord (031, unchanged). Linux chords stay as they are (D-K2, D-K3).
- Both chords work from anywhere in the open session view: the harness terminal, the shell terminal, the Files tree, the previewer. They follow the existing toggle rule (`togglePane` in `src/renderer/shells/sessionLayout.ts`): pane hidden → show the pressed kind and focus it; the pressed kind shown → hide the pane, focus returns to the harness; the other kind shown → switch to the pressed kind and focus it.
- Ctrl+J on macOS (Control, not Command) is not an app chord: it reaches the focused terminal as a line feed (Claude Code uses Ctrl+J for a new line in its input).
- The new chord appears wherever the chord table is shown: the shortcut list (Help > Keyboard Shortcuts), Settings > Keyboard, the palette, and the macOS Session menu accelerator.
- View switches (Markdown Source / Formatted, JSON Pretty / Raw, CSV Table / Raw) show an icon only, no visible text; the view name is the tooltip and the accessible name (user decision Q6).
- JSON colours: Pretty is syntax-coloured; Raw is plain monospace text with no colours (user decisions Q9, Q10).
- CSV: blank lines (a record with one empty field) are skipped in Table; they are not rows and not marked as a field-count mismatch.
- Files area look (user decision Q8): the previewer splitter is the session splitter control (`open-view__splitter`); the refresh button sits in the top corner of the tree column, takes no row of its own and does not cover the tree scrollbar; the Files area background is the shell background (`--term-bg`); every side pane (Terminal and Files) has a border under its bar; neither the side-pane bar nor the Files area shows the session name.

## Acceptance criteria

- Files body shows previewer left and tree right; dragging the splitter changes widths; widths never go below 320 px per column or outside 25–75 %; relaunch restores the last split.
- Keyboard: focus on the splitter, arrow keys change the split by 5 %, the change is saved.
- Selecting a `.ts` file shows its text with colour-coded tokens (keywords, strings, comments differ in colour); a `.txt` file shows plain text.
- Selecting a `.md` file shows Formatted by default (user decision, 2026-12-07) or the remembered view; the two icon buttons switch views; each button has an accessible name ("Source", "Formatted") and `aria-pressed`.
- A `.md` file with `<script>` or `<img src="https://…">` renders without running the script and without loading the remote image.
- Selecting a `.json` file shows Pretty by default; Pretty and Raw switch by the icon buttons (`aria-pressed`, accessible names "Pretty", "Raw"). Pretty re-indents with two spaces; Raw shows the stored text unchanged.
- A `.json` file that does not parse shows Raw with the notice "Invalid JSON: …" and the Pretty button is disabled.
- Selecting a `.csv` file shows the Table view by default; a quoted field containing a comma or a line break stays one cell; Raw shows the stored text unchanged.
- A `.csv` file with more than 5 000 rows shows the first 5 000 rows in Table with the cap notice; Raw shows all of it (within the 1 MB limit).
- A `.csv` row with a different field count from the header is marked in Table.
- Selecting a `.png` shows the image; selecting an `.svg` shows it as an image and runs no script.
- Selecting a binary file (for example one with NUL bytes) shows "No preview for this file" with name, size and modification time; no content is sent to the renderer.
- Selecting a file larger than 1 MB shows the size-limit message; the content is not read in full.
- A missing file shows the error state with the main-process message; no crash.
- Only one file is shown; selecting another file replaces the previous content (no stale content after a fast change: the previous request's result is discarded).
- Empty state shown before any selection.
- The IPC refuses paths outside the scope root and paths through symbolic links (same checks as the listing, `resolveInsideRoot`).
- Git-ignored and hidden (031 hidden patterns) files: a file reachable in the tree is previewable; a file hidden by the hidden-pattern setting is not in the tree and therefore not previewable.
- macOS, session view, pane hidden: Cmd+J shows the Terminal pane and focuses the shell terminal; Cmd+J again hides it and focus returns to the harness terminal.
- macOS, Files shown with focus in the Files tree: Cmd+J switches the pane to Terminal and focuses the shell terminal; Cmd+Shift+F then switches back to Files and focuses the tree; Cmd+Shift+F again hides the pane.
- Cmd+J pressed in the harness or the shell terminal sends no bytes to the PTY. Ctrl+J in either terminal sends a line feed (not taken by the app). Cmd+Shift+J still runs "Next session needing input"; Cmd+Shift+T still toggles Terminal (D-K1).
- macOS shortcut list and Settings > Keyboard show ⌘J for "Switch between session and shell"; the Session menu item "Switch Between Session and Terminal" shows Cmd+J as its accelerator. Linux list unchanged (Ctrl+Shift+T, Ctrl+Shift+E).
- On the canvas the chords do nothing (menu items disabled, `menuItemEnabled` needs an open session); with a modal dialog or the palette open they wait (existing `onAppKey` rule).
- View-switch buttons show an icon and no text; hovering shows the view name, and the accessible name is the same text (user decision Q6).
- A valid `.json` file in Pretty shows coloured tokens; in Raw the same file shows no token colours (user decisions Q9, Q10).
- A `.kt` file shows syntax colours (Kotlin).
- A `.csv` file with blank lines shows no empty table rows for them and marks no row because of them.
- The previewer splitter has the same look as the session side-pane splitter; the refresh button is in the tree column corner, adds no row above the tree and does not cover its scrollbar; the Files area background matches the Terminal pane; both side panes show a border under the bar; the session name appears neither in the side-pane bar nor in the Files area (user decision Q8).
- UX: the previewer has a header row with the file name (relative path, truncated in the middle, full path in a tooltip) on the left and the view-switch icon buttons on the right; the header is shown for every state except empty.
- UX: view switches (Markdown Source/Formatted, JSON Pretty/Raw, CSV Table/Raw) are an icon-button pair, each button 24 px at least, with an accessible name, a tooltip with the same text, and `aria-pressed`; exactly one of the pair is pressed. Files with no alternative view show no switch.
- UX: a disabled Pretty button (invalid JSON) has `disabled`, keeps its tooltip, and the notice "Invalid JSON: <parser message>" sits in a strip under the header, announced with `role="status"`.
- UX: empty state shows the centred text "Select a file to preview"; loading shows a skeleton or spinner with `aria-busy="true"` on the content region, shown only after 150 ms so quick loads do not flash; error shows the main-process message as text with `role="alert"`, with no stack trace.
- UX: the unsupported / binary / too-large state shows the file name, size and modification time as a definition list, and the text "No preview for this file" (plus the limit for too-large text), centred in the previewer.
- UX: the splitter is a vertical handle with `role="separator"`, `aria-orientation="vertical"`, `aria-valuenow` (percent), `aria-valuemin` 25, `aria-valuemax` 75, a visible focus ring, a pointer target at least 8 px wide, and a resize cursor.
- UX: the text and code view has a line-number gutter that is not selectable, so copying text yields no numbers; long lines scroll horizontally (no wrap); the content region is focusable (`tabindex="0"`) so it scrolls by keyboard.
- UX: the CSV Table has a sticky header row, `<th scope="col">` for headers, a row-number column, and a marked row (icon plus text "Field count differs", not colour alone) for a row with a different field count; the cap notice sits above the table.
- UX: syntax colours come from theme tokens only (no literal colours in the highlighter), work in light and dark themes, and keep a contrast ratio of at least 4.5:1 against the code background.
- UX: the selected file is marked in the tree (`aria-selected`) and stays marked while the previewer shows it; selecting a folder does not change the marking of the previewed file.
- UX: images are scaled to fit with `object-fit: contain` on a neutral checker or surface background (so transparent images are visible), have an `alt` equal to the file name, and are never upscaled beyond their natural size.
- UX: rendered Markdown uses the app's body text tokens, with headings, lists, code blocks and tables styled; links are shown as text with the target in a tooltip and do not navigate the app; a click on a link opens nothing (no remote load).
- UX: when the file changes on disk while shown, the content is replaced in place without the loading state, and the scroll position and the chosen view are kept.
- UX: all previewer strings (names, tooltips, states, notices) go through the project's i18n, and focus order follows the visual order: previewer header buttons, content region, splitter, tree.

## Architectural decisions

- **Content IPC is new and main-process only.** The 031 tree never reads contents (`src/main/files/fileTree.ts` header). This task adds one read IPC (`IPC.filesReadPreview`, `src/main/files/preview.ts`) that takes a scope and a relative path, runs the same `resolveInsideRoot` and symbolic-link checks as the listing, applies the size limit and binary check in the main process, and returns either text, a base64 image payload with MIME type, or a "no preview" result with metadata. Nothing else reads the disk for the renderer.
- **Entry contract unchanged.** The `FileEntry` type from 031 stays. The previewer receives the selected entry (`path`, `absolutePath`, `kind`) and nothing more.
- **Pane layout:** the 031 side-pane kinds, the `SessionLayout` format and the Terminal | Files switch stay as they are. The vertical split is a separate stored value inside the Files area (for example a `files.previewSplit` key), so the existing layout format does not change.
- **Markdown and highlighting libraries (D-L1, user decision Q5: option A).** markdown-it, dompurify, highlight.js; options B (hand-written subset) and C (Shiki) rejected.
- **JSON and CSV need no new dependency.** JSON uses the built-in `JSON.parse` and `JSON.stringify`. CSV uses a small hand-written RFC 4180 parser (pure function returning rows, no DOM), tested directly. Both run in the renderer on the text the main process returned.
- **Images via data URL from main.** The renderer shows an image from a base64 data URL built in the main process. SVG is shown in an `<img>` element only (scripts in SVG do not run there), never inlined into the DOM.
- **Sanitised HTML only.** Rendered Markdown is produced from a sanitiser with scripts, event attributes, `iframe`, `object`, `embed`, and remote resources blocked. The Content-Security-Policy of the renderer is checked by the Implementer; if it does not block remote images, the sanitiser must.
- **Tests.** Behaviour of the IPC (path refusal, symlink refusal, size limit, binary detection, MIME type) is tested through the IPC handler with a real temporary directory (`tests/main/filesIpc.test.ts` is the model). Splitter clamping and persistence through the layout parser (`tests/renderer/sessionLayout.test.ts` is the model).
- **Shortcuts: one table, no new action.** Cmd+J is one more `toggleShell` row in `SHORTCUT_BINDINGS` (`src/shared/shortcuts.ts`), macOS only, Shift not held, placed before the Cmd+Shift+T row so it is the primary chord (menu accelerator, Settings > Keyboard, palette). `src/renderer/terminal/chords.ts` does not change: the terminal key handler (`src/renderer/terminal/TerminalView.tsx:241-245`) already withholds every `matchShortcut` hit from the PTY, and the window handler runs it. Tests in `tests/renderer/shortcuts.test.ts` style: Cmd+J matches `toggleShell` on mac, Ctrl+J matches nothing on mac or Linux, Cmd+Shift+J stays `nextNeedsInput`, `chordsFor` / `electronAccelerator` output.
- **Conflicts checked (code, 2026-12-07).** macOS Cmd+J: free (no row in `SHORTCUT_BINDINGS`; `nextNeedsInput` is Cmd+Shift+J, `src/shared/shortcuts.ts:49`, Shift required so no overlap; no handler in `chords.ts`; Files tree keys `src/renderer/files/FilesPanel.tsx:204-233` use no letter keys). macOS Cmd+Shift+F: already Files (`src/shared/shortcuts.ts:54`; `chords.ts:28-29` keeps it off search). Linux Ctrl+J: line feed for the shell and the Claude Code newline; as an app chord it would be withheld from the PTY by `TerminalView.tsx:245`. Linux Ctrl+Shift+F: terminal search (`src/shared/shortcuts.ts:51`, `src/renderer/terminal/chords.ts:29`), the reason 031 chose Ctrl+Shift+E (`src/shared/shortcuts.ts:33,55`). Linux Ctrl+Shift+J: `nextNeedsInput` (`src/shared/shortcuts.ts:49`). Linux has no menu bar (`src/main/appMenu.ts` `installAppMenu`), so no accelerator conflict there.
- **Claude Code facts.** Verified: Claude Code's interactive-mode docs list Ctrl+J as the new-line control sequence. Not verified: that the Claude desktop app binds Cmd+J to its terminal and Cmd+Shift+F to files (only unofficial sources found; one lists Cmd+Shift+F as search). The macOS chords follow the user's statement.
- **Libraries chosen (D-L1, user decision Q5: option A).** `markdown-it` renders Markdown, `dompurify` sanitises its HTML, `highlight.js` (common bundle) gives token classes coloured by theme tokens; `@types/markdown-it` is a dev dependency. The renderer CSP allows `img-src data:` so image previews (data URLs from main) load; remote images stay blocked.
- **Preview IPC as built.** Channel `IPC.filesReadPreview` (`src/main/files/ipc.ts:53`), reader `src/main/files/preview.ts`. A path hidden by the 031 hidden patterns is refused as not found, like a missing file. The read is capped at the size limit, never the whole file.
- **Version (user decision Q7).** No bump: the 032 line is in the untagged `[0.8.0]` entry of `CHANGELOG.md`; `package.json` stays 0.8.0.

## UX/UI decisions

- **Structure (D1).** Previewer = header row (file name, view switch) over one content region; tree and the 031 pane bar are unchanged. Reason: one predictable place for the switch whatever the file type.
- **View switch (D2, Q1).** An icon-button pair with `aria-pressed`, tooltip, accessible name and a 24 px target, not a segmented text control or tabs. Reason: user choice; consistent with the icon-only actions in `SidePane.tsx` and the project convention for icon actions (ux-conventions).
- **Splitter (D3).** Separator semantics with value, min and max, visible focus, 8 px pointer target; reuse the session side-pane splitter look and `sessionLayout.ts` clamping. Reason: same control, same behaviour, no new pattern.
- **States (D4).** Empty text, loading (delayed 150 ms, `aria-busy`), error (`role="alert"`, main-process text), no-preview (metadata list). Reason: the three required states plus the metadata state, each with one clear message.
- **Refresh (D5).** A change on disk replaces content silently, keeping scroll and view; no loading flash. Reason: the watcher can fire often, and a flash would lose the reading position.
- **Text and code (D6).** Monospace (`--font-mono`), non-selectable line numbers, horizontal scroll instead of wrapping, focusable region. Reason: code lines keep their shape; keyboard users can scroll.
- **Colours (D7).** Syntax colours only from theme tokens, 4.5:1 contrast in both themes. Reason: WCAG 2.2 AA and theme consistency.
- **CSV table (D8).** Sticky header, `th scope="col"`, row numbers, mismatched rows marked by icon and text. Reason: orientation in long tables; meaning not carried by colour alone.
- **JSON notice (D9).** The invalid-JSON notice is a status strip under the header, Pretty disabled with its tooltip kept. Reason: the user sees why Pretty is unavailable without losing the Raw view.
- **Images (D10).** Fit to the previewer, never upscaled, neutral background for transparency, `alt` = file name. Reason: faithful display and basic accessibility.
- **Markdown (D11).** Formatted view uses body text tokens; links do not navigate and load nothing. Reason: consistent with the sanitiser rule and avoids leaving the app.
- **Text and focus (D12).** All strings through i18n; focus order follows the visual order (previewer, splitter, tree); the selected file stays marked in the tree. Reason: accessibility and the project's i18n practice.

## Open decisions (defaults used; the user may change them)

- D-M1: Markdown view choice remembered per file type across the app (default) or per session.
- D-S1: size limit 1 MB (default). Changing it changes the IPC behaviour and tests.
- D-L1 (decided by the user, Q5): option A — markdown-it, dompurify, highlight.js.
- D-C1: CSV table row cap 5 000 (default). Changing it changes the acceptance criteria above.
- D-P1: file types outside the list (for example PDF, JSON as a collapsible tree, TSV): not in this task. PDF in an Electron renderer needs a separate check (not verified here), so it is left out.
- D-K1 (decided by the user, Q4): macOS Cmd+J is added next to Cmd+Shift+T, which keeps working. Cmd+J is the chord shown in the menu and lists.
- D-K2 (decided by the user, Q4): Linux Terminal stays Ctrl+Shift+T. Ctrl+J is not taken because it is the line feed the shell and Claude Code need; Ctrl+Shift+J is already "Next session needing input".
- D-K3 (decided by the user, Q4): Linux Files stays Ctrl+Shift+E. Ctrl+Shift+F stays terminal search.

## Open items after implementation (2026-12-07)

Requirements above stay in force; these are the places where the code does not meet them yet.

- D-M1 not done: the Markdown view (default Formatted) is kept only while the previewer is mounted (`src/renderer/files/FilePreviewer.tsx:46`), not remembered across the app or relaunch.
- Header truncation: the file name is cut at the end with an ellipsis (`src/renderer/styles/sessions.css:1437-1443`), not in the middle as the UX header criterion requires. Full path in the tooltip is met.
- Arrow keys preview the focused file without changing the selection (`src/renderer/files/FilesPanel.tsx:217-219`), so after arrow keys the previewed file is not the `aria-selected` one; the UX criterion "selected file stays marked while the previewer shows it" holds for click, not for arrow keys.
- `src/renderer/files/FilesPanel.tsx` tree rows were re-indented (wrapped in the split); no behaviour change intended (consultant C3.8 not applied).
- No run of the built Electron app yet: the previewer, splitter, CSP and shortcuts are verified by unit and DOM tests only.
