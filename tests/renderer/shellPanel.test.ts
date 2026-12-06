import { describe, expect, it } from 'vitest';
import { clampShellHeight } from '../../src/renderer/shells/ShellPanel';

// The docked shell's splitter (029 D1, D10): arrow keys move it, and it never leaves the 15–70 % band.
describe('shell splitter height', () => {
  it('keeps the height between 15 % and 70 %', () => {
    expect(clampShellHeight(35)).toBe(35);
    expect(clampShellHeight(5)).toBe(15);
    expect(clampShellHeight(120)).toBe(70);
    expect(clampShellHeight(-1)).toBe(15);
  });
});
