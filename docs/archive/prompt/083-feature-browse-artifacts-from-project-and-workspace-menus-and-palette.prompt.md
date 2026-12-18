# Implementation prompt

## Goal

"Browse artifacts" in the project and workspace context menus and in the command palette opens the Artifacts pane at project / workspace (palette: also session) scope, never disabled; the canvas Cmd/Ctrl+Shift+A chord is proven by a test for a selected project and workspace. Spec: `docs/features/083-feature-browse-artifacts-from-project-and-workspace-menus-and-palette.feature.md`.

## Order

1. Menus: string in `STRINGS.artifacts`, new action in `src/renderer/projects/objectMenus.ts`, handling in `onProjectMenu` / `onWorkspaceMenu`; unit test for the item lists, chord and enabled state (extend `tests/renderer/sidebarActions.test.ts`, which already asserts the workspace menu labels, or a new objectMenus test).
2. Palette: the "Browse artifacts" action and its condition (target without the directory filter) plus `runPaletteItem`; DOM tests for menu and palette (AC2, AC3).
3. Canvas chord test (AC4); fix only if it fails.
4. `CHANGELOG.md`: one line under the existing `[0.22.0]` entry. No version bump.

Check that the tests of steps 1–2 fail without the change (AC5).

## New dependencies

None.

## Existing code to reuse

- `src/renderer/projects/objectMenus.ts` — `filesItem` is the pattern (label, `primaryChord`), without the disabled / hint part.
- `src/renderer/projects/ProjectsView.tsx` — `openShell(scope, name, 'artifacts')` (~752, skips `shellOk` for artifacts); `canvasShellChord` (~970); `currentShellTarget` (~1398); palette actions (~1452) and `runPaletteItem` (~1465); `onProjectMenu` (~2095), `onWorkspaceMenu` (~2120).
- `src/renderer/projects/shortcutTargets.ts` — `canvasShellTarget`.
- `tests/renderer/canvasShellChord.test.ts`, `tests/renderer/paletteRows.dom.test.ts`, `tests/renderer/filesPanelMenu.dom.test.ts`, `tests/renderer/projectsViewOwner.dom.test.ts` — existing fixtures for chord, palette and projects-view DOM tests.

## What not to change

- `src/main/artifacts/*`, `src/renderer/artifacts/ArtifactsPanel.tsx` — other sessions are editing them.
- `src/renderer/projects/strings.ts` and its tests — shared with other sessions: add only the one string, re-read the file right before editing.
- `src/main/appMenu.ts` — app menu stays as is.
- `currentShellTarget()`'s directory filter for "Open shell" / "Browse files".
- `package.json`, `package-lock.json` version — no bump; extend the `[0.22.0]` CHANGELOG entry.
- `docs/features/081-*`, `docs/prompt/081-*`, `docs/feature-log/081-*` — another task.
