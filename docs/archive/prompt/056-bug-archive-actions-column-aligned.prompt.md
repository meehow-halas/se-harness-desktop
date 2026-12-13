# Prompt: 056-bug-archive-actions-column-aligned

Goal: Actions column of every archive table and the Restore/Delete buttons on archived-workspace header rows share one x range (same width token, same right inset). NEW: the three Project details tabs get one consistent look (square tabs, space under the divider, one panel head, filter row, shared empty state, group cards, single scroll) per `docs/designs/project-details-tabs.design.md`.

Order:
1. Fixed layout and shared width token on `.archive-table` (`src/renderer/styles/sessions.css:1027-1055`), Actions column class via `Column` `className` (`src/renderer/projects/ProjectDetailsView.tsx:457`). (done)
2. Header buttons area: `.archive-group-row` (`sessions.css:901`), `button.archive-restore` (`sessions.css:1063`), JSX at `ProjectDetailsView.tsx:404-432`; fixed width, right-aligned, inset equal to cell padding. (done)
3. Check long names, rows without actions, header rows without buttons; add a test or bounding-box check. (open, see log)
4. NEW, tabs: square corners in `.tabs__tab` (`controls.css:109-123`); delete the `[role='tab']` override and strip margin (`sessions.css:1161-1177`); panel `padding-top: var(--space-4)` via `TabPanelBox` `className` (`ui/Tabs.tsx:67`) on all three panels.
5. NEW, panel head: add `.details-panel__head`, replace `.cost-heading-row` (`sessions.css:662-672`) and `.archive-toolbar h2` (`:975`); add the Overview `h2`; move filters to their own `role="search"` row.
6. NEW, empty states: `ui/EmptyState` (icons archive, search, info) for the three Archive empties and the two page-level ones (`ProjectDetailsView.tsx:331-343, 446, 462`); keep one copy of the workspace empty; new strings in `src/renderer/projects/strings.ts`.
7. NEW, group card: border, radius, `overflow: clip` on `.archive-section`, header row inset (toggle `padding-inline-start` `--space-2`, `sessions.css:1018`), banner inside the card; remove `max-height` and `overflow: auto` from `.project-details__list-scroll` (`sessions.css:800-803`).
8. NEW, verify: tooltips and confirm dialog are not clipped by the card; side pane tabs (`shells/SidePane.tsx:81`) look right with square corners; bounding-box checks of the 056 alignment still hold inside the card.

9. NEW (round 2), header hover: `.archive-group-row:hover` fills the whole band; `.archive-group__toggle:hover` and `.archive-group-row .archive-restore:not(.destructive):hover` transparent; Delete keeps its hover (`sessions.css:1045-1064`). (done; checked in the app via DevTools)
10. NEW (round 2), header markup: remove the `.archive-group-row__actions` wrapper and its CSS; Restore/Delete are direct children of `.archive-group-row`; `.archive-group-row > button.archive-restore { margin-left: 0 }` (`sessions.css:1051`, `ProjectDetailsView.tsx:392+`). Restore x matches the table's Actions column. (done)
11. NEW (round 2), keep the card border on `.archive-section`; do not move it to header + table (reverted, empty-state card lost its border). (done)
12. NEW (round 2), Archive head: filters on the heading's line, right-aligned (`.details-panel__head`, `.archive-toolbar` `margin-left: auto`, `sessions.css:663-686, 979`); reverses design D4. (done)
13. NEW (round 2), `.archive-panel .empty-state--start` icon and text in one row (`sessions.css:929`); `.project-overview__facts` margin-bottom `--space-4` (`:1204`). (done)
14. OPEN, do not fix in this task: `tests/renderer/tokens.test.ts` (2 failing, pre-existing), `tests/renderer/archiveDeleteWorkspace.dom.test.ts` (7 failing, fail at base); step 8 app checks (tooltip/dialog clipping, side pane tabs).

New dependencies: none.

Reuse: DataTable `Column` `className` pass-through (`src/renderer/ui/Table.tsx`), design tokens (`--space-*`, `--radius-card`, `--color-border`, `--color-frame`), `ui/EmptyState`, `Tabs`/`TabPanelBox`, `Banner`, `Button`, `Select`, `SearchField`.

Do not change: `src/renderer/ui/Table.tsx`, the `.data-table` styles in `src/renderer/styles/controls.css` (only `.tabs__tab` there may change), the cost table, other DataTable users, labels/aria/titles/keyboard order, heading toggle hover/focus fill, 056 column widths and width token, behaviour, data, existing copy, the stored output dialog.

Design: `docs/designs/project-details-tabs.design.md` (read-only input; UX section already in the spec, no Designer run). Where the spec marks CHANGED (filters on the heading line, header hover on the whole row), the spec wins over the design file.
