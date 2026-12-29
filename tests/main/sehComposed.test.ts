import { mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readSehDirectory, type SehDirectoryReading } from '../../src/main/seh/sehComposed';
import { configValues, type SehConfig } from '../../src/main/seh/sehConfigValues';
import { sehDirectory, tempDir, write } from './sehFixtures';

// The real script of seh, asked for the same files.
const seh = createRequire(__filename)(path.resolve(__dirname, '../../.seh/scripts/config.cjs')) as {
  compose(data: Record<string, unknown>): { config: unknown };
  load(root: string): { config: unknown };
};

let dir: string;
beforeEach(() => {
  dir = tempDir();
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

// What the app holds of a config, comparable: without the functions of a tracker.
const values = (c: SehConfig): unknown => ({
  groups: c.groups,
  prefix: c.prefix,
  baseBranch: c.baseBranch,
  designer: c.designer,
  tracker: c.tracker && { ...c.tracker, key: c.tracker.key.source, url: c.tracker.url('A-1') },
});

interface Files {
  shared?: unknown;
  project?: unknown;
  local?: unknown;
  projectLocal?: unknown;
}

function put(files: Files): void {
  const at: Record<keyof Files, string> = {
    shared: 'harness.config.json',
    project: 'projects/app/harness.config.project.json',
    local: 'harness.config.local.json',
    projectLocal: 'projects/app/harness.config.project.local.json',
  };
  for (const [name, content] of Object.entries(files)) write(dir, at[name as keyof Files], content);
}

const app = (read: SehDirectoryReading): SehDirectoryReading['projects'][number] => read.projects[0];

const jira = { kind: 'jira', url: 'https://j.example', user: 'team@x', statuses: { done: 'Closed', todo: 'New' }, write: { spec: true } };
const ado = { kind: 'ado', organizationUrl: 'https://dev.azure.com/o', project: 'p', user: 'u@x' };
const shared = (agents: Record<string, unknown> = {}): unknown => ({ seh: { generatedPrefix: '_' }, agents });

describe('with artifacts (AC6)', () => {
  // With `.seh/` seh is present: no status name is filled with a default.
  beforeEach(() => {
    sehDirectory(dir, true);
    mkdirSync(path.join(dir, '.seh'));
    write(dir, '.seh/VERSION', '5.1.0');
  });

  it.each<[string, Files]>([
    ['the keys of seh 5 that the app does not read', { shared: { ...shared(), agents: { ...shared().agents, artifactsGit: { commit: false, push: false }, gates: { timeLimit: 60, always: [{ kind: 'human', text: 'look' }] }, testCommand: 'npm test' } }, project: { agents: { baseBranch: 'trunk', testCommand: 'npm test' } } }],
    ['each value in the shared file', { shared: shared({ statuses: { todo: 'T', done: 'D' }, designer: { enabled: true } }), project: {} }],
    ['each value in the project file', { shared: shared(), project: { agents: { statuses: { todo: 'P' }, designer: { enabled: true }, baseBranch: 'trunk', tracker: jira } } }],
    ['statuses and Designer merged', { shared: shared({ statuses: { todo: 'T', done: 'D' }, designer: { enabled: true } }), project: { agents: { statuses: { done: 'P' }, designer: { enabled: false } } } }],
    ['shared tracker', { shared: shared({ tracker: jira }), project: {} }],
    ['removed tracker', { shared: shared({ tracker: jira }), project: { agents: { tracker: null } } }],
    ['replaced tracker', { shared: shared({ tracker: jira }), project: { agents: { tracker: ado } } }],
    ['extended tracker', { shared: shared({ tracker: jira }), project: { agents: { tracker: { statuses: { done: 'X' } } } } }],
    ['extended with the same kind', { shared: shared({ tracker: jira }), project: { agents: { tracker: { kind: 'jira', url: 'https://k.example' } } } }],
    ['kind told by url and user', { shared: shared({ tracker: { url: 'https://j.example', user: 'u' } }), project: { agents: { tracker: { kind: 'jira', blocker: 1 } } } }],
    ['null in the shared file', { shared: shared({ tracker: null }), project: {} }],
    ['local login', { shared: shared({ tracker: jira }), project: {}, local: { agents: { tracker: { user: 'me@x' } } } }],
    ['project local login wins', { shared: shared({ tracker: jira }), project: {}, local: { agents: { tracker: { user: 'me@x' } } }, projectLocal: { agents: { tracker: { user: 'here@x' } } } }],
    ['local login without a tracker', { shared: shared(), project: {}, local: { agents: { tracker: { user: 'me@x' } } } }],
    ['local login of a removed tracker', { shared: shared({ tracker: jira }), project: { agents: { tracker: null } }, projectLocal: { agents: { tracker: { user: 'me@x' } } } }],
  ])('%s', async (_name, files) => {
    put(files);
    const expected = configValues(seh.compose({ ...files }).config);
    const read = app(await readSehDirectory(dir));
    expect(read.errors).toEqual([]);
    expect(values(read.config)).toEqual(values(expected));
    // `load` reads the same from the disk.
    const loaded = configValues(seh.load(path.join(dir, 'app')).config);
    expect(values(read.config)).toEqual(values(loaded));
  });

  it.each<[string, Files]>([
    ['a plain value over the tracker', { shared: shared({ tracker: jira }), project: { agents: { tracker: 'jira' } } }],
    ['a plain value inside the tracker', { shared: shared({ tracker: jira }), project: { agents: { tracker: { write: true } } } }],
    ['a plain value over agents', { shared: shared({ tracker: jira }), project: { agents: 1 } }],
    ['another local tracker key', { shared: shared({ tracker: jira }), project: {}, local: { agents: { tracker: { url: 'https://other' } } } }],
    ['a local tracker key without a tracker', { shared: shared(), project: {}, projectLocal: { agents: { tracker: { kind: 'ado' } } } }],
    ['a local tracker that is no object', { shared: shared({ tracker: jira }), project: {}, local: { agents: { tracker: null } } }],
    ['a local login that is no string', { shared: shared({ tracker: jira }), project: {}, local: { agents: { tracker: { user: 1 } } } }],
  ])('refuses %s', async (_name, files) => {
    put(files);
    expect(() => seh.compose({ ...files })).toThrow();
    const read = app(await readSehDirectory(dir));
    expect(read.errors).toHaveLength(1);
    expect(read.config.tracker).toBeNull();
  });

  it('does not use a misplaced value', async () => {
    put({ shared: shared({ baseBranch: 'wrong' }), project: { seh: { generatedPrefix: 'x' }, product: 'p' }, local: { agents: { baseBranch: 'mine' } } });
    const read = app(await readSehDirectory(dir));
    expect(read.errors).toEqual([]);
    expect(read.config).toMatchObject({ baseBranch: '', prefix: '_' });
  });

  // AC7.
  it('keeps the error of one project to it and gives a shared one to all', async () => {
    write(dir, 'harness.config.json', shared({ tracker: jira }));
    write(dir, 'projects/app/harness.config.project.json', '{');
    write(dir, 'projects/web/harness.config.project.json', { agents: { baseBranch: 'web-base' } });
    let { projects } = await readSehDirectory(dir);
    expect(projects[0].errors).toEqual([{ file: path.join(dir, 'projects/app/harness.config.project.json'), scope: 'project', reason: 'is not valid JSON.' }]);
    expect(projects[0].config.tracker).toBeNull();
    expect(projects[1].errors).toEqual([]);
    expect(projects[1].config.baseBranch).toBe('web-base');
    write(dir, 'harness.config.json', '[1]');
    ({ projects } = await readSehDirectory(dir));
    for (const p of projects) expect(p.errors.map((e) => e.scope)).toContain('directory');
    expect(projects[1].config.baseBranch).toBe('web-base');
  });

  it('refuses an old full config in place of the project file', async () => {
    write(dir, 'harness.config.json', shared());
    write(dir, 'projects/app/harness.config.json', {});
    expect(app(await readSehDirectory(dir)).errors.map((e) => e.file)).toEqual([path.join(dir, 'projects/app/harness.config.json')]);
  });

  // AC9.
  it('reports installed but not set up without the shared file, until it appears', async () => {
    put({ project: { agents: { statuses: { todo: 'mine' } } } });
    let read = app(await readSehDirectory(dir));
    expect(read).toMatchObject({ errors: [], plain: 'not-set-up' });
    expect(read.config.groups).toEqual(['mine', 'in progress', 'implemented', 'in review', 'done']);
    put({ shared: shared() });
    read = app(await readSehDirectory(dir));
    expect(read.plain).toBeNull();
    expect(read.config.groups).toEqual(['mine', '', '', '', '']);
  });

  // AC8.
  it.each<[string | null, string]>([
    ['5.0.0', ''],
    ['4.0.0', ' The installed seh is 4.0.0.'],
    ['9.1.0', ' The installed seh is 9.1.0.'],
    ['3.7.0', ' The installed seh is 3.7.0.'],
    [null, ' The installed seh version is unknown.'],
  ])('names the installed seh %s with a refused reading only', async (version, note) => {
    if (version === null) rmSync(path.join(dir, '.seh/VERSION'));
    else write(dir, '.seh/VERSION', version);
    put({ shared: shared(), project: '{' });
    const refused = await readSehDirectory(dir);
    expect(app(refused).errors[0].reason).toBe(`is not valid JSON.${note}`);
    put({ project: {} });
    expect(app(await readSehDirectory(dir)).errors).toEqual([]);
    write(dir, 'seh.workspace.json', '{');
    expect((await readSehDirectory(dir)).registry.problem).toBe(`seh.workspace.json is not valid JSON.${note}`);
  });
});

describe('without artifacts (AC6)', () => {
  beforeEach(() => {
    sehDirectory(dir, false);
    mkdirSync(path.join(dir, '.seh'));
  });

  const full = (agents: Record<string, unknown>): unknown => ({ seh: { generatedPrefix: '_' }, agents });
  it.each<[string, unknown, unknown]>([
    ['each value', full({ statuses: { done: 'D' }, baseBranch: 'trunk', designer: { enabled: true }, tracker: jira }), undefined],
    ['local login', full({ tracker: jira }), { agents: { tracker: { user: 'me@x' } } }],
    ['local login without a tracker', full({}), { agents: { tracker: { user: 'me@x' } } }],
    ['misplaced local value', full({ baseBranch: 'trunk' }), { agents: { baseBranch: 'mine' } }],
  ])('%s', async (name, config, local) => {
    write(dir, 'app/harness.config.json', config);
    if (local !== undefined) write(dir, 'harness.config.local.json', local);
    const read = app(await readSehDirectory(dir));
    expect(read.errors).toEqual([]);
    if (name === 'misplaced local value') {
      expect(read.config.baseBranch).toBe('trunk');
      return;
    }
    const expected = configValues(seh.load(path.join(dir, 'app')).config);
    expect(values(read.config)).toEqual(values(expected));
  });

  it('refuses a local tracker key other than user', async () => {
    write(dir, 'app/harness.config.json', full({ tracker: jira }));
    write(dir, 'harness.config.local.json', { agents: { tracker: { url: 'https://other' } } });
    expect(() => seh.load(path.join(dir, 'app'))).toThrow();
    const read = app(await readSehDirectory(dir));
    expect(read.errors.map((e) => e.scope)).toEqual(['directory']);
    expect(read.config.tracker).toBeNull();
  });
});
