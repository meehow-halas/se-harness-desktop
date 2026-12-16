# Status and unread

## Session status

Each session shows what its agent is doing:

| Status | Meaning |
|---|---|
| Starting | The session is starting. |
| Working | The agent is working. |
| Needs input | The agent is waiting for your answer or approval. |
| Maybe needs input | The app is not sure the agent needs input. Unverified: exact trigger. |
| Idle | The agent is idle (finished). |
| Error | The agent reported an error. |
| Exited | The session has ended. |
| Unknown | Waiting for the first status update. |
| Status off | Status tracking is off for this session (Cursor Agent only). |

Status comes from harness hooks sent for each session.

## Aggregation

Workspace and project rows show the most urgent status of their children. Order, most urgent first:

1. Needs input
2. Error
3. Idle, unread
4. Working (starting counts as working)
5. Idle
6. Unknown
7. Exited

## Unread

A session becomes **unread** when its status or output changes while you are not looking at it. Looking at it means: its view is open and the app window has focus. The mark clears when you open the session.

## Attention count

The attention count is the number of sessions that need you: Needs input, plus Error, plus unread Idle sessions. It appears in the dock or launcher badge and in the tray (macOS and Linux). See [Notifications](notifications.md).

Back to the [guide index](index.md).

## Sources

- src/renderer/status/display.ts
- src/renderer/status/sessionStatus.ts
- src/renderer/status/needsInput.ts
- src/main/status/aggregate.ts
- src/main/status/unread.ts
- src/main/status/adapters.ts
- src/main/notify/trayModel.ts
- src/main/status/summary.ts
