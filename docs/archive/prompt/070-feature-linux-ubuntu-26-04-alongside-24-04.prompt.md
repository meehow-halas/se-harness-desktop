# Implementation prompt

## Goal

The user guide names Ubuntu 24.04 LTS and 26.04 LTS as the supported Linux releases (R7), and `CHANGELOG.md` records it. No CI change: the evidence for 26.04 is the user's manual check (spec R4, log Q8). Spec: `docs/features/070-feature-linux-ubuntu-26-04-alongside-24-04.feature.md`.

## Order

1. Docs (R7): `docs/guide/install.md`, `docs/guide/notifications.md`, `docs/guide/troubleshooting.md`.
2. The `CHANGELOG.md` `[Unreleased]` line under Changed.

## New dependencies

None.

## Existing code to reuse

- `docs/guide/install.md` Linux section, `docs/guide/notifications.md` Linux heading, `docs/guide/troubleshooting.md` Wayland window-position entry: the lines R7 changes.
- Spec Q1 for the package versions on 26.04 (`tmux` 3.6a) and Q5 for Xorg.
- `docs/archive/features/064-feature-linux-deb-packaging-and-runtime-dependencies.feature.md`: what the 24.04 CI jobs prove today.

## What not to change

- `.github/workflows/package.yml` and `.github/workflows/release.yml` (R6, R8).
- `package.json` (`build.deb.depends` and `version`).
- The electron-builder after-install template and AppArmor profile; no custom after-install script.
- `docs/prd.md` (`/_scopeit`), and the specs, prompts and logs of 066, 067, 068.
