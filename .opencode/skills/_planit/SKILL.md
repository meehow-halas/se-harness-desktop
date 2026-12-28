---
name: _planit
disable-model-invocation: true
description: Run the Architect once for a request. Use when the user wants a request turned into a plan, spec, breakdown or design before any code is written, even without naming the skill; also when the user runs /_planit. Offers the next step; does not start it.
---

# /_planit

Spec only. Launch the Architect once; then, when the spec has `ui: true`, the Designer once. When that finishes, offer `/_doit` or `/_runit`. Do not start implementation or review. Do not launch Implementer, Consultant, or Reviewer. There is no user-facing Consultant skill. The user may name a design file from `/_designit` (see *Resolve the request*); then the Designer stage is skipped.

Do not invent CLI commands. Do not merge a PR.

Stops (not questions) are one line:

```text
BLOCKED: <what stopped> — <what the user or another skill must do>
```

Shape: `.seh/references/BLOCKED.md`.

## Guard

Before any work, R8 applies (`.seh/references/orchestration.md`): the four checks in that order; the first failing check stops the run.

In a workspace root (`seh.workspace.json` here) select the project first and run the guard for it: R10 in `.seh/references/orchestration.md`. A cross-project request: one Architect launch with a `Project:` / `Project dir:` pair per selected project; then **Launch Designer** applies to each spec written, and the offer names the qualified keys (R10 **Cross-project work**).

Orchestration: follow `.seh/references/orchestration.md` (R1–R10, X1–X5). The rules below add to it.

Plain language: X5 in `.seh/references/orchestration.md` applies to everything you tell or ask the user.

## Mode

R1 and R2 apply. Pass the mode to the Architect and, when it runs, to the Designer. Definitions: PRD Modes (also in the Architect file).

Spec, prompt, log, and tracker text are the Architect’s job (`agents.contentLanguage`).

## Several keys

Two or more keys together with a design file: stop before any fan-out with `BLOCKED: a design file goes with one key — run /_planit <KEY> <design path> per key`. If the prompt has the line `Fan-out child: yes`, this session is a child: run the one key here and skip this section. Otherwise, two or more keys named, git and the `worktree` operation enabled (`agents.baseBranch` set), and sessions can start (`.seh/scripts/session-spawn detect` prints `spawn: sehd`, or `sessionSpawn` in `.seh/references/hosts.json` for this host is `start_session`): follow `.seh/references/session-fanout.md` with skill `planit`, one child session per key. Before each spawn, run the **Prompt check** in that file: the child prompt has only the allowed lines; no shared folder, notes file, or extra instruction. Do not launch Architect here. Two or more keys with git or `worktree` disabled, on any host: run them one after another in this session in dependency order from `.seh/scripts/fanout-plan` (`mode: sequential`, `.seh/references/session-fanout.md` section 2). Two or more keys, git and `worktree` enabled, and `session-spawn detect` prints `spawn: host` with `sessionSpawn` `manual`, or `session-spawn start` refuses the first key (`BLOCKED:`; print the reason with the commands): print one `/_planit <KEY>` command per key, with the user's mode words (for example "don't ask me"), and stop. One key: continue below.

## Resolve the request

The user may give a sentence, an existing basename, a Jira key, or an ADO work item id. Pass that to the Architect. Do not write spec, prompt, or log yourself. **Design file.** The user may also name a UX design file (`docs/designs/<slug>.design.md`, written by `/_designit`) by path or slug; a slug resolves to `docs/designs/<slug>.design.md`. Only a file the user names is used; never search `docs/designs/`. Pass it to the Architect as `Design: <path>` (see *Launch Architect once*). The Architect writes spec, prompt, and log each to one store (never mirrored): the Jira / ADO item (`agents.tracker.kind`) for each action ON in `agents.tracker.write`, repo files for each action OFF or without `agents.tracker`. It also names the task, creating the item only with `create` ON. No skill step writes the tracker.

**Local task branch.** A key with no spec (neither in a task worktree nor in the launch checkout), git enabled, and spec or status kept in repo files (files tracker, or `spec` or `status` OFF): the work may exist only on a local branch (`push` or `pr` off). Run `.seh/scripts/pr-state <task>` before treating the spec as missing. A pull request into any base counts as existing work (`base:` names it, for example a target branch of another run). This skill takes no target branch and passes no `--target`. `state: open` or `merged` → `BLOCKED: <task> already has a pull request — <url>`. `local_branch: <name>` → with `worktree` on, run `.seh/scripts/start-task <task>` and, when it prints that `branch:`, read the task from its `worktree:`; otherwise (`worktree` off, or another branch) `BLOCKED: <task> has work on local branch <name> — check it out and rerun`. Neither → the spec is missing: continue.

## A change to an existing task

Decide this before the Architect launch. In this order:

1. The user names a task (basename, issue key, or work item id) → that task.
2. This conversation planned, built or reviewed a task (`/_planit`, `/_doit`, `/_runit`, `/_checkit`, or the user's remarks on its result), and the request is about what that task covers → that task. Judge by what the request is about, not by its wording; the spec's Abstract and Requirements are the scope.
3. Otherwise a new task.
4. It could be either, or more than one task fits → one question that names the task(s) and the choice "a new task". `autonomous`: a new task with the old one in `relates`; say so in the report.

Never search `docs/features/` or the tracker for a task that might fit.

For an existing task, read its status where it lives (`agents.tracker.statuses` through `.seh/scripts/jira get <task>` / `.seh/scripts/ado get <task>` for a bound task with `status` ON, else the `status:` line of its spec). Read its repo files in the task worktree (`.git/seh-worktrees/<task>`) when that exists, else in the launch checkout. With git enabled and no task worktree, also run the read-only `.seh/scripts/pr-state <task>`; a `BLOCKED:` from it (for example no `gh`) is not a stop: go by the status, and say in the report that a pull request could not be checked.

**Finished** (status is the configured `done` string, `pr-state` prints `state: open` or `state: merged`, or the spec is only in `docs/archive/features/`): change nothing. Say that the task takes no more changes and offer a new task that names it in `relates`.

Otherwise launch the Architect for that task. When the task worktree exists, pass `Worktree: <abs>`.

## Explicit user request

R7 applies to the Architect's or the Designer's call, whichever step writes. A requested worktree: the `start-task` call this session runs takes the flag.

## Launch Architect once

Follow R4 for the live Architect file (`<agentsDir>/architect.md`) and pass the R3 payload: `Mode:`, the user request and task key if named, `Design: <path>` when the user named a design file, `Worktree: <abs>` for an existing task that has a worktree, and `Conversation language:` always.

For an existing spec: say in the launch that the Architect owns the existing-spec rules (overwrite in `autonomous`, proposal in `interactive`, see the Architect file). Do not summarize or rewrite the spec in the parent. `User approval:` goes in the launch only under X2.

If the Architect needs a brainstorm round: **stop and ask `/_grillit`**. Do not run the round, do not interview personae, do not launch a facilitator. Then stop this skill; do not start `/_doit`.

R5 applies: report it and stop. Do not continue to implementation.

## Launch Designer (conditional)

After the Architect finishes without `BLOCKED:` or a question, read the spec it wrote (from its store: the file, or `get`). Run the Designer once only when **both** hold: the spec frontmatter has `ui: true`, and the spec has no **UX/UI decisions** section (a spec built from a design file already has it, so the stage is skipped). Otherwise skip this section; a spec with `ui: false` or no `ui` never runs it.

Follow R4 for the live Designer file (`<agentsDir>/designer.md`) and pass the R3 payload, with `Mode:` the same as the Architect's. `User approval:` goes in the launch only under X2 (the UX section the Designer showed). The Designer works in the launch checkout, with no git and no worktree, and does not change status.

The Designer is launched by this skill, not by the Architect (a subagent cannot launch one).

## Launch Critic (same condition)

Run only when the Designer ran in this session and finished without `BLOCKED:` or a question (the UX section is written; otherwise R5 applies first). Runs in every mode, without asking the user first (no approval question before the critic or before a revision; the user sees the report afterwards). Launch the critic once: follow R4 for the live `<agentsDir>/critic.md`, pass `Spec key: <key>`, `Conversation language:` (R3), and a `Spec UX section:` block quoting the UX/UI decisions section and its `UX:` criteria as the Designer wrote them. If the report's `VERDICT` is `revise`, launch the Designer once more for this task with `Mode:` as before and `Critique:` (the report quoted verbatim); the Designer revises once and does not change status. In `interactive`, show the critic's report to the user with the Designer's report (the revision shows its changed sentences before writing, as the Designer file says). Do not launch a second critique. R5 applies: report and stop. Do not continue to implementation.

## After Architect finishes

With `artifacts` (orchestration R10 **Saving seh files**): first, after the Architect, Designer and Critic are done, run `.seh/scripts/commit-artifacts --project <name> <task> -- <paths>` once per task written or changed. A parent that started child sessions does not; each child does. This is not one of the git scripts this skill avoids.

Report the task's name and key (basename), title, type, where the task description and the other files were written, what the task has to pass before it counts as finished (each gate, in everyday words, X5), whether a design file was used (its path), whether the Designer ran (and its number of design decisions `D<n>` and design checks `UX:`), the critic's verdict and any `must` item left open, and that the task is still marked as to do (the configured `todo` string).

For a change to a task in `implemented` or `in review`, report instead that the status did not change, and offer `/_doit <task>` (builds only the change) or `/_runit <task>` (builds it and reviews). Read the log (R6): the newest `spec change:` row names what changed.

Offer the next step. Do **not** start it:

- `/_doit` — build what this task describes, with the code quality checked along the way
- `/_runit` — everything from here: building it and checking the result against the description

Do not start Reviewer. Do not call git scripts. When Jira or ADO is the active tracker, the Architect calls `.seh/scripts/jira` or `.seh/scripts/ado` by `kind`; this skill does not. Do not write spec, prompt, or log yourself.
