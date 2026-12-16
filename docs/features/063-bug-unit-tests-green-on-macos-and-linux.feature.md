---
id: 063-bug-unit-tests-green-on-macos-and-linux
title: Unit test suite green on clean HEAD on macOS and Ubuntu 24.04
status: todo
type: bug
depends: []
relates: [064-feature-linux-deb-packaging-and-runtime-dependencies, 068-feature-linux-release-workflow]
tracker:
ui: false
---

# Unit test suite green on clean HEAD on macOS and Ubuntu 24.04

## Abstract

`npm test` fails on clean `dev` HEAD: 26 tests fail on macOS and on Linux, and 4 more fail only on the Ubuntu 24.04 CI runner. The Linux package and release jobs run `npm test` first, so no Linux build can pass CI until the suite is green. This task makes the full suite pass on both platforms without weakening any test. It is for the maintainers; it is the first step of the Linux support plan (063–068).

## Requirements

Steps to reproduce:

1. Check out clean `dev` (commit `79c249f`, version 0.19.0).
2. Run `npm ci` then `npm test` on macOS arm64, and on `ubuntu-24.04` (GitHub Actions run 49844410255, job `package (linux-x64)`).

Expected: every test passes on both platforms.

Actual (macOS, local run 2026-12-16; Linux, CI run 49844410255):

- Both platforms (26):
  - `tests/main/projectIpc.test.ts`: 16 tests fail with `ValidationError: Project directory is required.` (`src/main/projects/projectStore.ts:119`); the store requires a directory since commit `b0ef7ba`, the fixtures create projects without one.
  - `tests/renderer/archiveDeleteWorkspace.dom.test.ts`: 7 tests fail with `window.seh.settings` undefined (`src/renderer/projects/SessionLimitSection.tsx:40`) and `window.seh.sessions.onChanged is not a function` (`src/renderer/projects/ProjectDetailsView.tsx:130`); the test's `window.seh` stub lacks APIs added after 028.
  - `tests/renderer/sidePaneTone.dom.test.ts`: 2 tests expect `#f0f0f0` / `#141414`, the tokens give `#ffffff` / `#222222` (side-pane tone changed by 061, CHANGELOG 0.19.0 "Changed").
  - `tests/renderer/uiWrappers.scan.test.ts`: 1 test finds raw control elements outside `src/renderer/ui/` in `files/FilePreviewer.tsx` and one more file.
- Linux runner only (4): `tests/main/gitChanges.test.ts` (2), `tests/main/viewRoot.test.ts` (1), `tests/main/viewRootIpc.test.ts` (1) fail because `git commit` in the test repository stops with `Author identity unknown`: the runner has no global git identity, the developer machine has one.

Environment: macOS 26 (Darwin 25.6.0) arm64, Node 22, Electron 45.5.0, vitest 5; GitHub `ubuntu-24.04` runner, Node 22, tmux and xvfb installed by the workflow.

Fix rules:

- Each failure is classified as one of: stale test (the code follows a later accepted spec; the test is updated to that spec), test environment leak (the test depends on machine state; the test is made hermetic), or product defect (the code breaks an accepted spec; the code is fixed). The class and the deciding spec or commit are recorded per test file in the log.
- A stale expectation is replaced by the value of the latest accepted spec, never by whatever the code returns without checking the spec.
- `uiWrappers.scan`: a raw control element is replaced by the `src/renderer/ui/` wrapper; it goes on the allow-list only when the latest spec of that view requires the raw element, with the reason in the allow-list entry.
- Git test repositories set their own author and committer identity (repository config or `GIT_*` environment of the test), so the result does not depend on `~/.gitconfig`, `user.useConfigOnly`, or the default branch name of the machine.
- No test is deleted, skipped, or loosened (no `skip`, `todo`, `skipIf`, wider matcher, or removed assertion).

## Acceptance criteria

- `npm test` exits 0 on clean HEAD of the task branch on macOS arm64 (local run, output summary in the log).
- `npm test` exits 0 on `ubuntu-24.04` (a CI run of `.github/workflows/package.yml` on the task branch, or a local run in an `ubuntu:24.04` container with git, tmux and xvfb installed; run id or command and summary in the log).
- With `HOME` pointed at an empty directory (no git identity), `npx vitest run tests/main/gitChanges.test.ts tests/main/viewRoot.test.ts tests/main/viewRootIpc.test.ts` passes on macOS.
- The number of tests in the suite is not lower than before the change, and the diff adds no `skip`, `only`, `todo`, `skipIf` or `runIf`.
- The log has one line per fixed test file with its class (stale, environment, defect) and the deciding spec or commit.

## Architectural decisions

- Separate bug task, first in the Linux plan: the Linux CI gate (064, 068) is meaningless while the suite is red on both platforms.
- Hermetic git identity in the tests, not a `git config --global` step in CI: a fresh Linux VM or a contributor machine must also pass.
- Version: a change under `src/` (for example a wrapper replacing a raw control) is a patch bump with a `CHANGELOG.md` line under Fixed (AGENTS.md "Versioning"); a test-only change needs no bump.
