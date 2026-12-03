import { describe, expect, it } from 'vitest';
import type { SessionStatus } from '../../src/main/status/adapters';
import { POSSIBLE_WAITING_ANNOTATION, type SessionStatusStore } from '../../src/main/status/store';
import { StatusSummary, type SummaryPorts } from '../../src/main/status/summary';
import type { UnreadStore } from '../../src/main/status/unread';

// Two projects: P1 has workspaces W1 (s1 working, s2 needs input) and W2 (s3 exited); P2 has W3 with no sessions.
function setup(statuses: Record<string, SessionStatus> = {}, initialUnread: string[] = [], annotations: Record<string, string> = {}) {
  const current = new Map<string, SessionStatus>(Object.entries(statuses));
  let unread = new Set(initialUnread);
  const unreadStore: UnreadStore = {
    load: () => new Set(unread),
    save: (ids) => {
      unread = new Set(ids);
    },
  };
  const ports: SummaryPorts = {
    statuses: {
      get: (id) => {
        const status = current.get(id);
        return status === undefined ? null : { sessionId: id, status, at: 0, annotation: annotations[id] ?? null };
      },
    } as Pick<SessionStatusStore, 'get'>,
    unreadStore,
    projectIds: () => ['P1', 'P2'],
    workspaceIds: (p) => (p === 'P1' ? ['W1', 'W2'] : ['W3']),
    sessionsOf: (w) => {
      if (w === 'W1') return [{ id: 's1', running: true }, { id: 's2', running: true }];
      if (w === 'W2') return [{ id: 's3', running: false }];
      return [];
    },
  };
  return { summary: new StatusSummary(ports), setStatus: (id: string, s: SessionStatus) => current.set(id, s), getUnread: () => unread };
}

describe('status summary (011)', () => {
  it('aggregates per workspace and project; a project shows the most urgent child of all its workspaces', () => {
    const { summary } = setup({ s1: 'working', s2: 'needs_input' });
    const snap = summary.snapshot();
    expect(snap.workspaces.W1).toMatchObject({ top: 'needs_input', summary: '1 needs input · 1 working', attention: 1 });
    expect(snap.workspaces.W2).toMatchObject({ top: 'exited', summary: '1 exited' });
    expect(snap.workspaces.W3).toMatchObject({ top: null, summary: '' });
    expect(snap.projects.P1).toMatchObject({ top: 'needs_input', summary: '1 needs input · 1 working · 1 exited' });
  });

  it('a needs_input session with the possible-waiting annotation tops as maybe needs input, and still counts as needs input', () => {
    const { summary } = setup({ s1: 'needs_input', s2: 'working' }, [], { s1: POSSIBLE_WAITING_ANNOTATION });
    const snap = summary.snapshot();
    expect(snap.workspaces.W1).toMatchObject({ top: 'maybe_needs_input', summary: '1 needs input · 1 working', attention: 1 });
    expect(snap.projects.P1.top).toBe('maybe_needs_input');
  });

  it('a possible-waiting annotation on a session that is not running counts as exited', () => {
    const { summary } = setup({ s3: 'needs_input' }, [], { s3: POSSIBLE_WAITING_ANNOTATION });
    expect(summary.snapshot().workspaces.W2).toMatchObject({ top: 'exited', summary: '1 exited' });
  });

  it('a definite needs_input beside a possible-waiting one tops as needs input', () => {
    const { summary } = setup({ s1: 'needs_input', s2: 'needs_input' }, [], { s1: POSSIBLE_WAITING_ANNOTATION });
    expect(summary.snapshot().workspaces.W1.top).toBe('needs_input');
  });

  it('a session with no status yet counts as unknown', () => {
    const { summary } = setup({});
    expect(summary.snapshot().workspaces.W1.counts.unknown).toBe(2);
  });

  it('a status change marks a hidden session unread and it shows in the summary', () => {
    const { summary } = setup({ s1: 'working' });
    summary.onStatusChanged('s1');
    const snap = summary.snapshot();
    expect(snap.unread).toEqual(['s1']);
    expect(snap.workspaces.W1.summary).toBe('1 unread · 1 working · 1 unknown');
  });

  it('a session open in a focused window is not marked; blurring the window and then output marks it', () => {
    const { summary } = setup({ s1: 'working' });
    summary.setVisibility('s1', true);
    summary.onStatusChanged('s1');
    expect(summary.snapshot().unread).toEqual([]);
    summary.setVisibility('s1', false);
    summary.onStatusChanged('s1');
    expect(summary.snapshot().unread).toEqual(['s1']);
  });

  it('output marks a hidden session unread, and output in the visible one does not', () => {
    const { summary } = setup({ s1: 'working', s2: 'working' });
    summary.setVisibility('s1', true);
    summary.onOutput('s1');
    expect(summary.snapshot().unread).toEqual([]);
    summary.onOutput('s2');
    expect(summary.snapshot().unread).toEqual(['s2']);
  });

  it('opening the session with a focused window clears its mark; the mark is saved', () => {
    const { summary, getUnread } = setup({ s1: 'idle' }, []);
    summary.onStatusChanged('s1');
    summary.setVisibility('s1', true);
    expect(summary.snapshot().unread).toEqual([]);
    expect(getUnread().has('s1')).toBe(false);
  });

  it('unread marks from before a restart are in the snapshot straight away', () => {
    const { summary } = setup({ s1: 'working' }, ['s1']);
    expect(summary.snapshot().unread).toEqual(['s1']);
  });

  it('forgetting a session removes its mark from the summary', () => {
    const { summary } = setup({ s1: 'working' }, ['s1']);
    summary.forget('s1');
    expect(summary.snapshot().unread).toEqual([]);
  });
});
