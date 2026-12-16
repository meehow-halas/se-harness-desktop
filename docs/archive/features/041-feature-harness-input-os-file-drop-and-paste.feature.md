---
id: 041-feature-harness-input-os-file-drop-and-paste
title: Drop and paste files from the OS into the harness input
status: done
type: feature
depends: []
relates: [040-bug-harness-input-focus-after-file-drop]
tracker:
ui: true
---

# Drop and paste files from the OS into the harness input

## Abstract

Files can reach the harness input only by dragging from the session Files panel or "Insert path into session". The user also wants to drag files from a system folder window (Finder on macOS, the file manager on Linux) and to paste copied files, with the same result as a Files drop: the absolute paths are inserted into the harness input as pasted text, without Enter. Source: docs/backlog/harness-input-file-drop-and-paste.md.

## Requirements

- Dropping one or several files or folders from a system folder window on the harness pane (Split view) inserts their absolute paths into the harness input, in the same text format as a Files drop (`insertText`). The drop-target highlight shows for such a drag too.
- Pasting (Cmd/Ctrl+V in the harness terminal) when the clipboard holds copied files inserts their absolute paths in the same format. When the clipboard holds plain text, paste behaves as today.
- Works on macOS and Linux. Windows is out of scope.
- A drop of non-file content (text, images with no file path) and a drop with no resolvable path do nothing: no insertion, no focus change.
- Focus behaviour after the drop follows spec 040 (focus goes to the harness input after a valid drop).
- The drag/drop and paste handling must work under the existing renderer isolation (`contextIsolation: true`, `sandbox: true`); resolving a dropped or copied `File` to a path happens through the preload/main boundary, not by loosening those settings.
- Open question Q1 (see log): whether paste must also work for files copied in apps other than a file manager. Default in this spec: paste inserts paths for whatever file references the system clipboard holds, whichever app put them there; no per-app detection or filtering. Items with no file path (for example a copied image bitmap) insert nothing. Amendment (user decision): when the clipboard holds no text and no file list (an image), paste sends Ctrl+V to the harness, which reads its own clipboard image.

## Acceptance criteria

- Dropping files from Finder (macOS) onto the harness in Split inserts their absolute paths into the harness input.
- Dropping files from the Linux file manager does the same.
- Pasting copied files (copied in any app, e.g. Finder or the Linux file manager; Q1 default) inserts their absolute paths into the harness input; pasting copied text still inserts the text.
- A drop or paste with several files inserts all paths in the existing multi-path format.
- A non-file drop or paste inserts nothing and does not steal focus.
- Files-panel drops and "Insert path into session" behave as before, including the announcement "Insert path into session" makes today.
- UX: while an OS file drag is over the harness pane in Split, the pane has `.is-drop-target` (2px dashed `var(--color-accent)` outline, offset -4px), the same as a Files-panel drag; a non-file drag (text, link) leaves the pane without the class and without `preventDefault`. The class is removed on leave, drop and drag end.
- UX: after a valid drop or paste, the harness input has focus and the paths sit in it without Enter and without any confirmation step.
- UX: a drop or paste with no resolvable path leaves the terminal content, focus and the aria-live region unchanged, and shows no error message; with some resolvable files, only those paths are inserted.
- UX: after a valid OS drop or paste the aria-live region text is unchanged (no `STRINGS.files.inserted`) and no new message or toast appears; a tester checks the live region and screen.
- UX: the feature adds no new visible control, and paste via the keyboard gives the same inserted text and focus as the drop.
- Tests cover: path extraction from a drop/paste payload with files, with text only, and empty; the handler inserting through the existing paste path only for valid input.

## Architectural decisions

- Reuse the harness drop and paste route (`harnessDrop`, `terminalRef.current.paste(insertText(paths))`) rather than a second insertion mechanism; the OS file drop becomes one more accepted source next to `FILES_DRAG_TYPE`.
- Sandboxed renderers cannot read a `File`'s path directly; use Electron's file-path resolution exposed through the preload bridge. For paste, the clipboard file list is read on the main side next to the existing clipboard IPC, since the text-only `clipboard.readText` cannot see files.
- Drop highlight and drag-over accept the OS `Files` type in addition to `FILES_DRAG_TYPE`.
- Scope: harness input only; no change to the Files panel drag source, `insertText` format, or the shell pane.

## UX/UI decisions

- D1: An OS file drag over the harness pane in Split shows the existing drop-target highlight (`.open-view__session.is-drop-target`, `src/renderer/styles/sessions.css:1368`: `outline: 2px dashed var(--color-accent); outline-offset: -4px`), identical to a Files-panel drag. No new style. The highlight clears on drag leave, on drop and on drag end (cancelled drag, Esc), for OS drags too. — consistency, one visual language for "drop here"; no stuck outline.
- D2: `harnessDragOver` (`src/renderer/projects/ProjectsView.tsx:707-709`) accepts a drag whose types include `Files` or `FILES_DRAG_TYPE`: it calls `preventDefault`, sets `dropEffect = 'copy'` and the highlight. A drag with neither type (text, links) keeps today's behaviour: no `preventDefault`, no highlight, no drop effect. — the user sees the target only when a drop will do something.
- D3: A drop inserts paths as pasted text, without Enter and without a confirmation step. — user decision: a confirmation on drop is an unnecessary extra step.
- D4: Route for OS drop and paste: the `harnessDrop` route (`ProjectsView.tsx:710-716`), i.e. `terminalRef.current.paste(insertText(paths))`, followed by the focus step `requestAnimationFrame(() => terminalRef.current?.focus())` (the step at `ProjectsView.tsx:703`), per spec 040. The route does NOT call `insertIntoHarness` and so does not call `setAnnouncement(STRINGS.files.inserted)` (`ProjectsView.tsx:704`) and does not switch Replace to Split. An invalid drop or paste does not change focus. — the user can continue typing at once; no announcement per D5.
- D5: No screen-reader announcement and no message on an OS drop or paste: `setAnnouncement` and `STRINGS.files.inserted` are not called on this route. Existing paths are unchanged: "Insert path into session" (`insertIntoHarness`) keeps its announcement, and a Files-panel drag drop keeps its current behaviour. — user decision; the inserted text in the focused terminal is the feedback.
- D6: Paste is the Cmd/Ctrl+V chord in the harness terminal (the existing paste handler, `src/renderer/terminal/TerminalView.tsx:229`, which today reads text through the clipboard IPC). It first asks main for the clipboard file list; with a file list it gives the same result as the drop (same `insertText` format, same focus step). When the clipboard holds both a file list and text, the file list wins (a file manager often also puts the file name as text). Text-only paste keeps today's route unchanged. The shell pane is unchanged. — keyboard users get full parity with the pointer path.
- D7: A drop or paste with no resolvable path (text, bitmap, unreadable file) is silent: no insertion, no error, no announcement, no focus change. When only some files resolve, the resolvable paths are inserted and the rest are skipped silently. — nothing actionable for the user, avoids noise.
- D8: The feature adds no new control, label, tooltip or UI text; no i18n strings are added. — the interaction is gesture and shortcut only.
- D9 (amended by user decision): Layout is unchanged by a drop or paste (no switch of Split/Replace, no shell pane change); the drop target is the harness pane whenever the harness is shown, in Split and in Replace (harness only). — scope of spec 041; the Files-panel behaviour stays as before.

## Open questions

- Q1 (default applied, not answered by the user): should paste also work for files copied in apps other than a file manager? Default: yes, same code path, no per-app filter. Change if the user answers otherwise.
