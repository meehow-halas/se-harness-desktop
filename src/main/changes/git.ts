import { execFile } from 'node:child_process';
import { isSehDirectory } from '../seh/sehDirectory';

// The git runner (050). System git through execFile with argument arrays: never a shell string. Every call has a timeout
// and a bounded output; the terminal prompt is off so a push cannot wait for input.

const READ_TIMEOUT_MS = 10_000;
const READ_MAX_BYTES = 8 * 1024 * 1024;

// The tree of a repository with nothing in it.
export const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

export type GitRunResult =
  | { ok: true; stdout: string }
  | { ok: false; reason: 'missing' | 'too-large' | 'timeout' | 'failed'; stderr: string };

export function runGit(
  cwd: string,
  args: readonly string[],
  opts: { timeoutMs?: number; maxBytes?: number } = {},
): Promise<GitRunResult> {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['-C', cwd, '--no-optional-locks', '--literal-pathspecs', ...args],
      {
        timeout: opts.timeoutMs ?? READ_TIMEOUT_MS,
        maxBuffer: opts.maxBytes ?? READ_MAX_BYTES,
        encoding: 'utf8',
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      },
      (err, stdout, stderr) => {
        if (!err) {
          resolve({ ok: true, stdout });
          return;
        }
        const text = String(stderr ?? '').trim();
        if (err.code === 'ENOENT') resolve({ ok: false, reason: 'missing', stderr: text });
        else if (err.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') resolve({ ok: false, reason: 'too-large', stderr: text });
        else if (err.killed) resolve({ ok: false, reason: 'timeout', stderr: text });
        else resolve({ ok: false, reason: 'failed', stderr: text || err.message });
      },
    );
  });
}

// Git's "not a repository" and a missing working folder both mean: no repository here.
function isNoRepo(stderr: string): boolean {
  return /not a git repository|cannot change to/i.test(stderr);
}

// The repository root of a folder, or why there is none. `seh-dir`: the repository of a seh directory, whose git the
// app leaves to seh and the user (110).
export async function repoRoot(cwd: string): Promise<{ ok: true; top: string } | { ok: false; state: 'no-repo' | 'no-git' | 'error' | 'seh-dir'; message: string | null }> {
  const res = await runGit(cwd, ['rev-parse', '--show-toplevel']);
  if (res.ok) {
    const top = res.stdout.trim();
    return (await isSehDirectory(top)) ? { ok: false, state: 'seh-dir', message: null } : { ok: true, top };
  }
  if (res.reason === 'missing') return { ok: false, state: 'no-git', message: null };
  if (isNoRepo(res.stderr)) return { ok: false, state: 'no-repo', message: null };
  return { ok: false, state: 'error', message: res.stderr || null };
}

// Whether HEAD points to a commit: false on a branch with no commits yet.
export async function hasCommits(top: string): Promise<boolean> {
  return (await runGit(top, ['rev-parse', '--verify', '--quiet', 'HEAD'])).ok;
}
