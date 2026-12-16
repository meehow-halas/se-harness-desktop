# Prompt: 051-feature-active-worktree-list-terminal-focus

## Goal
Add a "Worktrees" tab (session screen only) listing the repository's git worktrees read-only; clicking one opens the session Terminal on that directory. Spec: `docs/features/051-feature-active-worktree-list-terminal-focus.feature.md`.

## Order (phases)
1. Main: pure parser for `git worktree list --porcelain` + a service that resolves the session's effective directory, runs `git` with an argument list and timeout, returns DTO or a state (not a repo, git missing, error). Add DTO and IPC method to `src/shared/api.ts`, handler next to the Files IPC (`src/main/files/ipc.ts`), preload wiring in `src/preload/preload.ts`. Unit tests for parser and states.
2. Renderer: `WorktreesPanel` (list, states, refresh) under `src/renderer/` (e.g. a `worktrees/` folder), strings in the existing STRINGS table.
3. Extend the side pane kind (`'shell' | 'files'` in `ProjectsView.tsx`, `SidePane`, `switchPaneKind`, `togglePaneKind`, the persisted session layout) with `'worktrees'`. Session screen only; the workspace/project `shellView` pane keeps two tabs.
4. Click handler: call `openTerminalAt` (which uses `openInTerminal`) with the worktree directory; focus the Terminal.
5. UX/a11y checks (see criteria); manual check on macOS (Linux deferred per project memory).

## Dependencies
No new packages; use `child_process` `execFile` as in `src/main/files/fileTree.ts` / `src/main/sessions/tmuxServer.ts` for style.

## Reuse
`openInTerminal`, `cdCommandFor` (`src/renderer/files/`), `FilesPanel` structure and its IPC pattern, `SidePane`, the session directory resolution used by shells (029) and Files (031).

## Do not change
Terminal/Files behaviour, the 046 open-in-terminal semantics, workspace/project panes (follow-up), harness/tmux logic, session creation. Never run git write commands (no `worktree add/remove/prune`). Shipped-path change: minor bump needed (new tab); propose level and wait for approval, then bump `package.json`, `package-lock.json` and extend `CHANGELOG.md`.
