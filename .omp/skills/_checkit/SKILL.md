---
name: _checkit
disable-model-invocation: true
description: One Reviewer round per named task, checked against its spec. An accepted review ends with the enabled git operations and status done. Use when the user wants finished work checked, reviewed, verified against the spec, or accepted, even without naming the skill; also when the user runs /_checkit.
---

# /_checkit

One Reviewer round per named task: review the code against the spec. Do not chain stages. Do not launch Architect. Do not merge the GitHub PR. An accepted review is the end of the feature: the Reviewer runs the enabled git operations (commit, push, PR) and sets `done`.

Prefer reporting ❌ and offering `/_doit`. Do not chain into Implementer unless this invocation is a review ❌ handoff the user **asked to fix here**. `/_runit` owns the fix-round loop.

Do not invent CLI commands.

With a run id in your context, R12 (orchestration) applies: name the tasks with `.seh/scripts/run-gate tasks`, pass the run id on, and register every `BLOCKED:` or `Q<n>` before the turn ends.

Stops (not questions) are one line:

```text
BLOCKED: <what stopped> — <what the user or another skill must do>
```

Shape: `.seh/references/BLOCKED.md`. X3 applies to helper refusals.

## Guard

Before any work, R8 applies (`.seh/references/orchestration.md`): the four checks in that order; the first failing check stops the run.

In a workspace root (`seh.workspace.json` here) select the project first and run the guard for it: R10 in `.seh/references/orchestration.md`.

Orchestration: follow `.seh/references/orchestration.md` (R1–R12, X1–X4). The rules below add to it.

## Mode

R1 and R2 apply. This skill launches the Reviewer only.

This skill does not update a task branch from base. Merging the base into a task branch is a tool the Reviewer uses only to resolve a conflict while auto-merging (`/_shipit`). A user who asks for it alone gets `BLOCKED: updating a branch from base is not a seh step — merge the base into <branch> yourself, or resolve the conflict in the PR`. This skill does not compose `git` or `gh`.

## Several keys

If the prompt has the line `Fan-out child: yes`, this session is a child: run the one key here and skip this section. Otherwise, two or more keys named, git and the `worktree` operation enabled (`agents.baseBranch` set), and sessions can start (`.seh/scripts/session-spawn detect` prints `spawn: sehd`, or `sessionSpawn` in `.seh/references/hosts.json` for this host is `start_session`): follow `.seh/references/session-fanout.md` with skill `checkit`, one child session per key. The parent runs `.seh/scripts/start-task <task> --existing` per key before spawning (a `BLOCKED:` key is not spawned); do not launch Reviewer here. Two or more keys with git or `worktree` disabled, on any host: run them one after another in this session in dependency order from `.seh/scripts/fanout-plan` (`mode: sequential`, `.seh/references/session-fanout.md` section 2), never in the order given. Two or more keys, git and `worktree` enabled, and `session-spawn detect` prints `spawn: host` with `sessionSpawn` `manual`, or `session-spawn start` refuses the first key (`BLOCKED:`; print the reason with the commands): print the commands per key, with the user's mode words (for example "don't ask me"), and stop. One key: continue below.

## Target branch

This skill starts no new target and never runs `start-target`: a review goes where the implementation went. A task's target is its log row `target: <branch>` (on a tracker: the entry whose note starts `target:`, or that row in an older entry), read where the log lives (a log only on the task branch: read it in the worktree after `start-task --existing`). A branch the user names (or a `Target branch:` line) is only compared; stop that task when it differs from the row, or when there is no row (a task under review is past `todo`):

```text
BLOCKED: <task> targets <logged> — rerun with that branch or without a branch
BLOCKED: <task> has work started without a target — rerun without a branch
```

With a target: add `--target <branch>` to the `start-task --existing` and `pr-state` calls once it is known, and pass `Target branch: <branch>` to the Reviewer. Without one, no `--target` and no line. Do not compose `git` or `gh` for it.

## Resolve the tasks

Need an existing spec + prompt, each in its store. Spec, prompt, log and status each live in one store (never mirror): files if `agents.tracker` is absent or the task is unbound; for a bound task (`tracker:` in its local spec, or basename = key) the Jira / ADO item (`agents.tracker.kind`) for each action ON in `agents.tracker.write`, the repo files (status: spec frontmatter, `agents.statuses`) for each action OFF. Read with `jira get` / `ado get <basename>` for a bound task (the key only when no local spec holds it), else the files. A key that a local spec holds in `tracker:` means that task: use its basename for files, `start-task` and the agents. The skill writes nothing to the tracker itself; the agents write, and move local content of a bound task at their first step (see the agent file). A `status:` line still in a bound task's local spec while `status` is ON has not moved yet: it is the task's status (compare with `agents.statuses`) until an agent moves it. **Files in a worktree:** when `.git/seh-worktrees/<task>` exists (its path is `$(git rev-parse --git-common-dir)/seh-worktrees/<task>`), `start-task` has moved the uncommitted task files out of the launch checkout into that worktree. Read them there. An empty `docs/prompt/` in the launch checkout is not "missing" in that case; check the worktree first, and treat the launch checkout only when no worktree exists. User named one or more basenames or issue keys → those tasks. Otherwise the task they clearly mean. If several match and they did not list them, one question in `interactive`; otherwise:

```text
BLOCKED: task is ambiguous — name the feature basename, Jira key, or ADO work item id
```

**Local task branch.** A key with no spec (neither in a task worktree nor in the launch checkout), git enabled, and spec or status kept in repo files (files tracker, or `spec` or `status` OFF): the work may exist only on a local branch (`push` or `pr` off). Run `.seh/scripts/pr-state <task>` before treating the spec as missing. A pull request into any base counts (`base:` names it). `state: open` or `merged` → `BLOCKED: <task> already has a pull request — <url>`. `local_branch: <name>` → with `worktree` on, run `.seh/scripts/start-task <task>` and, when it prints that `branch:`, read the task from its `worktree:`; otherwise (`worktree` off, or another branch) `BLOCKED: <task> has work on local branch <name> — check it out and rerun`. Neither → the spec is missing.

If spec or prompt is missing for a named task, stop **that** task and continue the others:

```text
BLOCKED: spec and prompt are missing — run /_planit or /_runit
```

A task whose spec has `ui: true`, and that has no **UX/UI decisions** section needs the Designer stage first. Stop **that task** (siblings continue):

```text
BLOCKED: <KEY> needs the Designer stage — run /_planit <KEY>
```

Do not launch the Designer from this skill.

## Status gate (before Reviewer)

Read the status where it lives (tracker for a bound task with `status` ON, compared to `agents.tracker.statuses`; else the spec's `status:`, worktree copy when a worktree exists, compared to `agents.statuses`). It must be `implemented` (tracker `codeReview`) or `in review` (`inReview`). Any other value stops that task: `BLOCKED: status <value> does not allow review — run /_doit <task>`. Do not launch Reviewer on a task that fails this gate.

## Explicit user request

R7 applies to the Reviewer's call. A requested worktree: the `start-task` call this session runs takes the flag.

## Launch Reviewer

This skill is the parent. Follow R4 for the live Reviewer file (`<agentsDir>/reviewer.md`). Launch it with the R3 lines only and do its job for it in no part (R11): no narrowed request, no Reviewer log row, `close-task`, `in review` or `done` from this session; a missing row or status means launch it again.

For each resolved task:

**Git disabled** (`agents.baseBranch` empty or `null` in the config): no session fan-out, no `start-task`, no `Worktree:` line. Run multiple keys one after another in this session, in the launch checkout, in dependency order (*Several keys*).

**`worktree` disabled** (`agents.git` present and `agents.git.worktree` not `true`): handle it as git disabled — no fan-out, no `start-task`, no `Worktree:` line, several keys one after another in the launch checkout in dependency order.

1. Run `.seh/scripts/start-task <task> --existing` from the launch checkout if a worktree is not already printed for it (git or `worktree` disabled: skip). Always pass `--existing`: review needs work that already exists, so no new branch is created; on `BLOCKED:` stop that task. Copy `worktree:`. Do not compose `git`.
2. Launch Reviewer with the R3 payload (task key, `Worktree: <abs>`, and `Target branch:` only when the task has a logged target), the user request (R7), and `User acceptance:` (X2) only when the user accepted this task's review or answered about one of its gates; the words go verbatim.

N>1: in parallel when the runtime allows; otherwise sequential worktrees. Interactive acceptance is **per task**; do not accept the whole list with one yes. A `Q<n>` or `BLOCKED:` on one task does not stop siblings.

One round per task in this invocation. Do not start a second Reviewer round for the same task here. Do not start Implementer after ❌ unless the user asked to fix those items in this same invocation; even then, prefer `/_doit` unless they were explicit. ⚠️ does not start a fix round.

With `artifacts` the Reviewer also calls `commit-artifacts`; this skill does not.

Do not merge. After a clean accepted review, the Reviewer may open a PR; this skill reports each URL (or what a disabled git operation leaves to the user) and stops.

## After Reviewer finishes

Read each status from its store (R6), then report each task key, ✅/⚠️/❌, each gate with its state (R13; a `human` gate still `open` is part of the acceptance question), status, `worktree:` (git and `worktree` enabled only), and any script `OK` / `UNCHANGED` / `BLOCKED:` lines.

Each ❌ from the Reviewer's *Close-out check* is listed on its own: the open item or claim it challenges and the Reviewer's evidence (for example "`open: e2e not run — environment` has no attempt" or "says X cannot run: `<command>` shows it is available"). Do not fold them into a count or drop the evidence.

- Open ❌ → offer `/_doit` (those items only, same list) or `/_runit` for a single task. Do not start them unless the user already asked to fix in this invocation.
- Clean review accepted → the Reviewer ran the enabled git operations and set `done` (git or `worktree` disabled: no commit or PR, only the change record and `done`). Report the PR URL when there is one; with an operation disabled, pass on what the Reviewer says is left to the user (uncommitted worktree path and branch, local commit, or pushed branch without PR). Nothing left for this skill; the user merges on GitHub, and that does not reopen the task.
- Update finished → report; do not review unless they also asked for review (they did not: this invocation was update only).
