# Implementation prompt

## Goal

Collapsible workspace frames with remembered state, canvas pan/zoom kept across Settings and session views, shortcut chords in tooltips, sidebar cost moved into the status icon tooltip, top-right toasts instead of layout-shifting bars.

## Order

1. Canvas viewport bug: reproduce with a failing test, find the root cause (see the hypothesis in the spec), fix it, log the cause.
2. Collapse workspace frame: state in UI state per project, frame header control and frame menu item, layout (collapsed height, push-down on expand, Fit all).
3. Toast region top right; move the lifecycle notices and the existing toast into it.
4. Shortcut chords in tooltips for every control with an 018 binding; sidebar cost moved into the status icon tooltip and description.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/projects/ProjectsView.tsx` — `views`, `setView`, `viewKey`, `KEY_EXPANDED` pattern, toast state
- `src/renderer/projects/Canvas.tsx`, `src/renderer/projects/canvasView.ts` — view, persist timer, focus request, Fit all
- `src/shared/canvasLayout.ts` — `workspaceFrame`, `pushDown`, `minFrameHeight`
- `src/shared/shortcuts.ts` — `primaryChord`, `platformOf` (as in `src/renderer/projects/ZoomControl.tsx`)
- `src/renderer/status/TreeStatus.tsx` — `nodeStatusSentence`; `src/renderer/cost/CostValue.tsx`, `src/renderer/cost/costFormat.ts`
- `src/renderer/app/LifecycleBanners.tsx`, `src/renderer/styles/base.css` `.toast`

## What not to change

- `src/shared/shortcuts.ts` bindings (read only)
- Cost data and aggregation (`src/main/usage/**`, `src/renderer/cost/useCostSummary.ts`)
- Banners inside dialogs, forms, settings pages and the terminal view
- DB schema

## Done beyond the plan

Added during implementation and review (user-approved). Spec and log record the same decisions.

- Canvas: stale focus request cleared when a session opens (`ProjectsView`), so the canvas is not re-centred on return.
- Collapse: the collapsed set is per project in UI state (`canvas.collapsed.<projectId>`); collapsed ids of deleted workspaces are pruned on load; keyboard move of a collapsed frame keeps its stored height; the placement and resize checks use the collapsed size for collapsed frames.
- Collapse control: constant accessible name "Workspace tiles" with `aria-expanded` (spec D1).
- Toasts: one region (`ToastScope`, `ui/ToastRegion.tsx`) with portals; auto-dismiss pauses on hover and focus, tracked apart; the pause resets only when no toast is shown.
- Chords: `withChord` (`ui/shortcutHint.ts`) on Settings, Back to canvas and the current workspace's "+"; zoom and Search show the chord as menu detail.
- Sidebar: no cost text in rows; the status tooltip shows the status sentence one part per line, then a short cost summary (`formatCost.summary`); the accessible description keeps the full sentence.
- Project details, Overview: the full cost sentence is shown under "Project cost" (aria-hidden, the screen reader reads it once from the cost value).
- Sidebar workspace rows: the session count is a chip before the status icon; every tree row reserves the slot so icons align.

