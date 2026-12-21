---
id: 070-feature-linux-ubuntu-26-04-alongside-24-04
title: Linux - support Ubuntu 26.04 LTS alongside 24.04 LTS
status: done
type: feature
depends: []
relates: [064-feature-linux-deb-packaging-and-runtime-dependencies, 066-feature-manual-linux-vm-test-desktop-integration, 067-feature-manual-linux-vm-test-sessions-and-harnesses, 068-feature-linux-release-workflow]
tracker:
ui: false
---

# Linux - support Ubuntu 26.04 LTS alongside 24.04 LTS

## Abstract

Until now the deb targeted only Ubuntu 24.04 LTS (064 Q1). Ubuntu 26.04 LTS is out and GitHub's `ubuntu-latest` moved to it. By user decision (2026-12-17) 26.04 is supported next to 24.04, not instead of it. The one deb per architecture we ship, built on 24.04, serves both releases; the evidence for 26.04 is the user's manual check of the app on 26.04, not CI (user decision 2026-12-21). This task makes the user docs name both releases. For Linux users on either LTS.

## Requirements

- R1 Supported Linux targets: Ubuntu 24.04 LTS (GNOME on Wayland or Xorg) and Ubuntu 26.04 LTS (GNOME on Wayland; 26.04 has no GNOME Xorg session), each on x64 and arm64. Other distributions and desktops stay unsupported and untested.
- R2 One package per architecture: the same `se-harness-desktop_<version>_<arch>.deb` serves both releases. It is built on Ubuntu 24.04 (`ubuntu-24.04` / `ubuntu-24.04-arm`), as today. No per-release deb, no second artifact name.
- R3 Dependencies: `build.deb.depends` in `package.json` stays as it is (electron-builder default list plus `tmux (>= 3.4)` and `netcat-openbsd`); every entry resolves on 24.04 and 26.04 (Q1). This task does not change the list.
- R4 Evidence for 26.04: the user's manual check of the app on Ubuntu 26.04 (log Q8, 2026-12-21) replaces CI on 26.04. No CI job on 26.04 is added. x64 on 26.04 is unverified, an accepted risk (Q7).
- R5 Sandbox: the electron-builder after-install template and AppArmor profile are kept; no `--no-sandbox` is added anywhere outside the unpacked smoke. No CI check for the installed profile is added (log Q10).
- R6 CI unchanged: `.github/workflows/package.yml` is not changed by this task; no job uses `ubuntu-latest`.
- R7 Docs (audience: users installing the app; type: how-to / reference; source of truth: R1 to R3 and `package.json` `build.deb`): `docs/guide/install.md` Linux section (heading and text) names both releases, says Xorg applies to 24.04 only, and that both ship a suitable tmux (24.04: 3.4, 26.04: 3.6a); the `docs/guide/notifications.md` Linux heading says "Ubuntu 24.04 or 26.04"; the `docs/guide/troubleshooting.md` Wayland window-position entry says 26.04 always runs Wayland. No guide line keeps 24.04 as the only supported release.
- R8 Out of scope: `docs/prd.md` (the user updates it with `/_scopeit`, as decided in 068 Q3); `.github/workflows/package.yml` and `.github/workflows/release.yml`; the specs of 066, 067 and 068.

## Acceptance criteria

- The log holds the user's manual 26.04 check in their words (Q8) and records its architecture as arm64 (assumed from the VM) with x64 on 26.04 unverified.
- `.github/workflows/` and `package.json` have no diff against the base branch from this task.
- `grep -rn "24.04" docs/guide` shows no line that names 24.04 without 26.04 as the supported Linux release; `install.md` names both releases, both architectures, and Xorg as 24.04-only; the `notifications.md` Linux heading names both releases; the `troubleshooting.md` Wayland entry says 26.04 always runs Wayland.
- `CHANGELOG.md` `[Unreleased]` has one line for this task under Changed; `package.json` `version` is unchanged.

## Architectural decisions

- Q1 One deb for both releases (R2, R3). Evidence (2026-12-17, resolute `Packages` indexes, main and universe, amd64 and arm64): every `Depends` entry resolves on 26.04. Real packages: `libnotify4` 0.8.8, `libnss3` 3.120, `libxss1` 1.2.3, `libxtst6` 1.2.5, `xdg-utils` 1.2.1, `libuuid1` 2.41.3, `libsecret-1-0` 0.21.7, `tmux` 3.6a, `netcat-openbsd` 1.234. Virtual, provided by the t64 package: `libgtk-3-0` (by `libgtk-3-0t64` 3.24.52), `libatspi2.0-0` (by `libatspi2.0-0t64` 2.60). `libasound2` is not in our list (it is provided by `libasound2t64` on 26.04 anyway). The runtime evidence on 26.04 is the user's manual check (R4); the index check is why no change is planned.
- Q2 Build on 24.04 only. `node-pty` and `better-sqlite3` are compiled on the build host and link its glibc (24.04: 2.39, 26.04: 2.43), so a deb built on 26.04 could fail to load on 24.04, while a 24.04 build runs on 26.04. This deviates from "build the deb on both versions" in the request: a 26.04-built deb tested on 26.04 would not prove anything about the deb we ship.
- Q3 No CI on 26.04 (user decision 2026-12-21, log Q8): `npm test` (tmux 3.6a, Node native builds on the new image) and the deb install are not run on 26.04 runners. GitHub's `ubuntu-26.04` and `ubuntu-26.04-arm` runners (generally available 2026-09-17) stay available for a later task.
- Q4 AppArmor (R5): 26.04 ships AppArmor 5.0, whose package still contains `/etc/apparmor.d/abi/4.0`, `apparmor_status` and `apparmor_parser` (checked in `apparmor_5.0.0~beta1-0ubuntu7_amd64.deb`), so electron-builder's template (`abi <abi/4.0>`, dry-run with `apparmor_parser` before copying) should install the profile. Not checked by a file test on 26.04; the CI check planned for it was dropped with the 26.04 jobs (log Q10).
- Q5 Xorg: Ubuntu removed the GNOME Xorg session in 25.10 and GNOME 50 (in 26.04) has no X11 session, so 26.04 is Wayland-only; docs say Xorg for 24.04 only. X11 apps still run on 26.04 through Xwayland.
- Q6 Superseded by Q3 (2026-12-21): the 26.04 runners are not used by this task.
- Q7 Manual coverage (updated 2026-12-21, log Q9; the 2026-12-17 statement that 24.04 is not installed is outdated): 24.04 arm64 on Wayland is covered by the manual runs of 066 and 067 on the user's Ubuntu 24.04.5 VM; 26.04 arm64 on Wayland by the user's check (log Q8). 24.04 x64 is covered by CI (install, sandboxed smoke, 064). Unverified, accepted by the user's choice: x64 on 26.04, and GNOME on Xorg (24.04) behaviour (launcher grouping, tray, badge, window position).
- Version: the planned changes touch `docs/` and `CHANGELOG.md`, none of them shipped paths, so no bump.
