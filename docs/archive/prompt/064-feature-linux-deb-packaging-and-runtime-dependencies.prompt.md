# Implementation prompt

## Goal

One Linux package, a deb for Ubuntu 24.04 on x64 and arm64, that declares tmux and netcat, links its launcher entry to the window, runs with the sandbox on, and is proven by CI on both architectures with a downloadable artifact for the VM tests.

## Order

1. Build config: `package.json` `build.linux` (deb only, `syncDesktopName`, `deb.depends` = defaults + `tmux (>= 3.4)`, `netcat-openbsd`), top-level `desktopName`; `dist:linux` script for the host arch.
2. Helper scripts: `nc.openbsd` preference in `resources/status/sehd-hook` and `resources/bin/sehd`, with tests in `tests/main/sehdHook.test.ts` and `tests/main/sehdCli.test.ts` using stub executables on `PATH`.
3. Smoke: `better-sqlite3` check in `src/main/packagingSmoke.ts` and its result; tests in `tests/main/packagingSmoke.test.ts`.
4. `check:deb`: pure rules in `scripts/lib/` over control fields, file list and desktop entry text (tested in `tests/packaging/` on any OS, no `dpkg-deb` needed); a CLI in `scripts/` that extracts those three from a real `.deb` with `dpkg-deb -f` / `dpkg-deb -c` / `dpkg-deb --fsys-tarfile` and applies the rules.
5. `.github/workflows/package.yml`: Linux x64 and arm64 matrix, `workflow_dispatch`, steps of R7, artifact upload.
6. Docs (install, troubleshooting, release); version proposal and CHANGELOG.

## New dependencies

None (npm). CI runner image `ubuntu-24.04-arm` (GitHub-hosted, free for public repositories).

## Existing code to reuse

- `scripts/lib/packaged-checks.mjs` (`findFiles`, `checkExecutables`) and `scripts/check-packaged.mjs` — pattern for the new check.
- `scripts/smoke-packaged.mjs` — smoke runner; reads `"ok":true` from the app's output.
- `node_modules/app-builder-lib/templates/linux/after-install.tpl` — AppArmor profile install, keep as is.
- `src/main/status/paths.ts` — packaged helper paths (unchanged; explains Q2).

## What not to change

- `.github/workflows/release.yml` — Linux release is 068.
- macOS build config (`build.mac`, `dist:mac*` scripts) and the macOS CI steps.
- `src/main/main.ts` lifecycle, tray and badge — that is 065.
- `build/icon.png`, `build/icon.icns`.
