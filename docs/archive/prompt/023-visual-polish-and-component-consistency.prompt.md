# Implementation prompt

## Goal

Reopened round of 023. The first round (control size scale, type scale, button and field states, canvas grid) is in the working tree; it changed too little to be seen. This round makes the app recognisably Dracula (dark) / Alucard (light), gives it real depth (elevation scale, raised frames and tiles, restrained gradients in fixed places), turns the canvas dot grid into a line grid that scales smoothly with zoom, and proves the result with before / after screenshots. It also carries the user-requested changes of spec requirements 15-23 (zoom floor 25%, selection by fill only, menu shortcuts on the label line, blank cost slots in frame header and tile footer, frames closing around their tiles on resize and at app start, frame padding equal to the tile gap, archive group row alignment, shared select chevron). Apart from those, no UI element is added, removed or moved; behaviour, texts and accessible names stay. Layout, alignment and heading hierarchy are not part of this task. Spec: `docs/features/023-visual-polish-and-component-consistency.feature.md`; read its palette table and its UX/UI decisions section (the Designer details depth, gradients and button looks for this round) before starting.

## Order

1. Before screenshots: in the running app, capture the canvas with frames and tiles, the sidebar, an open menu, a dialog and Settings, in light and dark, into `docs/feature-log/023-screenshots/` (before set).
2. Palette: replace the colour values in `src/renderer/styles/tokens.css` with the palette table (light = Alucard, dark = Dracula), including status, danger, grid (minor and major) and the full `--term-*` set; update the `src/shared/theme.ts` mirror (canvas, term bg, term fg); update the pinned table and the contrast pairs in `tests/renderer/tokens.test.ts`.
3. Depth and gradients: elevation step tokens and gradient tokens (light and dark) in `tokens.css`; apply them to sidebar edge, frames, tiles, menus, popovers, command palette, toasts, dialogs, frame headers, tabs, segmented items, primary and destructive buttons, per the spec and the Designer's decisions; extend the style-sheet scan test to `box-shadow` and gradient literals and to the allowed gradient places.
4. Terminal minimum contrast (spec requirement 14, audit item B8): `minimumContrastRatio` 4.5 in the open terminal (`src/renderer/terminal/TerminalView.tsx` options); in tile previews (`colourOf` / `styleOf` in `src/renderer/sessions/SessionTile.tsx`) raise a foreground below 4.5:1 (dim: 3:1) against its background by lightness only, per theme; unit tests with truecolor, 256-colour and ANSI inputs in both themes.
5. Canvas line grid: minor and major lines from pan and zoom with a continuous period (remove the sparse step), 1 px lines; update the unit tests of the grid sizing.
6. After screenshots of the same views in both themes; link both sets from the log; per-screen checklist (elements, names, places unchanged except requirements 15-23).
7. User-requested changes (requirements 15-23, already implemented in this round; the log's `implementer | user feedback` rows record each): zoom floor and selection by fill; menu shortcuts; blank canvas cost slots; frame closing around tiles on resize (pointer and keyboard) and at app start, frame body padding; archive group row; shared select. Each with its tests.

## New dependencies

None. No UI library, CSS framework, theme package or font.

## Existing code to reuse

- `src/renderer/styles/tokens.css` — the only place for colour, shadow and gradient literals and scales.
- `src/renderer/styles/base.css` — the first-round button, `.compact`, `.icon-button`, `.ghost`, `.link`, field and segmented selectors; extend them, do not add parallel ones.
- `src/renderer/projects/canvasView.ts` — `gridTileSize`, `scaleOf` and the pan/zoom view used by the world transform; `GRID_SPARSE_BELOW_ZOOM` / `GRID_SPARSE_FACTOR` go away with the step.
- `src/shared/canvasLayout.ts` — `SNAP`, `ZOOM_MIN`, `ZOOM_MAX`.
- `src/renderer/styles/app.css` — the `.canvas-viewport` background and its `forced-colors` rule.
- `tests/renderer/tokens.test.ts`, `tests/renderer/canvasView.test.ts` — extend; contrast, parity and no-literal checks stay.
- `src/renderer/ui/Menu.tsx` — `MenuItem` items; the shortcut is an item field, not text in the label.
- `src/renderer/cost/CostValue.tsx` — the existing cost value; blank-for-no-usage is an opt-in used only by the frame header and the tile footer.
- `src/shared/canvasLayout.ts` — `hugTiles` / `hugLayout` close a frame around its tiles; the renderer (`Canvas.tsx` resize) and the main process (`ProjectStore.hugFrames`, `hugStoredFrames` in `src/main/projects/ipc.ts`, called from `src/main/main.ts`) share them.
- `src/renderer/ui/Select.tsx` with the `.select` rules in `base.css` — the one select; every select uses it.

## What not to change

- Component structure, element count, texts, accessible names, roles, ARIA, keyboard paths, menus and the position of elements in `src/renderer/**/*.tsx` (style hooks such as class names may be added), except what requirements 15-23 change. Other layout and alignment fixes belong to 024; do not edit the 024 spec.
- Canvas gestures, snap, collision, `ZOOM_MAX` and stored view in `src/renderer/projects/Canvas.tsx` and `src/shared/canvasLayout.ts`, except the 25% zoom floor (requirement 15) and resize closing around tiles (requirement 19). Frame move, the position and size dialog and collision rules stay.
- Terminal behaviour in `src/renderer/terminal/` other than the `--term-*` token values and the minimum contrast option; stored output and what the harness receives are unchanged.
- Tile size and regions (240 × 152; 32 / 96 / 24), frame header height and the frame size formulas used by layout code (frame body padding equals the tile gap without changing frame sizes).
- The 015 cost dash outside the frame header and tile footer slots (open session view, project details, Costs), and the error dash everywhere.
- The first-round control size scale and type scale tokens.
- Main-process files other than the `src/shared/theme.ts` mirror and the start-up frame pass (`src/main/main.ts`, `src/main/projects/ipc.ts`, `src/main/projects/projectStore.ts`). The start-up pass only resizes frames of live projects and is idempotent; it touches no other stored data.
- No `backdrop-filter`, `filter` or images for depth.
- Version bump: shipped path `src/` changes; `CHANGELOG.md` and `package.json` already have an unreleased entry from the first round, so extend that entry; propose a higher level only with approval (CLAUDE.md Versioning).
