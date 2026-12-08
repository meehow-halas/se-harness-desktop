# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-08 | architect | user decision | Q1: show the branch line in omp and Claude Code sessions (not Cursor). |
| 2026-12-08 | architect | user decision | Q2: status key `seh-git-branch`; text `branch: <name>`; detached HEAD `branch: detached <sha7>`. |
| 2026-12-08 | architect | user decision | Q3: open. Provisional: the user's own Claude statusline is not overridden; no branch line and no refreshInterval then (coordinator's decision, not answered by the user). |
| 2026-12-08 | architect | spec | Spec and prompt written; title, type feature, ui false and spec confirmed through the launching skill.<br>omp: `ctx.ui.setStatus` + `fs.watch` on the git dir holding HEAD; Claude: reuse the 013 statusline helper + `refreshInterval: 1` (src/main/status/harnessArgs.ts:25, resources/status/claude-statusline.sh).<br>depends: none; no new dependency; minor bump expected. |
| 2026-12-08 | architect | user decision | Q4: minor version bump approved ("Yes, bump minor"); the Implementer does not ask again. Q3 stays open with the spec's default. |
