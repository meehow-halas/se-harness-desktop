import { describe, expect, it } from 'vitest';
import { endedBannerText, lifecycleText, menuActionsFor, nextMenuIndex } from '../../src/renderer/sessions/SessionTile';
import type { SessionDto } from '../../src/shared/api';

// The footer text is the lifecycle (006 D2). Each status has its own text; an exit shows its code.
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

describe('lifecycleText', () => {
  it.each([
    [{ status: 'running' as const, exitCode: null }, 'Running'],
    [{ status: 'exited' as const, exitCode: 7 }, 'exited (7)'],
    [{ status: 'exited' as const, exitCode: null }, 'exited (?)'],
    [{ status: 'killed' as const, exitCode: null }, 'killed'],
    [{ status: 'lost' as const, exitCode: null }, 'lost'],
  ])('%j reads as %s', (change, text) => {
    expect(lifecycleText({ ...base, ...change })).toBe(text);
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
  it('offers End session only while the session is running; Delete session is last for every status', () => {
    expect(menuActionsFor('running')).toEqual(['open', 'search', 'rename', 'end', 'delete']);
    expect(menuActionsFor('exited')).toEqual(['open', 'search', 'rename', 'delete']);
    expect(menuActionsFor('killed')).toEqual(['open', 'search', 'rename', 'delete']);
    expect(menuActionsFor('lost')).toEqual(['open', 'search', 'rename', 'delete']);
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
