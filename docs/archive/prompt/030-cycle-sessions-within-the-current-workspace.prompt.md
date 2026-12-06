# Prompt: Cycle sessions within the current workspace

Goal: Next / Previous session from a session view cycle only within the open session's workspace (spec `docs/features/030-cycle-sessions-within-the-current-workspace.feature.md`).

Phase order:
1. Target logic: change `cycleSessionTarget` in `src/renderer/projects/shortcutTargets.ts` to scope the open-session case to the open session's workspace (wrap, single-session no-op, missing-from-list fallback). Keep the canvas branch as is.
2. Tests: update `tests/renderer/shortcuts.test.ts` ("cycles across the whole project and wraps") to the new contract; add cases for two workspaces, a single-session workspace, and the missing-session fallback. Use a fixture where the open workspace is not the first one, so a hardcoded first workspace fails.
3. Wiring check: `src/renderer/projects/ProjectsView.tsx:552-559` (chord, palette, menu share `runAction`); change only if needed to pass the open session's workspace.

New dependencies: none.

Reuse: `SessionRef.workspaceId`, `frameOrder`, `currentWorkspaceId` in `shortcutTargets.ts`; `appContext()` in `ProjectsView.tsx`.

Do not change: chords in `src/shared/shortcuts.ts`, labels and shortcut list, `src/main/appMenu.ts`, `nextNeedsInput` (still crosses projects), canvas behaviour of Next / Previous.

Versioning: shipped path change under `src/` — behaviour change; propose the version level per CLAUDE.md and add a CHANGELOG line.
