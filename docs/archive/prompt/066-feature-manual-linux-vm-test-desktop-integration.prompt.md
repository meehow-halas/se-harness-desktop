# Implementation prompt

## Goal

The user runs the manual checks of the spec on the existing UTM Ubuntu 24.04 LTS arm64 VM (Wayland) and every check passes, on the CI build or on a later build that holds the fixes (spec Q6). Ubuntu 26.04 is covered by 070. No code is written under this task.

## Order

1. Before starting: 064 and 065 are done; a `package.yml` `workflow_dispatch` run on the branch with both is green and has the `linux-deb-arm64` artifact.
2. VM setup S1–S8 (snapshot `clean-desktop` after S7; restore it to rerun T1 and T6 on a fresh profile).
3. Wayland pass T1–T20 (no Xorg pass, spec Q3). One log row per result.
4. For each fail: file a bug task with `/_planit` (check id, build, observation); after it is done, rerun the failed check and any check that touches the same code on the new build.

An agent run on this task (`/_doit`, `/_runit`) does not change code: it may only help prepare the commands, read results the user pastes, and write the log rows the user gives.

## New dependencies

None. VM software on the Mac: UTM (the user's existing Ubuntu 24.04 VM).

## Existing code to reuse

- `.github/workflows/package.yml` (`workflow_dispatch`, artifact `linux-deb-arm64`, added by 064).
- `docs/guide/install.md`, `docs/guide/troubleshooting.md`, `docs/guide/notifications.md` (updated by 064 and 065) — what the user reads while testing.

## What not to change

- Any file under `src/`, `resources/`, `scripts/`, `tests/`, `.github/`, `package.json` — fixes go into separate bug tasks.
