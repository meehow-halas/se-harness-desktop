import type { SessionOutputStore } from './outputStore';
import type { Session } from './sessionStore';

// The soft-delete steps for one session (014), shared by session, workspace and project delete: store the scrollback,
// end a running process, remove the tmux session, mark it deleted. The order is the spec's.
export interface ArchiveFlowDeps {
  end(id: string): Promise<Session>;
  softDelete(id: string, at: string): boolean;
  output: Pick<SessionOutputStore, 'save'>;
  capture(tmuxName: string): Promise<string | null>;
  removeTmux(tmuxName: string): Promise<void>;
  // Ends the session's in-app shell (029). Optional: without it nothing is ended.
  endShell?(sessionId: string): Promise<void>;
}

export async function archiveSession(deps: ArchiveFlowDeps, session: Session, at: string): Promise<void> {
  await deps.endShell?.(session.id);
  const text = await deps.capture(session.tmuxName);
  if (text !== null) deps.output.save(session.id, text, at);
  if (session.status === 'running') await deps.end(session.id);
  await deps.removeTmux(session.tmuxName);
  deps.softDelete(session.id, at);
}
