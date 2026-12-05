# Implementation prompt

## Goal

Light and dark themes look modern and consistent: one size, type and state system for every control, refined surfaces and depth, and a subtle dot grid on the canvas that moves and scales with the canvas but not with a dragged frame. No UI element is added, removed or moved; behaviour, texts and accessible names stay. Spec: `docs/features/023-visual-polish-and-component-consistency.feature.md` (read its UX/UI decisions section, added by the Designer, before starting).

## Order

1. Tokens: control size scale, type usage, state and grid tokens, refined colour values per theme in `src/renderer/styles/tokens.css`; mirror in `src/shared/theme.ts` when the mirrored values change; update the colour table in `tests/renderer/tokens.test.ts`; add a style-sheet scan test for literal font sizes and control heights.
2. Base components in `src/renderer/styles/base.css`: buttons (all variants and states), fields, checks, segmented, menus, dialogs, banners, toasts, badges.
3. Views: replace local sizes and fonts in `app.css`, `sessions.css`, `settings.css` with the scale; align tabs, archive toolbar, tile buttons, palette, Settings rows.
4. Canvas grid: background of the canvas viewport driven by the current pan and zoom in `src/renderer/projects/Canvas.tsx`; spacing 32 world px, every 4th dot at low zoom; unchanged during frame move and resize.
5. Per-screen checklist (elements, names, places unchanged) in both themes.

## New dependencies

None. No UI library, CSS framework or font.

## Existing code to reuse

- `src/renderer/styles/tokens.css` — the single place for colour literals and scales.
- `src/shared/canvasLayout.ts` — `SNAP` (8) for the grid spacing.
- `src/renderer/projects/canvasView.ts` — `scaleOf`, pan/zoom view used by the world transform.
- `src/renderer/styles/base.css` — extend the existing `button`, `.compact`, `.icon-button`, `.ghost`, `.link` and field selectors rather than adding parallel ones.
- `tests/renderer/tokens.test.ts` — contrast, parity and no-literal checks stay as they are.

## What not to change

- Component structure, element count, texts, accessible names, roles, ARIA, keyboard paths and menus in `src/renderer/**/*.tsx` (style hooks such as class names may be added).
- Canvas gestures, snap, collision, zoom limits and stored view in `src/renderer/projects/Canvas.tsx` and `src/shared/canvasLayout.ts`.
- Terminal ANSI palette tokens (`--term-*` colours other than bg/fg) and `src/renderer/terminal/`.
- Tile size and regions (240 × 152; 32 / 96 / 24) and frame header height used by layout code.
- Main-process files other than the `src/shared/theme.ts` mirror.
- Version bump: shipped path `src/` changes, so this is a version change; propose the level and wait for approval (CLAUDE.md Versioning).
