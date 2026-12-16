# Implementation prompt

## Goal

`npm test` passes on clean HEAD on macOS arm64 and on Ubuntu 24.04, with every failure fixed at its cause and no test weakened.

## Order

1. Reproduce: run the full suite on macOS; read the Linux failures from CI run 49844410255 (`gh run view 49844410255 --log-failed`). Record `repro:`.
2. Hermetic git identity for the git-based tests (gitChanges, viewRoot, viewRootIpc); prove it with `HOME` set to an empty directory.
3. Stale tests: projectIpc fixtures (project directory required since `b0ef7ba`), archiveDeleteWorkspace `window.seh` stub, sidePaneTone expectations (decide from 061 spec and log in `docs/archive/`).
4. uiWrappers scan: replace raw controls with the `src/renderer/ui/` wrappers, or allow-list with a spec reason.
5. Full suite on macOS; a Linux run (CI on the task branch, or `ubuntu:24.04` container). Bump and CHANGELOG only if `src/` changed.

## New dependencies

None.

## Existing code to reuse

- `tests/renderer/` existing DOM test setup and other `window.seh` stubs — copy the shape, do not invent a new harness.
- `src/renderer/ui/` wrappers (026) — for the uiWrappers fix.
- `docs/archive/features/061-feature-worktree-view-files-changes.feature.md` and `docs/archive/feature-log/061-*.log.md` — side-pane tone decision.

## What not to change

- `.github/workflows/*` — CI changes belong to 064 and 068.
- Product behaviour of project creation (`src/main/projects/projectStore.ts` validation) — the directory requirement is accepted behaviour.
- Assertions' intent: no skip, no loosening, no deleted test.
