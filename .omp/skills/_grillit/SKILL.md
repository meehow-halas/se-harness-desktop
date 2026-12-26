---
name: _grillit
disable-model-invocation: true
description: CRUD brainstorm members, build app context, and run a consult round. Use when the user wants a panel of personas or a second opinion on a plan, even without naming the skill; also when the user runs /_grillit, or when Architect /_planit needs a persona round.
---

# /_grillit

Members, app context, and a consult. Orchestrate the round. Do **not** role-play personae or the facilitator. Do not put a facilitator in `agents/`. Do not invent CLI commands. `/_setit` does not edit members.

Orchestration: follow `.seh/references/orchestration.md` (R1–R10, X1–X5). The rules below add to it.

Plain language: X5 in `.seh/references/orchestration.md` applies to everything you tell or ask the user. Say what a persona round is when it helps: made-up users give their opinions, then the Architect (the role that writes task descriptions) decides.

Stops (not questions) are one line:

```text
BLOCKED: <what stopped> — <what the user or another skill must do>
```

Shape: `.seh/references/BLOCKED.md`.

Reply language: R1 in `.seh/references/orchestration.md` applies.

Templates live under `.seh/brainstorm/` (package `brainstorm/`): `member.md`, `persona-output-format.md`, `facilitator.md`, `report-template.md`, `app-context.md`. Live member files and app context go under **every** `brainstormDir` in `.seh/references/hosts.json`. Config is the source of truth; regenerate those files from config. Do not keep live members under `.seh/` (install replaces that tree).

---

## Guard

Before any work, R8 applies (`.seh/references/orchestration.md`): the four checks in that order; the first failing check stops the run. This skill launches the Architect, so check 4 applies.

In a workspace root (`seh.workspace.json` here) select the project first and run the guard for it: R10 in `.seh/references/orchestration.md`. This skill works on **one** project per call (**Workspace**).

---

## Workspace

Only in a workspace root (R10). One project per call: its `harness.config.json`, `docs/` and `agents.brainstorm`. Live files are kept apart per project: members in `<brainstormDir>/members/<project>/<id>.md` and app context in `<brainstormDir>/app-context/<project>.md`; use these paths wherever this skill names the single-project ones, and never read or delete another project's files. Settled records go to the project's `docs/brainstorm/`. `agents.brainstorm.model` is shared: write a confirmed change into **every** project's config, or, when the user chose local, into the root `harness.config.local.json`. `consult` and `members` stay per project.

With `artifacts` instead: a confirmed `model` is written once, to the shared `harness.config.json`, or, for only me, to the root `harness.config.local.json`; `consult` goes where the user picks (X4: all projects, this project, only me, only me in this project); `members` go to the project's `harness.config.project.json`.

The Architect launch carries `Project:` and `Project dir:`.

---

## This host

Read `.seh/references/hosts.json`. If this session has a host command line `Host: <id>` naming a row in that table, that is this session’s host `id`. A host command writes that line, and it wins because a host may also load skills from another host’s `skillsDir` (OpenCode reads `.claude/skills`; OMP reads `.claude/skills`, `.opencode/skills` and `.agents/skills`). Otherwise find the rows whose `skillsDir` contains the `/_grillit` skill that loaded. One row: that is the host. More than one row (a shared directory such as `.agents/skills`, which other tools read too, or `.claude/skills` read by OpenCode or OMP): the directory does not decide it. Use the row for the tool you are running in (you know which one), and if you are not sure, ask the user once which coding assistant they are using (the host), listing the row `id`s. Use that row’s `agentsDir` and `brainstormDir`. If no row matches:

```text
BLOCKED: this skill is not in a hosts.json skillsDir — run /_setit
```

---

## Intent

From the user message. Ask **one question** if it is unclear. Do not dump a menu. Mode for the Architect: R2 (`autonomous` when the user asked for work without questions, in any language).

| Intent | Do |
|--------|----|
| Members CRUD | Create, edit, or remove members. List if they ask. |
| App context | Build or update `app-context.md` in every `brainstormDir`. |
| Direct consult | A question or a spec. Threshold does **not** apply. |
| During specification | `/_planit` or Architect inside `/_runit` asked for a round. |

This skill does not start because `/_runit` decided to. `/_runit` never starts a round by itself.

---

## Config shape

`agents.brainstorm` in `harness.config.json`. `/_setit` does not write members or the brainstorm model. Read it through `.seh/scripts/config` (X4). `consult` and `model` may also be the user’s own: when writing either, ask project or local (with `artifacts`: see **Workspace**) (X4; one question per key). `members` is always written to `harness.config.json`.

| Key | Role |
|-----|------|
| `consult` | `any` \| `significant` (default if unset) \| `broad` |
| `model` | Map keyed by host `id`. One string per host for every persona turn and the facilitator. No per-persona model. Suggest that host’s `modelSuggest.brainstorm` when asking. |
| `members` | Array of `{ id, description, identity, cares, dislikes }`. `identity` / `cares` / `dislikes` are string lists. |

Do not add a facilitator (or any brainstorm runner) to `agents.roles`.

`agents.brainstorm.model` must have a non-empty string for every `id` in `hosts.json`. A JSON string is not a map. Do not copy another host’s model.

**Per-host confirm.** For each host in `.seh/references/hosts.json` (table order), prefill `agents.brainstorm.model[<host.id>]` from that row’s `modelSuggest.brainstorm` when present, show the default model id (persona and facilitator turns share this one string), then **one question per host**: whether to change it. Skip / no = accept. Yes = one reply with the new model id. Write the map before a round when every host is confirmed.

**Question wording.** Frame as **change**, not “keep this model?”. After showing the default id, use helper text in this shape:

```text
Change the AI model that plays the personae (made-up users) in <host label>? Reply skip or no to keep <default id>. Reply yes with the new model id (its exact technical name, written like <default id>) in one message.
```

**Reply mapping.** Accept default: `skip`, `no`, `nie`, empty, or clear keep intent. New id: `yes`, `tak`, `change`, or the new id alone. If you mistakenly asked to “keep” and the user answered like accept (e.g. **tak** with no id), keep the default.

**Legacy string.** If `model` is a string, prefill every host `id` with that string, then **per-host confirm** (mention `modelSuggest.brainstorm` in helper text when it differs from the prefill).

**Missing host key.** Same **per-host confirm** when the table has an `id` the map does not; prefill from `modelSuggest.brainstorm` when present.

If a round needs a model and `agents.brainstorm.model[<host.id>]` is missing or empty:

```text
BLOCKED: brainstorm model missing for host <id> — finish model map in /_grillit
```

---

## Members CRUD

Live files: `<brainstormDir>/members/<id>.md` for **every** `brainstormDir` in `.seh/references/hosts.json`, generated from `.seh/brainstorm/member.md` plus the member object. Fill `{{id}}`, `{{description}}`, and bullet lists for `identity`, `cares`, `dislikes`. After create, edit, or remove: **regenerate** those files from config. Do not hand-edit generated member markdown. On remove, delete the file in every `brainstormDir` and drop the object from `members`.

**Create — first member in this project** (no `members` yet, or the array is empty). Ask once, one question at a time:

1. How often to ask the personae (made-up users; consult threshold): `any` change users can see / `significant`: changes that are hard to undo or change how the product is used / `broad`: only big ones, such as a new part of the product. Default if they skip: `significant`. Write `agents.brainstorm.consult`.
2. Model for persona and facilitator turns. If `model` is already a complete map with every host `id`, reuse it. Otherwise use **per-host confirm** from above and write `agents.brainstorm.model` as a map keyed by host `id`.

Later creates reuse those keys. Do not ask again unless the user is changing them here (not in `/_setit`). A model change is one cell `(host)` unless the map is incomplete.

Then ask for a short name (`id`), a one-line `description`, who they are (`identity`), what they care about (`cares`) and what they dislike (`dislikes`), one question at a time. Append to `members` and write the markdown.

Members are markdown personae, not `@`-targets and not seh roles.

---

## App context

Path: `<brainstormDir>/app-context.md` in every `brainstormDir`. Skeleton: `.seh/brainstorm/app-context.md`. Write the same confirmed body to each copy.

Build from the repo: one-line `product`, `agents.docs`, README, and those docs. App context is a short description of the product that the personae read; say so. State inferences so the user can object. Gaps: **one question at a time**. Show the proposed file. Write only after the user confirms.

A consult needs this file ready in **this host’s** `brainstormDir`. If it is missing there or the user has not confirmed it:

```text
BLOCKED: app context is not ready — finish app context in /_grillit
```

---

## When to consult during specification

`/_planit` or Architect inside `/_runit` stops and asks this skill. They do not interview personae.

Consult **on its own** (without the user naming a question) only when there are **at least two** members **and** the work passes `agents.brainstorm.consult`:

- `any` — every user-visible change
- `significant` (default if unset) — hard to reverse, or changes how the product is used
- `broad` — new module, onboarding, pricing, navigation rebuild

If that bar is not met and they did not ask for a direct consult, do not run a round.

---

## Direct consult

Needs a ready app context and **at least one** member. Threshold does not apply.

If the user names members, ask those. Otherwise ask every member.

If there are no members:

```text
BLOCKED: no brainstorm members — create a member in /_grillit
```

Then run the round with the question or spec as **material**.

---

## Round

Split:

```text
material (spec or question)
    → each persona, alone, without Architect context
    → facilitator collates, without scoring or picking a winner
    → Architect receives PART A and decides
```

1. Ready app context (or stop and finish it).
2. **Persona turns.** Isolated one-shot per member. Parallel when the runtime allows. Launch prompt = this host’s member file (`<brainstormDir>/members/<id>.md`) + `.seh/brainstorm/persona-output-format.md` + this host’s app context + material. Pass `Conversation language: <name>` always (R1; personae are launched like agents). Model: `agents.brainstorm.model[<host.id>]` for this host (see **This host**), passed as the model of that subagent launch (the launch’s model parameter, in this host’s id format). On a `codex-toml` row the Codex docs name no per-launch model parameter; they say a model can be requested in the launch prompt, so open the launch prompt with `Use model <id>.` and say in your reply that the coding assistant may ignore this model choice (not confirmed). Persona members are brainstorm files, not agent files, so an agent file `model` does not apply to them. Elsewhere, do not rely on the launching session’s model. If that key is missing, stop with the brainstorm-model `BLOCKED:` above. Tools: Read only. No git. No spec edits. Personae do not see each other, Architect notes, `Q<n>` leanings, or a “corrected” spec.
3. **Facilitator** when two or more members were asked: isolated one-shot from `.seh/brainstorm/facilitator.md`. Input = persona replies + `.seh/brainstorm/report-template.md`. Same model (`agents.brainstorm.model[<host.id>]`). Read only. Do not write a file. Do not read the spec to correct anyone. One member → that reply **is** PART A; skip the facilitator.
4. **Architect** with **PART A only** plus the material. Follow R4 for the live Architect file (`<agentsDir>/architect.md`). Do not pass persona transcripts. Pass the R3 payload: `Mode:` from intent (R2; default `interactive`) and `Conversation language:` always. R5 applies if it stops. Architect decides on every blocker, conflict, and gap. Agreement among personae is not required and is not proof. A persona opinion is not user approval.
5. Show the Architect’s decisions. The user resolves leftover conflicts. Do **not** hide a blocker the Architect rejected.
6. **Interactive:** write `docs/brainstorm/<slug>-<YYYY-MM-DD>.md` only after the user confirms the round. Use the settled-record section of the report template. Leave out persona replies and PART A. **Critical/autonomous:** Architect consumes PART A; do **not** write that file.
7. One round unless the user asks for another, and then only for what changed.

Do not paste persona transcripts back into the chat or into the Architect launch. If every persona says almost the same thing, that is a weak set — the facilitator flags it under review quality.

Settled records stay files under `docs/brainstorm/`. They are not the task tracker.

---

## Save (with `artifacts`)

Orchestration R10 **Saving seh files**: after the last write of this run, `.seh/scripts/commit-artifacts --project <name> -- <paths>` once per project whose files changed: its `harness.config.project.json`, `docs/brainstorm/` record and what the Architect wrote. A changed shared `harness.config.json` goes in the first call only, with `--message` naming the change (when no project file changed, one call with the selected project); local config files never. Member files and app context in the root are not listed. “Commit” under **Do not** is about project code.

## Do not

- Role-play a persona or the facilitator in this skill.
- Copy facilitator templates into any `agentsDir` or `agents.roles`.
- Interview personae from Architect, Designer, Implementer, Consultant, or Reviewer.
- Hand-edit generated member markdown.
- Touch `agents.roles` for a brainstorm model.
- Copy one host’s brainstorm `model` onto another host’s launch.
- Write persona transcripts into the settled record.
- Start a second round unless the user asks.
- Commit.
