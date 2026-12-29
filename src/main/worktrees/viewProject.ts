import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { parseWorktreePorcelain } from '../../shared/worktrees';
import { repoRoot, runGit } from '../changes/gitChanges';
import type { SehDirectoryErrorDto } from '../../shared/sehTasks';
import { directoryError, lacksGit, locatePlace, readRegistry, within, type SehEntry } from '../seh/sehRegistry';

// The seh project a request names (113). The window sends a name, never a directory: the directory comes from the
// registry, and the places of the view follow from where its own directory lies.

export const PROJECT_NOT_AVAILABLE = 'Project not available';

export interface ViewProject {
  sehDir: string;
  entry: SehEntry;
  // Why the project's directory cannot be used; null when it can. No git runs in one that cannot.
  problem: SehDirectoryErrorDto | null;
  // The project has no git repository (123): no git runs for it either.
  noRepo: boolean;
  // Whether the seh directory has a repository.
  rootRepo: boolean;
  // The project's directory from the seh directory.
  relative: string;
  // The view's own directory, resolved.
  own: string;
  // Where Changes starts: the worktree that holds `own`, else the project's directory.
  start: string;
  // Whether `own` lies in one of the project's worktrees.
  inWorktree: boolean;
  // The worktree or project directory that holds `own`; null when the project does not hold it (124).
  holds: string | null;
  // Whether Files shows `own`: it holds the project's directory or lies in it or in one of its worktrees.
  filesOwn: boolean;
}

const resolved = (p: string): Promise<string> => realpath(p).catch(() => p);

// The real paths git lists for the repository of `directory`; null when git cannot list them (no repository, git
// missing, the repository of a seh directory).
export async function listedRealPaths(directory: string): Promise<string[] | null> {
  const top = await repoRoot(directory);
  if (!top.ok) return null;
  const list = await runGit(top.top, ['worktree', 'list', '--porcelain']);
  if (!list.ok) return null;
  const paths: string[] = [];
  for (const record of parseWorktreePorcelain(list.stdout)) {
    try {
      paths.push(await realpath(record.path));
    } catch {
      // A listed path that is gone cannot be chosen: it is not added.
    }
  }
  return paths;
}

export interface KnownRegistry {
  sehDir: string;
  registry: Awaited<ReturnType<typeof readRegistry>>;
}

// Throws PROJECT_NOT_AVAILABLE unless `directory` belongs to a seh directory whose registry has `name`. `known`: the
// registry a caller that asks about every project has read already.
export async function viewProject(directory: string, name: string, known?: KnownRegistry): Promise<ViewProject> {
  const sehDir = known?.sehDir ?? (await locatePlace(directory)).sehDir;
  if (sehDir === null) throw new Error(PROJECT_NOT_AVAILABLE);
  const registry = known?.registry ?? (await readRegistry(sehDir));
  const entry = registry.entries.find((e) => e.name === name);
  if (entry === undefined) throw new Error(PROJECT_NOT_AVAILABLE);
  const problem = directoryError(sehDir, registry, entry);
  const noRepo = lacksGit(registry, entry);
  const own = await resolved(directory);
  const listed = problem === null && !noRepo ? ((await listedRealPaths(entry.dir)) ?? []) : [];
  let holding: string | null = null;
  for (const top of listed) {
    if (within(own, top) && (holding === null || top.length > holding.length)) holding = top;
  }
  return {
    sehDir,
    entry,
    problem,
    noRepo,
    rootRepo: registry.rootRepo,
    relative: path.relative(sehDir, entry.dir) || '.',
    own,
    start: holding ?? entry.dir,
    inWorktree: holding !== null,
    holds: holding ?? (within(own, entry.dir) ? entry.dir : null),
    filesOwn: holding !== null || within(entry.dir, own) || within(own, entry.dir),
  };
}
