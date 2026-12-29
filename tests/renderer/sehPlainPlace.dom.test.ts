// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FilesPanel } from '../../src/renderer/files/FilesPanel';
import { onlyInSessionFolder, startingFilesPlace } from '../../src/renderer/files/filesPlace';
import { resetSehViews, useRepoFocus, useSehPick, type SehProjectPick } from '../../src/renderer/seh/sehPick';
import { WorktreesPanel } from '../../src/renderer/worktrees/WorktreesPanel';
import type { SehTaskContextState, SehTasksState } from '../../src/renderer/tasks/useSehTasks';
import type { SehPlaceDto, SehRepoState, SehSnapshotDto } from '../../src/shared/sehTasks';
import { TerminalWorktrees } from '../../src/renderer/shells/TerminalWorktrees';
import type { ShellScopeDto } from '../../src/shared/api';
import type { WorktreesSnapshotDto } from '../../src/shared/worktrees';

// 124: the directory of a project without git in Files and the Terminal.
Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);

let root: Root;
let container: HTMLDivElement;
let listed: (string | null | undefined)[];

const plainList = (dir: string): WorktreesSnapshotDto => ({ state: 'project-plain', message: null, entries: [], seh: { own: '/seh', start: null, dir } });

beforeEach(() => {
  globalThis.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  resetSehViews();
  listed = [];
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  Reflect.set(window, 'seh', {
    worktrees: { list: async (scope: ShellScopeDto) => plainList(`/seh/${scope.project}`) },
    files: {
      list: async (_scope: ShellScopeDto, _rel: string, worktree: string | null) => {
        listed.push(worktree);
        return [];
      },
      watch: async () => undefined,
      unwatch: async () => undefined,
      onChanged: () => () => undefined,
      relativeTo: async () => null,
    },
    changes: { marks: async () => null },
    uiState: { get: async () => null, set: async () => undefined },
    settings: { get: async () => null },
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function show(element: ReactElement): Promise<void> {
  await act(async () => {
    root.render(element);
  });
}

const pick = (over: Partial<SehProjectPick> = {}): SehProjectPick => ({
  state: 'ready',
  project: 'app',
  names: ['app'],
  ownRepo: false,
  filesOwn: true,
  dirs: { app: '/seh/app' },
  noRepo: ['app'],
  own: '/seh',
  nearest: null,
  choose: () => undefined,
  named: null,
  ...over,
});

it.each<[string, Partial<SehProjectPick>, boolean, boolean]>([
  ['the project directory from the seh directory', { nearest: null, filesOwn: true }, false, true],
  ['the project directory from a nested project', { nearest: 'sub', filesOwn: true }, false, true],
  ['the session folder inside the project', { nearest: 'app' }, true, false],
  ['the session folder of a project with git that holds it, as before', { noRepo: [], nearest: null, filesOwn: true }, true, false],
  ['the project directory of an unrelated project with git, as before', { noRepo: [], filesOwn: false }, false, false],
])('starts Files on %s', (_name, over, own, byPath) => {
  expect(startingFilesPlace(pick(over))).toEqual({ project: 'app', own, byPath });
});

const files = (seh: SehProjectPick, props: Record<string, unknown> = {}): ReactElement =>
  createElement(FilesPanel, { scope: { kind: 'session', id: 's', project: 'app' }, seh, name: 's', mode: 'session', onOpenInTerminal: () => undefined, directory: '/seh/app', place: { own: false }, ...props });

const trigger = (): HTMLButtonElement | null => container.querySelector('.worktree-select button.select__trigger');

async function open(): Promise<HTMLElement[]> {
  await act(async () => {
    trigger()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    trigger()!.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
  });
  return [...document.querySelectorAll<HTMLElement>('[role="option"]')];
}

it('reads the project directory and offers both directories, under the label Directory', async () => {
  const onPlace = vi.fn();
  await show(files(pick(), { onPlace }));
  await vi.waitFor(() => expect(listed).toContain('/seh/app'));
  expect(container.querySelector('.worktree-select__label')?.textContent).toBe('Directory');
  const options = await open();
  expect(options.map((o) => o.textContent)).toEqual(['Project directory — /seh/app', 'Session directory — /seh']);
  await act(async () => options[1].click());
  expect(onPlace).toHaveBeenCalledWith(true);
  expect(container.querySelector('.worktree-foreign')).toBeNull();
});

it('has no select when the two directories are one', async () => {
  await show(files(pick({ own: '/seh/app' })));
  await vi.waitFor(() => expect(listed).toContain('/seh/app'));
  expect(trigger()).toBeNull();
});

it('says "Worktree not available" where the select is hidden', async () => {
  await show(files(pick({ own: '/seh/app' }), { vanishedNotice: true }));
  expect(container.querySelector('[role="alert"]')?.textContent).toBe('Worktree not available');
});

const terminal = (props: Record<string, unknown>): ReactElement =>
  createElement(TerminalWorktrees, { scope: { kind: 'session', id: 't' }, names: ['app', 'web'], value: null, project: null, onChange: () => undefined, vanishedNotice: false, onVanished: () => undefined, ...props });

it('marks only the nearest project as current in the Terminal', async () => {
  await show(terminal({ nearest: 'web' }));
  await vi.waitFor(() => expect(trigger()!.disabled).toBe(false));
  expect((await open()).map((o) => o.textContent)).toEqual(['Project directory — /seh/app', 'Project directory — /seh/web (current)']);
});

it('says which directory is viewed when it is not the current one, and goes back', async () => {
  const onChange = vi.fn();
  const onVanished = vi.fn();
  await show(terminal({ nearest: 'web', value: '/seh/app', project: 'app', onChange, onVanished }));
  await vi.waitFor(() => expect(container.querySelector('.worktree-foreign span')?.textContent).toBe("Viewing the app directory, not this session's directory"));
  expect(trigger()!.textContent).toContain('app: Project directory — /seh/app');
  await act(async () => container.querySelector<HTMLButtonElement>('.worktree-foreign button')!.click());
  expect(onChange).toHaveBeenCalledWith(null, null);
  expect(container.querySelector('[role="status"]')?.textContent).toBe('Showing the session directory');
  expect(onVanished).not.toHaveBeenCalled();
});

// The signal chain: a new snapshot, the place read again, the panels that read the pick.
let repo: SehRepoState;
const placeNow = (): SehPlaceDto => ({ ownRepo: false, filesOwn: { app: true }, dirs: { app: '/seh/app' }, own: '/seh', nearest: null, repos: { app: repo }, rootRepo: false });

function Live({ snapshot }: { snapshot: SehSnapshotDto }): ReactElement | null {
  const tasks: SehTasksState = { snapshot, error: null, refresh: async () => undefined, switching: false, choose: () => undefined };
  const context: SehTaskContextState = { context: null, failed: false };
  const seh = useSehPick({ kind: 'session', id: 'live' }, tasks, context);
  useRepoFocus(seh?.state === 'ready' ? seh.signal : undefined);
  if (seh?.state !== 'ready') return null;
  return createElement(
    'div',
    { className: 'side-pane' },
    createElement(WorktreesPanel, { scope: { kind: 'session', id: 'live', project: 'app' }, seh, onChoose: () => undefined, onOpenInTerminal: () => undefined }),
    createElement('button', { type: 'button', role: 'tab', 'aria-selected': true }, 'Worktrees'),
    seh.noRepo?.includes('app') ? null : createElement('button', { type: 'button', className: 'gone' }, 'goes with the repository'),
  );
}

const snapshotNow = (): SehSnapshotDto =>
  ({ state: 'ok', tasks: [], groups: [], seh: { registry: null, project: 'app', projects: [{ name: 'app', noRepo: repo === 'none' }] } }) as unknown as SehSnapshotDto;

it('says once that the repository went and came back, and keeps focus off the body', async () => {
  const seh = Reflect.get(window, 'seh') as { worktrees: { list(): Promise<WorktreesSnapshotDto> }; tasks?: { place(): Promise<SehPlaceDto> } };
  seh.tasks = { place: async () => placeNow() };
  seh.worktrees.list = async () => (repo === 'none' ? plainList('/seh/app') : { state: 'ok', message: null, entries: [] });
  const said = (): string => container.querySelector('[role="status"].visually-hidden')?.textContent ?? '';
  repo = 'git';
  await show(createElement(Live, { snapshot: snapshotNow() }));
  await vi.waitFor(() => expect(container.querySelector('.gone')).not.toBeNull());
  await act(async () => container.querySelector<HTMLElement>('.gone')!.focus());
  // While nothing changes, a new snapshot reads no list again.
  const reads = vi.spyOn(seh.worktrees, 'list');
  await show(createElement(Live, { snapshot: snapshotNow() }));
  expect(reads).not.toHaveBeenCalled();
  repo = 'none';
  await show(createElement(Live, { snapshot: snapshotNow() }));
  await vi.waitFor(() => expect(said()).toBe('app has no git repository of its own, so it has no worktrees.'));
  await vi.waitFor(() => expect(document.activeElement?.getAttribute('role')).toBe('tab'));
  repo = 'git';
  await show(createElement(Live, { snapshot: snapshotNow() }));
  await vi.waitFor(() => expect(said()).toBe('app now has a git repository'));
});

it.each<[string, string, Partial<SehProjectPick>, boolean, boolean]>([
  ['a file of the session folder only', '/seh/note.md', {}, false, true],
  ['a file the project directory holds', '/seh/app/a.ts', {}, false, false],
  ['a file outside the session folder', '/else/a.ts', {}, false, false],
  ['a file while the session folder is shown', '/seh/note.md', {}, true, false],
  ['a file of a project with git', '/seh/note.md', { noRepo: [] }, false, false],
])('switches to the session folder for %s: %s', async (_name, file, over, own, expected) => {
  const under = (dir: string): string | null => (file.startsWith(`${dir}/`) ? file.slice(dir.length + 1) : null);
  const stub = Reflect.get(window, 'seh') as { files: { relativeTo(scope: ShellScopeDto, path: string, root: string | null): Promise<string | null> } };
  stub.files.relativeTo = async (_scope, _path, root) => under(root ?? '/seh');
  expect(await onlyInSessionFolder(pick(over), { project: 'app', own, byPath: !own }, null, { kind: 'session', id: 's' }, file)).toBe(expected);
});

it('shows "Project directory" while the chosen main worktree of a lost repository is shown, and the other choice works', async () => {
  const onPlace = vi.fn();
  await show(files(pick(), { onPlace, worktree: '/seh/app', directory: null, place: { own: true } }));
  await vi.waitFor(() => expect(listed).toContain('/seh/app'));
  expect(trigger()!.textContent).toContain('Project directory — /seh/app');
  const options = await open();
  await act(async () => options[1].click());
  expect(onPlace).toHaveBeenCalledWith(true);
});

it('switches to the session folder while the chosen main worktree of a lost repository is shown', async () => {
  const stub = Reflect.get(window, 'seh') as { files: { relativeTo(scope: ShellScopeDto, path: string, root: string | null): Promise<string | null> } };
  stub.files.relativeTo = async (_scope, _path, root) => (root === null ? 'note.md' : null);
  expect(await onlyInSessionFolder(pick(), { project: 'app', own: true, byPath: false }, '/seh/app', { kind: 'session', id: 's' }, '/seh/note.md')).toBe(true);
});
