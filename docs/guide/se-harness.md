# Working with SE Harness

[SE Harness](https://github.com/meehow-halas/se-harness) (`seh`) is a set of agent roles and `/_` skills that run in the project: Architect writes the spec, Implementer builds it, Consultant reviews each phase, Reviewer checks the spec. This guide covers how it fits with the desktop app, mainly fanout.

Reference: [SE Harness repository](https://github.com/meehow-halas/se-harness) (install: `npx se-harness install`, then `/_setit-se` in the project).

Verified against the seh source at commit `a2a819b` (feat: fan-out sessions through sehd in seh-desktop, #94): `references/session-fanout.md`, `scripts/fanout-plan`, `scripts/session-spawn`.

## Skills in short

| Skill | Use |
|-------|-----|
| `/_planit` | Architect writes spec and prompt for a request. |
| `/_designit` | Designer writes a UX/UI design file before the spec (UI work only). |
| `/_doit` | Implementer runs on existing specs. One key or a list. |
| `/_checkit` | Reviewer checks a task against its spec. |
| `/_runit` | Full path for one task: Architect → Designer → Implementer → Reviewer. |
| `/_shipit` | Many specced tasks, one `/_runit` session each, auto-merge. |

## Fanout

Fanout = one skill call with two or more keys. Skills `planit`, `doit`, `checkit`, `runit` and `shipit` all use the same procedure. One key runs in the current session.

### Which session starter is used

`.seh/scripts/session-spawn detect` decides:

| Condition | Starter | Result |
|-----------|---------|--------|
| `SEHD_SOCKET` and `SEHD_TOKEN` set, `sehd` on PATH (this desktop app) | `sehd` | One child session per ready key. Whatever `sessionSpawn` in `hosts.json` says. |
| No sehd, host `sessionSpawn` is `start_session` (Claude Code) | host API | One session per ready key. |
| No sehd, host `sessionSpawn` is `manual` (Cursor, OpenCode, Codex, omp) | none | Prints one command per key; you start each one. |

Git or `worktree` disabled in `agents.git`: no sessions on any host. Keys run one after another in the current session.

### Planner

`.seh/scripts/fanout-plan --skill <name> --keys K1,K2 [--depends KEY:DEP] [--done ...] [--running ...] [--max 4]`

- Default `--max 4`; the parent asks you before going above that.
- Output: `mode` (`parallel` or `sequential`), `ready` (keys to start now), `waiting`, `blocked`, `queued`.
- The parent calls it again after each child ends.

### Desktop app (sehd) flow

1. Parent starts one child per `ready` key: `session-spawn start --name <KEY> --prompt ...`. Child name is the key (in a workspace `<project>/<KEY>`).
2. Children run on the orchestrator's harness. No per-child harness; `--model` only if the role model is configured.
3. Parent ends its turn. No waiting.
4. When a child goes idle, the app pastes `[sehd] <name> (<id>) is idle` into the parent. That message is the wake: parent reads the phase and plans the next wave.
5. A child in `needs_input` sends no wake. Answer it in that child session.
6. If sehd refuses the first start (for example the child limit), the parent prints the manual commands and stops.

Limit per orchestrator: Settings > Sessions > Agent orchestration, default 10 (see [Orchestration](orchestration.md)).

### Dependencies

- `runit` with `mode: parallel`: no dependency ordering. A key whose spec depends on a sibling that is not done is not started; rerun it after the sibling is merged.
- `runit` with `mode: sequential`: follows dependencies, not argument order.
- `shipit`: a dependent task starts after its dependency's PR is merged (`pr-state` must show `state: merged` on the base branch). Needs all four git operations enabled (`agents.git`).

### Child rules

- A child never starts children of its own. Its prompt carries `Fan-out child: yes`.
- A child's `BLOCKED:` or question does not stop siblings.
- Children share no notes folder. Coordination goes through the repo's tracker files and you.

### Practical rules

- Fan out specced tasks. `/_shipit` never writes specs.
- Keep tasks on disjoint files. Each child works in its own worktree at `$(git rev-parse --git-common-dir)/seh-worktrees/<task>`; `planit` writes in the launch checkout, so parallel specs must touch disjoint files.
- Check each child's result before you merge. A child's report is not proof; read the diff.
- Use `/_shipit` for auto-merge; use several `/_runit` calls if you want to review each PR first.

## Tasks tab

The side pane of a session, workspace or project has a **Tasks** tab when `harness.config.json` is in its directory or above it, up to the root of the git repository (outside git: in the directory itself). Multi-project seh workspaces (`seh.workspace.json`) are not supported. Open it with **Cmd+Shift+X** (Linux: **Ctrl+Shift+X**) or **Browse tasks** in the command palette. The tab is read-only: it changes no file, status or setting.

- Tasks come from `docs/features`, `docs/prompt` and `docs/feature-log`, grouped by the status strings in `agents.statuses` (with `harness.config.local.json` applied). `done` and **Archived** (`docs/archive`) start collapsed. Search matches the key and the title.
- A task with its own seh worktree is read from the worktree and marked **worktree**.
- A selected task shows **Spec**, **Prompt**, **Log** and, when `docs/tests/<key>.test.md` exists, **Tests**. Review notes work as in Files.
- **Insert prompt** (open session only) puts the path of the prompt file into the harness input, without sending it.
- A task bound to Jira or Azure DevOps shows a link to the item. Text or status kept only there is marked so; the app does not call the tracker.

In the list, Up/Down/Home/End move, Right/Left open and close groups, Enter on a task inserts its prompt, Shift+F10 opens the row menu.

## Where things live

- Config: `harness.config.json` (base branch, `agents.git`, models, tracker).
- Host rows and paths: `.seh/references/hosts.json`.
- Fanout procedure: `.seh/references/session-fanout.md`.
- Planner and starter: `.seh/scripts/fanout-plan`, `.seh/scripts/session-spawn`.

Back to the [guide index](index.md).
