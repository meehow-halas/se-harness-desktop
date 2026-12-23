import { describe, expect, it } from 'vitest';
import { parseNameStatusZ, parseNumstatZ, parseStatusV2 } from '../../src/main/changes/gitParse';
import { classifyDiffLine, parseUnifiedDiff, expandAllPaths, commitState, commitReadyState, commitPushReadyState, pushState, commitPushState, EXPAND_ALL_CAP, EMPTY_SNAPSHOT, type ChangeEntryDto, type ChangesSnapshotDto } from '../../src/shared/changes';

const z = (...records: string[]) => records.map((r) => `${r}\0`).join('');
const H = '1234567890abcdef1234567890abcdef12345678';

describe('parseStatusV2', () => {
  it('reads branch, upstream and each change kind with paths containing spaces', () => {
    const out = z(
      `# branch.oid ${H}`,
      '# branch.head feature/x',
      '# branch.upstream origin/feature/x',
      `1 .M N... 100644 100644 100644 ${H} ${H} src/my file.ts`,
      `1 A. N... 000000 100644 100644 ${H} ${H} new one.md`,
      `1 .D N... 100644 000000 000000 ${H} ${H} gone.txt`,
      `2 R. N... 100644 100644 100644 ${H} ${H} R100 moved name.ts`,
      'old name.ts',
      `u UU N... 100644 100644 100644 100644 ${H} ${H} ${H} conflict.ts`,
      '? scratch dir/untracked.txt',
    );
    const parsed = parseStatusV2(out);
    expect(parsed.branch).toBe('feature/x');
    expect(parsed.upstream).toBe('origin/feature/x');
    expect(parsed.entries).toEqual([
      { path: 'src/my file.ts', origPath: null, letter: 'M', untracked: false, conflicted: false, added: null, removed: null },
      { path: 'new one.md', origPath: null, letter: 'A', untracked: false, conflicted: false, added: null, removed: null },
      { path: 'gone.txt', origPath: null, letter: 'D', untracked: false, conflicted: false, added: null, removed: null },
      { path: 'moved name.ts', origPath: 'old name.ts', letter: 'R', untracked: false, conflicted: false, added: null, removed: null },
      { path: 'conflict.ts', origPath: null, letter: 'C', untracked: false, conflicted: true, added: null, removed: null },
      { path: 'scratch dir/untracked.txt', origPath: null, letter: 'U', untracked: true, conflicted: false, added: null, removed: null },
    ]);
  });

  it('reports a detached HEAD and no upstream as null', () => {
    const parsed = parseStatusV2(z(`# branch.oid ${H}`, '# branch.head (detached)'));
    expect(parsed).toEqual({ branch: null, upstream: null, ahead: null, entries: [] });
  });

  it('uses the index letter when the worktree column is clean (staged only)', () => {
    const parsed = parseStatusV2(z(`1 M. N... 100644 100644 100644 ${H} ${H} staged.ts`));
    expect(parsed.entries[0].letter).toBe('M');
    expect(parsed.entries[0].path).toBe('staged.ts');
  });
});

describe('parseNameStatusZ', () => {
  it('reads each kind, a rename with both paths, a copy as added, and an unmerged path once', () => {
    const entries = parseNameStatusZ(z('M', 'a b.ts', 'R090', 'old.ts', 'new.ts', 'C100', 'src.ts', 'copy.ts', 'D', 'gone.ts', 'U', 'both.ts', 'M', 'both.ts', 'T', 'link'));
    expect(entries.map((e) => [e.path, e.origPath, e.letter, e.conflicted])).toEqual([
      ['a b.ts', null, 'M', false],
      ['new.ts', 'old.ts', 'R', false],
      ['copy.ts', null, 'A', false],
      ['gone.ts', null, 'D', false],
      ['both.ts', null, 'C', true],
      ['link', null, 'M', false],
    ]);
    expect(parseNameStatusZ('')).toEqual([]);
  });
});

describe('parseNumstatZ', () => {
  it('reads counts, binary as null, and a rename by its new path', () => {
    const out = ['3\t1\tsrc/a.ts\0', '-\t-\tbin.png\0', '0\t2\t\0old.ts\0new.ts\0', '5\t0\tspaced name.md\0'].join('');
    const counts = parseNumstatZ(out);
    expect(counts.get('src/a.ts')).toEqual({ added: 3, removed: 1 });
    expect(counts.get('bin.png')).toEqual({ added: null, removed: null });
    expect(counts.get('new.ts')).toEqual({ added: 0, removed: 2 });
    expect(counts.has('old.ts')).toBe(false);
    expect(counts.get('spaced name.md')).toEqual({ added: 5, removed: 0 });
  });
});

describe('unified diff parsing', () => {
  it('drops file headers, keeps removed lines that start with dashes, and counts +/- lines', () => {
    const diff = [
      'diff --git a/x b/x',
      'index 1..2 100644',
      '--- a/x',
      '+++ b/x',
      '@@ -1,3 +1,3 @@',
      ' keep',
      '--- was a dashed line',
      '+++ now plus',
      '-gone',
      '\\ No newline at end of file',
    ].join('\n');
    const parsed = parseUnifiedDiff(diff);
    expect(parsed.added).toBe(1);
    expect(parsed.removed).toBe(2);
    expect(parsed.lines.map((l) => l.type)).toEqual(['hunk', 'context', 'remove', 'add', 'remove', 'meta']);
    expect(classifyDiffLine('+x', false)).toBeNull();
  });
});

describe('expand all cap', () => {
  it('opens the first 20 sorted paths and says the list was cut', () => {
    const entries = Array.from({ length: 23 }, (_, i) => ({ path: `f${String(22 - i).padStart(2, '0')}` })) as ChangeEntryDto[];
    const result = expandAllPaths(entries);
    expect(result.paths).toHaveLength(EXPAND_ALL_CAP);
    expect(result.paths[0]).toBe('f00');
    expect(result.capped).toBe(true);
    expect(expandAllPaths(entries.slice(0, 20)).capped).toBe(false);
  });
});

describe('action enabled state', () => {
  const change: ChangeEntryDto = { path: 'a', origPath: null, letter: 'M', untracked: false, conflicted: false, added: 1, removed: 0 };
  const base: ChangesSnapshotDto = { ...EMPTY_SNAPSHOT, branch: 'main', upstream: 'origin/main', hasRemote: true, entries: [change], uncommitted: 1, unpushed: true, hasCommits: true };

  it('commit needs changes and a non-empty message, and gives the first reason', () => {
    expect(commitState(base, 'msg', false)).toEqual({ enabled: true, reason: null });
    expect(commitState(base, '   ', false).reason).toBe('empty-message');
    expect(commitState({ ...base, uncommitted: 0 }, 'msg', false).reason).toBe('no-changes');
    expect(commitState({ ...base, uncommitted: 0 }, '', false).reason).toBe('no-changes');
    expect(commitState(base, 'msg', true).reason).toBe('running');
    expect(commitState({ ...base, operation: 'merge' }, 'msg', false).reason).toBe('operation');
    expect(commitState({ ...base, conflicted: true }, 'msg', false).reason).toBe('conflicts');
  });

  it('the commit button is ready with changes, without a message; the form needs one', () => {
    expect(commitReadyState(base, false)).toEqual({ enabled: true, reason: null });
    expect(commitReadyState({ ...base, uncommitted: 0 }, false).reason).toBe('no-changes');
    expect(commitReadyState(base, true).reason).toBe('running');
  });

  it('push needs an upstream, a remote and unpushed commits, not uncommitted changes (104); commit+push needs both and a committable change', () => {
    expect(pushState(base, false).enabled).toBe(true);
    expect(pushState({ ...base, uncommitted: 0, entries: [] }, false).enabled).toBe(true);
    expect(pushState({ ...base, unpushed: false }, false).reason).toBe('nothing-to-push');
    expect(pushState({ ...base, conflicted: true }, false).reason).toBe('conflicts');
    expect(pushState({ ...base, upstream: null }, false).reason).toBe('no-upstream');
    expect(pushState({ ...base, hasRemote: false }, false).reason).toBe('no-remote');
    expect(commitPushState(base, 'msg', false).enabled).toBe(true);
    expect(commitPushReadyState(base, false).enabled).toBe(true);
    expect(commitPushReadyState({ ...base, upstream: null }, false).reason).toBe('no-upstream');
    expect(commitPushReadyState({ ...base, uncommitted: 0 }, false).reason).toBe('no-changes');
    expect(commitPushState({ ...base, upstream: null }, 'msg', false).reason).toBe('no-upstream');
    expect(commitPushState(base, '', false).reason).toBe('empty-message');
  });
});
