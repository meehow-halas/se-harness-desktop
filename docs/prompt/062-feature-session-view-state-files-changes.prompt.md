# Implementation prompt

## Goal

Per session, Changes remembers expanded files and Files remembers expanded folders and the previewed file, restored when the pane is shown again (other tab, other session and back, hide and show). In memory only.

## Order

1. Confirm the causes already verified (spec Requirements 1-5) with a failing test first; no further repro of the tab-switch tree loss is needed (it works). Log `repro:` for the session-switch leak (`FilesPanel.tsx:66,96,122`: same instance, new scope, `useState` initialised only on mount).
2. A small per-session view-state store (paths only), keyed so a worktree root can be added later (061).
3. Files: fix the session switch (remount per key in `ProjectsView` where `FilesPanel` is rendered, or derive state from the key); persist and restore `previewEntry` through the same store (`:71`, `:191-194`); on restore, keep a folder whose read failed for a reason other than `Folder not found:` (error branch `:125-130`); reveal (054) still wins.
4. Changes: initialise and persist `expanded` from the store (`ChangesPanel.tsx:202`, `expandedRef`); drop paths absent from the list.
5. Tests per the spec Tests section; each of the three fails-today tests must fail before the fix.
6. Optional: cleanup on session archive/delete (`SessionDialogs.tsx:138,182`) only if a clean hook exists; otherwise skip and say so.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/files/FilesPanel.tsx` (`expandedByScope`, `readFolder`, reveal handling ~202) — existing per-scope map and restore loop
- `src/renderer/projects/ProjectsView.tsx` (~512 `useReviewNotes`, ~2554 TerminalView key, ~2597-2630 pane switch, `FilesPanel` at 2613/2664) — owner above panes
- `src/renderer/changes/ChangesPanel.tsx` (~254-280 refresh drops absent paths) — same rule for restore
- `tests/renderer/reviewNotesPersistence.dom.test.ts`, `tests/renderer/projectsViewOwner.dom.test.ts` — persistence-across-unmount test style

## What not to change

- `session.directory`, the shell, harness status code (`src/main/status/*`) and the review-notes behaviour of 058-060.
- 060's uncommitted work in the working tree (omp hook, adapters, notes); do not revert or fold into it.
- No persistence across app restart, no settings keys, no IPC changes (the missing-vs-transient distinction uses the existing message, see spec).
- Shipped paths change, so bump the version per CLAUDE.md (patch if no new behaviour counts as such; propose minor otherwise) and extend CHANGELOG.md.
