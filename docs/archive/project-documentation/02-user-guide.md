# 02 — User guide pages

Goal: Write the user-facing guide pages in `docs/guide/`, one page per product area, each checked against the code.

Scope in (pages, all under `docs/guide/`, English):
- `getting-started.md` — first run, add a project, start first session.
- `projects-and-workspaces.md` — projects, workspaces, default harness, archive/restore.
- `sessions.md` — terminal sessions (PTY/tmux), background running, closing the view, session auto-name.
- `harnesses.md` — supported harnesses (omp, Claude Code, Cursor Agent), what the user must have installed.
- `status-and-unread.md` — per-session status, aggregation to workspace/project, unread marking.
- `costs-and-usage.md` — cost presentation, pricing source, usage collection.
- `notifications.md` — desktop notifications, dock/launcher badge, tray icon.
- `session-archive.md` — archiving and restoring sessions.
- `orchestration.md` — agent-started child sessions, reading state, wake on turn end.
- `keyboard-shortcuts.md` — shortcut list and command palette, including global search.
- `settings.md` — general, harnesses, notifications, prices, theme.
- `troubleshooting.md` — tmux version, harness not found, sessions not updating, common errors (only those confirmed in code or docs).

Scope out:
- Architecture, build, test, contributing (stage 03).
- Changing app code or any README content beyond a link to a new page.
- Screenshots (none added in this stage).

Decisions:
- Q1: user-facing pages; no internals beyond what a user sees.
- Q2: English.

Method:
- For each page, find the behaviour in code first (Grep under `src/renderer`, `src/main`, `src/shared`). Cite the source in a short comment-free way: a "Sources" list at the bottom of the page with repo-relative paths (not line numbers, which drift).
- Keep pages short: task-oriented, numbered steps where the user acts.
- Each page links back to `index.md`.
- Update `docs/guide/index.md` to link all pages.

Acceptance criteria:
- [ ] All 12 pages listed above exist under `docs/guide/` and are linked from `docs/guide/index.md`.
- [ ] Each page has a "Sources" list with existing repo paths.
- [ ] Every UI label, shortcut and setting name mentioned matches the source (checked by Grep; mismatches fixed).
- [ ] No feature described that is absent from `docs/prd.md` Scope or the source (no invented features).
- [ ] Anything not confirmed from code is marked `Unverified` in the page, not stated as fact.
- [ ] Every relative link in the new pages resolves.
- [ ] No secrets, personal data or local paths in pages.

Verification:
- Link check over `docs/guide/*.md` and `README.md`.
- Grep for each named shortcut / setting label in `src/` returns a hit.
- Agent reports per page: sources used, unverified items.

Files / materials:
- `docs/guide/*.md` (new), `docs/guide/index.md` (update), `docs/prd.md`, `src/renderer/**`, `src/main/**`, `src/shared/**`, `resources/adapters/*.json`.

Depends on: 01 (done).
