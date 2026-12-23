import type { SessionDto, SessionStatusDto } from '../../shared/api';
import type { MenuItem, MenuKey } from '../ui/Menu';
import { STRINGS } from '../projects/strings';
import { SEND_NOW_LABEL } from './orchestrationView';

export type SessionTileAction = 'open' | 'search' | 'shell' | 'rename' | 'end' | 'delete' | 'sendNow' | 'resume' | 'restart';

// Menu items (006 D4): Open, Search history, Rename; End session only for live sessions.
// Send now (016 D3) comes first, only while wake events are pending. Resume (036) only for an ended-by-user session
// that can resume; lost and exited sessions resume on open and have no item. Restart harness (087) comes directly
// before End session, for a running session that main says is restartable.
export function menuActionsFor(status: SessionStatusDto, pendingEvents = 0, resumable = false, restartable = false): SessionTileAction[] {
  const sendNow: SessionTileAction[] = pendingEvents > 0 ? ['sendNow'] : [];
  const resume: SessionTileAction[] = status === 'killed' && resumable ? ['resume'] : [];
  const restart: SessionTileAction[] = restartable ? ['restart'] : [];
  // Archive session (014, renamed 048) is last, after a separator in the menu; it is offered for every session.
  const actions: SessionTileAction[] =
    status === 'running'
      ? ['open', 'search', 'shell', 'rename', ...restart, 'end', 'delete']
      : ['open', 'search', 'shell', 'rename', ...resume, 'delete'];
  return [...sendNow, ...actions];
}

// The menu of the open session view (017): the session is open already, and a lost one has no history to search.
export function openViewActionsFor(status: SessionStatusDto, pendingEvents = 0, resumable = false, restartable = false): SessionTileAction[] {
  return menuActionsFor(status, pendingEvents, resumable, restartable).filter((a) => a !== 'open' && !(a === 'search' && status === 'lost'));
}

// What a tree row's menu choice does (043): search and resume target the row's session; the open session changes only
// through Open-like actions. 'model' means the action runs through the open-session handler unchanged.
// The menu of a session row in the tree (043): the open-view set for that row's own session. Every choice calls `run`
// with that same session object, so the handler can never act on the open session by mistake.
export function rowMenuItems(
  session: SessionDto,
  run: (session: SessionDto, action: SessionTileAction) => void,
  chords: Partial<Record<SessionTileAction, string>> = {},
  shellDisabled = false,
): MenuItem[] {
  const actions = openViewActionsFor(session.status, session.orchestration?.pendingEvents ?? 0, session.resumable === true, session.restartable === true);
  return sessionMenuItems(actions, (action) => run(session, action), chords, shellDisabled);
}

export type SidebarActionPlan = 'historyOpen' | 'searchTarget' | 'resume' | 'shell' | 'model';

export function sidebarActionPlan(action: SessionTileAction, rowSessionId: string, openSessionId: string | null): SidebarActionPlan {
  if (action === 'search') return rowSessionId === openSessionId ? 'historyOpen' : 'searchTarget';
  if (action === 'resume') return 'resume';
  if (action === 'shell') return 'shell';
  return 'model';
}

const LABEL: Record<SessionTileAction, string> = {
  open: 'Open',
  search: 'Search history',
  shell: STRINGS.shell.open,
  rename: 'Rename…',
  restart: STRINGS.restart.menu,
  end: 'End session…',
  delete: 'Archive session…',
  sendNow: SEND_NOW_LABEL,
  resume: 'Resume',
};

// Single-key actions (097): only the frequent ones; an action not offered simply has no key.
const MENU_KEY: Partial<Record<SessionTileAction, MenuKey>> = { rename: 'R', search: 'F', shell: 'S', delete: 'A' };

// `chords`: the chord to show per action, only where it does the same thing here (018): the open view's Search history.
export function sessionMenuItems(
  actions: readonly SessionTileAction[],
  run: (action: SessionTileAction) => void,
  chords: Partial<Record<SessionTileAction, string>> = {},
  shellDisabled = false,
): MenuItem[] {
  return actions.map((action) => ({
    key: action,
    label: LABEL[action],
    shortcut: chords[action],
    menuKey: MENU_KEY[action],
    disabled: action === 'shell' && shellDisabled,
    hint: action === 'shell' && shellDisabled ? STRINGS.shell.noDirectory : undefined,
    // Archive is reversible (048): not destructive-styled; it stays last, after a separator.
    separatorBefore: action === 'delete',
    onSelect: () => run(action),
  }));
}
