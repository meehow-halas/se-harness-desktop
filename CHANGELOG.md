# Changelog

## [Unreleased]

### Changed

- 015-cost-presentation (2026-12-02): Cost presentation: cost slots in tree, frame, tiles and project details, breakdowns, Settings > Prices dialog with shipped price line
- 014-session-archive (2026-12-02): Session archive: soft-deleted sessions, workspaces and projects listed in project details with stored output viewer, hard project delete with Cursor hook cleanup
- 013-usage-collection-and-pricing (2026-12-01): Usage collection and pricing: usage records from Cursor stop, Claude Code statusline and omp estimate; versioned price table with overrides, 015 aggregates, reprice and remove-override actions, Settings > Prices
- 006-terminal-view-and-session-actions (2026-12-01): Terminal view and session actions: tiles with thumbnails, open terminal view, new/rename/end session, history search, copy/paste, links, screen reader toggle
- 009-claude-code-and-omp-status-adapters (2026-12-01): Claude Code and omp status adapters: hook-based status mapping, 10 s trust check, 60 s idle rule, settings/hook injection, status published to the renderer
- 008-status-endpoint (2026-12-01): Status endpoint: unix socket server with per-session tokens, event bus, request/response framing and the sehd-hook helper
- 005-tmux-session-backend (2026-12-01): tmux session backend: sessions table (migration v4), dedicated tmux server, start/end/rename, pane-died/session-closed/reconciliation exit detection, attach command and capture-pane
