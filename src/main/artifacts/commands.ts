import type { HarnessProfile } from '../harness/profiles';
import type { Session } from '../sessions/sessionStore';
import { ORCHESTRATOR_HARNESSES, RefusedError } from '../orchestration/commands';
import { isRecord } from '../orchestration/json';
import { type Scope, type View, scopeOfWord } from './scope';
import type { ArtifactStore } from './store';
import { buildAgentContext } from './agentContext';

// The `sehd artifact` commands (074) behind the status socket. The caller is the session of the token; its view
// (project, workspace, session) decides what it sees. Content arrives base64-encoded (sehd reads it from stdin), so
// invalid UTF-8 survives the JSON line and is refused here.
export interface ArtifactPorts {
  sessions: { get(id: string): Session | null };
  profiles: { get(id: string): HarnessProfile | null };
  workspaces: { get(id: string): { id: string; projectId: string; deletedAt: string | null } | null };
  store: ArtifactStore;
}

export const ARTIFACT_COMMANDS: ReadonlySet<string> = new Set([
  'artifact.list',
  'artifact.find',
  'artifact.read',
  'artifact.create',
  'artifact.write',
  'artifact.move',
  'artifact.scope',
  'artifact.context',
  'artifact.delete',
]);

export class ArtifactCommands {
  constructor(private readonly ports: ArtifactPorts) {}

  handle(callerId: string, name: string, payload: unknown): unknown {
    const view = this.viewOf(callerId);
    const p = isRecord(payload) ? payload : {};
    const store = this.ports.store;
    switch (name) {
      case 'artifact.list':
        return store.list(view, optionalString(p, 'ref'));
      case 'artifact.find':
        return store.find(view, requiredString(p, 'text'));
      case 'artifact.read':
        return store.read(view, requiredString(p, 'ref'));
      case 'artifact.create': {
        const scopeText = optionalString(p, 'scope');
        const content = p.content_b64 === undefined ? undefined : decodeBase64(p.content_b64);
        return store.create(view, requiredString(p, 'ref'), {
          folder: p.folder === true,
          scope: scopeText === undefined ? undefined : parseScope(view, scopeText),
          content,
        });
      }
      case 'artifact.write':
        return store.write(view, requiredString(p, 'ref'), decodeBase64(p.content_b64), p.version);
      case 'artifact.move':
        return store.move(view, requiredString(p, 'ref'), requiredString(p, 'dest'), p.version);
      case 'artifact.scope':
        return store.setScope(view, requiredString(p, 'ref'), parseScope(view, requiredString(p, 'scope')), p.version, p.cascade === true);
      case 'artifact.context':
        // No reference: the current active set (076).
        if (p.ref === undefined && p.on === undefined) {
          const { included, overflow } = buildAgentContext(store.activeContext(view));
          return { included, overflow };
        }
        if (typeof p.on !== 'boolean') throw new RefusedError('context needs on or off');
        return store.setContext(view, requiredString(p, 'ref'), p.on, p.version);
      case 'artifact.delete':
        return store.delete(view, requiredString(p, 'ref'), p.recursive === true, p.version);
      default:
        throw new RefusedError(`unknown command ${name}`);
    }
  }

  // The calling session's view. Only Claude Code and omp sessions may use artifacts (074 Harnesses).
  private viewOf(callerId: string): View {
    const caller = this.ports.sessions.get(callerId);
    if (!caller || caller.deletedAt !== null) throw new RefusedError('the calling session does not exist');
    const profile = this.ports.profiles.get(caller.harnessProfileId);
    if (!profile) throw new RefusedError('the calling session has no harness profile');
    if (!ORCHESTRATOR_HARNESSES.has(profile.builtIn ?? '')) throw new RefusedError(`artifacts are not enabled for ${profile.name}`);
    const workspace = this.ports.workspaces.get(caller.workspaceId);
    if (!workspace || workspace.deletedAt !== null) throw new RefusedError('the calling session has no workspace');
    return { projectId: workspace.projectId, workspaceId: workspace.id, sessionId: caller.id };
  }
}

function requiredString(p: Record<string, unknown>, key: string): string {
  const value = p[key];
  if (typeof value !== 'string' || value === '') throw new RefusedError(`${key} is required`);
  return value;
}

function optionalString(p: Record<string, unknown>, key: string): string | undefined {
  const value = p[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw new RefusedError(`${key} must be a string`);
  return value;
}

// `project`, `workspace` or `session` (the caller's own), or the printed form `workspace(<id>)` / `session(<id>)`.
function parseScope(view: View, text: string): Scope {
  const plain = scopeOfWord(view, text);
  if (plain !== null) return plain;
  const match = /^(workspace|session)\((.+)\)$/.exec(text);
  const id = match?.[2];
  if (match && id !== undefined) return { kind: match[1] === 'workspace' ? 'workspace' : 'session', id };
  throw new RefusedError(`scope must be project, workspace or session (got ${text})`);
}

function decodeBase64(value: unknown): Buffer {
  if (typeof value !== 'string' || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) {
    throw new RefusedError('content must be sent as base64 on stdin');
  }
  return Buffer.from(value, 'base64');
}
