# Implementation prompt

## Goal

The Linux deb ships the app icon at hicolor sizes 16 to 512 so GNOME shows it in Activities and the Dock, and `check:deb` plus `npm test` catch a regression. Spec: `docs/features/071-bug-linux-deb-app-icon-only-1024.feature.md`.

## Order

1. Tests first: new rules in `scripts/lib/deb-checks.mjs` (icon set R1, `Icon=se-harness`) with failing fixtures in `tests/packaging/deb-checks.test.ts`, and the icon-directory test (R4). Run them, see them fail on the current state where they should.
2. Icon set: render the eight PNGs once from `build/icon.png` into a new directory, point `build.linux.icon` to it. Rerun the tests.
3. CI: `package.yml` already runs `check:deb` on both debs; ask the user before pushing (push is off in config), then dispatch on `linux-support` and record the run id and the `dpkg-deb -c` icon lines in the log.
4. `CHANGELOG.md` `[Unreleased]` line. Ask the user to rerun 066 T2 with the new deb.

## New dependencies

None. Do not add an image library to `package.json`; render the PNGs once with a tool already on the machine (for example macOS `sips`) and commit the results.

## Existing code to reuse

- `scripts/check-deb.mjs` — already lists the data tar and reads the desktop entry; pass what the new rules need.
- `scripts/lib/deb-checks.mjs` — `normaliseFileList`, `checkDeb`, the existing rule style (return `null` or a failure text).
- `tests/packaging/deb-checks.test.ts` — the good-package fixture and one-failing-fixture-per-rule pattern.
- `node_modules/app-builder-lib/out/util/iconConverter.js` (read only) — how a directory of `<N>x<N>.png` is read.

## What not to change

- `build.icon`, `build.mac`, `build/icon.png`, `build/icon.icns`, `build/icon-mac.png`.
- Existing `check:deb` rules and `build.deb.depends`.
- No version bump (Linux batch rule); no icon generation in `dist:linux`.
