import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// A temporary seh project (099) with non-default status strings, so nothing hardcoded would pass.

export const STATUSES = { todo: 'Nowe', 'in progress': 'W toku', implemented: 'Gotowe kodowo', 'in review': 'W przeglądzie', done: 'Zrobione' };

export function write(root: string, rel: string, text: string): void {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

export function spec(title: string, status: string, extra = ''): string {
  return `---\ntitle: ${title}\nstatus: ${status}\n${extra}---\n\n# ${title}\n\nBody of ${title}.\n`;
}

export function config(extra: Record<string, unknown> = {}): string {
  return JSON.stringify({ agents: { statuses: STATUSES, ...extra } });
}

export function tempDir(): string {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'seh-tasks-')));
}

export function git(cwd: string, ...args: string[]): void {
  execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { stdio: 'ignore' });
}

// A git project with four tasks: active, prompt-less, done and archived.
export function sehRepo(dir: string): string {
  const root = path.join(dir, 'my-project');
  write(root, 'harness.config.json', config());
  // seh is present (109): without `.seh/` the actions would insert plain prompts. Git keeps no empty directory.
  write(root, '.seh/VERSION', '4.0.0\n');
  write(root, 'docs/features/002-login.feature.md', spec('Login screen', 'Nowe'));
  write(root, 'docs/prompt/002-login.prompt.md', '# Prompt\n\nImplement login.\n');
  write(root, 'docs/features/010-search.feature.md', spec('Search box', 'W toku'));
  write(root, 'docs/features/001-setup.feature.md', spec('Project setup', 'Zrobione'));
  write(root, 'docs/archive/features/000-old.feature.md', spec('Old work', 'Zrobione'));
  write(root, 'frontend/app.ts', '');
  git(dir, 'init', '-q', root);
  git(root, 'add', '-A');
  git(root, 'commit', '-qm', 'start');
  return root;
}
