---
id: 061-feature-worktree-view-files-changes
title: Worktree view in Files and Changes
status: done
type: feature
depends: [059-feature-session-review-notes-files]
relates: [060-feature-session-review-notes-gaps]
tracker:
ui: true
---

# Worktree view in Files and Changes

## Abstract

Files and Changes show the session's directory only (`ShellService.cwdFor`, `src/main/shells/shellService.ts:77`). seh tasks run in `<git-common-dir>/seh-worktrees/<task>`, which the app never sets as a session directory, so the user cannot browse those files or see and commit those changes in the app. This task adds a worktree select to both panes and "Files" / "Changes" actions in the Worktrees tab. The choice changes only what these two panes show; the session, its harness and its directory stay as they are.

## Requirements

- **Select in Files and Changes.** Each pane header has a select listing the worktrees of the repository of the session's directory (the list the Worktrees tab reads, `src/main/worktrees/gitWorktrees.ts`). Default: the worktree that contains the session's directory (today's view). Each option shows the branch (or short head when detached) and the path; the current one is marked. A missing worktree (directory gone) is listed but not selectable.
- **Selection is a view, not the session.** Choosing a worktree does not change `session.directory`, the shell, the harness, or the notes' owner. It is kept per session, in the renderer, above the panels (in `ProjectsView`, next to `reviewNotes`), so Files, Changes and Worktrees share one value and a switch of the side-pane kind keeps it. Not persisted across app restarts.
- **Worktrees tab actions.** Each row gets "Files" and "Changes". They set the session's selected worktree to that row and switch the side pane to the matching kind. Reachable three ways: two buttons / a split button with a dropdown on the row, a right-click (context) menu on the row, and the keyboard (menu key / Shift+F10 on the focused row). A missing worktree has the actions disabled. The existing row click (open terminal, 051) stays.
- **Commit and push in the selected worktree.** All Changes operations (status, diff, commit, push, commit+push) run against the selected worktree. The branch name of the selected worktree is shown in the Changes header next to the select, always visible while the commit/push controls are shown, and repeated in the confirmation text of commit and push (for example "Commit to <branch> in <path>"). No operation runs on a different root than the one shown.
- **Warning for a foreign worktree.** When the selected worktree is not the session's own directory, the pane shows a persistent note "Viewing worktree <branch>, not this session's directory" with a "Back to session directory" action. When the worktree is locked (`entry.locked`), commit and push show an extra line "This worktree is locked" in the confirmation.
- **Main-process validation.** Files and Changes IPC take an optional worktree path (null = today's behaviour). The main process accepts it only if it equals (by real path) a path listed by `git worktree list --porcelain` of the repository that contains `rootFor(scope)`; otherwise the call fails with a clear error and does nothing. The renderer's path is never used as given; the validated real path is the root. A path removed after the user chose it fails the same way; the pane shows "Worktree not available" and returns to the session directory.
- **Cache and watcher keys include the root.** Everything keyed by scope in Files and Changes (tree and preview caches, expanded folders, open file, stale marks, `FolderWatchers` key and the `scopeKey` of the `filesChanged` event, the Changes git queue key `serial` in `src/main/changes/ipc.ts`, refresh gate, diff cache) includes the validated worktree path. Switching worktree shows the new root's data only; events of the previous root are ignored. Watchers of the previous root are released.
- **Review notes (058, 059).** Notes keep working: a note's file references are relative to the root it was made in. Switching worktree does not delete notes. A reference is resolved against the currently shown root; one made in another root is shown as from "<branch>" and its jump opens that worktree first. If this is too large for the first slice, notes are kept but marked and their jump is disabled for a foreign root; record the choice as a `Q<n>` (see Architectural decisions).
- **Reveal in Files (054)** from Changes opens the file in the same selected worktree.
- **No worktree list (non-repo, git missing, error).** The select is hidden or disabled with the same states as the Worktrees tab; Files and Changes behave as today.

## Acceptance criteria

- Files and Changes each have a labelled select ("Worktree") listing every worktree of the repo with branch and path; the default is the one containing the session directory; a missing worktree is not selectable.
- Picking another worktree in Files shows that worktree's tree and previews; in Changes its status and diffs; `session.directory` and the running shell are unchanged (test asserts the session row is not written).
- Worktrees tab: each row has "Files" and "Changes", also in a dropdown and in a right-click / keyboard menu; each switches the side pane and preselects that worktree in its select; disabled for a missing worktree.
- Menu a11y: trigger has `aria-haspopup="menu"` and `aria-expanded`; the popup is `role="menu"` with `role="menuitem"` entries; ArrowUp/Down move, Home/End jump, Enter/Space activate, Esc closes and returns focus to the trigger (or the row for the context menu); focus is trapped while open; the menu stays inside the pane at any position.
- Commit, push and commit+push from Changes run in the selected worktree (test with a real temporary repo and a linked worktree: the commit lands on the worktree's branch, not on the main checkout's). The branch and path are visible before and in the confirmation.
- The foreign-worktree note and "Back to session directory" are shown exactly when the selection differs from the session's own root.
- Main process: a path that is not in `git worktree list` (random directory, parent of a worktree, a path with `..`, a symlink to a non-listed directory, a sibling repo's worktree) is rejected by every Files and Changes IPC with no read and no write; a listed path (also given through a symlink) is accepted. Test per handler.
- Cache and watcher: switch A to B shows only B's data, even when a response for A arrives late; the `filesChanged` event of A's folder does not refresh B; switching back re-reads. Two sessions of the same repo with different selections do not interfere. Watchers are released on switch and on pane close.
- Locking: while a commit runs in worktree B, a status read of worktree A is not blocked, and two commits to the same worktree run one after another.
- UX: the "Worktree" select sits in the header of Files and of Changes, with the same placement and label in both; each option shows branch (or short head when detached) and path, the session's own worktree is marked "current", a missing worktree is shown as disabled with the text "missing".
- UX: the select is operable by keyboard only (open, arrows, Enter, Esc), has a visible focus ring, and its accessible name is "Worktree"; changing it announces "Showing worktree <branch>" in a polite live region (`role="status"`).
- UX: while a worktree is loading, the pane keeps the select usable and shows a loading state in the content area; an empty worktree shows the pane's existing empty message; a read failure shows an error with a retry action, never a blank area.
- UX: when the chosen worktree disappears, the pane shows "Worktree not available", returns to the session directory and announces it in the live region.
- UX: the foreign-worktree note ("Viewing worktree <branch>, not this session's directory") is a persistent inline bar under the pane header (not a toast), with a "Back to session directory" button; it is absent when the selection equals the session's own root.
- UX: in Changes, the branch name is visible in the header next to the select whenever commit/push controls are shown, and the commit, push and commit+push confirmations show "<branch> in <path>"; a locked worktree adds the line "This worktree is locked" to the confirmation.
- UX: in the Worktrees tab, each row has "Files" and "Changes" actions as a split button (primary action + dropdown) and a context menu with the same entries; both are disabled with an accessible reason for a missing worktree; activating an action switches the side pane and the select shows that worktree.
- UX: without a worktree list (non-repo, git missing, error) the select is hidden in a non-repo and disabled with the Worktrees tab's message otherwise; Files and Changes look and behave as before.
- UX: all new strings (labels, notes, confirmations, announcements) are in `src/renderer/projects/strings.ts`; touch targets, contrast and focus follow the project's a11y rules (`seh-ux-a11y-*`).
- UX: in the confirmation dialogs for commit, push and commit+push the initial focus is on "Cancel"; the "This worktree is locked" line stays as specified above.
- UX: after "Files" or "Changes" from a Worktrees row the side pane shows that kind, its "Worktree" select shows the row's worktree, and keyboard focus is on that select.
- UX: a review note made in another root is labelled "from <branch>"; when its jump is disabled the jump control has `aria-disabled="true"` and its reason is exposed in its accessible description.
- UX: when the chosen worktree is no longer available, an alert "Worktree not available" with `role="alert"` is shown and the pane returns to the session directory.
- Out of scope is not implemented: no change to `session.directory`, no automatic detection of a running seh task's worktree.

## Architectural decisions

- A view root, not a session directory. Changing `session.directory` would move the harness; the user wants to inspect and fix files while the harness keeps running. So the root is an optional per-call argument, default today's `rootFor(scope)`.
- Validation in the main process against `git worktree list --porcelain`, comparing real paths (`realpath`, as `containingPath` in `gitWorktrees.ts` does). The list is read per call or from a very short cache (a few seconds) so a removed worktree is rejected; the renderer is not trusted. One shared helper used by all Files and Changes handlers; no handler accepts a raw path.
- Selection state lives above the panels (`ProjectsView`), keyed by session id, because three panes read and set it and Files / Changes unmount on a kind switch. Same reasoning as the review-notes owner (059/060).
- Per-root keys: the existing scope key becomes `<scope>` + `\u0000wt:<real path>` only when a worktree is chosen, so the default case keeps today's keys.
- Commit/push safety risk: a manual commit into a worktree where a seh Reviewer (or Implementer) is working can interleave with its git operations. Decision: allowed (user confirmed all operations), mitigated by showing branch and path before the action, the locked-worktree line, and the existing per-root serial queue. The app cannot see another process's git lock; a git failure (for example `index.lock`) is shown as the existing error, not retried. This risk is stated in the confirmation text only as the branch/path, not as a lecture.
- Review notes in a foreign root: open decision for the Implementer's plan, to be settled with the user as `Q<n>` if the cost is high; default is "keep, mark, disable jump".
- Depends on 059 because it rewrites the Files panel wiring (`FilesPanel.tsx`, `filesStale.ts`, `fileMarks.ts`) that 059 changes. Relates to 060 (touches `ChangesPanel.tsx` header and the shared bar); whichever lands second rebases.
- Version: a shipped change (`src/`), so a SemVer bump with a CHANGELOG entry; propose the level (minor expected: new behaviour) before bumping.

## UX/UI decisions

- D1: One select labelled "Worktree" in the header of both Files and Changes, same position and same component — one mental model, and the selection is shared (Architectural decisions). Reuse the existing header/select styling in `src/renderer/styles/sessions.css`; no new design-system parts.
- D2: Option text is `<branch or short head> — <path>`; the session's own worktree carries a "current" marker, a missing one is disabled with "missing" — the user picks by branch but can tell clones of the same name apart by path.
- D3: Selection feedback: a polite live region announces "Showing worktree <branch>" (pattern of `role="status"` in `ChangesPanel.tsx:912` and `ReviewNotesBar.tsx:298`); the content area shows loading, empty and error states of the pane, with the select left usable so the user can step back.
- D4: A foreign root is signalled by a persistent inline bar under the header with "Back to session directory", not a toast or dialog — the user may be viewing it for a long time and a toast is lost; the bar disappears exactly when selection equals the session's root.
- D5: In Changes the branch is shown next to the select while commit/push controls exist, and confirmations repeat "<branch> in <path>" plus the locked line — the action's target must be visible at the moment of a destructive-ish decision, without a lecture about seh tasks (Architectural decisions).
- D6: Worktrees rows get a split button ("Files" primary, "Changes" in the dropdown) and the same two entries in a context menu opened by right-click or menu key / Shift+F10 — the three ways from the requirements stay equivalent; the existing row click (open terminal) is untouched and the buttons do not trigger it.
- D7: Menu behaviour follows WAI-ARIA menu pattern as in the criterion "Menu a11y" (trigger `aria-haspopup="menu"` / `aria-expanded`, `role="menu"` / `menuitem`, arrows, Home/End, Esc returns focus, focus trap, kept inside the pane). Reuse the existing menu code in `ChangesPanel.tsx:900` and `ProjectsView.tsx:2482` instead of a new one.
- D8: A missing worktree has Files/Changes actions disabled with `aria-disabled` and a reason in its accessible description, and is non-selectable in the select — never silently hidden, so the user sees why.
- D9: Without a worktree list the select is hidden for a non-repo and shown disabled with the Worktrees tab's message for git missing or error; the panes stay as today — no new empty state to learn.
- D10: Copy goes through `strings.ts` (the project's i18n); contrast, 24px+ targets and visible focus per `seh-ux-a11y-*` rules. Follows `docs/designs/ux-conventions.md` (draft, used as a hint only).
- D11: Confirmation dialogs for commit, push and commit+push put the initial focus on "Cancel" — the action targets another worktree and may be destructive-ish, so Enter by reflex does not run it; the locked-worktree line stays as written in D5.
- D12: "Files" / "Changes" from a Worktrees row switch the side pane to that kind, preselect the row's worktree, and move focus to that pane's "Worktree" select — keyboard and screen-reader users land on the control that shows the result.
- D13: A review note made in another root is labelled "from <branch>"; when its jump is disabled the control is `aria-disabled` and its reason is exposed (accessible description), same pattern as D8 — the user sees why instead of a dead control.
- D14: When the chosen worktree is no longer available (removed after it was chosen), an alert "Worktree not available" (`role="alert"`) is shown and the pane returns to the session directory — an assertive message because the view changed without the user's action.

## Additional requirements from implementation review

Added after the first implementation rounds. Existing requirements above stay; where an item below is more specific, it wins for that detail (marked "refines"). Items are implemented and tested in the working tree unless marked **open**.

### Done in the working tree

- **R1 Tab order.** The session side pane tabs are ordered Terminal, Changes, Files, Worktrees (`SESSION_PANE_KINDS`, `src/renderer/projects/ProjectsView.tsx`).
- **R2 Worktrees record (refines "Worktrees tab actions" and D6).** Each worktree is one boxed `.record` (reusable pattern, `src/renderer/styles/sessions.css`, `WorktreeRow` in `src/renderer/worktrees/WorktreesPanel.tsx`): title with chips on the right, a path line, a compact 24px "..." trigger beside the record button, no nested buttons. The menu holds Files, Changes, Open in terminal; right-click, Shift+F10 and the menu key open the same menu; a click on the record chooses that worktree for the session and opens its terminal (R7). A missing worktree keeps its record: all three menu items are disabled with the visible reason "This worktree is missing", the record title carries the reason, the record shows "Path not found" and a "Missing" chip. The current worktree is marked by a "Current" chip only (no one-sided accent border; rule added to `.claude/rules/ux-focus-selection.md`). This replaces the split button of the earlier requirement.
- **R3 Files and Changes header (refines D1).** One line: a visible "Worktree" label, then the select alone (no separate info label). The select shows the active worktree (branch and path, ellipsis); "Worktree" is the placeholder while loading. Shared header-line rules for both panes in `sessions.css`; Files has the same bottom divider as Changes.
- **R4 Terminal worktree select (new).** In the session's Terminal pane a worktree select (`WorktreeSelect`) lets the user pick a worktree. Decision (choice A): choosing opens a NEW terminal in that worktree, with its own tmux session; the session's own shell keeps running. Shell scope takes an optional worktree (`ShellScopeDto` in `src/shared/api.ts`, `shellScopeKey` in `src/shared/shellScope.ts`, `shellTmuxName` with a sha1 of the path in `src/main/shells/shellService.ts`, `parseShellScope` in `src/main/shells/ipc.ts`). The worktree is validated through `resolveViewRoot` in `startOne`; `endName` / `endAll` also end worktree shells. `ShellPanel` shows the select for session scope only. Decision: workspace and project scopes have no select (no repo of their own to list). `ProjectsView` keeps the choice per scope; "Open in terminal" from Worktrees or Files resets it to the session shell.
- **R5 Side pane tab bar.** Tabs are non-compact (32px tabs, 4px top padding, bar min-height `calc(control-h-md + space-1)`); the compact size is removed from `Tabs` and `SidePane`. The selected tab line is the tab's 2px accent bottom border; the list has margin-bottom -1px inside the side pane so it sits on the divider. Hover is a fill only. Top corners of tabs are rounded (`radius-control`). The open view bar's raised shadow stays visible over the pane (no z-index on `.side-pane`). The shared tab rules in `src/renderer/styles/controls.css` also apply to the `ProjectDetailsView` strip (intended).
- **R6 Tokens and style tests.** No new tokens; literal rules stay out of the token test. `tests/renderer/styleStates.test.ts` asserts rounded top corners.

### Decisions

- **R7 Row click (refines "The existing row click stays").** The row click chooses the row's worktree for the session: the Files, Changes and Terminal selects show it (so the "Back to session directory" note appears there), and the session's Terminal opens in that worktree (a new terminal, as in R4). The menu's "Open in terminal" keeps the 046 `cd` behaviour. Reason: the user asked for the row to act like the selects (review 061, round 2 item 4).

### Known failures not caused by this task (pre-existing, do not fix in 061)

- `tests/renderer/archiveDeleteWorkspace.dom.test.ts` (14), `tests/renderer/tokens.test.ts` (literal font-weight 600 in `sessions.css`, present at HEAD), `tests/renderer/uiWrappers.scan.test.ts` (raw buttons in `FilePreviewer.tsx` and `WorktreesPanel.tsx` at HEAD), `tests/main/projectIpc.test.ts`, `tests/main/thumbnails.test.ts` (tmux, environment).

### Open (the Implementer closes these)

- **R8 Visual check (open).** Check the record, the Files/Changes header, the tab bar and the Terminal select in the running app, light and dark; fix what is off.
- **R9 Consultant pass (open).** Run the Consultant on the UI phases changed after the last pass (R2 to R5).
- **R10 Tab shift on select (open).** The 2px underline plus font-weight change moves neighbouring tabs when selection changes (pre-existing). Decide: fix (reserve the weight width) or leave; record the decision as `Q<n>`.
- **R11 Version (open).** Minor bump per CLAUDE.md (new behaviour); propose and wait for user approval. Do not edit `CHANGELOG.md` before approval of the level.
- **R12 Review notes in a foreign worktree (open, Q1).** Still unresolved; follow the requirement "Review notes (058, 059)" and its default (keep, mark, disable jump).
- **R13 Pruning (open).** Prune the per-session worktree selection and vanished state, and end the per-session worktree shells, when the session closes.

### Acceptance criteria (added)

- Tab order in a session is Terminal, Changes, Files, Worktrees.
- A missing worktree's record is present, all three menu items disabled with "This worktree is missing", chip "Missing", text "Path not found"; the current worktree shows a "Current" chip.
- Choosing a worktree in the Terminal pane starts a separate tmux session named from the path hash; the session shell is not restarted; a path not in `git worktree list` is rejected by `startOne`; ending the session ends its worktree shells. Workspace and project terminals show no select.
- "Open in terminal" from Worktrees or Files returns the Terminal pane to the session shell.
- Tab bar: selected tab has a 2px accent bottom border on the pane divider; hover changes fill only; top corners rounded.
