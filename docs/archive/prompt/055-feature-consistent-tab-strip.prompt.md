# Implementation prompt

## Goal

One real tab-strip look for every tab group in the app (session side pane kinds, project details tabs), replacing the segmented, grouped-button look. Spec: `docs/features/055-feature-consistent-tab-strip.feature.md`.

## Order

1. Inventory tab-like groups (`grep` for `role='tab'`, `Tabs`, `.side-pane__kinds`, `.project-details__tabs`); note them in the log.
2. Shared tab style: extend `src/renderer/ui/Tabs.tsx` and its CSS in `src/renderer/styles/controls.css` (baseline, selected joined to content, states, overflow). Follow the Designer's UX section once present.
3. Session pane: replace the `.side-pane__kinds` button group with the shared tabs (keep Hide shell and terminal icon outside the tablist), in `src/renderer/shells/SidePane.tsx:72` (today a `role=group` of `aria-pressed` buttons).
4. Project details: drop the segmented look in `.project-details__tabs` (`src/renderer/styles/sessions.css`, `src/renderer/projects/ProjectDetailsView.tsx`).
5. Tests (roles, selection, arrows/Home/End), CHANGELOG, version bump per project rules (propose level).

## New dependencies

None.

## Existing code to reuse

- `src/renderer/ui/Tabs.tsx` (React Aria Tabs, `TabPanelBox`)
- Control size and colour tokens in `src/renderer/styles/tokens.css`
- Focus-ring rule for `[role='tab']` in `src/renderer/styles/controls.css`

## What not to change

- `SegmentedControl` (`src/renderer/ui/Forms.tsx`, `.segmented` in `base.css`)
- Pane-switching logic, tab labels and order, panel content
