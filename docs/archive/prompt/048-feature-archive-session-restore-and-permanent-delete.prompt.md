# Prompt: 048-feature-archive-session-restore-and-permanent-delete

## Goal
Rename "Delete session" to "Archive session", add Restore and Delete permanently for archived sessions in the project details Archive tab, and move the archive shortcut to Cmd+Shift+W / Ctrl+Shift+W (backToCanvas becomes Cmd+W / Ctrl+W). Spec: `docs/features/048-feature-archive-session-restore-and-permanent-delete.feature.md`.

## Order (phases)
1. Shortcuts: `src/shared/shortcuts.ts` (new `archiveSession` action, `backToCanvas` rebinding), `src/renderer/terminal/chords.ts`, shortcut list/hints (`src/renderer/projects/ShortcutListDialog.tsx`, `shortcutHint.ts`, macOS menu), with tests for both platforms.
2. Main: restore of one session and permanent delete of one archived session, with IPC in `src/shared/api.ts` and `sessions:changed` notification. Model on `src/main/projects/archiveRestore.ts`, `workspaceHardDelete.ts`, `src/main/sessions/archiveIpc.ts`, `archiveFlow.ts`; tests.
3. Renderer: rename copy (`sessionMenu.ts`, `SessionDialogs.tsx` `DeleteSessionDialog`, palette, strings in `src/renderer/projects/strings.ts`); dialog text and button style; shortcut handler in `ProjectsView.tsx` opening the dialog for the open session.
4. Archive tab (`ProjectDetailsView.tsx`): Restore and Delete permanently on session rows, plus a permanent-delete dialog modeled on `DeleteArchivedWorkspaceDialog`.
5. Manual check: archive, restore, delete permanently, shortcuts on macOS (Linux deferred per project memory), grep for leftover "Delete session".

## Dependencies
None new.

## Reuse
`DeleteArchivedWorkspaceDialog` and workspace restore/hard-delete flows, `Modal`/`Button` in `src/renderer/sessions/SessionDialogs.tsx`, `ArchiveListSessionDto`, `window.seh.sessions.onChanged`. UI: icon row buttons at `ProjectDetailsView.tsx:358-386` (`archive-restore`, `Icon` restore/trash) and dialog pattern at `SessionDialogs.tsx:385`; see spec UX/UI decisions D1-D10.

## Do not change
Behaviour of the archive action itself, workspace/project archive flows, DB schema beyond what permanent delete needs (no new migration unless unavoidable), session limit logic (045). Shipped-path change: bump version and extend `CHANGELOG.md` (minor, propose and wait for approval). Flag to the user before coding: Linux Ctrl+W conflicts with terminal "delete word" (see spec decisions).
