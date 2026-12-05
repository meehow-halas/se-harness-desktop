# Implementation prompt

## Goal

Projects and workspaces with mandatory, inherited harness; the left-column tree and, on the right, a pannable, zoomable canvas of the selected project with workspace frames that hold a tile grid. Spec: `docs/archive/features/004-projects-and-workspaces.feature.md`.

## Order

1. Migration for projects and workspaces (include `deleted_at` columns now so 014 needs no table rebuild, and the frame geometry columns x, y, width, height).
2. Main-process services and IPC for create, edit, list, geometry update; inheritance rules.
3. Tree UI with slots for status and cost; persisted selection, expansion, and per-project pan and zoom.
4. Canvas: pan, wheel and zoom, frame move by header, frame resize by border, tile grid reflow with tile placeholders (tile content comes in 006), collision and 8 px snap, auto-growing frames that push frames below, placement of a new frame, tree–canvas sync.
5. Keyboard model on the canvas, live region, "Position and size…" dialog.
6. Tests for inheritance and harness-change rules, grid reflow, minimum size, collision and snap, auto-grow with push-down, persistence across restart.

## New dependencies

None expected. No canvas library unless a need is shown; then add it here before installing.

## Existing code to reuse

- DB, migrations, persisted UI state and IPC bridge from 001; profiles from 003.
- Button, Dialog, Badge, Banner, Field and the "icon + name + badge" pattern from 003. New shared components (renderer shared components): Tree (with status and cost slots), DirectoryField. New feature components (not shared): Canvas, Frame, Tile. Frame header reserves a 64 px status slot and a 56 px cost slot, then a "+" New session button (action wired by 006), then the "Workspace actions" menu (spec D21). Tabs not used.

## What not to change

- `brainstorming/**`, `docs/prd.md`, `harness.config.json`, `.seh/**`.
- Existing migrations from 001 and 003.
- Tile content, thumbnails and terminal opening (006).
