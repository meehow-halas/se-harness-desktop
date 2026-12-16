# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-16 | architect | user decision | Q1: supported Linux target = Ubuntu 24.04 LTS GNOME (Wayland and Xorg), x64 and arm64; other distros unsupported in v1. Source: PRD open question and 002/012 name Ubuntu 24.04. |
| 2026-12-16 | architect | user decision | Q2: AppImage dropped, deb only. Reasons: mount path changes per start while helper paths live in tmux sessions (`src/main/status/paths.ts:5`), no AppArmor profile on 24.04, no deps, needs libfuse2t64. 002 allowed "AppImage and/or .deb"; v0.5.0 and v0.11.1 shipped an AppImage, CHANGELOG states the removal. |
| 2026-12-16 | architect | user decision | Q3: arm64 deb built natively on `ubuntu-24.04-arm` (repo is public) so the user's VM on the arm64 Mac tests the same package type without emulation. |
| 2026-12-16 | architect | user decision | Q4: installed deb runs with sandbox on (electron-builder 26.18 after-install.tpl installs the AppArmor profile); `--no-sandbox` only for the unpacked CI smoke. |
| 2026-12-16 | architect | user decision | Q5: hooks prefer `nc.openbsd` over `nc`; deb depends on netcat-openbsd and tmux (>= 3.4). |
| 2026-12-16 | architect | spec | First spec and prompt. depends 063.<br>Evidence: `desktopName`/`syncDesktopName` from `node_modules/app-builder-lib/out/targets/LinuxTargetHelper.js:228-250`; default deb depends `FpmTarget.js:315`.<br>Version: minor proposed by the Implementer, user approval needed. Status todo, ui false. |
