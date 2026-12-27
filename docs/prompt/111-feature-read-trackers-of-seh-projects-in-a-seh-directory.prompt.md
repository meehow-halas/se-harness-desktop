# Implementation prompt

## Goal

Tracker reading (101) works for every seh project of a seh directory. Spec: `docs/features/111-feature-read-trackers-of-seh-projects-in-a-seh-directory.feature.md`.

## Order

1. Consent and signature per seh directory and address, with today's stored values still valid in ordinary projects.
2. Runner calls with the project; held content and stored keys per project.
3. The inserted prompt line and its recognition.
4. Dependencies in other projects and reads after a turn.
5. The guide.

## New dependencies

None.

## Existing code to reuse

- `src/main/seh/trackerRunner.ts` (`CallRequest`, `cancel`), `trackerConsent.ts` (`scriptsSignature`, `TrackerSettings`), `trackerService.ts`.
- `src/renderer/tasks/trackerModel.ts` (`trackerPromptLine`); `TRACKER_LINE` in `src/main/seh/sessionTasks.ts`.
- The locator and the composed config of `108-feature-show-tasks-of-a-seh-directory-with-several-projects`; dependencies across projects of `109-feature-run-tasks-from-a-seh-directory-with-several-projects`.
- `.seh/scripts/lib-project.sh` — where `--project <name>` goes (right after the script name).
- Tests: `tests/main/{sehTracker,sehTrackerRunner,sessionTasks}.test.ts`.

Watch for:

- Two projects can now have the very same tracker settings; content and stored keys still belong to one project each.
- `TrackerRunner.cancel` works per directory today; projects of one seh directory share the working directory but not the consent.
- The inserted line quotes a script path relative to the view's directory.

## What not to change

- The limits of the runner (four calls, 30 seconds, clean ending).
- The consent rules and texts of 101.
- `.seh/` and its scripts.
