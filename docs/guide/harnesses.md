# Harnesses

A harness is the terminal program a session runs. The app supports:

| Harness | Command on `PATH` | Built-in profile | Minimum version |
|---|---|---|---|
| omp | `omp` | Yes | 19.4.0 |
| Claude Code | `claude` | Yes | 2.1.326 |
| Cursor Agent | `cursor-agent` | Yes | None (tested list only) |

Cursor Agent is work in progress. It is hidden from the harness choice for new projects, workspaces and sessions. A profile that already uses it stays listed. Its status detection may be less accurate. Unverified: its current state in release builds.

## What you must install

1. The harness itself, so its command runs in a terminal (`omp`, `claude` or `cursor-agent`).
2. tmux 3.4 or newer.

The app finds each command on your `PATH` and reads its version.

## Check the harness status

1. Open **Settings > Harnesses**.
2. Each profile shows one status:
   - **Ready**: found, version meets the minimum.
   - **Warning**: found, but below the minimum version (or Cursor Agent, which has not been tested).
   - **Unavailable**: command not found on `PATH`.

## Harness profiles

In **Settings > Harnesses** you can:

- **Edit** a profile: **Name**, **Command**, **Arguments (one per line)**, **Model argument template**, **Initial prompt argument template**.
- **Set as default**: the default is used for new projects.
- **Delete**: choose a replacement profile first.
- **Restore built-in profiles** (from the page's action menu).

The app does not write to your harness config files (for example `~/.claude` or `~/.omp`). Status hooks are passed to each session at start.

Back to the [guide index](index.md).

## Sources

- src/main/harness/profiles.ts
- src/main/harness/versions.ts
- src/main/harness/service.ts
- src/main/harness/probe.ts
- src/main/status/harnessArgs.ts
- src/renderer/harnessChoices.ts
- src/renderer/settings/HarnessesView.tsx
- resources/adapters/omp.json
- resources/adapters/claude-code.json
- resources/adapters/cursor.json
