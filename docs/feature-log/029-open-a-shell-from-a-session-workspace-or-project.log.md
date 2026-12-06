# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-06 | architect | user decision | Q1: (b) in-app shell, not the OS terminal; plus a project scope (cwd = project.directory), same mechanism. |
| 2026-12-06 | architect | user decision | Q2: user approved title, spec and prompt: "Yes, save it". |
| 2026-12-06 | architect | spec | First spec and prompt; status todo.<br>Shell per session/workspace/project, tmux name derived from scope id, no DB migration.<br>No SEHD_* env, not a session (no status/cost/sehd); ends with scope archive/delete; ui: true -> Designer next. |
| 2026-12-06 | designer | user decision | Q3: user approved the UX proposal: "Yes, approve UX". |
| 2026-12-06 | designer | design | D1: shell panel under the session terminal, hidden by default, splitter — keeps the agent visible.<br>D2: workspace/project shell full-body with Back — no session terminal to share with.<br>D3: entries in session/workspace/project menus, bar button, palette — positions in the non-destructive group.<br>D4: focus into shell, Hide keeps process, reattach after relaunch — no new shortcut.<br>D5: no directory → disabled with reason, palette omitted.<br>D6: missing dir → alert banner naming path, nothing started.<br>D7: Starting shell… status; failure banner with Try again.<br>D8: exit → read-only terminal + Start new shell, no auto-restart.<br>D9: no badge/cost/unread — not a session.<br>D10: region label, keyboard splitter, 24px targets, tokens, SR via TerminalView.<br>D11: strings in projects/strings.ts and ui/strings.ts. |
