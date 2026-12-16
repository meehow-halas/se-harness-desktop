---
id: 068-feature-linux-release-workflow
title: Linux debs in the release workflow
status: todo
type: feature
depends: [063-bug-unit-tests-green-on-macos-and-linux, 064-feature-linux-deb-packaging-and-runtime-dependencies, 065-feature-linux-desktop-integration, 066-feature-manual-linux-vm-test-desktop-integration, 067-feature-manual-linux-vm-test-sessions-and-harnesses]
relates: []
tracker:
ui: false
---

# Linux debs in the release workflow

## Abstract

The release workflow builds macOS only since commit `511c408` ("build macOS only until Linux is ready"). Once the unit suite is green on Linux (063), the deb is ready (064), the desktop integration is in (065) and both manual VM plans passed (066, 067), the release must again publish Linux packages: the x64 and arm64 debs, with the same checks as the package workflow. This task is the last step of the Linux plan and also holds the Linux readiness matrix: the Linux status of every feature and where it is verified. For testers downloading releases.

## Requirements

- R1 `.github/workflows/release.yml` build matrix: `macos-arm64` (unchanged), `linux-x64` on `ubuntu-24.04`, `linux-arm64` on `ubuntu-24.04-arm`. Linux steps are those of `package.yml` after 064 (build deb with `--publish never`, executables check, `check:deb` with the expected architecture, unpacked smoke with `--no-sandbox`, install the deb, installed smoke without `--no-sandbox`), so a release can never ship a deb that the package workflow would reject.
- R2 Upload: Linux jobs upload `release/*.deb`; the AppImage pattern is removed from the upload list.
- R3 Release job: requires exactly one `*-arm64.dmg`, one `*_amd64.deb`, one `*_arm64.deb` (AppImage check removed); `SHA256SUMS.txt` covers the dmg and both debs; `gh release create` attaches exactly these four files.
- R4 Docs: `docs/guide/release.md` lists the three installers and the Linux job checks; `docs/guide/install.md` Linux section names both deb assets (`se-harness-desktop_<version>_amd64.deb`, `se-harness-desktop_<version>_arm64.deb`).
- R5 Shared steps: the Linux build-and-check steps are written once and used by both workflows (a composite action under `.github/actions/` or a script under `scripts/`), so `package.yml` and `release.yml` cannot drift.

## Acceptance criteria

- `actionlint` (its release binary or the `rhysd/actionlint` Docker image) reports no error for both workflows; the command and output are in the log.
- In a fork of the repository (as 027 AC6), a run on a tag equal to `v` + `package.json` version produces a prerelease whose assets are exactly one `*-arm64.dmg`, one `*_amd64.deb`, one `*_arm64.deb` and `SHA256SUMS.txt`; `sha256sum -c SHA256SUMS.txt` passes on the downloaded files; the fork run URL is in the log; the fork's release and tag are deleted afterwards.
- A release run where one Linux job fails creates no release (the `release` job needs all `build` jobs).
- `package.yml` and `release.yml` call the same shared Linux steps (R5).

## Architectural decisions

- Q1 Release is re-enabled only after the manual plans pass (`depends` 066, 067): the commit that removed Linux from the release said "until Linux is ready"; ready means the automated and the manual checks of this plan passed on one build.
- Q2 Workflow files are not shipped paths (AGENTS.md "Versioning"): no version bump for this task; the version and CHANGELOG lines come from 064 and 065.
- Q3 After this task, the PRD open question "Linux ... verified only in a container; manual check before the first release" is answered by 066 and 067; updating the PRD is done with `/_scopeit` (the Architect and Implementer do not edit `docs/prd.md`).

### Linux readiness matrix

Status by code reading on 2026-12-16 (macOS machine; nothing here was run on Linux), the task that changes it, and where it is verified on Linux.

| Feature (spec) | Linux status | Change | Automated verification | Manual verification |
|---|---|---|---|---|
| App foundation, DB, single instance, login-shell env (001) | works | none | unit suite on Linux CI (063) | 066 T2, T4; 067 T1, T7 |
| Packaging (002) | needs change: deb deps, desktop entry, arm64, AppImage removed | 064 | 064 CI: check:deb, smokes, sandboxed installed smoke | 066 T1–T3, T20 |
| Harness profiles and probe (003) | works | none | unit suite (063) | 067 T1 |
| Projects, workspaces, canvas (004, 017, 020, 024, 047) | works, no platform code | none | unit suite (063) | 067 T2 (use) |
| tmux backend (005) | works with tmux >= 3.4 | 064 (dependency) | unit suite incl. real tmux tests (063) | 067 T2, T16 |
| Terminal view, copy, paste, links, search (006) | works, Linux chords in code | none | unit tests of chords (063) | 067 T5 |
| Background run and app exit (007) | needs change: app quits on last window close, no close hint | 065 | 065 unit tests | 066 T6–T11, T19 |
| Status endpoint, sehd-hook (008) | needs change: `nc` variant | 064 | 064 hook tests | 067 T2–T4 |
| Claude Code and omp adapters (009) | works | none | unit suite (063) | 067 T2, T3 |
| Cursor adapter (010) | not applicable: Cursor WiP by user decision | none | unit suite (063) | none (WiP) |
| Status aggregation and unread (011) | works, no platform code | none | unit suite (063) | 066 T14, T15 |
| Notifications, badge, tray (012) | needs change: tray and badge macOS only, Linux banners missing | 065 | 065 unit and DOM tests | 066 T5, T12–T15 |
| Usage, pricing, costs (013, 015) | works, home-relative paths | none | unit suite (063) | 067 T13 |
| Session archive (014, 048, 049) | works, no platform code | none | unit suite (063) | 067 T14 |
| Orchestration with sehd (016) | needs change: `nc` variant | 064 | 064 sehd tests | 067 T15, T16 |
| Theme (017, 034) | works through nativeTheme | none | unit suite (063) | 066 T17 |
| Keyboard shortcuts (018, 030, 033, 038, 057) | works, Linux chords in the table | none | unit tests of shortcuts (063) | 067 T6 |
| Archive and restore projects (019, 028) | works, no platform code | none | unit suite (063) | none needed |
| Auto-name, command palette search (021, 022) | works, no platform code | none | unit suite (063) | 067 T14 |
| In-app shell (029, 046) | works: $SHELL, /bin/bash fallback | none | unit suite (063) | 067 T7, T8 |
| Files pane and preview, watchers (031, 032, 062) | works: fs.watch on inotify | none | unit suite (063) | 067 T8 |
| Resume after reboot (036) | works | none | unit suite (063) | 067 T17 |
| Git status line (037) | works: GNU sed -E, POSIX awk | none | statusline tests (063) | 067 T12 |
| File drop and paste from the file manager (041) | works: uri-list and gnome-copied-files in code | none | clipboard tests (063) | 067 T11 |
| Session limit (045) | works, no platform code | none | unit suite (063) | none needed |
| Changes, worktrees, review notes (050, 051, 054, 058–061) | works: git CLI | 063 (hermetic git identity in tests) | unit suite (063) | 067 T9, T10 |
| Keep system awake (007) | works: powerSaveBlocker | none | keepAwake tests (063) | 066 T16 |
| Wayland and Xorg sessions | works with Electron defaults; window position not restored on Wayland | 065 docs | none possible | 066 (xorg-marked checks) |
| Release workflow (027) | needs change: Linux removed | 068 | this task's fork run | none |
