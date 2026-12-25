---
name: _startit
disable-model-invocation: true
description: Guide by team role - finds out what the user does (product owner or analyst, designer, tech writer, tester, developer), shows what they can do in this project and which skill to start with. Use when the user asks what to do next, how to start, or what they can do in this project, even without naming the skill; also when the user runs /_startit. Offers one next step; does not start it.
---

# /_startit

A guide for people in any team role. It finds the user's role, shows a few typical tasks with a ready command for each, and offers one next step. It writes no file, does not change settings, does not use git or the task tracking system, launches no agent, and does **not** start another skill. It does not store the role: next time it finds it again.

Do not invent CLI commands or skills. Read config values through `.seh/scripts/config` (X4 in `.seh/references/orchestration.md`).

Stops (not questions) are one line:

```text
BLOCKED: <what stopped> — <what the user or another skill must do>
```

Shape: `.seh/references/BLOCKED.md`.

## Guard

Before any work, R8 applies (`.seh/references/orchestration.md`): checks 1–3 in that order (this skill launches no agent); the first failing check stops the run.

In a workspace root (`seh.workspace.json` here) select the project first and run the guard for it: R10 in `.seh/references/orchestration.md`. The settings read below are that project's, and the offered commands name the project.

Orchestration: follow `.seh/references/orchestration.md` (R1, R10, X1, X3–X5). The rules below add to it.

## Plain language

Plain language: X5 in `.seh/references/orchestration.md` applies to everything you tell or ask the user.

## Find the role

From what the user wrote, in any language ("I'm a tester", "I want to describe requirements", "I need to fix a page of the manual"). A task that clearly belongs to one role is enough. Unclear or nothing said: ask one question and wait:

```text
What is your role? 1) product owner or analyst 2) designer / UX 3) tech writer 4) tester (QA) 5) developer
```

Several roles named: show each, then still offer one next step.

## Role map

Show 2–4 tasks for the role: what the user wants, one sentence on what they get, and the ready command. Fill the command with the user's own words when they gave a task; otherwise leave `<...>`. In a workspace, write a design file path as `<project folder>/docs/designs/<name>.design.md` (with `artifacts`: the project's artifacts dir instead of the project folder, orchestration R10 **Separate artifacts repo**).

**Product owner or analyst**

| Task | What you get | Command |
|------|--------------|---------|
| Describe the product: purpose, users, what is in and out | The product description (PRD) is updated or its missing parts filled in, one change at a time; if the project has none yet, a developer adds it with `/_setit-se` | `/_scopeit` |
| Get opinions on an idea before building it | Made-up users (personae) comment on it and you see the proposed decisions; the first time you also describe the product briefly and create at least one such user | `/_grillit "<question or idea>"` |
| Describe one change to build | A task description (spec) with checks that tell when it is done | `/_planit "<what should change and why>"` |

**Designer / UX**

| Task | What you get | Command |
|------|--------------|---------|
| Design screens and behaviour | A design file with user paths, screens, states and texts | `/_designit "<what to design>"` |
| Write down the project's existing design rules | A file with the rules the product already follows | `/_designit learn conventions` |
| Turn a design into a task | A task description (spec) that takes the screens and behaviour from the design file | `/_planit "<what to build>" docs/designs/<name>.design.md` |

**Tech writer**

| Task | What you get | Command |
|------|--------------|---------|
| Add or change documentation | The pages are written and checked against your request; you are asked to accept them, then they are sent on to be added to the project (a developer may need to do that last step) | `/_runit "<which pages, for which readers, what they should say>"` |
| Fix wrong or broken documentation | The same, for an error: say what is wrong now and what is correct | `/_runit "<page, what is wrong, what is right>"` |

**Tester (QA)**

| Task | What you get | Command |
|------|--------------|---------|
| Prepare tests for a task | Step-by-step test scenarios taken from the task description | `/_testit <task name or number>` |
| Save test results | Your results (passed, failed, could not check) are written into the test file | `/_testit <task name or number>: <what happened>` |
| Report an error | The error is described, then fixed and checked | `/_runit "new bug: <steps, expected result, what happened, where>"` |

**Developer**: one line only: `/_runit` takes a task from description to a finished change, `/_doit` builds a task that is already described. No table.

## Only what works here

For a designer, `/_designit` is always available: offer it for a UI task (a screen, a flow, a UX question). Then show what is left (describe the change with `/_planit "<what should change on screen>"`).

Do not offer a skill that is not in the role map or this section.

## Offer one next step

End with one suggested command, chosen from what the user said (otherwise the first task of the role), and one sentence on what happens after they run it. The user runs it. Do **not** start it, also when they only answer "yes": print the command for them to send.
