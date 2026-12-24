# Implementation prompt

## Goal

The Files tree marks changed files with the letter chips of Changes and shows the number of changes on folders, following the comparison chosen in Changes. Spec: `docs/features/106-feature-mark-changed-files-in-the-files-tree.feature.md`.

## Order

1. Main process: the light read (path relative to the Files root, letter, the comparison shown and what its label needs), its IPC and preload method, tests against real repositories.
2. Pure tree model: marks by path, folder numbers with the deleted part, accessible names, tooltips.
3. Files panel: reading the comparison, refresh, chips and styles, DOM tests.
4. `docs/guide/files.md`.

## New dependencies

None.

## Existing code to reuse

- `src/main/changes/gitChanges.ts` (`readChanges`, `listRange`), `gitParse.ts` — listing and letters; share the rules, leave out numstat and untracked line counts.
- `src/main/changes/comparison.ts` (`resolveComparison`) — range, default base, issue, and the replacement of a comparison that is gone.
- `src/main/changes/ipc.ts` — `parseWanted`, `viewOf`, the `serial` queue, `readBaseBranch`.
- `src/main/files/ipc.ts` (`filesRelativeTo`), `relativeUnder` in `src/shared/revealPath.ts` — paths against the root's real path.
- `src/renderer/changes/comparisonStore.ts` (`readComparison`) — the choice per session and worktree; it keeps the record in memory, so reading it on every refresh is cheap.
- `src/renderer/changes/refreshGate.ts` and the refresh effect with its intervals in `src/renderer/changes/ChangesPanel.tsx` — share them rather than copy them.
- `src/renderer/changes/compareText.ts` (`comparisonText`), `STRINGS.changes.statusLabel` — comparison and status words.
- `.chip`, `.chip--square` in `src/renderer/styles/base.css` and the `changes-badge` markup in `ChangesPanel.tsx`.
- `src/renderer/files/filesModel.ts` (`flattenRows`, `entryAccessibleName`).
- The hover/selected chip-fill selector list in `src/renderer/styles/base.css` (`--chip-fill`, `--chip-text`).
- `STRINGS` in `src/renderer/projects/strings.ts` for new text.
- Tests: `tests/main/gitChanges.test.ts`, `tests/main/changesCompare.test.ts`, `tests/main/filesIpc.test.ts`, `tests/renderer/filesModel.test.ts`, `tests/renderer/filesPanelMenu.dom.test.ts`, `tests/renderer/filesViewRestore.dom.test.ts`.

Watch for:

- git lists an untracked nested repository as a path with a trailing `/`.
- `.files-row` is shared: Tasks (`.tasks-row`, `.tasks-list .files-row` in `src/renderer/styles/sessions.css`) and Artifacts use it too.
- Row layout needs a check in a hidden Electron window (long names, deep levels, narrow pane): see `docs/lessons/general/verification.md`.

## What not to change

- What Changes shows and does: its list, counts, refresh, stored comparison and "no longer available" notice.
- `src/main/files/watchers.ts` and the folder watch behaviour.
- The Files listing contract (`FileEntryDto`), the hidden-files setting, the item menu, drag, insertion and reveal.
- The look of Tasks and Artifacts rows.
