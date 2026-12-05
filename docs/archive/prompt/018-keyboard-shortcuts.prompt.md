# Implementation prompt

## Goal

Every shortcut in the spec table works on macOS and Linux where it applies (zoom on the canvas; search, focus session bar, copy / paste and back to canvas in an open session; the rest on every screen), keys outside the table and the macOS system shortcuts behave as the spec says, and the shortcut list, tooltips and macOS menu show the same set.

## Order

1. Shortcut map in `src/shared` with the macOS / Linux mapping; Linux Shift chords matched by `event.code`.
2. Extend the chord handling to work app-wide, outside the terminal too, with the per-screen scope and modal blocking from the spec.
3. Actions: new session (same path as the 017 frame "+", dialog on error), close view, next / previous, jump 1–9, next needing input (incl. "maybe needs input", across projects), canvas zoom, Settings.
4. Command palette (sessions, workspaces, projects, actions).
5. Main process: macOS app menu and Linux without a menu bar (`src/main/main.ts`, `Menu`); replace clashing Electron defaults; IPC so the palette's "Quit SE Harness" opens the existing quit flow.
6. Shortcut list, tooltips and menu chips (only where the chord does the same thing), Keyboard card and first-run hint.
7. Tests per platform, including non-US layout cases.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/terminal/chords.ts` — chord matching and `isMacPlatform`.
- `src/renderer/terminal/TerminalView.tsx` — where keys are taken before the terminal.
- `src/renderer/projects/Canvas.tsx` — zoom actions.
- `src/renderer/status/display.ts` — "needs input" status.
- 017 components: dialog shell, menu behaviour, toast, status badge, icons, tokens.
- `src/renderer/projects/dialogs.tsx` (`Modal`) — shortcut list and palette shell.
- `src/renderer/sessions/SessionTile.tsx` (`nextMenuIndex`) — wrapping list movement.
- `src/renderer/projects/ProjectsView.tsx` (`showRequested`, `selectWorkspace`, `closeOpenView`, `onTileAction`) — palette and session chord targets.

## What not to change

- How keys outside the table are passed to the PTY.
- Existing 006 chords (copy, paste, back, focus bar, search) keep working.
- Visual design (task 017).
- The 007 quit flow itself (the palette only opens it).
