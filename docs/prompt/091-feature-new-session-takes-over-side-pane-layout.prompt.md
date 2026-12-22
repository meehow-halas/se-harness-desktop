# Implementation prompt

## Goal

A session created from an open session view starts with that view's side pane layout and, in the same directory, its expansion state.

## Order

1. Pure logic: the new session's layout from the source layout and displayed mode; same-directory check; view state copy. Tests.
2. Apply it on both creation paths before the new session view loads its layout. Tests.

## New dependencies

## Existing code to reuse

- `src/renderer/shells/sessionLayout.ts` — layout shape, parse, stored form, displayed mode, entering rule
- `src/renderer/worktrees/viewState.ts`, `src/renderer/worktrees/viewKey.ts` — expansion memory and its keys (Artifacts uses `session:<id>`)
- `src/renderer/projects/ProjectsView.tsx` — `quickStart`, `NewSessionDialog` `onStarted`, layout load on session change
- `src/renderer/terminal/TerminalView.tsx` — `focusOnAttach` (focus taken on attach, also by the pane's shell)
- `src/renderer/projects/ProjectsView.tsx` — `focusHarness`

## What not to change

- Layout loading behaviour for existing sessions, including `enteredLayout`
- `src/main/sessions/` and the session start contract
