import { IPC, type ShellScopeDto } from '../../shared/api';
import type { ArtifactContextState, ArtifactExportResult, ArtifactNodeDto, ArtifactReadDto, ArtifactScopeName, ArtifactTreeDto } from '../../shared/artifacts';
import type { IpcHandleTarget } from '../ipc';
import type { HarnessProfile } from '../harness/profiles';
import { ORCHESTRATOR_HARNESSES } from '../orchestration/commands';
import { parseShellScope } from '../shells/ipc';
import type { Session } from '../sessions/sessionStore';
import type { View } from './scope';
import type { ArtifactStore, NodeInfo } from './store';
import { contextState, type SnapshotStore } from './contextTracker';
import { oneAtATime, parseOwner, parseRefs, planOfSelection, saveExport, zipNameOf, type ExportDeps } from './export';

// The Artifacts pane's read side and the context toggle (075). The pane is read-only: the only write is the flag.
export interface ArtifactsIpcDeps {
  store: ArtifactStore;
  sessions: { get(id: string): Session | null };
  profiles: { get(id: string): HarnessProfile | null };
  workspaces: { get(id: string): { id: string; projectId: string; name: string; deletedAt: string | null } | null };
  projects: { get(id: string): { id: string; name: string } | null };
  // The start snapshots of the agent context (076).
  snapshots: SnapshotStore;
  // 078: the native save dialog and the file write.
  exporter: ExportDeps;
}

export function registerArtifactsIpc(ipc: IpcHandleTarget, deps: ArtifactsIpcDeps): void {
  const viewOf = (scope: ShellScopeDto): { view: View; supported: boolean } => {
    if (scope.kind === 'project') return { view: { projectId: scope.id, workspaceId: null, sessionId: null }, supported: true };
    if (scope.kind === 'workspace') {
      const ws = deps.workspaces.get(scope.id);
      if (!ws || ws.deletedAt !== null) throw new Error('This workspace no longer exists.');
      return { view: { projectId: ws.projectId, workspaceId: ws.id, sessionId: null }, supported: true };
    }
    const session = deps.sessions.get(scope.id);
    if (!session || session.deletedAt !== null) throw new Error('This session no longer exists.');
    const ws = deps.workspaces.get(session.workspaceId);
    if (!ws || ws.deletedAt !== null) throw new Error('This session has no workspace.');
    const profile = deps.profiles.get(session.harnessProfileId);
    const supported = profile !== null && ORCHESTRATOR_HARNESSES.has(profile.builtIn ?? '');
    return { view: { projectId: ws.projectId, workspaceId: ws.id, sessionId: session.id }, supported };
  };

  const ownerName = (scope: string, view: View): string => {
    if (scope === 'project') return deps.projects.get(view.projectId)?.name ?? '';
    const match = /^(workspace|session)\((.+)\)$/.exec(scope);
    if (!match) return '';
    const id = match[2] as string;
    if (match[1] === 'workspace') return deps.workspaces.get(id)?.name ?? '';
    return deps.sessions.get(id)?.name ?? '';
  };

  const toDto = (info: NodeInfo, view: View): ArtifactNodeDto => ({
    ref: info.ref,
    kind: info.kind,
    scope: (info.scope.startsWith('workspace') ? 'workspace' : info.scope.startsWith('session') ? 'session' : 'project') as ArtifactScopeName,
    owner: ownerName(info.scope, view),
    context: info.context,
    version: info.version,
  });

  const refOf = (value: unknown): string => {
    if (typeof value !== 'string' || value === '') throw new Error('A reference is required');
    return value;
  };

  ipc.handle(IPC.artifactsTree, (_e, scopeValue: unknown): ArtifactTreeDto => {
    const { view, supported } = viewOf(parseShellScope(scopeValue));
    return { nodes: deps.store.list(view).map((n) => toDto(n, view)), supported };
  });
  ipc.handle(IPC.artifactsRead, (_e, scopeValue: unknown, refValue: unknown): ArtifactReadDto => {
    const { view } = viewOf(parseShellScope(scopeValue));
    const read = deps.store.read(view, refOf(refValue));
    return { content: read.content, version: read.version };
  });
  ipc.handle(IPC.artifactsSetContext, (_e, scopeValue: unknown, refValue: unknown, on: unknown, version: unknown): ArtifactNodeDto => {
    const { view } = viewOf(parseShellScope(scopeValue));
    if (typeof on !== 'boolean') throw new Error('on or off is required');
    return toDto(deps.store.setContext(view, refOf(refValue), on, version), view);
  });
  // 078: user-only export. One export at a time app-wide.
  const exclusive = oneAtATime((run: () => Promise<ArtifactExportResult>) => run());
  ipc.handle(IPC.artifactsExport, (_e, scopeValue: unknown, refsValue: unknown): Promise<ArtifactExportResult> =>
    exclusive(async () => {
      const scope = parseShellScope(scopeValue);
      const { view } = viewOf(scope);
      const refs = parseRefs(refsValue);
      const files = deps.store.exportView(view, refs);
      if (files.length === 0) return { status: 'empty' };
      const name = scope.kind === 'project' ? deps.projects.get(scope.id)?.name : scope.kind === 'workspace' ? deps.workspaces.get(scope.id)?.name : deps.sessions.get(scope.id)?.name;
      return saveExport(deps.exporter, planOfSelection(files, refs, name ?? ''));
    }),
  );
  ipc.handle(IPC.artifactsExportOwner, (_e, ownerValue: unknown): Promise<ArtifactExportResult> =>
    exclusive(async () => {
      const { name, files } = deps.store.exportOwner(parseOwner(ownerValue));
      if (files.length === 0) return { status: 'empty' };
      return saveExport(deps.exporter, { kind: 'zip', name: zipNameOf(name), files });
    }),
  );
  ipc.handle(IPC.artifactsExportCounts, (_e, ownersValue: unknown): number[] => {
    if (!Array.isArray(ownersValue)) throw new Error('Owners are required');
    return ownersValue.map((o) => deps.store.exportOwner(parseOwner(o)).files.length);
  });
  // 076: only a running Claude Code or omp session that got a start snapshot is compared; anything else has no notice.
  ipc.handle(IPC.artifactsContextState, (_e, sessionId: unknown): ArtifactContextState => {
    if (typeof sessionId !== 'string') return 'none';
    const session = deps.sessions.get(sessionId);
    if (!session || session.deletedAt !== null || session.status !== 'running') return 'none';
    try {
      const { view, supported } = viewOf({ kind: 'session', id: sessionId });
      if (!supported) return 'none';
      return contextState(sessionId, view, { store: deps.store, snapshots: deps.snapshots });
    } catch {
      return 'error';
    }
  });
}
