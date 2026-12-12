import { IPC, type ShellScopeDto } from '../../shared/api';
import { EMPTY_SNAPSHOT, type ChangeActionResultDto, type ChangeDiffDto, type ChangesSnapshotDto } from '../../shared/changes';
import type { IpcHandleTarget } from '../ipc';
import { parseShellScope } from '../shells/ipc';
import type { ShellScope } from '../shells/shellService';
import { commitAll, commitAndPush, pushCurrent, readChanges, readDiff } from './gitChanges';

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

export function registerChangesIpc(ipc: IpcHandleTarget, deps: ChangesIpcDeps): void {
  const rootOf = (scopeValue: unknown): { key: string; root: string | null } => {
    const scope: ShellScopeDto = parseShellScope(scopeValue);
    return { key: `${scope.kind}:${scope.id}`, root: deps.rootFor(scope) };
  };
  ipc.handle(IPC.changesStatus, (_e, scopeValue: unknown): Promise<ChangesSnapshotDto> => {
    const { key, root } = rootOf(scopeValue);
    if (root === null) return Promise.resolve({ ...EMPTY_SNAPSHOT, state: 'no-repo' });
    return serial(key, () => readChanges(root));
  });
  ipc.handle(IPC.changesDiff, (_e, scopeValue: unknown, relValue: unknown, origValue: unknown, untrackedValue: unknown): Promise<ChangeDiffDto> => {
    const { key, root } = rootOf(scopeValue);
    const relPath = parseRel(relValue, 'path');
    if (relPath === null) throw new Error('A path is required');
    if (root === null) throw new Error('This scope has no directory');
    const origPath = parseRel(origValue, 'origPath');
    const untracked = untrackedValue === true;
    return serial(key, () => readDiff(root, relPath, origPath, untracked));
  });
  ipc.handle(IPC.changesCommit, (_e, scopeValue: unknown, messageValue: unknown): Promise<ChangeActionResultDto> => {
    const { key, root } = rootOf(scopeValue);
    const message = parseMessage(messageValue);
    if (root === null) return Promise.resolve({ ok: false, code: 'no-repo', message: 'This scope has no directory' });
    return serial(key, () => commitAll(root, message));
  });
  ipc.handle(IPC.changesPush, (_e, scopeValue: unknown): Promise<ChangeActionResultDto> => {
    const { key, root } = rootOf(scopeValue);
    if (root === null) return Promise.resolve({ ok: false, code: 'no-repo', message: 'This scope has no directory' });
    return serial(key, () => pushCurrent(root));
  });
  ipc.handle(IPC.changesCommitPush, (_e, scopeValue: unknown, messageValue: unknown): Promise<ChangeActionResultDto> => {
    const { key, root } = rootOf(scopeValue);
    const message = parseMessage(messageValue);
    if (root === null) return Promise.resolve({ ok: false, code: 'no-repo', message: 'This scope has no directory' });
    return serial(key, () => commitAndPush(root, message));
  });
}
