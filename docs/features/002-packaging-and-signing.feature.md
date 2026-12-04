---
id: 002-packaging-and-signing
title: Packaging and signing
status: done
type: feature
depends: [001-app-foundation]
relates: [008-status-endpoint, 012-notifications-badge-and-tray, 016-agent-session-orchestration]
tracker:
ui: false
---

# Packaging and signing

> **WiP (Linux):** Linux support is deferred (user decision 2026-12-04): its requirements and criteria in this task, including the Ubuntu 24.04 release criterion, are not tracked as open work until the topic is taken up again. Requirements and code are unchanged.

## Abstract

Produce installable builds for macOS and Linux that run PTY sessions and can show notifications. Distribution is internal, so macOS builds are always signed ad-hoc. CI guards the two packaging traps found in the PoC: the `spawn-helper` execute bit and a working PTY inside the packed app. For the team installing the app on their own machines.

## Requirements

- `electron-builder` builds: macOS (arm64, `.app`/`.dmg`) and Linux (AppImage and/or `.deb`).
- `asarUnpack` covers `**/node_modules/node-pty/**`, the `sehd-hook` helper (008) and, once 016 adds it, the `sehd` CLI, so each helper is a real executable file outside `app.asar`; `node-pty` is rebuilt for Electron by the builder.
- CI runs on GitHub Actions (the repository is on GitHub), with macOS and Linux runners.
- macOS: always signed ad-hoc (`mac.identity: "-"`), with entitlement `com.apple.security.cs.disable-library-validation` or `hardenedRuntime: false`. No Developer ID, no notarization.
- Install notes for macOS include `xattr -dr com.apple.quarantine <app>`.
- CI check: in the packed app, `app.asar.unpacked/**/node-pty/build/Release/spawn-helper` exists and has `u+x`; the build fails otherwise.
- CI smoke test: the packed app spawns a PTY (`tmux -V` or a shell) and exits 0.
- CI checks that `node_modules/electron/dist` exists after install (PoC: binary download can silently fail).

## Acceptance criteria

- A macOS build reports `Signature=adhoc` (`codesign -dv`) and starts after `xattr -dr com.apple.quarantine`.
- The packed macOS app emits a notification `show` event (signed ad-hoc), not `failed`.
- The CI `+x` check fails a build whose `spawn-helper` lacks the execute bit, and passes a correct one.
- In the packed app, `sehd-hook` (and `sehd` once 016 exists) is an executable file under `app.asar.unpacked`.
- The CI smoke test runs a PTY inside the packed app on macOS and Linux.
- A Linux package installs and starts on Ubuntu 24.04.
- CI fails when `node_modules/electron/dist` is missing after install, and passes when it exists.
- Release criterion (Q5, Q6): manual, by the user, before the first release: a test on a live Ubuntu 24.04 desktop machine covers the packed app, the three harnesses with statuses, notification, badge and tray (open-risks.md pt 3).

## Architectural decisions

- Ad-hoc signing only, because distribution is internal (decision 2026-11-30, requirements.md §6, open-risks.md pt 7).
- electron-builder rebuilds node-pty itself and keeps `+x` (open-risks.md pt 11); no `afterPack` chmod unless the CI check shows it is needed.
- Bundled tmux (requirements.md §10 E) is out of v1; the app uses system tmux >= 3.4.
- Open risk (not a blocker): Linux was verified only in a Debian 12 container (brainstorming/open-risks.md pt 3, brainstorming/poc-prompt.md). The live desktop test is the release criterion above: manual, by the user, before the first release (Q6); it does not block implementation or review of this task.
