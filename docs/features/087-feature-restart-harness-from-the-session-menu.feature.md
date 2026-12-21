---
id: 087-feature-restart-harness-from-the-session-menu
title: Restart harness from the session menu
status: todo
type: feature
depends: []
relates: [036-resume-coding-agent-sessions-after-reboot, 016-agent-session-orchestration, 043-feature-sidebar-session-menu-parity]
tracker:
ui: true
---

# Restart harness from the session menu

## Abstract

After a harness update (for example a new Claude Code or omp version), sessions that are running still use the old binary. The user can only pick up the new version by ending the session and resuming it, in two separate steps. A "Restart harness" item in the session ··· menu does this in one step: it stops the running harness and starts it again on the same stored conversation, so the session loads the installed version and keeps its conversation.

## Requirements

1. The session ··· menu has a "Restart harness" item in all three places: the session tile, the session row in the tree, and the open session view (Q2).
2. The item is shown only for a session that is running, is not archived, and has a stored conversation id. Today only Claude Code and omp sessions have one. It is never shown for Cursor sessions, for sessions with a custom harness, or for ended, lost or archived sessions.
3. Choosing the item opens a confirmation dialog before anything is stopped (Q4):
   - Title: `Restart harness in "<session name>"?`
   - Body: "This stops the harness and starts it again on the same conversation, so it loads the installed version. Anything it is doing now (a reply or a tool call) is interrupted."
   - Buttons: Cancel, which has the initial focus, and a destructive "Restart harness". While the restart runs, the button reads "Restarting…" and the dialog cannot be dismissed.
4. On confirmation, the harness process is stopped the same way End session stops it. The harness is then started again on the stored conversation the same way Resume (036) starts it, in the same session row. The new process uses the harness path resolved at restart time, never the path from the original start. The initial prompt is not sent again.
5. A restart never wakes the orchestrator. When the session is an orchestration child (016), its orchestrator gets no wake event for the stop (Q1).
6. When the stop fails, the session keeps running. The dialog stays open and shows the reason, and its button offers to try again (as End session does).
7. When the stop succeeds but the new start fails, the session stays ended (`killed`) with its conversation id kept. Its view opens and shows why the start failed, together with the existing Resume button. The app does not retry on its own (Q3).
8. On success, the session is running again in the same row, under the same name and the same conversation. Its open view, if it is open, attaches to the new process.

## Acceptance criteria

- A running Claude Code session and a running omp session, each with a stored conversation id, show "Restart harness" in the tile menu, the tree row menu and the open view menu.
- The item is missing for: a running Cursor session, a running session with a custom harness, a running session with no stored conversation id, and any session that is ended, lost or archived.
- Choosing the item stops nothing until the user confirms. Cancel, and closing the dialog, leave the session running and untouched.
- After a confirmed restart, the session row is `running` again, with the same id, name and conversation id. The new harness command resumes that conversation and uses the harness path resolved at restart time.
- Restarting an orchestration child puts no event in its orchestrator's queue (no pending indicator, nothing delivered by `session wait`).
- If the stop fails, the session is still `running` and the dialog shows the reason.
- If the new start fails after a successful stop, the session is `killed` and resumable, and its view shows the failure reason and the Resume button.
- A second restart or resume of the same session while one is in flight does not start a second harness process.
- UX: the tile, tree row and open view menus show `Restart harness…` directly before `End session…`.
- UX: the confirmation opens with focus on Cancel, and Esc closes it without stopping anything.
- UX: while the restart runs, the button reads "Restarting…" and Cancel, the close button, Esc and outside click do not dismiss the dialog.
- UX: the confirm button has the same width in its "Restart harness", "Restarting…" and "Try again" states.
- UX: after a failed stop, the dialog shows `Could not restart the harness. <reason>`, and the buttons are "Cancel" and "Try again".
- UX: after a successful restart, the dialog closes, focus returns to the element that opened the menu, `Harness restarted: <session name>` is announced, and a restart from a tile or tree row leaves the open view as it was.
- UX: after a failed start, the session's view opens with focus on the Resume button and shows `Could not restart the harness: <reason>. Use Resume to try again.` with no doubled full stop.
- UX: while the restart runs, the tile, tree row and open view do not show the session as ended.
- UX: after a successful restart, an open view of the session shows the new process without being reopened.
- UX: if the session stops running while the dialog is open, the dialog says `This session is no longer running.` and the confirm button is disabled.
- UX: a failed Resume of a `killed` session reads `Could not resume this session: <reason>. Use Resume to try again.`

## Architectural decisions

- **One main-process operation.** Restart is a single session-service call with its own IPC channel. It is not two renderer calls (`end` then `resume`). This lets main suppress the orchestration child-ended event for this stop only (req. 5). Putting it behind the start queue also stops a concurrent resume or restart from racing it. Ending and resuming reuse the existing code paths, so signals, the dead-pane handling, the hook args and the env handling all stay the same as End session and Resume (036).
- **Restartable is decided in main.** The session DTO gets a flag for "running, not archived, has a stored conversation id", next to `resumable`. The renderer does not infer from the harness profile which harnesses can restart: a stored conversation id is set only for harnesses that support `--resume` (`agentIdFlagKind`). That is what excludes Cursor and custom harnesses.
- **One menu model.** The item comes from the shared session menu actions, so the tile, the tree row and the open view stay consistent (043). The tree row and the open view act on their own session, as they do today.
- **Failure after the stop reuses the resume failure UI (036).** No new error state is added.
- Do not change the behaviour of End session, of Resume, or of the automatic resume on open for lost and exited sessions.

## UX/UI decisions

- **Menu item.** `Restart harness…`, directly before `End session…`, in all three menus. The ellipsis follows the items that open a dialog. Not styled as danger and no shortcut, like `End session…`. It is hidden, not disabled, when the session cannot restart.
- **Dialog.** The shared `Modal`, laid out as `EndSessionDialog`, with the title, body and buttons of requirement 3. Cancel comes first and takes the initial focus, set explicitly (`autoFocus` or a ref, as in `ArchiveSessionDialog`); `EndSessionDialog` does not set it, so do not copy that. "Restart harness" uses the `destructive` button style. The confirm button keeps its width across "Restart harness", "Restarting…" and "Try again", so the buttons do not move.
- **In progress.** The confirm button reads "Restarting…" with `aria-busy`; Cancel, the close button, Esc and outside click do nothing. Until the call returns, the tile, tree row and open view keep showing the session as running: no ended banner, Resume or status change for the intermediate stop.
- **Stop failed.** Error banner (`role="alert"`) in the dialog: `Could not restart the harness. <reason>`. The confirm button reads "Try again"; Cancel works again. If the session is no longer running (it ended by itself while the dialog was open), the dialog shows `This session is no longer running.` instead, the confirm button is disabled, and Cancel closes it.
- **Success.** The dialog closes and focus returns to the element that opened the menu. The live region announces `Harness restarted: <session name>`. No toast: the running session is the feedback. A restart from a tile or tree row does not open the session or change the open one. An open view of that session attaches to the new process without being reopened and shows what it shows after Resume, also when the renderer never saw the session as `killed`; the stopped process's screen does not stay as if it were live.
- **Start failed.** The dialog closes and the session view opens, also when the restart began on a tile or tree row. Focus moves to the Resume button. The view shows the ended banner with Resume, and the resume failure banner with its own text: `Could not restart the harness: <reason>. Use Resume to try again.` (the Resume text would be wrong: a `killed` session does not resume on open) (Q5). It is the same banner and failure state as for Resume, with the text depending on the source. The reason is passed through `reasonOf`, which removes the Electron IPC wrapper and the trailing full stop (`plainResumeReason` keeps the full stop). The banner stays, also after the view is closed and opened again, until the next resume or restart of that session. No second toast.
- **Resume failure text.** For a `killed` session, a failed Resume reads `Could not resume this session: <reason>. Use Resume to try again.`; lost and exited sessions keep the current text. Only the text changes, not Resume.
- **Copy.** New strings go in `STRINGS` (`src/renderer/projects/strings.ts`).
