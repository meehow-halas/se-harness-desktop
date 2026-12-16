import { describe, expect, it } from 'vitest';
import { parseShellScope } from '../../src/main/shells/ipc';
import { shellScopeKey } from '../../src/shared/shellScope';

describe('shell scope with a worktree (061)', () => {
  it('keys a session shell by its scope and a worktree shell by scope plus worktree path', () => {
    expect(shellScopeKey({ kind: 'session', id: 's1' })).toBe('session:s1');
    expect(shellScopeKey({ kind: 'session', id: 's1', worktree: null })).toBe('session:s1');
    expect(shellScopeKey({ kind: 'session', id: 's1', worktree: '/repo/wt-a' })).toBe('session:s1#/repo/wt-a');
    expect(shellScopeKey({ kind: 'session', id: 's1', worktree: '/repo/wt-b' })).not.toBe(
      shellScopeKey({ kind: 'session', id: 's1', worktree: '/repo/wt-a' }),
    );
  });

  it('accepts an absolute worktree path in the scope and refuses a relative one', () => {
    expect(parseShellScope({ kind: 'session', id: 's1', worktree: '/repo/wt-a' })).toEqual({ kind: 'session', id: 's1', worktree: '/repo/wt-a' });
    expect(parseShellScope({ kind: 'session', id: 's1', worktree: null })).toEqual({ kind: 'session', id: 's1' });
    expect(() => parseShellScope({ kind: 'session', id: 's1', worktree: 'wt-a' })).toThrow('absolute path');
    expect(() => parseShellScope({ kind: 'session', id: 's1', worktree: '' })).toThrow('absolute path');
  });
});
