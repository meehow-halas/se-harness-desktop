# Brief — stage 02: user guide pages

You are an executor without the _mapit skill. Work only from this brief and the spec below.

Repo: /Users/michal.halas@stxnext.pl/projects/se-harness-desktop
Spec: docs/plans/project-documentation/02-user-guide.md (full text below).
Product source: docs/prd.md (read it first). Code: src/renderer, src/main, src/shared, resources/adapters.

Do:
1. Set status: in `docs/plans/project-documentation/README.md`, the Status cell of row 02 → `in progress`. First action.
2. Write the 12 pages under `docs/guide/` per the spec, in English.
3. For each feature, confirm behaviour and labels in source with Grep first; read only needed line ranges.
4. Add each page to `docs/guide/index.md`.
5. Run the acceptance checks; paste real output.

Do not: change app code, bump versions, edit CHANGELOG.md, edit docs/prd.md or README structure beyond a link, commit, push, or touch `.env`. Do not invent features. Mark unconfirmed items `Unverified`.
Do not set the status to `done` or `gaps`: the orchestrator does that.

Definition of done: all acceptance criteria met with evidence.

Report format: changed files; check commands with real output; per page: sources used and unverified items; each criterion met / not met with evidence.

## Spec (copy)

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

Scope out: architecture, build, test, contributing; app code; screenshots.

Method: find behaviour in code first (Grep under src/renderer, src/main, src/shared). Each page ends with a "Sources" list of repo-relative paths (no line numbers). Short, task-oriented pages; numbered steps where the user acts. Each page links back to `index.md`.

Acceptance criteria:
- [ ] All 12 pages exist under `docs/guide/` and are linked from `docs/guide/index.md`.
- [ ] Each page has a "Sources" list with existing repo paths.
- [ ] Every UI label, shortcut and setting name matches the source (Grep hit).
- [ ] No feature absent from `docs/prd.md` Scope or source.
- [ ] Unconfirmed items marked `Unverified`.
- [ ] Relative links in new pages resolve.
- [ ] No secrets, personal data or local paths.
