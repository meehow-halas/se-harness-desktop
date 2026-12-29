import { IPC } from '../../shared/api';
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
import { readProjectConfig } from '../seh/sehComposed';
import { locatePlace, readRegistry } from '../seh/sehRegistry';
import { resolveView } from '../worktrees/viewRoot';
import { viewProject, type ViewProject } from '../worktrees/viewProject';
import { listBranches, listCommits } from './comparison';
import { commitAll, commitAndPush, countUncommitted, pushCurrent, readChangeMarks, readChanges, readDiff, repoRoot } from './gitChanges';

export interface ChangesIpcDeps {
  // The scope's working directory (the same rule as Files). null: the scope has no directory.
  rootFor(scope: ShellScope): string | null;
}

interface Target {
  key: string;
  root: string | null;
  project: ViewProject | null;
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
  // The view root (061, 113): the scope's root, the named seh project's starting place, or the validated worktree given
  // as the optional last argument. The git queue key includes the root, so a read in one repository or worktree is not
  // queued behind a commit in another.
  const viewOf = async (scopeValue: unknown, worktreeValue: unknown): Promise<Target> => {
    const scope = parseShellScope(scopeValue);
    const directory = deps.rootFor(scope);
    if (directory === null) {
      if (worktreeValue !== null && worktreeValue !== undefined) throw new Error('Worktree not available');
      return { key: `${scope.kind}:${scope.id}`, root: null, project: null };
    }
    const view = await resolveView(directory, scope.project, worktreeValue, 'repo');
    return { key: `${scope.kind}:${scope.id}${view.keySuffix}\u0000${view.root}`, root: view.root, project: view.project };
  };
  // The base of a named project is the one of its composed config, also in a worktree outside the seh directory.
  const baseOf = async (root: string, project: ViewProject | null): Promise<string | null> => {
    if (project === null) return readBaseBranch(root);
    try {
      return (await readProjectConfig(project.sehDir, project.entry, root)).config.baseBranch || null;
    } catch {
      return null;
    }
  };
  // A named project whose directory cannot be used: no git runs.
  // Also a project without git (123).
  const problemOf = (project: ViewProject | null): Pick<ChangesSnapshotDto, 'state' | 'message' | 'problem'> | null => {
    if (project === null) return null;
    const { problem, noRepo, relative, rootRepo } = project;
    if (problem !== null) return { state: problem.why === 'missing' ? 'project-missing' : 'project-not-repo', message: relative, problem };
    return noRepo ? { state: 'project-plain', message: rootRepo ? null : `${relative}/` } : null;
  };
  const requireUsable = (project: ViewProject | null): void => {
    if (problemOf(project) !== null) throw new Error('The project directory cannot be used');
  };
  // Commit and push: refused without a directory or with an unusable project, else queued with the reads.
  const act = ({ key, root, project }: Target, run: (root: string) => Promise<ChangeActionResultDto>): ChangeActionResultDto | Promise<ChangeActionResultDto> => {
    if (root === null) return { ok: false, code: 'no-repo', message: 'This scope has no directory' };
    const problem = problemOf(project);
    if (problem !== null) return { ok: false, code: 'no-repo', message: `The project directory cannot be used: ${project?.relative ?? ''}` };
    return serial(key, () => run(root));
  };
  ipc.handle(IPC.changesStatus, async (_e, scopeValue: unknown, worktreeValue?: unknown, comparisonValue?: unknown): Promise<ChangesSnapshotDto> => {
    const wanted = parseWanted(comparisonValue);
    const { key, root, project } = await viewOf(scopeValue, worktreeValue);
    if (root === null) return { ...EMPTY_SNAPSHOT, state: 'no-repo' };
    const problem = problemOf(project);
    if (problem !== null) return { ...EMPTY_SNAPSHOT, ...problem };
    return serial(key, async () => readChanges(root, wanted, await baseOf(root, project)));
  });
  // The marks of the Files tree (106); queued with the other reads, so none runs beside a commit from the app. For a
  // named project they are read in its repository and placed relative to the Files root (113).
  ipc.handle(IPC.changesMarks, async (_e, scopeValue: unknown, worktreeValue?: unknown, comparisonValue?: unknown): Promise<ChangeMarksDto | null> => {
    const wanted = parseWanted(comparisonValue);
    const { key, root, project } = await viewOf(scopeValue, worktreeValue);
    if (root === null || problemOf(project) !== null) return null;
    const chosen = worktreeValue !== null && worktreeValue !== undefined;
    const under = project === null || chosen ? root : project.filesOwn ? project.own : project.entry.dir;
    return serial(key, async () => readChangeMarks(root, wanted, await baseOf(root, project), under));
  });
  // The numbers of the project select (113): the starting place of each project, read side by side and not queued, so
  // they delay no list.
  ipc.handle(IPC.changesCounts, async (_e, scopeValue: unknown): Promise<Record<string, number | null>> => {
    const directory = deps.rootFor(parseShellScope(scopeValue));
    if (directory === null) return {};
    const { sehDir } = await locatePlace(directory);
    if (sehDir === null) return {};
    const registry = await readRegistry(sehDir);
    const counts = await Promise.all(
      registry.entries.map(async ({ name }): Promise<[string, number | null]> => {
        try {
          const view = await viewProject(directory, name, { sehDir, registry });
          return [name, view.problem === null && !view.noRepo ? await countUncommitted(view.start) : null];
        } catch {
          return [name, null];
        }
      }),
    );
    return Object.fromEntries(counts);
  });
  ipc.handle(IPC.changesDiff, async (_e, scopeValue: unknown, relValue: unknown, origValue: unknown, untrackedValue: unknown, worktreeValue?: unknown, comparisonValue?: unknown): Promise<ChangeDiffDto> => {
    const wanted = parseWanted(comparisonValue);
    const { key, root, project } = await viewOf(scopeValue, worktreeValue);
    const relPath = parseRel(relValue, 'path');
    if (relPath === null) throw new Error('A path is required');
    if (root === null) throw new Error('This scope has no directory');
    requireUsable(project);
    const origPath = parseRel(origValue, 'origPath');
    const untracked = untrackedValue === true;
    return serial(key, async () => readDiff(root, relPath, origPath, untracked, wanted, await baseOf(root, project)));
  });
  ipc.handle(IPC.changesBranches, async (_e, scopeValue: unknown, worktreeValue?: unknown): Promise<BranchListDto> => {
    const { key, root, project } = await viewOf(scopeValue, worktreeValue);
    if (root === null) throw new Error('This scope has no directory');
    requireUsable(project);
    return serial(key, async () => listBranches(await requireRepo(root), await baseOf(root, project)));
  });
  ipc.handle(IPC.changesCommits, async (_e, scopeValue: unknown, baseValue: unknown, worktreeValue?: unknown): Promise<CommitDto[]> => {
    const { key, root, project } = await viewOf(scopeValue, worktreeValue);
    const base = parseRel(baseValue, 'base');
    if (root === null) throw new Error('This scope has no directory');
    requireUsable(project);
    return serial(key, async () => listCommits(await requireRepo(root), base, await baseOf(root, project)));
  });
  ipc.handle(IPC.changesCommit, async (_e, scopeValue: unknown, messageValue: unknown, worktreeValue?: unknown): Promise<ChangeActionResultDto> => {
    const target = await viewOf(scopeValue, worktreeValue);
    const message = parseMessage(messageValue);
    return act(target, (root) => commitAll(root, message));
  });
  ipc.handle(IPC.changesPush, async (_e, scopeValue: unknown, worktreeValue?: unknown): Promise<ChangeActionResultDto> =>
    act(await viewOf(scopeValue, worktreeValue), pushCurrent),
  );
  ipc.handle(IPC.changesCommitPush, async (_e, scopeValue: unknown, messageValue: unknown, worktreeValue?: unknown): Promise<ChangeActionResultDto> => {
    const target = await viewOf(scopeValue, worktreeValue);
    const message = parseMessage(messageValue);
    return act(target, (root) => commitAndPush(root, message));
  });
}
