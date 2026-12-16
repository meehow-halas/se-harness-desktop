# Prompt: sidebar session menu parity

## Goal
A sidebar session row offers the session screen's action menu (button and right-click), all items except Open, with confirmations kept and actions run against the row's session.

## Order
1. Make the shared model usable for a non-open session (tile set minus Open); no duplicated action list.
2. Wire the sidebar row: "..." button and right-click, menu from `sessionMenuItems`.
3. Route actions to the row's session id and keep the existing confirmation dialogs.
4. Tests: actions per status equal the model; action targets the row session; confirmation on destructive items.

## Dependencies
None new.

## Reuse
- `src/renderer/sessions/sessionMenu.ts`, `src/renderer/sessions/SessionTile.tsx` (action handler), `src/renderer/projects/ProjectsView.tsx` (open-view menu, around line 2321), `src/renderer/projects/TreeRow.tsx`, `src/renderer/ui/Menu.tsx`.

## Do not change
- Menu content or labels (the Archive rename is a separate task).
- Click-to-open behaviour of the row, session ordering, session status logic.
- Overlap with `docs/features/044-feature-sidebar-session-context-menu.feature.md`: read it first; share one menu, do not build two.
