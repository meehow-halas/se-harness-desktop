import { describe, expect, it } from 'vitest';
import { filterPalette, type PaletteItem } from '../../src/renderer/projects/shortcutTargets';
import { paletteTaskItems } from '../../src/renderer/tasks/paletteTasks';
import type { SehSnapshotDto, SehStatusDto, SehTaskDto } from '../../src/shared/sehTasks';

// 102: which tasks become rows, their chips, and where the group stands.
const task = (key: string, title: string | null, status: SehStatusDto, over: Partial<SehTaskDto> = {}): SehTaskDto => ({
  key,
  title,
  status,
  archived: false,
  worktree: null,
  tracker: null,
  byKey: false,
  docs: {} as SehTaskDto['docs'],
  needsDesign: false,
  unmetDepends: [],
  unreadDepends: [],
  changes: [],
  logUnread: null,
  trackerDepends: [],
  ...over,
});
const tracked = (key: string): SehTaskDto['tracker'] => ({ key }) as SehTaskDto['tracker'];
const step = (group: number, raw: string): SehStatusDto => ({ kind: 'group', group, raw });
const snapshot = (tasks: SehTaskDto[], configError: string | null = null): Extract<SehSnapshotDto, { state: 'ok' }> => ({
  state: 'ok',
  root: '/r',
  prefix: '_',
  groups: ['a', 'b', 'c', 'd', 'e'],
  tasks,
  configError,
  folderErrors: [],
  tracker: null,
  sehSkew: null,
  unreadable: false,
});
const chips = (of: SehTaskDto): readonly string[] | undefined => paletteTaskItems(snapshot([of]))[0]?.chips;

describe('palette task rows (102)', () => {
  it('leaves out archived tasks and the last step, and everything while the config is unreadable', () => {
    const tasks = [task('1', 'x', step(1, 'b')), task('2', 'x', step(4, 'e')), task('3', 'x', step(0, 'a'), { archived: true })];
    expect(paletteTaskItems(snapshot(tasks)).map((i) => i.id)).toEqual(['task:1']);
    expect(paletteTaskItems(snapshot(tasks, 'bad json'))).toEqual([]);
  });

  it('gives every row one status chip, then worktree, a differing tracker key and "by key"', () => {
    expect(chips(task('1', 'x', { kind: 'none' }))).toEqual(['no status']);
    expect(chips(task('1', 'x', { kind: 'unknown', raw: 'Weird' }))).toEqual(['Weird']);
    expect(chips(task('1', 'x', { kind: 'unreadable' }))).toEqual(['spec unreadable']);
    expect(chips(task('1', 'x', { kind: 'tracker', reading: false }))).toEqual(['status not read']);
    expect(chips(task('1', 'x', { kind: 'tracker', reading: true }))).toEqual(['reading status…']);
    expect(chips(task('1', 'x', step(0, 'a'), { worktree: { branch: 'b' }, tracker: tracked('AB-7') }))).toEqual(['a', 'worktree', 'AB-7']);
    expect(chips(task('AB-8', null, step(0, 'a'), { byKey: true, tracker: tracked('AB-8') }))).toEqual(['a', 'by key']);
    expect(paletteTaskItems(snapshot([task('AB-8', null, step(0, 'a'))]))[0]).toMatchObject({ name: 'AB-8', context: '' });
  });

  it('orders by the start of a key, title or tracker key, then a word start, "-" included, then the rest', () => {
    const items = paletteTaskItems(
      snapshot([
        task('40-xlog', 'Middle', step(0, 'a')),
        task('30-login', 'Second', step(0, 'a')),
        task('20-a', 'Log view', step(0, 'a')),
        task('10-a', 'Other', step(0, 'a'), { tracker: tracked('LOG-1') }),
        task('9-b', 'The log', step(0, 'a')),
      ]),
    );
    expect(filterPalette(items, 'log')[0]?.items.map((i) => i.id)).toEqual(['task:20-a', 'task:10-a', 'task:30-login', 'task:9-b', 'task:40-xlog']);
  });

  it('stands below every live group and above the archived sessions, whatever the match score', () => {
    const other = (id: string, group: PaletteItem['group'], name: string): PaletteItem => ({ id, group, name, context: '' });
    const items = [
      ...paletteTaskItems(snapshot([task('099-x', 'Settings page', step(0, 'a'))])),
      other('archived', 'Archived sessions', 'Settings old'),
      other('action', 'Actions', 'Open settings'),
    ];
    expect(filterPalette(items, 'settings').map((s) => s.group)).toEqual(['Actions', 'Tasks', 'Archived sessions']);
    expect(filterPalette(items, '').map((s) => s.group)).toEqual(['Actions']);
  });
});

describe('the mark of an open change (107)', () => {
  it('follows the status, before where the task is from', () => {
    const of = task('1', 'One', step(2, 'built'), { changes: ['x'], worktree: { branch: '1' } });
    expect(chips(of)).toEqual(['built', 'changed', 'worktree']);
  });
});
