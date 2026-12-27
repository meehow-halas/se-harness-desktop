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

The side pane of a session, workspace or project has a **Tasks** tab when `harness.config.json` is in its directory or above it, up to the root of the git repository (outside git: in the directory itself), or, with no config, when such a directory holds at least one `docs/features/*.feature.md` (see [Projects without seh](#projects-without-seh)). The tab does not yet read the projects of a [seh directory](#seh-directory-with-several-projects): under a `seh.workspace.json` it behaves as with seh and needs the config. Open it with **Cmd+Shift+X** (Linux: **Ctrl+Shift+X**) or **Browse tasks** in the command palette. The tab changes no file, status or setting: its actions only put a command into a harness input.

- Tasks come from `docs/features`, `docs/prompt` and `docs/feature-log`, grouped by the status strings in `agents.statuses` (with `harness.config.local.json` applied). `done` and **Archived** (`docs/archive`) start collapsed. Search matches the key and the title.
- A task with its own seh worktree is read from the worktree and marked **worktree**.
- A selected task shows **Spec**, **Prompt**, **Log** and, when `docs/tests/<key>.test.md` exists, **Tests**. Review notes work as in Files.
- **Run it**, **Do it** and **Check it** put `/_runit`, `/_doit` or `/_checkit` with the task key into the harness input; you press Enter. See [Task actions](#task-actions).
- **Insert prompt** (open session only) puts a reference to the prompt file into the harness input, without sending it: `@docs/prompt/<key>.prompt.md` in Claude Code and omp, which attach the file when you send it. See [How a file is inserted](files.md#how-a-file-is-inserted).
- A task bound to Jira or Azure DevOps shows a link to the item. Text or status kept only there is marked so; the app does not call the tracker.

In the list, Up/Down/Home/End move, Right/Left open and close groups, Enter on a task inserts its prompt, Shift+F10 opens the row menu.

### Projects without seh

seh is present when both `.seh/` and `harness.config.json` are in the project directory. In a linked git worktree without `.seh/`, the `.seh/` at the same place in the main checkout counts. Otherwise the tab says why in one line and the actions insert a plain English prompt instead of a skill command:

| Line | What is there |
|------|---------------|
| seh is set up here but not installed | a config, no `.seh/`, as after a fresh clone (`.seh/` is usually ignored by git). **Copy install command** copies `npx se-harness install`; run it in the project folder. The app runs nothing. |
| seh is installed but not set up | `.seh/`, no config. Run the setup skill (`/_setit`, with your prefix) in a harness. |
| No seh in this project | neither |

- Statuses come from the config. With no config, and for a step the config does not name, they are `todo`, `in progress`, `implemented`, `in review` and `done`.
- **Run it**, **Do it** and **Check it** follow the same status rules and modes. The prompt names the spec, prompt and log files, the status names and the rows to add to the log; it lists the open changes of a changed task, and asks the agent not to commit or push. A task with a prompt or log but no spec file offers **Run it** only: the agent writes the spec first and asks you to approve it.
- A missing prompt file or design section disables nothing. An unfinished `depends` entry, an ended session and a starting session do.
- If a prompt cannot be inserted, **Copy prompt** in the message copies all of it.
- Nothing is read from a tracker. A task whose spec or status is kept there has no actions; its link works. **Insert prompt** is off for a prompt kept there.
- Without seh no task has its own checkout: two tasks in one checkout can overwrite each other's files. The app warns before **Run it** and **Do it** when another open session of an unfinished task works in the same checkout.

### Task actions

The table and the notes below are about projects where seh is present.

| Status | Actions |
|--------|---------|
| `todo`, `in progress` | **Run it**, **Do it** |
| `implemented`, `in review` | **Check it** |
| `implemented`, `in review` with an open change | **Run it**, **Do it** (no **Check it**) |
| status kept in the tracker | **Run it** |
| `done`, archived | none |

- The main button runs the skill in its default mode. The arrow next to it offers **with critical questions** and **autonomously**, which add a `Mode:` line under the command.
- In an open session the command goes into that session. In a workspace or project pane it opens a new session and is inserted once the harness is ready (up to 60 seconds). With several workspaces in the same seh project you choose one.
- A disabled action says why under the row: an unfinished `depends` entry, a missing design section (`ui: true` with the Designer on), no prompt file, or an ended session. seh checks its own rules again when the command runs.
- A disabled action or a note that names unfinished or unchecked `depends` entries shows three of them, then how many are left.
- The app uses `seh.generatedPrefix` for the skill names.
- A session is named after the task when the command is submitted, for example **Run 100 Login screen**; a new session opened from an action has the name at once. The last command wins. A name you gave is never replaced. Submitting the inserted prompt reference names a session that still has its default name; a plain path to the prompt file does too.
- **Sessions: N** counts the open sessions that worked on the task and goes to them.
- The command is inserted only when the harness accepts pasted text; otherwise a message shows the command so you can type it. tmux 3.4 cannot report this, so there the app inserts only into Claude Code, Cursor and omp sessions that have started.
- omp loads skills only from the directory it starts in. In a workspace set to a subdirectory of the project the command is inserted and names the session, but omp does not find the skill; Claude Code does.

#### A change made after the task was built

seh lets you change the spec of a built task (`spec change:` by the Architect, `ux change:` by the Designer in the log). The change is open until the Implementer logs `implemented` or the Reviewer logs a review report after it. While it is open:

- the task offers **Run it** and **Do it** instead of **Check it**, so the change is built before the task is checked;
- it is marked **changed** in the list and in the command palette;
- **Changes to build** lists the open changes under the actions, and **Show log** opens the log.

The log is read where it is kept: the task's log file, or the tracker once it is read. When it cannot be read (no consent, a failed read, **Stop reading from** the tracker, an unreadable file), the task keeps **Check it** and says that a change may be open.

#### Another seh version

The app mirrors the rules of seh 4.0.0. When `.seh/VERSION` of the project has a newer major version, or is missing or unreadable in an existing `.seh/`, the tab says so in one line. Nothing is disabled: seh checks its own rules when a command runs.

## Seh directory with several projects

seh can live in a directory of its own that serves one or more project repositories, listed in `seh.workspace.json` (the registry). A directory with a registry is such a **seh directory** when it has no `.git`, or when it is a git repository whose registry has the `artifacts` key or is not valid JSON. A git repository whose registry has no `artifacts` key is an ordinary directory, and the app looks further up.

A seh project is the project repository itself, a task worktree of it, or its task directory. A repository below the seh directory that is not registered is an ordinary project.

| | With `artifacts` | Without it |
|---|---|---|
| Seh directory | a git repository with the seh files | a directory with the registry, usually with `.seh/` |
| Task directory (config and `docs/`) | `<artifacts.dir>/<name>` (`artifacts.dir` defaults to `projects`) | the project repository |
| Project repository | code only | code and task files |

The app reads these config files itself, later ones winning; it runs no project script for it:

- With `artifacts`: `harness.config.json` in the seh directory (shared), `harness.config.project.json` in the task directory, then the optional `harness.config.local.json` (seh directory) and `harness.config.project.local.json` (task directory).
- Without it: the project's `harness.config.json`, then the seh directory's `harness.config.local.json`.

The **base branch** of a project's repository comes from its composed config. A changed file counts from the next read.

**Git of the seh directory is left to seh and to you**, also with `artifacts.commit` off and while the registry cannot be read. In its repository **Changes** and **Worktrees** say so, Files marks and dims nothing, and the app commits and pushes nothing there. Commit the seh files yourself when seh does not. Project repositories have their own changes and worktrees as usual.

## Where things live

- Config: `harness.config.json` (base branch, `agents.git`, models, tracker).
- Host rows and paths: `.seh/references/hosts.json`.
- Fanout procedure: `.seh/references/session-fanout.md`.
- Planner and starter: `.seh/scripts/fanout-plan`, `.seh/scripts/session-spawn`.

Back to the [guide index](index.md).
