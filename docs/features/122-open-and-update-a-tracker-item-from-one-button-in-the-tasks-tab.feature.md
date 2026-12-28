---
id: 122-open-and-update-a-tracker-item-from-one-button-in-the-tasks-tab
title: Open and update a tracker item from one button in the Tasks tab
status: todo
type: feature
depends: []
relates: [121-open-related-tasks-from-the-front-matter-in-the-tasks-tab, 100-feature-run-seh-skills-from-the-tasks-tab, 101-feature-tracker-only-task-content-in-the-tasks-tab, 107-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change, 114-feature-read-trackers-of-seh-projects-in-a-seh-directory]
tracker:
ui: true
---

# Open and update a tracker item from one button in the Tasks tab

## Abstract

In the Tasks tab, "Open <KEY>" opens a task's Jira or Azure DevOps item in the browser and "Show <tracker> item" reads it into the app; the names do not say which is which, and the two controls stand apart. They become one split button in the action row: open the item in the browser, or "Update from <tracker>". For engineers whose tasks are bound to a tracker.

## Requirements

- The action row of a task with a Jira or Azure DevOps item has one split button for the tracker, beside the run buttons and aligned to the right.
- Its main part is an icon for an external link. It opens the item in the default browser; its accessible name and tooltip are "Open <KEY>".
- Its menu holds "Update from <tracker>" ("Update from Jira", "Update from Azure DevOps").
- When only one of the two actions is available, it is a plain icon button for that action, without the arrow, with the action's name as accessible name and tooltip. When none is, there is no button. Each action is available under the conditions it has today: opening needs a web address from the configuration, updating those of "Show <tracker> item".
- The text button "Open <KEY>" beside the title and the separate "Show <tracker> item" button are gone. The text buttons "Open <KEY>" in the messages shown in place of a document and in the tracker view stay.
- "Update from <tracker>" does what "Show <tracker> item" did: reads the item and shows its version in the app, after consent. It opens no browser and writes nothing to local files or to the tracker.
- The view it opens for a task with local documents says that this is the tracker's version, when it was read, and that local files are not changed. "Back to local files" stays.
- The user can tell when an update has ended and whether it failed, also when the content did not change.

## Acceptance criteria

1. For a shown task with both tracker actions, from Jira and from Azure DevOps, the action row has one split button at its right: the main part, named "Open <KEY>" with the same tooltip, opens the item's address; the menu holds "Update from <tracker>". Both work by mouse and keyboard.
2. With only a web address, or only the update available, there is one plain icon button with that action's name and tooltip and no arrow; with neither there is no button. This also holds when the task has no other action in the row.
3. When another task is shown, the tracker button acts on that task.
4. Opening the item works without consent to tracker reading, makes no tracker call, and leaves the selection as it was.
5. There is no "Open <KEY>" beside the title. The messages in place of a document and the tracker view keep their text button.
6. The old name "Show <tracker> item" appears nowhere in the app. The script is still called only with `get`, with the new label as the user's request.
7. After the update of a task with local documents, the view says that local files are not changed, no project file differs from before, and "Back to local files" returns to them.
8. For a task opened by key, the update reads the item again and shows it in place, without the sentence about local files.
9. After "Not now" in the consent question and after "Back to local files", focus returns to the tracker button.
10. When the run actions change or go away while one of them has the focus, focus goes where it goes today, never to the tracker button. When the tracker button itself goes away or changes between its forms, focus stays on a control in the Tasks tab, never on the document body.
11. The end of an update is shown only after its read has ended: no success message while it runs or after a failure. "<Tracker> item read" is announced once per update.
12. `docs/guide/se-harness.md` describes the two tracker actions: opening in the browser, and updating, which reads into the app and changes no file.
13. UX: the tracker button is the last control of the action row and ends at its right edge, also when the row wraps or holds nothing else; it is not primary.
14. UX: the chevron is named "More <tracker> actions"; a single open action shows the external-link icon, a single update action the cloud-download icon; a single button is bordered like the split button.
15. UX: the update view's banner says "Local files are not changed." both while reading and after it.
16. UX: an update of content already on screen keeps it, shows and announces "Reading from <tracker>…", and ends with the toast "<Tracker> item read", also when nothing changed; a failure shows the banner with Retry.

## Architectural decisions

- The tracker actions use the split button that the run actions use: opening is the main action, updating its variant.
- "Update" can be read as overwriting local files, so the view says that it does not. The Tasks tab stays read-only.
- The tracker button is not a run action: the rules that keep focus on the run actions do not choose it.
- No incompatible change to config or a public contract. Changed in the UI: "Show <tracker> item" is renamed and moves into the split button's menu, and the text button beside the title is replaced by the icon.

## UX/UI decisions

**Tracker button**
- Last in the action row, at its right edge, also when it wraps to its own line or is alone. Never primary.
- The run actions' split button: main part an external-link icon, named "Open <KEY>" with the same tooltip; chevron named "More <tracker> actions"; menu item "Update from <tracker>". The split button and the icon set are extended for this.
- Single action: one compact icon button, bordered like the split button: external-link icon for opening, cloud-download icon for updating (not the refresh icon of the list's "Refresh").
- After "Not now" and "Back to local files", focus returns to the half that was used (the chevron for the split button).

**Update feedback**
- When the item's content is already on screen (a task opened by key, or the update view), it stays during the re-read and "Reading from <tracker>…" is shown and announced below the action row. When done the line goes and a toast says "<Tracker> item read", also when nothing changed. A failure shows the existing banner with Retry.

**Update view**
- The existing banner reads "<Tracker> version, read <time>. Local files are not changed."; before the first read, "<Tracker> version. Local files are not changed." Loading, failure and empty states are the existing ones.
