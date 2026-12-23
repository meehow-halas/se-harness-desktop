# Implementation prompt

## Goal

Tool activity (088) also drives Claude Code sessions, with a value separate from omp's, and they always start and resume in fullscreen. Each control explains each value for its harness. The session settings move to a new Settings tab, Sessions. The task spec is the contract.

## Order

1. Main: the separate Claude Code value (the existing key stays omp's), `viewMode` and the fullscreen variable for Claude Code at start and resume. Tests. Live check of `viewMode` via `--settings` before going on; if it has no effect, stop and report.
2. Renderer: the Sessions tab and the moved cards, then the two Tool activity controls and their texts. Tests.
3. Guide pages, changelog, live check in the app.

## New dependencies

None.

## Existing code to reuse

- `src/main/status/harnessArgs.ts` (`claudeSettingsJson`).
- `src/main/main.ts` (`harnessArgs`, session environment).
- `src/shared/toolActivity.ts`, `src/renderer/settings/ToolActivitySetting.tsx`.
- `src/renderer/ui/Forms.tsx` (`SegmentedControl`), `src/renderer/settings/ThemeSetting.tsx` (`ThemeReadError`, `THEME_SAVE_ERROR`), existing `.card` and `.help` styles.
- `src/renderer/App.tsx` (Settings sections), `src/renderer/settings/GeneralView.tsx`, `src/renderer/settings/SessionLimitCard.tsx`.
- `tests/renderer/sidePaneSetting.dom.test.ts`, `tests/renderer/tilesPerRowSetting.dom.test.ts`: they render General.
- `tests/renderer/toolActivitySetting.dom.test.ts`, `tests/main/ompOverlay.test.ts`.
- `docs/guide/settings.md`, `docs/guide/harnesses.md`, `docs/guide/sessions.md`, `docs/guide/session-archive.md`, `docs/guide/terminal.md`, `docs/guide/orchestration.md`, `docs/guide/se-harness.md`.

## What not to change

- The omp overlay, the key that stores the omp value, and Cursor launch arguments.
- Behaviour and stored values of the moved cards.
- Claude hooks, status line and theme injection.
- tmux options and history capture (`src/main/sessions/tmuxServer.ts`), app shortcut map and terminal chords.
- No writes to user or project harness config.
