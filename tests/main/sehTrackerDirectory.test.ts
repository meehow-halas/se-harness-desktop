import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confinedTo } from '../../src/main/seh/sehRegistry';
import { readProjectCount } from '../../src/main/seh/sehView';
import { sehTaskOfPrompt, taskOfPrompt } from '../../src/main/seh/sessionTasks';
import type { TrackerRunner } from '../../src/main/seh/trackerRunner';
import { trackerServer, type TrackerService } from '../../src/main/seh/trackerService';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { SehSnapshotDto, SehTaskDto } from '../../src/shared/sehTasks';
import { memoryStore, TRACKER_STATUSES, trackerService } from '../fixtures/sehTracker';
import { GIT_ENV, git, repo, tempDir, write } from './sehFixtures';

// Tracker reading in a seh directory (114). The stub scripts answer from `stub/<project>-<key>.out` in the seh directory.

type Ok = Extract<SehSnapshotDto, { state: 'ok' }>;

const STUB = `#!/bin/sh
printf '%s %s %s %s %s\\n' "$(basename "$0")" "$1" "$2" "$3" "$4" >> stub/calls
[ -f "stub/$2.slow" ] && sleep 1
[ -f "stub/$2-$4.out" ] || { echo "BLOCKED: Jira HTTP 404: none — retry"; exit 1; }
cat "stub/$2-$4.out"
`;

const ALL = { spec: true, prompt: true, log: true, status: true };
const ONE = 'https://one.example.invalid';
const TWO = 'https://two.example.invalid';

const jira = (url: string, more: Record<string, unknown> = {}) => ({ kind: 'jira', url, user: 'tester', write: ALL, statuses: TRACKER_STATUSES, ...more });

function config(dir: string, project: string, tracker: unknown): void {
  write(dir, `${project}/harness.config.json`, {
    seh: { generatedPrefix: '_' },
    agents: { statuses: { todo: 'todo', 'in progress': 'in progress', implemented: 'implemented', 'in review': 'in review', done: 'done' }, ...(tracker === undefined ? {} : { tracker }) },
  });
}

function item(project: string, key: string, of: { status?: string; log?: string } = {}): void {
  const { status = 'Backlog', log = '' } = of;
  write(dir, `stub/${project}-${key}.out`, ['OK', `key: ${key}`, `summary: ${project} ${key}`, `status: ${status}`, 'BEGIN spec', `Spec of ${project} ${key}`, 'END spec', 'BEGIN prompt', 'Do it', 'END prompt', 'BEGIN log', log, 'END log', ''].join('\n'));
}

const task = (project: string, basename: string, frontmatter: string): void => write(dir, `${project}/docs/features/${basename}.feature.md`, `---\ntitle: ${basename}\n${frontmatter}---\n`);

let dir: string;
let store: ReturnType<typeof memoryStore>;
let service: TrackerService;
let runner: TrackerRunner;
let shown: Map<string, string>;
let changed: string[];

const calls = (): string[] => fs.readFileSync(path.join(dir, 'stub/calls'), 'utf8').split('\n').filter(Boolean);
const clear = (): void => fs.writeFileSync(path.join(dir, 'stub/calls'), '');

async function view(project: string): Promise<Ok> {
  shown.set(project, project);
  const snapshot = await service.snapshot(dir, project, async () => null);
  if (snapshot.state !== 'ok') throw new Error('not seh');
  return snapshot;
}
const of = async (project: string, key: string): Promise<SehTaskDto> => (await view(project)).tasks.find((t) => t.key === key) as SehTaskDto;

// Every queued call has answered.
const quiet = async (): Promise<void> => {
  await new Promise((r) => setTimeout(r, 100));
  await vi.waitFor(async () => {
    for (const project of ['app', 'web', 'docs']) {
      for (const t of (await view(project)).tasks) expect([t.tracker?.read.reading ?? false, t.tracker?.item.reading ?? false]).toEqual([false, false]);
    }
  }, { timeout: 10_000 });
};

beforeEach(() => {
  dir = tempDir();
  for (const name of ['app', 'web', 'docs']) repo(path.join(dir, name));
  write(dir, 'seh.workspace.json', { projects: { app: 'app', web: 'web', docs: 'docs' } });
  write(dir, '.seh/VERSION', '4.0.0\n');
  for (const script of ['jira', 'ado']) {
    write(dir, `.seh/scripts/${script}`, STUB);
    fs.chmodSync(path.join(dir, `.seh/scripts/${script}`), 0o755);
  }
  write(dir, 'stub/calls', '');
  config(dir, 'app', jira(ONE));
  config(dir, 'web', jira(ONE));
  config(dir, 'docs', jira(TWO));
  task('app', 'AB-1', 'depends: [web/AB-2]\n');
  task('web', 'AB-1', '');
  task('web', 'AB-2', '');
  task('docs', 'AB-1', '');
  item('app', 'AB-1', { status: 'Doing' });
  item('web', 'AB-1', { status: 'Coding done', log: '| 2026-01-01 | architect | summary | spec change: redo |' });
  item('web', 'AB-2', { status: 'Merged' });
  item('docs', 'AB-1', { status: 'Shipped' });
  shown = new Map([['app', 'app'], ['web', 'web'], ['docs', 'docs'], ['x', 'web']]);
  changed = [];
  store = memoryStore();
  ({ service, runner } = trackerService(store.settings, (keys) => changed.push(...keys), (scopeKey) => shown.get(scopeKey) ?? null));
});

afterEach(() => {
  runner.dispose();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('consent per seh directory and address', () => {
  it('asks with the command and host of the chosen project and names the projects on its address', async () => {
    expect((await view('app')).tracker).toMatchObject({
      consent: 'needed',
      command: '.seh/scripts/jira --project app get',
      directory: dir,
      scripts: '.seh/scripts',
      seh: { server: 'one.example.invalid', covered: ['app', 'web'] },
    });
    expect((await view('docs')).tracker?.seh).toEqual({ server: 'two.example.invalid', covered: ['docs'] });
    config(dir, 'docs', jira(ONE));
    expect((await view('app')).tracker?.seh?.covered).toEqual(['app', 'web', 'docs']);
    config(dir, 'docs', jira(ONE, { user: 'other' }));
    expect((await view('app')).tracker?.seh?.covered).toEqual(['app', 'web']);
    config(dir, 'docs', null);
    expect((await view('docs')).tracker).toBeNull();
  });

  it('allows the projects of one address, with the project named to the script, and keeps the same key apart', async () => {
    await service.allow(dir, 'app');
    expect((await view('web')).tracker?.consent).toBe('allowed');
    expect((await view('docs')).tracker?.consent).toBe('needed');
    await view('app');
    await service.refresh('app', dir);
    await view('web');
    await service.refresh('web', dir);
    await quiet();
    expect(new Set(calls())).toEqual(new Set(['jira --project app get AB-1', 'jira --project web get AB-2', 'jira --project web get AB-1']));
    expect((await of('app', 'AB-1')).tracker?.read.content?.summary).toBe('app AB-1');
    expect((await of('web', 'AB-1')).tracker?.read.content?.summary).toBe('web AB-1');

    item('app', 'GG-7');
    item('web', 'GG-7');
    await view('app');
    await service.openKey('app', dir, 'GG-7', 'Open GG-7 from Jira');
    expect((await view('app')).tasks.some((t) => t.key === 'GG-7')).toBe(true);
    expect((await view('web')).tasks.some((t) => t.key === 'GG-7')).toBe(false);
  });

  it('asks every project again after a script changed, also in a seh directory with a view in a project', async () => {
    await service.allow(dir, 'app');
    write(dir, '.seh/scripts/lib.sh', '# new');
    const from = await service.snapshot(path.join(dir, 'web'), 'x');
    expect(from.state === 'ok' && from.tracker?.consent).toBe('changed');
  });

  it('stops every project on the address and leaves the others', async () => {
    await service.allow(dir, 'app');
    await view('docs');
    await service.allow(dir, 'docs');
    for (const project of ['app', 'web', 'docs']) {
      await view(project);
      await service.refresh(project, dir);
    }
    await quiet();
    expect((await of('web', 'AB-1')).changes).toEqual(['redo']);
    await view('app');
    await service.withdraw(dir, 'app');
    const web = await of('web', 'AB-1');
    expect(web.changes).toEqual([]);
    expect(web.tracker?.read.content).toBeNull();
    expect((await view('web')).tracker?.consent).toBe('needed');
    expect((await view('docs')).tracker?.consent).toBe('allowed');
    expect((await of('docs', 'AB-1')).tracker?.read.content?.summary).toBe('docs AB-1');
  });

  it('keeps the stored key of an ordinary consent apart from a seh directory one', async () => {
    store.settings.allow(dir, 'x');
    expect((await view('app')).tracker?.consent).toBe('needed');
  });
});

describe('dependencies, counts and turns across projects', () => {
  it('judges a dependency by the other project once read, and names it as not checked without consent', async () => {
    let app = await of('app', 'AB-1');
    expect(app.unreadDepends).toEqual(['web/AB-2']);
    expect(app.blockedDepends).toEqual([{ name: 'web/AB-2', project: 'web', tracker: 'Jira' }]);
    await service.allow(dir, 'app');
    await view('app');
    await service.refresh('app', dir);
    await quiet();
    app = await of('app', 'AB-1');
    expect(app.unreadDepends).toEqual([]);
    expect(app.unmetDepends).toEqual([]);
    expect(app.blockedDepends).toBeUndefined();
  });

  it('counts a tracker status only after it was read', async () => {
    const count = async (): Promise<unknown> => {
      const snapshot = await service.snapshot(dir, 'app', (name) => readProjectCount(dir, name, service.viewHooks()));
      return snapshot.state === 'ok' ? snapshot.seh?.projects.find((p) => p.name === 'web')?.count : undefined;
    };
    shown.set('app', 'app');
    expect(await count()).toBeNull();
    await service.allow(dir, 'app');
    await view('web');
    await service.refresh('web', dir);
    await quiet();
    shown.set('app', 'app');
    expect(await count()).toEqual({ n: 1, status: 'implemented' });
    await service.withdraw(dir, 'app');
    expect(await count()).toBeNull();
  });

  it('reads a linked task in its own project when a turn ends, whatever project is chosen', async () => {
    await service.allow(dir, 'app');
    await view('app');
    await service.turnEnded(dir, [{ root: path.join(dir, 'web'), taskKey: 'AB-1' }]);
    await vi.waitFor(() => expect(calls()).toEqual(['jira --project web get AB-1']), { timeout: 10_000 });
  });

  it('notifies the views of the seh directory when content arrives', async () => {
    await view('docs');
    await service.refresh('docs', dir);
    changed = [];
    await service.allow(dir, 'app');
    await vi.waitFor(() => expect(changed).toContain('docs'));
    clear();
  });
});

describe('each project has the tracker of its own config', () => {
  const shared = (tracker: unknown): void => write(dir, 'harness.config.local.json', { agents: { tracker } });

  it('takes a Jira, an Azure DevOps and a files project side by side', async () => {
    config(dir, 'web', { kind: 'ado', organizationUrl: 'https://dev.azure.com/org', project: 'p', user: 'tester', write: ALL, statuses: TRACKER_STATUSES });
    config(dir, 'docs', null);
    task('web', '007-n', 'tracker: 42\n');
    item('web', '42');
    expect((await view('app')).tracker).toMatchObject({ name: 'Jira', consent: 'needed', seh: { covered: ['app'] } });
    expect((await view('web')).tracker).toMatchObject({ name: 'Azure DevOps', command: '.seh/scripts/ado --project web get', seh: { server: 'dev.azure.com/org', covered: ['web'] } });
    expect((await view('docs')).tracker).toBeNull();
    await service.allow(dir, 'web');
    await view('web');
    await service.refresh('web', dir);
    await quiet();
    expect(calls()).toContain('ado --project web get 42');
  });

  // Without the `artifacts` key the seh directory gives only its local file to the projects.
  it('shares an inherited tracker, keeps the consent when the setting moves, and asks for another user', async () => {
    write(dir, 'seh.workspace.json', { projects: { app: 'app', web: 'web', docs: 'docs' }, artifacts: {} });
    git(dir, 'init', '-q');
    write(dir, 'harness.config.json', { seh: { generatedPrefix: '_' }, agents: { statuses: { todo: 'todo', 'in progress': 'in progress', implemented: 'implemented', 'in review': 'in review', done: 'done' } } });
    const own = (project: string, tracker: unknown): void => write(dir, `projects/${project}/harness.config.project.json`, { agents: tracker === undefined ? {} : { tracker } });
    own('app', jira(ONE));
    own('web', jira(ONE));
    own('docs', null);
    expect((await view('app')).tracker).toMatchObject({ consent: 'needed' });
    await service.allow(dir, 'app');
    write(dir, 'harness.config.json', { seh: { generatedPrefix: '_' }, agents: { statuses: { todo: 'todo', 'in progress': 'in progress', implemented: 'implemented', 'in review': 'in review', done: 'done' }, tracker: jira(ONE) } });
    own('app', undefined);
    own('web', { statuses: { ...TRACKER_STATUSES, blocker: 'Closed' } });
    for (const project of ['app', 'web']) {
      expect((await view(project)).tracker).toMatchObject({ consent: 'allowed', seh: { covered: ['app', 'web'] } });
    }
    expect((await view('docs')).tracker).toBeNull();
    own('web', { user: 'other' });
    expect((await view('web')).tracker).toMatchObject({ consent: 'needed', seh: { covered: ['web'] } });
    own('web', { kind: 'ado', organizationUrl: 'https://dev.azure.com/org', project: 'p', user: 'tester', write: ALL, statuses: TRACKER_STATUSES });
    expect((await view('web')).tracker).toMatchObject({ name: 'Azure DevOps', consent: 'needed' });
  });

  it('keeps the keys opened by key apart after a restart', async () => {
    await service.allow(dir, 'app');
    item('app', 'GG-7');
    await view('app');
    await service.openKey('app', dir, 'GG-7', 'Open GG-7 from Jira');
    runner.dispose();
    ({ service, runner } = trackerService(store.settings, undefined, (scopeKey) => shown.get(scopeKey) ?? null));
    expect((await view('app')).tasks.some((t) => t.key === 'GG-7')).toBe(true);
    expect((await view('web')).tasks.some((t) => t.key === 'GG-7')).toBe(false);
  });

  it('leaves a running read of another address when one is stopped', async () => {
    await service.allow(dir, 'app');
    await view('docs');
    await service.allow(dir, 'docs');
    write(dir, 'stub/docs.slow', '');
    await view('docs');
    await service.refresh('docs', dir);
    await view('app');
    await service.withdraw(dir, 'app');
    await quiet();
    expect((await of('docs', 'AB-1')).tracker?.read.content?.summary).toBe('docs AB-1');
  });

  it('names three of many dependencies and projects that are not allowed', () => {
    const five = ['a/1', 'b/2', 'c/3', 'd/4', 'e/5'];
    expect(STRINGS.tasks.blockedDepends(five, STRINGS.tasks.theirTrackers, ['a', 'b', 'c', 'd', 'e'])).toBe(
      "Couldn't check a/1, b/2, c/3 and 2 more: reading from their trackers is not allowed. Choose a, b, c and 2 more to allow it",
    );
    expect(STRINGS.tasks.readingOffFor('Jira', ['web'])).toBe('Reading from Jira is off for web');
  });
});

describe('the server shown in the question', () => {
  it('is the host, with the organisation for Azure DevOps, and never a login or path of a Jira URL', () => {
    expect(trackerServer(['jira', 'https://name:secret@jira.example.invalid:8443/base/path?q=1', ''])).toBe('jira.example.invalid:8443');
    expect(trackerServer(['jira', 'https://jira.example.invalid:443', ''])).toBe('jira.example.invalid');
    expect(trackerServer(['ado', 'https://me@dev.azure.com/org', 'p', ''])).toBe('dev.azure.com/org');
    expect(trackerServer(['jira', 'not a url', ''])).toBe('');
  });
});

describe('the installed seh script and the inserted line', () => {
  const REFUSED = /acting project is|not a workspace project|need a workspace|no project selected|unknown project/;
  // The real scripts of this checkout, with the network cut off.
  const run = (from: string, args: string[]): string => {
    write(dir, 'bin/curl', '#!/bin/sh\nexit 7\n');
    fs.chmodSync(path.join(dir, 'bin/curl'), 0o755);
    const result = spawnSync(path.join(dir, '.seh/scripts/jira'), args, { cwd: from, encoding: 'utf8', env: { ...GIT_ENV, PATH: `${path.join(dir, 'bin')}:${process.env.PATH}` } });
    return result.stdout.split('\n').find((l) => l.startsWith('BLOCKED:') || l === 'OK') ?? result.stderr;
  };
  beforeEach(() => {
    fs.rmSync(path.join(dir, '.seh/scripts'), { recursive: true });
    fs.cpSync(path.resolve(__dirname, '../../.seh/scripts'), path.join(dir, '.seh/scripts'), { recursive: true });
  });

  it('accepts the project named after the script, and asks for it without one', () => {
    const named = run(dir, ['--project', 'app', 'get', 'AB-1']);
    expect(named).toMatch(/^BLOCKED:/);
    expect(named).not.toMatch(REFUSED);
    expect(run(dir, ['get', 'AB-1'])).toContain('no project selected');
  }, 30_000);

  it('refuses and accepts from the same directories as the app says', async () => {
    const tree = (project: string): string => {
      const at = path.join(dir, project, '.git', 'seh-worktrees', 'AB-1');
      git(path.join(dir, project), 'worktree', 'add', '-q', '-b', 'AB-1', at);
      return at;
    };
    repo(path.join(dir, 'other'));
    const outside = tempDir();
    for (const from of [dir, path.join(dir, 'web'), tree('web'), path.join(dir, 'app'), tree('app'), path.join(dir, 'other'), outside]) {
      const only = await confinedTo(dir, from);
      const refused = only !== undefined && only !== 'web';
      // Outside the seh directory the script is called by its full path.
      expect([from, REFUSED.test(run(from, ['--project', 'web', 'get', 'AB-1']))]).toEqual([from, refused]);
    }
    fs.rmSync(outside, { recursive: true, force: true });
  }, 60_000);

  it('links the line to the task of its project, and takes a wrong one for an ordinary prompt', async () => {
    const seh = await service.prompts(dir);
    if (seh === null) throw new Error('not a seh directory');
    const found = async (line: string): Promise<string | null> => {
      const task = (await sehTaskOfPrompt(seh, line, dir)).found;
      return task === null ? null : `${task.seh?.project}/${task.task.key}`;
    };
    expect(await found('Read the implementation prompt of web/AB-1 (.seh/scripts/jira --project web get AB-1)')).toBe('web/AB-1');
    expect(await found("Read the implementation prompt of app/AB-1 ('../a b/.seh/scripts'/ado --project app get AB-1)")).toBe('app/AB-1');
    for (const line of [
      'Read the implementation prompt of web/AB-1 (.seh/scripts/jira --project web get AB-2)',
      'Read the implementation prompt of web/AB-1 (.seh/scripts/jira --project app get AB-1)',
      'Read the implementation prompt of none/AB-1 (.seh/scripts/jira --project none get AB-1)',
    ]) {
      expect(await found(line)).toBeNull();
    }
    expect(await taskOfPrompt(path.join(dir, 'web'), 'Read the implementation prompt of web/AB-1 (.seh/scripts/jira --project web get AB-1)', null)).toBeNull();
  });
});
