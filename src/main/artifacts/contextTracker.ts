import { buildAgentContext, startPrompt } from './agentContext';
import type { View } from './scope';
import type { ArtifactStore } from './store';

// What each Claude Code and omp session was told at start (076): only a digest of the injected context is kept, so the
// Artifacts tab can say whether the active set or its content differs now. Nothing is injected after the start.
export interface SnapshotStore {
  get(key: string): unknown;
  set(key: string, value: unknown): void;
  delete(key: string): void;
}

export interface ContextLaunch {
  sessionId?: string;
  workspaceId?: string;
}

export const snapshotKey = (sessionId: string): string => `artifacts.context.${sessionId}`;

export function startContextArgs(
  builtIn: string | null,
  launch: ContextLaunch,
  deps: { store: ArtifactStore; snapshots: SnapshotStore; projectOfWorkspace(workspaceId: string): string | null },
): string[] {
  // Cursor Agent and custom profiles: argv unchanged.
  if (builtIn !== 'claude-code' && builtIn !== 'omp') return [];
  if (launch.sessionId === undefined || launch.workspaceId === undefined) return [];
  try {
    const projectId = deps.projectOfWorkspace(launch.workspaceId);
    if (projectId === null) {
      deps.snapshots.delete(snapshotKey(launch.sessionId));
      return [];
    }
    const ctx = buildAgentContext(deps.store.activeContext({ projectId, workspaceId: launch.workspaceId, sessionId: launch.sessionId }));
    deps.snapshots.set(snapshotKey(launch.sessionId), ctx.digest);
    return ['--append-system-prompt', startPrompt(ctx)];
  } catch (err) {
    // Injection must not block work: the session starts without it and has no start snapshot to compare with.
    deps.snapshots.delete(snapshotKey(launch.sessionId));
    console.warn(`Could not read the artifact context for ${launch.sessionId}:`, err);
    return [];
  }
}

export type ContextState = 'none' | 'same' | 'changed';

// Compares the current active set of the session's view with its start snapshot. Throws when it cannot be read.
export function contextState(sessionId: string, view: View, deps: { store: ArtifactStore; snapshots: SnapshotStore }): ContextState {
  const snapshot = deps.snapshots.get(snapshotKey(sessionId));
  if (typeof snapshot !== 'string') return 'none';
  return buildAgentContext(deps.store.activeContext(view)).digest === snapshot ? 'same' : 'changed';
}

// The session's snapshot still equals what its view has now (false without a snapshot).
export function matchesSnapshot(sessionId: string, view: View, deps: { store: ArtifactStore; snapshots: SnapshotStore }): boolean {
  const snapshot = deps.snapshots.get(snapshotKey(sessionId));
  return typeof snapshot === 'string' && buildAgentContext(deps.store.activeContext(view)).digest === snapshot;
}

// A change the session's own agent made through `sehd artifact` is known to it: the snapshot moves to the new state,
// but only when the session was up to date before the change, so an outside change still waiting stays reported.
// Other sessions keep their snapshots, so a change that alters what they were told still shows there.
export function adoptOwnChange(sessionId: string, view: View, deps: { store: ArtifactStore; snapshots: SnapshotStore }): void {
  deps.snapshots.set(snapshotKey(sessionId), buildAgentContext(deps.store.activeContext(view)).digest);
}

export function forgetContextSnapshot(snapshots: SnapshotStore, sessionId: string): void {
  snapshots.delete(snapshotKey(sessionId));
}
