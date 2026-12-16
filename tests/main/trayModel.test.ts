import { describe, expect, it, vi } from 'vitest';
import { glyphBitmap, GLYPHS } from '../../src/main/notify/trayIcons';
import { onModelChange, STATE_LABEL, trayMenu, trayModel, type TrayVariant } from '../../src/main/notify/trayModel';
import type { SessionStatus } from '../../src/main/status/adapters';
import { POSSIBLE_WAITING_ANNOTATION, SessionStatusStore } from '../../src/main/status/store';
import { StatusSummary } from '../../src/main/status/summary';
import { statusDisplay } from '../../src/renderer/status/display';

// A real summary over a real status store; `running` lists the sessions of the one workspace.
function app(ids: string[]) {
  let clock = 0;
  let summary: StatusSummary | null = null;
  const store = new SessionStatusStore((c) => summary?.onStatusChanged(c.sessionId), () => ++clock);
  const running = new Set(ids);
  summary = new StatusSummary({
    statuses: store,
    unreadStore: { load: () => new Set(), save: () => undefined },
    projectIds: () => ['p'],
    workspaceIds: () => ['w'],
    sessionsOf: () => ids.map((id) => ({ id, running: running.has(id) })),
  });
  const set = (id: string, status: SessionStatus, annotation: string | null = null) => store.set(id, status, annotation);
  const model = () => {
    const { overall, entries } = summary!.attention();
    return trayModel(overall, entries, (id) => ({ name: id, workspace: 'api' }));
  };
  return { summary: summary!, set, model, running };
}

describe('badge and tray (012)', () => {
  it('counts needs input, error and unread idle, listed by priority then recency', () => {
    const t = app(['idle', 'err', 'old', 'new', 'maybe', 'busy']);
    t.set('idle', 'idle');
    t.set('err', 'error');
    t.set('old', 'needs_input');
    t.set('new', 'needs_input');
    t.set('maybe', 'needs_input', POSSIBLE_WAITING_ANNOTATION);
    t.set('busy', 'working');
    const model = t.model();
    expect(model.count).toBe(5);
    expect(model.header).toBe('5 sessions need attention');
    expect(model.items.map((i) => i.label)).toEqual([
      'maybe (api) — Maybe needs input',
      'new (api) — Needs input',
      'old (api) — Needs input',
      'err (api) — Error',
      'idle (api) — Idle, unread',
    ]);
  });

  it('updates when a session is viewed, changes status or ends', () => {
    const t = app(['a', 'b']);
    t.set('a', 'idle');
    t.set('b', 'needs_input');
    expect(t.model().count).toBe(2);
    // Viewing clears the unread idle; the visible needs input still counts.
    t.summary.setVisibility('a', true);
    t.summary.setVisibility('b', true);
    expect(t.model()).toMatchObject({ count: 1, header: '1 session needs attention' });
    t.running.delete('b');
    expect(t.model()).toMatchObject({ count: 0, header: 'No sessions need attention', items: [] });
  });

  it('picks the icon from the top status and the tooltip from the counters', () => {
    const cases: [SessionStatus, TrayVariant][] = [
      ['working', 'working'],
      ['idle', 'idleUnread'],
      ['needs_input', 'needsInput'],
      ['error', 'error'],
      ['off', 'default'],
    ];
    for (const [status, variant] of cases) {
      const t = app(['s']);
      t.set('s', status);
      expect(t.model().variant).toBe(variant);
    }
    const seen = app(['s']);
    seen.summary.setVisibility('s', true);
    seen.set('s', 'idle');
    expect(seen.model()).toMatchObject({ variant: 'default', tooltip: 'SE Harness: 1 idle' });
    expect(app([]).model().tooltip).toBe('SE Harness');
  });

  it('truncates a long name to 60 characters', () => {
    const t = app(['n'.repeat(80)]);
    t.set('n'.repeat(80), 'error');
    expect(t.model().items[0].label).toBe(`${'n'.repeat(59)}… (api) — Error`);
  });

  it('builds the menu: header, sessions, Show window and Quit', () => {
    const t = app(['a']);
    t.set('a', 'error');
    const actions = { openSession: vi.fn(), showWindow: vi.fn(), quit: vi.fn() };
    const menu = trayMenu(t.model(), actions);
    expect(menu.map((m) => ('label' in m ? m.label : '-'))).toEqual([
      '1 session needs attention', '-', 'a (api) — Error', '-', 'Show window', 'Quit',
    ]);
    for (const item of menu) if ('click' in item) item.click?.();
    expect(actions.openSession).toHaveBeenCalledWith('a');
    expect(actions.showWindow).toHaveBeenCalledTimes(1);
    expect(actions.quit).toHaveBeenCalledTimes(1);
    expect(trayMenu(app([]).model(), actions).map((m) => ('label' in m ? m.label : '-'))).toEqual([
      'No sessions need attention', '-', 'Show window', 'Quit',
    ]);
  });

  it('applies the model only when it changed', () => {
    const t = app(['a']);
    const apply = vi.fn();
    const refresh = onModelChange(t.model, apply);
    refresh();
    refresh();
    t.set('a', 'error');
    refresh();
    expect(apply).toHaveBeenCalledTimes(2);
  });

  it('uses the 011 labels and five different 16×16 shapes', () => {
    expect(STATE_LABEL.needs_input).toBe(statusDisplay('needs_input').label);
    expect(STATE_LABEL.maybe_needs_input).toBe(statusDisplay('maybe_needs_input').label);
    expect(STATE_LABEL.error).toBe(statusDisplay('error').label);
    const shapes = Object.values(GLYPHS);
    expect(new Set(shapes.map((g) => g.join(''))).size).toBe(5);
    for (const g of shapes) expect(g.map((row) => row.length)).toEqual(Array(16).fill(16));
    expect(glyphBitmap('error', 'darwin').buffer).toHaveLength(32 * 32 * 4);
  });
});
