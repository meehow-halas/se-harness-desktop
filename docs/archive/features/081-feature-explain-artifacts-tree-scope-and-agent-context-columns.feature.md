---
id: 081-feature-explain-artifacts-tree-scope-and-agent-context-columns
title: "Artifacts tree: explain the Scope and Agent context columns"
status: done
type: feature
depends: []
relates: [075-feature-artifacts-tab-tree-preview-drag-to-harness-context-toggle]
tracker:
ui: true
---

# Artifacts tree: explain the Scope and Agent context columns

## Abstract

Each row of the Artifacts tree (075) ends with a scope badge (Project / Workspace / Session) and a `context` switch, but nothing on screen says what either means. A new user cannot tell where an artifact is visible or what the switch does to an agent. This task adds a labelled column header above the tree and tooltips on the badge and the switch, so both columns explain themselves. Renderer-only UX change to 075.

## Requirements

- R1: A header row above the Artifacts tree labels the two right-hand columns "Scope" and "Agent context".
- R2: The "Scope" header has a one-sentence tooltip: the scope says where the artifact is visible.
- R3: The "Agent context" header has a one-sentence tooltip: the agent receives the artifact when its session starts; changes are not applied to sessions already running.
- R4: The scope badge on each row has a tooltip "Visible to this project", "Visible to this workspace" or "Visible to this session", matching the badge.
- R5: The `context` switch on each row has a tooltip that explains what turning it on does (same meaning as R3).
- R6: The header labels line up with the fixed-width badge and switch columns of the rows, in wide and narrow panes; in a narrow pane nothing overlaps and truncated text keeps its full value available.
- R7: Header and tooltips are reachable and readable by keyboard and screen reader. The header is not a treeitem and does not change the `role=tree` structure (rows stay direct treeitems of the tree; tree keyboard navigation and the roving tab stop are unchanged). The switch's accessible name stays "Include in agent context: <name>" and is not announced twice.
- R8: Every new string is English and lives in the `artifacts` block of `src/renderer/projects/strings.ts`.
- R9: Only existing design tokens and UI components (for example `src/renderer/ui/Tooltip.tsx`); no new colours or literals outside the spacing/size scale.
- R10: The header is shown wherever the tree is shown (session, workspace, project views) and is not shown in the loading, empty and first-load error states.

## Acceptance criteria

- With a loaded tree, a header with the visible texts "Scope" and "Agent context" is rendered above the tree, outside the element with `role=tree`; the tree's children are still only `role=treeitem` rows.
- Hovering or focusing the "Scope" header shows its tooltip (R2); the same for "Agent context" (R3).
- Hovering the badge of a Project, a Workspace and a Session row shows "Visible to this project", "Visible to this workspace" and "Visible to this session" respectively.
- Hovering or focusing a row's `context` switch shows its tooltip (R5); the switch's accessible name is still exactly "Include in agent context: <name>", and the tooltip text is not a second copy of that name.
- Tab and arrow-key navigation through the tree is unchanged: the number of tab stops inside the tree is the same as before.
- In a narrow side pane the header labels stay above their columns and do not overlap each other or the row names.
- With an empty tree, while loading and on a first-load error, no header is shown.
- DOM tests in `tests/renderer/artifactsPanel.dom.test.ts` cover the header (texts, placement outside `role=tree`), the header and badge tooltips for all three scopes, the switch tooltip, and the unchanged switch name; they fail on the code without this change.
- No change under `src/main/`, `src/preload/` or IPC contracts.

## Architectural decisions

- Renderer only: the meaning already exists in 074/076; this task only explains it. Do not change main, preload, IPC or the artifact store.
- Header outside the tree element (Q1): putting it inside `role=tree` would add a non-treeitem child and break the tree pattern; a sibling above the tree keeps 075's keyboard behaviour and announcements.
- Reuse `src/renderer/ui/Tooltip.tsx` and the existing chip/Switch components; do not create a second tooltip mechanism. How a non-focusable badge exposes its tooltip to keyboard users without adding tab stops is a Designer decision.
- Do not change the 075 behaviour of rows: selection, drag, context menu, the `context` toggle and its stale-version handling.
- Versioning per CLAUDE.md: patch level. `package.json` is shared with a concurrent session; if it already holds an unreleased version above the latest released `CHANGELOG.md` entry, extend that entry instead of bumping again.

## UX/UI decisions

- Header layout: one row above the tree (sibling of `role=tree`, inside `.artifacts-panel`), same horizontal padding and the same `--space-*` gap as `.files-row`, text in muted small label style. Reason: it must line up with the row columns.
- Column alignment: the Scope column and the Agent context column get fixed widths, shared by header and rows through two CSS custom properties (scope: the width of the widest badge, "Workspace", centred; context: the `.switch` min width `var(--control-h-sm)`). The row `.chip` takes the scope width and keeps `margin-inline-start: auto`; the header cells use the same variables and the same trailing padding as `.files-row`. Reason: badge widths differ per scope, so a header can only line up with a shared width; no literals outside the size scale.
- Narrow pane: the name column shrinks and truncates (existing `.files-row__name` ellipsis, full name in `title`/accessible name); the header's two columns never shrink or wrap (`flex: none`, `white-space: nowrap`), so labels cannot overlap each other or names.
- Keyboard path for tooltips: the header labels are the keyboard path. Each label is a real focusable control (`ui/Button`, text style, no action) wrapped in `ui/Tooltip`, so focus and hover open the tooltip and Esc closes it. These are two tab stops before the tree, outside it; the tree keeps its single roving tab stop. Reason: no new tab stops inside the tree.
- Badge: stays a non-focusable `span.chip`. Its tooltip ("Visible to this <scope>") is a pointer extra only; the same information is already in the row's accessible name (`<name>, <scope>`), so keyboard and screen-reader users lose nothing. No tooltip wrapper that needs a focusable child is forced onto the badge (a hover-only title-style tooltip via the same `tooltip` styling is acceptable; it must not add a tab stop or a role).
- Switch: wrap the existing `Switch` in `ui/Tooltip` (it is already focusable, so keyboard focus on a row's switch shows it, hover too). Accessible name unchanged ("Include in agent context: <name>"); the tooltip text is the explanation (same meaning as the "Agent context" header) and reaches assistive tech as a description, never as a second name.
- Tooltip texts (sentences, no trailing marketing): Scope header "Where the artifact is visible: this project, this workspace or this session."; Agent context header and switch "An agent receives this artifact when its session starts. Changes do not apply to sessions already running."; badge "Visible to this project / workspace / session".
- States: header only with a loaded tree (not loading, empty, first-load error); it stays during a background refresh and when a refresh error banner is shown over a loaded tree.
- Accessibility: the header is a plain group (no `role=row`, no `treeitem`), labelled by its visible texts; focus ring and colours from existing tokens; tooltip contrast comes from the existing `.tooltip` style.
- Reuse: `ui/Tooltip`, `ui/Button`, `.chip`, `Switch` (`ui/Forms`), spacing, muted-colour and size tokens; strings in `STRINGS.artifacts`.

## UX acceptance criteria

- UX: with a loaded tree, texts "Scope" and "Agent context" are rendered above the tree outside `role=tree`; the tree's children are only `role=treeitem`.
- UX: each header label is focusable, and focusing or hovering it shows its tooltip; Esc closes it.
- UX: the number of tab stops inside the tree is unchanged; the header adds exactly two tab stops before it.
- UX: the scope badge is not focusable; its hover tooltip reads "Visible to this project", "Visible to this workspace" or "Visible to this session" to match, and the row's accessible name still contains the scope.
- UX: focusing or hovering a row's switch shows the explanation tooltip; its accessible name is exactly "Include in agent context: <name>" and the tooltip text is not that name.
- UX: header cells and row badge/switch use the same width variables, so the header labels sit over their columns; in a narrow pane the names truncate with an ellipsis and no header label overlaps another label or a name.
- UX: no header in the loading, empty and first-load error states.
