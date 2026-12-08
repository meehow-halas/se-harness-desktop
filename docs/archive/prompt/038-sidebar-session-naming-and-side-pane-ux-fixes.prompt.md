# Implementation prompt

## Goal

All eight requirements of `docs/features/038-sidebar-session-naming-and-side-pane-ux-fixes.feature.md` working, each with a behaviour test where the logic is testable outside the DOM.

## Order

1. Naming: tag unwrapping in the shared name rule (R1), with unit tests.
2. Sidebar navigation: workspace and project clicks close the session view, details and archive; the visible-frame rule for workspace clicks (R2, R3).
3. Side-pane mode: default-mode setting and its use for sessions with no own mode (R5); mode chord in the shortcut table and its handler (R7); action tooltip (R6).
4. Shortcut hints on all controls with a chord (R8) and the pointer cursor (R4).
5. Version bump (patch, under shipped paths) and CHANGELOG line.

## New dependencies

None.

## Existing code to reuse

- `src/main/sessions/sessionName.ts` — `deriveAutoName`: the single place for name rules; called from `src/main/main.ts` for Claude Code, Cursor and omp.
- `src/renderer/projects/ProjectsView.tsx` — `selectWorkspace`, the palette workspace path (closes the session, details and archive), `closeOpenView`, `panForReturn` / `returnView` (pan only when not fully visible), the tree rows' `onActivate`.
- `src/renderer/projects/Canvas.tsx` — focus-request handling (currently always `centreOn`).
- `src/renderer/projects/viewState.ts` — `FocusRequest`, `useClearFocusRequestOnOpen`.
- `src/renderer/shells/sessionLayout.ts` — `DEFAULT_LAYOUT`, `parseLayout`, `enteredLayout`, `layoutJson`.
- `src/renderer/shells/SidePane.tsx` — the mode button and the Terminal | Files switch.
- `src/shared/shortcuts.ts` — `SHORTCUT_BINDINGS`, `primaryChord`; `src/renderer/ui/shortcutHint.ts` — `withChord`.
- `src/renderer/settings/GeneralView.tsx`, `src/renderer/settings/HiddenPathsSetting.tsx` — the settings pattern; `src/shared/filesSettings.ts` — the key-value setting pattern.
- `src/renderer/styles/base.css` — `.menu__item` (no cursor), the button cursor rules.
- `src/renderer/projects/strings.ts` — UI strings (`shell.splitView`).

## What not to change

- `resources/status/omp-hook.ts` and the hook payloads.
- The existing chords (Terminal, Files, focus, back to canvas) and `src/renderer/terminal/chords.ts`.
- The split geometry rules in `src/renderer/shells/sessionLayout.ts` (width limits, 320 px minimum, `displayedMode`).
- The database schema: no migration.
