# Implementation prompt

## Goal

A tag release again publishes Linux: the x64 and arm64 debs next to the macOS dmg, each passing the same checks as the package workflow.

## Order

1. Extract the Linux build-and-check steps of `.github/workflows/package.yml` (after 064) into one shared unit (composite action or script).
2. `release.yml`: Linux matrix entries, shared steps, upload of `release/*.deb`, release-job asset checks and SHA256SUMS for dmg + two debs; `package.yml` uses the shared unit.
3. `actionlint` on both workflows; fork run on a version tag; delete the fork release and tag.
4. Docs: `docs/guide/release.md`, `docs/guide/install.md`.

## New dependencies

None. `actionlint` is run once for verification, not added to the repository.

## Existing code to reuse

- `.github/workflows/package.yml` (064) — the Linux steps to share.
- `.github/workflows/release.yml` — check, build and release jobs; keep the tag check and the prerelease rule.
- `scripts/check-packaged.mjs`, `scripts/smoke-packaged.mjs`, `check:deb` (064).

## What not to change

- macOS steps of either workflow.
- The tag check (`v` + `package.json` version) and the `release` job's permission model (only it gets `contents: write`).
- `src/`, `resources/`, `package.json` — no shipped change in this task.
