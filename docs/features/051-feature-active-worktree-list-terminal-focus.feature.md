---
id: 051-feature-active-worktree-list-terminal-focus
title: "Active worktree list with terminal focus"
status: todo
type: feature
depends: []
relates: [046-feature-files-open-in-terminal]
tracker:
ui: true
---

# Active worktree list with terminal focus

## Abstract

Engineers run agent sessions on git worktrees, but the app does not show which worktrees of a repository are active. This adds a third tab, "Worktrees", on the session screen next to Terminal and Files: a read-only list of the repository's active worktrees. Clicking an item opens the session's Terminal on that worktree's directory, reusing the "Open in terminal" behaviour of 046. Source idea: `docs/backlog/active-worktree-list-terminal-focus.md`.

## Requirements

- Scope (must have): the session screen only. A new tab "Worktrees" in the existing side pane tab set (Terminal, Files). Workspace- and project-level lists are out of scope (see Architectural decisions, Q1) and are a separate follow-up.
- "Active worktrees" = the entries of `git worktree list --porcelain` for the repository that contains the session's effective directory (the session's own directory, else the workspace's, else the project's; same resolution the session Terminal and Files use). Prunable (missing-on-disk) entries are shown flagged as missing and are not clickable; bare entries are skipped.
- Each item shows: the directory (absolute path; the main worktree marked as such), the branch name (or short HEAD hash when detached), and a marker on the worktree that contains the session's directory.
- The list is read-only: no create, remove, lock or prune actions.
- The list is read in the main process (one IPC call per scope, no shell string composition, `git` run with an argument list, with a timeout) and refreshed when the tab is shown and by an explicit refresh control; no filesystem watcher.
- Click or Enter/Space on an item calls the same path as "Open in terminal" (046): the scope's shell is started in that directory, or a running shell gets a quoted `cd`, then the Terminal pane is shown and focused. A refused start shows the reason as 046 does.
- States: loading, empty (directory is not in a git repository, or git is missing: a message naming which), error (git failed or timed out, with a retry), and a list with a single entry (the repository has no extra worktrees: still shown).
- The tab works for every session status that has a directory; a lost session shows the same states without failing.

## Acceptance criteria

- A session in a repo with the main worktree and two linked worktrees: the Worktrees tab lists three items, the main one marked, the one containing the session's directory marked as current.
- Clicking a linked worktree with no running shell starts the session's shell in that directory and focuses the Terminal.
- Clicking a linked worktree while the session's shell runs types `cd -- '<dir>'` and Enter into it (single-quote escaped as in 046) and focuses the Terminal.
- A session whose directory is not in a git repository shows the "not a git repository" empty state, no error.
- A worktree whose directory is gone is shown as missing and cannot be activated.
- Paths with spaces and apostrophes reach the shell unchanged.
- A unit test covers the `--porcelain` parser (main, linked, detached, bare, prunable, locked, paths with spaces, empty output, trailing blank line). A test covers the IPC handler's mapping of git errors/not-a-repo to states, and the click handler reuses `openInTerminal` with the item's directory.
- UX: the side pane switch is a group of three `aria-pressed` buttons in the order Terminal, Files, Worktrees (same pattern as today, no tablist); the Worktrees button is reachable with Tab and activated with Enter/Space, and keyboard focus stays on it after selection.
- UX: each item is a real button in a list; its accessible name contains branch (or "detached" and hash), path and the badge words; "main", "current", "locked" and "missing" are visible text; a missing item has `aria-disabled="true"`, is reachable by keyboard, and does nothing on click, Enter or Space.
- UX: the not-a-repository and git-missing empty states show different messages and no Retry; the error state shows a Retry button; Refresh is present in the header in every state.
- UX: a reload keeps the previous list visible; during it Refresh has `aria-disabled="true"` and `aria-busy="true"` and keeps keyboard focus; if the reload fails the previous list stays and an error Banner with Retry appears above it.
- UX: the Refresh button is icon-only with an accessible name and a tooltip; Refresh and Retry are keyboard operable and keep focus after use.
- UX: after activating an item, focus moves to the Terminal.
- UX: item rows and the Refresh button are at least 24x24 CSS px (rows use the Files row height, `--control-h-sm`, `src/renderer/styles/sessions.css:1324`).
- UX: all new UI text comes from the STRINGS table (`src/renderer/projects/strings.ts`).

## Architectural decisions

- Q1 (architect, autonomous; open question of the backlog): project, workspace and session may live in different directories, so a higher-level list is ambiguous (one repo or several, whose worktrees). Default proposed for the follow-up, not built here: the list at workspace/project level shows worktrees of the repository containing that scope's own directory (the same resolution its Terminal and Files use); no merging across scopes. Because it needs a decision about scopes without a directory and about multi-repo aggregation, it is a separate follow-up task, not part of this spec.
- Q2 (architect): "worktree" means git worktree (`git worktree list`); the app has no worktree concept today (`src/` has none). The seh harness' own worktrees are ordinary git worktrees, so they appear without special handling.
- Q3 (architect): reuse `openInTerminal` (`src/renderer/files/openInTerminal.ts`) and the existing open-terminal-at path in `ProjectsView.tsx` rather than a new focus mechanism, so quoting and running/not-running behaviour are identical to 046.
- Q4 (architect): the list is fetched on demand (tab shown, refresh), not watched; worktrees change rarely and a watcher on `.git/worktrees` adds platform risk.
- Version impact: a new user-visible tab is a minor bump under the project rules; the Implementer must propose the level and wait for approval before bumping (see prompt).

## UX/UI decisions

- Pattern (verified): the existing Terminal | Files control is a `role="group"` of `aria-pressed` buttons (`src/renderer/shells/SidePane.tsx:59-64`), not ARIA tabs. Worktrees is a third `aria-pressed` button after Files in that group; no tablist, no arrow-key model is introduced. Tab order: Terminal, Files, Worktrees.
- Panel model changes (`SidePane`): `PaneKind` (`src/renderer/shells/sessionLayout.ts:8`) gains `'worktrees'` and the layout normaliser (`sessionLayout.ts:52`) accepts it (unknown values still fall back to `shell`). `SidePane.tsx:56` and `:66` branch on three kinds: region label `STRINGS.worktrees.region(name)` ("Worktrees: <name>"), bar title `STRINGS.worktrees.title`. `kindLabel` and `kindTooltip` (`src/renderer/shells/sidePaneHints.ts`) return "Worktrees"; the tooltip has no chord (no shortcut is added). The group label `STRINGS.files.switchLabel` becomes "Terminal, Files or Worktrees". Selecting the kind is persisted in the session layout like the other kinds.
- Panel: a header row (title with count via `countOf(n, 'worktree', 'worktrees')` from `src/renderer/projects/reasonOf.ts:9`, icon-only Refresh button with accessible name and tooltip) above a vertical list that scrolls inside the pane. The title truncates with an ellipsis in a narrow pane; Refresh never shrinks. The header (with Refresh) is shown in every state.
- Item: one full-width button per row in a `ul`/`li`. Line 1: branch name (end-truncated with ellipsis, full name in the tooltip) or short HEAD hash labelled "detached"; line 2: absolute path, middle-truncated, full path in the tooltip and whole in the accessible name. Text badges "main", "current" (contains the session's directory), "locked", "missing". Accessible name: "<branch>, <path>" plus the badge words. Row height and padding follow `.files-row` (`sessions.css:1320-1329`), at least 24 px.
- Missing entry: same row shape, secondary-text styling (the muted token the Files rows use), badge "missing", `aria-disabled="true"`, no click/Enter/Space action, keyboard reachable. A "current" entry that is also missing shows both badges and is not activatable. Locked entries stay clickable.
- Lost session: no special text or look; the list and states are those of the session's directory. A session with no resolvable directory shows the "not a git repository" empty state.
- States: loading uses the existing Skeleton; empty shows its cause as plain text in the panel body ("This directory is not in a git repository" vs "git is not installed"), no Retry; error uses the existing Banner ("Could not read worktrees") with a Retry button; a single-entry list is a normal list. The loading and empty bodies are one `role="status"` region (polite). The error is announced by Banner's own semantics; no extra `role="status"` on it. Focus is never moved into a state container, so there is no double announcement.
- Focus: selecting the Worktrees button leaves focus on that button (it is a pressed-toggle in a group; pulling focus into the list would eject the user from the switch); the list is the next Tab stop. After activating an item, focus moves to the Terminal pane (as 046). A refused start shows the 046 reason in the same notice component.
- Refresh: the list is reloaded each time the kind is shown. During a reload the previous list stays visible and Refresh gets `aria-disabled="true"` plus `aria-busy="true"` (not native `disabled`, so it keeps focus; presses are ignored). Retry and Refresh keep focus after use. If a reload fails while a list is visible, the list stays and the error Banner (with Retry) appears above it; the list is not replaced.
- Copy: new `worktrees` group in the STRINGS table `src/renderer/projects/strings.ts` (the table SidePane imports; `src/renderer/ui/strings.ts` is `UI_STRINGS` for shared controls only). Keys: title, region, refresh, count, mainBadge, currentBadge, lockedBadge, missingBadge, detached, notRepo, gitMissing, readError, retry, itemName. No hard-coded text.
- Reuse: `SidePane` group buttons, Banner, Skeleton, FilesPanel layout and row styling, design tokens only (no new colour literals).

