# Implementation prompt

## Goal

The user runs the manual checks of the spec on the Ubuntu 24.04 arm64 Wayland VM of 066 and every check passes, on the build under test or on a later build that holds the fixes (each result names its build). Ubuntu 26.04 is 070. No code is written under this task.

## Order

1. Before starting: 064 and 065 are done; the deb of a green `package.yml` run is installed on the VM (066 S1–S8 and T1); its run id and app version are in the log.
2. Extra setup E1–E4.
3. Wayland pass T1–T17 (no Xorg pass). One log row per result, naming its build.
4. For each fail: bug task via `/_planit` (check id, build, observation); rerun that check on a build with the fix.

An agent run on this task does not change code: it may only help prepare commands, read results the user pastes, and write the log rows the user gives.

## New dependencies

None. omp and Claude Code are installed in the VM only.

## Existing code to reuse

- `docs/guide/harnesses.md`, `docs/guide/keyboard-shortcuts.md`, `docs/guide/terminal.md`, `docs/guide/orchestration.md` — expected behaviour as documented for users.
- `docs/archive/features/066-feature-manual-linux-vm-test-desktop-integration.feature.md` — VM setup and rules.

## What not to change

- Any file under `src/`, `resources/`, `scripts/`, `tests/`, `.github/`, `package.json` — fixes go into separate bug tasks.
