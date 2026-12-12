# Prompt: 050-feature-session-changes-tab

## Goal
Add a third side-pane kind, Changes: accordion of git changed files with diff preview, collapse / expand all, auto-refresh on external git changes, and Commit / Push / Commit+Push. Spec: `docs/features/050-feature-session-changes-tab.feature.md` (read its Assumptions section).

## Order (phases)
1. Main process: git module (status and diff parsing, bounded output, timeout, argument arrays) and action functions (commit-all, push to upstream, no force); real-git tests on a temporary repo and a local bare remote.
2. IPC and preload: typed API in `src/shared/api.ts`, handlers next to `src/main/files/ipc.ts`; refresh trigger (bounded watching, debounce, no overlapping calls, active only while visible).
3. Side-pane kind: extend `PaneKind` in `src/renderer/shells/sessionLayout.ts`, the switch in `src/renderer/shells/SidePane.tsx`, `sidePaneHints.ts`, stored-kind handling (unknown stays `shell`), Replace and Split modes.
4. Renderer panel `src/renderer/changes/`: accordion, status badges, diff view, one-row header with Options menu, commit form, empty / error states, announcements.
5. Shortcut `changes` (Cmd+Shift+G / Ctrl+Shift+G) in `src/shared/shortcuts.ts` with the show / hide / switch logic of the Files chord (`sessionLayout.ts:130`), accordion keys, shortcut list and tooltips.
6. UX criteria check, manual check on macOS (Linux deferred per project memory), version bump and `CHANGELOG.md` (propose level: new behaviour = minor, wait for approval).

## Dependencies
None. No new packages (system git through `child_process`). Do not install anything.

## Reuse
`FolderWatchers` in `src/main/files/watchers.ts` (release pattern), `gitIgnoredNames` in `src/main/files/fileTree.ts`, `src/renderer/files/codeHighlight.ts`, `FilesPanel.tsx` structure, `SidePane` kind switch, `STRINGS` in `src/renderer/projects/strings`, the polite status region pattern (UX decisions: Options menu with disabled reasons, roving-tabindex accordion, commit form above the list).

## Do not change
Terminal and Files behaviour, the Files watchers, existing shortcuts, session / archive logic, main-process security rules (no shell strings, no renderer access to git). No force push, no per-file staging, no discard, no amend, no branch switching in this task.

## Follow-up: one-row header, actions in the Options menu (user decision; supersedes the two-row design)
Phases 1-5 and the header change are built in the working tree (see the spec's Baseline and Follow-up sections; keep them). The two-row design `docs/designs/changes-panel-header-two-rows.design.md` is superseded; do not follow it and do not edit it. Latest decisions (user, 2026-12-12) are all in the spec: one row (no action row, no 344 px fallback); Commit / Push / Commit + Push first in Options, then separator, Expand all, Collapse all; Commit and Commit + Push enabled with changes (message not needed to enable), Commit + Push and Push also need upstream and remote, Push disabled without changes; Cancel and successful commit return focus to Options; `src/shared/changes.ts` readiness unchanged. Remaining work:
1. Visual check in the running app (macOS): one-row header with long branch name (ellipsis, tooltip, count and Options unclipped), Options menu items and disabled reasons in each state (no changes, no upstream, no remote, running), commit form above the list, Cancel returns focus to Options, keyboard in the menu.
2. Tests: existing tests must pass unchanged; add a test only if a testable contract (not CSS text) is introduced.
3. Version: propose a patch bump, extend the existing unreleased CHANGELOG entry for 050; wait for approval of the level.
Do not change: `src/shared/changes.ts` readiness behaviour, the commit form's action row, 051 and 053 files.
