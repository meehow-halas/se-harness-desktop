# Implementation prompt

## Goal

Arrow keys in the Changes tab act on the changes; focus lands on the file list when the user chooses Changes.

## Order

1. Reproduce in a DOM test.
2. Row Left/Right, and Shift+arrows from the tab strip and header.
3. Focus on the first file row after click or shortcut, including while the list loads.

## New dependencies

## Existing code to reuse

- `src/renderer/changes/ChangesPanel.tsx` — `onPanelKey`, `onHeaderKey`, `expandAll`, `collapseAll`, `setOpen`
- `src/renderer/projects/ProjectsView.tsx` — `focusPaneContent` (its Changes selector targets an element without `tabindex`)
- `src/renderer/shells/SidePane.tsx`, `src/renderer/ui/Tabs.tsx` — tab strip, outside the panel

## What not to change

- `src/shared/shortcuts.ts`
- Tab strip keyboard behaviour on other tabs
