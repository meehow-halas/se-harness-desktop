---
id: 105-feature-insert-file-paths-into-the-harness-as-at-references
title: Insert file paths into the harness as @ references
status: done
type: feature
depends: []
relates: [031-browse-project-workspace-and-session-files-in-the-side-pane, 041-feature-harness-input-os-file-drop-and-paste, 100-feature-run-seh-skills-from-the-tasks-tab]
tracker:
ui: false
---

# Insert file paths into the harness as @ references

## Abstract

Paths that sehd puts into a session's harness input are absolute shell paths today. Claude Code and omp both read `@` file references, which are shorter and attach the file. sehd inserts `@` references instead, for people who hand files to an agent from the side pane, a file manager or the clipboard; a key held during a drop keeps the plain absolute path. A relative reference is resolved by the harness against its own current directory, so sehd uses that directory and never the worktree shown in a tab.

## Requirements

- In Claude Code and omp sessions these insert `@` references: "Insert path into session" in Files (menu, Enter), a drag from Files, a drop of OS files, a paste of copied files, and "Insert prompt" in Tasks when the prompt is a file.
- A path inside the harness's known current directory is inserted as `@<relative path>`. Any other path, the current directory itself, and every path while the directory is unknown is inserted as `@/<absolute path>`.
- The worktree chosen in Files, Changes or Tasks changes only which file is meant, never the base of the reference.
- The current directory is only what the harness itself last reported: Claude Code hook payloads (`cwd`) and statusline (`workspace.current_dir`), omp hook events (`ctx.cwd`). Reports from subagents do not count.
- The directory is unknown after start, resume, Restart harness and an app restart, until the next report. A late report from a replaced harness process does not count.
- "Inside" is decided on real paths, so `/tmp/x` and `/private/tmp/x` are the same place.
- Format: plain names are unquoted; a name the harness would cut or misread is written `@"<path>"` (whitespace, a further `@`, brackets, quotes or punctuation at an end). A relative path starting with `~` or `agent-` uses the absolute form. A path that neither form carries exactly (for example `"` together with whitespace, or a line break) keeps today's shell-quoted absolute form.
- Several paths are separated by single spaces, with one trailing space, each by its own rule. Never Enter.
- **Drop with a key:** Option (macOS) or Ctrl (Linux) held at the moment of the drop inserts every dropped path exactly as today: absolute, shell-quoted where needed, no `@`. Only the key state at the drop counts, so the key may be pressed or released during the drag. This applies to a drag from Files and to an OS file drop.
- An artifact drag inserts its `artifact:/` reference with or without the key.
- The menu, Enter, "Insert prompt" and paste have no such key.
- The text goes only into the session it was requested for. If that session is no longer open when the text is ready, nothing is inserted.
- If the reference cannot be worked out because of an error, the absolute path is still inserted; the action never silently does nothing.
- Submitting an inserted prompt reference names and links the session to its task as the absolute path does today. Relative references are resolved against the directory reported with that same prompt. Today's absolute forms stay accepted.
- Unchanged: Cursor and custom-harness sessions (today's format, with or without the key), the Terminal pane, review notes, the tracker prompt line, artifact references, text and image paste, focus, layout and announcements.
- The user guide describes the new format, that the harness attaches the file when the prompt is sent, the key for a plain path, and the known gap below. The app itself shows no hint about the key.

Known gap, accepted by the user: in omp, right after `/move`, the new directory is known only at the next event. Until then a relative reference can point at the old directory's layout.

## Acceptance criteria

- With the harness in `/repo`, inserting `/repo/src/a.ts` gives `@src/a.ts `, by menu, Enter, drag, OS drop and paste alike.
- With the harness in `/repo` and a Files tab showing worktree `/wt`, inserting `/wt/src/a.ts` gives `@/wt/src/a.ts `, also when `/repo/src/a.ts` exists.
- After the harness reports `/wt`, the same file gives `@src/a.ts ` and `/repo/src/a.ts` gives `@/repo/src/a.ts `.
- Before the first report, and after resume, Restart harness or an app restart, the reference is absolute; after the next report it is relative.
- A Claude Code report that carries `agent_id` does not change the directory.
- A sibling whose name starts like the directory (`/repo-old/a.ts` for `/repo`) is absolute.
- A directory reported as `/tmp/p` and a file under `/private/tmp/p` give a relative reference.
- `a b.md`, `logo@2x.png` and `foo(1)` are inserted in `@"..."`; `~x` and `agent-x.md` in the directory's root are absolute; a name with `"` and a space keeps today's format.
- Inserting two paths, one inside and one outside, gives `@src/a.ts @/other/b.ts `.
- Dropping `/repo/a b.txt` and `/repo/src` with Option on macOS, or Ctrl on Linux, gives `'/repo/a b.txt' /repo/src `, from Files and from the OS file manager.
- The key pressed after the drag starts and held at the drop gives the plain path; the key released before the drop gives `@`. Ctrl on macOS and Alt on Linux do not select the plain path.
- An artifact dropped with the key gives the same `artifact:/` reference as without it.
- A session switch while the reference is being worked out inserts nothing into the other session; a failure inserts the absolute path.
- "Insert prompt" followed by Enter names and links the session for the relative, absolute and quoted `@` forms, for a prompt in the project and in the task's worktree. A relative reference sent from a directory where it names no task prompt links nothing. A prompt file dropped with the key links as today.
- Cursor and custom-harness sessions and the Terminal pane behave exactly as before.
- Live check in current Claude Code and omp: each inserted form attaches the intended file, including an image, a directory and a file in a seh worktree under `.git/seh-worktrees/`, and opens no suggestion popup.
- Live check on macOS and on Linux: a drop with the key is accepted and inserts the plain path, from Files and from the OS file manager.

## Architectural decisions

- The base is the harness's current directory, not the session's start directory: Claude Code's `cd` and EnterWorktree and omp's `/move` change it, and a start-relative path would silently attach a same-named wrong file. tmux `pane_current_path` does not follow it.
- Unknown means absolute, never a guess: `@/absolute` works from any directory.
- The main process owns the directory and builds the reference: it receives the reports and can resolve real paths. The renderer sends the session and the absolute paths.
- The directory is kept in memory only. A stored one could be stale after a restart, and the next report restores it.
- omp reports its directory through the existing status hook, including at session start. Harness config files stay untouched.
- One formatter for all insertion routes, and one parser for its leading reference next to it, so that task linking cannot drift from the inserted format.
- The plain-path key is Option on macOS and Ctrl on Linux, chosen because both are expected to mean "copy" to the OS, which fits the copy-only drop the app already uses. This is an assumption, not measured; hence the live check on both systems.
- This replaces "No `@` prefix" of 031 and the shared absolute format of 041 for Claude Code and omp.
- Facts for the change record: the inserted text changes for existing Claude Code and omp sessions, and the harness then attaches file content; the previous text stays available by a drop with the key. No config key, stored data or `sehd` command changes.
