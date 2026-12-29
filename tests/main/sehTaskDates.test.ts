import { chmodSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { logDates } from '../../src/main/seh/sehLog';
import { readSehSnapshot } from '../../src/main/seh/sehProject';
import type { SehTaskDates } from '../../src/shared/sehTasks';
import { repo, git, tempDir, write } from './sehFixtures';

// The dates of a task (125), from its log file.

const table = (...rows: [string, string, string][]): string => ['# Feature log', '', '| date | agent | action | note |', '|------|------|------|------|', ...rows.map(([date, agent, note]) => `| ${date} | ${agent} | x | ${note} |`)].join('\n');

const LOG = table(['2026-01-02', 'architect', 'spec'], ['2026-02-03', 'reviewer', 'review: rejected'], ['2026-03-04', 'reviewer', 'fine<br>review: accepted'], ['2026-04-05', 'implementer', 'note']);

describe('logDates', () => {
  it('takes the first and last dated rows and the accepted review', () => {
    expect(logDates(LOG)).toEqual({ created: '2026-01-02', modified: '2026-04-05', finished: '2026-03-04' });
  });

  it('falls back to the last dated row, ignoring a review by another agent', () => {
    expect(logDates(table(['2026-01-02', 'architect', 'spec'], ['2026-02-03', 'implementer', 'review: accepted']))).toEqual({ created: '2026-01-02', modified: '2026-02-03', finished: '2026-02-03' });
  });

  it('takes the last accepted review, skips rows without a real day and drops the time', () => {
    const log = table(['soon', 'architect', 'a'], ['2026-02-30', 'architect', 'b'], ['2026-05-06 14:30', 'reviewer', 'review: accepted'], ['2026-05-08', 'reviewer', 'review: accepted'], ['2026-05-09', 'implementer', 'c'], ['', 'implementer', 'd']);
    expect(logDates(log)).toEqual({ created: '2026-05-06', modified: '2026-05-09', finished: '2026-05-08' });
  });

  it('gives no dates for a log without them, also a tracker one', () => {
    const none: SehTaskDates = { created: null, modified: null, finished: null };
    expect(logDates('')).toEqual(none);
    expect(logDates('reviewer · review\nreview: accepted')).toEqual(none);
  });
});

async function dates(root: string): Promise<Record<string, SehTaskDates>> {
  const snapshot = await readSehSnapshot(root);
  if (snapshot.state !== 'ok') throw new Error('not a seh project');
  return Object.fromEntries(snapshot.tasks.map((t) => [t.key, t.dates]));
}

describe('the dates in the snapshot', () => {
  // Root reads a file whatever its mode.
  it.skipIf(process.getuid?.() === 0)('reads active and archived logs; finished only for a done or archived task', async () => {
    const root = tempDir();
    const spec = (file: string, status: string): void => write(root, file, `---\nstatus: ${status}\n---\nbody\n`);
    write(root, 'harness.config.json', { agents: { statuses: { todo: 'new', 'in progress': 'wip', implemented: 'built', 'in review': 'review', done: 'shipped' } } });
    spec('docs/features/001-done.feature.md', 'shipped');
    write(root, 'docs/feature-log/001-done.log.md', LOG);
    spec('docs/features/002-open.feature.md', 'built');
    write(root, 'docs/feature-log/002-open.log.md', LOG);
    spec('docs/archive/features/003-old.feature.md', 'shipped');
    write(root, 'docs/archive/feature-log/003-old.log.md', LOG);
    spec('docs/features/004-nolog.feature.md', 'shipped');
    // A folder where the log should be is no file; the task is still listed.
    spec('docs/features/005-folder.feature.md', 'shipped');
    write(root, 'docs/feature-log/005-folder.log.md/x', 'x');

    spec('docs/features/006-locked.feature.md', 'shipped');
    write(root, 'docs/feature-log/006-locked.log.md', LOG);
    chmodSync(path.join(root, 'docs/feature-log/006-locked.log.md'), 0o000);

    const full: SehTaskDates = { created: '2026-01-02', modified: '2026-04-05', finished: '2026-03-04' };
    const none: SehTaskDates = { created: null, modified: null, finished: null };
    expect(await dates(root)).toEqual({ '001-done': full, '002-open': { ...full, finished: null }, '003-old': full, '004-nolog': none, '005-folder': none, '006-locked': none });
  });

  it('reads the log of a task from its worktree', async () => {
    const root = tempDir();
    repo(root);
    write(root, 'harness.config.json', {});
    write(root, 'docs/features/001-x.feature.md', '---\nstatus: todo\n---\nbody\n');
    write(root, 'docs/feature-log/001-x.log.md', table(['2026-01-01', 'architect', 'spec']));
    const tree = path.join(root, '.git', 'seh-worktrees', '001-x');
    git(root, 'worktree', 'add', '-q', '-b', '001-x', tree);
    write(tree, 'docs/features/001-x.feature.md', '---\nstatus: todo\n---\nbody\n');
    write(tree, 'docs/feature-log/001-x.log.md', table(['2026-06-06', 'architect', 'spec']));
    expect(await dates(root)).toEqual({ '001-x': { created: '2026-06-06', modified: '2026-06-06', finished: null } });
  });
});
