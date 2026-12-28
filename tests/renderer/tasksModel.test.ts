import { describe, expect, it } from 'vitest';
import type { SehDocDto, SehTaskDto, SehTrackerReadDto } from '../../src/shared/sehTasks';
import { matches, originChips, rowChips, taskFile, taskName, taskNumber } from '../../src/renderer/tasks/tasksModel';

const file = (path: string): SehDocDto => ({ state: 'file', path, absolutePath: `/repo/${path}` });
const missing: SehDocDto = { state: 'missing', path: null, absolutePath: null };
const inTracker: SehDocDto = { state: 'tracker', path: null, absolutePath: null };
const unread: SehTrackerReadDto = { reading: false, readAt: null, failure: null, content: null };

function task(key: string, title: string | null, trackerKey: string | null = null, docs: Partial<SehTaskDto['docs']> = {}): SehTaskDto {
  return {
    key,
    title,
    status: { kind: 'group', group: 0, raw: 'todo' },
    archived: false,
    worktree: null,
    tracker: trackerKey === null ? null : { key: trackerKey, name: 'Jira', url: null, writes: { spec: false, prompt: false, log: false, status: false }, read: unread, item: unread },
    byKey: false,
    docs: { spec: missing, prompt: missing, log: missing, tests: missing, ...docs },
    needsDesign: false,
    unmetDepends: [],
    unreadDepends: [],
    trackerDepends: [],
    changes: [],
    logUnread: null,
  };
}

describe('the name and number of a task row (117)', () => {
  it.each([
    ['002-login', 'Login screen', null, 'Login screen', '002'],
    ['GG-2455', 'Login', 'GG-2455', 'Login', 'GG-2455'],
    ['040-login', 'Login', 'GG-2455', 'Login', 'GG-2455'],
    ['041-login', 'Login', '7123', 'Login', '7123'],
    ['GG-2455-login', 'Login', null, 'Login', 'GG-2455'],
    ['A_B2-7-login', 'Login', null, 'Login', 'A_B2-7'],
    ['001', 'Login', null, 'Login', '001'],
    ['login', 'Login', null, 'Login', null],
    ['2fa-login', 'Login', null, 'Login', null],
    ['GG-24b-login', 'Login', null, 'Login', null],
    ['gg-24-login', 'Login', null, 'Login', null],
    // Without a title the key is the name, and its own number is not repeated.
    ['002-login', null, null, '002-login', null],
    ['GG-7', null, 'GG-7', 'GG-7', null],
    ['GG-7-login', null, 'GG-7', 'GG-7-login', null],
    ['041-kept', null, 'GG-7', '041-kept', 'GG-7'],
    ['GG-24-login', null, 'GG-2', 'GG-24-login', 'GG-2'],
    ['100-login', null, '10', '100-login', '10'],
  ])('%s titled %s with tracker key %s: "%s", number %s', (key, title, tracker, name, number) => {
    expect(taskName(task(key, title, tracker))).toBe(name);
    expect(taskNumber(task(key, title, tracker))).toBe(number);
  });

  it('leaves the tracker key out of the chips of a row only, and keeps it in search', () => {
    const bound = { ...task('040-login', 'Sign in', 'GG-2455'), worktree: { branch: 'b' }, byKey: true };
    expect(rowChips(bound)).toEqual(['worktree', 'by key']);
    expect(originChips(bound)).toEqual(['worktree', 'GG-2455', 'by key']);
    for (const query of ['040-login', 'sign', 'gg-2455']) expect(matches(bound, query)).toBe(true);
  });
});

describe('the file of a task row (117)', () => {
  it('is the first of spec, prompt and log that is a file', () => {
    const [spec, prompt, log, tests] = ['spec.md', 'prompt.md', 'log.md', 'tests.md'].map(file);
    expect(taskFile(task('a', null, null, { spec, prompt, log, tests }))).toBe('spec.md');
    expect(taskFile(task('a', null, null, { spec: inTracker, prompt, log }))).toBe('prompt.md');
    expect(taskFile(task('a', null, null, { log }))).toBe('log.md');
    expect(taskFile(task('a', null, 'GG-1', { spec: inTracker, tests }))).toBeNull();
  });
});
