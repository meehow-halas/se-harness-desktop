# Implementation prompt

Spec: `docs/features/096-feature-focus-region-bottom-line.feature.md`

## Goal

In Split the active section has the focus region line on both its top and bottom edges.

## Order

1. CSS for the bottom edge (harness and side pane), reduced motion included.
2. Check in the running app that terminal text is not covered, in both themes.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/styles/sessions.css` — "Focus region indicator" block, `.open-view__session`, `.side-pane--split`
- `src/renderer/projects/ProjectsView.tsx` — `data-focus-region` attribute

## What not to change

- `src/renderer/shells/sessionLayout.ts` — region logic
- `src/renderer/projects/ProjectsView.tsx` — region listeners
- The top line
