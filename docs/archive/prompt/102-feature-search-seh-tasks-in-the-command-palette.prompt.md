# Implementation prompt

## Goal

Typed-query task search in the command palette that opens the Tasks tab on the task. Follow the spec of the same basename. Needs 095 and 099.

## Order

1. Task rows for the palette scope, read on open, with loading and error states.
2. Group placement and matching.
3. Opening the tab on the task.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/projects/shortcutTargets.ts` (`filterPalette`, `matchName`, `GROUP_ORDER` and the last-place rank of `ARCHIVED`)
- `src/renderer/projects/CommandPalette.tsx` — loading rows, Retry, stable highlight
- `src/renderer/projects/ProjectsView.tsx` — `buildPaletteItems`, `paletteScopeTarget`, `runPaletteItem`
- `src/renderer/projects/ProjectsView.tsx` (`openPalette` and the worktree read on `paletteOpen` / `paletteReload`) — pattern for reading on open and Retry
- `src/renderer/shells/paneFocus.ts` (`focusPaneWhenReady`) — focus on the task row
- the task reading of 099
- Worktree row in `src/renderer/projects/CommandPalette.tsx`: reuse its chips and accessible name only, not its layout (`palette__row--worktree` squeezes the name first)
- the chip texts and row order of the 099 Tasks list

## What not to change

- Order and ranking of the other palette groups
