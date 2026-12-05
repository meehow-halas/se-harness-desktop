# Implementation prompt

## Goal

Reproducible macOS (ad-hoc signed) and Linux builds plus CI checks for `spawn-helper +x`, a packed-app PTY smoke test and the Electron binary download. Spec: `docs/archive/features/002-packaging-and-signing.feature.md`.

## Order

1. electron-builder config for macOS arm64 and Linux, asarUnpack for node-pty, the `sehd-hook` helper (008) and the `sehd` CLI (016 adds it to the same list), ad-hoc identity and entitlements.
2. Packed-app smoke test entry (spawn a PTY, exit code) and the `+x` check script.
3. CI workflow running build, `+x` check, smoke test, `electron/dist` check on macOS and Linux runners.
4. Install notes (macOS `xattr`, Linux tmux >= 3.4 requirement).

## New dependencies

- `electron-builder` 26.x (dev).
- A CI runner config: GitHub Actions (decided; the repo has none yet).

## Existing code to reuse

- `brainstorming/poc/risk-tests/pack-app/package.json`, `main.js`, `build.log` — working builder config and smoke test from the PoC; reference only.
- `brainstorming/poc/risk-tests/linux/run-in-container.sh` — Linux container checks.

## What not to change

- `brainstorming/**`, `docs/prd.md`, `harness.config.json`, `.seh/**`.
- App runtime behaviour from 001; this task only packages it.
