import fs from 'node:fs';
import path from 'node:path';
import { TrackerSettings } from '../../src/main/seh/trackerConsent';
import { TrackerRunner } from '../../src/main/seh/trackerRunner';
import { TrackerService, type TrackerServiceDeps } from '../../src/main/seh/trackerService';
import { config, git, spec, write } from './sehProject';

// A seh project bound to a tracker (101) with a stub script in place of `.seh/scripts/jira`: it logs its arguments and
// answers from files under `stub/`, so no test needs a real tracker.

export const TRACKER_STATUSES = { todo: 'Backlog', inProgress: 'Doing', codeReview: 'Coding done', inReview: 'Checking', done: 'Shipped', blocker: 'Merged' };

const STUB = `#!/bin/sh
line=$(printf '%s|' "$@")
printf '%s\\n' "$line" >> stub/calls
if [ -f "stub/$2.fail" ]; then cat "stub/$2.fail"; exit 1; fi
[ -f "stub/$2.out" ] || { echo "BLOCKED: Jira HTTP 404: Issue does not exist — retry"; exit 1; }
cat "stub/$2.out"
`;

export interface Item {
  summary?: string;
  status?: string;
  spec?: string;
  prompt?: string;
  log?: string;
}

export function item(root: string, key: string, of: Item): void {
  const { summary = `Item ${key}`, status = 'Backlog', spec: body = '', prompt = '', log = '' } = of;
  write(root, `stub/${key}.out`, ['OK', `key: ${key}`, `summary: ${summary}`, `status: ${status}`, 'issuetype: Task', 'BEGIN spec', body, 'END spec', 'BEGIN prompt', prompt, 'END prompt', 'BEGIN log', log, 'END log', ''].join('\n'));
}

export function trackerConfig(write: Record<string, boolean>, url = 'https://x.atlassian.net', user = 'a@b.c'): string {
  return config({ tracker: { kind: 'jira', url, user, write, statuses: TRACKER_STATUSES } });
}

export const ALL_ON = { spec: true, prompt: true, log: true, status: true };
export const ALL_OFF = { spec: false, prompt: false, log: false, status: false };

// GG-1 is bound with local documents and a local status; 005-remote keeps everything in the tracker (GG-5).
export function trackerRepo(dir: string, writes: Record<string, boolean> = ALL_ON): string {
  const root = path.join(dir, 'tracked');
  write(root, 'harness.config.json', trackerConfig(writes));
  write(root, '.seh/scripts/jira', STUB);
  fs.chmodSync(path.join(root, '.seh/scripts/jira'), 0o755);
  write(root, 'stub/calls', '');
  write(root, 'docs/features/001-local.feature.md', spec('Local one', 'Nowe', 'tracker: GG-1\n'));
  write(root, 'docs/prompt/001-local.prompt.md', 'Local prompt.\n');
  write(root, 'docs/features/005-remote.feature.md', '---\ntitle: Remote five\ntracker: GG-5\ndepends: [GG-9]\n---\n');
  write(root, 'frontend/app.ts', '');
  git(dir, 'init', '-q', root);
  git(root, 'add', '-A');
  git(root, 'commit', '-qm', 'start');
  item(root, 'GG-1', { status: 'Doing', spec: 'Tracker spec of one', prompt: 'Tracker prompt', log: 'Tracker log' });
  item(root, 'GG-5', { status: 'Coding done', spec: 'Tracker spec of five', prompt: 'Do five', log: 'row' });
  item(root, 'GG-9', { status: 'Merged' });
  return root;
}

export const calls = (root: string): string[] =>
  fs
    .readFileSync(path.join(root, 'stub/calls'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.replace(/\|$/, ''));

export function memoryStore(): { values: Map<string, unknown>; settings: TrackerSettings } {
  const values = new Map<string, unknown>();
  return {
    values,
    settings: new TrackerSettings({
      get: (key, fallback) => (values.has(key as string) ? (values.get(key as string) as string) : fallback),
      set: (key, value) => void values.set(key as string, value),
      delete: (key) => void values.delete(key as string),
    }),
  };
}

export function trackerService(settings: TrackerSettings, changed: (scopeKeys: string[]) => void = () => undefined, choose?: TrackerServiceDeps['choose'], now: () => string = () => '2026-12-23T10:00:00.000Z') {
  const runner = new TrackerRunner({ env: () => process.env });
  return { runner, service: new TrackerService({ settings, runner, changed, choose, now }) };
}
