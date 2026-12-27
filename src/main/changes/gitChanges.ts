import { access, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import {
  DIFF_BYTE_LIMIT,
  EMPTY_SNAPSHOT,
  parseUnifiedDiff,
  sortEntries,
  type ChangeActionResultDto,
  type ChangeDiffDto,
  type ChangeEntryDto,
  type ChangeMarksDto,
  type ChangesSnapshotDto,
  type ComparisonDto,
  UNCOMMITTED,
} from '../../shared/changes';
import { relativeUnder } from '../../shared/revealPath';
import { countCommits, resolveComparison } from './comparison';
import { EMPTY_TREE, hasCommits, repoRoot, runGit } from './git';
import { parseNameStatusZ, parseNumstatZ, parseStatusV2, type LineCount } from './gitParse';

// Git for the Changes pane (050): the changed files, their diffs, commit and push.

export { repoRoot, runGit, type GitRunResult } from './git';

const WRITE_TIMEOUT_MS = 60_000;
const PUSH_TIMEOUT_MS = 120_000;
const BINARY_SNIFF_BYTES = 8000;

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

// `git diff --name-status` of a range with the uncommitted files merged in. `working`: the uncommitted files when the
// working tree is one side; it adds the untracked files and says which files are in conflict, which `git diff` against a
// commit does not. Shared by the Changes list and the marks of the Files tree (106).
function mergeRange(names: string, working: readonly ChangeEntryDto[]): ChangeEntryDto[] {
  // A file taken out of the index but kept on disk is deleted for the diff and untracked for status: listed once.
  const untracked = working.filter((e) => e.untracked);
  const loose = new Set(untracked.map((e) => e.path));
  const conflicts = new Set(working.filter((e) => e.conflicted).map((e) => e.path));
  const tracked = parseNameStatusZ(names)
    .filter((e) => !loose.has(e.path))
    .map((e): ChangeEntryDto => (conflicts.has(e.path) ? { ...e, letter: 'C', conflicted: true } : e));
  return [...tracked, ...untracked];
}

// The changed files of a comparison with their line counts.
async function listRange(top: string, range: readonly string[], working: readonly ChangeEntryDto[]): Promise<ChangeEntryDto[]> {
  const [names, numstat] = await Promise.all([
    runGit(top, ['diff', ...range, '--name-status', '-M', '-z']),
    runGit(top, ['diff', ...range, '--numstat', '-M', '-z']),
  ]);
  if (!names.ok) throw new Error(names.stderr || 'git diff failed');
  const counts = numstat.ok ? parseNumstatZ(numstat.stdout) : new Map<string, LineCount>();
  return mergeRange(names.stdout, working).map((e) => (e.untracked ? e : { ...e, ...counts.get(e.path) }));
}

// The marks of the Files tree (106): the files readChanges lists in the repository of `cwd`, as paths under `under` (the
// Files root, which may hold several repositories, 113) with their letters. A light read
// that counts no lines and opens no file, as it repeats while Files is shown. null: nothing to mark, also on any failure.
export async function readChangeMarks(cwd: string, comparison: ComparisonDto = UNCOMMITTED, configuredBase: string | null = null, under: string = cwd): Promise<ChangeMarksDto | null> {
  const root = await repoRoot(cwd);
  if (!root.ok) return null;
  const top = root.top;
  try {
    const hasHead = await hasCommits(top);
    const status = await runGit(top, ['status', '--porcelain=v2', '-z', '--untracked-files=all']);
    if (!status.ok) return null;
    const working = parseStatusV2(status.stdout).entries;
    const resolved = await resolveComparison(top, comparison, configuredBase, hasHead);
    if (resolved.issue !== null) return null;
    let listed = working;
    if (resolved.range !== null) {
      const names = await runGit(top, ['diff', ...resolved.range, '--name-status', '-M', '-z']);
      if (!names.ok) return null;
      listed = mergeRange(names.stdout, resolved.comparison.view === 'commit' ? [] : working);
    }
    // git reports a resolved top-level, so the root is compared by its real path. NFC: git composes names on macOS.
    const base = (await realpath(under)).normalize('NFC');
    const entries: ChangeMarksDto['entries'] = [];
    for (const { path: file, letter } of sortEntries(listed)) {
      const rel = relativeUnder(base, `${top}/${file}`.normalize('NFC'));
      if (rel !== null && rel !== '') entries.push({ path: rel, letter });
    }
    return { comparison: resolved.comparison, defaultBase: resolved.defaultBase, entries };
  } catch {
    return null;
  }
}

// The changed files of the comparison and the branch state. Git failures become a state, never a throw.
// `configuredBase`: the project's configured base branch, the first candidate for the default base (104).
export async function readChanges(cwd: string, comparison: ComparisonDto = UNCOMMITTED, configuredBase: string | null = null): Promise<ChangesSnapshotDto> {
  const root = await repoRoot(cwd);
  if (!root.ok) return { ...EMPTY_SNAPSHOT, state: root.state, message: root.message };
  const top = root.top;
  const hasHead = await hasCommits(top);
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
  const dir = gitDir.ok ? gitDir.stdout.trim() : '';
  let operation: ChangesSnapshotDto['operation'] = null;
  if (dir !== '') {
    if (await exists(path.join(dir, 'MERGE_HEAD'))) operation = 'merge';
    else if ((await exists(path.join(dir, 'rebase-merge'))) || (await exists(path.join(dir, 'rebase-apply')))) operation = 'rebase';
  }
  try {
    const resolved = await resolveComparison(top, comparison, configuredBase, hasHead);
    const needsUntracked = resolved.comparison.view !== 'commit' && resolved.issue === null;
    const working: ChangeEntryDto[] = [];
    for (const item of parsed.entries) {
      const line = item.untracked && needsUntracked ? await untrackedCount(path.join(top, item.path)) : counts.get(item.path);
      working.push({ ...item, added: line?.added ?? null, removed: line?.removed ?? null });
    }
    let entries = working;
    if (resolved.issue !== null) entries = [];
    else if (resolved.range !== null) entries = await listRange(top, resolved.range, resolved.comparison.view === 'commit' ? [] : working);
    return {
      state: 'ok',
      message: null,
      branch: parsed.branch,
      upstream: parsed.upstream,
      hasRemote: remotes.ok && remotes.stdout.trim() !== '',
      operation,
      top,
      entries: sortEntries(entries),
      uncommitted: parsed.entries.length,
      conflicted: parsed.entries.some((e) => e.conflicted),
      // `ahead` is null for an upstream whose ref is gone: it has none of the branch's commits.
      unpushed: hasHead && parsed.upstream !== null && (parsed.ahead === null || parsed.ahead > 0),
      hasCommits: hasHead,
      defaultBase: resolved.defaultBase,
      commitCount: await countCommits(top, resolved.base, hasHead),
      issue: resolved.issue,
      gone: resolved.gone,
    };
  } catch (err) {
    return { ...EMPTY_SNAPSHOT, state: 'error', message: err instanceof Error ? err.message : String(err) };
  }
}

// A repository-relative path that stays inside the root. Rejects absolute paths and `..` segments.
export function safeRelative(top: string, relPath: string): string | null {
  if (relPath === '' || path.isAbsolute(relPath) || relPath.split(/[\\/]/).includes('..')) return null;
  const absolute = path.resolve(top, relPath);
  return absolute.startsWith(top + path.sep) ? relPath : null;
}

// One file's diff in the comparison; by default against HEAD (staged and unstaged together). An untracked file is all
// added. Output over the limit, and binary files, are placeholders: their content is never sent.
export async function readDiff(
  cwd: string,
  relPath: string,
  origPath: string | null,
  untracked: boolean,
  comparison: ComparisonDto = UNCOMMITTED,
  configuredBase: string | null = null,
): Promise<ChangeDiffDto> {
  const root = await repoRoot(cwd);
  if (!root.ok) throw new Error(root.message ?? 'Not a git repository');
  const top = root.top;
  const safe = safeRelative(top, relPath);
  if (safe === null) throw new Error('Path is outside the repository');
  const absolute = path.join(top, safe);
  let range: readonly string[] = ['HEAD'];
  if (comparison.view !== 'uncommitted') {
    const resolved = await resolveComparison(top, comparison, configuredBase, await hasCommits(top));
    if (resolved.gone !== null || resolved.range === null) throw new Error('This comparison is not available');
    range = resolved.range;
  }
  const inCommit = comparison.view === 'commit';
  if (untracked && !inCommit) {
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
  const res = await runGit(top, ['diff', ...range, '--no-color', '--no-ext-diff', '-M', '-U3', ...pathspecs], {
    maxBytes: DIFF_BYTE_LIMIT,
  });
  if (!res.ok) {
    if (res.reason === 'too-large') {
      // In a commit the file on disk is another version: its size says nothing.
      const size = inCommit ? null : await stat(absolute).then((s) => s.size, () => null);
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
  if (snapshot.conflicted) return { ok: false, code: 'conflicts', message: 'Conflicted files need resolving first' };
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
  const pushed = await pushCurrent(cwd);
  return pushed.ok ? pushed : { ...pushed, committed: true };
}

// The number of files with uncommitted changes (113); null when the repository cannot be read. Changes nothing.
export async function countUncommitted(cwd: string): Promise<number | null> {
  const root = await repoRoot(cwd);
  if (!root.ok) return null;
  const status = await runGit(root.top, ['status', '--porcelain=v2', '-z', '--untracked-files=all']);
  return status.ok ? parseStatusV2(status.stdout).entries.length : null;
}
