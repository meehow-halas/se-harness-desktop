# Harnesses

A harness is the terminal program a session runs. The app supports:

| Harness | Command on `PATH` | Built-in profile | Minimum version |
|---|---|---|---|
| omp | `omp` | Yes | 19.4.2 |
| Claude Code | `claude` | Yes | 2.1.326 |
| Cursor Agent | `cursor-agent` | Yes | None (tested list only) |

A session started on omp older than 19.4.2 runs, but cannot be resumed. The app uses the version it read at its last start or profile edit; restart the app after you change your omp version.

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

## Tool activity

**Settings > Sessions > Tool activity** controls what sessions started or resumed by the app print. omp and Claude Code each have their own value; changing one does not change the other. A running session keeps its view. Cursor Agent sessions do not change.

### omp

The app passes the keys in a per-session `--config` file in its own data folder.

| Value | Tool activity keys the app sets | In the session |
|---|---|---|
| Detailed | none | Your own omp display settings apply. |
| Concise (default) | `display.toolActivity: concise`, `hideThinkingBlock: true` | One row per tool call. **Ctrl+O** shows or hides the tool details. |
| Hidden | `display.toolActivity: hidden`, `hideThinkingBlock: true` | No tool rows. **Ctrl+O** does not show them. |

In Concise and Hidden, **Ctrl+T** shows thinking, and these two keys override your own values in the app's sessions only. If the file cannot be written, the session starts without it.

When you press **Ctrl+T**, omp itself saves your choice (`hideThinkingBlock`) in your omp config (`~/.omp/agent/config.yml`), so it also applies to omp outside the app and to Detailed sessions.

### Claude Code

The app passes `viewMode` in the per-session `--settings` argument.

| Value | What the app sets | In the session |
|---|---|---|
| Detailed | no `viewMode` | Your own view settings apply, including a saved `/focus`. |
| Concise (default) | `viewMode: "default"` | Normal view with shortened tool output, also if you saved `/focus` or `verbose`. |
| Hidden | `viewMode: "focus"` | Focus view: each prompt, a one-line summary of tool calls with edit counts, and the final response. |

**Ctrl+O** opens the full transcript and back with every value.

### Claude Code runs fullscreen

Every Claude Code session the app starts or resumes uses Claude Code's fullscreen renderer (`CLAUDE_CODE_NO_FLICKER=1`), also if you saved `tui: "default"`: the input stays at the bottom, the mouse works and memory use stays flat. Claude Code draws its own screen, so:

- The mouse wheel scrolls inside Claude Code.
- The terminal keeps no scrollback of the conversation. **Search history** and the [session archive](session-archive.md) hold only what was on the terminal before Claude Code started and its last screen. To read the conversation, use **Ctrl+O** or resume the session.

Claude Code's own screen reader mode and `CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN` keep the classic renderer.

Back to the [guide index](index.md).

## Sources

- src/main/harness/profiles.ts
- src/main/harness/versions.ts
- src/main/harness/service.ts
- src/main/harness/probe.ts
- src/main/status/harnessArgs.ts
- src/main/status/ompOverlay.ts
- src/renderer/harnessChoices.ts
- src/renderer/settings/HarnessesView.tsx
- resources/adapters/omp.json
- resources/adapters/claude-code.json
- resources/adapters/cursor.json
