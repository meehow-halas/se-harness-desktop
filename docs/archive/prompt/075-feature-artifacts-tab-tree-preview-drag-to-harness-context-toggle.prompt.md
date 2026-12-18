# Implementation prompt

## Goal

The Artifacts side-pane tab for session, workspace and project: live tree with scope, read-only markdown preview, drag and "Copy reference" of `artifact:` references, `context` toggle, shortcut and menu entry.

## Order

1. Pane kind, tab, shortcut and menu entry; IPC from the renderer to the 074 store (list, read, context toggle) and the change event.
2. Tree and preview with scope display, empty and error states.
3. Drag to harness and "Copy reference"; disabled state for unsupported harnesses.
4. `context` toggle with version handling.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/shells/sessionLayout.ts` — `PaneKind`, toggle rules.
- `src/renderer/files/FilesPanel.tsx`, `src/renderer/files/FilePreviewer.tsx`, `src/renderer/files/markdownPreview.ts` — tree and preview.
- `src/renderer/projects/ProjectsView.tsx:847-863` — harness drag-over and drop; add an artifact drag type next to `FILES_DRAG_TYPE`.
- `src/renderer/files/filesModel.ts` — quoting rules for inserted text.
- `src/shared/shortcuts.ts`, `src/main/appMenu.ts`, `src/renderer/projects/strings.ts` — shortcut, menu, strings.

## What not to change

- Behaviour of the Terminal, Files, Changes and Worktrees panes.
- The 074 store rules (no new write path from the renderer besides the `context` toggle).
