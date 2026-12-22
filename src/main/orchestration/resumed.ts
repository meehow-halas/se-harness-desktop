import type { OrchestrationCommands } from './commands';
import type { WakeEngine } from './wake';

// A resumed session takes wake events again, and its next end is reported again. Both are null before orchestration
// is set up.
export function orchestrationResumed(
  sessionId: string,
  commands: Pick<OrchestrationCommands, 'sessionResumed'> | null,
  wake: Pick<WakeEngine, 'revive'> | null,
): void {
  commands?.sessionResumed(sessionId);
  wake?.revive(sessionId);
}
