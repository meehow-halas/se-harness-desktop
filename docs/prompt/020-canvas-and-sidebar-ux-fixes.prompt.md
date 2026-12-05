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
