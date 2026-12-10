# Implementation prompt

## Goal

A session row in the sidebar tree opens the session menu from a "..." button and from right-click (and the ContextMenu key / Shift+F10), with the same actions as the tile and the open view.

## Order

1. Read the pattern: `src/renderer/projects/TreeRow.tsx` (button, `onContextMenu`, `isMenuKey`, `useMenu`), `src/renderer/ui/Menu.tsx`, `src/renderer/ui/menuKeys.ts`, and the menu model `src/renderer/sessions/sessionMenu.ts`.
2. Extend `src/renderer/projects/TreeSessionRow.tsx` (its comment says "no menu"; the reserved `tree-menu-slot` is where the button goes) with the button, right-click and key handling, taking menu items as a prop like `TreeRow` does. Update `src/renderer/styles` for the button visibility to match the workspace row.
3. Wire it in `src/renderer/projects/ProjectsView.tsx` (~line 2184): build items with `sessionMenuItems` and `menuActionsFor` (or `openViewActionsFor` for the open session), run actions through the existing `onTileAction` handler, pass the shell-disabled flag as the open view does (~line 2321).
4. Tests: menu items for the session row per status match the shared model; right-click and the button open the menu; an action calls the tile handler; the row does not activate on menu open. Follow `.codex/rules/seh-typescript-tests.md`.
5. Shipped paths change: bump the version (minor: new behaviour, propose and wait for approval) and extend `CHANGELOG.md`.

## New dependencies

None.

## Existing code to reuse

- `sessionMenu.ts` (`menuActionsFor`, `openViewActionsFor`, `sessionMenuItems`), `Menu`/`useMenu`, `isMenuKey`, `TreeRow.tsx` menu wiring, `STRINGS.shell.noDirectory` hint.

## What not to change

- Menu actions, labels and order in `sessionMenu.ts`; the tile and open-view menus; workspace row menu; tree keyboard navigation and roving focus; session ordering (task 042).
- The parked parity backlog item and the Delete/Archive rename.
