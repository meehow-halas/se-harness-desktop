# Implementation prompt

## Goal

Collapsible workspace rows with session child rows in the sidebar tree, opening sessions from them, and the return-to-canvas rule "pan only when the tile is not fully visible" for every session opened outside the canvas. Spec: `docs/features/035-session-rows-under-collapsible-workspaces-in-the-sidebar.feature.md`.

## Order

1. View maths: tile-visibility check and pan target (frame, or tile when the frame is too big) at the current zoom, with unit tests.
2. Data: session lists for every expanded project (not only the shown one), kept live; workspace expanded state with persistence and the first-session auto-expand.
3. Tree UI: workspace chevron, session rows, selection of the open session, roving keyboard over three levels.
4. Open and return: open from a session row (including another project and a lost session); remember where the session was opened from; apply the return rule for off-canvas opens; remove the palette's unconditional centring.
5. Docs: update `docs/guide/projects-and-workspaces.md` and `docs/guide/keyboard-shortcuts.md`.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/projects/canvasView.ts` — `visibleWorld`, `centreOn`.
- `src/renderer/projects/TreeRow.tsx` — row, chevron and menu pattern.
- `src/renderer/projects/treeModel.ts`, `src/renderer/projects/appTree.ts` (`loadTree`), `src/renderer/projects/shortcutTargets.ts` (`frameOrder`) — tree data and tile order.
- `src/renderer/projects/ProjectsView.tsx` — `expanded` / `KEY_EXPANDED` persistence, `onTreeKey`, `showSession`, `closeOpenView`, `focusTileWhenReady`, palette `setFocusRequest` (around line 1103), `showRequested`.
- `src/renderer/status/` (`TreeStatus.tsx`, `StatusBadge.tsx`, `display.ts`) — labelled status and unread.
- UX reuse (Designer): `TreeRow.tsx` (roving `tabbable`), `TreeStatus.tsx`, `StatusBadge.tsx`, `announce.ts` (status announcements), `strings.ts` (all new texts).

## What not to change

- The workspace name click (select and centre), project row behaviour, canvas frame collapse (020).
- Canvas behaviour when a session is opened from its tile.
- Count chips, status and cost slots on project and workspace rows (025, 015).
- Main-process session and workspace APIs, unless reading sessions of other projects is impossible without a change; then record why in the log.
