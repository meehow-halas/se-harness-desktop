# Orchestration

An agent running in one session can start child sessions in its own workspace, read their state, and wait for them. The orchestrator is woken when a child finishes a turn.

## Which harnesses

- Claude Code and omp can orchestrate.
- Cursor Agent cannot (work in progress).
- Unverified: wake delivery into an omp session. The PRD lists it as not yet verified, so omp orchestration stays off until it is.

## Commands the agent uses

The agent runs the `sehd` helper, which is available inside sessions (Unverified: how it is put on `PATH` for each session):

- `sehd session start --prompt TEXT [--name NAME] [--harness PROFILE_ID] [--model MODEL]`
- `sehd session list`
- `sehd session get ID`
- `sehd session wait [--timeout SECONDS]`

`session wait` accepts at most one day.

## Limits

- **Max child sessions per orchestrator** (Settings > Sessions > Agent orchestration). Default 10, maximum 10. Applies to new sessions only.

## Wake on turn end

- A child that reaches **Idle** or **Error** wakes its orchestrator.
- **Needs input** does not wake the orchestrator.
- After an app restart with live children, a restart event is sent.

Back to the [guide index](index.md).

## Sources

- resources/bin/sehd
- src/main/orchestration/commands.ts
- src/main/orchestration/wake.ts
- src/main/orchestration/turns.ts
- src/main/orchestration/agentLinks.ts
- src/shared/orchestration.ts
- src/renderer/settings/SessionsView.tsx
- src/renderer/sessions/orchestrationView.ts
