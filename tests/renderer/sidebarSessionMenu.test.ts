import { describe, expect, it } from 'vitest';
import { openViewActionsFor, rowMenuItems, sessionMenuItems, sidebarActionPlan, type SessionTileAction } from '../../src/renderer/sessions/sessionMenu';
import type { SessionDto, SessionStatusDto } from '../../src/shared/api';
import { primaryChord } from '../../src/shared/shortcuts';

// 043: a sidebar session row offers the open-view set from the shared model: no Open, no Search history for a lost
// session, Delete last. A row action is run with that row's session, so the list must match the model exactly.
const statuses: SessionStatusDto[] = ['running', 'exited', 'killed', 'lost'];

describe('sidebar session menu (043)', () => {
  for (const status of statuses) {
    it(`lists the model's open-view actions for ${status}, without Open`, () => {
      const actions = openViewActionsFor(status, 1, true);
      expect(actions).not.toContain('open');
      expect(actions[0]).toBe('sendNow');
      expect(actions.at(-1)).toBe('delete');
      if (status === 'lost') expect(actions).not.toContain('search');
      else expect(actions).toContain('search');
    });
  }

  it('offers End only for a live session', () => {
    expect(openViewActionsFor('running')).toContain('end');
    expect(openViewActionsFor('exited')).not.toContain('end');
  });

  it('builds menu items in model order, Archive session last after a separator and not destructive-styled (048)', () => {
    const actions: readonly SessionTileAction[] = openViewActionsFor('running');
    const items = sessionMenuItems(actions, () => undefined);
    expect(items.map((i) => i.key)).toEqual(actions);
    const last = items.at(-1);
    expect(last?.key).toBe('delete');
    expect(last?.label).toBe('Archive session…');
    expect(last?.danger).toBeFalsy();
    expect(last?.separatorBefore).toBe(true);
  });

  it('the open session menu shows the Archive session chord on its last item (048 D9)', () => {
    const mac = sessionMenuItems(openViewActionsFor('running'), () => undefined, { delete: primaryChord('archiveSession', 'mac') });
    expect(mac.at(-1)).toMatchObject({ key: 'delete', label: 'Archive session…', shortcut: '⇧⌘W' });
    const linux = sessionMenuItems(openViewActionsFor('running'), () => undefined, { delete: primaryChord('archiveSession', 'linux') });
    expect(linux.at(-1)?.shortcut).toBe('Ctrl+Shift+W');
  });

  it('runs the chosen action with the action it was built for', () => {
    const seen: SessionTileAction[] = [];
    const items = sessionMenuItems(openViewActionsFor('running'), (a) => seen.push(a));
    items.find((i) => i.key === 'rename')?.onSelect();
    expect(seen).toEqual(['rename']);
  });

  it('sends search and resume to the row session and never to the open session', () => {
    expect(sidebarActionPlan('search', 'B', 'A')).toBe('searchTarget');
    expect(sidebarActionPlan('resume', 'B', 'A')).toBe('resume');
    expect(sidebarActionPlan('shell', 'B', 'A')).toBe('shell');
    expect(sidebarActionPlan('rename', 'B', 'A')).toBe('model');
  });

  it('uses the open view search for the open session row only', () => {
    expect(sidebarActionPlan('search', 'A', 'A')).toBe('historyOpen');
    expect(sidebarActionPlan('search', 'B', null)).toBe('searchTarget');
  });

  it('routes every row menu choice with the row session, never another session', () => {
    const row: SessionDto = {
      id: 'B',
      workspaceId: 'w1',
      harnessProfileId: 'h1',
      name: 'Row B',
      status: 'running',
      createdAt: '2026-12-09T10:00:00Z',
    };
    const open: SessionDto = { ...row, id: 'A', name: 'Open A' };
    const seen: { session: SessionDto; action: SessionTileAction }[] = [];
    const items = rowMenuItems(row, (session, action) => seen.push({ session, action }));
    for (const item of items) item.onSelect();
    expect(seen.map((c) => c.action)).toEqual(items.map((i) => i.key));
    for (const call of seen) {
      expect(call.session).toBe(row);
      expect(call.session).not.toBe(open);
    }
    expect(items.map((i) => i.key)).not.toContain('open');
  });
});
