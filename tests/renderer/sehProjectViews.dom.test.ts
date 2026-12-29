// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ChangesPanel } from '../../src/renderer/changes/ChangesPanel';
import { readComparison, saveComparison } from '../../src/renderer/changes/comparisonStore';
import { STRINGS } from '../../src/renderer/projects/strings';
import { resetSehViews, setOutcomeToast, setProjectOnScreen, type SehProjectPick } from '../../src/renderer/seh/sehPick';
import { TerminalWorktrees } from '../../src/renderer/shells/TerminalWorktrees';
import { WorktreeSelect } from '../../src/renderer/worktrees/WorktreeSelect';
import { WorktreesPanel } from '../../src/renderer/worktrees/WorktreesPanel';
import type { ShellScopeDto } from '../../src/shared/api';
import { EMPTY_SNAPSHOT, type ChangeActionResultDto, type ChangesSnapshotDto } from '../../src/shared/changes';
import { noteInProject, parseStoredNotes } from '../../src/shared/reviewNotes';
import type { WorktreeEntryDto, WorktreesSnapshotDto } from '../../src/shared/worktrees';

// 113: Changes, Worktrees and the Terminal follow or list the seh projects.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOTES = {
  notes: {
    state: { notes: [], removed: null },
    add: () => undefined,
    edit: () => undefined,
    remove: () => undefined,
    clear: () => undefined,
    markInserted: () => undefined,
    restore: () => undefined,
    replaceRefs: () => undefined,
    draft: '',
    setDraft: () => undefined,
    composer: null,
    setComposer: () => undefined,
  },
  inputStatus: 'idle' as const,
  onInsertText: () => undefined,
};

const entry = (path: string, branch: string): WorktreeEntryDto => ({
  path,
  branch,
  head: 'abcdef1234',
  detached: false,
  locked: false,
  prunable: false,
  main: true,
  current: false,
});

const listOf = (name: string): WorktreesSnapshotDto =>
  name === 'docs'
    ? { state: 'project-missing', message: 'docs', problem: { path: 'docs/', why: 'missing', detail: '' }, entries: [], seh: { own: '/seh', start: null, dir: null } }
    : { state: 'ok', message: null, entries: [entry(`/seh/${name}`, 'main')], seh: { own: '/seh', start: `/seh/${name}`, dir: `/seh/${name}` } };

let root: Root;
let container: HTMLDivElement;
let commits: { scope: ShellScopeDto; message: string }[];
let finishCommit: (result: ChangeActionResultDto) => void;

const snapshot: ChangesSnapshotDto = { ...EMPTY_SNAPSHOT, state: 'ok', top: '/seh/app', uncommitted: 3, entries: [{ path: 'src/a.ts', origPath: null, letter: 'M', untracked: false, added: 1, removed: 0 }] };

beforeEach(() => {
  resetSehViews();
  commits = [];
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  (window as { seh?: unknown }).seh = {
    worktrees: { list: async (scope: ShellScopeDto) => listOf(scope.project ?? '') },
    changes: {
      status: async () => snapshot,
      counts: async () => ({ app: 3, web: 0, docs: null }),
      commit: (scope: ShellScopeDto, message: string) => {
        commits.push({ scope, message });
        return new Promise<ChangeActionResultDto>((resolve) => {
          finishCommit = resolve;
        });
      },
    },
    uiState: { get: async () => null, set: async () => undefined },
    files: { relativeTo: async () => null },
  };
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
  names: ['app', 'web', 'docs'],
  ownRepo: true,
  filesOwn: true,
    dirs: {},
  choose: () => undefined,
  named: null,
  ...over,
});

const changes = (id: string, seh: SehProjectPick): ReactElement =>
  createElement(ChangesPanel, { scope: { kind: 'session', id, project: seh.project }, seh, name: 's', onReveal: () => undefined, ...NOTES });

const button = (name: string): HTMLElement => {
  const found = [...document.querySelectorAll<HTMLElement>('button, [role="menuitem"]')].find((b) => b.textContent?.startsWith(name) || b.getAttribute('aria-label') === name);
  if (found === undefined) throw new Error(`no button ${name}`);
  return found;
};

async function click(el: HTMLElement): Promise<void> {
  await act(async () => el.click());
}

it('shows the select with the shown project counted, and the line about git of the seh directory', async () => {
  await show(changes('a', pick()));
  await vi.waitFor(() => expect(container.querySelector('.seh-project .select__trigger')?.textContent).toContain('app, 3 changed files'));
  await vi.waitFor(() => expect(container.querySelector('.seh-git')?.textContent).toBe(STRINGS.tasks.sehGit('app')));
});

it('has no project select with one project, and no git line outside the seh repository', async () => {
  await show(changes('b', pick({ names: ['app'], ownRepo: false })));
  await vi.waitFor(() => expect(container.querySelector('.changes-item')).not.toBeNull());
  expect(container.querySelector('.seh-project')).toBeNull();
  expect(container.querySelector('.seh-git')).toBeNull();
});

async function startCommit(id: string): Promise<void> {
  await show(changes(id, pick()));
  await vi.waitFor(() => expect(container.querySelector('.changes-item')).not.toBeNull());
  await click(button(STRINGS.changes.optionsLabel));
  await click(button(STRINGS.changes.commit));
  const field = container.querySelector('textarea') as HTMLTextAreaElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(field, 'fix app');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const submit = (): HTMLElement => container.querySelector<HTMLElement>('.changes-panel__actions button') as HTMLElement;

it('keeps the commit form of a project while another is shown and says the failure in a toast', async () => {
  const toasts: string[] = [];
  setOutcomeToast((text) => toasts.push(text));
  setProjectOnScreen({ view: 'session:c', project: 'app' });
  await startCommit('c');
  expect(container.querySelector('.changes-panel__target')?.textContent).toBe(STRINGS.worktreeView.projectTarget('app', 'main', '/seh/app'));
  await click(submit());
  expect(commits).toEqual([{ scope: { kind: 'session', id: 'c', project: 'app' }, message: 'fix app' }]);

  setProjectOnScreen({ view: 'session:c', project: 'web' });
  await show(changes('c', pick({ project: 'web' })));
  expect(container.querySelector('textarea')).toBeNull();
  await act(async () => finishCommit({ ok: false, code: 'git', message: 'rejected' }));
  expect(toasts).toEqual(['app: Git failed. rejected']);

  await show(changes('c', pick()));
  await vi.waitFor(() => expect((container.querySelector('textarea') as HTMLTextAreaElement | null)?.value).toBe('fix app'));
  expect(container.querySelector('.changes-panel__error')?.textContent).toBe(STRINGS.changes.actionFailed('rejected'));
});

it('clears the message after a success that ended elsewhere', async () => {
  const toasts: string[] = [];
  setOutcomeToast((text) => toasts.push(text));
  setProjectOnScreen({ view: 'session:d', project: 'app' });
  await startCommit('d');
  await click(submit());
  setProjectOnScreen({ view: 'session:d', project: 'web' });
  await show(changes('d', pick({ project: 'web' })));
  await act(async () => finishCommit({ ok: true }));
  expect(toasts).toEqual(['app: Committed.']);
  await show(changes('d', pick()));
  await vi.waitFor(() => expect(container.querySelector('.changes-item')).not.toBeNull());
  expect(container.querySelector('textarea')).toBeNull();
});

it('names the missing directory in Worktrees and keeps the select and Refresh', async () => {
  await show(createElement(WorktreesPanel, { scope: { kind: 'session', id: 'w', project: 'docs' }, seh: pick({ project: 'docs' }), onChoose: () => undefined, onOpenInTerminal: () => undefined }));
  await vi.waitFor(() => expect(container.querySelector('.worktrees-panel__state')?.textContent).toBe('docs/: Directory not found. Create it or correct the path in seh.workspace.json.'));
  expect(container.querySelector('.seh-project')).not.toBeNull();
  expect(button(STRINGS.worktrees.refresh)).toBeDefined();
});

async function openTerminalList(onChange: (path: string | null, project: string | null) => void, names = ['app', 'web', 'docs']): Promise<HTMLElement[]> {
  await show(createElement(TerminalWorktrees, { scope: { kind: 'session', id: 't' }, names, value: null, project: null, onChange, vanishedNotice: false, onVanished: () => undefined }));
  const trigger = container.querySelector<HTMLButtonElement>('button.select__trigger') as HTMLButtonElement;
  await vi.waitFor(() => expect(trigger.disabled).toBe(false));
  await act(async () => {
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    trigger.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
  });
  return [...document.querySelectorAll<HTMLElement>('[role="option"]')];
}

it('groups the Terminal list by project, with a row that cannot be chosen', async () => {
  const onChange = vi.fn();
  const options = await openTerminalList(onChange);
  expect(options.map((o) => o.textContent)).toEqual(['Session directory — /seh', 'main — /seh/app', 'main — /seh/web', 'docs/: Directory not found.']);
  expect([...document.querySelectorAll('.list-section__head')].map((h) => h.textContent)).toEqual(['app', 'web', 'docs']);
  const unreadable = options[3];
  expect(unreadable.getAttribute('aria-label')).toBe('docs/: Directory not found, unavailable');
  expect(unreadable.getAttribute('aria-disabled')).toBe('true');
  await click(unreadable);
  await act(async () => {
    unreadable.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    unreadable.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
  });
  expect(onChange).not.toHaveBeenCalled();
  expect(document.querySelectorAll('[role="option"]')).toHaveLength(4);
  await click(options[2]);
  expect(onChange).toHaveBeenCalledWith('/seh/web', 'web');
});

it('has no groups with one registered project', async () => {
  const options = await openTerminalList(() => undefined, ['app']);
  expect(options.map((o) => o.textContent)).toEqual(['Session directory — /seh', 'main — /seh/app']);
  expect(document.querySelector('.list-section__head')).toBeNull();
});

it('shows a note of a project only under that project, and artifact notes under every one', () => {
  const ref = { path: 'a.ts', absolutePath: '/seh/app/a.ts', startLine: 1, endLine: 1, side: 'new' as const, quote: [], codeChanged: false };
  const notes = parseStoredNotes([
    { id: '1', text: 'x', refs: [ref], project: 'app' },
    { id: '2', text: 'y', refs: [ref] },
  ]);
  expect(notes.map((n) => noteInProject(n, 'web'))).toEqual([false, true]);
  expect(notes.map((n) => noteInProject(n, 'app'))).toEqual([true, true]);
  expect(notes.map((n) => noteInProject(n, null))).toEqual([true, true]);
});

it('keeps the comparison of one project out of another, and the ordinary key as before', async () => {
  const stored = new Map<string, unknown>();
  (window as { seh?: unknown }).seh = {
    uiState: {
      get: async (key: string) => stored.get(key) ?? null,
      set: async (key: string, value: unknown) => void stored.set(key, value),
    },
  };
  const all = { view: 'all' as const, base: 'dev', commit: null };
  await saveComparison('cmp', null, all, 'app');
  expect((await readComparison('cmp', null, 'app')).view).toBe('all');
  expect((await readComparison('cmp', null, 'web')).view).toBe('uncommitted');
  expect((await readComparison('cmp', null)).view).toBe('uncommitted');
});

it('says a commit that was not pushed when its project is no longer shown', async () => {
  const toasts: string[] = [];
  setOutcomeToast((text) => toasts.push(text));
  setProjectOnScreen({ view: 'session:e', project: 'web' });
  (window.seh.changes as { commitAndPush?: unknown }).commitAndPush = async () => ({ ok: false, code: 'git', message: 'rejected', committed: true });
  (window.seh.changes as { status: unknown }).status = async () => ({ ...snapshot, hasRemote: true, upstream: 'origin/main', unpushed: true });
  await show(changes('e', pick()));
  await vi.waitFor(() => expect(container.querySelector('.changes-item')).not.toBeNull());
  await click(button(STRINGS.changes.optionsLabel));
  await click(button(STRINGS.changes.commitPush));
  const field = container.querySelector('textarea') as HTMLTextAreaElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(field, 'fix');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await click(submit());
  await vi.waitFor(() => expect(toasts).toEqual(['app: Committed, but not pushed. rejected']));
});

it('keeps focus on the project select through a switch and announces the shown project', async () => {
  const at = (project: string): ReactElement => createElement('div', { key: project }, changes('f', pick({ project })));
  await show(at('app'));
  const trigger = (): HTMLElement => container.querySelector<HTMLElement>('.seh-project button.select__trigger') as HTMLElement;
  await act(async () => trigger().focus());
  await show(at('web'));
  await vi.waitFor(() => expect(document.activeElement).toBe(trigger()));
  await vi.waitFor(() => expect(container.querySelector('[aria-live="polite"].visually-hidden:not(.worktree-select *)')?.textContent).toBe(STRINGS.tasks.sehShowingProject('web')));
});

it('shows the registry problem alone in Worktrees, with the git text under it in Changes', async () => {
  const registry = { state: 'registry' as const, text: 'registry is bad', action: 'Retry', alert: true, ownRepo: true, refresh: () => undefined };
  await show(createElement(ChangesPanel, { scope: { kind: 'session', id: 'g' }, seh: registry, name: 's', onReveal: () => undefined, ...NOTES }));
  expect([...container.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['registry is bad', STRINGS.worktrees.sehDirGit]);
  await show(createElement(WorktreesPanel, { scope: { kind: 'session', id: 'g' }, seh: registry, onChoose: () => undefined, onOpenInTerminal: () => undefined }));
  expect([...container.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['registry is bad']);
});

// 123.
const plain = (message: string | null): ChangesSnapshotDto => ({ ...EMPTY_SNAPSHOT, state: 'project-plain', message });
const api = (): { changes: { status(): Promise<ChangesSnapshotDto> }; worktrees: { list(): Promise<WorktreesSnapshotDto> } } => (window as unknown as { seh: ReturnType<typeof api> }).seh;
const changesLine = 'app has no git repository of its own, so there are no changes to show.';

it.each<[string, string | null, string]>([
  ['names git init in a root without git', 'app/', `${changesLine} To see them here, run git init in app/.`],
  ['says only that in a root with git', null, changesLine],
])('shows one muted line in Changes, and %s', async (name, message, expected) => {
  api().changes.status = async () => plain(message);
  api().worktrees.list = async () => ({ state: 'project-plain', message, entries: [] });
  await show(changes(`p-${name}`, pick({ noRepo: ['app'] })));
  await vi.waitFor(() => expect(container.querySelector('.changes-panel__state')?.textContent).toBe(expected));
  const line = container.querySelector('.changes-panel__state') as HTMLElement;
  expect(line.getAttribute('role')).toBeNull();
  expect(container.querySelector('.changes-toolbar, input, textarea, [role="alert"], .seh-git, .worktree-select:not(.seh-project)')).toBeNull();
  expect(container.querySelector('.seh-project .select__trigger')?.textContent).toContain('app, no git repository');
});

it('brings the commit form back with its message when the repository returns', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  await startCommit('p-form');
  const status = api().changes.status;
  api().changes.status = async () => plain(null);
  await act(async () => {
    window.dispatchEvent(new Event('focus'));
  });
  await vi.waitFor(() => expect(container.querySelector('textarea')).toBeNull(), { timeout: 15_000 });
  api().changes.status = status;
  await act(async () => {
    window.dispatchEvent(new Event('focus'));
  });
  await vi.waitFor(() => expect((container.querySelector('textarea') as HTMLTextAreaElement | null)?.value).toBe('fix app'), { timeout: 15_000 });
  vi.useRealTimers();
});

it('shows one line in Worktrees, with no count and with Refresh', async () => {
  api().worktrees.list = async () => ({ state: 'project-plain', message: null, entries: [] });
  await show(createElement(WorktreesPanel, { scope: { kind: 'session', id: 'p-w', project: 'app' }, seh: pick(), onChoose: () => undefined, onOpenInTerminal: () => undefined }));
  await vi.waitFor(() => expect(container.querySelector('.worktrees-panel__state')?.textContent).toBe('app has no git repository of its own, so it has no worktrees.'));
  expect(container.querySelector('.worktrees-panel__state')?.getAttribute('role')).toBeNull();
  expect(container.querySelector('.worktrees-panel__count')?.textContent).toBe('');
  expect(button(STRINGS.worktrees.refresh)).toBeDefined();
});

it.each([['app'], ['app', 'web']])('offers the directory of a project without git in the Terminal, with %s', async (...names) => {
  api().worktrees.list = async () => ({ state: 'project-plain', message: null, entries: [], seh: { own: '/seh', start: null, dir: '/seh/app' } });
  const onChange = vi.fn();
  const options = await openTerminalList(onChange, names);
  const row = options[1];
  expect(row.textContent).toBe('Project directory — /seh/app');
  expect(row.getAttribute('aria-disabled')).toBeNull();
  await click(row);
  expect(onChange).toHaveBeenCalledWith('/seh/app', 'app');
  await vi.waitFor(() => expect(container.querySelector('.worktree-select [role="status"]')?.textContent).toBe('Showing the app directory'));
});

it('names the directory problem with its fix beside Files', async () => {
  await show(createElement(WorktreeSelect, { scope: { kind: 'session', id: 'f', project: 'docs' }, value: null, onChange: () => undefined, files: { own: false } }));
  await vi.waitFor(() => expect(container.querySelector('.worktree-select__error')?.textContent).toBe('docs/: Directory not found. Create it or correct the path in seh.workspace.json.'));
});
