# Implementation prompt

## Goal

The whole renderer has the new minimal look in light and dark, Settings > General has the Theme choice (System default), native parts and terminals follow it, and every screen shows only its primary controls with the rest in one menu per object, meeting the step targets in the spec. Follow the spec's UX/UI decisions section (added by the Designer).

## Order

1. Tokens and theme setting: new token set, the settings value, main `nativeTheme.themeSource`, renderer `data-theme`, applied before first paint.
2. Base components: buttons, fields, menus, dialogs, banners, toasts, badges.
3. Screens: tree, canvas and frames, session tile, open session view, project details, Settings; reduce visible controls into per-object menus.
4. Terminal palette per theme, live recolour of open terminals and previews.
5. Harness theme: resolved light / dark into Claude Code's per-session `--settings` JSON at start and resume; tmux `window-style` from the theme's terminal tokens for every session; on a theme change update tmux and send `CSI ?997;1n` / `CSI ?997;2n` to open terminals.
6. Frame "+" and the empty frame's "New session" button start a session with the default harness without a dialog; "New session..." in the workspace menu keeps the dialog.
7. Tests and the per-screen action checklist.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/styles/tokens.css` — the only place colour literals live.
- `src/renderer/theme.ts` — current `data-theme` switching.
- `src/main/main.ts` — `nativeTheme.themeSource` is set here today.
- `src/renderer/settings/GeneralView.tsx` and the `settings` IPC — where the Theme choice goes and how settings are saved.
- `src/renderer/terminal/TerminalView.tsx`, `src/shared/ansiRender.ts` — terminal palette from `--term-*` tokens.
- `src/main/status/harnessArgs.ts` (`claudeSettingsJson`, `harnessHookArgs`) — the one Claude Code `--settings` JSON; add the theme there.
- `src/main/sessions/sessionService.ts` (start and `resumeSurvivors`) — where harness arguments are built at start and resume.
- `src/main/sessions/tmuxServer.ts` — tmux options for the session.
- `src/renderer/projects/dialogs.tsx` (`Modal`, `Field`, `DirectoryField`) — dialog shell and fields.
- `src/renderer/sessions/SessionTile.tsx` (`menuActionsFor`, `nextMenuIndex`, its menu behaviour) — the base for the one menu behaviour.
- `src/renderer/status/display.ts` (status labels and icon names) and `src/renderer/projects/strings.ts` (`STRINGS`) — status display and UI text.
- `src/renderer/projects/ProjectsView.tsx` (`showRequested`) — opening a session of another project, for the Needs input button.

## What not to change

- Status, cost and orchestration logic in `src/main/**`. Session launch and tmux code change only for the harness theme (Claude Code `--settings` theme, tmux `window-style`, the 997 notification) and the frame "+" / empty-frame "New session" flow; nothing else in how sessions start, attach or resume.
- No harness config file under the user's home is written; no second `--settings` flag.
- `src/shared/canvasLayout.ts` behaviour, unless the reason is logged.
- Status labels and cost texts from 011 and 015.
- Existing accessible names and ARIA; do not weaken existing tests.
- Keyboard shortcuts (task 018).
