# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-17 | architect | reproduction | repro: 066 T2 wayland 24.04 (docs/feature-log/066-feature-manual-linux-vm-test-desktop-integration.log.md:19-20), deb run 49895652801 0.19.1 arm64 — generic gear icon in Activities/Dock; deb has only hicolor/1024x1024/apps/se-harness.png<br>cause: package.json:88 `linux.icon` = single 1024 PNG build/icon.png; node_modules/app-builder-lib/out/util/iconConverter.js:204-206 returns a single PNG as the only size |
| 2026-12-17 | architect | spec | First spec and prompt; status todo; ui: true (launcher icon).<br>Q1: committed dir of `<N>x<N>.png`, no build-time generation, no new dependency. Q2: sizes 16–512. Q3: check:deb requires exactly that set + `Icon=se-harness`.<br>Q4: no version bump (Linux batch), CHANGELOG line. Q5: branch linux-support, push on user request. Q6: ui true. depends: []; relates 064, 066, 069, 070. |
| 2026-12-17 | designer | design | D1: artwork unchanged, scaled from build/icon.png — bug is a missing size<br>D2: keep transparency and margins at every size, no flattening<br>D3: no small-size variant; D4: no text/a11y change; D5: reuse build/icon.png and desktop entry<br>Added 2 UX: criteria. |
