---
name: _doit
disable-model-invocation: true
description: Run the Implementer (Consultant loop inside) for one or more existing specs. Use when the user wants already-specified work built, coded or fixed, even without naming the skill; also when the user runs /_doit. Same skill for features and bugs.
---

# /_doit

Implementation only. Launch the Implementer for an existing spec + prompt. Same skill for `type: feature` and `type: bug`. One task or a list. This session applies the Implementer procedure inline and launches Consultant after each phase. Do not spec. Do not launch Architect or Reviewer. There is no user-facing Consultant skill.

Do not invent CLI commands. Do not merge a PR. Do not edit `CHANGELOG.md`.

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

R1 and R2 apply. Pass that mode to the Implementer.

## Several keys

If the prompt has the line `Fan-out child: yes`, this session is a child: run the one key here and skip this section. Otherwise, two or more keys named, git and the `worktree` operation enabled (`agents.baseBranch` set), and sessions can start (`.seh/scripts/session-spawn detect` prints `spawn: sehd`, or `sessionSpawn` in `.seh/references/hosts.json` for this host is `start_session`): follow `.seh/references/session-fanout.md` with skill `doit`, one child session per key. The parent runs `.seh/scripts/start-task` per key before spawning (with a target: `start-target` first, then `--target <branch>`, and the child prompt gets `Target branch: <branch>`; see *Target branch*), then the **Prompt check** in that file before each spawn (only the allowed lines; no shared folder, notes file, or extra instruction). Do not launch Implementer here. Two or more keys with git or `worktree` disabled, on any host: run them one after another in this session in dependency order from `.seh/scripts/fanout-plan` (`mode: sequential`, `.seh/references/session-fanout.md` section 2), never in the order given. Two or more keys, git and `worktree` enabled, and `session-spawn detect` prints `spawn: host` with `sessionSpawn` `manual`, or `session-spawn start` refuses the first key (`BLOCKED:`; print the reason with the commands): print the `start-task` and `/_doit <KEY>` commands per key, with the user's mode words (for example "don't ask me"), and stop (with a target: run `start-target` yourself, put `--target <branch>` on each `start-task` command and the line `Target branch: <branch>` below each skill command). One key: continue below.

## Target branch

Optional: the run works against a **target branch** instead of `agents.baseBranch` — task branches start from it and task PRs go into it. Only on request. With no launch target and no logged one: no `start-target`, no `--target`, no `Target branch:` line; only **PR into another branch** (below) still applies, where `pr-state` is run.

- **Launch target:** the line `Target branch: <branch>`, or the user asking, in any language, for a dedicated branch. A name they give is used as is. No name: generate `feature/<slug>`, a short kebab-case slug from the run goal or task titles (for example `feature/payment-refunds`); while `.seh/scripts/start-target <name> --check` prints `exists: yes`, try the next of `<name>-2`, `-3`. Tell the user the name before `start-target` runs.
- **Logged target:** the task log row `target: <branch>` (on a tracker: the entry whose note starts `target:`, or that row in an older entry), read where the log lives. A task's target is the launch target, else the logged one.
- **Stops**, per task, before `start-target`: launch and logged differ; or a launch target, no row, and status past `todo`:

```text
BLOCKED: <task> targets <logged> — rerun with that branch or without a branch
BLOCKED: <task> has work started without a target — rerun without a branch
```

- Git or `worktree` disabled: no target is used; say so in one line and skip the rest.
- **Create:** run `.seh/scripts/start-target <branch>` once per branch, before the first `start-task` or child session. A prompt with `Fan-out child: yes` never runs it.
- **With a target:** add `--target <branch>` to every `start-task` and `pr-state` call for that task, and pass `Target branch: <branch>` to the Implementer. Do not compose `git` or `gh` for it, and never open or merge a PR from the target into `agents.baseBranch`.

Before `start-task` of a task with a target, run `.seh/scripts/pr-state <task> --target <branch>` and apply (that task only):

**PR into another branch.** The run's branch is the target, else `agents.baseBranch`. A `pr-state` answer `open` or `merged` whose `base:` is not the run's branch (unless `merged` with `in_target: yes`) is existing work elsewhere: `BLOCKED: <task> has a PR into <base>, not into <run's branch> — rerun naming <base>, or bring the code into <run's branch> yourself`. This stop comes before the other `pr-state` stops.

## Resolve the tasks

Need an existing spec **and** prompt, each in its store. Spec, prompt, log and status each live in one store (never mirror): files if `agents.tracker` is absent or the task is unbound; for a bound task (`tracker:` in its local spec, or basename = key) the Jira / ADO item (`agents.tracker.kind`) for each action ON in `agents.tracker.write`, the repo files (status: spec frontmatter, `agents.statuses`) for each action OFF. Read with `jira get` / `ado get <basename>` for a bound task (the key only when no local spec holds it), else the files. A key that a local spec holds in `tracker:` means that task: use its basename for files, `start-task` and the agents. The skill writes nothing to the tracker itself; the agents write, and move local content of a bound task at their first step (see the agent file). A `status:` line still in a bound task's local spec while `status` is ON has not moved yet: it is the task's status (compare with `agents.statuses`) until an agent moves it. **Files in a worktree:** when `.git/seh-worktrees/<task>` exists, `start-task` has moved the uncommitted task files into that worktree. Read them there, not from the launch checkout (an empty `docs/prompt/` there is expected in that case).

**Local task branch.** A key with no spec (neither in a task worktree nor in the launch checkout), git enabled, and spec or status kept in repo files (files tracker, or `spec` or `status` OFF): the work may exist only on a local branch (`push` or `pr` off). Run `.seh/scripts/pr-state <task>` (with a launch target add `--target <branch>`) before treating the spec as missing. A pull request into any base counts; apply **PR into another branch** (*Target branch*) first. `state: open` or `merged` → `BLOCKED: <task> already has a pull request — <url>`. `local_branch: <name>` → with `worktree` on, run `.seh/scripts/start-task <task>` (with a target `--target <branch>`) and, when it prints that `branch:`, read the task from its `worktree:`; otherwise (`worktree` off, or another branch) `BLOCKED: <task> has work on local branch <name> — check it out and rerun`. Neither → the spec is missing.

- User named one or more basenames or issue keys → those tasks, in that order.
- Otherwise pick the task they clearly mean. If several match and they did not list them, one question in `interactive`; otherwise:

```text
BLOCKED: task is ambiguous — name the feature basename, Jira key, or ADO work item id
```

For **each** named task independently:

If spec or prompt is missing:

```text
BLOCKED: spec and prompt are missing — run /_planit or /_runit
```

Read status where it lives. Compare to `agents.tracker.statuses` (bound task with `status` ON) or `agents.statuses` (otherwise). **Change round.** The status is the configured `implemented` or `in review` string and the log has an **open change**: its newest `spec change:` row (Architect) or `ux change:` row (Designer) is later than the newest `implementer` / `implemented` entry and than the newest Reviewer report. This is not a re-implementation: continue, and the Implementer builds only that change (**Change round** in the Implementer file).

Status is `done`, or `implemented` / `in review` with no open change:

```text
BLOCKED: task is already implemented, in review, or done — use /_checkit for review or update, /_planit <task> to report a correction; do not re-implement
```

A basename/key in `depends` that does not pass the **`depends` gate** in the Implementer file is a stop **for that task** (Implementer also enforces this). Do not work around it. Continue the other named tasks.

A task whose spec has `ui: true`, and that has no **UX/UI decisions** section needs the Designer stage first. Stop **that task** (siblings continue):

```text
BLOCKED: <KEY> needs the Designer stage — run /_planit <KEY>
```

Do not launch the Designer from this skill.

## Explicit user request

R7 applies to the Implementer's call. A requested worktree: the `start-task` call this session runs takes the flag.

## Launch Implementer

Follow R4: the live Implementer file (`<agentsDir>/implementer.md`) runs **inline in this session**, not as a subagent, because subagents cannot launch Consultant. Launch Consultant from this session as a subagent after each phase; do not expose Consultant as a skill.

For each task that passed resolve:

**Git disabled** (`agents.baseBranch` empty or `null` in the config): no session fan-out, no `start-task`, no `Worktree:` line. Run multiple keys one after another in this session, in the launch checkout, in dependency order (*Several keys*).

**`worktree` disabled** (`agents.git` present and `agents.git.worktree` not `true`): handle it as git disabled — no fan-out, no `start-task`, no `Worktree:` line, several keys one after another in the launch checkout in dependency order.

1. Run `.seh/scripts/start-task <task>` from the launch checkout (with a target: `start-target` first, then `--target <branch>`). Copy its `worktree:` path (git or `worktree` disabled: skip). Do not compose `git`. Then check the status where it lives (spec in that worktree, or `get`): it must be `in progress` after the Implementer's start step and `implemented` when the Implementer reports done (a `null` tracker map leaves it unchanged; that is not a stop). Otherwise stop that task: `BLOCKED: status <value> after implementation — the Implementer did not finish the status steps for <task>`.
2. Apply the Implementer procedure in this session with the R3 payload: task key (basename or issue key), `Worktree: <abs>`, and `Target branch:` only with a target (*Target branch*), plus the user request (R7).
   - If this is a Reviewer ❌ handoff the user asked to fix **in this invocation**: the ❌ items only (Consultant again only on phases those fixes belong to)

N>1 in this session (no fan-out): run the tasks one after another in dependency order, one worktree per task. Parallel runs come only from session fan-out (`.seh/references/session-fanout.md`), where each key gets its own session.

R5 applies per task: a `BLOCKED:` or `Q<n>` from the Implementer stops that task; report it and continue with the next one.

**No stop between phases.** This session runs the Implementer inline, so it does not end the turn or report between phases, or between the last phase and the **Close-out**. Only a `BLOCKED:` line or a `Q<n>` question (R5) ends a task early. "Better not in one go", context size, "needs reading more files" or the number of phases left are not stops.

When all phases have `continue`, the Implementer runs its **Close-out**, appends its log row, then sets status `implemented` with `.seh/scripts/set-status`. With `artifacts` it then saves the seh files with `commit-artifacts` (its Workflow step 4); the skill does not call it again. Do not set `in review` or `done`. Do not start Reviewer.

## After Implementer finishes

Report per task:

- the task key, its `worktree:` (git and `worktree` enabled only), and the status read from its store after the run: `implemented`, or unchanged with a `null` tracker map (or that task’s `BLOCKED:` / `Q<n>`);
- Consultant verdict per phase;
- **Gates**: each gate with its id, kind and state (`.seh/scripts/gate list <task>`; `.seh/references/orchestration.md` R13, **Reports**);
- **Open items**: each open item from the Implementer's **Close-out** with its category (`decision Q<n>`, `environment`, `deferred`, `pre-existing`) and its evidence, as the Implementer logged it (`open:` items). None → say "none". A failure proven on the base is one of these items: show its failing tests. An item without a category or evidence is shown as it is, marked "no category" or "no evidence": the Reviewer turns it into ❌;
- **Handed off**: work left to another role on purpose (the change record to the Reviewer). Not an open item;
- the Implementer's `/_learnthelesson` offer for a new verification method, when it made one.

Offer `/_checkit` (one Reviewer round, same list) or `/_runit` for a single leftover. Do **not** start review.
