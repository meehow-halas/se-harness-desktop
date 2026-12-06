# Implementation prompt

## Goal

An in-app login shell per session, workspace and project, opened from their menus, the session view and the command palette, running in the app's tmux server in the scope's directory, one per scope object, ended with the scope's archive or delete. Read the UX/UI decisions section of the spec before the renderer phase.

## Order

1. Main process: shell service (scope -> cwd, tmux name, start-or-reuse, end), environment without `SEHD_*` and without the sehd bin dir, IPC + preload API, attach through the existing attach path. Tests for cwd per scope, reuse, restart after exit, missing directory, env.
2. Lifecycle: end shells on archive / delete of session, workspace, project (including nested objects); quit "end sessions" ends shells; "leave in background" keeps them; reattach after relaunch. Tests.
3. Renderer: entry points (session menu, session view, workspace menu, project menu, command palette) and the shell view per the spec's UX/UI decisions, reusing the terminal component.
4. Renderer rework (UX change after review, D1, D4, D10, D12-D15): replace the docked-under shell panel with a generic side pane in the open-session view.
   - The pane is a slot with a kind and a kind -> content lookup (registry or switch); the shell (terminal) is the only kind now, a read-only file tree comes later in the same slot. Do not hard-wire a shell panel into `ProjectsView.tsx`; layout, splitter, width, visibility, focus and the `toggleShell` shortcut belong to the pane.
   - Two layouts per session: Replace (session terminal or pane, full size, header stays) and Split (session terminal left, pane right, vertical splitter 25-75%, 320px minimum per pane, fall back to Replace display when too narrow).
   - Per-session settings through `window.seh.settings` (existing `settings` key-value store): an object value with layout, width and visibility, keyed by session id, shaped so a `kind` field can be added later. Entering a session: Split + stored shown -> pane shown, focus in the session terminal; Replace -> session terminal.
   - Refit both terminals on pane resize. Update the tests that assumed the docked panel. Workspace/project full-body shell (D2) stays as it is.

## New dependencies

None.

## Existing code to reuse

- UI reuse (Designer): `src/renderer/ui/Banner.tsx`, `ui/Menu.tsx`, `ui/Skeleton.tsx`, `ui/Button.tsx` (icon button); the open-view bar in `src/renderer/projects/ProjectsView.tsx:1637-1727`; `src/renderer/sessions/sessionMenu.ts`, `objectMenus.ts`, `CommandPalette.tsx`.
- `src/main/sessions/sessionService.ts` — cwd rule (`:126-129`), env filtering (`PASSED_ENV_KEYS`, `:86`), start guard, end with SIGTERM/SIGHUP grace.
- `src/main/sessions/command.ts` — building the tmux command.
- `src/main/sessions/tmuxServer.ts` — `createSession`, `has-session`, `killSession`.
- `src/main/sessions/attach.ts` — attaching a pty to a tmux session.
- `src/renderer/terminal/TerminalView.tsx` — the terminal view (theme, OSC52, search, screen reader).
- `src/renderer/sessions/sessionMenu.ts`, `src/renderer/projects/objectMenus.ts`, `src/renderer/projects/CommandPalette.tsx` — entry points.
- `src/main/sessions/archiveFlow.ts`, `src/main/projects/archiveProjectIpc.ts`, `src/main/projects/hardDelete.ts`, `src/main/projects/workspaceHardDelete.ts` — where scope ends happen.

## What not to change

- Database schema and migrations (`src/main/db/migrations.ts`): no shell table, no table or column for the pane settings, no change to the session data model.
- Main-process shell parts (phases 1-2: `src/main/shells/`, IPC, preload API, lifecycle) unless the pane rework strictly needs it.
- Harness profiles and sehd protocol / status router (`SEHD_*` issuance in `src/main/main.ts:299-305`).
- Session store, status, cost, unread, notifications, thumbnails and output storage: shells must not appear there.
- Version: bump per CLAUDE.md Versioning (new behaviour = minor; propose and wait for approval).
