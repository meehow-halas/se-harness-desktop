---
id: 071-bug-linux-deb-app-icon-only-1024
title: Linux deb shows the generic icon in GNOME (only a 1024x1024 hicolor icon is shipped)
status: done
type: bug
depends: []
relates: [064-feature-linux-deb-packaging-and-runtime-dependencies, 066-feature-manual-linux-vm-test-desktop-integration, 069-bug-linux-deb-build-invalid-electron-builder-config, 070-feature-linux-ubuntu-26-04-alongside-24-04]
tracker:
ui: true
---

# Linux deb shows the generic icon in GNOME (only a 1024x1024 hicolor icon is shipped)

## Abstract

On Ubuntu GNOME the app installed from the deb shows the generic gear icon in Activities and in the Dock instead of the SE Harness icon. The deb ships the icon only at `hicolor/1024x1024`, a size GNOME does not look up. This task makes the deb ship the icon at the standard hicolor sizes and makes `check:deb` reject a deb that lacks them. For every Linux user of the deb and for the maintainer running the 066 VM test.

## Requirements

- Steps to reproduce: install the deb from `package.yml` run 49895652801 (version 0.19.1, arm64) with `sudo apt install ./se-harness-desktop_0.19.1_arm64.deb`, open Activities, start SE Harness, look at the Dock.
- Expected: the SE Harness icon in Activities and in the Dock (also when pinned to Dash).
- Actual: the generic gear icon in Activities and in the Dock. `/usr/share/applications/se-harness.desktop` has `Icon=se-harness` and `StartupWMClass=se-harness` (correct); the deb contains only `/usr/share/icons/hicolor/1024x1024/apps/se-harness.png`, every other `/usr/share/icons/hicolor/<size>/apps/` directory is empty. Pin to Dash, tray Quit and start from the pinned icon work.
- Environment: Ubuntu 24.04.5 arm64 VM, GNOME Wayland session; electron-builder / app-builder-lib 26.18.0. Xorg and x64: unknown (same package config, expected the same).
- Cause: `build.linux.icon` is `build/icon.png`, one 1024x1024 PNG. For a single PNG app-builder-lib returns that file as the only icon with its own size (`node_modules/app-builder-lib/out/util/iconConverter.js:204-206`), so the deb gets only the 1024x1024 entry. For a directory it takes every file named `<N>x<N>.png` as that size (same file, directory branch).
- R1 Icon set: the deb installs `usr/share/icons/hicolor/<N>x<N>/apps/se-harness.png` for N = 16, 24, 32, 48, 64, 128, 256, 512, each a PNG of exactly N x N pixels showing the same image as `build/icon.png`.
- R2 Source: `build.linux.icon` points to a directory in the repository holding one `<N>x<N>.png` per size of R1. `build.icon`, `build.mac` and `build/icon.png`, `build/icon.icns`, `build/icon-mac.png` stay as they are. The macOS build is unchanged.
- R3 `check:deb` (`scripts/check-deb.mjs` with its rules in `scripts/lib/deb-checks.mjs`) fails, naming each missing path, when the deb lacks any icon of R1, and fails when the desktop entry has no `Icon=se-harness` line. Every existing rule stays.
- R4 Pre-CI checks in `npm test`: unit tests for the new `check:deb` rules (one failing fixture per rule, plus the good package), and a test that reads the real icon directory and fails when a size of R1 is missing or a file's real pixel size differs from its name.
- R5 No new dependency at build time; no icon generation during `npm run dist:linux`.

## Acceptance criteria

- `npm test` passes on macOS; the new `deb-checks` tests fail when one R1 size is removed from the fixture file list and when `Icon=` is missing or names another icon.
- The icon-directory test fails on a fixture directory where `256x256.png` is really 512 x 512, and on one missing `48x48.png`; it passes on the repository directory.
- A `workflow_dispatch` run of `package.yml` with this fix is green on `linux-x64` and `linux-arm64` (build, `check:deb`, smokes) and on macOS; `check:deb` passes on both debs with the new rules. The run id is in the log.
- `dpkg-deb -c` on the CI arm64 deb lists `se-harness.png` under each of the eight hicolor sizes of R1 (output summary in the log).
- The user reinstalls the new arm64 deb on the Ubuntu 24.04 VM and reports the SE Harness icon in Activities and in the Dock (066 T2 rerun, recorded in the 066 log and referenced here).
- UX: in Activities and in the Dock (also pinned to Dash) the SE Harness icon is shown, not the generic gear; the user confirms it on the VM (066 T2 rerun).
- UX: all eight PNGs are the same image as `build/icon.png` (same artwork, same transparent background, no added border, text or flattening), only scaled.

## Architectural decisions

- Q1: The Linux icon source is a committed directory of pre-rendered PNGs named `<N>x<N>.png` (sizes of R1), made once from `build/icon.png`. electron-builder reads such a directory natively, so no build step and no new dependency. The tool used to render them once is the Implementer's choice (for example macOS `sips`), not added to the repo.
- Q2: Sizes 16 to 512 follow the hicolor theme's common fixed sizes; 1024 is not required (GNOME does not look it up) and may stay if electron-builder keeps it.
- Q3: `check:deb` requires exactly the R1 set, so a regression to one size fails CI before an artifact is uploaded.
- Q4: Version: per the user's standing rule Linux work is bumped once after the whole Linux batch; no version bump here. `CHANGELOG.md` `[Unreleased]` gets one line for this task.
- Q5: Work goes to branch `linux-support` (where 064, 065 and 069 are). Push is off in config; the CI run needs a push on the user's explicit request.
- Q6: `ui: true` because the fix changes what a user sees (the launcher icon in Activities and the Dock); the image itself does not change.

## UX/UI decisions

- D1: The icon artwork does not change; every size is the existing `build/icon.png` scaled down, so Activities, Dock, Dash and tray show one consistent identity — the bug is a missing size, not a design problem.
- D2: Keep the transparent background and the icon's own margins at every size; no per-size redraw or flattening, so the icon sits like other GNOME app icons and no extra square appears on dark or light themes.
- D3: No small-size optimisation (no simplified 16/24 px variant) in this task; if 16 or 24 px looks unclear on the VM, that is a separate design task. Reason: scope is the missing sizes.
- D4: No UI text, states or keyboard behaviour change; the launcher icon is decorative next to the app name, which stays the accessible name (`Name=` in the desktop entry), so no new a11y text is needed.
- D5: Reuse the existing source `build/icon.png` and the existing desktop entry (`Icon=se-harness`, `StartupWMClass=se-harness`); no new design-system parts.
