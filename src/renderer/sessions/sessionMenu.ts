import type { SessionStatusDto } from '../../shared/api';
import type { MenuItem } from '../ui/Menu';
import { STRINGS } from '../projects/strings';
import { SEND_NOW_LABEL } from './orchestrationView';

export type SessionTileAction = 'open' | 'search' | 'shell' | 'rename' | 'end' | 'delete' | 'sendNow';

// Menu items (006 D4): Open, Search history, Rename; End session only for live sessions.
// Send now (016 D3) comes first, only while wake events are pending.
export function menuActionsFor(status: SessionStatusDto, pendingEvents = 0): SessionTileAction[] {
  const sendNow: SessionTileAction[] = pendingEvents > 0 ? ['sendNow'] : [];
  // Delete session (014) is last, after a separator in the menu; it is offered for every session.
  const actions: SessionTileAction[] =
    status === 'running'
      ? ['open', 'search', 'shell', 'rename', 'end', 'delete']
      : ['open', 'search', 'shell', 'rename', 'delete'];
  return [...sendNow, ...actions];
}

// The menu of the open session view (017): the session is open already, and a lost one has no history to search.
export function openViewActionsFor(status: SessionStatusDto, pendingEvents = 0): SessionTileAction[] {
  return menuActionsFor(status, pendingEvents).filter((a) => a !== 'open' && !(a === 'search' && status === 'lost'));
}

const LABEL: Record<SessionTileAction, string> = {
  open: 'Open',
  search: 'Search history',
  shell: STRINGS.shell.open,
  rename: 'Rename…',
  end: 'End session…',
  delete: 'Delete session…',
  sendNow: SEND_NOW_LABEL,
};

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
    disabled: action === 'shell' && shellDisabled,
    detail: action === 'shell' && shellDisabled ? STRINGS.shell.noDirectory : undefined,
    danger: action === 'delete',
    separatorBefore: action === 'delete',
    onSelect: () => run(action),
  }));
}
