---
name: _testit
disable-model-invocation: true
description: Writes manual test scenarios for one task from its spec, records the tester's results, and offers a bug report for a failed scenario. Use when the user wants a task tested manually, its scenarios written or its results recorded, even without naming the skill; also when the user runs /_testit. Offers /_runit; does not start it.
---

# /_testit

Manual testing of one task, for a tester (QA). This skill writes one file, `docs/tests/<KEY>.test.md`, in the repo. It does not run tests, launch an agent, use git, change the task's status, or write to the tracker, the spec, the prompt, or the log. It does not start another skill.

Do not invent CLI commands. Read config values through `.seh/scripts/config` (X4 in `.seh/references/orchestration.md`).

Stops (not questions) are one line:

```text
BLOCKED: <what stopped> — <what the user or another skill must do>
```

Shape: `.seh/references/BLOCKED.md`.

## Guard

Before any work, R8 applies (`.seh/references/orchestration.md`): checks 1–3 in that order (this skill launches no agent); the first failing check stops the run.

In a workspace root (`seh.workspace.json` here) select the project first and run the guard for it: R10 in `.seh/references/orchestration.md`. The test file and the spec belong to that project.

Orchestration: follow `.seh/references/orchestration.md` (R1, R10, X1, X3–X5). The rules below add to it.

## Plain language

Plain language: X5 in `.seh/references/orchestration.md` applies to everything you tell or ask the user. The user is a tester. The text in the test file follows it too.

## Task

One call is one task: a task name (basename), a Jira issue key, or an ADO work item id. In a workspace, `<project>/<basename>`. No task named: ask which one. Several: do the first and say to run the skill again for each of the others.

`<KEY>` in the file name is the task's basename; the issue key or work item id when no local spec holds it. A key that a local spec holds in `tracker:` means that task.

## Read the spec

From the store where it lives: `.seh/scripts/jira get <basename>` or `.seh/scripts/ado get <basename>` (by `agents.tracker.kind`) for a bound task (`tracker:` in its local spec, or basename = key) with `spec` ON in `agents.tracker.write`; otherwise the file in `docs/features/`. When the folder `.git/seh-worktrees/<task>` exists (a separate copy of the project where the task is being built), read the task's files there; this is reading files, not a git command, and nothing is written there: `docs/tests/<KEY>.test.md` is always read and written in the project folder where the user works (`docs/` of the project directory in a workspace). Use only read verbs of the tracker scripts.

No spec found:

```text
BLOCKED: <KEY> has no spec (the task description with acceptance criteria) here — run /_planit <KEY>, or ask a developer for the version of the project that contains it
```

A spec without acceptance criteria and, for a bug, without steps to reproduce:

```text
BLOCKED: <KEY> has nothing to test against — run /_planit <KEY> to add acceptance criteria
```

## Pick the mode

From what the user asks and whether `docs/tests/<KEY>.test.md` exists:

- no file → **Create**;
- the user reports what happened in a test → **Record results** (no file yet: Create first, then record);
- the user says the spec changed, or names the task again and the spec no longer matches the scenarios → **Update**;
- otherwise show how many scenarios have which result and ask what to do.

## Create

Write the file from `.seh/references/test.test.md`, text in `agents.contentLanguage` (`conversation` = the conversation language). The field names and the result words stay as in the template.

- One scenario or more for every item in **Acceptance criteria**, including those marked `UX:`. No criterion is left out.
- `type: bug`: also one scenario built from the steps to reproduce under **Requirements**; its expected result is the expected behaviour.
- Each scenario: id `T<n>` (numbered from 1), the source criterion quoted, numbered steps a person can follow, the expected result, an empty result, an empty note.
- A fact nobody gave (test address, account, data) is written as `unknown`. Never invent it.

Then report the path and the number of scenarios, and say how to give results: write them in the file or tell them here.

## Record results

The user gives results in the conversation. Write for each named scenario `pass`, `fail` or `blocked` (could not be checked) and their note, in their words; a `fail` note says what happened instead of the expected result. Change only the named scenarios and, when the user gives it, `environment`. A result that cannot be matched to one scenario: ask which one. Do not guess a result.

Results the user wrote into the file themselves count the same.

## Update

Compare the scenarios with the current spec:

- a new criterion → append scenarios with the next free ids;
- a changed criterion → update the source line, steps and expected result; a result already there is kept and the note gets `task description changed — test again` with the old expected result;
- a removed criterion → keep the scenario and add `removed from the task description` to its note.

Never delete a scenario, never reuse an id, never clear a result or a note. Report what was added, changed and marked.

## Failed scenarios

After recording or reading a `fail`, offer once to report it as a bug with `/_runit`, and print a ready request for each failed scenario. It asks for a **new** bug task, so it starts with `new bug:` and then gives the steps, the expected result, what happened (the note), and the environment from the test file (`unknown` stays `unknown`). `<KEY>` appears only at the end, as `found while testing <KEY>`, never as the task to run: that task may already be finished. Say in one line that `/_runit` also builds and reviews the fix, not only records the bug. Do **not** start it. In a workspace, name the project in the request.

## After

With `artifacts` (orchestration R10 **Saving seh files**): when this run wrote the file, first run `.seh/scripts/commit-artifacts --project <name> <task> -- <test file>`; the spec and the test file are in the artifacts dir, never in a worktree. “No git” here is about project code.

End with the path, the counts (`pass` / `fail` / `blocked` / not tested) and, when there is no `fail`, what is left to test. Scenarios noted `task description changed — test again` count as not tested, and those noted `removed from the task description` are listed apart; their results stay in the file. The file is saved in the project folder; this skill does not send it anywhere (with `artifacts`, only as said above).
