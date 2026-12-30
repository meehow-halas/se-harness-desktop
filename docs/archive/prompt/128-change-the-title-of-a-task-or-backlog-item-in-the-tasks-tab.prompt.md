# Implementation prompt

Spec: `docs/features/128-change-the-title-of-a-task-or-backlog-item-in-the-tasks-tab.feature.md`.

## Goal

The title of a task or backlog item can be changed from its preview in the Tasks tab, and the file, the preview and the list agree at once.

## Order

1. Replacing the title in a file's text, and reading it back.
2. The guarded write in the main process and its call from the renderer.
3. The edit in the preview head, its unavailable and error states, and the refresh after saving.
4. The guide.

## New dependencies

None.

## Existing code to reuse

- `src/shared/frontMatter.ts`, `frontmatter()` in `src/main/seh/sehProject.ts` — how a title is read; the write must match it
- The `sehTasksReadDoc` handler in `src/main/seh/ipc.ts` — which paths belong to a view; the write is narrower (specs and backlog items only)
- `src/main/files/preview.ts` — size limit, UTF-8 check, symbolic link refusal
- `src/main/status/ompOverlay.ts` — temporary file and rename
- `src/renderer/tasks/useSehTasks.ts` (`refresh`), `PreviewSource` in `src/renderer/files/FilePreviewer.tsx` — reading the list and the document again
- `src/renderer/tasks/TasksPanel.tsx` — the preview heads of a task and an item
- `docs/designs/ux-conventions.md`, `src/renderer/ui/` — controls and patterns
- `RenameSessionDialog` in `src/renderer/sessions/SessionDialogs.tsx` — the dialog pattern; `Modal`, `TextField`, `Banner`, `Button` (`iconOnly`, `softDisabled`) and the `edit` icon in `src/renderer/ui/`

## What not to change

- File names, task keys and session links
- `.seh/`, the seh skills and the tracker scripts
- How titles are read and which title wins
- The list's rows, menu and drag
