import { describe, expect, it } from 'vitest';
import { endedBannerText, menuActionsFor } from '../../src/renderer/sessions/SessionTile';
import { nextMenuIndex } from '../../src/renderer/ui/menuKeys';
import { sessionStatusView } from '../../src/renderer/status/sessionStatus';
import type { SessionDto } from '../../src/shared/api';

// Each status has one label and one tooltip sentence (025); an exit shows its code.
const base: SessionDto = {
  id: 's',
  workspaceId: 'w',
  harnessProfileId: 'p',
  name: 'n',
  status: 'running',
  exitCode: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  endedAt: null,
};

describe('the one session status (025)', () => {
  it.each([
    [{ status: 'exited' as const, exitCode: 7 }, 'Exited (7)', 'The process ended with exit code 7.'],
    [{ status: 'exited' as const, exitCode: null }, 'Exited (?)', 'The process ended. The exit code is not known.'],
    [{ status: 'killed' as const, exitCode: null }, 'Killed', 'This session was ended.'],
    [{ status: 'lost' as const, exitCode: null }, 'Lost', "The app could not reattach to this session's process."],
  ])('%j reads as %s with its one sentence', (change, label, tooltip) => {
    const view = sessionStatusView({ ...base, ...change });
    expect(view.label).toBe(label);
    expect(view.tooltip).toBe(tooltip);
    expect(view.ended).toBe(true);
  });

  it('a running session shows its live status, Unknown before the first one', () => {
    expect(sessionStatusView(base, 'needs_input').label).toBe('Needs input');
    expect(sessionStatusView(base, null).label).toBe('Unknown');
    expect(sessionStatusView(base).ended).toBe(false);
  });
});

// Ended sessions (006 D14): an exit shows its code; a session ended with End session says so; live and lost have none.
describe('endedBannerText', () => {
  it('names the exit code after a natural exit', () => {
    expect(endedBannerText({ ...base, status: 'exited', exitCode: 7 })).toBe(
      'This session ended with exit code 7. The output is read-only.',
    );
  });

  it('says the session was ended after End session (killed)', () => {
    expect(endedBannerText({ ...base, status: 'killed', exitCode: null })).toBe('This session was ended. The output is read-only.');
  });

  it('has no banner for a running or lost session', () => {
    expect(endedBannerText({ ...base, status: 'running' })).toBeNull();
    expect(endedBannerText({ ...base, status: 'lost' })).toBeNull();
  });
});

// Menu (006 D4): End session is offered only for live sessions.
describe('menuActionsFor', () => {
  it('offers End session only while the session is running; Archive session is last for every status', () => {
    expect(menuActionsFor('running')).toEqual(['open', 'search', 'shell', 'rename', 'end', 'delete']);
    expect(menuActionsFor('exited')).toEqual(['open', 'search', 'shell', 'rename', 'delete']);
    expect(menuActionsFor('killed')).toEqual(['open', 'search', 'shell', 'rename', 'delete']);
    expect(menuActionsFor('lost')).toEqual(['open', 'search', 'shell', 'rename', 'delete']);
  });
});

// Keyboard movement in the menu: arrows wrap, Home and End jump, other keys do nothing.
describe('nextMenuIndex', () => {
  it('moves down and up, wrapping at both ends', () => {
    expect(nextMenuIndex(0, 'ArrowDown', 3)).toBe(1);
    expect(nextMenuIndex(2, 'ArrowDown', 3)).toBe(0);
    expect(nextMenuIndex(0, 'ArrowUp', 3)).toBe(2);
    expect(nextMenuIndex(1, 'ArrowUp', 3)).toBe(0);
  });

  it('jumps with Home and End', () => {
    expect(nextMenuIndex(1, 'Home', 3)).toBe(0);
    expect(nextMenuIndex(0, 'End', 3)).toBe(2);
  });

  it('ignores other keys and an empty menu', () => {
    expect(nextMenuIndex(0, 'a', 3)).toBeNull();
    expect(nextMenuIndex(0, 'ArrowDown', 0)).toBeNull();
  });
});
