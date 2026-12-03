import type { OrchestrationViewDto } from '../../shared/api';
import { MAX_CHILDREN_MAX, MAX_CHILDREN_MIN } from '../../shared/orchestration';

// Strings and rules of the orchestration tile UI (016 D1, D2, D4, D5, D6). Pure, so the tile and the window's
// announcements use one wording.

export const SEND_NOW_LABEL = 'Send now';

// "· N children" in the footer (D2): hidden at 0.
export function childrenText(count: number): string | null {
  if (count <= 0) return null;
  return count === 1 ? '1 child' : `${count} children`;
}

// "N pending events" (D2): hidden at 0.
export function pendingText(count: number): string | null {
  if (count <= 0) return null;
  return count === 1 ? '1 pending event' : `${count} pending events`;
}

// The child's badge "← <orchestrator name>" (D1); " (ended)" once the orchestrator has ended.
export function orchestratorBadgeText(view: OrchestrationViewDto | undefined): string | null {
  if (!view || view.orchestratorId === null) return null;
  const name = view.orchestratorName ?? 'orchestrator';
  return view.orchestratorEnded ? `← ${name} (ended)` : `← ${name}`;
}

// The accessible-name parts after the status (D4), in the order the spec gives them. Each only when it applies.
export function accessibleNameParts(view: OrchestrationViewDto | undefined): string[] {
  if (!view) return [];
  const parts: string[] = [];
  if (view.orchestratorId !== null) {
    const name = view.orchestratorName ?? 'orchestrator';
    parts.push(view.orchestratorEnded ? `child of ${name} (ended)` : `child of ${name}`);
  }
  const children = childrenText(view.liveChildren);
  if (children !== null) parts.push(children);
  const pending = pendingText(view.pendingEvents);
  if (pending !== null) parts.push(pending);
  return parts;
}

// The window's polite announcement when a session's pending count changes (D5): 0→n names the events, n→0 says they
// were sent. Null when nothing is announced (a change from n to m, both above 0, is not announced).
export function wakeAnnouncement(sessionName: string, before: number, after: number): string | null {
  if (before === 0 && after > 0) return `${pendingText(after)} for ${sessionName}`;
  if (before > 0 && after === 0) return `Events sent to ${sessionName}`;
  return null;
}

export function sendFailedText(sessionName: string, reason: string): string {
  return `Could not send events to ${sessionName}. ${reason}`;
}

export const MAX_CHILDREN_ERROR = `Enter a whole number from ${MAX_CHILDREN_MIN} to ${MAX_CHILDREN_MAX}.`;
export const MAX_CHILDREN_SAVE_ERROR = 'Could not save this setting. Try again.';

// The max-children field (D8): a whole number from 1 to 10. Anything else is null (the caller shows the error).
export function parseMaxChildrenInput(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= MAX_CHILDREN_MIN && value <= MAX_CHILDREN_MAX ? value : null;
}

export type MaxChildrenPlan = { kind: 'invalid' } | { kind: 'same' } | { kind: 'save'; value: number };

// What a blur or Enter in the field does: refuse bad input, do nothing for the saved value, or save a new one.
export function planMaxChildrenSave(text: string, saved: number): MaxChildrenPlan {
  const value = parseMaxChildrenInput(text);
  if (value === null) return { kind: 'invalid' };
  return value === saved ? { kind: 'same' } : { kind: 'save', value };
}

// Saves run one after another (C5.5): an earlier save that fails after a later one succeeded must not revert the field
// to a value that is no longer stored. `confirmed` is the last value the store accepted; a failed save reports it with
// the save error (D8). `settle` gets the result of every save, in order.
export interface MaxChildrenSaveResult {
  value: number;
  error: string | null;
}
export function createSerialSaver(
  save: (value: number) => Promise<unknown>,
  confirmed: number,
): (value: number, settle: (result: MaxChildrenSaveResult) => void) => Promise<void> {
  let chain: Promise<void> = Promise.resolve();
  let stored = confirmed;
  return (value, settle) => {
    chain = chain.then(async () => {
      try {
        await save(value);
        stored = value;
        settle({ value, error: null });
      } catch {
        settle({ value: stored, error: MAX_CHILDREN_SAVE_ERROR });
      }
    });
    return chain;
  };
}

// The pending-count announcements for one list of sessions (D5). `before` is the count last seen per session id.
// A session first seen only records its count (the app start is not an event). A running session's 0→n and n→0 are
// announced; an ended session's count going to zero is not (its queued events were dropped, nothing was sent).
export function pendingNotices(
  before: Readonly<Record<string, number>>,
  sessions: readonly { id: string; name: string; status: string; orchestration?: { pendingEvents: number } }[],
): { messages: string[]; before: Record<string, number> } {
  const next: Record<string, number> = {};
  const messages: string[] = [];
  for (const session of sessions) {
    const after = session.orchestration?.pendingEvents ?? 0;
    next[session.id] = session.status === 'running' ? after : 0;
    const previous = before[session.id];
    if (previous === undefined || session.status !== 'running') continue;
    const message = wakeAnnouncement(session.name, previous, after);
    if (message !== null) messages.push(message);
  }
  return { messages, before: next };
}
