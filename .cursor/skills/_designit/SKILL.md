---
name: _designit
description: Run the Designer once to design UX/UI before the spec and write a design file, or (on "learn conventions") to write the project's UX conventions file. Use when any conversation turns to UI: a screen, flow or interface to design; a review of a screen; a UX question; a change to a flow or its states; layout or visual questions; or the project's UI conventions to capture. Applies even without naming the skill; also when the user runs /_designit. Offers /_planit with the design file; does not start it.
disable-model-invocation: true
---

# /_designit

UX/UI design only, before the spec. Launch the Designer once. It writes one design file, `docs/designs/<slug>.design.md`, in the repo. Do not touch the tracker, write a spec, prompt, or log, or use git. Do not launch Architect, Implementer, Consultant, or Reviewer. When it finishes, offer `/_planit` with the file; do not start it. Exception: the conventions mode (see **Learn conventions**) writes `docs/designs/ux-conventions.md` and offers nothing.

Do not invent CLI commands.

Stops (not questions) are one line:

```text
BLOCKED: <what stopped> — <what the user or another skill must do>
```

Shape: `.seh/references/BLOCKED.md`.

## Guard

Before any work, R8 applies (`.seh/references/orchestration.md`): the four checks in that order; the first failing check stops the run.

In a workspace root (`seh.workspace.json` here) select the project first and run the guard for it: R10 in `.seh/references/orchestration.md`. The design file belongs to one project: `docs/designs/` and a `Design:` path are in its directory. A request for several projects is several requests. In the offered commands write the file as `<project dir>/docs/designs/<slug>.design.md`: that path selects the project; `Design:` in a launch stays relative to the project.

Orchestration: follow `.seh/references/orchestration.md` (R1–R10, X1–X5). The rules below add to it.

Plain language: X5 in `.seh/references/orchestration.md` applies to everything you tell or ask the user.

## Mode

R1 and R2 apply. Definitions: PRD Modes (also in the Designer file). The design file is written in `agents.contentLanguage` (the Designer’s job).

## Learn conventions

If the user asks to learn the project's UX conventions (in any language, for example "learn conventions"; the file is `ux-conventions`), this is the conventions mode, not a design. Launch the Designer once with `Conventions file: docs/designs/ux-conventions.md` instead of `Design file:`, plus `Mode`, `Conversation language`, and `User approval:` as below. Iterating on an existing file is allowed. No slug, no sentence-to-design. Report the path, `status`, the number of rules, and where the project differs from the accessibility rules `ux-a11y` (written / proposed); say that nothing in a task tracking system such as Jira was touched. Do **not** offer `/_planit` or `/_runit` in this mode. Skip **Resolve the input** and the design-file steps below.

## Resolve the input

One call is one design file. The user gives either:

- a sentence (new design): choose a short kebab-case `<slug>` from it; if `docs/designs/<slug>.design.md` already exists, ask for another short file name (slug) (or, in `autonomous`, append `-2`, `-3`, …); or
- an existing design file (path or slug): iterate on it. Read it first; a missing file is `BLOCKED: design file <path> not found — give an existing path or a sentence`.

Several requests in one call: design the first, tell the user to run the skill again for the rest. No fan-out, no brainstorm round, no `ux-a11y` pack. Do not write the file yourself (one exception: the `status:` line in **Critic step**).

## Launch Designer once

Follow R4 for the live Designer file (`<agentsDir>/designer.md`) and pass the R3 payload: `Design file: docs/designs/<slug>.design.md`, `Mode:`, the user request (a sentence, or the existing file to iterate on), and `Conversation language:` always. `User approval:` goes in only under X2.

The Designer works in the launch checkout, with no git and no worktree. R5 applies.

## Critic step (after the draft)

Runs in every mode. A Designer launch without `Critique:` leaves the file `draft` in every mode; it becomes `ready` only after this step. Run it once per draft, after a Designer launch on a design file (not conventions) that wrote the file: the Designer finished, or in `interactive` stopped only to ask the user to accept the draft. Any other `BLOCKED:` or `Q<n>`: R5 first, no critique of an unfinished design. A launch that already carried `Critique:` gets no new critique.

Launch the critic: follow R4 for the live `<agentsDir>/critic.md`, pass `Design file: docs/designs/<slug>.design.md` and `Conversation language:` (R3). The critic has no Designer context and writes nothing.

- `critical` / `autonomous`: on `VERDICT: revise`, launch the Designer once more on the same file with `Design file:`, `Mode:`, `Conversation language:` and `Critique:` (the report quoted verbatim). Then read the status again (R6); the Designer sets it. On `VERDICT: ready`, set the file's frontmatter `status:` to `ready` yourself: change only that line, nothing else in the file (the one exception to *Do not write the file yourself*), read it back, and end the step.
- `interactive`: show the critic's report to the user together with the draft and the Designer's question; do not launch the revision on your own. The next Designer launch for this file carries `Critique:` (the report verbatim) and, under X2, `User approval:` with the user's reply; that launch sets the status (**Critique round** in the Designer file), whatever the verdict. Do not set the status yourself in `interactive`.

Do not launch a second critique for the same draft.

## After the Designer finishes

Read the path and the `status` (`draft` or `ready`) from the file the Designer wrote (R6), then report them with the number of design decisions (`D<n>`) and of design checks the finished screens must pass (`UX:`), the critic's verdict, any `must` item left open (why the file is still `draft`), and any open questions. Say that nothing was read from or written to a task tracking system such as Jira.

Offer the next step. Do **not** start it:

- `/_planit "<request>" docs/designs/<slug>.design.md` — writes the task description (spec), with the screens and behaviour taken from this design
- `/_runit "<request>" docs/designs/<slug>.design.md` — everything from here: task description, building it and checking the result

Do not call tracker scripts or git scripts.
