---
id: 050-feature-session-changes-tab
title: "Changes tab: git changed files with diff preview next to Terminal and Files"
status: todo
type: feature
depends: []
relates: []
tracker:
ui: true
---

# Changes tab: git changed files with diff preview next to Terminal and Files

## Abstract

A session's side pane has two kinds today: Terminal and Files (031). Git changes in the session's directory are visible only by running git in the terminal. This feature adds a third kind, **Changes**: a list of the changed files of the session's repository as an accordion, each item expanding to a syntax-coloured diff like the Files preview. The view refreshes itself when the repository changes outside seh, and offers Commit, Push and Commit+Push. For engineers who run agents in several sessions and want to see and ship what an agent changed without leaving the app.

Source: `docs/backlog/git-changes-tab.md`.

## Requirements

- A **Changes** kind in the side pane switch (`Terminal | Files | Changes`), in both Replace and Split modes (038), behaving like Files for show / hide / persisted kind (031: a missing or unknown stored value stays `shell`).
- Scope: the git repository containing the session's working directory. Outside a repository, git missing, or a failing git call: an empty state that says so; never an error dialog, never a crash.
- List: every changed path of `git status` (staged, unstaged, untracked, renamed, deleted, conflicted), one accordion item per file, showing path, a status badge (letter and text, not colour only) and added / removed line counts. Sorted by path; a header shows the branch name and the total count.
- Each item expands and collapses; expanded it shows the file's diff (unstaged and staged combined against HEAD; untracked file shown as all added) with syntax colouring reusing the Files code highlighting. Large or binary diffs: a short placeholder with the size or "binary file", never a frozen UI. Diff is loaded when an item is first expanded, not for the whole list.
- **Collapse all / Expand all** buttons in the panel header. Expand all on a long list expands at most the first 20 items and says so (cost guard).
- **Auto-refresh** (the feature's core): while the Changes kind is shown, the list and expanded diffs update after git changes made outside seh (commits, checkouts, edits, staging in the terminal or another tool). Refresh is debounced (about 500 ms), runs only while Changes is visible and the window is open, and never runs overlapping git calls. Nothing is watched when Changes is hidden. Expanded state of items that still exist is kept across refreshes; scroll position does not jump.
- **Actions** (v1, see assumptions):
  - Commit: a message field (required, non-empty) and a Commit button; stages all changes (`git add -A`) and commits them. Disabled with a reason when nothing changed or the message is empty.
  - Push: pushes the current branch to its upstream. Disabled with a reason when there is no upstream or no remote. Never force, never sets an upstream.
  - Commit+Push: both in one press; push is attempted only if the commit succeeded.
  - While an action runs the buttons are disabled; on success the list refreshes and the message clears; on failure the git error text is shown in the panel (and announced), with the typed message kept.
  - Merge conflicts, rebase or merge in progress: actions are disabled with a reason; the list is still shown.
- Git runs only in the main process, with argument arrays (no shell string), a timeout, and a bounded output size. The renderer gets data through a typed IPC in `src/shared/api.ts` and the preload bridge, like Files.
- Keyboard: a chord shows the Changes kind with the same show / hide / switch logic as the Terminal and Files chords (macOS Cmd+Shift+G, Linux Ctrl+Shift+G), listed in the shortcut list and tooltips (018 table). In the accordion: Up / Down move between items, Left / Right collapse / expand the focused item, Shift+Left / Shift+Right collapse / expand all (same as the buttons).
- Shipped-path change: version bump and `CHANGELOG.md` per project rules.

## Assumptions (defaults chosen because the backlog left them open; change on request)

- A1: v1 includes Commit, Push and Commit+Push (backlog "possible actions"), kept simple: commit-all with a message, push to the existing upstream only. No per-file staging, no amend, no discard / revert, no branch switching.
- A2: shortcut for the kind is Cmd+Shift+G / Ctrl+Shift+G (G is free in the 018 table); accordion keys as above; no other new global chords.

## Acceptance criteria

- In a repo with one modified, one untracked and one deleted file, the Changes kind lists exactly those three with correct badges and counts; expanding each shows its diff with coloured syntax.
- Editing a file in an external terminal, `git add`, `git commit` and `git checkout` each update the open Changes view within about 2 seconds without user action; with Changes hidden, no git status calls or watchers run.
- Expanded items stay expanded across a refresh; an item whose file is no longer changed disappears.
- Outside a git repository, the pane shows an empty state; the Terminal and Files kinds are unaffected.
- Collapse all and Expand all work by button and by Shift+Left / Shift+Right; expand all is capped at 20 items with a visible note.
- Commit with an empty message is blocked; Commit stages and commits everything; the list becomes empty afterwards.
- Push is disabled without an upstream; with one it pushes and never forces. Commit+Push does not push when the commit fails.
- A failing git command shows its message in the panel; the app keeps working.
- A binary or very large diff shows a placeholder, not content.
- Unit tests cover: status / diff parsing (rename, delete, untracked, binary, paths with spaces), the debounce / no-overlap refresh logic, the action enabled-state logic, and the Changes kind in the stored-kind and chord code. A main-process test runs the real git commands against a temporary repository (including commit and a push to a local bare remote).
- UX: Changes appears in the Terminal | Files switch with `aria-pressed` and a tooltip with its chord, in both modes.
- UX: each accordion header is a button with `aria-expanded` / `aria-controls`; the status badge has a text label, not colour alone.
- UX: collapse / expand all, Commit, Push and Commit+Push are keyboard operable with visible focus; disabled ones state the reason (tooltip and accessible description).
- UX: results of an action and of a refresh that changes the count are announced in a polite status region; errors are announced and not only coloured.
- UX: the diff colours (added / removed) have sufficient contrast in light and dark themes and are paired with `+` / `-` markers.
- UX: Cmd/Ctrl+Enter in the message field runs Commit when Commit is enabled and does nothing otherwise; Commit, Push and Commit+Push are in a footer under the list, with the message field above them.
- UX: the accordion uses a roving tabindex (one tab stop; Up / Down move focus between headers); the panel header shows the branch name, the count, and Collapse all / Expand all.
- UX: the Changes segment tooltip shows the chord (Cmd+Shift+G on macOS, Ctrl+Shift+G on Linux); the panel has loading, empty (no repository / no changes) and error states with text.

## Architectural decisions

- Q1 (architect, assumption A1): include actions in v1 with the narrowest safe model (commit-all, push to existing upstream, no force). Reason: the backlog lists them as the point of the tab, and per-file staging and discard are what makes git UIs large and risky.
- Q2 (architect, assumption A2): chord Cmd+Shift+G / Ctrl+Shift+G; accordion keys local to the panel so no terminal conflicts.
- Q3 (architect): refresh by watching the repo's `.git` state (HEAD, index, refs) plus the working tree, debounced, active only while visible. A working-tree watch on a large repo is the stated risk, so the Implementer must choose a bounded approach (for example watching `.git` files plus a periodic `git status` poll while visible, with a longer interval when the window is unfocused) and must not watch recursively without a cap. The approach is the Implementer's; the cost guards above are the contract.
- Q4 (architect): git runs in the main process, modelled on `src/main/files` (IPC, watchers released on hide / unmount) and `gitIgnoredNames` in `src/main/files/fileTree.ts`; no new dependency (system git via `child_process` with argument arrays).
- Q5 (architect): Files and Changes share code highlighting; the diff view reuses `src/renderer/files/codeHighlight.ts` rather than adding a library.

## UX/UI decisions

- Layout: header (branch name, total count, Collapse all / Expand all), scrollable accordion list, fixed footer with the message field and the Commit, Push and Commit+Push buttons. The footer stays visible while the list scrolls so the action is always in reach.
- Accordion item: header is a button with path (directory dimmed, file name emphasised), status badge, and `+N` / `-N` counts. Expanded body is the diff reusing the Files code highlighting, `+` / `-` markers on lines.
- Status badge: a letter (M, A, D, R, U, C) plus a text label, not colour alone; colours from existing theme tokens, contrast checked in light and dark.
- Disabled actions use `aria-disabled` (not `disabled`) so they stay focusable and show the reason in the tooltip and as the accessible description; pressing them does nothing. While an action runs, buttons are `aria-disabled` with the reason "running".
- Keyboard: roving tabindex over accordion headers (Up / Down move, Left / Right collapse / expand, Shift+Left / Shift+Right all); Cmd/Ctrl+Enter in the message field commits when allowed. Focus stays on the control that was used after an action and after a refresh.
- Feedback: a polite status region announces action results and count changes after refresh; errors render in the panel (git error text, preserved message) with `role="alert"`. No dialogs.
- States: loading (list first load), empty without repository (explains and names the folder), empty with no changes ("no changes"), error text with a retry on refresh; Expand all over 20 items shows a visible note "expanded first 20".
- Side pane switch: third segment "Changes" with `aria-pressed` and a tooltip with the chord, in Replace and Split modes, same pattern as Terminal and Files.
- UI text goes through `STRINGS`, no hardcoded copy.
