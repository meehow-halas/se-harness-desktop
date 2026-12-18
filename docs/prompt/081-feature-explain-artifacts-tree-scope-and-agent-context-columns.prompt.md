# Implementation prompt

## Goal

The Artifacts tree shows a "Scope" / "Agent context" column header with tooltips, and tooltips on each row's scope badge and `context` switch, per `docs/features/081-feature-explain-artifacts-tree-scope-and-agent-context-columns.feature.md` (including its UX/UI decisions once the Designer has added them).

## Order

1. Strings and header: new strings in the `artifacts` block of `src/renderer/projects/strings.ts`; header row above the tree in `src/renderer/artifacts/ArtifactsPanel.tsx`, aligned with the badge and switch columns, narrow-pane safe.
2. Tooltips on the header labels, the scope badge and the `context` switch, keeping the switch's accessible name and the tree's tab stops unchanged.
3. DOM tests in `tests/renderer/artifactsPanel.dom.test.ts` that fail without steps 1–2; changelog line and version per CLAUDE.md Versioning.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/ui/Tooltip.tsx` — the app's tooltip (hover + focus, Esc closes).
- `src/renderer/artifacts/ArtifactsPanel.tsx:495-563` — row rendering: chip (`scopeText`) and `Switch` with `STRINGS.artifacts.contextSwitch`.
- `src/renderer/projects/strings.ts:113-138` — `artifacts` strings, `scopeBadge`, `contextSwitch`, `ownerTitle`.
- Existing files-panel / chip CSS classes and tokens for alignment and spacing.

## What not to change

- `src/main/`, `src/preload/`, IPC contracts, the artifact store.
- The `role=tree` structure, roving tabindex and keyboard handling (`onTreeKey`), selection, drag, context menu and `setContext` behaviour of 075.
- The switch label text "Include in agent context: <name>" and the row's `aria-label` / owner `title`.
