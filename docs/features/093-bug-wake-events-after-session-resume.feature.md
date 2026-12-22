---
id: 093-bug-wake-events-after-session-resume
title: Wake events keep working after an orchestrator or child session is resumed
status: in progress
type: bug
depends: []
relates: [016-agent-session-orchestration, 036-resume-coding-agent-sessions-after-reboot, 087-feature-restart-harness-from-the-session-menu]
tracker:
ui: false
---

# Wake events keep working after an orchestrator or child session is resumed

## Abstract

An orchestrator that ended and was resumed gets no more wake events (016) from its child sessions until the app restarts. A child that ended, was resumed and ends again sends its orchestrator no second end event. Both come from an "ended" mark that survives the resume. Users who run agent fan-out lose the wake and have to check the children by hand.

## Requirements

- Steps to reproduce (orchestrator): an orchestrator with a running child; End session on the orchestrator; Resume it; the child ends a turn.
- Expected: the event is pasted into the idle orchestrator with an empty input line, and "Send now" delivers pending events.
- Actual (from code reading, not yet reproduced): nothing is pasted, the events stay pending, and "Send now" fails with "the orchestrator is not running".
- Steps to reproduce (child): a child of a running orchestrator ends; Resume the child; it ends again.
- Expected: the orchestrator gets one end event for each of the two ends.
- Actual (from code reading, not yet reproduced): the second end queues no event.
- Environment: unknown (the cause does not depend on platform or harness as far as the code shows).

1. A resumed orchestrator gets wake events again (automatic paste and "Send now"), however it had ended (harness exit, End session, lost) and also after Restart harness (087), without an app restart.
2. An orchestrator that has ended and has not been resumed gets no paste, and "Send now" is refused (016 Orchestrator end).
3. A resumed child that ends again queues an end event for its orchestrator, on every later end.
4. One end of a child still queues exactly one end event, although more than one source reports that end.
5. A Resume that fails leaves the session ended for wake purposes.
6. Events dropped when an orchestrator ended are not brought back by the resume.
7. Restart harness (087) on a child still queues no event for that stop; a later real end of that child does.

## Acceptance criteria

- A test that fails before the fix reproduces the orchestrator defect; another reproduces the child defect.
- After an orchestrator ends and is resumed, a child event is pasted automatically once it is idle with an empty input line.
- After the same, "Send now" delivers pending events and does not report "the orchestrator is not running".
- An ended, not resumed orchestrator gets no paste, also when a batch was already armed, and "Send now" is refused.
- A child that ends, is resumed and ends again gives its running orchestrator two end events in total, one per end, when each end is reported by both sources.
- The tests fail if resuming a session no longer clears either mark: a test that only calls a new reset method directly, with nothing covering that resume calls it, is not enough.

## Architectural decisions

- A resume makes the session live again for orchestration: both marks (no-wake for orchestrators, end-already-reported for children) are lifted for the resumed session id. Session ids are reused by resume, which the current comment in `src/main/orchestration/wake.ts` does not allow for.
- The marks stay while the session is ended; they are not removed or replaced by a time limit. They block late timers and duplicate end reports.
- The reset is tied to the main-process resume itself, so every way of resuming (Resume, resume on open, Restart harness) is covered, not to a renderer call.
- The queue rules of 016 are unchanged, as is the Restart harness event suppression of 087.
