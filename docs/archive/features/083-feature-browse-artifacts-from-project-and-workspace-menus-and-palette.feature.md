---
id: 083-feature-browse-artifacts-from-project-and-workspace-menus-and-palette
title: Browse artifacts from the project and workspace menus and the palette
status: done
type: feature
depends: []
relates: [075-feature-artifacts-tab-tree-preview-drag-to-harness-context-toggle, 081-feature-explain-artifacts-tree-scope-and-agent-context-columns]
tracker:
ui: true
---

# Browse artifacts from the project and workspace menus and the palette

## Abstract

The Artifacts pane opens at project and workspace scope only through the app menu and the Cmd/Ctrl+Shift+A chord. Users who work from the sidebar context menus or the command palette have no way to reach it there, while "Open shell" and "Browse files" are offered in both places. This task adds a "Browse artifacts" entry to the project and workspace context menus and to the command palette, and confirms the canvas chord opens the pane for the focused project or workspace.

## Requirements

- R1. The project context menu and the workspace context menu (tree and frame, the same item list) have a "Browse artifacts" item placed directly after "Browse files". Selecting it opens the Artifacts pane at that project's or workspace's scope, the same pane the app menu "Browse Artifacts" opens.
- R2. The item shows the chord of the `artifacts` shortcut (Cmd+Shift+A on macOS, Ctrl+Shift+A on Linux) the same way "Browse files" shows its chord.
- R3. The item is never disabled and has no hint: artifacts are stored per project in the app and need no directory. A project or workspace without a directory still opens the Artifacts pane from it.
- R4. The command palette has a "Browse artifacts" action next to "Open shell" and "Browse files". It acts on the same target as those actions (the open session, else the current workspace, else the selected project), but without the directory condition: it is listed whenever such a target exists, also when that target has no directory, and is absent when there is none.
- R5. The canvas chord Cmd/Ctrl+Shift+A with no session open opens the Artifacts pane for the selected workspace, else the selected project (079 target rule), also when that target has no directory; the app menu item "Browse Artifacts" is enabled in that state and shows its chord. Reading of the current code says this already holds (`src/renderer/projects/ProjectsView.tsx:970-983`, `src/shared/shortcuts.ts:314`, `src/renderer/projects/ProjectsView.tsx:1725`); the task proves it with a test and fixes it only if the test fails.
- R6. Wording: "Browse artifacts" (sentence case, as `STRINGS.files.browse` "Browse files"). The English string lives in `STRINGS.artifacts` in `src/renderer/projects/strings.ts`.
- R7. `CHANGELOG.md`: extend the existing `[0.22.0]` entry with a line for this task. No version bump and no new version entry.

## Acceptance criteria

- AC1. `projectMenuItems` returns, in order: New workspace, Edit…, Project details, Open shell, Browse files, Browse artifacts, Archive project…, Delete project…; `workspaceMenuItems` returns: New session…, Open shell, Browse files, Browse artifacts, Edit…, Position and size…, Delete workspace…. The new item is enabled with no hint also when the shell-disabled argument is true, and with a platform given its shortcut equals `primaryChord('artifacts', platform)`. Selecting it calls the run callback with the new action.
- AC2. A DOM test of the projects view: choosing "Browse artifacts" from a project's context menu opens the Artifacts pane at project scope, and from a workspace's context menu at workspace scope, including a project or workspace without a directory.
- AC3. A DOM test: the palette lists "Browse artifacts" when the current target has no directory (where "Open shell" and "Browse files" are absent), and running it opens the Artifacts pane at that scope.
- AC4. A test: with no session open, the `artifacts` chord opens the Artifacts pane for the selected workspace, and for the selected project when no workspace is selected, also when the target has no directory.
- AC5. The tests of AC1–AC3 fail on the code before this change.
- AC6. `CHANGELOG.md` has one new line for this task under `[0.22.0]`; `package.json` and `package-lock.json` versions are unchanged.

## Architectural decisions

- A new `artifacts` value in `ProjectAction` and `WorkspaceAction`, handled in the existing `onProjectMenu` / `onWorkspaceMenu` by `openShell(scope, name, 'artifacts')`, so the project details page and the deferred workspace menu (`pendingMenu`) get it with no extra path. `openShell` already skips the directory check for `'artifacts'`.
- The menu item is not given the `shellDisabled` flag: the directory rule (029 D5) is about a working directory, which artifacts do not use.
- Palette: a target lookup without the directory filter is used for the artifacts action, and the existing `currentShellTarget()` keeps its filter for shell and files; both must resolve to the same object order (session, workspace, project).
- Palette chord display follows the sibling actions: "Open shell" and "Browse files" show no chord in the palette (they are not in `ACTION_CHORD_IDS`), so "Browse artifacts" shows none either (Q1).
- Placement after "Browse files" keeps the side-pane browse items together, in the app menu's order (Files, then Artifacts).
- Shared files are edited concurrently by other sessions (`src/main/artifacts/*`, `src/renderer/artifacts/ArtifactsPanel.tsx`, `src/renderer/projects/strings.ts` and its tests): edits to shared files are minimal and each file is re-read right before it is edited. Do not change `src/main/artifacts/*` or `src/renderer/artifacts/ArtifactsPanel.tsx`.
- Do not change `src/main/appMenu.ts` (its title-case "Browse Artifacts" follows the macOS menu convention).

## UX/UI decisions

- Menu item: same row style, icon (if siblings have one) and chord display as "Browse files"; label "Browse artifacts". Never disabled, no hint, so the user always gets the pane from the menu (D1, D2).
- Palette: "Browse artifacts" is a plain action row like "Open shell" / "Browse files", no chord shown (consistent with siblings, Q1). Listed whenever a target exists, also when it has no directory (D3).
- Result of selecting it: the Artifacts pane opens at the target's scope, same pane and focus behaviour as the app menu item; no extra toast or dialog (D4).
- Keyboard and a11y: the item is a menu item (role and arrow-key navigation inherited from the existing menu), reachable and activatable by keyboard in menu and palette; its accessible name is the visible label (D5).
- UI text: English string in `STRINGS.artifacts`, sentence case (D6).

## UX acceptance criteria (added to Acceptance criteria)

- UX1. UX: in the project and workspace context menus "Browse artifacts" appears directly after "Browse files", shows the `artifacts` chord, and is enabled without a hint also for a project or workspace without a directory.
- UX2. UX: in the command palette "Browse artifacts" is listed without a chord when a target exists, also when "Open shell" and "Browse files" are absent for lack of a directory, and is absent when there is no target.
- UX3. UX: choosing the item from the menu or the palette opens the Artifacts pane at the target's scope with no extra dialog or message.
- UX4. UX: the item can be reached and activated with the keyboard alone in the context menu and the palette, and its accessible name is "Browse artifacts".
