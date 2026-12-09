# Implementation prompt

## Goal

Files dragged from a system folder window (macOS Finder, Linux file manager) onto the harness in Split, and files pasted from the system clipboard, are inserted as absolute paths into the harness input, exactly like a Files-panel drop.

## Order

1. Drop: extend `harnessDragOver` / `harnessDrop` (`src/renderer/projects/ProjectsView.tsx:708-720`) to accept the OS `Files` drag type; resolve each `File` to a path via the preload bridge (`src/preload/preload.ts`; renderer is sandboxed, `src/main/main.ts:128`). Keep the highlight. Skip entries with no path.
2. Paste: the Cmd/Ctrl+V path is `pasteFromClipboard` in `src/renderer/terminal/TerminalView.tsx:229` and reads text only (`src/main/clipboard.ts`, `src/preload/preload.ts:42`). Add reading of copied file paths on the main side and prefer them over text only when the clipboard holds files. Verify per platform how Electron exposes file lists (macOS and Linux differ; check docs before choosing the API).
3. Reuse `insertText` (`src/renderer/files/filesModel.ts:77`) and focus handling from spec 040.
4. Tests for path extraction (files / text only / empty) and handler behaviour. Minor version bump and CHANGELOG (new behaviour; propose level and wait for approval, per CLAUDE.md).

## New dependencies

None expected; use Electron APIs.

## Existing code to reuse

- `ProjectsView.tsx:699-720` insert/drop handlers; `filesModel.ts:81-85` `FILES_DRAG_TYPE`, `parseDraggedPaths`, `insertText`.
- Drop highlight: reuse the `is-drop-target` class (`src/renderer/styles/sessions.css:1368`, `.open-view__session.is-drop-target`); no new style.
- Focus after insert: copy the `insertIntoHarness` focus step (`src/renderer/projects/ProjectsView.tsx:697-704`, `requestAnimationFrame(() => terminalRef.current?.focus())`); do not call `setAnnouncement` / `STRINGS.files.inserted` for this feature.
- `TerminalView.tsx` `paste` handle and clipboard IPC.

## What not to change

- Files panel drag source and payload; `insertText` format.
- `contextIsolation` / `sandbox` settings.
- Plain-text paste behaviour.
- Windows behaviour (out of scope).
