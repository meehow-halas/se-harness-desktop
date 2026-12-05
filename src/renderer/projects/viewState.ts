import { useEffect, type Dispatch, type SetStateAction } from 'react';
import type { WorkspaceDto } from '../../shared/api';

// The collapsed ids of a project as stored, minus the ids of workspaces that no longer exist (archived or deleted): the
// stored list then follows the live workspaces (020).
export function liveCollapsedIds(saved: readonly string[], list: readonly Pick<WorkspaceDto, 'id'>[]): string[] {
  const live = new Set(list.map((w) => w.id));
  return saved.filter((id) => live.has(id));
}

// A request to centre and focus a workspace frame (004). The canvas takes it once the frame is loaded. `keepOnOpen`
// names a session whose opening must not drop it: the frame is then centred behind that session's view (022).
export interface FocusRequest {
  id: string;
  nonce: number;
  keepOnOpen?: string;
}

// Opening a session unmounts the canvas. A focus request left from before then must not be replayed when the canvas
// mounts again (it would re-centre the frame and persist that view). A request made while a session is open is kept,
// and so is one made for the session being opened (`keepOnOpen`).
export function useClearFocusRequestOnOpen<T extends FocusRequest>(openSessionId: string | null, setFocusRequest: Dispatch<SetStateAction<T | null>>): void {
  useEffect(() => {
    if (openSessionId !== null) setFocusRequest((prev) => (prev !== null && prev.keepOnOpen === openSessionId ? prev : null));
  }, [openSessionId, setFocusRequest]);
}
