# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-16 | architect | spec | First spec and prompt. Type bug, ui false, status todo. depends none (064 done); relates 064, 066, 068.<br>Q1: validator = app-builder-lib `validateConfiguration` from the installed electron-builder; no new dependency.<br>Q2: check is a unit test in `npm test` (CI runs it before `dist:linux`).<br>Q3: no version bump (Linux batch bump, user rule); CHANGELOG `[Unreleased]` Fixed line.<br>Q4: fix on `linux-support`; push + `package.yml` dispatch only on user's explicit request (git push disabled). User request: "Tak, napraw i zbuduj". |
| 2026-12-16 | implementer | start | Worktree disabled: launch checkout (`linux-support`). Status in progress. |
| 2026-12-16 | implementer | reproduction | repro: `npx vitest run tests/packaging/build-config.test.ts` — "accepts the build object of package.json" fails: `configuration.linux should be one of these: null` (as CI run 49892365941). Cause `package.json` `build.linux.deb`: schema allows `deb` only at `build.deb`. |
| 2026-12-16 | implementer | phase plan | phases: 1 config test (repro); 2 move deb to build.deb |
| 2026-12-16 | implementer | reproduction | repro: fixed — `npx vitest run tests/packaging` 35/35; `npm test` 2402/2402 on macOS. |
| 2026-12-16 | implementer | ci fail | run 49893953455 (285d96c): deb builds on x64. x64 fails check:packaged (`claude-statusline.sh` 100644); arm64 fails `npm test` (EPIPE, `tests/main/sehdHook.test.ts` helper exits before reading stdin). |
| 2026-12-16 | implementer | phase plan | phases: 1 config test (repro); 2 move deb to build.deb; 3 CI failures needed by the green-run AC (added after run 49893953455). Decision (critical): fixed inside 069, not as new tasks. |
| 2026-12-16 | implementer | consultant | C1: continue (pass 1) — C1.1 applied, C1.2 applied, C1.3 applied<br>C2: continue (pass 1) — no findings<br>C3: continue (pass 1) — C3.1 applied |
