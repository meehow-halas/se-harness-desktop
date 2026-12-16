# Prompt: 049-feature-session-archive-navigation

## Goal
After the open session is archived (dialog confirmed), open the previous session of the same workspace (the next one if it was first), or show the project canvas if none remain. Spec: `docs/features/049-feature-session-archive-navigation.feature.md`.

## Order (phases)
1. Pure target picker (previous in workspace list order, fallback next, else null) next to similar helpers, e.g. `src/renderer/projects/shortcutTargets.ts` (see `cycleSessionTarget`); unit tests.
2. Wire it into the `DeleteSessionDialog` `onDeleted` handler in `src/renderer/projects/ProjectsView.tsx` (~l.2831): when the deleted session is the open one, open the target via the normal open path (`showSession`, ~l.972) instead of `setOpenSession(null)`; else keep today's behaviour. Keep toast, announcement and canvas focus rule.
3. Announcement and focus check (UX criteria); manual check on macOS (Linux deferred per project memory).

## Dependencies
Task 048 must be done first (shortcut and renamed dialog). No new packages.

## Reuse
`cycleSessionTarget` in `src/renderer/projects/shortcutTargets.ts`, `sessionsByWorkspace` order in `ProjectsView.tsx`, `showSession`, `setAnnouncement`, `toasts`.

## Do not change
The archive action itself, main process and IPC, session limit logic (045), the shortcut table (048), navigation when a non-open session is archived. Shipped-path change: bump version and extend `CHANGELOG.md` (if 048 is unreleased, extend its entry; otherwise propose level and wait for approval).
