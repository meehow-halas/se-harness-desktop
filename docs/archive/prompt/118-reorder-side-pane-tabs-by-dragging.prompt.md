# Implementation prompt

## Goal

Side pane tabs can be reordered by dragging or from their context menu, and one app-wide order applies in every session, workspace and project pane and after a restart.

## Order

1. The order as pure logic: default, check of the stored value, the tabs of a view, a move among visible tabs; with tests.
2. Loading and saving the order once for the app, used by both side panes, with the failure path; with tests.
3. Dragging in the tab strip, only where a view turns it on, with cancel and the drop mark, and the tab menu; with DOM tests.
4. Guide text.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/shells/SidePane.tsx` — the only side pane strip; puts an open kind missing from `kinds` first, which must fit the stored order
- `src/renderer/ui/Tabs.tsx` — the shared strip; reordering must be optional here, because three other views use it
- `src/renderer/projects/ProjectsView.tsx` — `SESSION_PANE_KINDS`, `SCOPE_PANE_KINDS` and `withTasks` decide which tabs a view has; both `SidePane` uses are here
- `src/renderer/shells/sessionLayout.ts` — `PaneKind`, and `SIDE_PANE_MODE_KEY` with `sidePaneModeFrom` as the pattern for a checked app setting
- `src/renderer/files/FilesSplit.tsx` and the splitter in `src/renderer/projects/ProjectsView.tsx` — pointer capture and cancel
- `src/renderer/ui/Menu.tsx` — the shared context menu
- `src/renderer/styles/controls.css` — strip styles; `.tabs__list` clips its overflow, which can cut a drop mark
- `tests/renderer/tabStrip.dom.test.ts`, `tests/renderer/sessionLayout.test.ts`, `tests/renderer/sidePaneHints.test.ts` — test patterns
- `docs/guide/settings.md`, `docs/guide/sessions.md` — candidates for the guide text
- `src/renderer/ui/Toasts.tsx` `useToasts` and `src/renderer/projects/reasonOf.ts` — save failure
- `src/renderer/tasks/useTaskRunner.ts:105` — clear-then-set, so a repeated status is announced again
- `src/renderer/worktrees/WorktreesPanel.tsx:260` — context menu from right-click, ContextMenu key and Shift+F10 with `useMenu`

React Aria selects a tab on mouse press, and opening some kinds moves focus into the pane, so a drag must survive a focus change and a change of the pane's content. jsdom has no layout: tests must supply tab rectangles.

## What not to change

- Which tabs each view has, and the stored layout of a session (`session.shellLayout.*`)
- `src/shared/shortcuts.ts`, `src/main/appMenu.ts` and the palette actions
- Drags of files and artifacts into the harness (`src/renderer/files/FilesPanel.tsx`, `src/renderer/artifacts/ArtifactsPanel.tsx`, `harnessDrop`): a tab drag must not trigger a drop there
- The behaviour of the other tab strips
- Do not start the app, the packaged app or a hidden Electron window, and take no screenshots, in implementation, consultation or review. Use `npx vitest run <file>`, `npm run typecheck` and `npm run build`. This overrides `.claude/rules/lesson-general-verification.md` for this task.
