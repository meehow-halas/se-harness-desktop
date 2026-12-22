# Implementation prompt

## Goal

A "Tool activity" setting that makes omp sessions print less by default, with the details one key away in the same terminal. The task spec is the contract.

## Order

1. Main: shared setting key, values and parser; overlay content built from two independent parts; the setting read at each start and resume. Tests with the fake omp binary. Check on omp 19.4.0.
2. Renderer: the control in Settings > General, with its description and save-failure handling. Tests.
3. Guide pages, changelog, live check in the app.

## New dependencies

None.

## Existing code to reuse

- `src/main/status/ompOverlay.ts` — overlay building and the `showHookStatus` read.
- `src/main/main.ts` (`harnessArgs`) — the call site, used by start and resume.
- `src/shared/theme.ts` — pattern for a setting key, values and parser.
- `src/renderer/settings/ThemeSetting.tsx`, `src/renderer/settings/GeneralView.tsx` — `SegmentedControl`, read and save errors.
- `tests/main/ompOverlay.test.ts` — the fake omp binary; the cases that expect no overlay stay valid for Detailed.
- `docs/guide/settings.md`, `docs/guide/harnesses.md`.

## What not to change

- The Claude Code and Cursor launch arguments, including `--settings`.
- The git segment behaviour of 037.
- The app's shortcut map and terminal chords: Ctrl+O and Ctrl+T must keep reaching the harness.
- Session history capture and the archive (`src/main/sessions/tmuxServer.ts`).

## Versioning

A new setting is a minor change. Propose the level to the user and wait for approval before bumping.
