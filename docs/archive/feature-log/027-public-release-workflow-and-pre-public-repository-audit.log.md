# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-06 | architect | spec | First spec and prompt, status todo. |
| 2026-12-06 | architect | user decision | Q1: one task, title "Public release workflow and pre-public repository audit", type feature, ui false. User approval: "Jedno zadanie (Recommended)" |
| 2026-12-06 | architect | user decision | Q2: PRD (Constraints "Internal distribution") not changed in this task; user runs /_scopeit separately. |
| 2026-12-06 | architect | user decision | Q3: release is a prerelease; an existing release for the tag is never overwritten. |
| 2026-12-06 | architect | user decision | Q4: publish with preinstalled gh release create, no third-party release action. |
| 2026-12-06 | architect | user decision | Q5: audit as commands in docs/release.md, not a script; history rewrite is a separate decision. |
| 2026-12-06 | architect | approval | Spec and prompt approved. User approval: "Zatwierdzam (Recommended)" |
| 2026-12-06 | architect | decisions | Separate read-only build jobs and a release job with only contents: write; artifacts passed via actions/upload-artifact and download-artifact; electron-builder run with --publish never; tag must equal v+package.json version; SHA256SUMS.txt; manual GitHub settings checklist. No new repo dependencies; no shipped-path change, no version bump. Follow-ups: notarization / Developer ID, Intel mac build, electron-updater. depends: none. |
| 2026-12-06 | implementer | start | Started in launch checkout (worktree disabled in agents.git). Mode interactive. Phases: 1 release.yml; 2 CODEOWNERS, docs/release.md, install.md link; 3 validation (YAML parse; actionlint not installed locally). |
| 2026-12-06 | implementer | phase | C1.1: pass 1 no must-fix. Skipped should-fix: pin actions/* to SHAs (AC4 exempts actions/*; package.yml same style). C1.2: skipped, node -p works on preinstalled Node. |
| 2026-12-06 | implementer | phase | C2.1: pass 1 must-fix AppImage name guessed; removed, docs say read exact name from release. Still to confirm with a test-tag run (AC6). C2.2: zsh-safe audit loop. C2.3: shasum for macOS. C2.4/C2.5: wording fixed. Pass 2 closed all must-fix. |
| 2026-12-06 | implementer | phase | Phase 3 validation: release.yml parses; on: push tags v* and workflow_dispatch only; top-level contents read; only release job has contents write; actions all actions/* v4. actionlint not installed, not run (AC1 open). No src, resources, package.json, package.yml, prd.md changes. Implemented: user runs AC6 test tag and actionlint. |
| 2026-12-06 | implementer | verify | actionlint 1.7.12 (brew) on release.yml and package.yml: release.yml shellcheck info findings fixed (ls to find, ./* and -- globs, PRE_ARGS array); both clean, exit 0. AppImage name checked in electron-builder source: ${productName}-${version}.AppImage for x64 (no arch segment), productName keeps space, so GitHub asset is SE.Harness-<version>.AppImage. Not built. AC6 test-tag run still pending (needs push or dispatch, user decision). |
| 2026-12-06 | implementer | verify | AC6 test tag v0.5.0 (commit a6a454d, tag only pushed): run 47678307151 success, prerelease with SE.Harness-0.5.0-arm64.dmg, SE.Harness-0.5.0.AppImage, se-harness-desktop_0.5.0_amd64.deb, SHA256SUMS.txt; sha256sum -c and shasum -c OK. Deb name differs from docs (package name), docs fixed. Test release and tag deleted (remote and local). |
