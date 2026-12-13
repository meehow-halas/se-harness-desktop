# Implementation prompt

## Goal

Changes rows get a letter-only status chip and a separate path button that reveals the file in the Files pane (pane switched, ancestors expanded, file selected and previewed). Spec: `docs/features/054-feature-changes-reveal-in-files.feature.md`.

## Order

1. Absolute git top-level in the Changes snapshot (`src/shared/changes.ts`, `src/main/changes/gitChanges.ts`) and a pure path-mapping helper (absolute path under root to relative, else outside), with tests using a top-level different from the root.
2. Reveal request from Changes through `src/renderer/projects/ProjectsView.tsx` (`switchPaneKind`, `sessionLayoutNow`) into `src/renderer/files/FilesPanel.tsx`, surviving the remount; expand ancestors, `selectOnly`, preview; `role="status"` message for outside-root and missing file.
3. Row rework in `src/renderer/changes/ChangesPanel.tsx` and `src/renderer/styles/sessions.css`: compact chip, separate path button, keep accordion and roving focus. The Designer's UX section refines this; follow it once present.
4. Chip family (implemented, for the Reviewer; do not redo): one `.chip` in `src/renderer/styles/base.css` (selector list with `.badge` and `.status-badge`, height and min-width `var(--chip-size)`, pill radius, `padding: 0 var(--space-2)`, `font: var(--text-caption)`, nowrap), `.chip--square` for the Changes letter. Tokens `--chip-size`, `--radius-chip`, `--color-chip-bg`, `--color-chip-bg-on-row` in `src/renderer/styles/tokens.css`. Adopters: `ChangesPanel.tsx`, `WorktreesPanel.tsx`, `TreeRow.tsx`, `TreeSessionRow.tsx`, `ProjectsView.tsx`. Neutral fill is `--color-chip-bg` (not `--color-neutral-bg`: invisible on the light side pane); hovered or selected rows (`.tree-node:hover`, `.tree-node.selected`, `.changes-item__head:hover`, `.worktrees-row:hover`) set `--chip-fill` / `--chip-text` to the on-row fill and `--color-fg`. Tone chips keep their own colours. Remaining work: the manual checks in the spec (both themes; Changes, Worktrees, sidebar tree).
5. Strings, tests, version bump (minor) in `package.json`, `package-lock.json`, `CHANGELOG.md`.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/files/FilesPanel.tsx` — `selectOnly`, `previewIfFile`, `expand`, `readFolder`
- `src/renderer/files/FilePreviewer.tsx` — preview loading
- `src/renderer/projects/ProjectsView.tsx` (about 2540-2630) — pane switching
- `src/renderer/projects/strings.ts` — `STRINGS.changes.statusLabel`, new strings
- `src/main/files/ipc.ts` — root rule (`rootFor` / `ShellService.cwdFor`)

## What not to change

- Git logic, commit/push actions and `DiffBody` in the Changes pane
- Worktree badge text and order from 051 (`f964ea1`; only their chip look moved to `.chip`) and the removed current-row accent bar (`3915b5d`)
- Existing loading, empty and error states of both panes
- `tests/renderer/worktreesKind.test.ts` expectations
- Tone chip colours (need, error, working, idle) and the command palette chips: out of scope (known limitation in the spec)
