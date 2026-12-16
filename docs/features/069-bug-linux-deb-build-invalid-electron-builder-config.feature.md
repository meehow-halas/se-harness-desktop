---
id: 069-bug-linux-deb-build-invalid-electron-builder-config
title: Linux deb build fails on invalid electron-builder config (deb under linux)
status: in progress
type: bug
depends: []
relates: [064-feature-linux-deb-packaging-and-runtime-dependencies, 066-feature-manual-linux-vm-test-desktop-integration, 068-feature-linux-release-workflow]
tracker:
ui: false
---

# Linux deb build fails on invalid electron-builder config (deb under linux)

## Abstract

Since 064, `npm run dist:linux` fails in CI on both Linux architectures, so no deb artifact exists and the manual VM test (066) cannot start. electron-builder rejects the build config because the deb options sit under `build.linux.deb`, a place its schema does not allow. This task moves the deb options to where electron-builder reads them, and adds a unit test that rejects an invalid build config before CI reaches packaging. For the maintainer running the Linux VM tests and for every later package run.

## Requirements

- Steps to reproduce: run `package.yml` (GitHub Actions run 49892365941, commit 1f99306, branch `linux-support`) or run `npm run dist:linux` on an Ubuntu 24.04 machine.
- Expected: jobs `linux-x64` and `linux-arm64` build `release/*.deb`, pass the 064 checks and upload `linux-deb-x64` / `linux-deb-arm64`.
- Actual: both jobs pass `npm test` and fail at `npm run dist:linux` with `Invalid configuration object. electron-builder 26.18.0 ... configuration.linux should be one of these: null`; no `release/*.deb`, no artifact.
- Environment: GitHub-hosted `ubuntu-24.04` and `ubuntu-24.04-arm` runners, electron-builder / app-builder-lib 26.18.0. The macOS job result in that run: unknown.
- Cause (observed by the reporter, verified locally with app-builder-lib `validateConfiguration`): `package.json` holds `build.linux.deb`; the schema allows deb options only at `build.deb`. The current config is invalid; the same config with `deb` moved to `build.deb` is valid.
- R1 Config: the deb options (`depends`, the same list and order as today, including `tmux (>= 3.4)` and `netcat-openbsd`) live at `build.deb`. Every other `build` value, including all of `build.linux` except the removed `deb` key and all of `build.mac`, stays as it is.
- R2 Pre-CI check: a unit test under `tests/packaging/`, run by `npm test`, validates the `build` object of the repository's `package.json` with electron-builder's own validator (app-builder-lib `validateConfiguration`, the version installed with electron-builder), so the invalid shape fails `npm test` locally and in CI before `npm run dist:linux` runs.
- R3 The deb produced after the fix still meets 064 R2, R3 and R8 (`npm run check:deb` in CI unchanged).

## Acceptance criteria

- The config test passes on the fixed `package.json` and fails on a copy of the same `build` object with the deb options moved back under `linux.deb` (fixture in the test; the repository file is not modified by the test).
- The config test fails when the `build` object in `package.json` has a key the electron-builder schema rejects (the test reads the real `package.json`, not a copy embedded in the test).
- `npm test` passes on macOS.
- A `workflow_dispatch` run of `package.yml` on `linux-support` with this fix is green on `linux-x64` and `linux-arm64` (build, `check:deb`, both smokes) and uploads `linux-deb-x64` and `linux-deb-arm64`; the run id is in the log. The macOS job of that run is green.
- `check:deb` on both CI debs reports `Depends` with `tmux (>= 3.4)` and `netcat-openbsd`.

## Architectural decisions

- Q1: The validator is app-builder-lib's `validateConfiguration` (`out/util/config/config`), the same code electron-builder runs, imported from the copy installed with `electron-builder`; no new dependency (no ajv, no copied schema). It is internal API: if a future electron-builder moves it, the test fails loudly and is updated with the upgrade.
- Q2: The check is a unit test in `npm test`, not a new CI step, because CI already runs `npm test` before `dist:linux` on every job and the maintainer runs it locally on macOS.
- Q3: Version: `package.json` is a shipped path, but per the user's standing rule Linux work is bumped once after the whole Linux batch. No version bump here; `CHANGELOG.md` `[Unreleased]` gets a Fixed line for this task.
- Q4: Fix goes to branch `linux-support` (where 064 and 065 are), as the request states. Building the deb needs the fix pushed and `package.yml` dispatched; git push is disabled in config, so that runs only on the user's explicit request.
