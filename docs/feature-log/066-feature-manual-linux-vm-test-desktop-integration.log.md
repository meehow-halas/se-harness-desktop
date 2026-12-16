# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-16 | architect | user decision | Q1: manual checks live only in 066 and 067, separate from automated work (user: "nie mieszaj prac automatycznych z manualnymi"). |
| 2026-12-16 | architect | user decision | Q2: VM = Ubuntu Server 24.04 arm64 + `ubuntu-desktop` on the Apple Silicon Mac (UTM, Parallels or Fusion), arm64 deb from `package.yml` artifact (064). |
| 2026-12-16 | architect | user decision | Q3: full pass on Wayland; display-server-dependent checks repeated on Xorg. Fail = new bug task; done = all pass on one build. |
| 2026-12-16 | architect | spec | First spec and prompt. depends 064, 065. No code work in this task. Status todo, ui false (test plan, not UI design). |
