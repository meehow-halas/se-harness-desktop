import { IPC, type ShellScopeDto } from '../../shared/api';
import { EMPTY_WORKTREES, type WorktreesSnapshotDto } from '../../shared/worktrees';
import type { IpcHandleTarget } from '../ipc';
import { parseShellScope } from '../shells/ipc';
import type { ShellScope } from '../shells/shellService';
import { readProjectWorktrees, readWorktrees } from './gitWorktrees';
import { viewProject } from './viewProject';

export interface WorktreesIpcDeps {
  // The scope's working directory (the same rule as Files and Changes). null: the scope has no directory.
  rootFor(scope: ShellScope): string | null;
}

// One read of the active worktrees per call (051 Q4: fetched on demand, nothing is watched). A scope without a directory
// is the no-repo state, not an error.
export function registerWorktreesIpc(ipc: IpcHandleTarget, deps: WorktreesIpcDeps): void {
  ipc.handle(IPC.worktreesList, (_e, scopeValue: unknown): Promise<WorktreesSnapshotDto> => {
    const scope: ShellScopeDto = parseShellScope(scopeValue);
    const root = deps.rootFor(scope);
    if (root === null) return Promise.resolve({ ...EMPTY_WORKTREES, state: 'no-repo' });
    if (scope.project !== undefined) return viewProject(root, scope.project).then(readProjectWorktrees);
    return readWorktrees(root);
  });
}
