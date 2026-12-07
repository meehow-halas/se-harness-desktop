---
id: 032-preview-files-in-the-side-pane
title: Preview file contents in the Files side pane
status: todo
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
- Selecting a file (click, Enter, or arrow keys in the tree) loads it into the previewer. Only one file is shown at a time. Selecting a folder does not change the preview.
- Preview kinds:
  - **Text** (any readable UTF-8 file without a known type): plain text in a monospace view, with line numbers.
  - **Markdown** (`.md`, `.markdown`): two views, switched by an icon-button pair in the previewer header — **Source** (same as text view) and **Formatted** (rendered Markdown). The last choice is remembered per session or app-wide (decision D-M1 below). Rendered HTML must be sanitised; no scripts, no remote resource loads.
  - **JSON** (`.json`): two views switched by an icon-button pair in the previewer header — **Pretty** (parsed and re-indented, two spaces, with syntax colours) and **Raw** (the file text as stored, with syntax colours). Pretty is the default. A file that is not valid JSON shows Raw with a notice "Invalid JSON: <parser message>"; Pretty is then disabled.
  - **CSV** (`.csv`): two views switched by an icon-button pair — **Table** (first row as header, columns aligned, quoted fields and embedded commas or line breaks parsed per RFC 4180, CRLF and LF accepted) and **Raw** (file text, monospace). Table is the default. A row with a different number of fields than the header is shown as is, with the row marked. Table rows are capped at 5 000 (decision D-C1); beyond that a notice states the cap and Raw shows the full text.
  - **Code** (source files with a known language: `.ts .tsx .js .jsx .mjs .cjs .html .css .cs .py .go .rs .java .kt .swift .rb .php .sh .yml .yaml .toml .xml .sql .c .h .cpp`): monospace view with syntax colours. Colours come from theme tokens (see Architectural decisions).
  - **Image** (`.png .jpg .jpeg .gif .webp .svg .ico .bmp`): displayed scaled to fit the previewer.
  - **Unsupported / binary** (anything containing NUL bytes in its first 8 KB, or too large): no content; shows the file name, size and modification time and the text "No preview for this file" (and, for too-large text, the size limit).
- Size limit for content: 1 MB per file (decision D-S1). Larger files show the metadata state with the limit stated.
- The previewer has three states: loading, empty (no file selected: "Select a file to preview"), and error (unreadable file, file vanished, outside-root path: message from the main process, shown as text).
- Content refreshes when the file changes on disk while it is shown (the folder watcher from 031 already fires for the folder; the previewer re-reads the shown file when its folder changes).
- Insert path into session (Enter, menu, drag) keeps working from the tree. Enter in the tree stays "Insert path into session" (031 seam rule); opening a preview is by selection, not by Enter.
- The previewer is read-only. No editing, no writes.

## Acceptance criteria

- Files body shows previewer left and tree right; dragging the splitter changes widths; widths never go below 320 px per column or outside 25–75 %; relaunch restores the last split.
- Keyboard: focus on the splitter, arrow keys change the split by 5 %, the change is saved.
- Selecting a `.ts` file shows its text with colour-coded tokens (keywords, strings, comments differ in colour); a `.txt` file shows plain text.
- Selecting a `.md` file shows Source by default or the remembered view; the two icon buttons switch views; each button has an accessible name ("Source", "Formatted") and `aria-pressed`.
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

## Architectural decisions

- **Content IPC is new and main-process only.** The 031 tree never reads contents (`src/main/files/fileTree.ts` header). This task adds one read IPC (`files.readPreview`, name to be fixed by the Implementer) that takes a scope and a relative path, runs the same `resolveInsideRoot` and symbolic-link checks as the listing, applies the size limit and binary check in the main process, and returns either text, a base64 image payload with MIME type, or a "no preview" result with metadata. Nothing else reads the disk for the renderer.
- **Entry contract unchanged.** The `FileEntry` type from 031 stays. The previewer receives the selected entry (`path`, `absolutePath`, `kind`) and nothing more.
- **Pane layout:** the 031 side-pane kinds, the `SessionLayout` format and the Terminal | Files switch stay as they are. The vertical split is a separate stored value inside the Files area (for example a `files.previewSplit` key), so the existing layout format does not change.
- **Markdown and highlighting need libraries, and none is installed.** Verified: `package.json` dependencies contain no Markdown, sanitiser or highlighter package; `package-lock.json` has no `shiki`, `lowlight`, `highlight.js`, `prismjs`, `markdown-it`, `marked`, `remark`, `dompurify` entries (only transitive `mime`, `mime-types`, `whatwg-mimetype`, `sanitize-filename`). Renderer colours can use the existing token set (`src/renderer/styles/tokens.css`, `--font-mono` is defined). Options, each a new dependency that bumps the product version (see Versioning in CLAUDE.md):
  - (A) Add a Markdown parser with HTML output plus a sanitiser, and a highlighter (for example `highlight.js` or `Prism`-style token output mapped to tokens). Smallest, well-known, rendering matches common Markdown.
  - (B) Write a small Markdown subset (headings, lists, code, links, emphasis) and a small tokeniser for the listed languages. No dependency; limited coverage and more code to keep correct.
  - (C) Shiki (grammar-accurate highlighting, large grammar set, heavier bundle).
  The Architect recommends (A) for Markdown plus a highlighter, and it needs approval before the Implementer adds packages. The exact package versions are not checked here.
- **JSON and CSV need no new dependency.** JSON uses the built-in `JSON.parse` and `JSON.stringify`. CSV uses a small hand-written RFC 4180 parser (pure function returning rows, no DOM), tested directly. Both run in the renderer on the text the main process returned.
- **Images via data URL from main.** The renderer shows an image from a base64 data URL built in the main process. SVG is shown in an `<img>` element only (scripts in SVG do not run there), never inlined into the DOM.
- **Sanitised HTML only.** Rendered Markdown is produced from a sanitiser with scripts, event attributes, `iframe`, `object`, `embed`, and remote resources blocked. The Content-Security-Policy of the renderer is checked by the Implementer; if it does not block remote images, the sanitiser must.
- **Tests.** Behaviour of the IPC (path refusal, symlink refusal, size limit, binary detection, MIME type) is tested through the IPC handler with a real temporary directory (`tests/main/filesIpc.test.ts` is the model). Splitter clamping and persistence through the layout parser (`tests/renderer/sessionLayout.test.ts` is the model).

## Open decisions (defaults used; the user may change them)

- D-M1: Markdown view choice remembered per file type across the app (default) or per session.
- D-S1: size limit 1 MB (default). Changing it changes the IPC behaviour and tests.
- D-L1: library choice for Markdown and highlighting (A recommended; needs approval before adding packages).
- D-C1: CSV table row cap 5 000 (default). Changing it changes the acceptance criteria above.
- D-P1: file types outside the list (for example PDF, JSON as a collapsible tree, TSV): not in this task. PDF in an Electron renderer needs a separate check (not verified here), so it is left out.
