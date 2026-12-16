---
id: 064-feature-linux-deb-packaging-and-runtime-dependencies
title: Linux deb packaging for x64 and arm64 with runtime dependencies
status: todo
type: feature
depends: [063-bug-unit-tests-green-on-macos-and-linux]
relates: [065-feature-linux-desktop-integration, 068-feature-linux-release-workflow]
tracker:
ui: false
---

# Linux deb packaging for x64 and arm64 with runtime dependencies

## Abstract

The Linux build exists (002) but is not ready: it ships an AppImage that breaks background sessions after a restart, the deb does not declare tmux or netcat, the launcher entry is not linked to the running window, and there is no arm64 build, so the maintainer cannot test natively in a VM on an Apple Silicon Mac. This task makes one supported Linux package, a deb for Ubuntu 24.04 LTS on x64 and arm64, with its runtime dependencies, a working Chromium sandbox, and CI checks that prove each of these on every package run. For the team installing the app on Ubuntu and for the manual VM tests (066, 067).

## Requirements

Supported Linux target (decision Q1): Ubuntu 24.04 LTS desktop, GNOME session (Wayland and Xorg), on x64 and arm64. Other distributions and desktops are not supported in v1 and are not tested.

- R1 Package format: `electron-builder` builds only a deb on Linux. The AppImage target is removed (Q2). `npm run dist:linux` builds the deb for the architecture of the machine it runs on (x64 on x64, arm64 on arm64); cross-architecture builds are not supported because native modules (`node-pty`, `better-sqlite3`) are built for the host.
- R2 Dependencies: the deb's `Depends` keeps the electron-builder 26.18 default list (`libgtk-3-0`, `libnotify4`, `libnss3`, `libxss1`, `libxtst6`, `xdg-utils`, `libatspi2.0-0`, `libuuid1`, `libsecret-1-0`) and adds `tmux (>= 3.4)` and `netcat-openbsd`. `sudo apt install ./<file>.deb` on a fresh Ubuntu 24.04 desktop pulls them in.
- R3 Launcher entry: `package.json` sets `desktopName` to `se-harness.desktop` and the Linux build sets `syncDesktopName: true`, so the generated desktop entry is `se-harness.desktop` with `StartupWMClass=se-harness` and the app's Wayland `app_id` / X11 `WM_CLASS` match it (electron-builder 26.18 `LinuxTargetHelper` derives both from `desktopName`). The entry uses `build/icon.png` (1024x1024) and category `Development`.
- R4 Sandbox: the installed deb runs with the Chromium sandbox on (no `--no-sandbox`). electron-builder's deb post-install installs its AppArmor profile on Ubuntu 24.04 (`node_modules/app-builder-lib/templates/linux/after-install.tpl`); the task keeps that template and adds no `--no-sandbox` to the desktop entry.
- R5 Socket client: `resources/status/sehd-hook` and `resources/bin/sehd` use `nc.openbsd` when it is on `PATH`, otherwise `nc` (as today). Debian and Ubuntu install OpenBSD netcat as `nc.openbsd`; `nc` may point to another variant through `update-alternatives`. macOS behaviour is unchanged (no `nc.openbsd` there).
- R6 Packaging smoke: the packed app's smoke mode (`SEH_PACKAGING_SMOKE=1`, `src/main/packagingSmoke.ts`) also loads `better-sqlite3`, opens an in-memory database and reads `select 1`, besides the PTY run; the result line reports both. This proves both native modules load for the package's architecture.
- R7 CI (`.github/workflows/package.yml`):
  - Linux matrix entries `linux-x64` on `ubuntu-24.04` and `linux-arm64` on `ubuntu-24.04-arm` (the repository is public, so these runners are available); macOS unchanged.
  - Trigger: pull requests to `main` (as now) and `workflow_dispatch` on any branch, so a test build can be made for the VM tests.
  - Linux steps after `npm test`: build the deb; executables check of `sehd-hook`, `sehd` and `claude-statusline.sh` under `release/linux*-unpacked/resources/app.asar.unpacked`; deb metadata check (R8); smoke from the unpacked directory under `xvfb-run` with `--no-sandbox`; `sudo apt-get install -y ./release/*.deb`; smoke of `/opt/SE Harness/se-harness` under `xvfb-run` **without** `--no-sandbox`.
  - Upload the deb as a workflow artifact named `linux-deb-<arch>` (retention 14 days).
- R8 Deb metadata check: a new script `npm run check:deb -- <file.deb>` (pure checks in `scripts/lib/`, as `packaged-checks.mjs`) reads the package with `dpkg-deb` and fails unless: `Depends` contains `tmux (>= 3.4)` and `netcat-openbsd`; `Architecture` equals the expected one (`amd64` or `arm64`, passed as an argument); the package contains `usr/share/applications/se-harness.desktop` with `StartupWMClass=se-harness` and an `Exec=` line without `--no-sandbox`; the package contains `opt/SE Harness/resources/apparmor-profile`.
- R9 Docs: `docs/guide/install.md` Linux section: deb only, x64 and arm64 asset names, `sudo apt install ./se-harness-desktop_<version>_<arch>.deb`, what it pulls in, Ubuntu 24.04 as the supported target. `docs/guide/troubleshooting.md`: `sehd` / status hooks failing because `nc` is another netcat variant (install `netcat-openbsd`). `docs/guide/release.md`: Linux assets are added by 068; until then the release has the macOS dmg only.

## Acceptance criteria

- `npm run dist:linux` on an x64 Linux machine writes exactly one `release/*_amd64.deb` and no `.AppImage`; on an arm64 Linux machine exactly one `release/*_arm64.deb` (both shown by the CI run of R7).
- `npm run check:deb` passes on both CI debs and fails, in its unit tests, for a package whose `Depends` lacks `tmux (>= 3.4)`, lacks `netcat-openbsd`, has the wrong `Architecture`, lacks the desktop entry, has `StartupWMClass` other than `se-harness`, has `--no-sandbox` in `Exec`, or lacks the AppArmor profile (one failing fixture per rule). The rules are pure functions over the control fields, the file list and the desktop entry text, so their tests run on macOS and Linux without `dpkg-deb`; only the CLI calls `dpkg-deb`, and CI runs it on the real debs.
- A `workflow_dispatch` run of `package.yml` on the task branch is green on `linux-x64` and `linux-arm64`, including the installed-deb smoke without `--no-sandbox`, and uploads `linux-deb-x64` and `linux-deb-arm64` artifacts; the run id is in the log.
- The smoke output of the packed app on both architectures reports a working PTY and `select 1` from `better-sqlite3`; a unit test of the smoke result fails when either part fails.
- `sehd-hook` and `sehd` tests: with a `PATH` holding a stub `nc.openbsd` and a different stub `nc`, the request goes through `nc.openbsd`; with only `nc`, through `nc`; with neither, `sehd` exits 3 with `nc is not installed` and `sehd-hook` prints `{}` and exits 0 (today's behaviour).
- The macOS job of `package.yml` stays green and `npm run dist:mac:dmg` output is unchanged.
- `docs/guide/install.md`, `troubleshooting.md` and `release.md` state what R9 lists.

## Architectural decisions

- Q1 Ubuntu 24.04 LTS GNOME is the one Linux target: it is the target already named in the PRD open question and in 002/012; naming one distribution makes every check concrete.
- Q2 AppImage is dropped. Reasons, from code reading: (a) it runs from a mount under `/tmp/.mount_*` that changes on every start, while helper paths (`src/main/status/paths.ts`, `src/main/status/harnessArgs.ts` `ompHookModulePath`) are baked into tmux sessions that outlive the app (007), so status hooks and `sehd` break in background sessions after the app restarts; (b) it gets no AppArmor profile on Ubuntu 24.04, so it starts only with `--no-sandbox`; (c) it cannot declare tmux and netcat; (d) it needs `libfuse2t64`. 002 allowed "AppImage and/or .deb". Published prereleases v0.5.0 and v0.11.1 had an AppImage; the CHANGELOG states the removal.
- Q3 arm64 deb is built natively on `ubuntu-24.04-arm` so the maintainer's VM on an Apple Silicon Mac runs the same kind of package as CI tests, without x64 emulation; x64 is covered by the same CI checks on `ubuntu-24.04`.
- Q4 Sandbox stays on for installed packages; `--no-sandbox` is used only for the unpacked-directory smoke on CI, where no AppArmor profile is installed.
- Q5 `nc.openbsd` preference instead of a bundled socket client: smallest change, no new binary to ship; the deb guarantees `nc.openbsd` exists.
- Version: shipped paths change (`package.json` build config, `resources/`, `src/main/packagingSmoke.ts`) and a published package type is removed: the Implementer proposes a minor bump and waits for the user's approval (AGENTS.md "Versioning"); `CHANGELOG.md` gets Added (arm64 deb, deb dependencies) and Removed (AppImage) lines. If 065 lands in the same unreleased version, one entry is extended, not two.
