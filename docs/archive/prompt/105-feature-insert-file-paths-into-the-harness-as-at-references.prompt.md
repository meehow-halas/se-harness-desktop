# Implementation prompt

## Goal

Every file path sehd inserts into a Claude Code or omp session is an `@` reference that names the intended file, whatever worktree a tab shows. A drop with Option (macOS) or Ctrl (Linux) held inserts today's plain absolute path. See `docs/features/105-feature-insert-file-paths-into-the-harness-as-at-references.feature.md` for the rules.

## Order

1. Reference format and its parser (pure), with tests for every name class in the spec.
2. The harness's current directory in the main process: Claude Code and omp reports, subagent filter, resets.
3. IPC to build the text for a session, then the insertion routes: Files, drag, OS drop, paste, Insert prompt.
4. The plain-path key on a drop.
5. Task naming and linking from `@` references.
6. User guide, live checks in both harnesses and, for the key, on macOS and Linux.

## New dependencies

None.

## Existing code to reuse

- `src/shared/shellQuote.ts`: today's format (the key, fallback, Cursor, custom) and `leadingShellPath`
- `src/renderer/files/filesModel.ts`: `insertText`, `filePasteText`, the current shared formatter
- `src/renderer/projects/ProjectsView.tsx` `pasteIntoHarness`, `harnessDrop`, `harnessDragOver`: single route of Files, drops and Insert prompt; the artifact branch of `harnessDrop` stays as it is
- `src/renderer/terminal/chords.ts` `isMacPlatform`: which key applies
- `src/renderer/terminal/TerminalView.tsx` `pasteFromClipboard`: paste route, already asynchronous
- `src/main/status/router.ts`, `src/main/main.ts` (router subscriptions, `started` / `resumed`): reports and resets
- `resources/status/omp-hook.ts`: `isSubagent`, `send`, the `session_start` handler that already reads `ctx.cwd`
- `src/main/seh/sessionTasks.ts` `candidate`, `taskOfPrompt`: linking; its `directory` argument is the session's seh directory, not the harness's current one
- `src/shared/revealPath.ts` `relativeUnder`: containment

## Facts to know

- Measured with omp 19.8.9 and Claude Code 2.1.357: both resolve `@rel`, `@../x`, `@/abs`, `@"a b"` and directories, and their prompt hooks carry the raw `@` text. `@file:2-3` attaches nothing.
- Read from the omp 19.8.9 bundle: `/@(?:"([^"]+)"|'([^']+)'|([^\s@]+))/g`; unquoted names lose leading ``[`"'([{<]`` and trailing ``[)\]}>.,;:!?"'`]`` characters. omp also attaches images, audio and a video preview.
- Not measured: an image through `@` in Claude Code, and a subagent's `cwd` differing from the session's (inferred from the Claude Code docs).
- Claude Code: PostToolUse is not registered by sehd and PreToolUse carries the directory before a `cd`; the statusline and Stop carry the new one. Hook calls are separate processes, so check what an out-of-order report does.
- An omp session started before the update has the old hook and reports no directory: it stays on absolute references.
- Files drags set `effectAllowed = 'copy'` (`src/renderer/files/FilesPanel.tsx:424`) and the harness sets `dropEffect = 'copy'`. Whether a held Option or Ctrl keeps such a drop valid was not measured. If it does not on one system, stop and report; do not pick another key.
- Read the key from the drop event itself, before any asynchronous work.

## Tests that hold the old format

`tests/renderer/filesModel.test.ts`, `tests/renderer/osFileDrop.test.ts`, `tests/renderer/harnessDropFocus.dom.test.ts`, `tests/renderer/tasksPane.dom.test.ts`, `tests/main/sessionTasks.test.ts`, `tests/main/ompHook.test.ts`. Keep the old expectations for the key, Cursor, custom harnesses and the fallback. Do not compute expected values with the formatter under test.

## Docs

`docs/guide/files.md` (Insert path into session, the drop key), `docs/guide/se-harness.md` (Insert prompt, session naming).

## What not to change

- Review notes, `trackerPromptLine`, artifact references, the Terminal pane
- `CLAUDE_HOOK_EVENTS` status mapping and the meaning of any session status
- tmux and shell quoting in `src/main/sessions/command.ts` and `src/main/status/harnessArgs.ts`
- User config files of the harnesses
- Archived specs 031 and 041
- App UI text: no hint about the key
