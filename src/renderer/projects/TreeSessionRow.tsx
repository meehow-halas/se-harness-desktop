import { SessionStatusBadge } from '../status/StatusBadge';
import type { SessionStatusView } from '../status/sessionStatus';
import { Button } from '../ui/Button';
import { STRINGS } from './strings';

export interface TreeSessionRowProps {
  sessionId: string;
  name: string;
  view: SessionStatusView;
  unread: boolean;
  // The open session's row (aria-selected).
  selected: boolean;
  // Id of the visually hidden description: the status label and the unread mark.
  describedBy: string;
  onFocus(): void;
  onActivate(): void;
}

// A session row under its workspace in the tree (035): name, labelled status, unread mark. No cost, count or menu.
export function TreeSessionRow(props: TreeSessionRowProps) {
  const nodeKey = `s:${props.sessionId}`;
  const itemId = `tree-${nodeKey}`;
  const description = props.unread ? `${props.view.label}, ${STRINGS.sessionRows.unread}` : props.view.label;
  return (
    <div className={['tree-node', 'session-node', props.selected ? 'selected' : null].filter(Boolean).join(' ')}>
      {/* Empty chevron slot (035 layout): the name starts in the workspace name column. */}
      <span className="tree-chevron-slot" aria-hidden="true" />
      <Button
        id={itemId}
        type="button"
        role="treeitem"
        aria-level={3}
        aria-selected={props.selected}
        className="tree-item"
        data-tree-id={nodeKey}
        aria-describedby={props.describedBy}
        onFocus={props.onFocus}
        onPress={props.onActivate}
      >
        <span className="tree-name" title={props.name}>
          {props.name}
        </span>
      </Button>
      {/* The count-chip slot of a workspace row, empty here: the status below lines up with the workspace status. */}
      <span className="tree-count-chip" aria-hidden="true" />
      {/* Same status slot as a workspace row (tree-status__visual): icon, unread dot in the same place. The label is
          visually hidden here; it stays the accessible name of the badge and the row description. */}
      <span className="tree-status__visual">
        {props.unread ? <span className="unread-dot" aria-hidden="true" /> : null}
        <SessionStatusBadge view={props.view} narrow />
      </span>
      {/* Reserved column of the "..." button, which a session row does not have: the status lines up with the workspace's. */}
      <span className="tree-menu-slot" aria-hidden="true" />
      <span id={props.describedBy} className="visually-hidden">
        {description}
      </span>
    </div>
  );
}
