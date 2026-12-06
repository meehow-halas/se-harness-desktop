# Implementation prompt

## Goal

Give every view one layout system: spacing rhythm, alignment lines, distinct heading levels, emphasis of the key value, row actions aligned with their rows, select chevrons inside the field padding. Elements may move or regroup within their own view; functions, texts, accessible names and keyboard paths stay, and Tab order follows the new visual order. Spec: `docs/features/024-layout-alignment-and-visual-hierarchy.feature.md`; read its UX/UI decisions section (added by the Designer) before starting. Start only after 023 is done (`depends`).

## Order

1. Before screenshots of every view listed in requirement 11, light and dark, into `docs/feature-log/024-screenshots/`.
2. Foundations: heading levels (h1 / h2 / h3 tokens and spacing, no outer margin inside flex or grid rows), page header pattern (Back on its own line, title, page actions), section spacing rhythm, select chevron.
3. Costs and Archive (the user's examples): summary block, grouped notes, table header alignment and overflow, baselines, row action column, toolbar baseline, single deleted date, full-width group hover.
4. Every other view from requirement 11 against the same rules, including the audit items of requirement 14 (A1-A18: tree slots, sidebar bottom links, collapsed frame header, frame status width, Costs at 1000 x 640, Archive chevron, empty states, menu items, dialog close, palette edge, Settings General / Notifications / Prices, banners and toasts, price dialog); per-view checklist of elements, texts, names and Tab order.
5. Scan test for literal spacing outside `tokens.css`; after screenshots; link both sets from the log.
6. Test fixes of requirement 15 (T1-T6). Already implemented in the working tree during the user's in-app test (log "user feedback" rows of 2026-12-06): verify against the T1-T6 criteria, do not re-implement. Settings-style archive sidebar and page without Back (T1), filters at the right end of the heading line (T2), toast action nowrap with archive icon (T3), sidebar archive icon (T4), collapsed frame header pinned to the top at `--row-h` with states on the header (T5), drop preview kept until the save returns (T6). Refresh the affected screenshots.

## New dependencies

None. No layout library or CSS framework.

## Existing code to reuse

- `src/renderer/styles/tokens.css` — `--space-*`, type and control tokens (from 023).
- `src/renderer/styles/base.css` — global `h1, h2, h3` and field rules (select chevron belongs with the field rules).
- `src/renderer/styles/sessions.css` — `.project-details__*`, `.cost-*`, `.archive-*` rules.
- `src/renderer/projects/ProjectDetailsView.tsx`, `src/renderer/projects/CostSection.tsx`, `src/renderer/projects/ArchivedProjectsView.tsx`, `src/renderer/settings/*View.tsx` — move or wrap existing elements only.
- The 023 log (`docs/archive/feature-log/023-visual-polish-and-component-consistency.log.md`, user feedback rows of 2026-12-05) lists the defects confirmed in source.
- `tests/renderer/tokens.test.ts` — existing scan tests to extend.
- Audit references for A-items: menu items `src/renderer/styles/base.css` (column flex with `justify-content: flex-start`, A8); frame status slot `max-width` in `src/renderer/styles/sessions.css` (A4); collapsed frame height in `src/shared/canvasLayout.ts` (read only, A3); Archive triangles in `src/renderer/projects/ProjectDetailsView.tsx` (A6); `src/renderer/settings/PriceDialog.tsx` (A18); `src/renderer/ui/Banner.tsx`, `src/renderer/ui/ToastRegion.tsx` (A17); `src/renderer/ui/Icon.tsx` for the tree chevron.
- Selects: `ProjectDetailsView.tsx`, `projects/dialogs.tsx`, `sessions/SessionDialogs.tsx` (two), `settings/HarnessesView.tsx` — one shared wrapper class in `base.css`.
- `button.link` (`base.css`) for "Settings > Prices"; `.visually-hidden` for the kept separator and date.

## What not to change

- Element set, texts, accessible names, roles, ARIA (including `aria-sort` on the cost table), keyboard shortcuts and behaviour; no element moves to another view.
- 023's palette, depth, gradient, grid and control size tokens.
- Canvas gestures, layout code, tile size and regions, frame header height; A3 / T5 pin the collapsed header to the frame top at `--row-h` with CSS only, `src/shared/canvasLayout.ts` constants stay.
- A2 and A6 are the only variant / glyph changes allowed (spec requirement 1); no other control changes variant.
- Data, IPC, main process and `src/shared/`.
- T1-T6 exceptions (spec requirement 15) are the only deviations from the lines above: T1 moves the archive page's Back into the sidebar, T3 / T4 add the archive icon, T5 replaces the A3 centring, T6 changes `onPointerUp` in `src/renderer/projects/Canvas.tsx` only (keep the preview until the save returns; gesture math and layout code stay). Code references: `src/renderer/projects/ProjectsView.tsx` (archive sidebar, toast action `icon`), `src/renderer/projects/ArchivedProjectsView.tsx`, `src/renderer/projects/CostSection.tsx` (`cost-heading-row`), `src/renderer/styles/app.css` (`.frame.frame-collapsed`), `src/renderer/styles/base.css` (`.toast`), `src/renderer/styles/sessions.css`.
- Version bump: shipped path `src/` changes; follow CHANGELOG.md / CLAUDE.md Versioning (extend the unreleased entry if one exists; propose a higher level only with approval).
