import { describe, expect, it } from 'vitest';
import { typedNameMatches } from '../../src/renderer/sessions/SessionDialogs';

describe('typed project name (014 hard delete)', () => {
  it('matches exactly, ignoring surrounding spaces only', () => {
    expect(typedNameMatches('Alpha', 'Alpha')).toBe(true);
    expect(typedNameMatches('  Alpha ', 'Alpha')).toBe(true);
    expect(typedNameMatches('alpha', 'Alpha')).toBe(false);
    expect(typedNameMatches('Alpha X', 'Alpha')).toBe(false);
    expect(typedNameMatches('', 'Alpha')).toBe(false);
  });
});
