# Implementation prompt

## Goal

Tracker reading (101) works for every seh project of a seh directory. Spec: `docs/features/111-feature-read-trackers-of-seh-projects-in-a-seh-directory.feature.md`.

## Order

1. Consent and signature per seh directory and address, with today's stored values still valid in ordinary projects; the address a project was last covered under, for the choice of the question.
2. The names of the covered projects in the question and where reading is stopped.
3. Runner calls with the project; held content and stored keys per project.
4. The inserted prompt line and its recognition.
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

## What not to change

- The limits of the runner (four calls, 30 seconds, clean ending).
- The consent rules of 101, and its texts in ordinary projects and with one registered project.
- `.seh/` and its scripts.
