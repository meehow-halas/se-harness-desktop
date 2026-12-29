---
name: _shipit
disable-model-invocation: true
description: Run many specced tasks in parallel, one session per task, each /_runit with auto-merge; a dependent task starts after its dependency is merged. Use when the user wants several or all specced tasks implemented and merged at once, even without naming the skill; also when the user runs /_shipit.
---

# /_shipit

Fan-out run for **specced** tasks. For each task the parent starts one session that runs `/_runit <KEY>` with auto-merge into `agents.baseBranch`, or into a **target branch** when the user asks for one (*Target branch*). A task that `depends` on another starts only after that one is **merged**. The parent plans, starts sessions, waits, and reports. It never specs, never implements, never reviews, and never merges (the child's Reviewer merges through `merge-pr`).

Missing spec or prompt: `shipit` never runs Architect. Use `/_planit <KEY>`. A specced task with `ui: true`, the Designer enabled, and no **UX/UI decisions** section is not blocked here: its `/_runit` child starts at the first missing stage, the Designer (the parent never runs it).

Orchestration: follow `.seh/references/orchestration.md` (R1–R10, X1–X4). The rules below add to it. Do not invent CLI commands.

Stops (not questions) are one line:

```text
BLOCKED: <what stopped> — <what the user or another skill must do>
```

Shape: `.seh/references/BLOCKED.md`. X3 applies to helper refusals.

## Guard

Before any work, R8 applies (`.seh/references/orchestration.md`): the four checks in that order; the first failing check stops the run.

Git disabled (`agents.baseBranch` empty or `null`): there are no PRs to merge.

```text
BLOCKED: /_shipit needs git — set agents.baseBranch with /_setit
```

Any git operation disabled (`agents.git` present and one of `worktree`, `commit`, `push`, `pr` not `true`; missing `agents.git` = all enabled):

```text
BLOCKED: /_shipit needs worktree, commit, push and pr enabled — change them in /_setit
```

The git of the seh repo (`agents.artifactsGit`) is not required. When it is off (`baseBranch` empty), or its `commit` or `push` is off (the root `harness.config.local.json` over the root `harness.config.json`; a missing key is on; `commit` off stops `push` too), the end report names which.

An explicit user request does not satisfy this requirement. A disabled tracker action or git operation is off automatically only: a child does it on the user's explicit request made in that child's session (agent files, `--user-request`). The parent never adds `--user-request` and adds no line to the child prompt for it.

## Workspace

Only in a workspace root (R10). Keys are `<project>/<key>` and may span projects; the rules below hold per project, with that project's config, and scripts take `--project <name>` (`fanout-plan` takes qualified keys instead). Differences:

- **Guard:** select the keys first. Every project with a key in the run must pass the guard, be a git repository of its own and have git with all four operations; the `BLOCKED:` line names the project. A project without a key needs neither.
- **Key selection** without keys: every `todo` task with spec and prompt of **all** projects. A project whose tracker has `status` ON needs keys: `BLOCKED: /_shipit needs keys for project <name> — name the keys`.
- **`depends`:** cross-project edges are `--depends p1/K1:p2/K2`. A dependency outside the invocation is judged in its own project: **Resolve** as written, with that `--project`; with a target, `--target` only when that project has a key in the run. When that project has git or the `pr` operation off, there is no pull request to read: judge it with `.seh/scripts/dep-state <project>/<key>` without `--target` (`satisfied: yes`).
- **Target branch:** the same name in every project with a key (a generated one must be free in all of them, section 7); `start-target` once per such project, before any session. A final pull request, when asked, is one per such project.
- **Go-ahead:** show each project's base branch. Record base and target commits per project (`git -C <dir> rev-parse origin/<base>`).
- **Run report:** one in `docs/run-reports/` of **each** project with a key, covering its tasks and naming the cross-project edges; commits and branches in it are that project's. The end report lists every report path.
- Children start in the root with the qualified key (`.seh/references/session-fanout.md`, section 7).

## Mode

R1 and R2 apply, as for `/_runit`. The same `Mode:` goes to every child. In any mode the merge happens after acceptance (interactive: after the user accepts in that child's session; `critical` / `autonomous`: a clean Reviewer run is acceptance).

## Target branch

Only on request: without one, every task PR goes into `agents.baseBranch`, no call gets `--target`, and there is no sixth child line. The **run's branch** is the target, else `agents.baseBranch`.

- The target comes from the launch only: the line `Target branch: <branch>`, or the user asking, in any language, for a dedicated branch. A name they give is used as is. No name: generate `feature/<slug>`, a short kebab-case slug from the run goal or task titles (for example `feature/payment-refunds`); while `.seh/scripts/start-target <name> --check` prints `exists: yes`, try the next of `<name>-2`, `-3`.
- Note whether the user also asked, at launch, for a pull request from the target into `agents.baseBranch` at the end. Without that request, none is opened. This run never merges it; the target is never refreshed from the base.
- Do not compose `git` or `gh` for the target. Children never run `start-target`.

## Key selection

- `/_shipit K1 K2 …`: those keys (one key is allowed; it still runs as a child session).
- No keys: every task that has spec **and** prompt and status `todo`, found in local spec frontmatter:
  - files tracker (`agents.tracker` absent), or Jira / ADO with `status` OFF (`agents.tracker.write.status` not `true`): scan `docs/features/`; status is the spec's `status:` (the configured `agents.statuses` `todo` string). The prompt is checked in its store (`docs/prompt/`, or `get` for a bound task with `prompt` ON);
  - Jira or ADO with `status` ON: there is no search verb, so stop:

```text
BLOCKED: /_shipit needs keys with a Jira/ADO tracker — name the keys
```

No tasks found: `BLOCKED: no todo tasks with spec and prompt — run /_planit first`.

## Resolve (parent, once)

Per key, each part from its store, as `/_runit` resolves one key (spec, prompt, status, `depends`). Check PR state with `.seh/scripts/pr-state <KEY>`, with a target `.seh/scripts/pr-state <KEY> --target <branch>` (`state: merged|open|none`, `base:`, `merged_at:`, `merge_commit:`, `url:`, `in_target:`).

**Finished** means `state: merged` with `base:` equal to the run's branch, or, with a target, `base:` equal to `agents.baseBranch` and `in_target: yes`. Any other `open` or `merged` answer whose `base:` is not the run's branch is a PR elsewhere: that key is not started and its dependents are `blocked`: `BLOCKED: <KEY> has a PR into <base>, not into <run's branch> — rerun naming <base>, or bring the code into <run's branch> yourself`.

- `pr-state` first. Finished: pass in `--done`, no session, no spec check (after `return-to-base` the spec may exist only on the base or target branch, not in the launch checkout). Counts as "skipped (already merged)".
- No spec or prompt (in its store; repo files: worktree copy when a seh worktree exists for the task, else the launch checkout): `BLOCKED: run /_planit <KEY> first`. That key is not started; dependents are `blocked`.
- Target in the log (row `target: <branch>` (on a tracker: the entry whose note starts `target:`, or that row in an older entry), read where the log lives). With a launch target: another logged branch is `BLOCKED: <KEY> targets <logged> — rerun with that branch or without a branch`; no row and status past `todo` is `BLOCKED: <KEY> has work started without a target — rerun without a branch`. With no launch target, a key that has a row is `BLOCKED: <KEY> targets <logged> — rerun /_shipit naming that branch`. Such a key is not started.
- Status `done` and `pr-state` is `open`: `BLOCKED: <KEY> is done but its PR is not merged — merge it, then rerun /_shipit`. Not started; dependents wait.
- Status `in progress` / `implemented` / `in review`: started before. On the desktop host check `list_sessions`; with sehd (`.seh/scripts/session-spawn detect` prints `spawn: sehd`) run `.seh/scripts/session-spawn list --name <KEY>`: a live session for the key (sehd: `phase` `running` or `waiting`) → `--running`; none → the run was interrupted: plan the key as any other (not in `--running`); its new child resumes at the first missing stage and reuses the spec and worktree. On `manual` hosts → `--running` (see *Manual hosts*).
- `depends` between keys in this invocation: pass `--depends KEY:DEP`. The same key list is used for `--keys`.
- `depends` on a key **outside** the invocation: satisfied when `pr-state <DEP>` (with a target `--target <branch>`) shows it finished (pass it in `--done`; it is not in `--keys`). Without a target only: for a dependency whose status lives on the tracker (bound with `status` ON, or a tracker key no local spec holds: read with `get`): satisfied when its tracker status equals `agents.tracker.statuses.blocker`. Otherwise that key is `blocked`.

## Plan and go-ahead

Call the planner:

```text
.seh/scripts/fanout-plan --skill shipit --keys <K1,K2,...> [--depends KEY:DEP,...] [--done <k,...>] [--running <k,...>] [--max <n>]
```

Default `--max 4`; more needs the user's yes. Output: `mode`, `max`, `ready`, `waiting`, `blocked`, `queued`, `stuck` (procedure and field meanings: `.seh/references/session-fanout.md`). `mode: sequential` cannot occur here (git is enabled). A `BLOCKED:` from the planner: fix the arguments and retry.

Before starting anything, show the keys, the `depends` edges, the first wave (`ready`) and the rest (`waiting`, `blocked`, `queued`), and say that finished tasks are **merged into `agents.baseBranch`** (with a target: into the target; show its name and whether a final pull request target → base will be opened). Ask **once** for the go-ahead. This is the only question the parent asks. No answer = start nothing. Reruns after a go-ahead (next waves) do not ask again.

Record the run start time, and `git rev-parse origin/<base>` (base commit before). With a target, then run `.seh/scripts/start-target <branch>` once, before any session, and take the target commit before from `commit:` of `.seh/scripts/start-target <branch> --check`.

## Start sessions

Follow `.seh/references/session-fanout.md` (sections *Start sessions* and *Per-skill placement*, row `shipit`) with these specifics:

- `.seh/scripts/session-spawn detect` prints `spawn: sehd` (seh-desktop): one `.seh/scripts/session-spawn start --name <KEY> --prompt <the lines below, joined with newlines>` per `ready` key (section *sehd* of the reference). No `background`, no `wake_when_done`. A refusal on the first start: print the *Manual hosts* blocks with the reason and stop; after a start: start no more, report the rest as `queued` and plan them again on the next wake.
- `detect` prints `spawn: host` and `sessionSpawn` is `start_session` (Claude Code desktop app): one `start_session` per `ready` key, `title` `shipit <KEY>`.
- The child prompt is **exactly these five lines**, in this order, and nothing else; only with a target, a sixth line `Target branch: <branch>` follows them:

```text
/_runit <KEY>
Mode: <mode>
Conversation language: <language>
Fan-out child: yes
Auto-merge: yes
```

- No `Worktree:` line. The parent does not run `start-task`: the child's Architect and Designer (if ever) use the launch checkout and the Implementer / Reviewer create the worktree.
- Context goes in `background` (at least 80 characters: the run goal, the sibling keys, the `depends` edges, that done means merged into the base branch, or into the target).
- `wake_when_done: true` (`start_session` only; with sehd end the turn after the starts: the `[sehd] <name> (<id>) is idle…` message is the wake). Record each session's start time and link (sehd: `<name> (<id>)`).
- Do not start `waiting`, `blocked` or `queued` keys.

## Wake

When woken (sehd: by a `[sehd] <name> (<id>) is idle…` message), read `list_sessions` / `get_session` for every started key; with sehd `session-spawn list --name <KEY>` or `session-spawn get <id>`: `phase: finished` is a session that ended, `failed` ended without success (no merged PR: the *Anything else* rule below), `waiting` is waiting on the user (still running), `running` goes to `--running`; a final `BLOCKED:` is in `last_reply:` of `get`.

1. A session that ended: run `.seh/scripts/pr-state <KEY>` (with a target add `--target <branch>`).
   - Finished (*Resolve*) → the key is finished: add it to `--done`. Record `merged_at:` and `merge_commit:`.
   - Not finished and the session waits on the user (open `Q<n>`, or interactive acceptance) → still running: keep it in `--keys` and `--running`; its dependents stay `waiting`. The user answers in that session; do not relay it.
   - Anything else (no PR, open PR, a final `BLOCKED:`; also the PR left open because of a failure proven on the base or an `unmet` gate) → the key did **not** finish. Remove it from `--keys` (and from `--running` unless its session is still alive) on the next planner call, so its dependents report `blocked`. Also drop that key's own `--depends KEY:DEP` entries (the planner refuses a `--depends` entry whose key is not in `--keys`); entries that name it as the dependency stay. Keep its `BLOCKED:` line and the session link for the report.
2. A session still running → `--running`.
3. Call `fanout-plan` again with the updated lists and start the next `ready` keys.

Stop when `ready` is empty and no session is running or waiting on the user (including after blocks). Then write the run report and the end report. When only sessions waiting on the user remain, end this turn with the interim end-report table (no run report); a later wake continues.

A child's `BLOCKED:` or `Q<n>` does not stop siblings.

## Manual hosts

`detect` prints `spawn: host` and `sessionSpawn` is `manual` (Codex, Cursor, OpenCode, OMP), or `session-spawn start` refused the first key of the wave (print its reason with the blocks): print one command block per `ready` key, then stop:

````text
/_runit <KEY>
Mode: <mode>
Conversation language: <language>
Fan-out child: yes
Auto-merge: yes
````

With a target, run `start-target` before printing, add `Target branch: <branch>` as the sixth line of every block, and tell the user to name that branch (and repeat the final-PR request, if any) on the rerun.

Tell the user to paste each block in a new session. The parent keeps no state between runs: rerun `/_shipit` (same keys) later. The rerun recomputes from `pr-state` and the tracker status: finished → `--done`; status (read where it lives) `in progress` / `implemented` / `in review` → `--running`; then it prints the next wave. When the rerun finds nothing left to start and nothing running, write the run report (this is the end of the fan-out). Times of sessions the parent did not start are `n/a`.

## Final pull request

Only with a target, only when the user asked at launch, once the fan-out has ended (see *Run report*) and before the report is written: `.seh/scripts/open-target-pr <branch> --title <text> --body <text>` (text in `agents.contentLanguage`). Keep its `url:` or its `UNCHANGED` / `BLOCKED:` line for the report. Do not merge it.

## Run report

Written by the parent when the fan-out ends: `ready` is empty and no session is running or waiting on the user, including a stop on blocks, and on the final `manual` rerun. Not written on an intermediate wave.

- Path: `docs/run-reports/<YYYY-MM-DD-HHMM>-shipit.md` in the launch checkout (local time of run start; add `-2`, `-3` … if the name exists). Create the directory if needed.
- Language: `agents.contentLanguage`.
- Always a file, regardless of tracker. **Never** written to Jira/ADO (trackers get only the normal per-task log/comments from the agents). **Never committed**: the user commits it if wanted.
- Timing: the parent records its own timestamps (run start, each session start, the wake on which it saw the session end). Merge time is `merged_at:` from `pr-state`. A value the parent cannot know (for example session times on a `manual` host) is written as `n/a`, never estimated.

Sections, in this order:

1. **Header**: run start / end, total duration, mode, host, `agents.baseBranch`, base commit before (`git rev-parse origin/<base>` at start) and after (at end), with a target also the target, its commit before and after (`commit:` of `start-target <branch> --check` at start and at end), and the final pull request URL when one was asked for, key selection (named keys or "all `todo`"), `--max`.
2. **Summary counts**: merged / blocked / open PR (failure on the base or unmet gate) / not started (dependency blocked) / skipped (already merged before the run).
3. **Per-task table**: key, title (from spec), wave number, session link, start, end, duration, status, PR URL, merge commit, merged at, result (`merged` / `BLOCKED: …` / `Q<n>` / open PR (failure on the base or unmet gate) / not started), gates (each id, kind and state; `.seh/references/orchestration.md` R13, **Reports**: from `gates` in the task’s receipt `.seh/local/receipts/<KEY>.json`, in a workspace `.seh/local/receipts/<project>/<KEY>.json`; a `source` record `read` on a `done` task is `met`; `n/a` without a receipt).
4. **Done**: per merged task, what was delivered (one or two lines from the spec goal / the change record line the child added).
5. **Agent runs**: one line per task, counts only, read from the task log, plus the log path (do not copy log rows; `Implementer phases N` is the number of phases in the newest `phases:` entry, `C items N` the number of distinct ids `C<phase>.<n>` in the verdict items, a `C<id>:` line is not counted twice): `Implementer phases N · Consultant passes N (C items N, debt accepted N) · Reviewer rounds N (❌ N, ⚠️ N)`. A task log read from the tracker (`log` ON, via `get`): Consultant `n/a` (not logged on the work item); the other counts come from the entries’ `<agent> · <entry kind>` headers and notes. Brainstorm personae are not reported (they do not run inside `/_shipit`).
6. **Not done and why**: per task not merged, the exact `BLOCKED:` line or open `Q<n>` and the session where it is; for a PR left open because of a failure proven on the base, the failing tests (`proof.names` of the gate in `gates` of that receipt; a check with no gate: the `open:` item of the task log) and that a person has to review and merge the PR; for one left open or `in review` over an `unmet` gate, the gate, its reason and what a person does (meet it or waive it); tasks never started and which dependency stopped them.
7. **Decisions taken by agents** (`autonomous` / `critical`): the `Q<n>` decisions recorded in each task log, as facts, so the user can review them.
8. **Open warnings**: ⚠️ items the Reviewer left (not blocking, not fixed).
9. **Dependency graph and actual order**: edges from `depends` and the waves as they ran.
10. **What is left**: tasks still `todo` / `in progress` / with an open PR, with their status.
11. **Next actions for the user**: concrete commands or steps (answer `Q<n>` in session X, merge PR Y by hand (resolve its conflict first if it has one), `/_planit <KEY>`, rerun `/_shipit <keys>` for the rest, commit the report), most important first.

**With `artifacts`** (orchestration R10 **Saving seh files**): the report is in the artifacts dir of each project with a key, and “never committed” above does not apply. After writing it, the parent runs `.seh/scripts/commit-artifacts --project <name> --message "<name>: run report" -- <report path>` once per such project. A `BLOCKED:` goes in the end report with its reason and the command to run again, the whole `.seh/scripts/commit-artifacts --project <name> --message "<name>: run report" -- <report path>` with real values. A key whose PR is merged but whose status is not `done` is not finished, at **Resolve** and between waves: do not pass it in `--done`; drop it from `--keys` as a key that did not finish, so its dependents are `blocked`. Name `/_checkit <KEY>` for it in **Next actions** and in the end report, then a rerun of `shipit`.

## End report (chat)

A short table plus the report path; the file holds the detail:

| Key | Session | State |
|-----|---------|-------|
| `<KEY>` | `[title](#local_<id>)` | `merged` / `BLOCKED: …` / `Q<n>` / open PR (failure on the base or unmet gate) / waiting / not started |

Under the table: each gate of each task with its state (R13, **Reports**).

Then: `Run report: docs/run-reports/<file>`. In `autonomous` mode the report asks nothing: no follow-up question, no choice buttons.

## Rules

- Children never spawn children. A session whose prompt has `Fan-out child: yes` runs exactly its one key in place (`/_runit`); it never runs this procedure and never calls `start_session` or `session-spawn start`. Subagents inside a child are allowed.
- The parent never merges and never does a child's work (no specs, no implementation, no review, no `start-task`, no `merge-pr`).
- `Auto-merge: yes` goes only into the child prompt of this skill. It is never added for `/_doit`, `/_checkit` or a user-launched `/_runit`.
- Run only `/_runit` children. Never start another skill's session, for example `planit` for a missing spec.
- Children share no notes folder and no side channel. The parent does not create one.
- Do not add lines to the child prompt. A missing required line: do not spawn that key; report `BLOCKED: fan-out prompt incomplete for <KEY> — <missing line>`.
