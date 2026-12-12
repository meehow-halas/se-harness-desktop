import { describe, expect, it } from 'vitest';
import { parseWorktreePorcelain, shortHead, worktreeEntries } from '../../src/shared/worktrees';

const H1 = '1111111111111111111111111111111111111111';
const H2 = '2222222222222222222222222222222222222222';

describe('parseWorktreePorcelain', () => {
  it('reads main, linked, detached, bare, locked and prunable records; paths keep spaces and apostrophes', () => {
    const text = [
      'worktree /repo',
      `HEAD ${H1}`,
      'branch refs/heads/dev',
      '',
      "worktree /work/it's a tree",
      `HEAD ${H2}`,
      'branch refs/heads/feature/x',
      'locked waiting for review',
      '',
      'worktree /bare-repo.git',
      'bare',
      '',
      'worktree /gone/tree',
      `HEAD ${H2}`,
      'detached',
      'prunable gitdir file points to non-existent location',
      '',
    ].join('\n');
    const records = parseWorktreePorcelain(text);
    expect(records.map((r) => r.path)).toEqual(['/repo', "/work/it's a tree", '/bare-repo.git', '/gone/tree']);
    expect(records[0]).toMatchObject({ branch: 'dev', detached: false, bare: false, locked: false, prunable: false });
    expect(records[1]).toMatchObject({ branch: 'feature/x', locked: true, head: H2 });
    expect(records[2]).toMatchObject({ bare: true });
    expect(records[3]).toMatchObject({ branch: null, detached: true, prunable: true });
  });

  it('gives no records for empty output and ignores a trailing blank line', () => {
    expect(parseWorktreePorcelain('')).toEqual([]);
    expect(parseWorktreePorcelain('\n')).toEqual([]);
    expect(parseWorktreePorcelain(`worktree /a\nHEAD ${H1}\nbranch refs/heads/main\n\n\n`)).toHaveLength(1);
  });

  it('keeps a branch ref that is not under refs/heads/ as written', () => {
    expect(parseWorktreePorcelain('worktree /a\nbranch refs/remotes/x\n')[0].branch).toBe('refs/remotes/x');
  });
});

describe('worktreeEntries', () => {
  it('skips bare records, marks the first record as main and the given current path', () => {
    const records = parseWorktreePorcelain(
      [`worktree /bare.git`, 'bare', '', `worktree /main-tree`, `HEAD ${H1}`, 'branch refs/heads/dev', '', 'worktree /linked', `HEAD ${H2}`, 'detached', ''].join('\n'),
    );
    const entries = worktreeEntries(records, '/linked');
    expect(entries.map((e) => e.path)).toEqual(['/main-tree', '/linked']);
    expect(entries[0]).toMatchObject({ main: false, current: false });
    expect(entries[1]).toMatchObject({ main: false, current: true, detached: true });
  });

  it('marks the first non-bare record as main when the first record is a normal worktree', () => {
    const entries = worktreeEntries(parseWorktreePorcelain(`worktree /main\nHEAD ${H1}\nbranch refs/heads/dev\n\nworktree /b\nHEAD ${H2}\nbranch refs/heads/b\n`), null);
    expect(entries.map((e) => e.main)).toEqual([true, false]);
    expect(entries.every((e) => !e.current)).toBe(true);
  });
});

describe('shortHead', () => {
  it('shows the first seven characters of a commit id and nothing without one', () => {
    expect(shortHead(H1)).toBe('1111111');
    expect(shortHead(null)).toBe('');
  });
});
