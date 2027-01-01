# Working with SE Harness

[SE Harness](https://github.com/meehow-halas/se-harness) (`seh`) is a set of agent roles and `/_` skills that run in the project: Architect writes the spec, Implementer builds it, Consultant reviews each phase, Reviewer checks the spec. This guide covers how it fits with the desktop app, mainly fanout.

Reference: [SE Harness repository](https://github.com/meehow-halas/se-harness) (install: `npx se-harness install`, then `/_setit` in the project).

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

The side pane of a session, workspace or project has a **Tasks** tab when `harness.config.json` is in its directory or above it, up to the root of the git repository (outside git: in the directory itself), or, with no config, when such a directory holds at least one `docs/features/*.feature.md` (see [Projects without seh](#projects-without-seh)) or, with neither, at least one [parked item](#backlog). In a [seh directory](#seh-directory-with-several-projects) it shows the tasks of one of its projects (see [Tasks of a seh directory](#tasks-of-a-seh-directory)). Open it with **Cmd+Shift+X** (Linux: **Ctrl+Shift+X**) or **Browse tasks** in the command palette. Apart from [changing a title](#change-a-title), the tab changes no file, status or setting: its actions only put a command into a harness input.

- Tasks come from `docs/features`, `docs/prompt` and `docs/feature-log`, grouped by the status strings in `agents.statuses` (with `harness.config.local.json` applied). The group names are shown with a capital first letter; commands, prompts, chips and the palette keep the configured strings. `done` and **Archived** (`docs/archive`) start collapsed. Search matches the key, the title and the tracker key.
- A task row shows the task's number in an outlined label and then its title. The number is the key of the task's Jira or Azure DevOps item, else the digits (`001` in `001-login`) or the Jira-style key (`GG-2455` in `GG-2455-login`) its own key starts with; a task with both shows only the tracker's. The title is the spec's `title`, else the title read from the tracker; without one the row is named by the task key, and a number that key starts with is not repeated. A task with no such number shows none. In a narrow list the title goes under the number, and chips go to further lines.
- The tooltip of a task row is the path of the first of its spec, prompt and log that is a file in the project; a document kept in the tracker does not count. A task with none of these files has no tooltip.
- A task with its own seh worktree is read from the worktree and marked **worktree**.
- A selected task shows **Spec**, **Prompt**, **Log** and, when `docs/tests/<key>.test.md` exists, **Tests**. Review notes work as in Files.
- **Run it**, **Do it** and **Check it** put `/_runit`, `/_doit` or `/_checkit` with the task key into the harness input; you press Enter. A task in progress offers **Resume** instead, which puts `/_runit`. See [Task actions](#task-actions).
- **Insert prompt** (open session only) puts a reference to the prompt file into the harness input, without sending it: `@docs/prompt/<key>.prompt.md` in Claude Code and omp, which attach the file when you send it. See [How a file is inserted](files.md#how-a-file-is-inserted).
- A task bound to Jira or Azure DevOps has one tracker button at the right end of its action row. Its main part, **Open <KEY>** (the external-link icon), opens the item in the default browser; it needs a web address in the configuration, not tracker reading. **Update from Jira** or **Update from Azure DevOps** in its menu reads the item and shows the tracker's version in the app: it changes no file and writes nothing to the tracker, and **Back to local files** returns. A message says when the item was read; a failure shows with **Retry**. Update is offered for a task with local documents and for a task opened by key, which is read again in place. With only one of the two actions, the button is a single icon without a menu.
- Text and status kept only there are read through the project's `.seh/scripts/jira` or `ado` `get`, once you press **Allow reading**; the banner shows the command. Nothing is written to the tracker, and **Stop reading from** in the **Tracker reading** menu takes the consent back. A changed script or tracker address asks again.

In the list, Up/Down/Home/End move, Right/Left open and close groups, Enter on a task inserts its prompt (on an unready task it only selects), Shift+F10 opens the row menu (open session only): **Insert prompt** (I) and **Insert path into session** (P) on a task, **Insert path into session** alone on an unready task and a backlog item.

### Change a title

The preview head of a task or backlog item has **Change title** (pencil icon) right after the title; the list has no edit action. It works for every status, also archived, with and without seh, and in a seh directory.

The dialog names the file it changes: the task's spec (the worktree's copy when the task is read from there) or the backlog item's file. **Enter** saves, **Esc** and **Cancel** write nothing.

- Only `title` in the front matter changes, and the first level-1 heading of the text when it repeats the old title. A missing `title` line or front matter is added. Everything else in the file stays as it was.
- A title is one line. Pasted line breaks become spaces.
- File names, the task key, `id`, branch, worktree, `depends` and `relates`, session names, the log and the tracker item stay. The app makes no commit.
- When the title changed on disk after the dialog opened, nothing is written; the dialog names the current title and **Save** again replaces it.

Not available:

- A spec kept in Jira or Azure DevOps (also a task opened by key) and a task without a spec file: the button says why and does nothing.
- Front matter that is not closed, a title over several lines, a file that is not UTF-8 text or is over 1 MB, and a symbolic link: the dialog says why.

### Unready tasks

A task that has no plan yet is **unready**. It is marked **no plan**, the first label of its row, and offers **Plan it** in place of **Run it**, **Do it**, **Resume**, **Check it** and **Insert prompt**.

| seh | Unready when |
|-----|--------------|
| Present | the task is not `done` or archived and has no spec, or it is `todo` and has no prompt |
| Not present | the task is not `done` or archived and has no spec; a missing prompt file changes nothing |

A spec or prompt kept in the tracker is missing only once it was read and is empty; until then the task keeps its actions. With an unreadable configuration or spec, or a status seh does not map, nothing changes, and without seh neither does a task whose spec or status is kept in a tracker.

**Plan it** has the same **critical questions** and **autonomously** choices as on a [backlog item](#plan-it), is disabled for the same reasons (never for an unfinished `depends`) and, like the task actions, never presses Enter.

| seh | What is inserted |
|-----|------------------|
| Present | `/<prefix>planit <key>` (`<project>/<key>` in a seh directory), plus the `Mode:` line |
| Not present | A plain English prompt: write the missing spec at the task's path with status `todo` (the project's first status), follow the prompt file if there is one, implement nothing, commit and push nothing. |

A session started from it, or where the text is submitted, counts in **Sessions: N** and is named `Plan <task>`. When the spec or prompt appears, the row and the actions change by themselves.

### Dragging a row

In an open session a task or backlog row can be dragged onto the harness. The drop inserts a file reference as a drag from [Files](files.md#how-a-file-is-inserted) does, the plain-path key included, and sends nothing. **Insert path into session** in the row menu inserts the same.

| Row | Inserted |
|-----|----------|
| Task that offers **Run it**, **Do it** or **Resume** | its prompt |
| Unready task and any other task | its spec |
| Backlog item | its own file |

When that file is missing, the other of spec and prompt is used. A prompt kept only in the tracker gives the line of **Insert prompt**; where this session cannot read it, the spec is used. A row with nothing to insert cannot be dragged, and its menu says why.

### Sorting

The **Sort** button next to **Refresh tasks** orders the tasks inside every group by **Finished**, **Created**, **Modified** or **Name**, in either direction. Groups, their order and their counts stay; a list without groups (unreadable configuration) is sorted as a whole. The default is **Finished**, newest first. Picking another date criterion starts with the newest first, **Name** with A. One choice applies to every project, workspace and session and is kept after a restart; if it cannot be saved, it holds until the app is closed. The command palette keeps its own order.

Dates are days, without a time, from the rows of the task's log file (`docs/feature-log`, active or archived; for a task read from its worktree, the log there):

- **Created**: the first dated row.
- **Modified**: the last dated row.
- **Finished**: only for a task that is `done` or archived: the last row in which the reviewer reports `review: accepted`, else the last dated row.

**Name** is the name the row shows (the title, else the key), ignoring case, with 2 before 10.

A task without the chosen date comes last in both directions. That is a task without a log file, with an unreadable log or one without dates, or with a log only in the tracker. Such tasks, and tasks with equal values, are ordered by number, newest first. So under **Finished** a group with no finished task keeps that order.

[Backlog](#backlog) items follow **Created** (the item's `date`; items without a valid one last) and **Name** (the title). Under **Finished** and **Modified** Backlog keeps its order, newest first, in both directions.

### Related tasks

In the formatted view of a spec, an entry of `depends` or `relates` in the front matter that names a listed task, by its key or tracker key, is a link (click, or Tab and Enter). It shows that task on its spec: the task's group opens, the list scrolls to it, and a search that hides it is cleared. An entry with no listed task, and the task's own key, stay plain text. No link reads the tracker or opens the browser by itself.

In a [seh directory](#seh-directory-with-several-projects) `<project>/<key>` of another registered project also switches the project.

After a link, a back control at the top of the details returns one step at a time, switching the project back when needed; a task that is no longer listed is skipped. Picking a task or backlog item any other way, or changing the project, clears the steps. They are kept while the app runs.

When a spec is kept in the tracker and only its local stub names `depends` or `relates` entries, the **Spec** view shows the stub's front matter above the tracker text, captioned **Local front matter**, with the same links.

### Backlog

Ideas parked with the `_parkit` skill are listed in a **Backlog** group above the status groups, newest `date` first, and those without a valid date last. A row shows the title (the frontmatter `title`, else the file name without `.md`) and the `type`, and its tooltip is the path of the file; search matches the title, the file name and `tags`. The group starts closed when the project has tasks and open when it has none. An item is not a task: it is not counted, and its one action is **Plan it** (below). In an open session its row can also be dragged onto the harness (see [Dragging a row](#dragging-a-row)). A selected item shows its file, and review notes work as in a task document.

Listed are the `.md` files directly in `docs/backlog/`, except `README.md`; subfolders and `docs/archive/backlog/` are not.

| Project | Items come from |
|---------|-----------------|
| Ordinary project | `docs/backlog/` of the project root the tab uses |
| Seh directory without `artifacts` | `docs/backlog/` of the seh directory and of the chosen project's registered repository |
| Seh directory with `artifacts` | the same two, and `docs/backlog/` of the project's task directory |

In a seh directory the items of its own `docs/backlog/` are listed with every project and marked **shared**, because the file does not say which project it is for. A selected shared item stays selected when you choose another project, and its review notes are shown with every project.

A file parked in a task's worktree is not collected from other views. In an ordinary project it is seen only in a view of that worktree; in a seh directory nowhere, because the items come from the registered directory.

#### Plan it

A selected item offers **Plan it**, with **critical questions** or **autonomously** in its menu. It puts a text into the harness input and never presses Enter: into the open session in a session view, into a new session elsewhere. The text names the item by its path, not its content.

| seh | What is inserted |
|-----|------------------|
| Present | One line `/<prefix>planit` that asks for a new task from the item and then to close the item, plus the `Mode:` line. In a seh directory it names the chosen project, also for a shared item. |
| Not present | A plain English prompt: write the spec (`docs/features/<number>-<slug>.feature.md`, one per separate task), then close the item; implement nothing, commit and push nothing. It asks for your approval only in the interactive mode. |

To close an item the agent adds `- YYYY-MM-DD: moved to plan <key>` to its history section and moves the file to the `docs/archive/backlog/` beside its `docs/backlog/`; the app moves nothing. The agent says whether the move is committed; if not, commit it yourself. A plan kept only in the tracker has no file, so it is not listed: type the key the agent gave in search to open it.

A very long text (a long item path) may not start the skill in Claude Code; the app says so after inserting it.

A session started from an item is named `Plan <title>` (`Plan <project>/<title>` with several projects), and so is a session where the text is submitted, unless you named it. The item shows **Sessions: N** with its open sessions; a shared item shows them with every project.

### Projects without seh

seh is present when both `.seh/` and `harness.config.json` are in the project directory. In a linked git worktree without `.seh/`, the `.seh/` at the same place in the main checkout counts. Otherwise the tab says why in one line and the actions insert a plain English prompt instead of a skill command:

| Line | What is there |
|------|---------------|
| seh is set up here but not installed | a config, no `.seh/`, as after a fresh clone (`.seh/` is usually ignored by git). **Copy install command** copies `npx se-harness install`; run it in the project folder. The app runs nothing. |
| seh is installed but not set up | `.seh/`, no config. Run the setup skill (`/_setit`, with your prefix) in a harness. |
| No seh in this project | neither |

- Statuses come from the config. With no config, and for a step the config does not name, they are `todo`, `in progress`, `implemented`, `in review` and `done`.
- **Run it**, **Do it**, **Resume** and **Check it** follow the same status rules and modes, so a task in progress offers **Resume**, which inserts the prompt of **Run it**. The prompt names the spec, prompt and log files, the status names and the rows to add to the log; it lists the open changes of a changed task, and asks the agent not to commit or push. A task with a prompt or log but no spec file is [unready](#unready-tasks).
- A missing prompt file or design section disables nothing. An unfinished `depends` entry, an ended session and a starting session do.
- If a prompt cannot be inserted, **Copy prompt** in the message copies all of it.
- Nothing is read from a tracker. A task whose spec or status is kept there has no actions; its link works. **Insert prompt** is off for a prompt kept there.
- Without seh no task has its own checkout: two tasks in one checkout can overwrite each other's files. The app warns before **Run it**, **Do it** and **Resume** when another open session of an unfinished task works in the same checkout.

### Task actions

The table and the notes below are about projects where seh is present.

| Status | Actions |
|--------|---------|
| `todo` | **Run it**, **Do it** |
| `in progress`, with or without an open change | **Resume** |
| `implemented`, `in review` | **Check it** |
| `implemented`, `in review` with an open change | **Run it**, **Do it** (no **Check it**) |
| status kept in the tracker | **Run it** |
| [unready](#unready-tasks) | **Plan it** |
| `done`, archived | none |

- **Resume** runs the same skill as **Run it** (`runit`), which finds the stage to continue from. It is not the primary button, and a line under it says: "This task is in progress. Resume it only if nobody is working on it." In a project with seh the app does not check whether a session is working on the task. To run only the implementation stage of such a task, type the command yourself.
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

seh lets you change the spec of a built task (`spec change:` by the Architect, `ux change:` by the Designer in the log). The change is open until the Implementer logs `implemented` or the Reviewer logs a review report after it. A task that went back to `in progress` shows its open change too, when its log shows that it was built. While it is open:

- an `implemented` or `in review` task offers **Run it** and **Do it** instead of **Check it**, so the change is built before the task is checked; a task in progress keeps **Resume**;
- it is marked **changed** in the list and in the command palette;
- **Changes to build** lists the open changes under the actions, and **Show log** opens the log.

The log is read where it is kept: the task's log file, or the tracker once it is read. When it cannot be read (no consent, a failed read, **Stop reading from** the tracker, an unreadable file), the task keeps **Check it** and says that a change may be open.

#### Another seh version

The app mirrors the rules of seh 5.1.0. When `.seh/VERSION` of the project has a newer major version, or is missing or unreadable in an existing `.seh/`, the tab says so in one line. Nothing is disabled: seh checks its own rules when a command runs.

## Seh directory with several projects

seh can live in a directory of its own that serves one or more projects, listed in `seh.workspace.json` (the registry). A directory with a registry is such a **seh directory** when it has no `.git`, with or without `artifacts`, or when it is a git repository whose registry has the `artifacts` key or is not valid JSON. A git repository whose registry has no `artifacts` key is an ordinary directory, and the app looks further up.

A seh project is its registered directory, a task worktree of its repository, or its task directory. In a [project without git](#projects-without-git) every directory inside it belongs to it; with nested projects the nearest one counts. A repository below the seh directory that is not registered is an ordinary project, also inside a project without git. A registry that lists its own root as a project is refused, as seh refuses it.

| | With `artifacts` | Without it |
|---|---|---|
| Seh directory | a directory with the seh files, with or without git | a directory with the registry, usually with `.seh/` |
| Task directory (config and `docs/`) | `<artifacts.dir>/<name>` (`artifacts.dir` defaults to `projects`) | the project directory |
| Project directory | code only | code and task files |

The app reads these config files itself, later ones winning; it runs no project script for it:

- With `artifacts`: `harness.config.json` in the seh directory (shared), `harness.config.project.json` in the task directory, then the optional `harness.config.local.json` (seh directory) and `harness.config.project.local.json` (task directory).
- Without it: the project's `harness.config.json`, then the seh directory's `harness.config.local.json`.

The **base branch** of a project's repository comes from its composed config. A changed file counts from the next read.

**Git of the seh directory is left to seh and to you**, also with `agents.artifactsGit` off and while the registry cannot be read. The app reads, marks and dims nothing of that repository and commits and pushes nothing there. Commit the seh files yourself when seh does not.

### Projects without git

Neither the seh directory nor a project in it needs a git repository. A project directory in no repository, or only in the seh directory's own one, is a **project without git**. That is a normal state, not a problem.

- Its tasks work as those of any project, and every seh project select shows **no git repository** on it.
- Under the actions of an unfinished task the app says that the agent edits the directory directly. When another session works on a task of the same project, it warns that both can overwrite each other's files.
- While `agents.baseBranch` is set for it, seh refuses it, so **Run it**, **Do it**, **Resume** and **Check it** are off until you clear the value or run `git init` there.
- The app runs no git operation for it: nothing of a repository around it is shown, counted, marked or compared. Changes and Worktrees say that it has no git repository.
- A repository that appears or disappears there is seen at the next read, without a restart.

### Changes, Files, Worktrees and Terminal

These tabs work on the project directories; what git shows comes from a project's own repository:

- [Changes](changes.md#in-a-seh-directory), [Files](files.md#in-a-seh-directory), **Worktrees** and the palette's Worktrees group follow the chosen project, the same one as Tasks. With two or more projects each has the **seh project** select, and the palette heading reads **Worktrees · name**.
- Changes counts the uncommitted files of each project in the select.
- The [Terminal](terminal.md#worktrees-in-a-seh-directory) lists the worktrees of all projects.
- A project directory that cannot be used is named in Changes, Worktrees and Files with what to do about it.

### Tasks of a seh directory

The **Tasks** tab, **Browse tasks** and the palette's Tasks group show the tasks of one registered project, with that project's statuses and skill prefix. A project where seh is not present is listed too, with the default statuses for what its config does not name; nothing is read from a tracker for it. For the other projects see [Trackers in a seh directory](#trackers-in-a-seh-directory).

With two or more projects a **seh project** select stands above the search, and the palette heading reads **Tasks · name**.

- Each option shows a count of the project's most urgent tasks, under the project's own status name: tasks in `in review`; with none, in `implemented`; with none, in `in progress`; else no count. It goes by the status alone, because the logs of projects that are not chosen are not read: a task in `in review` or `implemented` with an open change is counted there although it waits to be built. A task with an unread status is not counted, and a project whose config or tasks cannot be read has no count.
- The choice belongs to the session, or to the workspace or project pane, and is kept after a restart. A new session starts with the project its directory lies in, else the project of the session on screen (in the same seh directory), else the project last chosen there, else the first in the registry. Changing it later changes no other session or pane.
- When the chosen project leaves the registry, the view falls back to the last chosen one, else the first, and says so.

With `artifacts`, an archived task whose status is not `done` is listed under its status, not under **Archived**, and a task with a worktree is marked **worktree** while its documents are read from the task directory. An empty or unreadable registry is said in the tab. A registered directory that is missing, lies inside another repository that is not the seh directory's, or has a `.git` that git cannot use is named above the list with what to do about it. A missing git program is said once.

**Actions.** **Run it**, **Do it**, **Resume** and **Check it** work as in an ordinary project, with these differences:

- A command names the project with the key, `/_runit app/001-login`, with that project's skill prefix.
- A new session of a task starts in the seh directory, whatever directory its workspace has. The workspaces offered are those whose directory belongs to the seh directory.
- seh commands work only in a session started in the seh directory. In another session the actions are off, and **Run in new session** starts one that does. Plain prompts need no particular directory.
- A project where seh is not present gets plain prompts that name the task as `<project>/<key>`, the files in the task directory and the code directory to work in. The notice says why, and its install command is for the seh directory.
- Such a directory stops seh, so in a project with seh it turns the actions off in every project. A project without seh is stopped only by its own missing directory.

**Dependencies.** A `depends` entry `<project>/<key>` is read in that project. With `artifacts`, `agents.baseBranch` set, all four `agents.git` operations on and seh present in both projects, a dependency that is done in the files while its local task branch holds commits the base branch lacks shows **Merge not checked**. It disables nothing: the app looks at local branches only and does not verify the merge.

#### Trackers in a seh directory

Each project has the tracker of its composed config: the shared one, the shared one with parts changed, another kind, or none (`"tracker": null`). The app reads it with the seh directory's script, run in the seh directory with `--project <name>`. What was read, and the tasks opened by key, belong to one project: the same key in two projects is two items.

- Consent is given per seh directory and tracker address (kind, address and user), **so one consent can cover several projects**. With more than one project registered, the banner and the **Tracker reading** menu name the covered ones. A project that gets a covered address later is covered without a new question.
- The question shows the host of the address (with the organisation for Azure DevOps) and nothing else of the URL.
- **Stop reading** applies to every project on that address. A changed, added or removed script in the seh directory's `.seh/scripts` makes every consent there ask again.
- A consent given before for a single project inside the seh directory does not count here.
- A dependency in another project is judged by that project's tracker. Without consent it is named as not checked, with the project to choose.
- **Insert prompt** for a prompt kept in the tracker inserts `Read the implementation prompt of web/ABC-1 (.seh/scripts/jira --project web get ABC-1)`. In a session whose harness works in another project's repository, or in a repository that is not registered, it is disabled with the reason that the prompt can be read only from the seh directory or from that project, because the script refuses the line there.

**Sessions.** A command or plain prompt links and names the session, typed by hand too: `Run app/001 Login`, with the project's name when the registry has more than one. A bare key counts when one project holds it; when several do, nothing is linked and a message says which form to use. A new session keeps the project its task belongs to, also one started by an agent. A session keeps the shown project until you change it: when it works on a task of another one, a notice says so, and **Show <project>** goes there.

## Where things live

- Config: `harness.config.json` (base branch, `agents.git`, models, tracker).
- Host rows and paths: `.seh/references/hosts.json`.
- Fanout procedure: `.seh/references/session-fanout.md`.
- Planner and starter: `.seh/scripts/fanout-plan`, `.seh/scripts/session-spawn`.

Back to the [guide index](index.md).
