import { describe, expect, it } from 'vitest';
import type { OrchestrationViewDto } from '../../src/shared/api';
import {
  MAX_CHILDREN_SAVE_ERROR,
  pendingNotices,
  accessibleNameParts,
  childrenText,
  orchestratorBadgeText,
  parseMaxChildrenInput,
  pendingText,
  planMaxChildrenSave,
  createSerialSaver,
  sendFailedText,
  wakeAnnouncement,
} from '../../src/renderer/sessions/orchestrationView';
import { clampMaxChildren } from '../../src/shared/orchestration';
import { menuActionsFor } from '../../src/renderer/sessions/SessionTile';

const none: OrchestrationViewDto = {
  orchestratorId: null,
  orchestratorName: null,
  orchestratorEnded: false,
  liveChildren: 0,
  pendingEvents: 0,
};

function view(extra: Partial<OrchestrationViewDto>): OrchestrationViewDto {
  return { ...none, ...extra };
}

describe('orchestration tile text (016 D1, D2)', () => {
  it('the child count and the pending count are hidden at zero, and singular for one', () => {
    expect(childrenText(0)).toBeNull();
    expect(childrenText(1)).toBe('1 child');
    expect(childrenText(4)).toBe('4 children');
    expect(pendingText(0)).toBeNull();
    expect(pendingText(1)).toBe('1 pending event');
    expect(pendingText(3)).toBe('3 pending events');
  });

  it('the child badge names the orchestrator and says so once it has ended', () => {
    expect(orchestratorBadgeText(none)).toBeNull();
    expect(orchestratorBadgeText(undefined)).toBeNull();
    expect(orchestratorBadgeText(view({ orchestratorId: 'o1', orchestratorName: 'Lead' }))).toBe('← Lead');
    expect(orchestratorBadgeText(view({ orchestratorId: 'o1', orchestratorName: 'Lead', orchestratorEnded: true }))).toBe(
      '← Lead (ended)',
    );
  });
});

describe('accessible name parts (016 D4)', () => {
  it('lists child of, children and pending events in that order, each only when it applies', () => {
    expect(accessibleNameParts(none)).toEqual([]);
    expect(
      accessibleNameParts(view({ orchestratorId: 'o1', orchestratorName: 'Lead', liveChildren: 2, pendingEvents: 1 })),
    ).toEqual(['child of Lead', '2 children', '1 pending event']);
    expect(accessibleNameParts(view({ liveChildren: 3 }))).toEqual(['3 children']);
  });
});

describe('wake announcements (016 D5)', () => {
  it('announces 0 to n as pending events, and n to 0 as sent; other changes are not announced', () => {
    expect(wakeAnnouncement('Lead', 0, 2)).toBe('2 pending events for Lead');
    expect(wakeAnnouncement('Lead', 1, 0)).toBe('Events sent to Lead');
    expect(wakeAnnouncement('Lead', 1, 3)).toBeNull();
    expect(wakeAnnouncement('Lead', 0, 0)).toBeNull();
  });

  it('the send failure text names the session and the reason (016 D6)', () => {
    expect(sendFailedText('Lead', 'pane gone')).toBe('Could not send events to Lead. pane gone');
  });
});

describe('Send now in the tile menu (016 D3)', () => {
  it('is the first item only while events are pending', () => {
    expect(menuActionsFor('running', 2)[0]).toBe('sendNow');
    expect(menuActionsFor('running', 0)).not.toContain('sendNow');
    expect(menuActionsFor('exited', 0)).not.toContain('sendNow');
  });
});

describe('max child sessions input (016 D8)', () => {
  it.each([
    ['1', 1],
    [' 10 ', 10],
    ['7', 7],
  ])('accepts %j as %j', (text, value) => {
    expect(parseMaxChildrenInput(text)).toBe(value);
  });

  it.each(['', '0', '11', '2.5', '-1', 'ten', '3e1'])('refuses %j', (text) => {
    expect(parseMaxChildrenInput(text)).toBeNull();
  });
});

describe('max child sessions save (016 D8)', () => {
  it('a valid new value is saved; the same value is not saved again; bad input is refused without a save', () => {
    expect(planMaxChildrenSave('4', 10)).toEqual({ kind: 'save', value: 4 });
    expect(planMaxChildrenSave('10', 10)).toEqual({ kind: 'same' });
    expect(planMaxChildrenSave('11', 10)).toEqual({ kind: 'invalid' });
    expect(planMaxChildrenSave('', 10)).toEqual({ kind: 'invalid' });
  });

  it('a failed save reports the last stored value and says the setting could not be saved', async () => {
    const results: unknown[] = [];
    const save = createSerialSaver(() => Promise.reject(new Error('disk full')), 10);
    await save(4, (r) => results.push(r));
    expect(results).toEqual([{ value: 10, error: MAX_CHILDREN_SAVE_ERROR }]);
  });

  it('a successful save keeps the new value and no error', async () => {
    const saved: number[] = [];
    const results: unknown[] = [];
    const save = createSerialSaver((value) => {
      saved.push(value);
      return Promise.resolve();
    }, 10);
    await save(4, (r) => results.push(r));
    expect(saved).toEqual([4]);
    expect(results).toEqual([{ value: 4, error: null }]);
  });

  it('saves run one after another, and an earlier failure does not revert to a value no longer stored (C5.5)', async () => {
    const stored: number[] = [];
    let release: () => void = () => undefined;
    const save = createSerialSaver((value) => {
      if (value === 5) return new Promise<void>((_, reject) => (release = () => reject(new Error('disk full'))));
      stored.push(value);
      return Promise.resolve();
    }, 10);
    const results: { value: number; error: string | null }[] = [];
    const settle = (r: { value: number; error: string | null }) => results.push(r);
    const first = save(5, settle);
    const second = save(7, settle);
    expect(stored).toEqual([]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    release();
    await first;
    await second;
    expect(stored).toEqual([7]);
    expect(results).toEqual([
      { value: 10, error: MAX_CHILDREN_SAVE_ERROR },
      { value: 7, error: null },
    ]);
  });

  it.each([
    [0, 1],
    [50, 10],
    [1.5, 10],
    ['7', 10],
    [null, 10],
    [7, 7],
  ])('the app and the field use %j as %j', (stored, value) => {
    expect(clampMaxChildren(stored)).toBe(value);
  });
});

describe('pending announcements (016 D5)', () => {
  const lead = (id: string, pending: number, status = 'running') => ({ id, name: 'Lead', status, orchestration: { pendingEvents: pending } });

  it('a session seen for the first time only records its count (no announcement at app start)', () => {
    const first = pendingNotices({}, [lead('o1', 2)]);
    expect(first.messages).toEqual([]);
    expect(first.before).toEqual({ o1: 2 });
  });

  it('0→n and n→0 of a running session are announced', () => {
    const up = pendingNotices({ o1: 0 }, [lead('o1', 1)]);
    expect(up.messages).toEqual(['1 pending event for Lead']);
    const sent = pendingNotices({ o1: 1 }, [lead('o1', 0)]);
    expect(sent.messages).toEqual(['Events sent to Lead']);
  });

  it('an orchestrator that ends with queued events is not announced as sent', () => {
    const ended = pendingNotices({ o1: 2 }, [lead('o1', 0, 'exited')]);
    expect(ended.messages).toEqual([]);
    expect(ended.before).toEqual({ o1: 0 });
  });

  it('a session that disappears is dropped from the record', () => {
    const gone = pendingNotices({ o1: 1, o2: 1 }, [lead('o1', 1)]);
    expect(gone.before).toEqual({ o1: 1 });
  });
});

