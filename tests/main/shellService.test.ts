import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ShellService, shellTmuxName, type ShellScope } from '../../src/main/shells/shellService';
import type { NewSessionInput } from '../../src/main/sessions/tmuxServer';

// Only the tmux boundary is faked; the shell service, its cwd rule and its command are real.
interface FakePane {
  sessionName: string;
  pid: number | null;
  dead: boolean;
  deadStatus: number | null;
}

function fakeTmux() {
  const paneMap = new Map<string, FakePane>();
  const created: NewSessionInput[] = [];
  const killed: string[] = [];
  const windowOptions: [string, string, string][] = [];
  let tmuxDown = false;
  const tmux = {
    created,
    killed,
    windowOptions,
    paneMap,
    setDown(down: boolean) {
      tmuxDown = down;
    },
    async panes() {
      return tmuxDown ? null : [...paneMap.values()];
    },
    async sessionNames() {
      return tmuxDown ? null : new Set(paneMap.keys());
    },
    async hasSession(name: string) {
      if (tmuxDown) return null;
      return paneMap.has(name);
    },
    async createSession(input: NewSessionInput) {
      created.push(input);
      paneMap.set(input.name, { sessionName: input.name, pid: 100 + created.length, dead: false, deadStatus: null });
    },
    async killSession(name: string) {
      killed.push(name);
      paneMap.delete(name);
      return { code: 0, stdout: '', stderr: '' };
    },
    async setWindowOption(name: string, key: string, value: string) {
      windowOptions.push([name, key, value]);
      return { code: 0, stdout: '', stderr: '' };
    },
    attachArgs(name: string) {
      return ['-L', 'sock', 'attach-session', '-t', `=${name}`];
    },
  };
  return tmux;
}

describe('ShellService (029)', () => {
  let root: string;
  let dirs: Record<string, string>;

  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'shell-svc-'));
    dirs = {};
    for (const name of ['session', 'workspace', 'project']) {
      dirs[name] = path.join(root, name);
      fs.mkdirSync(dirs[name]);
    }
  });

  afterAll(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  // Fixture rows; the directories are real folders so the existence check passes.
  function build(overrides: {
    sessionDirectory?: string | null;
    workspaceDirectory?: string | null;
    projectDirectory?: string | null;
    env?: NodeJS.ProcessEnv;
    exists?: (p: string) => boolean;
  } = {}) {
    const tmux = fakeTmux();
    const service = new ShellService({
      tmux,
      sessions: {
        get: (id) =>
          id === 'sess-1'
            ? {
                directory: overrides.sessionDirectory === undefined ? null : overrides.sessionDirectory,
                workspaceId: 'ws-1',
              }
            : null,
      },
      projects: {
        getWorkspace: (id) =>
          id === 'ws-1'
            ? {
                directory: overrides.workspaceDirectory === undefined ? dirs.workspace : overrides.workspaceDirectory,
                projectId: 'proj-1',
              }
            : null,
        getProject: (id) =>
          id === 'proj-1'
            ? { directory: overrides.projectDirectory === undefined ? dirs.project : overrides.projectDirectory }
            : null,
      },
      baseEnv: () =>
        overrides.env ?? {
          PATH: '/login/bin:/usr/bin',
          LANG: 'en_GB.UTF-8',
          LC_CTYPE: 'UTF-8',
          SHELL: '/bin/bash',
          SEHD_TOKEN: 'secret-token',
          SEHD_SOCKET: '/tmp/sock',
        },
      exists: overrides.exists ?? ((p) => p === '/bin/bash' || p === '/bin/zsh'),
    });
    return { service, tmux };
  }

  const session: ShellScope = { kind: 'session', id: 'sess-1' };
  const workspace: ShellScope = { kind: 'workspace', id: 'ws-1' };
  const project: ShellScope = { kind: 'project', id: 'proj-1' };

  // The side pane's terminal background shows only when tmux does not paint the shell window with the app style.
  it('gives a new and a reused shell window the default colours, not the server window-style', async () => {
    const { service, tmux } = build();
    const first = await service.start(workspace);
    expect(first.reused).toBe(false);
    expect(tmux.windowOptions).toEqual([[shellTmuxName(workspace), 'window-style', 'default']]);
    const again = await service.start(workspace);
    expect(again.reused).toBe(true);
    expect(tmux.windowOptions).toEqual([
      [shellTmuxName(workspace), 'window-style', 'default'],
      [shellTmuxName(workspace), 'window-style', 'default'],
    ]);
  });

  it('starts the shell even when tmux refuses the window style', async () => {
    const { service, tmux } = build();
    tmux.setWindowOption = async () => {
      throw new Error('no such option');
    };
    expect((await service.start(project)).cwd).toBe(dirs.project);
  });

  it('derives the tmux name from the scope kind and id', () => {
    expect(shellTmuxName(session)).toBe('seh-shell-session-sess-1');
    expect(shellTmuxName(workspace)).toBe('seh-shell-workspace-ws-1');
    expect(shellTmuxName(project)).toBe('seh-shell-project-proj-1');
  });

  it('starts a session shell in the session directory, else the workspace, else the project', async () => {
    const own = build({ sessionDirectory: dirs.session });
    expect((await own.service.start(session)).cwd).toBe(dirs.session);
    expect(own.tmux.created[0].cwd).toBe(dirs.session);

    const fromWorkspace = build({ sessionDirectory: null });
    expect((await fromWorkspace.service.start(session)).cwd).toBe(dirs.workspace);

    const fromProject = build({ sessionDirectory: null, workspaceDirectory: null });
    expect((await fromProject.service.start(session)).cwd).toBe(dirs.project);
  });

  it('starts a workspace shell in the workspace directory, else the project directory', async () => {
    expect((await build().service.start(workspace)).cwd).toBe(dirs.workspace);
    expect((await build({ workspaceDirectory: null }).service.start(workspace)).cwd).toBe(dirs.project);
  });

  it('starts a project shell in the project directory', async () => {
    expect((await build().service.start(project)).cwd).toBe(dirs.project);
  });

  it('refuses a scope with no directory and starts nothing', async () => {
    const none = build({ sessionDirectory: null, workspaceDirectory: null, projectDirectory: null });
    await expect(none.service.start(session)).rejects.toThrow('No directory set');
    expect(none.tmux.created).toHaveLength(0);
  });

  it('names the path and starts nothing when the directory no longer exists', async () => {
    const gone = path.join(root, 'removed-folder');
    const svc = build({ projectDirectory: gone, workspaceDirectory: null });
    await expect(svc.service.start(workspace)).rejects.toThrow(`the folder ${gone} no longer exists`);
    expect(svc.tmux.created).toHaveLength(0);
  });

  it('shows the live shell of a scope and never starts a second one', async () => {
    const { service, tmux } = build();
    const first = await service.start(project);
    const second = await service.start(project);
    expect(first.reused).toBe(false);
    expect(second.reused).toBe(true);
    expect(tmux.created).toHaveLength(1);
  });

  it('keeps separate shells for different scope objects', async () => {
    const { service, tmux } = build();
    await service.start(project);
    await service.start(workspace);
    expect(tmux.created.map((c) => c.name)).toEqual(['seh-shell-project-proj-1', 'seh-shell-workspace-ws-1']);
  });

  it('replaces an exited shell with a new one in the same directory', async () => {
    const { service, tmux } = build();
    await service.start(project);
    tmux.paneMap.get(shellTmuxName(project))!.dead = true;
    expect(await service.state(project)).toBe('exited');
    const next = await service.start(project);
    expect(next.reused).toBe(false);
    expect(tmux.killed).toEqual([shellTmuxName(project)]);
    expect(tmux.created).toHaveLength(2);
    expect(tmux.created[1].cwd).toBe(dirs.project);
  });

  it('starts a new shell in the given directory instead of the scope directory', async () => {
    const { service, tmux } = build();
    const started = await service.start(project, dirs.session);
    expect(started.cwd).toBe(dirs.session);
    expect(tmux.created[0].cwd).toBe(dirs.session);
  });

  it('names the given path and leaves a running shell untouched when that folder is gone', async () => {
    const { service, tmux } = build();
    await service.start(project);
    const gone = path.join(root, 'removed-by-user');
    await expect(service.start(project, gone)).rejects.toThrow(`the folder ${gone} no longer exists`);
    expect(tmux.created).toHaveLength(1);
    expect(tmux.killed).toHaveLength(0);
  });

  it('ignores the given directory when the scope shell is already running', async () => {
    const { service, tmux } = build();
    await service.start(project);
    const again = await service.start(project, dirs.session);
    expect(again.reused).toBe(true);
    expect(tmux.created).toHaveLength(1);
  });

  it('starts the login shell from $SHELL with only PATH, LANG and LC_* from the environment', async () => {
    const { service, tmux } = build();
    await service.start(project);
    const command = tmux.created[0].command;
    expect(command).toContain(`'/bin/bash' '-l'`);
    expect(command).toContain(`'PATH=/login/bin:/usr/bin'`);
    expect(command).toContain(`'LANG=en_GB.UTF-8'`);
    expect(command).toContain(`'LC_CTYPE=UTF-8'`);
  });

  it('gives the shell no SEHD_* variables and no sehd bin dir', async () => {
    const { service, tmux } = build({
      env: { PATH: '/login/bin', SHELL: '/bin/bash', SEHD_TOKEN: 'secret-token', SEHD_SOCKET: '/tmp/s', SEHD_HOOK: '/h' },
    });
    await service.start(project);
    const created = tmux.created[0];
    expect(created.command).not.toContain('SEHD');
    expect(created.command).not.toContain('secret-token');
    expect(created.env ?? {}).toEqual({});
  });

  it('falls back to /bin/zsh, then /bin/bash, when $SHELL is missing', async () => {
    const zsh = build({ env: { PATH: '/bin' }, exists: (p) => p === '/bin/zsh' || p === '/bin/bash' });
    expect(zsh.service.loginShell()).toBe('/bin/zsh');
    const bash = build({ env: { PATH: '/bin' }, exists: (p) => p === '/bin/bash' });
    expect(bash.service.loginShell()).toBe('/bin/bash');
  });

  it('ends a live shell and does nothing for a shell that is not there', async () => {
    const { service, tmux } = build();
    await service.end(project);
    expect(tmux.killed).toHaveLength(0);
    await service.start(project);
    await service.end(project);
    expect(tmux.killed).toEqual([shellTmuxName(project)]);
    expect(await service.state(project)).toBe('absent');
  });

  it('reports null, not absent, when tmux did not answer', async () => {
    const { service, tmux } = build();
    tmux.setDown(true);
    expect(await service.state(project)).toBeNull();
    await expect(service.start(project)).rejects.toThrow('tmux did not answer');
    expect(tmux.created).toHaveLength(0);
  });

  it('attaches only to a shell that is there, and refuses when tmux did not answer', async () => {
    const { service, tmux } = build();
    await expect(service.attachCommand(project)).rejects.toThrow('not running');
    await service.start(project);
    expect(await service.attachCommand(project)).toEqual({
      file: 'tmux',
      args: ['-L', 'sock', 'attach-session', '-t', `=${shellTmuxName(project)}`],
    });
    tmux.setDown(true);
    await expect(service.attachCommand(project)).rejects.toThrow('tmux did not answer');
  });

  it('ends every shell the tmux server runs and leaves other sessions alone', async () => {
    const { service, tmux } = build();
    await service.start(project);
    await service.start(workspace);
    tmux.paneMap.set('seh-some-harness-session', { sessionName: 'seh-some-harness-session', pid: 9, dead: false, deadStatus: null });
    tmux.paneMap.set('seh-shell-session-abc', { sessionName: 'seh-shell-session-abc', pid: 10, dead: false, deadStatus: null });
    const ended = await service.endAll();
    expect(ended).toBe(3);
    expect(tmux.killed.sort()).toEqual(['seh-shell-project-proj-1', 'seh-shell-session-abc', 'seh-shell-workspace-ws-1'].sort());
    expect(tmux.paneMap.has('seh-some-harness-session')).toBe(true);
  });

  // Worktree shells (061): a real repository with one linked worktree; git lists it, so the shell may start there.
  function worktreeRepo(): { repo: string; wt: string; outside: string } {
    const repo = fs.mkdtempSync(path.join(root, 'wt-repo-'));
    const wt = path.join(root, `wt-linked-${path.basename(repo)}`);
    const outside = path.join(root, `wt-outside-${path.basename(repo)}`);
    fs.mkdirSync(outside);
    const git = (args: string[], cwd: string) => execFileSync('git', args, { cwd, stdio: 'pipe' });
    git(['init', '-q', '-b', 'main'], repo);
    git(['-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '--allow-empty', '-q', '-m', 'init'], repo);
    git(['worktree', 'add', '-q', '-b', 'feature/x', wt], repo);
    return { repo, wt, outside };
  }

  it('starts a worktree shell in its own tmux session, separate from the scope shell, in the worktree folder', async () => {
    const { repo, wt } = worktreeRepo();
    const { service, tmux } = build({ sessionDirectory: repo });
    await service.start(session);
    const wtScope: ShellScope = { ...session, worktree: wt };
    const started = await service.start(wtScope);
    const expected = shellTmuxName(wtScope);
    expect(expected).not.toBe(shellTmuxName(session));
    expect(tmux.created.map((c) => c.name)).toEqual([shellTmuxName(session), expected]);
    expect(tmux.created[1]?.cwd).toBe(fs.realpathSync(wt));
    expect(started.cwd).toBe(fs.realpathSync(wt));
  });

  it('refuses a worktree that git does not list for the scope repository and starts nothing', async () => {
    const { repo, outside } = worktreeRepo();
    const { service, tmux } = build({ sessionDirectory: repo });
    await expect(service.start({ ...session, worktree: outside })).rejects.toThrow('Worktree not available');
    expect(tmux.created).toEqual([]);
  });

  it('ends the worktree shells of a session when the session shell ends, and leaves other sessions alone', async () => {
    const { repo, wt } = worktreeRepo();
    const { service, tmux } = build({ sessionDirectory: repo });
    await service.start(session);
    await service.start({ ...session, worktree: wt });
    tmux.paneMap.set('seh-shell-session-sess-2-wt0123456789ab', { sessionName: 'seh-shell-session-sess-2-wt0123456789ab', pid: 7, dead: false, deadStatus: null });
    await service.end(session);
    expect(tmux.killed).toEqual([shellTmuxName(session), shellTmuxName({ ...session, worktree: wt })]);
    expect(tmux.paneMap.has('seh-shell-session-sess-2-wt0123456789ab')).toBe(true);
  });

  it('ends a worktree shell with the other shells at endAll', async () => {
    const { repo, wt } = worktreeRepo();
    const { service, tmux } = build({ sessionDirectory: repo });
    await service.start({ ...session, worktree: wt });
    const ended = await service.endAll();
    expect(ended).toBe(1);
    expect(tmux.killed).toEqual([shellTmuxName({ ...session, worktree: wt })]);
  });
});
