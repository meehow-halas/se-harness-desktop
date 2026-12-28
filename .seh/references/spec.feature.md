---
# Files tracker: docs/features/<basename>.feature.md
# Example basename: 001-feature-example-name
# id: task key (basename on files; issue key on Jira).
# status: write the string from agents.statuses in the config (.seh/scripts/config) for this step (Jira: agents.tracker.statuses). Do not invent names.
# The `todo` value below is an example of agents.statuses.todo (skeleton default).
id: 001-feature-example-name
title: Example name
status: todo
# type: feature | bug. A docs task is feature (new or changed content) or bug (wrong or broken content).
type: feature
depends: []
relates: []
# tracker: Jira / ADO issue key or work item id of a task whose basename is not the key; empty when unbound or when the basename is the key.
# A bound task with the tracker `status` action ON has no status: line (one left over is moved to the tracker once, then removed).
# With the tracker `spec` action ON, a bound task's local spec is this frontmatter only, and exists only if basename differs from the key or the `status` action is OFF.
tracker:
# ui: true when the task changes something a user sees (screen, interaction, UI text, navigation); absent = false.
# With ui: true, the Designer adds a `## UX/UI decisions` section after Architectural decisions and `UX:` acceptance criteria.
# The Architect writes that heading only from a design file (launch `Design: <path>`). Its presence tells the skills the Designer stage is done.
ui: false
---

# Example name

## Abstract

What, why, and for whom (2–5 sentences).

## Requirements

<!-- type: bug — state steps to reproduce, expected behaviour, actual behaviour, environment; a fact nobody gave is `unknown`. Remove this comment. -->

-

## Acceptance criteria

-

## Gates

<!-- What has to be shown before the task passes: at most three. Rules: .seh/references/orchestration.md R13. Ids are never reused. -->
<!-- command: what a command proves (the Implementer picks the command). -->
<!-- source: an original to build from, with its exact links or files. -->
<!-- human: only a person can judge it. -->
<!-- Nothing to check: replace the lines with "- none — <reason>". -->

- G1 command: <what a command has to prove>

## Architectural decisions

Choices and why, not a tutorial.

Paths may appear as constraints (“do not change X”), never as a step list. A name in `depends` must be finished before implementation starts: the configured `done` status in local frontmatter, or, where the status lives in the tracker (`status` ON and the task bound, or a tracker key no local spec holds), the tracker `blocker` status.
