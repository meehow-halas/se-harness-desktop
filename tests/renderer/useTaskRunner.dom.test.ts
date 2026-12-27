// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TaskRun } from '../../src/renderer/tasks/TaskActions';
import { useTaskRunner, type TaskRunnerView } from '../../src/renderer/tasks/useTaskRunner';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import type { SessionDto, SessionStartDto, WorkspaceDto } from '../../src/shared/api';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const workspace = { id: 'w1', projectId: 'p1', name: 'Backend', harnessProfileId: 'h1', directory: null, directoryMissing: false } as WorkspaceDto;
const fresh = { id: 'new1', workspaceId: 'w1', name: 'Run 002' } as SessionDto;
const run = (patch: Partial<TaskRun> = {}): TaskRun => ({ task: { key: '002-login' } as TaskRun['task'], skill: 'runit', mode: 'interactive', workspaceId: 'w1', ...patch });

let inserted: [string, string, boolean][];
let insertAnswer: () => Promise<boolean>;
let listed: string[];
let started: [WorkspaceDto, SessionStartDto][];
let startAnswer: () => Promise<SessionDto | null>;
let failures: string[];
let shown: string[];
let announced: string[];
let container: HTMLDivElement;
let root: Root;
let runner: ReturnType<typeof useTaskRunner>;

function view(patch: Partial<TaskRunnerView> = {}): TaskRunnerView {
  return {
    openSessionId: 's1',
    openSessionProfileId: 'h1',
    knownWorkspaces: () => [workspace],
    listProjectId: 'p1',
    profiles: [{ id: 'h1', name: 'Claude', resolvedPath: '/bin/claude', enabled: true } as TaskRunnerView['profiles'][number]],
    profileName: () => 'Claude',
    startAndShow: (ws, input) => {
      started.push([ws, input]);
      return startAnswer();
    },
    showStartFailure: (_ws, reason) => void failures.push(reason),
    showHarness: (id) => void shown.push(id),
    announce: (text) => void announced.push(text),
    ...patch,
  };
}

function Probe({ current }: { current: TaskRunnerView }): null {
  runner = useTaskRunner(current);
  return null;
}
const render = (current: TaskRunnerView): void => act(() => root.render(createElement(ToastProvider, null, createElement(Probe, { current }))));
const toasts = (): string[] => [...document.body.querySelectorAll('.toast__text')].map((n) => n.textContent ?? '');
const frame = (): Promise<void> => act(async () => new Promise((r) => requestAnimationFrame(() => r())));
const press = (patch: Partial<TaskRun> = {}): Promise<void> => act(async () => runner.runTask('/repo', '', run(patch)));

beforeEach(() => {
  inserted = [];
  insertAnswer = async () => true;
  listed = [];
  started = [];
  startAnswer = async () => fresh;
  failures = [];
  shown = [];
  announced = [];
  (window as unknown as { seh: unknown }).seh = {
    sessions: {
      insertCommand: (id: string, text: string, wait: boolean) => {
        inserted.push([id, text, wait]);
        return insertAnswer();
      },
    },
    projects: {
      listWorkspaces: async (id: string) => {
        listed.push(id);
        return [workspace];
      },
    },
  };
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  delete (window as unknown as { seh?: unknown }).seh;
});

describe('running a task action (100, 108)', () => {
  it('inserts into the open session, shows its harness and announces it', async () => {
    render(view());
    await press({ workspaceId: null, mode: 'critical' });
    await frame();
    expect(inserted).toEqual([['s1', '/runit 002-login\nMode: critical', false]]);
    expect(shown).toEqual(['s1']);
    expect(announced).toEqual(['', 'Command inserted. Press Enter to run it.']);
    expect(started).toEqual([]);
  });

  it('does nothing without an open session', async () => {
    render(view({ openSessionId: null }));
    await press({ workspaceId: null });
    expect([inserted, started]).toEqual([[], []]);
  });

  it('starts a session and inserts once it is there, showing the harness of the newest view', async () => {
    let ready: (value: boolean) => void = () => undefined;
    insertAnswer = () => new Promise((resolve) => (ready = resolve));
    render(view());
    // Not awaited: the run ends only when the harness answers.
    await act(async () => void runner.runTask('/repo', '', run()));
    expect(started[0][1]).toMatchObject({ workspaceId: 'w1', harnessProfileId: 'h1', task: { skill: 'runit', key: '002-login' } });
    expect(inserted).toEqual([['new1', '/runit 002-login', true]]);
    render(view({ showHarness: (id) => void shown.push(`newest ${id}`) }));
    await act(async () => ready(true));
    await frame();
    expect(shown).toEqual(['newest new1']);
    expect(listed).toEqual([]);
  });

  it.each([
    [null, 'The command was not inserted, the harness does not accept pasted text yet: /runit 002-login'],
    ['w1', 'The harness did not become ready. Not inserted: /runit 002-login'],
  ])('keeps a message with the command when the insertion is refused (workspace %s)', async (workspaceId, text) => {
    insertAnswer = async () => Promise.reject(new Error('gone'));
    render(view());
    await press({ workspaceId });
    expect(toasts()).toEqual([text]);
    expect([shown, announced]).toEqual([[], []]);
  });

  it('reads the workspace from the project when it is not known', async () => {
    render(view({ knownWorkspaces: () => [], listProjectId: 'p9' }));
    await press();
    expect(listed).toEqual(['p9']);
    expect(started.map(([ws]) => ws)).toEqual([workspace]);
  });

  it.each([
    ['the project does not hold it', { knownWorkspaces: () => [] }, 'w9'],
    ['there is no project to read', { knownWorkspaces: () => [], listProjectId: null }, 'w1'],
  ])('says the workspace is gone when %s', async (_name, patch, workspaceId) => {
    render(view(patch));
    await press({ workspaceId });
    expect(toasts()).toEqual(['Could not start the session. The workspace no longer exists.']);
    expect([started, inserted]).toEqual([[], []]);
  });

  it.each([
    [{ profiles: [] }, 'Claude is not found on this machine.'],
    [{ knownWorkspaces: () => [{ ...workspace, directoryMissing: true }] }, 'Directory not found. Edit to choose another folder.'],
  ])('says why a session cannot start, without starting one', async (patch, reason) => {
    render(view(patch));
    await press();
    expect(failures).toEqual([reason]);
    expect([started, inserted]).toEqual([[], []]);
  });

  it('starts nothing on a second press while the first is starting', async () => {
    let finish: (session: SessionDto | null) => void = () => undefined;
    startAnswer = () => new Promise((resolve) => (finish = resolve));
    render(view());
    await act(async () => {
      void runner.runTask('/repo', '', run());
      void runner.runTask('/repo', '', run({ skill: 'doit' }));
    });
    expect(started).toHaveLength(1);
    expect(runner.isStarting('/repo', '002-login')).toBe(true);
    expect(runner.isStarting('/other', '002-login')).toBe(false);
    await act(async () => finish(fresh));
    expect(runner.isStarting('/repo', '002-login')).toBe(false);
  });

  it('can start the task again after a failed start', async () => {
    startAnswer = async () => null;
    render(view());
    await press();
    expect(inserted).toEqual([]);
    expect(runner.isStarting('/repo', '002-login')).toBe(false);
    startAnswer = async () => fresh;
    await press();
    expect(started).toHaveLength(2);
    expect(inserted).toEqual([['new1', '/runit 002-login', true]]);
  });
});

// In a seh directory the task files and the code are in different places (112).
describe('a plain prompt of a seh directory', () => {
  const file = (state: 'file' | 'missing', absolutePath: string | null) => ({ state, path: null, absolutePath });
  const seh = { dir: '/seh', projectDir: '/code/app', project: 'app' };
  const snapshot = { state: 'ok', root: '/seh/projects/app', groups: ['todo', 'in progress', 'implemented', 'in review', 'done'] } as Parameters<typeof runner.runTask>[3];
  const task = (prompt: 'file' | 'missing', worktree: TaskRun['task']['worktree']) =>
    ({
      key: '002-login',
      tracker: null,
      worktree,
      changes: [],
      docs: { spec: file('file', '/t/spec.md'), prompt: file(prompt, prompt === 'file' ? '/t/prompt.md' : null), log: file('file', '/t/log.md') },
    }) as unknown as TaskRun['task'];

  it.each([
    ['file', null, '/code/app'],
    ['missing', { branch: '002-login', dir: '/code/wt', checkout: '/code/app' }, '/code/wt'],
  ] as const)('writes every path as the harness opens it, and names the code directory (prompt %s)', async (prompt, worktree, work) => {
    (window.seh.sessions as unknown as { promptPaths: unknown }).promptPaths = async (_id: string, paths: string[]) => paths.map((p) => `@${p}`);
    render(view());
    await act(async () => runner.runTask('/seh/projects/app', '', run({ task: task(prompt, worktree), skill: 'doit', workspaceId: null }), snapshot, seh));
    const lines = inserted[0][1].split('\n');
    expect(lines.slice(0, 3)).toEqual([
      'Implement task app/002-login.',
      `Work in @${work}.`,
      `Spec: @/t/spec.md.${prompt === 'file' ? ' Follow @/t/prompt.md.' : ''}`,
    ]);
    expect(lines).toContain('If @/t/log.md exists, read the last review in it. If that review rejected the work, fix what it names.');
  });

  it('inserts a command with the project in the key', async () => {
    render(view());
    await act(async () => runner.runTask('/seh/projects/app', '_', run({ workspaceId: null }), undefined, seh));
    expect(inserted[0][1]).toBe('/_runit app/002-login');
  });

  it('starts the session in the seh directory', async () => {
    render(view());
    await act(async () => runner.runTask('/seh/projects/app', '', run(), undefined, seh));
    expect(started[0][1]).toMatchObject({ directory: '/seh', task: { skill: 'runit', key: '002-login', project: 'app' } });
  });
});
