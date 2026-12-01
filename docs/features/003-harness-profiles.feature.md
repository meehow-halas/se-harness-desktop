---
id: 003-harness-profiles
title: Harness profiles
status: implemented
type: feature
depends: [001-app-foundation]
relates: [004-projects-and-workspaces, 005-tmux-session-backend, 006-terminal-view-and-session-actions, 009-claude-code-and-omp-status-adapters, 010-cursor-status-adapter, 013-usage-collection-and-pricing, 016-agent-session-orchestration]
tracker:
ui: true
---

# Harness profiles

## Abstract

A harness is the terminal program a session runs (omp, Claude Code, Cursor Agent). Users need saved profiles for them so projects, workspaces and sessions can pick one, and the app needs to know each tool's path and version before it starts a session. This feature adds profiles, built-in defaults for the three v1 harnesses, and the minimum-version checks for the harnesses and tmux.

## Requirements

- A harness profile stores: name, command, arguments, environment variables, icon, optional default model, model argument template, initial prompt argument template, status adapter (v1: `hooks`), usage adapter, and the resolved CLI path.
- Argument templates: the model template (for example `--model {model}`) is used when a session or the profile gives a model; the initial prompt template (for example `{prompt}`) passes a first prompt to the harness (used by 016). Each `{…}` value becomes exactly one argument, never interpreted by a shell. An empty template means the harness cannot take that value. Built-in templates, from `--help` of Claude Code 2.1.326, omp 19.4.0 and Cursor Agent 2026.12.01-2cce722 (checked 2026-12-01): model `--model {model}` and initial prompt `{prompt}` (a positional prompt that starts an interactive session) for all three. Known parsing traps, settled by the 016 live check: a prompt that starts with `-` may be read as an option, and omp reads a leading `@` as a file to include.
- Built-in profiles for omp, Claude Code and Cursor Agent are created on first start; users can create, edit and delete profiles.
- When a profile is created or its command changes, the app resolves the command path (`which` on the imported PATH from 001) and stores it, so later starts do not depend on PATH.
- Version check at app start and on profile create/edit, from `--version`:
  - tmux minimum 3.4 on all platforms. Missing or older tmux blocks session start, with a message and the update command (Homebrew / apt).
  - Claude Code minimum 2.1.326, omp minimum 19.4.0. Below minimum: a warning on the profile; the harness stays usable. Equal or newer: no warning.
  - Cursor Agent has no minimum: a version that is not on the tested list shows a warning on the profile only, not blocking (the 010 rule). The list holds exact version strings as the tool prints them (for example `2026.11.22-e9042b2`) and is a configuration list in the 010 adapter config file `resources/adapters/cursor.json`.
- A profile whose command cannot be found is shown as unavailable, with the reason.
- A profile in use by a project or workspace cannot be deleted without choosing a replacement. Projects and workspaces reference the profile, not a copy of it; on delete the chosen replacement becomes their profile (as 004).
- The omp profile has a `provider` field (for example `anthropic`), editable in Settings > Harnesses in the profile form; 013 takes the provider of omp usage records from it (Q3).

## Acceptance criteria

- First start creates the three built-in profiles with resolved paths when the CLIs are installed.
- Creating a profile with a command not on PATH shows it as unavailable.
- With tmux 3.3 (stubbed `--version`), starting a session is refused with the update message; with 3.4 it is allowed.
- A Claude Code or omp version below its minimum shows a warning; equal or newer shows none. A Cursor Agent version whose exact string is not on the tested list (`resources/adapters/cursor.json`, 010) shows a warning on the profile, not blocking; a version on the list shows none. The check uses the version printed by the tool, not a hardcoded value.
- Profiles persist across restarts.
- Editing the `provider` of an omp profile in Settings > Harnesses saves it, and the value persists after restart (Q3).
- The model and initial prompt templates are stored with the profile; a value with spaces, quotes or `$` substituted into a template reaches the harness as one unchanged argument (checked through 005 spawn).
- Deleting a profile used as a project or workspace default asks for a replacement first.
- "Restore built-in profiles" recreates the three built-in profiles with resolved paths; changing a profile's command resolves the path again and stores the new one.
- UX: Settings > Harnesses lists each profile with icon, name, command and a text status badge (Ready / Warning / Unavailable).
- UX: An unavailable profile shows the reason text in its row and stays editable and deletable.
- UX: A below-minimum harness shows a warning badge with detected and minimum versions; the profile remains selectable.
- UX: With tmux missing or < 3.4 a banner shows the detected version, the required 3.4 and the Homebrew / apt command with a Copy button, and session-start controls are disabled with that reason.
- UX: Deleting a profile used by a project or workspace shows a dialog naming the users and keeps the delete button disabled until a replacement is selected.
- UX: Create/edit form shows inline field errors and Save is disabled while name, command or (for the omp profile) provider is empty; the form has a Provider field directly after Command and before Arguments, with helper text "Used to price usage when the harness does not report its provider (omp)." and, when a required provider is empty, the inline error "Enter a provider, for example anthropic."; the field is editable on every profile.
- UX: All dialogs trap focus, close on Esc, and return focus to the opening control; every form field has a visible label.
- UX: Status (Ready/Warning/Unavailable) is conveyed by text or icon, not by colour alone.
- UX: If no profiles exist, the list shows "No harness profiles" with "New profile" and "Restore built-in profiles" actions.

## Architectural decisions

- Minimum versions are the tested versions (requirements.md §9, decision 2026-11-30); tmux < 3.4 crashes the tmux server on copy on macOS (open-risks.md pt 16), hence a block, not a warning.
- Versions table and dialog patterns live in data/config, not scattered in code, so updates do not need code changes.
- Resolved CLI path stored in the profile (open-risks.md pt 14).
- Cursor's `cursor_version` from `sessionStart` is handled in 010, not here.

## UX/UI decisions

- Location: Settings > Harnesses (list + detail). Not a dedicated window; session-start surfaces reuse it. 003 creates the Settings view itself (section navigation, no tabs); later features add sections in the order General (006), Notifications (012), Harnesses, Prices (015).
- List: one row per profile: icon, name, command, resolved path (truncated, full in tooltip), status badge (Ready / Warning / Unavailable). Sorted built-ins first, then by name. Primary button "New profile".
- Edit/Create: modal form: name, command, provider (text, required for the omp profile, optional otherwise; example "anthropic"; helper text "Used to price usage when the harness does not report its provider (omp)."; error "Enter a provider, for example anthropic."; editable on every profile), arguments, environment variables (key/value rows, add/remove), icon, default model (optional), model argument template and initial prompt argument template (optional, monospace, helper text "{model} / {prompt} is replaced by one argument."), status adapter (select, only `hooks`), usage adapter (select). Resolved path read-only. Inline validation under fields; Save disabled until name, command and (for omp) provider are non-empty.
- Command check: on command blur and on Save resolve path and run `--version`; spinner in row while pending; result in form (path + version, or reason).
- States: loading (skeleton rows); empty ("No harness profiles", "New profile", "Restore built-in profiles"); unavailable (row dimmed, badge "Unavailable", reason e.g. "Command not found on PATH", still editable and deletable); warning (badge "Warning", "Version X is below the minimum Y", not blocking); success ("Profile saved").
- tmux: blocking banner at top of Settings > Harnesses and in session-start flow when tmux missing or < 3.4: detected version, required 3.4, update command (brew install tmux / sudo apt install tmux) with Copy button; session start controls disabled with the reason.
- Delete: confirmation dialog. If used by a project or workspace, list the users and require choosing a replacement profile; destructive button disabled until chosen. Unused: simple confirm. Cancel is default focus.
- Keyboard/focus: dialogs trap focus, Esc cancels, Enter submits, focus returns to trigger on close; on validation failure focus moves to first invalid field; rows reachable by Tab, Enter opens edit.
- Accessibility: status not by colour alone; banners role="alert" for blocking tmux banner, badges role="status"; contrast 4.5:1; targets ≥ 24px; labels bound to inputs; icons have text alternatives.
- UI text: short plain English; error = what happened + what to do. Strings centralized (no i18n lib).
- Reuse: no design system exists; build shared Button, Dialog, Badge, Banner, Field components in the renderer for later features.
