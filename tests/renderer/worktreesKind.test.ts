import { describe, expect, it } from 'vitest';
import { kindAction, kindLabel, kindTooltip } from '../../src/renderer/shells/sidePaneHints';
import { paneKindFrom, parseLayout, DEFAULT_LAYOUT } from '../../src/renderer/shells/sessionLayout';
import { activateEntry, isActivatable } from '../../src/renderer/worktrees/worktreeRows';
import type { WorktreeEntryDto } from '../../src/shared/worktrees';

const entry = (over: Partial<WorktreeEntryDto>): WorktreeEntryDto => ({
  path: '/work/tree',
  branch: 'feature/x',
  head: null,
  detached: false,
  locked: false,
  prunable: false,
  main: false,
  current: false,
  ...over,
});

describe('Worktrees pane kind', () => {
  it('is stored and read back as its own kind, and an unknown stored value still falls back to the shell', () => {
    expect(paneKindFrom('worktrees')).toBe('worktrees');
    expect(paneKindFrom('nonsense')).toBe('shell');
    expect(parseLayout({ kind: 'worktrees', shellShown: true, mode: 'split' }).kind).toBe('worktrees');
    expect(parseLayout(undefined)).toEqual(DEFAULT_LAYOUT);
  });

  it('is labelled Worktrees and has a tooltip without a chord', () => {
    expect(kindLabel('worktrees')).toBe('Worktrees');
    expect(kindAction('worktrees')).toBeNull();
    expect(kindTooltip('worktrees', 'mac')).toBe('Worktrees');
    expect(kindTooltip('worktrees', 'other')).toBe('Worktrees');
  });
});

describe('activating a worktree row', () => {
  it('passes the row directory to the Open in terminal path', () => {
    const opened: string[] = [];
    activateEntry(entry({ path: "/work/it's a tree" }), (dir) => opened.push(dir));
    expect(opened).toEqual(["/work/it's a tree"]);
  });

  it('does nothing for a missing row, which cannot be activated', () => {
    const opened: string[] = [];
    const missing = entry({ prunable: true });
    expect(isActivatable(missing)).toBe(false);
    activateEntry(missing, (dir) => opened.push(dir));
    expect(opened).toEqual([]);
  });

  it('a current row that is also missing is still not activatable', () => {
    expect(isActivatable(entry({ current: true, prunable: true }))).toBe(false);
  });
});
