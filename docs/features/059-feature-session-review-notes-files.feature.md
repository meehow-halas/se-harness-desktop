---
id: 059-feature-session-review-notes-files
title: Review notes in Files preview and non-source views
status: todo
type: feature
depends: [058-feature-session-review-notes-changes]
relates: []
tracker:
ui: true
---

# Review notes in Files preview and non-source views

## Abstract

Extends the review notes core from 058 to the Files pane of a session: after opening a file preview, the user selects lines and asks a question, raises a remark or discusses it, with the same Cmd+L flow, list and insertion. Because some previews are not 1:1 with the source (formatted Markdown, pretty JSON, CSV table, images), this task defines what reference each view yields.

## Requirements

- Same flow, list bar, insertion, status gating, freezing and stale behaviour as 058, in the Files preview of a session only (not workspace / project Files). The shared list is the one from 058; notes added in Files and Changes appear together.
- No selection: the note is about the whole open file.
- Frozen content: while there is a selection or the note field is open, the Files preview does not refresh; a changed file shows "Changed, refresh"; after adding, cancelling or deselecting it refreshes by itself.
- Reference per view:
  - Source, Raw, plain code: exact lines and quote.
  - Formatted Markdown: selected text plus the line range of the whole block (markdown-it block tokens carry line maps).
  - Pretty JSON: file and quote, no line numbers.
  - CSV table: file, the table row number ("row 12") and its content; a selection of several rows covers all selected rows: `path rows 12-15` plus the content of those rows (a long selection is shortened as in 058).
  - Image / no preview: whole-file note.
- Jump to code from the list opens the file preview at the note's place where the view allows it. A deleted or moved file shows "File not found" and opens nothing (same text as in Changes).
- Markers on commented lines (shared part from 058): in Source / Raw / plain code the icon at the first commented line's number and a strip along the range; formatted Markdown: marker at the block; CSV table: at the first selected row, strip along the selected rows. Pretty JSON, images and whole-file notes have no line marker; they are represented only by the header count. The header count itself always shows the number of all notes of the shown file, in every view, also when some of them have line markers (same rule as the file header in 058). Pressing a marker expands the list and focuses that note.
- Switching the preview view (Formatted / Source and so on) while the note field is open clears the selection only; the typed text and the remembered code stay.
- The stale check also runs after each refresh of a shown file that has notes.
- Paths in the inserted text and in the popover are relative to the folder the session's harness runs in, when the file is inside it; otherwise absolute. Not repository-relative: a session may run in a subfolder of the repository or outside any repository. Same rule as 058.
- State owner: the Files bar and the open composer (refs, position, header index, draft) use the same owner as 058: `useReviewNotes` in `src/renderer/projects/ProjectsView.tsx` (around line 512), above the side pane, not `FilePreviewer`. A Files preview that unmounts (side-pane kind change, session change) keeps the list, the Restore copy, the draft and the open composer.
- Cmd+L (Linux Ctrl+Shift+L): the 058 window-level listener, acting only when focus or the text selection is inside the Files preview pane (or focus is in the popover), once per press; ignored when another editable field or the terminal has focus. Binding in `src/shared/shortcuts.ts` (shared with 058, not added twice).
- Insertion: same code as 058 (`src/shared/reviewNotes.ts`): control characters are sanitised before insertion; the stale check also runs just before insertion; files outside the session folder are not checked (as 058). Status gating as 058, including omp `needs_input` staying blocked (accepted limitation, see Known limitations).
- Markers follow the 058 marker rules by reference: the icon at the line number shows the note numbers ("1,2"); several notes on one line give one marker that selects all of them in the list; the strip is 2 px, absolutely placed; hover on a marker or on a bar row highlights the note's lines; colours are the amber tokens `--color-need` / `--color-need-bg`.

## Acceptance criteria

- Cmd+L with a selection in each view above creates a note with the specified reference; inserted text follows the 058 format.
- Notes from Files and Changes share one list and one insertion.
- Preview freeze and "Changed, refresh" behave as specified.
- Not available in workspace / project Files.
- Tests cover reference building for each view (Markdown block range, JSON, CSV row, image) with inputs that differ from any hardcoded default.
- Markers appear per view as specified (code lines, Markdown block, CSV row); none in pretty JSON, images or for whole-file notes (represented only by the header count). The header count shows all notes of the shown file in every view, also when some have line markers; a test covers a file with both marked and unmarked notes.
- Switching the preview view with the note field open keeps text and remembered code and clears only the selection; a test covers it.
- Jump to a deleted or moved file shows "File not found".
- Paths: a test with a session running in a repository subfolder (a file inside it gives a path relative to that folder, a file outside it but in the repository gives the absolute path) and a test with a session outside any repository (files inside the session folder are relative, a file outside is absolute). Fixtures use folder names that differ from any hardcoded default.
- UX: keyboard operable except selecting a code fragment (not in v1; a whole-file note works by keyboard alone), accessible selection and note field in the preview.
- UX: with focus in the session Files preview and an open file shown in Source / Raw / code, Markdown, JSON, CSV, image, "No preview" or "too large", Cmd+L (Linux Ctrl+Shift+L) opens the 058 popover at the selection start (the line where the selection starts, as 058); with no selection it opens at the preview header as a whole-file note.
- UX: with no open file ("Select a file to preview"), while the preview is loading, or in the read-error state, the chord does nothing and shows no message.
- State owner: a test (like `tests/renderer/reviewNotesPersistence.dom.test.ts` for Changes) shows that the list, draft and open composer survive the Files consumer unmounting and coming back; it fails if the state lives in `FilePreviewer`.
- Cmd+L in the Files pane is ignored when another editable field or the terminal has focus (negative test that fails without the guard) and acts once per press.
- Insertion sanitises control characters and re-checks stale notes before insertion with the 058 code; a test covers a Files note.
- Header count button in Files: the count is a button named "n review notes" (or "1 review note") that expands the list and focuses the file's first note. A DOM test covers the Files header. (The Changes header is changed in 060.)
- Preview region name: the Files preview region keeps its accessible name (`previewRegion`) in every state, including image, "No preview" and "too large"; a DOM test checks the name and keyboard reachability in each state.
- Multi-file reference menu, popover resize listener, `ProjectsView` owner placement and the popover anchor tests: owned by 060 (they cover the shared code in both panes).
- omp `needs_input` blocks insertion in Files; a test covers the same gate as Changes. The empty-input exception is owned by 060 (shared gate).
- UX: the popover is placed below the anchor, above when there is no room below, else at the pane edge with at least 8 px gap, and never overlaps the selection; it follows scroll and resize as in 058.
- UX: Esc in the popover returns focus to the preview region and keeps the selection; after Enter the selection is cleared and focus is in the preview region; after Cmd/Ctrl+Enter focus is in the harness (as in 058). Decided difference from 058: Files returns focus to the preview region on Esc and after Enter (058 returns it on Esc to the element focused when the chord was pressed, and after Enter to the file header button), because the named preview region is the stable target in Files.
- UX: in workspace / project Files the chord does nothing and no add-note action is offered.
- UX: the popover shows the reference the agent will get, with `path` = the file path relative to the session's folder (absolute when the file is outside it), as in 058: Source / Raw / plain code `path:start-end` (1-based source lines) plus the quote; formatted Markdown `path:start-end (block)` plus the selected text as quote, where start-end is the source line range from the first selected block's start to the last selected block's end (a selection across several blocks gives one range); pretty JSON `path` plus the selected text as quote, without line numbers; CSV table `path row N` plus the row content for one row, and `path rows N-M` plus the content of all selected rows for several (shortened as in 058 when long), N and M being values in the `#` column (the table always has it, `src/renderer/files/FilePreviewer.tsx:251`); image, "No preview" and "too large" `path`, whole-file note.
- UX: a CSV selection across several rows gives one reference covering them all (`path rows N-M` plus their content); a single row stays `path row N`.
- UX: while a selection or the note field exists the preview does not refresh; a changed or removed file shows a keyboard-reachable "Changed, refresh" control in the preview header, announced through `role="status"`; after add, cancel or deselect the preview refreshes by itself; refreshing a removed file shows "File not found" (as in Changes) and keeps its notes.
- UX: switching the preview view clears the selection; with no note field open it unfreezes the preview; with the note field open the typed text and remembered code stay, and the preview stays frozen (with "Changed, refresh" if it changed) until the field is closed.
- UX: jump from the shared list opens the file, switches to a view that can place the note when the current one cannot, scrolls to the place, highlights it with an outline plus a tinted background for 2 seconds (not colour only), and moves focus to the preview region at that place; for pretty JSON, images, "No preview" and whole-file notes it only opens the file and moves focus to the preview region; for a deleted or moved file it shows "File not found" (announced, same text as in Changes) and opens nothing.
- UX: markers: Source / Raw / plain code show an icon at the first line's number and a strip along the range (a range partly outside the viewport shows the strip over the visible part); formatted Markdown a marker at the block; CSV table at the first selected row, with the strip along the selected rows; pretty JSON, image, "No preview", whole-file and "Code changed" notes have no marker and are represented only by the note count in the preview header, with a warning icon for "Code changed".
- UX: the header count is a button named "n review notes" (or "1 review note"); it shows the number of all notes of the shown file in every view, also when some have line markers; pressing it expands the shared list and focuses the first note of that file.
- UX: each marker sits outside the selectable text and the quote, is keyboard reachable, has an accessible name with the note number and the beginning of its text, and pressing it expands the shared list (or only moves focus when already expanded) and focuses that note; Esc in the list returns focus to the marker that was pressed when it still exists, otherwise to the preview region.
- UX: gutter line numbers have `user-select: none` and `aria-hidden`, and the preview region keeps its accessible name (`previewRegion`, `src/renderer/projects/strings.ts:240`).
- UX: the shared bar (region "Review notes") shows the same notes in Files and in Changes, and uses the 058 grid list, messages, empty-note rules and strings from `src/renderer/projects/strings.ts`.
- UX: "Add review note" is added to `src/shared/shortcuts.ts` with Cmd+L / Ctrl+Shift+L (no other binding uses `KeyL`, checked) and to the shortcut list, as in 058.

## Architectural decisions

- Reuses the 058 core; this task only adds per-view reference resolvers and the Files panel wiring. Depends on 058; its phase 0 go / no-go is passed (Go, 058 log row 12), so that dependency is satisfied.
- State owner: `useReviewNotes` in `ProjectsView` (above the side pane), as 058 after its reviewer round 3, because the Files preview unmounts on a pane kind change and the notes, draft and open composer must survive it.
- Cmd+L is one window-level listener with a focus / selection guard (as 058), not a per-pane handler.
- Popover anchor: the line where the selection starts, in both panes (the 058 code). Not the selection end.
- Header count: a button named "n review notes" in Files. The Changes header (058, a plain span) is changed in 060 (`src/renderer/changes/ChangesPanel.tsx` ~1012-1015), so until 060 is done the two headers differ.
- Markdown uses block-level line ranges in v1 (not inline positions) because that is what the renderer's tokens give.
- Not in v1: JSON key paths.

## UX/UI decisions

Reuses from 058 without redefining (see its **UX/UI decisions**: popover, key hint, shared bar, grid list, messages, "Code changed", focus and empty-note rules, reference menu, markers rules): the popover, shared bar (region "Review notes"), grid list, messages, "Code changed", empty-note rules, reference menu for multi-file notes, strings in `src/renderer/projects/strings.ts`, theme tokens. Existing Files preview: `src/renderer/files/FilePreviewer.tsx` (states: idle line 109, loading 141, error 152, image 164, no-preview / too large 177, text views below; regions with `previewRegion` at 145, 156, 247, 296, 308; image and no-preview areas have `tabIndex={0}` but no region role or name today; this task gives them the preview region name, see acceptance).

- Chord and states: Cmd+L (Linux Ctrl+Shift+L, `KeyL`, unused today) works in the session Files preview with a file shown. The popover sits at the selection start (the line where the selection starts, as 058), or at the preview header for a whole-file note. It goes below the anchor, above when there is no room, else at the pane edge with 8 px gap, never over the selection. With no open file, while loading, or in the read-error state the chord does nothing and says nothing (nothing stable to reference). "No preview", "too large" and images allow a whole-file note (the file exists). Not offered in workspace / project Files. The binding goes into `src/shared/shortcuts.ts` and the shortcut list.
- Focus: Esc returns focus to the preview region and keeps the selection; after Enter the selection is cleared and focus is in the preview region; after Cmd/Ctrl+Enter focus is in the harness (as in 058).
- Keyboard: selecting a fragment by keyboard is not in v1; a whole-file note works by keyboard alone.
- Reference in the popover (`path` = path relative to the session's folder, absolute when the file is outside it, as in 058): Source / Raw / plain code `path:start-end` and quote; formatted Markdown `path:start-end (block)` where start-end is the source line range from the first selected block's start to the last selected block's end, quote = selected text; pretty JSON `path` plus quote, no line numbers; CSV `path row N` plus row content, N = the `#` column (always present, `FilePreviewer.tsx:251`); a multi-row selection gives `path rows N-M` plus the content of all selected rows (shortened as in 058 when long), no first-row-only rule; image / "No preview" / "too large" `path`, whole-file. The granularity is visible so the user knows how exact it is.
- Freeze: with a selection or an open field the preview does not refresh; a changed or removed file shows "Changed, refresh" in the preview header (keyboard reachable, `role="status"`); after add, cancel or deselect it refreshes by itself; refreshing a removed file shows "File not found" and keeps its notes. A view switch clears the selection; without an open field it unfreezes; with the field open the text and code stay and the preview stays frozen until the field closes.
- Jump from the list: opens the file, switches to a view that can place the note if the current one cannot, scrolls, highlights with outline plus tint for 2 seconds (not colour only), focus to the preview region at that place. Pretty JSON, images, "No preview" and whole-file notes: file only, focus to the preview region (intended: no exact place exists, so no false precision). Deleted or moved file: "File not found", announced, nothing opens.
- Markers: per view as in the criteria; a range partly outside the viewport shows the strip over its visible part. The preview header always shows a count button ("n review notes") with the number of all notes of the shown file, in every view, also when some have line markers; notes with no exact place (pretty JSON, image, "No preview", whole-file, "Code changed") are represented only by it. Pressing it expands the list and focuses the file's first note; a CSV marker sits at the first selected row with the strip along the range; "Code changed" adds a warning icon. Markers are outside the selection and quote, keyboard reachable, named with note number and text start; press expands the list (or only focuses when expanded) and focuses the note; Esc in the list returns focus to the pressed marker if it exists, else the preview region.
- Accessibility: gutter numbers `user-select: none` and `aria-hidden`; the preview region keeps its name.

## Decisions

Closed; reflected in the text above:

- Popover anchor: the line where the selection starts, in both panes (058 code).
- Header count: a button "n review notes" in Files; the Changes header is changed in 060.
- Focus after Esc and Enter in Files: the preview region (decided difference from 058).

## Known limitations

Accepted from 058; not changed by this task:

- omp `needs_input` with an empty input line stays blocked: `ompInputEmpty` is always false (the omp input line cannot be read). Insertion is blocked in Files as in Changes. Lifting it is owned by 060 (`060-feature-session-review-notes-gaps`), which fixes the shared gate for Changes and Files.
