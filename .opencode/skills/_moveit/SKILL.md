---
name: _moveit
disable-model-invocation: true
description: Moves a project's seh files (config, specs, logs, PRD, lessons) out of the project into a separate seh repo, or back into the project. Use when the user wants the project repository to hold only code, wants a project to be standalone again, wants seh files moved, or wants a started move finished, even without naming the skill; also when the user runs /_moveit. Not for moving code or other files.
---

# /_moveit

Move the seh files of a project into its artifacts dir in a separate seh repo, or from there back into the project. `.seh/scripts/move-artifacts` finds, copies, compares and removes the files. This skill asks, gets consent and handles what the script leaves to you.

Never copy or delete a moved file by hand. Never commit, push, `git rm` or `git clone`. Never show the content of a credentials file. No task and no agents. Reply in the user's language, in everyday words; keep commands and paths exact. One question at a time. A stop is one line:

```text
BLOCKED: <what stopped> — <what the user or another skill must do>
```

`/_setit` calls this skill; it also runs on its own: `/_moveit [<name>]`.

**Git of the seh repo is optional.** The root is a git repository when `git -C <root> rev-parse --show-toplevel` prints `<root>` itself; a repository around it does not count. Only then run or give a git command on `<root>` (`fetch`, `status`, `add`, `commit`, `push`, `pull`) or ask for the seh repo to be pulled, cloned or committed. Otherwise leave those out of every step, screen, end summary and team message, and say that the seh files in `<root>` are the only copies and have no history: on a move back, what is removed from there cannot be restored.

**A project without its own repo** is one where `git -C <dir> rev-parse --show-toplevel` does not print `<dir>`. Run and give no other git command on `<dir>` (`fetch`, `pull`, `switch`, `add`, `commit`, `push`), because it would act on the repository around it: leave those out of every step, screen, end summary and team message, and say that the files in `<dir>` are not in git.

In the commands below: `<root>` = the root of the existing or future seh repo (the current directory, with `.seh/`); `<dir>` = a project directory; `<art>` = its artifacts dir, `<artifacts.dir>/<name>` from `seh.workspace.json`, else `<the line in .seh/local/move/artifacts-dir, else projects>/<name>` (moving back with no registry and no such directory: ask). Quote paths that have spaces.

---

## 1. Where this runs

**Former seh repo**, checked first: `.seh/` here, no `seh.workspace.json`, and `git log -1 --format=%h -- '*/harness.config.project.json'` prints a commit (the last project has returned; the shared `harness.config.json` may still be here). It is the root, never a project.

**Inside a project**: no `seh.workspace.json` here, not a former seh repo, and here is a `harness.config.json` (one that holds more than `agents.artifactsGit`), or a git repository under a directory that has `.seh/`, or a directory the registry of a parent names. Print commands with the real paths, run none of them, and stop. In a linked git worktree, take the primary checkout as the project.

- A directory above the project's repository holds `.seh/`: open the assistant there and run `/_moveit`.
- Otherwise one block to paste, then one sentence: close this session, paste the block into a terminal, open the assistant in the new directory and run `/_setit`. Moving keeps the ignored files; a fresh clone would not.

  ```bash
  mkdir <parent>/app-seh &&
  mv <parent>/app <parent>/app-seh/app &&
  git -C <parent>/app-seh/app worktree repair .git/seh-worktrees/<task> &&
  cd <parent>/app-seh && npx github:meehow-halas/se-harness install
  ```

  The `repair` line only when `git worktree list` shows linked worktrees: name **every** one, by its path after the move (one outside the project keeps its path). Without the paths `repair` does not work. When `<parent>/app-seh` exists, propose another free name. When `.seh/PREFIX` is not `_`, add `--prefix '<its value>'` to `install`.

**Root without `seh.workspace.json`**, not called from setup: `BLOCKED: no seh workspace here — run /_setit`. Not so for a started move back, a **Returned project** or a former seh repo (§1): go on to section 2.

**Registry without `artifacts`** (files in the projects), not called from setup: this is the switch of the whole workspace. Run it as `.seh/skills/setit/SKILL.md` → **Switching to a separate seh repo** says.

## 2. Direction

Never ask which direction: it follows from the state. First match:

| State | Do |
|-------|----|
| `.seh/local/move/<name>.json` exists | resume that move, in its recorded direction (`to`), with its `project` as `<dir>`; `to: project` → **Moving a project back**, with `clone: true` → **Returned project** |
| `plan` (step 4) prints `next: join` or `next: pull` | **Clone of a finished move** |
| not registered (or no registry), `<art>` has neither `harness.config.project.json` nor `harness.config.json` (that one is a move in, below), and `git -C <root> log -1 --format=%h -- <art>/harness.config.project.json` prints a commit (also with nothing left in `<art>`) | **Returned project**. Never a move to the seh repo, unless setup's **Add a project** calls or the user asks for that in words. In a former seh repo not even then: say that moving a project in again needs a new seh repo in another directory, and stop |
| registered in a separate seh repo, and `<dir>` has no `.seh/` | **Moving a project back** |
| not registered, with `harness.config.json` in `<dir>` or in `<art>`; or registered, and `<dir>` still holds `.seh/` | a move to the seh repo |

**A move to the seh repo of a project the registry does not list**, new or resumed: it ends only when setup has registered it. Called from setup: go to step 3; after the move setup registers it (**Add a project**, from the registry on). Not called from setup: run it as **Add a project** of `/_setit` (`.seh/skills/setit/SKILL.md`), which continues this move and registers the project; without a registry, `BLOCKED: no seh workspace yet — run /_setit`.

Without a name: one started move → resume it; several or none → ask which project, and name the unregistered directories under `projects/` that hold leftovers of a returned project. No record and the directory of `<name>` is not obvious: ask for it. A project left out earlier has `.seh/local/move/<name>.excluded`: delete that file when its move is resumed. To abandon a started move, list its copies and its record under `.seh/local/move/` for the user to delete; delete nothing.

## 3. Consent to move

One question: what will happen, in one sentence that names the direction and the projects; and a reminder that the team has closed and pushed its tasks and that other seh sessions in those projects are closed. A yes already given in `/_setit` (the start screen too) counts: do not ask again.

## 4. Plan, every project before the first copy

`git fetch` in `<root>` when it is a git repository with `origin`; behind its upstream → stop and say to pull the seh repo first. Then per project `git -C <dir> fetch` (with `origin`) and

```text
.seh/scripts/move-artifacts plan <dir> <art>
```

Its `next:` says where to go on: `copy` → step 5, `clean` → steps 6–8, `uninstall` or `setup` → nothing left to copy or remove but what step 8 still lists, `join` / `pull` → **Clone of a finished move**. Start here after every interruption; a consent given in this session is not asked again, a new session asks the consent to remove again: also on `uninstall` or `setup`, while the `AGENTS.md` seh part or `<dir>/.seh/` is still there, show the screen of step 7 with only those lines and ask before step 8.

**`unknown:` task**: check it in the tracker (the root's `.seh/scripts/jira` or `ado`, run in `<dir>`, without `--project`) or ask the user, giving the reason (also no access to `gh`). Each confirmed one goes to `copy` as `--closed <task>`.

**Obstacles** (`BLOCKED:` lines): show those of all projects together, each with the command that fixes it.

- Switching an existing workspace: an obstacle in any project stops everything.
- Adding new projects, only some with obstacles: one question, move the others now or stop. A project not moved now is left out as in step 7. All with obstacles: stop, no question.

## 5. Copy, without another question

First the root ignore lines of every project being moved and of every one left out, so that `git add -A` here cannot take its code (`/_setit` → **Set up**: the tracked check, then the lines). Then per project:

```text
.seh/scripts/move-artifacts copy <dir> <art> [--closed <task>]...
```

One progress line each, as after `clean`: `app: copied 41, next: removal`.

## 6. Local keys

`<dir>/harness.config.local.json` (`config-local:`): put its keys into `<root>/harness.config.local.json`, or into `<art>/harness.config.project.local.json`; models go only to the root file. A value the root file or another project has differently goes to the project file; different models: one question. Make sure the root `.gitignore` has both names. Keep the source file until the consent.

## 7. One screen before removal

Run `plan` again. A `changed:` file: repeat `copy` without asking, then build the screen. Per project; leave out empty and non-applicable lines:

```text
app → projects/app
  copied and checked: 41 files (specs 12, logs 12, prompts 12, lessons 4, config)
  PRD: docs/prd.md → projects/app/docs/prd.md (can stay in app)
  remove from app: those 41 and the PRD, generated 61, earlier seh version 0
  stays: CHANGELOG.md, 3 unsure: <paths with the reason>
  only in the seh repo, no history in the project's git: 2 files (their only copy)
  credentials: moved, ignored in both repos (a commit does not save them)
  links to code that will stop working: 3
  .seh/ and hooks removed by: npx github:meehow-halas/se-harness#v<app/.seh/VERSION> uninstall
  AGENTS.md: <diff>
Commit the copies before removing: git -C <root> add projects/app && git -C <root> commit -m "…"
```

The count never includes the PRD. With files only in the seh repo, put the commit line right under their number. The full list on request. The commit is advice: the user may commit first and answer later. A root that is not a git repository: leave out the commit line and say that the copies are the only ones and have no history.

- **Lines from `plan`:** `uncommitted:` = only in the seh repo; `generated-old:` = earlier seh version; `stale:` = a source file that left after the copy: show it and advise removing the old copy (an archived task would look open there); remove it only on an explicit answer.
- **`AGENTS.md` / `CLAUDE.md`:** the diff takes out only the seh part (compare with `.seh/references/AGENTS.md` and `AGENTS.project.md`). A `CLAUDE.md` symlink to `AGENTS.md` is one file. Nothing would remain → propose deleting both.
- **Uninstall command:** only when `<dir>/.seh/` exists. Where seh was installed from is not recorded: the user may give another source in the reply.

**One question for all projects**: remove, change something (keep the PRD; keep the earlier-version files; the command; the diff), or stop. When adding new projects, and more than one, the reply may also leave some out: write `.seh/local/move/<name>.excluded`, keep its files, copies and ignore lines, do not register it, and say `/_moveit <name>` takes it up later. Switching an existing workspace has no such option, and say why: `artifacts` covers the whole registry.

No consent: the copies stay, the registry is unchanged, and `/_moveit` resumes from here.

## 8. After the yes, per project, in this order

1. Delete `<dir>/harness.config.local.json` once its keys are placed.
2. `.seh/scripts/move-artifacts clean <dir> <art> [--keep-prd] [--with-old]`: `--keep-prd` when the PRD stays, `--with-old` unless the user keeps those files.
3. Write the accepted `AGENTS.md` / `CLAUDE.md`. Do this also on a resume where `plan` has nothing left to remove but the file still holds the seh part.
4. `<dir>/.seh/` exists: run the uninstall command of the screen in `<dir>`. It fails: show its output and the command to run by hand, and stop. `<dir>/.seh/` still there after it (`unsure: .seh/…`): list what is in it; the user removes it, else the workspace stays blocked.

## Clone of a finished move

The team already moved the project; this clone has leftovers.

- `next: pull`: give `git -C <dir> pull` and stop. First `git fetch` in `<root>`: when the seh repo is the one behind, say to pull it first (the team may just have returned the project).
- `next: join`: one sentence that the team already moved the project, the list of leftovers, one consent. Then `copy`, step 6, delete the local file, `clean`. No commit commands. List every `unsure:` line. Files outside `.seh/` stay. The user removes the `.seh/…` ones (or runs `seh uninstall` in `<dir>`), else the workspace stays blocked.

## Moving a project back

From the seh repo into the project: its own `.seh/`, config and files; it leaves the workspace and the other projects keep working. `<art>` is the source and `<dir>` the destination, in that order in every command, with `--to project`. Sections 3–8 above are for the other direction; what holds here:

**Consent to move.** The project was not named: ask which one first. Then one question: what will happen, in one sentence; that nothing is removed before a second yes; and the reminder of step 3.

**A project without its own repo** returns as it is only when it is the last project of the registry and no repository is around `<dir>` (the root's counts too). Otherwise `plan` is `BLOCKED:`: the user runs `git init` in `<dir>` (never run it yourself) and the move goes on, or the project stays in the workspace.

**Plan.** `git fetch` in `<root>` (a git repository) and in `<dir>` (each with `origin`), then

```text
.seh/scripts/move-artifacts plan <art> <dir> --to project
```

Obstacles and `unknown:` tasks as in step 4. Uncommitted files in the seh repo: give `git -C <root> add <art> && git -C <root> commit -m "…"`; after the removal git is the only way back. `next:` says where to go on: `copy` → **Copy**; `clean` → **One screen**; `registry` → **After the yes** from step 4; `finish` → first whatever of step 4 is still missing (`.ignore` line, root rules, `## Workspace` row), then step 5; `install` → step 6; `setup` → **End of a move back**. A consent given in this session is not asked again; a new session asks the consent to remove again while `next:` is `clean` or `registry` (only the lines still to happen).

**Copy**, without another question: `.seh/scripts/move-artifacts copy <art> <dir> --to project [--closed <task>]...`. It also puts the two local file names into the project's `.gitignore`, and writes the config composed from the team's two files. The user's values come later, with `finish`.

**One screen before removal.** Run `plan` again (`changed:` → `copy` again; `stale:` as in step 7). Leave out empty lines:

```text
app ← projects/app
  copied and checked: 41 files (specs 12, logs 12, prompts 12, lessons 4, config)
  remove from the seh repo: those files and projects/app/AGENTS.md
  stays in the seh repo: CHANGELOG.md (app has its own), 2 unsure: <paths with the reason>
  credentials: moved, ignored in app (a commit does not save them)
  files that name projects/app/ (not changed): 1: <paths>
  links that will stop working: 3
  app leaves seh.workspace.json and the rules in the root
  then installed in app: npx github:meehow-halas/se-harness#v<root .seh/VERSION> install --prefix '<root .seh/PREFIX>'
  AGENTS.md of app: <diff>
```

- `mentions:` = the files that name the path. The user may give another install source in the reply.
- **`AGENTS.md`:** the project's own file (with `CLAUDE.md`), then `<art>/AGENTS.md`, merged as `.seh/skills/setit/SKILL.md` → **First run** step 5 says, **without** the `## seh workspace project` section: it is not true any more. `CLAUDE.md` follows that step too.
- The last project of the registry: add that `seh.workspace.json` is removed.

One question: remove (which takes the project out of the workspace), change something (the command, the diff), or stop. No consent: the copies stay, the project keeps working in the seh repo, `/_moveit` resumes from here.

**After the yes**, in this order:

1. Write the accepted `AGENTS.md` / `CLAUDE.md` in `<dir>`.
2. Delete `<art>/AGENTS.md`.
3. `.seh/scripts/move-artifacts clean <art> <dir> --to project`.
4. **Remove a project** of setup, without its question: drop `<name>` from `seh.workspace.json`, delete its `!/<dir>/` line in `.ignore`, run **Root generation** (its rules, pointer rules and lessons go away) and remove its row from the `## Workspace` table of the root `AGENTS.md`. **Keep** the `/<dir>/` line in the root `.gitignore`: without it `git add -A` would add the project to the seh repo. The last project: delete `seh.workspace.json` instead (an empty registry blocks), and delete the pointer rules, the `seh-*`, `lesson-*` and `mirror-*` rule files and the seh rules section and `## Workspace` section of the root `AGENTS.md`.
5. `.seh/scripts/move-artifacts finish <art> <dir> --to project`: writes the user's `harness.config.local.json` into the project. Only now: in the workspace that file would block the project.
6. In `<dir>`, run the install command of the screen (on a resume without a screen: show it first). It fails: show its output and the command to run by hand, and stop. Never before step 4: `.seh/` in a registered project blocks the whole workspace.

### End of a move back

Say:

- the user opens `<dir>` and runs `/_setit` there, then commits;
- the source commit (`source:`), the `unsure:` files and those left in the seh repo;
- the seh repo, when the root is a git repository: `git -C <root> add -A && git -C <root> commit -m "…"`, then push;
- the project, two variants, without asking: a branch and PR (`git -C <dir> switch -c <branch>`, `git -C <dir> add -A`, commit, push, PR) or a commit on the base. `add -A`, not `-u`: the files are new; check `git -C <dir> status` first and leave out what is not seh's. Switching back to the base before the merge blocks nothing, but the project has no seh files there yet;
- a message for the team, to send after the merge: pull the seh repo **first**, then the project (the other way round `.seh/` in the project blocks the whole workspace); then run `/_moveit <name>` in the root of the seh repo and `/_setit` in the project;
- the `/<dir>/` line in the seh repo's `.gitignore` may be removed once everyone has moved the project directory out;
- after the last project: the seh repo stays as history (a root without git has none). `seh uninstall` there, the root `harness.config.json`, the local file and `projects/` can be removed by hand; do not run setup there.

## Returned project

The project has left the seh repo: the team returned it and this clone may have ignored files left, or this return stopped before its end. `git fetch` in `<root>` and `<dir>`; the seh repo behind → say to pull it first. Then `plan <art> <dir> --to project`.

- `next: pull`: give `git -C <dir> pull` and stop.
- `next: install`: step 6 of **After the yes**, then **End of a move back**.
- `next: setup`: it is standalone already. `git -C <dir> status --porcelain` or `git -C <root> status --porcelain -- <art>` still shows this return → give **End of a move back** (this clone made it); else say to run `/_setit` in `<dir>` when that is not done, and stop.
- `next: join`: one sentence that the team already returned the project, the list of local files (`credentials:`, `local:`), one consent. Then `copy`, `clean`, `finish`, all with `--to project`. No change of the registry, no `seh install`, no commit commands. A `conflict:` → show it; the user keeps one version.

## End

Of a move to the seh repo. After `/_setit` has finished its part, say:

- the source commit (`source:`), the `unsure:` files and those left in the project;
- the commit commands, the seh repo first when the root is a git repository (it holds the only copies): `git -C <root> add -A && git -C <root> commit -m "…"` (exclude a directory that is neither registered nor ignored: `add -A -- . ':!<dir>'`);
- per project, two variants, without asking. A branch and PR: `git -C <dir> switch -c <branch>`, `git -C <dir> add -u`, commit, push, PR. Or, when the team works so, a commit on the base: `git -C <dir> add -u`, commit, push. With the branch, warn: until the PR is merged, do not switch the project checkout back to the base or an older branch, or `.seh/` returns and blocks the whole workspace; start new tasks after the merge. After it: `git fetch origin <base>:<base> && git switch <base>`;
- a message for the team, to send after that merge: clone the seh repo (later: pull it), pull the project, put it in the directory the registry names, run `/_moveit <name>` in the root, then `/_setit`; if it asks about moving the project back instead, there is nothing to finish: answer no. A branch from before the move brings `.seh/` back and blocks the workspace: take the base branch's changes into it first;
- the three seh lines in the project's `.gitignore` may be removed once everyone has joined.
