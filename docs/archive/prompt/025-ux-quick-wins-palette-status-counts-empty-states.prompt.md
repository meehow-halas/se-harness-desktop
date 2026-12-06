# Implementation prompt

## Goal

First package of the 2026-12-05 UI/UX audit ideas, the part that needs new or changed elements and texts:
- an empty-query command palette that leads with what needs the user;
- one status per session everywhere;
- sidebar count chips that mean something;
- start and empty states that say what comes next;
- a visible "Fit all" button.

Spec: `docs/features/025-ux-quick-wins-palette-status-counts-empty-states.feature.md`. Read its UX/UI decisions section (added by the Designer) first. Start only after 024 is done (`depends`).

## Order

1. Before screenshots of the views named in the screenshot criterion, light and dark, into `docs/feature-log/025-screenshots/`.
2. One session status: a single function for what a session shows; switch tile, open session bar, tree, palette and archive to it; sentence case; lost explanation.
3. Sidebar count chips: running plus needs-input count, hidden at 0, tooltip and row description, distinct needs-input count.
4. Command palette empty query: group order, recent sessions (renderer-observed recency, `createdAt` fallback), "Show all sessions", shared context sub-heading, scroll shadow; typed queries unchanged except that ended sessions also match their shown label (Lost, Killed) and still "exited".
5. Start and empty states: "Starting <harness>…" view state in the terminal view; icon + sentence + action in the four empty states.
6. "Fit all" icon button in the zoom toolbar wired to the existing fit-all handler.
7. Tests for each contract, after screenshots, per-view checklist.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/status/display.ts` — status labels, icons and tooltips (011); extend for the single status.
- `src/renderer/sessions/SessionTile.tsx` — `lifecycleText`, tile footer; `src/renderer/projects/ProjectsView.tsx` — open session bar.
- `src/renderer/projects/TreeRow.tsx` — `tree-count-chip`; `src/renderer/status/TreeStatus.tsx`.
- `src/renderer/projects/shortcutTargets.ts`, `src/renderer/projects/CommandPalette.tsx`, `src/renderer/projects/appTree.ts` — palette groups, `paletteOptionLabel`, ordering.
- `src/renderer/projects/ZoomControl.tsx` — `onFitAll` and the zoom toolbar.
- `src/renderer/terminal/TerminalView.tsx` — terminal view states.
- `src/renderer/ui/Icon.tsx` — existing icons; empty-state components and texts in `src/renderer/projects/loadStates.tsx` and `src/renderer/projects/strings.ts`.
- `src/renderer/status/StatusBadge.tsx` — `badgeTooltip` and the 011 tile tooltip pattern for ended statuses.
- `src/renderer/styles/base.css` — `.empty-state`; `src/renderer/sessions/LostView.tsx`, `src/renderer/projects/ProjectDetailsView.tsx` (archive table and status filter), `src/renderer/projects/CostSection.tsx`, `src/renderer/projects/ArchivedProjectsView.tsx`, `src/renderer/settings/PricesView.tsx`, `src/renderer/projects/Canvas.tsx` (frame placeholder).
- `src/renderer/styles/tokens.css` — 023 tokens; the palette scroll shadow gets its own shadow token there.

## What not to change

- Main process, IPC, `src/shared/` DTOs, stored data, status detection and harness adapters. Exception: the light colours mirrored in `src/shared/theme.ts` follow the light retune (spec requirement 8).
- Typed-query search, ranking and the Archived sessions group of the palette (022), apart from the label match above.
- 023 tokens and 024 layout rules; new elements use them. Exception: the light theme palette and hover tokens of spec requirement 8.
- Keyboard shortcuts (no new chord for Fit all).
- The remaining audit ideas listed under Out of scope in the spec.
- Version bump: shipped path `src/` changes; this adds behaviour (minor); propose the level and wait for approval, or extend an unreleased entry (CLAUDE.md Versioning).
