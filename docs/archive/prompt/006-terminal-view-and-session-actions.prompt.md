# Implementation prompt

## Goal

Session tiles with tmux snapshot thumbnails on the 004 canvas, and one live xterm.js terminal at a time over the whole viewport, attached to its tmux session through node-pty, with copy/paste via OSC 52, tmux-held scrollback, full-history search and the session actions. Spec: `docs/archive/features/006-terminal-view-and-session-actions.feature.md`.

## Order

1. Tile and thumbnail: shared ANSI renderer, stored last thumbnail per session (migration), ended-tile states. The thumbnail shows the last lines of the screen (the bottom N lines that fit the 224×96 preview at a legible size), not the whole screen scaled down; colours kept, terminal background token (spec D3, Q17). Refresh method (measured, see spec Architectural decisions): every 2 s one batched `list-panes -F '#{window_activity}'`, then one chained tmux command for all visible changed live panes (`capture-pane -e -p -t <pane>` per pane joined with `;`), not one tmux process per pane. Then the in-app measurement (20 visible tiles at 2 s) to the log; it passes when the 20 tiles refresh within 100 ms per cycle; the 8-per-tick cap only if it exceeds that budget.
2. Open view: single PTY attach in main, data and resize over IPC, size from the viewport; xterm with pinned addons and WebGL fallback; canvas input off while open; attach states (spec D8): "Connecting to <name>…" with aria-busy and input disabled while attaching, an attach failure shows the error Banner with "Retry" and "Back to canvas", WebGL loss falls back silently; screenReaderMode from `app.accessibilitySupportEnabled` plus the toggle in Settings > General (this task creates that section, placed first in the 003 Settings view; value in the 001 `settings` table; 007 adds its checkbox later).
3. Session actions: new, open/return (tile), Back to canvas (capture at close), end (confirm; the session ends as `killed`, 005), rename (tile menu and F2, dialog per spec D21, stored through 005), search entry points.
4. Ended and lost states. Ended (spec D14): while the tmux session and dead pane exist, an `exited` or `killed` session opens the dead pane read-only (bar status "exited (<code>)" or "killed", no "End session…", info Banner, typing does nothing; scroll, copy and history search work). Lost (spec D15): a session whose tmux session no longer exists (also one that ended before) does not attach; the view shows the bar, the message "This session ended and has no live terminal.", the last stored thumbnail rendered larger, and "Open project details" when 014 exists (else the text "Its history is in project details."); focus on "Back to canvas".
5. Clipboard: OSC 52 handler, Shift+drag native selection shortcuts, paste; every copy shows the "Copied" toast (role="status", 2 s, no focus change); the first selection ever shows the copy hint Banner with "Got it", persisted in the 001 UI state so it does not return after dismissal (spec D16).
6. History search panel over `capture-pane`, jump to result.
7. Tests: tmux size matches xterm after open (with `status off` from 005: window = viewport cols × rows), single attach, no capture for off-screen or ended tiles, stored thumbnail after restart, OSC 52 → clipboard, bracketed paste content, search hit off screen, End → dead pane with "killed", removed tmux session → lost view without terminal, attach failure Banner, "Copied" toast and copy hint shown once; manual check list for real mouse, Cmd/Ctrl+click link opening in the system browser, screenReaderMode with assistive technology on and with the Settings toggle.

## New dependencies

- `@xterm/xterm` 6.0.0, `@xterm/addon-fit` 0.11.0, `@xterm/addon-webgl` 0.19.0, `@xterm/addon-search` 0.16.0, `@xterm/addon-web-links` 0.12.0 (exact pins).
- ANSI renderer: own SGR parser, no dependency (colours and wide characters pass through `capture-pane -e -p`, measured).

## Existing code to reuse

- Canvas, workspace frame, tile grid and status/cost slots from 004.
- Shared components: Button, Dialog, Badge, Banner, Field (003); DirectoryField, Tree (004); toast and select. New feature components (not shared): SessionTile, TerminalView, TerminalBar, HistorySearchPanel, NewSessionDialog, RenameSessionDialog (spec D20, D21). The tile footer and the bar each reserve a 56 px cost slot for 015.
- Session backend from 005 (attach command, `capture-pane` access).
- `brainstorming/poc/risk-tests/copy-paste/` (`main.js`, `index.html`, `run.sh`) — working OSC 52 handler and paste; reference only.
- `brainstorming/poc/risk-tests/xterm-scrollback/wheel.js` — wheel → copy-mode check.
- `brainstorming/poc/electron-poc/renderer/renderer.js` — xterm + addons loading, WebGL loss handling.

## What not to change

- tmux server options set by 005 (especially `set-clipboard`).
- Canvas gestures, geometry and grid rules from 004.
- `brainstorming/**`, `docs/prd.md`, `harness.config.json`, `.seh/**`.
