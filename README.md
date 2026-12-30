# SE Harness Desktop

Desktop app (Electron) for running several AI agent sessions in parallel. Organize work into projects and workspaces; each session is a terminal running one harness (omp, Claude Code, or Cursor Agent). Sessions keep running in the background, and the app shows each session's status and cost.

## Requirements

- macOS (arm64) or Linux (x64). Windows is out of v1.
- System tmux 3.4 or newer.

## Install

Download the latest stable release: [GitHub Releases — latest](https://github.com/meehow-halas/se-harness-desktop/releases/latest). Test builds are marked prerelease on the Releases page.

macOS builds are ad-hoc signed (not notarized). Full steps: [Install guide](docs/guide/install.md).

Or build from a checkout and install, on macOS or Linux:

```bash
npm ci
```

```bash
npm run install:app
```

To try a checkout next to the installed app, with its own data and tmux server:

```bash
npm run preview
```

Quitting that app ends its sessions. `npm run preview:clean` ends leftover sessions and deletes the test profile (`~/.sehd-dev`).

## Quick start

1. Launch the app and add a project (a folder).
2. Create a workspace in the project and pick its default harness.
3. Start a session. It opens as a terminal.
4. Close the view at any time; the session keeps running. Reopen it from the sidebar.
5. Watch status, unread marks and cost in the sidebar and the tray.

Step-by-step: [Getting started](docs/guide/getting-started.md).

## Key features

- [Projects and workspaces](docs/guide/projects-and-workspaces.md) — organize work, default harness per workspace.
- [Sessions](docs/guide/sessions.md) — terminal sessions that run in the background.
- [Harnesses](docs/guide/harnesses.md) — omp, Claude Code, Cursor Agent.
- [Status and unread](docs/guide/status-and-unread.md) — per-session status, rolled up to workspace and project.
- [Costs and usage](docs/guide/costs-and-usage.md) — cost per session, pricing source.
- [Notifications](docs/guide/notifications.md) — desktop notifications, badge, tray icon.
- [Session archive](docs/guide/session-archive.md) — archive and restore sessions.
- [Orchestration](docs/guide/orchestration.md) — agents that start child sessions.
- [Working with SE Harness](docs/guide/se-harness.md) — SE Harness skills and fanout ([SE Harness](https://github.com/meehow-halas/se-harness)).
- [Keyboard shortcuts](docs/guide/keyboard-shortcuts.md) — shortcuts and command palette.
- [Settings](docs/guide/settings.md) — general, harnesses, notifications, prices, theme.
- [Troubleshooting](docs/guide/troubleshooting.md).

## Documentation

- [Guide index](docs/guide/index.md) — all user and developer guides.
- [Product requirements](docs/prd.md) — purpose, scope, non-goals, constraints.

## Development

See [Development guide](docs/guide/development.md) for setup and scripts. Architecture, tests and contributing: [Guide index](docs/guide/index.md).
