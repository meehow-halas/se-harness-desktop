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
