import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readChanges } from '../../src/main/changes/gitChanges';
import { changePathAbsolute } from '../../src/shared/changes';
import { relativeUnder } from '../../src/shared/revealPath';

// 054 Q1: Changes paths are repository-relative under the git top-level; Files is rooted at the session directory.
// These tests use a top-level that differs from the session directory (a subfolder), and never assume equality.

describe('relativeUnder', () => {
  it('maps a path under a different root to its root-relative path', () => {
    expect(relativeUnder('/work/repo/app', '/work/repo/app/src/a.ts')).toBe('src/a.ts');
  });

  it('returns null for a path above the root (the top-level of a subfolder session)', () => {
    expect(relativeUnder('/work/repo/app', '/work/repo/README.md')).toBeNull();
  });

  it('does not match a sibling folder that shares the prefix', () => {
    expect(relativeUnder('/work/repo/app', '/work/repo/application/x.ts')).toBeNull();
  });

  it('returns an empty string for the root itself and tolerates a trailing slash on the root', () => {
    expect(relativeUnder('/work/repo/app/', '/work/repo/app')).toBe('');
  });

  it('rejects a relative path', () => {
    expect(relativeUnder('/work/repo', 'src/a.ts')).toBeNull();
  });

  it('rejects a parent segment inside the root, and empty or dot segments', () => {
    expect(relativeUnder('/work/repo', '/work/repo/a/../../x')).toBeNull();
    expect(relativeUnder('/work/repo', '/work/repo//x')).toBeNull();
    expect(relativeUnder('/work/repo', '/work/repo/./x')).toBeNull();
  });

  it('accepts a filesystem root', () => {
    expect(relativeUnder('/', '/x/y.ts')).toBe('x/y.ts');
    expect(relativeUnder('/', '/')).toBe('');
  });

  it('uses the given root, not a hardcoded one', () => {
    expect(relativeUnder('/elsewhere/root', '/elsewhere/root/lib/m.ts')).toBe('lib/m.ts');
  });
});

describe('changePathAbsolute', () => {
  it('joins the absolute top-level and a repository-relative path', () => {
    expect(changePathAbsolute('/tmp/top/', 'dir/file.ts')).toBe('/tmp/top/dir/file.ts');
  });
});

const ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.invalid',
  GIT_CONFIG_GLOBAL: '/dev/null',
};

let base: string;

beforeEach(() => {
  base = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'seh-reveal-')));
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

describe('readChanges top-level', () => {
  it('reports the absolute top-level when the session runs in a subfolder', async () => {
    const repo = path.join(base, 'repo');
    const sub = path.join(repo, 'app');
    mkdirSync(sub, { recursive: true });
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo, env: ENV });
    writeFileSync(path.join(repo, 'top.txt'), 'x\n');
    writeFileSync(path.join(sub, 'inner.txt'), 'y\n');
    const snap = await readChanges(sub);
    expect(snap.state).toBe('ok');
    expect(snap.top).toBe(repo);
    const paths = snap.entries.map((e) => changePathAbsolute(snap.top as string, e.path)).sort();
    expect(paths).toEqual([path.join(repo, 'app/inner.txt'), path.join(repo, 'top.txt')].sort());
  });

  it('reports null top for a folder that is not a repository', async () => {
    const snap = await readChanges(base);
    expect(snap.top).toBeNull();
  });
});
