# Implementation prompt

## Goal

Collapsible workspace rows with session child rows in the sidebar tree, opening sessions from them, and the return-to-canvas rule "pan only when the tile is not fully visible" for every session opened outside the canvas. Then one column grid for the tree (requirements 10-13). Then layout and focus fixes after the user rejected the tree in the running app (requirements 14-17): a visible gap between status icon and "...", every visible row a Tab stop, one whole-row focus ring on every level. Spec: `docs/features/035-session-rows-under-collapsible-workspaces-in-the-sidebar.feature.md`. Layout source: `docs/archive/designs/035-session-rows-under-collapsible-workspaces-in-the-sidebar.design.md`.

## Order

1. View maths: tile-visibility check and pan target (frame, or tile when the frame is too big) at the current zoom, with unit tests.
2. Data: session lists for every expanded project (not only the shown one), kept live; workspace expanded state with persistence and the first-session auto-expand.
3. Tree UI: workspace chevron, session rows, selection of the open session, keyboard over three levels.
4. Open and return: open from a session row (including another project and a lost session); remember where the session was opened from; apply the return rule for off-canvas opens; remove the palette's unconditional centring.
5. Docs: update `docs/guide/projects-and-workspaces.md` and `docs/guide/keyboard-shortcuts.md`.
6. Tree layout (added after acceptance): shared grid variables, one chevron slot and look on project and workspace rows, empty chevron slot and reserved menu slot on session rows.
7. Layout and focus fixes (requirements 14-17): status / "..." gap and focus-ring clearance; Tab order over every visible row; whole-row focus ring on all three row kinds; DOM tests for the Tab order; update the "Sidebar tree" section of `docs/guide/keyboard-shortcuts.md` (it says "Tab enters the tree on one row"). Then check each of requirements 14-16 in the running app (`npm` dev start, DevTools `getBoundingClientRect`, screenshots) and record the measured numbers in the log.

Phases 1-6 are implemented; this run does phase 7.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/projects/canvasView.ts` — `visibleWorld`, `centreOn`.
- `src/renderer/projects/TreeRow.tsx` — row, chevron and menu pattern; `tabbable` prop drives `excludeFromTabOrder` on the row button (`TreeRow.tsx:71`).
- `src/renderer/projects/TreeSessionRow.tsx` — same `tabbable` prop (`TreeSessionRow.tsx:35`).
- `src/renderer/projects/treeModel.ts`, `src/renderer/projects/appTree.ts` (`loadTree`), `src/renderer/projects/shortcutTargets.ts` (`frameOrder`) — tree data and tile order.
- `src/renderer/projects/ProjectsView.tsx` — `visibleNodes` and `treeTabKey` (around line 1818-1839, the single roving tab stop today), `onTreeKey`, the lost-focus effect after archive/delete (around line 1841), `expanded` / `KEY_EXPANDED` persistence, `showSession`, `closeOpenView`, `focusTileWhenReady`.
- `src/renderer/status/` (`TreeStatus.tsx`, `StatusBadge.tsx`, `display.ts`) — labelled status and unread.
- `src/renderer/styles/app.css` — `.tree-node` grid tracks (`--tree-status-slot`, `--tree-menu-slot`), `.tree-node:has(> button.tree-item:focus-visible)` whole-row ring, `button.node-menu` and its `:focus-visible` offset; `src/renderer/styles/sessions.css` `.tree-status__visual` (padding for the unread dot). Tokens `--space-1`, `--space-2`, `--space-4`, `--control-h-sm`, `--color-accent`.
- Existing DOM tests: `tests/renderer/treeSessionRow.dom.test.ts`.

## What not to change

- The workspace name click (select and centre), project row behaviour, canvas frame collapse (020).
- Canvas behaviour when a session is opened from its tile.
- Count chips, status and cost slots on project and workspace rows (025, 015), except their spacing for requirement 14.
- Main-process session and workspace APIs.
- Phase 7: tree data, arrow-key and Enter handling, ARIA roles and levels, `strings.ts` texts, the open/return logic, the chevron and "..." staying outside the Tab order, the Shift+F10 / ContextMenu / right-click menu, the column alignment of requirements 10-12. The project chevron stays decorative inside the row button. Do not edit the design file.
