# Prompt: 098-feature-cmd-t-terminal-shortcut

## Goal

Cmd+T on macOS acts as the Terminal chord, as `docs/features/098-feature-cmd-t-terminal-shortcut.feature.md` says.

## Order

1. Shortcut table and tests.
2. Guide page.

## New dependencies

None.

## Existing code to reuse

- `src/shared/shortcuts.ts` — the shortcut table and its `toggleShell` rows; the first row of an action sets the shown chord and the menu accelerator.
- `tests/renderer/shortcuts.test.ts` — matching, chord text and accelerator tests.

## What not to change

- Linux bindings.
- Cmd+J as the first `toggleShell` row.
- The toggle and focus logic in `src/renderer/projects/ProjectsView.tsx`.
- `src/renderer/terminal/chords.ts`.
