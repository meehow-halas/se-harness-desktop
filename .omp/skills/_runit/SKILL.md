---
name: _runit
disable-model-invocation: true
description: Full path Architect → (Designer) → Implementer (Consultant inside) → Reviewer. Use when the user wants a task taken from request to reviewed code in one go, to plan, build and check it, even without naming the skill; also when the user runs /_runit. Starts at the first missing stage.
---

# /_runit

Full path for **one task**. Single-stage skills (`/_planit`, `/_doit`, `/_checkit`) do not chain; **this** skill runs the pipeline. Starts at the first missing stage. Does not merge the GitHub PR, except in a fan-out child launched with `Auto-merge: yes`. There is no user-facing Consultant skill (Consultant stays inside Implementer). Several keys: see *Several keys*.

Orchestration: follow `.seh/references/orchestration.md` (R1–R12, X1–X4). The rules below add to it. Do not invent CLI commands.

With a run id in your context, R12 (orchestration) applies: name the tasks with `.seh/scripts/run-gate tasks`, pass the run id on, and register every `BLOCKED:` or `Q<n>` before the turn ends.

Stops (not questions) are one line:

```text
BLOCKED: <what stopped> — <what the user or another skill must do>
```

Shape: `.seh/references/BLOCKED.md`. X3 applies to helper refusals.

Do not pause between stages when there is no question and no stop. Report once at the end or at the first stop.

This skill does **not** start a brainstorm round by itself. If Architect (inside this skill) needs a round, stop and ask `/_grillit`. Do not interview personae in-process.

## Guard

Before any work, R8 applies (`.seh/references/orchestration.md`): the four checks in that order; the first failing check stops the run.

In a workspace root (`seh.workspace.json` here) select the project first and run the guard for it: R10 in `.seh/references/orchestration.md`. When the Architect writes more than one task for a cross-project request, R10 **Cross-project work** replaces the later stages.

## Mode

R2 applies to the whole run, including every Reviewer round. The table says what each mode asks.

| Mode | Ask the user |
|------|----------------|
| `interactive` | One question at a time, when it is reached. Stop this pipeline on that question. |
| `critical` | One question only for a **critical** decision, then stop. Otherwise agents decide, record, continue. Clean review = PR URL; do not merge (unless `Auto-merge: yes`, see *Auto-merge*). |
| `autonomous` | Ask nothing. Clean review = PR URL; do not merge (unless `Auto-merge: yes`). |

## Several keys

This skill runs one task. Two or more keys together with a design file: stop before any fan-out with `BLOCKED: a design file goes with one key — run /_runit <KEY> <design path> per key`. If the prompt has the line `Fan-out child: yes`, this session is a child: run the one key here and skip this section. Otherwise, two or more keys named, git and the `worktree` operation enabled (`agents.baseBranch` set), and sessions can start (`.seh/scripts/session-spawn detect` prints `spawn: sehd`, or `sessionSpawn` in `.seh/references/hosts.json` for this host is `start_session`): follow `.seh/references/session-fanout.md` with skill `runit`, one child session per key (each child runs the full pipeline for its key). A key without a spec is not blocked: its child starts at the first missing stage, Architect, without user intervention in `autonomous` mode. No dependency ordering: a key whose spec `depends` on a sibling key is not started, and Architect's `depends` on a sibling key stops that child at the *Dependency gate* after the Architect stage; both are `BLOCKED` and the user reruns the key after the dependency is merged (`session-fanout.md`, section 2 and Rules). Full automation with dependencies: `/_shipit` with specs written beforehand; a key that exists nowhere follows *Task source* in the Architect file. Two or more keys with git or `worktree` disabled, on any host: run them one after another in this session in dependency order from `.seh/scripts/fanout-plan` (`mode: sequential`, `session-fanout.md` section 2), never in the order given (see stage 2). A launch target applies to every key: the parent runs `start-target` once and each child gets `Target branch: <branch>` (*Target branch*). Two or more keys, git and `worktree` enabled, and `session-spawn detect` prints `spawn: host` with `sessionSpawn` `manual`, or `session-spawn start` refuses the first key (`BLOCKED:`; print the reason with the commands): print one `/_runit <KEY>` command per key, with the user's mode words (for example "don't ask me"), and stop. One key: continue below.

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
- **With a target:** add `--target <branch>` to every `start-task` and `pr-state` call for that task, and pass `Target branch: <branch>` to the Implementer and the Reviewer. Do not compose `git` or `gh` for it, and never open or merge a PR from the target into `agents.baseBranch`.

Before stage 2 or 3 of a task with a target, run `.seh/scripts/pr-state <task> --target <branch>` and apply:

**PR into another branch.** The run's branch is the target, else `agents.baseBranch`. A `pr-state` answer `open` or `merged` whose `base:` is not the run's branch (unless `merged` with `in_target: yes`) is existing work elsewhere: `BLOCKED: <task> has a PR into <base>, not into <run's branch> — rerun naming <base>, or bring the code into <run's branch> yourself`. This stop comes before the other `pr-state` stops.

## Resolve the task

Spec, prompt, log and status each live in one store (never mirror): files if `agents.tracker` is absent or the task is unbound; for a bound task (`tracker:` in its local spec, or basename = key) the Jira / ADO item (`agents.tracker.kind`) for each action ON in `agents.tracker.write`, the repo files (status: spec frontmatter, `agents.statuses`) for each action OFF. Read with `jira get` / `ado get <basename>` for a bound task (the key only when no local spec holds it), else the files. A key that a local spec holds in `tracker:` means that task: use its basename for files, `start-task` and the agents. The skill writes nothing to the tracker itself; the agents write, and move local content of a bound task at their first step (see the agent file). A `status:` line still in a bound task's local spec while `status` is ON has not moved yet: it is the task's status (compare with `agents.statuses`) until an agent moves it.

- New work (a sentence, no key) → no spec yet.
- Named basename or issue key → load spec, prompt, log, status from their stores (repo files: the task worktree copy when a seh worktree exists for the task, else the launch checkout). Two or more keys → *Several keys*. A key with no spec yet (neither in the task worktree nor in the launch checkout): with git enabled and spec or status kept in repo files (files tracker, or `spec` or `status` OFF), run `.seh/scripts/pr-state <KEY>` first (with a launch target add `--target <branch>`), because after `return-to-base` the spec may exist only on the task branch. A pull request into any base counts; apply **PR into another branch** (*Target branch*) first. `state: open` → the already-done stop below; `state: merged` → `BLOCKED: task is already merged — <url>; start new work with a new request`; `local_branch: <name>` → with `worktree` on, run `.seh/scripts/start-task <KEY>` (with a target `--target <branch>`) and, when it prints that `branch:`, resolve the task from its `worktree:`; otherwise (`worktree` off, or another branch) `BLOCKED: <KEY> has work on local branch <name> — check it out and rerun`. `state: none` with no `local_branch:` → stage 1 (Architect).
- Status strings, read where the status lives: mapped `agents.tracker.statuses` (bound task with `status` ON), else `agents.statuses`. Compare to those values; do not translate them.

If status is already the configured **`done`** string, stop. Do not re-run Architect, Designer, Implementer, or Reviewer:

```text
BLOCKED: task is already done — the PR is opened; merge it
```

## Pipeline

Start at the first missing stage. Skip stages that are already done.

A design file the user named reaches only the Architect (stage 1). If the task already has a spec and prompt whose log has a row `design: <that same path>`, the design is already applied: continue. If the task already has a spec and prompt without that row, do not ignore the file silently; stop before any stage:

```text
BLOCKED: <KEY> already has a spec — run /_planit <KEY> <design path> to rebuild it from the design, then /_runit <KEY>
```

### 1. No spec or prompt → Architect

Follow R4 for the live Architect file (`<agentsDir>/architect.md`).

Pass the R3 payload: the request, and `Design: <path>` when the user named a design file from `/_designit` (path or slug; a slug resolves to `docs/designs/<slug>.design.md`; never search `docs/designs/`). `User approval:` goes in only under X2.

If Architect asks `/_grillit`: stop and ask that skill; do not run the round here; do not continue the pipeline.

R5 applies to Architect: stop the pipeline and report.

On success, status stays `todo`. **Dependency gate** (only when Architect ran in this run): if the spec lists a `depends` entry that does not pass the **`depends` gate** in the Implementer file, stop before stage 2, with no `start-task`:

```text
BLOCKED: depends on <DEP> — rerun /_runit <KEY> after <DEP> is merged
```

With a target: `after <DEP> is merged into <branch>`.

Git or `worktree` disabled: `after <DEP> is done`.

With `artifacts` run **Save** (below stage 1b) before this stop. The spec stays `todo` in the launch checkout; the rerun starts at the first missing stage (stage 1b when it applies, else stage 2) with a worktree cut from the current base. Otherwise continue without pausing.

### 1b. Spec with `ui: true`, Designer enabled, no UX section → Designer

Applies only when both hold: the spec frontmatter has `ui: true`; the spec has no **UX/UI decisions** section. Otherwise skip to stage 2 (a spec with `ui: false` or no `ui` never runs it). Also run it when the Architect just ran in this run and wrote `ui: true`. A spec the Architect built from a design file (`Design: <path>`) already has the UX section, so this stage is skipped.

Follow R4 for the live Designer file (`<agentsDir>/designer.md`). Launch it as a subagent in the launch checkout: no git, no worktree, no `Worktree:` line. Pass the R3 payload with `Mode:` the same as the Architect's. `User approval:` goes in only under X2.

R5 applies to the Designer: stop the pipeline and report. Interactive: the UX section is shown before write, so questions and the confirmation are normal stops. On success, status stays `todo`; continue to stage 2 without pausing.

**Save (with `artifacts`, R10 **Saving seh files**).** When stage 1 or 1b ran, run `.seh/scripts/commit-artifacts --project <name> <task> -- <paths>` once, after the last of them and before stage 2; also when the *Dependency gate* stops the run. Stages 2–4 are saved by the Implementer and the Reviewer.

### 2. Spec + prompt, no implementation → Implementer

No implementation means status is still the configured `todo` string (Architect does not advance past `todo`).

Follow R4: the live Implementer file (`<agentsDir>/implementer.md`) runs inline in this session, not as a subagent. Launch Consultant from this session after each phase as a subagent; do not launch Consultant as a skill.

**Git disabled** (`agents.baseBranch` empty or `null` in the config): no session fan-out, no `start-task`, no `Worktree:` line. Run multiple keys one after another in this session, in the launch checkout, in dependency order (*Several keys*). Skip the next step's `start-task` and omit `Worktree:` below.

**`worktree` disabled** (`agents.git` present and `agents.git.worktree` not `true`): handle it as git disabled — no fan-out, no `start-task`, no `Worktree:` line, several keys one after another in the launch checkout in dependency order.

Run `.seh/scripts/start-task <task>` from the launch checkout (with a target: `start-target` first, then `--target <branch>`). Pass the same `Mode:`, the task key, and `Worktree: <abs>` from the script. Implementer may call `start-task` again (idempotent). When Implementer reports done, check the status where it lives (spec in the worktree, or `get`): it must be `implemented` (a `null` tracker map leaves it unchanged; that is not a stop). Otherwise stop with `BLOCKED: status <value> after implementation — the Implementer did not finish the status steps for <task>`.

R5 applies to Implementer: stop the pipeline and report.

**No stop between phases.** This session runs the Implementer inline, so it does not end the turn or report between phases, or between the last phase and the **Close-out**. Only a `BLOCKED:` line or a `Q<n>` question (R5) stops the pipeline. "Better not in one go", context size, "needs reading more files" or the number of phases left are not stops.

On success (the Implementer ran its **Close-out**), status is `implemented`. Keep its open items (`open:` items with category and evidence) and its "handed off" list for the final report. Continue to stage 3 without pausing.

### 3. Implementation exists → Reviewer

Status `implemented` or `in review` and an **open change** in the log (its newest `spec change:` or `ux change:` row is later than the newest `implementer` / `implemented` entry and than the newest Reviewer report) is a **change round**: run stage 2 again first; the Implementer builds only that change (**Change round** in the Implementer file).

Otherwise review is due when status is the configured `implemented` or `in review` string. If it is `in progress`, a fix round is open after a ❌, or a change round is under way: run stage 2 again.

Follow R4 for the live Reviewer file (`<agentsDir>/reviewer.md`). Launch it with the R3 lines only and do its job for it in no part (R11): no narrowed request, no Reviewer log row, `close-task`, `in review` or `done` from this session; a missing row or status means launch it again. One review round. R6 applies: read the result from the store, not from the Reviewer's report.

Pass the same `Mode:`, the task key, and `Worktree: <abs>` (when stage 2 did not run in this session, run `.seh/scripts/start-task <task> --existing` (with a target add `--target <branch>`) first: it reuses the worktree or attaches the task branch and never creates one; git or `worktree` disabled: no `start-task`, no `Worktree:`). Add `Auto-merge: yes` only under the rule in *Auto-merge*; otherwise do not merge.

R5 applies to Reviewer (including interactive acceptance): stop the pipeline and report.

Report each ❌ from the Reviewer's *Close-out check* on its own: the open item or claim it challenges and the Reviewer's evidence. Do not fold them into a count.

- No open ❌ → stage 5.
- Open ❌ → stage 4.
- ⚠️ only → do not start a fix round; continue to stage 5 if Acceptance allows, else report.

### 4. Open ❌ → Implementer (those items only), then Reviewer again

Max **three** Reviewer rounds total for this task (count Reviewer reports in the log plus this run; when the log has a `spec change:` or `ux change:` row, only those after the last one). The same ❌ with no code change ends the loop: report and stop. In a `type: bug` task a new `repro:` log entry counts as a change.

Apply the Implementer procedure inline in this session with **only** the open ❌ items. Consultant runs again only on phases those fixes belong to (Implementer’s caps). Then Reviewer again.

Do not start a fourth Reviewer round.

### 5. Finish

- `interactive`: stop on agent questions (already handled). After a clean review, Reviewer waits for explicit acceptance (its question lists the open `human` gates; the user's answer goes on verbatim, X2), then the enabled git operations (commit, push, PR, return to base). Do not merge unless *Auto-merge* applies.
- `critical` / `autonomous`: a clean Reviewer run is acceptance. Report the PR URL (with a git operation disabled: what the Reviewer says is left to the user; and the merge result when *Auto-merge* applies). Do not merge otherwise.
- `autonomous`: the final report asks nothing. List the agents' recorded decisions (`Q<n>`) as done facts; no follow-up question, no choice buttons, no "should I change X?". The user changes a decision with a new request.

The final report, in every mode and also at a stop, has:

- **Gates**: each gate with its id, kind and state, as the Reviewer reported them, else from `.seh/scripts/gate list <task>` (`.seh/references/orchestration.md` R13, **Reports**). With an `unmet` gate, say that the PR names it and a person reviews and merges it, or that the task stays `in review` when there is no PR.
- **Open items**: each open item from the Implementer's last **Close-out**, with its category (`decision Q<n>`, `environment`, `deferred`, `pre-existing`) and evidence, and the Reviewer's verdict on it: ❌ with its evidence when a close-out ❌ names it, otherwise accepted. None → say "none". A failure proven on the base is listed here with its failing tests; say that the PR names it and a person merges it, also with `Auto-merge: yes`.
- **Handed off**: work left to another role on purpose (the change record to the Reviewer). Not an open item.
- The Implementer's `/_learnthelesson` offer for a new verification method, when it made one (an offer, not a question in `autonomous`).

The Reviewer runs the enabled git operations and sets `done`; the final report names what a disabled one left (uncommitted worktree path and branch, local commit, or pushed branch without PR). Without `Auto-merge: yes` the user merges it on GitHub. With it, the Reviewer merges through `merge-pr`; report `merged` (URL), the final `BLOCKED:` line from `merge-pr`, or, with a failure proven on the base or an `unmet` gate, the open PR (URL) and that reason. This skill is finished.

## Auto-merge

The launch line `Auto-merge: yes` is honoured only together with `Fan-out child: yes` (set by `/_shipit`). Then pass `Auto-merge: yes` to the Reviewer. Any other launch with that line (a user typing `/_runit KEY`) ignores it: never merge, do not forward it.

## Explicit user request

R7 applies to the agent whose step does the write. A requested worktree: the `start-task` call this session runs takes the flag.

## Launch payload (every agent)

R3 applies. Stage 4 sends the ❌ list only.

Live files are copies from `/_setit` under every `agentsDir` in `.seh/references/hosts.json`, not symlinks to `.seh/agents/`. In this session use the copy this host loaded.
