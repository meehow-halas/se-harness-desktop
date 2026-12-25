import { IPC, type ShellScopeDto } from '../../shared/api';
import {
  EMPTY_SNAPSHOT,
  parseComparison,
  UNCOMMITTED,
  type BranchListDto,
  type ChangeActionResultDto,
  type ChangeDiffDto,
  type ChangeMarksDto,
  type ChangesSnapshotDto,
  type CommitDto,
  type ComparisonDto,
} from '../../shared/changes';
import type { IpcHandleTarget } from '../ipc';
import { readBaseBranch } from '../seh/sehProject';
import { parseShellScope } from '../shells/ipc';
import type { ShellScope } from '../shells/shellService';
import { resolveViewRoot } from '../worktrees/viewRoot';
import { listBranches, listCommits } from './comparison';
import { commitAll, commitAndPush, pushCurrent, readChangeMarks, readChanges, readDiff, repoRoot } from './gitChanges';

export interface ChangesIpcDeps {
  // The scope's working directory (the same rule as Files). null: the scope has no directory.
  rootFor(scope: ShellScope): string | null;
}

const MAX_MESSAGE_CHARS = 10_000;

// Git calls for one folder run one after another (no overlapping index or ref writes, 050 R refresh rule).
const queues = new Map<string, Promise<unknown>>();
function serial<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = queues.get(key) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  const tail = next.catch(() => undefined);
  queues.set(key, tail);
  void tail.then(() => {
    if (queues.get(key) === tail) queues.delete(key);
  });
  return next;
}

function parseMessage(value: unknown): string {
  if (typeof value !== 'string') throw new Error('A commit message is required');
  if (value.length > MAX_MESSAGE_CHARS) throw new Error('The commit message is too long');
  return value;
}

function parseRel(value: unknown, name: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw new Error(`${name} must be a string`);
  return value;
}

// Only the shape is checked here: whether the branch or commit exists is checked against the repository's own lists.
function parseWanted(value: unknown): ComparisonDto {
  if (value === null || value === undefined) return UNCOMMITTED;
  const comparison = parseComparison(value);
  if (comparison === null) throw new Error('Invalid comparison');
  return comparison;
}

async function requireRepo(root: string): Promise<string> {
  const repo = await repoRoot(root);
  if (!repo.ok) throw new Error(repo.message ?? 'This folder is not in a git repository');
  return repo.top;
}

export function registerChangesIpc(ipc: IpcHandleTarget, deps: ChangesIpcDeps): void {
  // The view root (061): the scope's root, or the validated worktree given as the optional last argument. The git queue
  // key includes the root, so a read in one worktree is not queued behind a commit in another.
  const viewOf = async (scopeValue: unknown, worktreeValue: unknown): Promise<{ key: string; root: string | null }> => {
    const scope: ShellScopeDto = parseShellScope(scopeValue);
    const defaultRoot = deps.rootFor(scope);
    if (defaultRoot === null) {
      if (worktreeValue !== null && worktreeValue !== undefined) throw new Error('Worktree not available');
      return { key: `${scope.kind}:${scope.id}`, root: null };
    }
    const view = await resolveViewRoot(defaultRoot, worktreeValue);
    return { key: `${scope.kind}:${scope.id}${view.keySuffix}`, root: view.root };
  };
  ipc.handle(IPC.changesStatus, async (_e, scopeValue: unknown, worktreeValue?: unknown, comparisonValue?: unknown): Promise<ChangesSnapshotDto> => {
    const wanted = parseWanted(comparisonValue);
    const { key, root } = await viewOf(scopeValue, worktreeValue);
    if (root === null) return { ...EMPTY_SNAPSHOT, state: 'no-repo' };
    return serial(key, async () => readChanges(root, wanted, await readBaseBranch(root)));
  });
  // The marks of the Files tree (106); queued with the other reads, so none runs beside a commit from the app.
  ipc.handle(IPC.changesMarks, async (_e, scopeValue: unknown, worktreeValue?: unknown, comparisonValue?: unknown): Promise<ChangeMarksDto | null> => {
    const wanted = parseWanted(comparisonValue);
    const { key, root } = await viewOf(scopeValue, worktreeValue);
    if (root === null) return null;
    return serial(key, async () => readChangeMarks(root, wanted, await readBaseBranch(root)));
  });
  ipc.handle(IPC.changesDiff, async (_e, scopeValue: unknown, relValue: unknown, origValue: unknown, untrackedValue: unknown, worktreeValue?: unknown, comparisonValue?: unknown): Promise<ChangeDiffDto> => {
    const wanted = parseWanted(comparisonValue);
    const { key, root } = await viewOf(scopeValue, worktreeValue);
    const relPath = parseRel(relValue, 'path');
    if (relPath === null) throw new Error('A path is required');
    if (root === null) throw new Error('This scope has no directory');
    const origPath = parseRel(origValue, 'origPath');
    const untracked = untrackedValue === true;
    return serial(key, async () => readDiff(root, relPath, origPath, untracked, wanted, await readBaseBranch(root)));
  });
  ipc.handle(IPC.changesBranches, async (_e, scopeValue: unknown, worktreeValue?: unknown): Promise<BranchListDto> => {
    const { key, root } = await viewOf(scopeValue, worktreeValue);
    if (root === null) throw new Error('This scope has no directory');
    return serial(key, async () => listBranches(await requireRepo(root), await readBaseBranch(root)));
  });
  ipc.handle(IPC.changesCommits, async (_e, scopeValue: unknown, baseValue: unknown, worktreeValue?: unknown): Promise<CommitDto[]> => {
    const { key, root } = await viewOf(scopeValue, worktreeValue);
    const base = parseRel(baseValue, 'base');
    if (root === null) throw new Error('This scope has no directory');
    return serial(key, async () => listCommits(await requireRepo(root), base, await readBaseBranch(root)));
  });
  ipc.handle(IPC.changesCommit, async (_e, scopeValue: unknown, messageValue: unknown, worktreeValue?: unknown): Promise<ChangeActionResultDto> => {
    const { key, root } = await viewOf(scopeValue, worktreeValue);
    const message = parseMessage(messageValue);
    if (root === null) return { ok: false, code: 'no-repo', message: 'This scope has no directory' };
    return serial(key, () => commitAll(root, message));
  });
  ipc.handle(IPC.changesPush, async (_e, scopeValue: unknown, worktreeValue?: unknown): Promise<ChangeActionResultDto> => {
    const { key, root } = await viewOf(scopeValue, worktreeValue);
    if (root === null) return { ok: false, code: 'no-repo', message: 'This scope has no directory' };
    return serial(key, () => pushCurrent(root));
  });
  ipc.handle(IPC.changesCommitPush, async (_e, scopeValue: unknown, messageValue: unknown, worktreeValue?: unknown): Promise<ChangeActionResultDto> => {
    const { key, root } = await viewOf(scopeValue, worktreeValue);
    const message = parseMessage(messageValue);
    if (root === null) return { ok: false, code: 'no-repo', message: 'This scope has no directory' };
    return serial(key, () => commitAndPush(root, message));
  });
}
