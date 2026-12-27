import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Seh directories on disk for the tests of 110.

export const tempDir = (): string => realpathSync(mkdtempSync(path.join(os.tmpdir(), 'seh-dir-')));

export const GIT_ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.invalid',
  GIT_CONFIG_GLOBAL: '/dev/null',
};

export function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, env: GIT_ENV, encoding: 'utf8' });
}

export function write(root: string, file: string, content: unknown): void {
  const full = path.join(root, file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, typeof content === 'string' ? content : JSON.stringify(content));
}

export function repo(dir: string): void {
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'commit', '-q', '--allow-empty', '-m', 'init');
}

// A seh directory with the projects `app` and `web`; with `artifacts` it is a repository itself.
export function sehDirectory(root: string, artifacts: boolean): void {
  if (artifacts) repo(root);
  repo(path.join(root, 'app'));
  repo(path.join(root, 'web'));
  write(root, 'seh.workspace.json', { projects: { app: 'app', web: 'web' }, ...(artifacts ? { artifacts: {} } : {}) });
  write(root, '.gitignore', '/app/\n/web/\n');
}
