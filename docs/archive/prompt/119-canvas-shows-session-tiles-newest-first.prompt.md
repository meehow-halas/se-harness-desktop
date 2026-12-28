# Implementation prompt

Spec: `docs/features/119-canvas-shows-session-tiles-newest-first.feature.md`.

## Goal

Canvas tiles, sidebar rows and session navigation use one newest-first order.

## Order

1. Canvas tiles with the shared ordering rule, and tests.
2. Next / previous, next needing input, and the archive neighbour and focus, and tests.
3. Check in the running app: new session, frame geometry, focus, shortcuts.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/projects/treeModel.ts` — `sessionsNewestFirst`, the ordering rule; its "only the sidebar uses this" comment becomes wrong.
- `src/renderer/projects/shortcutTargets.ts` — target logic already takes the order as input.
- `src/renderer/projects/ProjectsView.tsx` — holds the order for the shortcuts and for archiving.
- `src/renderer/projects/appTree.ts` — `loadTree` feeds both next needing input and the palette.
- `tests/renderer/treeModel.test.ts`, `tests/renderer/canvasCollapse.dom.test.ts`, `tests/renderer/appTree.test.ts` — existing test setups.

## What not to change

- `src/main/sessions/sessionStore.ts` — other consumers rely on the store order.
- `src/shared/canvasLayout.ts` — frame geometry depends on the tile count only.
- Sidebar order, palette order, project details and archive lists.
- The look of a tile.
