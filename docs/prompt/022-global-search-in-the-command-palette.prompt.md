# Global search in the command palette: implementation prompt

## Goal
Extend the 018 command palette into a global search: correct landing for workspace and session results (centre and focus), archived sessions, status matching, status badge in rows, and a sidebar Search button. Spec: docs/features/022-global-search-in-the-command-palette.feature.md.

## Phases
1. Landing: workspace and session results select the project and centre and focus the frame through the same path as tree selection, robust to cross-project async loading; lost session keeps the 006 D15 view.
2. Data: extend the palette tree load with archived sessions (non-archived projects) and per-session unread and status; keep the one-error-with-Retry behaviour.
3. Matching and rows: status label words and "unread" in the matcher, "Archived sessions" group last and only for a query, 011 status badge and unread marker in session rows.
4. Sidebar Search button and focus return.
5. Tests for each phase.

## New dependencies
None.

## Existing code to reuse
- src/renderer/projects/CommandPalette.tsx, src/renderer/projects/shortcutTargets.ts (filterPalette), src/renderer/projects/appTree.ts (loadTree) — 018.
- src/renderer/projects/ProjectsView.tsx: runPaletteItem, showSession, selectWorkspace (004 focus request), openDetails(projectId, sessionId) (014/019).
- src/renderer/projects/Canvas.tsx focus request effect (centreOn + focus).
- src/renderer/status/StatusBadge.tsx, src/renderer/status/display.ts (011 labels), unread marker component (011).
- window.seh.projects.archiveList (014), the 018 shortcut map in src/shared/shortcuts.ts for the tooltip chord.
- Strings in src/renderer/projects/strings.ts.

## What not to change
- Palette keyboard model, ranking order, actions list and states other than adding the new group (018).
- Behaviour of tree selection, canvas keyboard model and frame geometry (004, 020).
- Project details tabs, Archive list and stored output dialog (014, 019) beyond being opened with a session selected.
- No sidebar text field; no tree filtering.
- Linux verification stays deferred.
