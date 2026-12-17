---
id: 070-feature-linux-ubuntu-26-04-alongside-24-04
title: Linux - support Ubuntu 26.04 LTS alongside 24.04 LTS
status: todo
type: feature
depends: []
relates: [064-feature-linux-deb-packaging-and-runtime-dependencies, 066-feature-manual-linux-vm-test-desktop-integration, 067-feature-manual-linux-vm-test-sessions-and-harnesses, 068-feature-linux-release-workflow]
tracker:
ui: false
---

# Linux - support Ubuntu 26.04 LTS alongside 24.04 LTS

## Abstract

Today the deb targets only Ubuntu 24.04 LTS (064 Q1). Ubuntu 26.04 LTS is out, GitHub's `ubuntu-latest` moved to it, and the maintainer's test VM runs it. By user decision (2026-12-17) 26.04 is supported next to 24.04, not instead of it. This task proves in CI that the one deb per architecture we ship installs and runs sandboxed on both releases, and makes the user docs name both. For Linux users on either LTS and for the manual VM tests (066, 067).

## Requirements

- R1 Supported Linux targets: Ubuntu 24.04 LTS (GNOME on Wayland or Xorg) and Ubuntu 26.04 LTS (GNOME on Wayland; 26.04 has no GNOME Xorg session), each on x64 and arm64. Other distributions and desktops stay unsupported and untested.
- R2 One package per architecture: the same `se-harness-desktop_<version>_<arch>.deb` serves both releases. It is built on Ubuntu 24.04 (`ubuntu-24.04` / `ubuntu-24.04-arm`), as today. No per-release deb, no second artifact name.
- R3 Dependencies: `build.deb.depends` in `package.json` stays as it is (electron-builder default list plus `tmux (>= 3.4)` and `netcat-openbsd`); `sudo apt install ./<file>.deb` on a fresh 24.04 or 26.04 desktop pulls every entry in. A change to this list is allowed only if the 26.04 CI install (R4) fails, and the changed list must still install on 24.04.
- R4 CI (`.github/workflows/package.yml`): two more Linux jobs, on `ubuntu-26.04` (x64) and `ubuntu-26.04-arm` (arm64). Each runs `npm ci` and `npm test` on 26.04 (with 26.04's tmux and netcat-openbsd installed, as the 24.04 jobs do), then takes the deb built in the same run by the 24.04 job of the same architecture and on it runs: `check:deb` with the expected architecture; the packaged smoke from the deb's unpacked files with `--no-sandbox` under `xvfb-run`; `sudo apt-get install -y` of the deb; the packaged smoke of `/opt/SE Harness/se-harness` under `xvfb-run` without `--no-sandbox`. The 26.04 jobs do not build a deb and upload no artifact.
- R5 AppArmor and sandbox: every Linux job (24.04 and 26.04) fails when `/etc/apparmor.d/se-harness` does not exist after the deb is installed. The electron-builder after-install template and AppArmor profile are kept; no `--no-sandbox` is added anywhere outside the unpacked smoke. If the profile is not installed on 26.04, the Implementer stops and reports the after-install output: a custom after-install script needs a new decision.
- R6 Unchanged CI: the macOS job and the 24.04 jobs keep their steps, runners and artifact names (`linux-deb-x64`, `linux-deb-arm64`), apart from the R5 check. No job uses `ubuntu-latest`.
- R7 Docs (audience: users installing the app; type: how-to / reference; source of truth: R1 to R3 and `package.json` `build.deb`): `docs/guide/install.md` Linux section names both releases, says Xorg applies to 24.04 only, and that both ship a suitable tmux (24.04: 3.4, 26.04: 3.6a); `docs/guide/notifications.md` Linux heading and `docs/guide/troubleshooting.md` (Wayland window-position entry: 26.04 always runs Wayland) say "Ubuntu 24.04 or 26.04" where they say 24.04 today. No guide line keeps 24.04 as the only supported release.
- R8 Out of scope: `docs/prd.md` (the user updates it with `/_scopeit`, as decided in 068 Q3); `.github/workflows/release.yml` (owned by 068); the specs of 066, 067 and 068 (changes are proposed in this task's log for the user to approve).

## Acceptance criteria

- A `workflow_dispatch` run of `package.yml` on the task branch is green on all five jobs: `macos-arm64`, the two 24.04 Linux jobs and the two 26.04 Linux jobs. Its run id is in the log.
- In that run, each 26.04 job's log shows the deb it tested has the same file name and sha256 as the deb uploaded by the 24.04 job of the same architecture.
- In each Linux job of that run, the installed-deb smoke runs without `--no-sandbox` and reports a working PTY and `select 1`; the step before it shows `/etc/apparmor.d/se-harness` present. The R5 check is a step that exits non-zero when the file is missing (shown once, for example by pointing it at a missing path in a scratch run, or by reading the step's command).
- `npm test` passes on `ubuntu-26.04` and `ubuntu-26.04-arm` in that run.
- `dpkg-deb -f <deb> Depends` of the built deb lists the same entries as before this task, unless R3's exception was used (then the log states the 26.04 install failure that required it).
- `grep -rn "24.04" docs/guide` shows no line that names 24.04 without 26.04 as the supported Linux release; `install.md` names both releases, both architectures, and Xorg as 24.04-only.
- `CHANGELOG.md` `[Unreleased]` has one line for this task under Changed; `package.json` `version` is unchanged.

## Architectural decisions

- Q1 One deb for both releases (R2, R3). Evidence (2026-12-17, resolute `Packages` indexes, main and universe, amd64 and arm64): every `Depends` entry resolves on 26.04. Real packages: `libnotify4` 0.8.8, `libnss3` 3.120, `libxss1` 1.2.3, `libxtst6` 1.2.5, `xdg-utils` 1.2.1, `libuuid1` 2.41.3, `libsecret-1-0` 0.21.7, `tmux` 3.6a, `netcat-openbsd` 1.234. Virtual, provided by the t64 package: `libgtk-3-0` (by `libgtk-3-0t64` 3.24.52), `libatspi2.0-0` (by `libatspi2.0-0t64` 2.60). `libasound2` is not in our list (it is provided by `libasound2t64` on 26.04 anyway). R4's install on both runners is the proof that counts; the index check is why no change is planned.
- Q2 Build on 24.04 only. `node-pty` and `better-sqlite3` are compiled on the build host and link its glibc (24.04: 2.39, 26.04: 2.43), so a deb built on 26.04 could fail to load on 24.04, while a 24.04 build runs on 26.04. This deviates from "build the deb on both versions" in the request: a 26.04-built deb tested on 26.04 would not prove anything about the deb we ship.
- Q3 26.04 jobs still run `npm test`: it exercises tmux 3.6a (newer than 24.04's 3.4) and Node native builds on the new image, which the deb checks do not.
- Q4 AppArmor (R5): 26.04 ships AppArmor 5.0, whose package still contains `/etc/apparmor.d/abi/4.0`, `apparmor_status` and `apparmor_parser` (checked in `apparmor_5.0.0~beta1-0ubuntu7_amd64.deb`), so electron-builder's template (`abi <abi/4.0>`, dry-run with `apparmor_parser` before copying) should install the profile. Not yet run on 26.04; the explicit file check makes a silent "Skipping the installation of the AppArmor profile" a CI failure instead of a sandbox crash with an unclear cause.
- Q5 Xorg: Ubuntu removed the GNOME Xorg session in 25.10 and GNOME 50 (in 26.04) has no X11 session, so 26.04 is Wayland-only; docs say Xorg for 24.04 only. X11 apps still run on 26.04 through Xwayland; CI's `xvfb-run` smoke is unaffected.
- Q6 Runners: GitHub made `ubuntu-26.04` and `ubuntu-26.04-arm` generally available on 2026-09-17 (github.blog changelog); the repository is public, as 064 Q3 relied on for `ubuntu-24.04-arm`. Both 26.04 jobs use pinned labels, not `ubuntu-latest`.
- Q7 Manual coverage: the user tests on a 26.04 arm64 VM and will not install 24.04 (2026-12-17). 24.04 is covered by CI (install, sandboxed smoke) only; GNOME-on-Xorg behaviour (launcher grouping, tray, badge, window position) gets no manual run. Accepted by the user's choice; recorded so it is visible.
- Version: the planned changes touch `.github/`, `docs/` and `CHANGELOG.md`, none of them shipped paths, so no bump. If R3's exception changes `package.json`, the bump is batched with the rest of the Linux work (one bump after the Linux batch, user decision), not made here.
