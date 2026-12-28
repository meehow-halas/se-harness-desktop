# Implementation prompt

Spec: `docs/features/120-context-aware-search-in-files-artifacts-tasks-changes-and-sessions.feature.md`

## Goal

Cmd+F / Ctrl+Shift+F starts the search that fits the open tab and the focus. Files, Artifacts and Changes have a search field above their list. Documents in Files, Artifacts and Tasks, and open diffs in Changes, have a floating find field.

## Order

1. The alignment fix and the fields above Artifacts and Changes, filtering in the renderer.
2. The Files search: the main-process call, then the field and the result tree.
3. The floating find for the file preview, the artifact preview and the tracker document.
4. The same find for the open diffs in Changes, with the diff as a focus target.
5. The chord: one decision for the key, the terminal and the menu; menu name and enabled state; shortcut list.
6. The user guide, and a check of layout and focus in a rendered window.

## New dependencies

None.

## Existing code to reuse

- `src/shared/shortcuts.ts`, `src/main/appMenu.ts`, `src/renderer/terminal/chords.ts` — the chord, the menu item and its enabled state, the shortcut list
- `src/renderer/projects/ProjectsView.tsx` (`runAction`, the focus region) and `src/renderer/shells/sessionLayout.ts` (`effectiveRegion`) — where the chord is decided today
- `src/renderer/ui/Forms.tsx` (`SearchField`), `src/renderer/tasks/tasksModel.ts` and `src/renderer/tasks/viewState.ts` — the field, matching, and search text kept per view
- `src/main/files/fileTree.ts`, `src/main/files/ipc.ts` — listing rules, scope and worktree resolution
- `src/renderer/files/filesModel.ts`, `src/shared/artifacts.ts` — tree rows
- `src/renderer/files/FilePreviewer.tsx`, `src/renderer/artifacts/ArtifactPreview.tsx`, `src/renderer/tasks/TrackerParts.tsx` — the three document views
- `src/renderer/changes/ChangesPanel.tsx` — the list, open files, diff loading, note markers and the hold on refresh
- `src/shared/changes.ts` — diff kinds (text, binary, too large) and line types
- `src/renderer/styles/base.css` (`.field`) — by reading the CSS, its bottom margin is what moves the Tasks icon; confirm it by measuring
- `src/renderer/ui/Button.tsx` (icon-only), `src/renderer/ui/Icon.tsx` (add `chevron-up`), `src/renderer/ui/Banner.tsx`, `src/renderer/styles/tokens.css` — parts of the search rows and the find field
- `src/renderer/sessions/HistorySearchPanel.tsx` (`SEARCH_DEBOUNCE_MS`) — the pause of the Files search

## What not to change

- The session history search (`src/renderer/sessions/HistorySearchPanel.tsx`, `src/main/sessions/historySearch.ts`), apart from focusing its field when the chord is used again
- The command palette, "Search history" in the session menu, and the Archive filter in project details
- The bottom margin of `.field` in forms and dialogs
- What the Tasks field matches, and "Open <KEY>" in it
- How review note references, note markers and the held refresh work
- The existing file calls: path checks and the ban on entering symbolic links stay
- When diffs are read, their size limit and the cap of "Expand all"
- Commit and push, and what they include
