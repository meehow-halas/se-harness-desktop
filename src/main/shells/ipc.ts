import { IPC, type ShellScopeDto, type ShellStartDto, type ShellStateDto } from '../../shared/api';
import { shellScopeKey } from '../../shared/shellScope';
import type { IpcHandleTarget } from '../ipc';
import type { AttachManager } from '../sessions/attach';
import { isSize } from '../sessions/ipc';
import type { ShellScope, ShellService } from './shellService';

export interface ShellIpcTarget extends IpcHandleTarget {
  on(channel: string, listener: (event: unknown, ...args: unknown[]) => void): void;
}

const KINDS = ['session', 'workspace', 'project'] as const;

// A renderer scope is checked here: only a known kind and a non-empty id reach the service.
export function parseShellScope(value: unknown): ShellScope {
  if (typeof value !== 'object' || value === null) throw new Error('A shell scope is required');
  const scope = value as Partial<Record<keyof ShellScopeDto, unknown>>;
  if (!KINDS.some((kind) => kind === scope.kind)) throw new Error('The shell scope kind is not known');
  if (typeof scope.id !== 'string' || scope.id === '') throw new Error('A shell scope id is required');
  const project = scope.project;
  if (project !== undefined && (typeof project !== 'string' || project === '')) throw new Error('The project must be a name');
  const base = { kind: scope.kind as ShellScope['kind'], id: scope.id, ...(project === undefined ? {} : { project }) };
  const worktree = scope.worktree;
  if (worktree === undefined || worktree === null) return base;
  if (typeof worktree !== 'string' || !worktree.startsWith('/')) throw new Error('The worktree must be an absolute path');
  return { ...base, worktree };
}

// The optional directory for a new shell (046): an absolute path, or nothing (the scope's own cwd).
export function parseShellDirectory(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || !value.startsWith('/')) throw new Error('The shell directory must be an absolute path');
  return value;
}

// The renderer's key for a shell: one per scope object. The attach manager uses the same key.
export function shellKey(scope: ShellScope): string {
  return shellScopeKey(scope);
}

// The shell service and the view's PTY (a second attach manager: a session view and its shell are open together).
export function registerShellIpc(ipc: ShellIpcTarget, shells: ShellService, attach: AttachManager): void {
  ipc.handle(IPC.shellsOpen, async (_e, scopeValue, cols, rows, directoryValue): Promise<ShellStartDto> => {
    const scope = parseShellScope(scopeValue);
    if (!isSize(cols) || !isSize(rows)) throw new Error('cols and rows must be whole numbers between 1 and 1000');
    const started = await shells.start(scope, parseShellDirectory(directoryValue));
    const target = await shells.attachCommand(scope);
    const key = shellKey(scope);
    attach.open(key, target, cols, rows);
    return { key, reused: started.reused, cwd: started.cwd };
  });

  ipc.handle(IPC.shellsState, async (_e, scopeValue): Promise<ShellStateDto | null> => {
    const scope = parseShellScope(scopeValue);
    return shells.state(scope);
  });

  // `on` listeners cannot reject: bad renderer input is dropped.
  ipc.on(IPC.shellsInput, (_e, key, data) => {
    if (typeof key !== 'string' || typeof data !== 'string') return;
    attach.input(key, data);
  });
  ipc.on(IPC.shellsResize, (_e, key, cols, rows) => {
    if (typeof key === 'string' && isSize(cols) && isSize(rows)) attach.resize(key, cols, rows);
  });

  ipc.handle(IPC.shellsClose, (_e, key) => {
    if (typeof key !== 'string') throw new Error('A shell key is required');
    // Hiding the view keeps the shell running: only the PTY client is detached.
    attach.close(key);
  });

  ipc.handle(IPC.shellsEnd, async (_e, scopeValue) => {
    const scope = parseShellScope(scopeValue);
    attach.close(shellKey(scope));
    await shells.end(scope);
  });
}
