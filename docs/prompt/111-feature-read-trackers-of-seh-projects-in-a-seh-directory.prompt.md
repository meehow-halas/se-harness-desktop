# Implementation prompt

## Goal

Tracker reading (101) works for every seh project of a seh directory. Spec: `docs/features/111-feature-read-trackers-of-seh-projects-in-a-seh-directory.feature.md`.

## Order

1. Consent and signature per seh directory and address, with today's stored values still valid in ordinary projects; one question in a seh directory.
2. The names of the covered projects and the host of the address in the question, the names also where reading is stopped.
3. Runner calls with the project; held content and stored keys per project.
4. The inserted prompt line in the exact form of the spec, and its recognition.
5. Dependencies in other projects and reads after a turn.
6. The guide.

## New dependencies

None.

## Existing code to reuse

- `src/main/seh/trackerRunner.ts` (`CallRequest`, `cancel`), `trackerConsent.ts` (`scriptsSignature`, `TrackerSettings`), `trackerService.ts`.
- `src/renderer/tasks/trackerModel.ts` (`trackerPromptLine`); `TRACKER_LINE` in `src/main/seh/sessionTasks.ts`.
- The locator and the composed config of `108-feature-show-tasks-of-a-seh-directory-with-several-projects`; the selector and its counts of `114-feature-tasks-tab-for-the-projects-of-a-seh-directory`; dependencies across projects of `109-feature-run-tasks-from-a-seh-directory-with-several-projects`.
- `.seh/scripts/lib-project.sh` — where `--project <name>` goes (right after the script name).
- Tests: `tests/main/{sehTracker,sehTrackerRunner,sessionTasks}.test.ts`.

Watch for:

- Stopping concerns every project on the address: their held logs and statuses stop counting, also in projects that are not chosen.
- Two projects can now have the very same tracker settings; content and stored keys still belong to one project each.
- `TrackerRunner.cancel` works per directory today; projects of one seh directory share the working directory but not the consent.
- The inserted line quotes a script path relative to the view's directory.
- `TRACKER_LINE` accepts only `…/jira get <key>` today, with the same key twice. The form with `--project <name>` needs a pattern of its own beside it, with both the project and the key repeated; keep today's for ordinary projects.
- `.seh/scripts/lib-project.sh` refuses `--project web` when the command runs inside the repository of another project: the line works from the seh directory and from the project itself. It refuses it with `acting project is …` in another project's repository, worktree or task directory, and with `this repository is not a workspace project` in an unregistered one. Decide "may insert" by the locator of 108 and the directory of the harness that `src/main/sessions/insertedPaths.ts` uses.
- `TrackerSettings.consent` tells `needed` from `changed`; in a seh directory both show the same question. Store nothing more for it.
- `SehTrackerDto` has no address today. Send the text to show (host, and organisation for Azure DevOps), made in the main process from the composed config, not the whole URL.

## What not to change

- The limits of the runner (four calls, 30 seconds, clean ending).
- The consent rules of 101, and its texts in ordinary projects and with one registered project.
- `.seh/` and its scripts.
