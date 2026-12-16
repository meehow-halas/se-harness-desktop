# Implementation prompt

## Goal

After a Files drag is dropped on the harness pane (Split), the harness terminal has keyboard focus.

## Order

1. Reproduce: confirm focus is not in the harness after drop (`harnessDrop`, `src/renderer/projects/ProjectsView.tsx:714`).
2. Fix: focus the harness terminal after the paste in the valid-drop branch only, as `insertIntoHarness` does (`ProjectsView.tsx:699`). Check whether a one-frame deferral is enough or the drag source's focus/dragend still wins.
3. Add a test for the drop behaviour (valid Files drop focuses; ignored drop does not). Patch version bump + CHANGELOG line if shipped paths change.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/projects/ProjectsView.tsx:699` — `insertIntoHarness` focus pattern (`terminalRef.current?.focus()` in `requestAnimationFrame`)
- `src/renderer/files/FilesPanel.tsx:259` — drag source (`onDragStart`), only to understand focus origin

## What not to change

- `src/renderer/files/FilesPanel.tsx` drag payload and `FILES_DRAG_TYPE`
- `insertText` format, drop-target highlight, OS file drop handling (still ignored)
