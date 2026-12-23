import { baseInUse, UNCOMMITTED, type BranchListDto, type CommitDto, type CompareIssue, type ComparisonDto, type ComparisonGoneDto } from '../../shared/changes';
import { EMPTY_TREE, hasCommits, runGit } from './git';

// What the Changes pane compares with (104). A branch or commit from the renderer reaches a git command only after it was
// found in the repository's own lists. Nothing here fetches.

const REMOTE = 'refs/remotes/origin/';
const LOCAL = 'refs/heads/';
const FALLBACK_BASES = ['main', 'master'];
const COMMIT_ID = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;

export interface ResolvedComparison {
  // The comparison shown: the wanted one, or its replacement when `gone` is set.
  comparison: ComparisonDto;
  // The revisions for `git diff`; null for uncommitted changes and with an issue.
  range: string[] | null;
  defaultBase: string | null;
  // The base in use: the picked one, else the default.
  base: string | null;
  issue: CompareIssue | null;
  gone: ComparisonGoneDto | null;
}

// Every local and remote-tracking branch, and the branch origin/HEAD points to.
async function readRefs(top: string): Promise<{ refs: string[]; originHead: string | null }> {
  const res = await runGit(top, ['for-each-ref', '--format=%(refname) %(symref)', LOCAL, 'refs/remotes/']);
  if (!res.ok) throw new Error(res.stderr || 'git for-each-ref failed');
  const refs: string[] = [];
  let originHead: string | null = null;
  for (const line of res.stdout.split('\n')) {
    if (line === '') continue;
    // A ref name has no spaces.
    const [ref, target] = line.split(' ');
    if (!target) refs.push(ref);
    else if (ref === `${REMOTE}HEAD`) originHead = target;
  }
  return { refs, originHead };
}

// The first base that exists: the configured one, origin/HEAD's branch, main, master. origin's copy of a name comes
// before the local one, which is often behind.
function defaultBaseOf(refs: readonly string[], originHead: string | null, configured: string | null): string | null {
  const has = (ref: string): boolean => refs.includes(ref);
  const named = (name: string): string | null => {
    const found = [`${REMOTE}${name}`, `${LOCAL}${name}`, `refs/remotes/${name}`].find(has);
    return found ?? null;
  };
  const fromConfig = configured === null ? null : named(configured);
  if (fromConfig !== null) return fromConfig;
  if (originHead !== null && has(originHead)) return originHead;
  for (const name of FALLBACK_BASES) {
    const found = named(name);
    if (found !== null) return found;
  }
  return null;
}

// Whether a commit is one the Commits list holds: in HEAD and not in the base.
async function isListedCommit(top: string, id: string, base: string | null): Promise<boolean> {
  if (base === null || !COMMIT_ID.test(id)) return false;
  if (!(await isAncestor(top, id, 'HEAD'))) return false;
  return !(await isAncestor(top, id, base));
}

async function isAncestor(top: string, id: string, of: string): Promise<boolean> {
  const res = await runGit(top, ['merge-base', '--is-ancestor', id, of]);
  if (res.ok) return true;
  // Exit 1 (no) has no message; an id the repository does not have is also a no. A call that did not finish is not an answer.
  if (res.reason !== 'failed') throw new Error(`git merge-base: ${res.reason}`);
  return false;
}

export async function resolveComparison(top: string, wanted: ComparisonDto, configured: string | null, hasHead: boolean): Promise<ResolvedComparison> {
  const { refs, originHead } = await readRefs(top);
  const defaultBase = defaultBaseOf(refs, originHead, configured);
  const plain = { range: null, defaultBase, issue: null, gone: null };
  if (wanted.base !== null && !refs.includes(wanted.base)) {
    return { ...plain, comparison: UNCOMMITTED, base: defaultBase, gone: { kind: 'branch', name: wanted.base, next: UNCOMMITTED } };
  }
  const base = baseInUse(wanted, defaultBase);
  if (wanted.view === 'uncommitted') return { ...plain, comparison: wanted, base };
  if (wanted.view === 'commit') {
    const commit = wanted.commit;
    if (commit === null || !hasHead || !(await isListedCommit(top, commit.id, base))) {
      const next: ComparisonDto = { ...UNCOMMITTED, base: wanted.base };
      return { ...plain, comparison: next, base, gone: { kind: 'commit', name: commit?.short ?? '', next } };
    }
    // The commit and its parents; the first commit has none.
    const line = await runGit(top, ['rev-list', '--parents', '-n', '1', commit.id]);
    if (!line.ok) throw new Error(line.stderr || 'git rev-list failed');
    const parent = line.stdout.trim().split(' ')[1] ?? EMPTY_TREE;
    return { ...plain, comparison: wanted, base, range: [parent, commit.id] };
  }
  if (!hasHead) return { ...plain, comparison: wanted, base, issue: 'no-commits' };
  if (base === null) return { ...plain, comparison: wanted, base, issue: 'no-base' };
  const fork = await runGit(top, ['merge-base', 'HEAD', base]);
  if (!fork.ok) {
    // No common ancestor: exit 1 without a message.
    if (fork.reason === 'failed' && !/^(fatal|error):/m.test(fork.stderr)) return { ...plain, comparison: wanted, base, issue: 'no-history' };
    throw new Error(fork.stderr || 'git merge-base failed');
  }
  return { ...plain, comparison: wanted, base, range: [fork.stdout.trim()] };
}

// The number of commits in HEAD that the base lacks; null without a base or when git cannot tell.
export async function countCommits(top: string, base: string | null, hasHead: boolean): Promise<number | null> {
  if (!hasHead || base === null) return null;
  const res = await runGit(top, ['rev-list', '--count', 'HEAD', '--not', base]);
  return res.ok ? Number(res.stdout.trim()) : null;
}

// The branches to pick a base from, the default base first.
export async function listBranches(top: string, configured: string | null): Promise<BranchListDto> {
  const { refs, originHead } = await readRefs(top);
  const defaultBase = defaultBaseOf(refs, originHead, configured);
  return { branches: defaultBase === null ? refs : [defaultBase, ...refs.filter((ref) => ref !== defaultBase)], defaultBase };
}

// Room for the whole list on a branch far from its base: about 100 bytes a commit.
const COMMITS_MAX_BYTES = 128 * 1024 * 1024;

// The commits in HEAD that the base lacks, newest first: all of them, the same ones countCommits counts.
export async function listCommits(top: string, wantedBase: string | null, configured: string | null): Promise<CommitDto[]> {
  const { refs, originHead } = await readRefs(top);
  if (wantedBase !== null && !refs.includes(wantedBase)) throw new Error('This base is not available');
  const base = wantedBase ?? defaultBaseOf(refs, originHead, configured);
  if (base === null || !(await hasCommits(top))) return [];
  const res = await runGit(top, ['log', '-z', '--format=%H %h %s', 'HEAD', '--not', base], { maxBytes: COMMITS_MAX_BYTES });
  if (!res.ok) throw new Error(res.stderr || 'git log failed');
  return res.stdout
    .split('\0')
    .filter((record) => record !== '')
    .map((record) => {
      const [id, short] = record.split(' ', 2);
      return { id, short, subject: record.slice(id.length + short.length + 2) };
    });
}
