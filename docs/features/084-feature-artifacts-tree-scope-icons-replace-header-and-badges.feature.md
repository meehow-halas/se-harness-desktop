---
id: 084-feature-artifacts-tree-scope-icons-replace-header-and-badges
title: "Artifacts tree: scope icons replace the column header and text badges"
status: in progress
type: feature
depends: []
relates: [075-feature-artifacts-tab-tree-preview-drag-to-harness-context-toggle, 081-feature-explain-artifacts-tree-scope-and-agent-context-columns]
tracker:
ui: true
---

# Artifacts tree: scope icons replace the column header and text badges

## Abstract

The "Scope" / "Agent context" header and the text badges (Project / Workspace / Session) added by 081 look heavy and take room from the artifact names. This task removes both and puts one compact scope icon, with a tooltip and an accessible name, right before the `context` switch of each row. It supersedes the header and badge criteria of 081; the switch tooltip of 081 stays. Renderer-only UX change.

## Requirements

- R1: The header row above the Artifacts tree (081 R1-R3, R6, R10) is removed.
- R2: The text scope badge of each row (081 R4) is removed.
- R3: Each row shows, right before the `context` switch, a scope icon with a distinct shape per scope: project = box (`Package`), workspace = layers (`Layers`), session = terminal (`SquareTerminal`, the existing `terminal` icon). Each uses its own existing colour token.
- R4: Each icon has a tooltip of one sentence and an accessible name with the same text: "Project: visible to the whole project", "Workspace: visible in this workspace and its sessions", "Session: visible only in this session"; the owner name is appended when known.
- R5: The `context` switch keeps its tooltip (081 R5) and its accessible name `Include in agent context: <name>`.
- R6: The row `aria-label` stays `<name>, <Project|Workspace|Session>`.
- R7: The icons are not tab stops; in a narrow pane names truncate and the icon and switch keep their width; light and dark themes work.
- R8: Strings live in `STRINGS.artifacts`; only `Package` and `Layers` are new in `ui/Icon.tsx`; no new colours.

## Acceptance criteria

- No element with the header texts "Scope" / "Agent context" is rendered as a column header, and no `.chip` with scope text is in a row.
- Each row has exactly one scope icon (`role="img"`) before its switch whose `aria-label` and `title` are the R4 sentence; the three scopes use three different `data-icon` names.
- The icons add no tab stop inside the tree (tab stops stay `treeitem`, `switch`).
- The switch name and tooltip are unchanged.
- No change under `src/main/`, `src/preload/` or IPC.
- DOM tests in `tests/renderer/artifactsPanel.dom.test.ts` cover the above and fail without the change.

## Architectural decisions

- Renderer only. Reuse `ui/Icon`; the icon tooltip uses the native `title` (no focusable wrapper needed, so no tab stop); keyboard and screen-reader users get the same information from the row's accessible name and the icon's `aria-label`.
- Wording follows 074 `inView`: a project artifact is seen from every view of the project; a workspace artifact from that workspace and its sessions; a session artifact only from that session.

## UX/UI decisions

- Supersedes 081's header and text-badge UX criteria; the switch tooltip decision of 081 remains.
- Icon: 16 px `Icon`, in a fixed-width span (`flex: none`) with `margin-inline-start: auto`, so names get the freed room and truncate first. Shapes: box, layers, terminal; colours: `--color-accent` (project), `--color-working` (workspace), `--color-idle` (session). Shape carries the meaning, colour only reinforces it (WCAG 1.4.1).
- Icon is `span[role=img]` with `aria-label` and `title`; not focusable. The icon sits outside the tooltip of the switch so the two do not overlap.

## UX acceptance criteria

- UX: no header row and no text scope badge in the tree.
- UX: each row has one scope icon before the switch with a distinct shape per scope, tooltip and `aria-label` of the same sentence, not focusable.
- UX: the switch keeps name `Include in agent context: <name>` and the explanation tooltip.
- UX: in a narrow pane the name truncates; icon and switch keep their width.
