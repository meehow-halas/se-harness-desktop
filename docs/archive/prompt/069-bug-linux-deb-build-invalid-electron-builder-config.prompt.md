# Implementation prompt

Spec: `docs/features/069-bug-linux-deb-build-invalid-electron-builder-config.feature.md`.

## Goal

`npm run dist:linux` builds the deb again on x64 and arm64, and `npm test` rejects an electron-builder config that electron-builder itself would reject.

## Order

1. Reproduce: run app-builder-lib `validateConfiguration` on the current `package.json` `build` object and record the error (`repro:`). Write the config test (R2) first and see it fail on the current `package.json`.
2. Move the deb options from `build.linux.deb` to `build.deb` (R1); the config test passes; `npm test` green on macOS. CHANGELOG `[Unreleased]` Fixed line, no version bump (spec Q3).
3. Build: with the user's explicit OK, push `linux-support` and dispatch `package.yml`; record the run id and the result of `linux-x64`, `linux-arm64` and macOS jobs in the log.

## New dependencies

None. Use `app-builder-lib` already installed with `electron-builder` 26.18.0.

## Existing code to reuse

- `node_modules/app-builder-lib/out/util/config/config.js` — `validateConfiguration(config, debugLogger)`; takes the `build` object and a debug logger (`builder-util` `DebugLogger`, disabled is fine).
- `tests/packaging/deb-checks.test.ts`, `tests/packaging/packaged-checks.test.ts` — style of packaging tests.
- `.github/workflows/package.yml` — already runs `npm test` before `dist:linux`; no change needed.

## What not to change

- `build.linux` values other than removing `deb`; `build.mac`; `asarUnpack`; `files`.
- The deb `depends` list contents and order.
- `.github/workflows/package.yml`, `scripts/lib/deb-checks.mjs`, `scripts/check-deb.mjs`.
- `package.json` / `package-lock.json` `version`.
- Spec and log of 064, 065, 066 (066 continues from the new build).
