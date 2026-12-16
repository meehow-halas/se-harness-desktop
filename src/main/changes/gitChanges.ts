import { execFile } from 'node:child_process';
import { access, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import {
  DIFF_BYTE_LIMIT,
  EMPTY_SNAPSHOT,
  parseUnifiedDiff,
  sortEntries,
  type ChangeActionResultDto,
  type ChangeDiffDto,
  type ChangeEntryDto,
  type ChangesSnapshotDto,
} from '../../shared/changes';
import { parseNumstatZ, parseStatusV2, type LineCount } from './gitParse';

// Git for the Changes pane (050). System git through execFile with argument arrays: never a shell string. Every call has
// a timeout and a bounded output; the terminal prompt is off so a push cannot wait for input.

const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const READ_TIMEOUT_MS = 10_000;
const WRITE_TIMEOUT_MS = 60_000;
const PUSH_TIMEOUT_MS = 120_000;
const READ_MAX_BYTES = 8 * 1024 * 1024;
const BINARY_SNIFF_BYTES = 8000;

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

// The repository root of a folder, or why there is none.
export async function repoRoot(cwd: string): Promise<{ ok: true; top: string } | { ok: false; state: 'no-repo' | 'no-git' | 'error'; message: string | null }> {
  const res = await runGit(cwd, ['rev-parse', '--show-toplevel']);
  if (res.ok) return { ok: true, top: res.stdout.trim() };
  if (res.reason === 'missing') return { ok: false, state: 'no-git', message: null };
  if (isNoRepo(res.stderr)) return { ok: false, state: 'no-repo', message: null };
  return { ok: false, state: 'error', message: res.stderr || null };
}

async function exists(file: string): Promise<boolean> {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

// Line count of an untracked file (it is not in the diff against HEAD). Binary and very large files have no count.
async function untrackedCount(absolute: string): Promise<LineCount> {
  try {
    const info = await stat(absolute);
    if (info.size > DIFF_BYTE_LIMIT) return { added: null, removed: null };
    const buffer = await readFile(absolute);
    if (isBinary(buffer)) return { added: null, removed: null };
    const text = buffer.toString('utf8');
    if (text === '') return { added: 0, removed: 0 };
    const lines = text.endsWith('\n') ? text.split('\n').length - 1 : text.split('\n').length;
    return { added: lines, removed: 0 };
  } catch {
    return { added: null, removed: null };
  }
}

// Git's own binary test: a NUL byte in the first bytes.
function isBinary(buffer: Buffer): boolean {
  const end = Math.min(buffer.length, BINARY_SNIFF_BYTES);
  for (let i = 0; i < end; i += 1) if (buffer[i] === 0) return true;
  return false;
}

// The repository's changed files and branch state. Git failures become a state, never a throw.
export async function readChanges(cwd: string): Promise<ChangesSnapshotDto> {
  const root = await repoRoot(cwd);
  if (!root.ok) return { ...EMPTY_SNAPSHOT, state: root.state, message: root.message };
  const top = root.top;
  const hasHead = (await runGit(top, ['rev-parse', '--verify', '--quiet', 'HEAD'])).ok;
  const [status, numstat, remotes, gitDir] = await Promise.all([
    runGit(top, ['status', '--porcelain=v2', '-z', '--branch', '--untracked-files=all']),
    runGit(top, ['diff', hasHead ? 'HEAD' : EMPTY_TREE, '--numstat', '-M', '-z']),
    runGit(top, ['remote']),
    runGit(top, ['rev-parse', '--absolute-git-dir']),
  ]);
  if (!status.ok) {
    if (status.reason === 'missing') return { ...EMPTY_SNAPSHOT, state: 'no-git' };
    return { ...EMPTY_SNAPSHOT, state: 'error', message: status.stderr || 'git status failed' };
  }
  const parsed = parseStatusV2(status.stdout);
  const counts = numstat.ok ? parseNumstatZ(numstat.stdout) : new Map<string, LineCount>();
  const entries: ChangeEntryDto[] = [];
  for (const item of parsed.entries) {
    let line = counts.get(item.path) ?? { added: null, removed: null };
    if (item.untracked) line = await untrackedCount(path.join(top, item.path));
    entries.push({ ...item, added: line.added, removed: line.removed });
  }
  const dir = gitDir.ok ? gitDir.stdout.trim() : '';
  let operation: ChangesSnapshotDto['operation'] = null;
  if (dir !== '') {
    if (await exists(path.join(dir, 'MERGE_HEAD'))) operation = 'merge';
    else if ((await exists(path.join(dir, 'rebase-merge'))) || (await exists(path.join(dir, 'rebase-apply')))) operation = 'rebase';
  }
  return {
    state: 'ok',
    message: null,
    branch: parsed.branch,
    upstream: parsed.upstream,
    hasRemote: remotes.ok && remotes.stdout.trim() !== '',
    operation,
    top,
    entries: sortEntries(entries),
  };
}

// A repository-relative path that stays inside the root. Rejects absolute paths and `..` segments.
export function safeRelative(top: string, relPath: string): string | null {
  if (relPath === '' || path.isAbsolute(relPath) || relPath.split(/[\\/]/).includes('..')) return null;
  const absolute = path.resolve(top, relPath);
  return absolute.startsWith(top + path.sep) ? relPath : null;
}

// One file's diff against HEAD (staged and unstaged together). An untracked file is all added. Output over the limit,
// and binary files, are placeholders: their content is never sent.
export async function readDiff(cwd: string, relPath: string, origPath: string | null, untracked: boolean): Promise<ChangeDiffDto> {
  const root = await repoRoot(cwd);
  if (!root.ok) throw new Error(root.message ?? 'Not a git repository');
  const top = root.top;
  const safe = safeRelative(top, relPath);
  if (safe === null) throw new Error('Path is outside the repository');
  const absolute = path.join(top, safe);
  if (untracked) {
    try {
      const info = await stat(absolute);
      if (info.size > DIFF_BYTE_LIMIT) return { kind: 'large', size: info.size, limit: DIFF_BYTE_LIMIT };
      const buffer = await readFile(absolute);
      if (isBinary(buffer)) return { kind: 'binary' };
      const text = buffer.toString('utf8');
      const body = text.endsWith('\n') ? text.slice(0, -1) : text;
      const lines = text === '' ? [] : body.split('\n');
      const diffText = [`@@ -0,0 +1,${lines.length} @@`, ...lines.map((l) => `+${l}`)].join('\n');
      return { kind: 'text', ...parseUnifiedDiff(diffText) };
    } catch {
      throw new Error('This file cannot be read');
    }
  }
  const pathspecs = ['--', safe];
  const orig = origPath === null ? null : safeRelative(top, origPath);
  if (orig !== null && orig !== safe) pathspecs.push(orig);
  const res = await runGit(top, ['diff', 'HEAD', '--no-color', '--no-ext-diff', '-M', '-U3', ...pathspecs], {
    maxBytes: DIFF_BYTE_LIMIT,
  });
  if (!res.ok) {
    if (res.reason === 'too-large') {
      const size = await stat(absolute).then((s) => s.size, () => null);
      return { kind: 'large', size, limit: DIFF_BYTE_LIMIT };
    }
    throw new Error(res.stderr || 'git diff failed');
  }
  if (/^Binary files |^GIT binary patch/m.test(res.stdout)) return { kind: 'binary' };
  return { kind: 'text', ...parseUnifiedDiff(res.stdout) };
}

async function checkOk(cwd: string, operation: 'commit' | 'push'): Promise<{ top: string; snapshot: ChangesSnapshotDto } | ChangeActionResultDto> {
  const root = await repoRoot(cwd);
  if (!root.ok) return { ok: false, code: 'no-repo', message: root.message ?? 'Not a git repository' };
  const snapshot = await readChanges(root.top);
  if (snapshot.state !== 'ok') return { ok: false, code: 'no-repo', message: snapshot.message ?? 'Not a git repository' };
  if (snapshot.operation !== null) return { ok: false, code: 'operation', message: 'A merge or rebase is in progress' };
  if (snapshot.entries.some((e) => e.conflicted)) return { ok: false, code: 'conflicts', message: 'Conflicted files need resolving first' };
  if (operation === 'push' && snapshot.upstream === null) return { ok: false, code: 'no-upstream', message: 'The branch has no upstream' };
  if (operation === 'push' && !snapshot.hasRemote) return { ok: false, code: 'no-remote', message: 'The repository has no remote' };
  return { top: root.top, snapshot };
}

function gitFailure(res: { ok: false; reason: string; stderr: string }): ChangeActionResultDto {
  const message = res.reason === 'timeout' ? 'git timed out' : res.stderr || 'git failed';
  return { ok: false, code: 'git', message };
}

// Commit: stages every change (git add -A) and commits with the message. An empty message is refused.
export async function commitAll(cwd: string, message: string): Promise<ChangeActionResultDto> {
  const text = message.trim();
  if (text === '') return { ok: false, code: 'empty-message', message: 'The commit message is empty' };
  const pre = await checkOk(cwd, 'commit');
  if ('ok' in pre) return pre;
  const add = await runGit(pre.top, ['add', '-A'], { timeoutMs: WRITE_TIMEOUT_MS });
  if (!add.ok) return gitFailure(add);
  const commit = await runGit(pre.top, ['commit', '-m', text], { timeoutMs: WRITE_TIMEOUT_MS });
  if (!commit.ok) return gitFailure(commit);
  return { ok: true };
}

// Push: the current branch to its existing upstream. Never forced, never sets an upstream.
export async function pushCurrent(cwd: string): Promise<ChangeActionResultDto> {
  const pre = await checkOk(cwd, 'push');
  if ('ok' in pre) return pre;
  const push = await runGit(pre.top, ['push'], { timeoutMs: PUSH_TIMEOUT_MS });
  if (!push.ok) return gitFailure(push);
  return { ok: true };
}

// Commit+Push: push only when the commit succeeded.
export async function commitAndPush(cwd: string, message: string): Promise<ChangeActionResultDto> {
  const pre = await checkOk(cwd, 'push');
  if ('ok' in pre) return pre;
  const committed = await commitAll(cwd, message);
  if (!committed.ok) return committed;
  return pushCurrent(cwd);
}
