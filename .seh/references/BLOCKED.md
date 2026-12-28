# Stops

Not questions and not Consultant `must-fix`. Report in one line:

```text
BLOCKED: <what stopped> — <what the user or another skill must do>
```

Do not use `BLOCKED: rule=<id> …`.

If a `.seh/scripts/` helper refuses, copy its `BLOCKED:` line into the report, stop that path, and do not work around it with raw `git` or `gh`.

Examples: `seh install` missing, `/_setit` not run yet, `.seh/VERSION` does not match `seh.generatedFrom`, user approval missing, open blocker task, dirty task worktree when `return-to-base` must remove it, PR failed, a red check still red after three different attempts, or with no proof on the base possible, a gate that is not settled (`.seh/references/orchestration.md` R13), a `.seh/scripts/` helper refused. A dirty primary checkout does not block `start-task`; after the file-tracker copy, `start-task` removes only this task’s uncommitted tracker copies from the launch tree.

Target branch (only when a run uses one, or meets a task PR into another branch):

```text
BLOCKED: <task> targets <logged> — rerun with that branch or without a branch
BLOCKED: <KEY> targets <logged> — rerun /_shipit naming that branch
BLOCKED: <task> has work started without a target — rerun without a branch
BLOCKED: <task> has a PR into <other>, not into <branch> — rerun naming <other>, or bring the code into <branch> yourself
BLOCKED: target branch <branch> does not exist — run start-target <branch>
BLOCKED: target branch <branch> equals agents.baseBranch — name another branch or rerun without a branch
BLOCKED: <branch> is not a valid branch name — name another branch
```

With a run id, register the stop before the turn ends (`.seh/references/orchestration.md` R12); the printed line stays as it is.

Commands in a `BLOCKED:` line are written with `/`. On a host whose `invokePrefix` in `.seh/references/hosts.json` is another character (Codex: `$`), say that character instead when relaying the line.
