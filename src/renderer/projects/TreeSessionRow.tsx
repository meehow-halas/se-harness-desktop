import { SessionStatusBadge } from '../status/StatusBadge';
import type { SessionStatusView } from '../status/sessionStatus';
import { Icon } from '../ui/Icon';
import { Menu, useMenu, type MenuItem } from '../ui/Menu';
import { isMenuKey } from '../ui/menuKeys';
import { passArrowsOn } from '../ui/passArrowsOn';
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
  // The session action menu (sessionMenu.ts, open-view set: no Open). Built by the caller from the shared model.
  menuItems: readonly MenuItem[];
  onFocus(): void;
  onActivate(): void;
}

// A session row under its workspace in the tree (035): name, labelled status, unread mark, and the session action menu
// (043): the "..." button in the reserved menu slot, right-click, and the ContextMenu key or Shift+F10 on the row.
export function TreeSessionRow(props: TreeSessionRowProps) {
  const nodeKey = `s:${props.sessionId}`;
  const itemId = `tree-${nodeKey}`;
  const menu = useMenu();
  const description = props.unread ? `${props.view.label}, ${STRINGS.sessionRows.unread}` : props.view.label;
  const row = (): HTMLElement | null => document.getElementById(itemId);
  return (
    <div
      className={['tree-node', 'session-node', props.selected ? 'selected' : null, menu.isOpen ? 'menu-open' : null].filter(Boolean).join(' ')}
      onContextMenu={(e) => {
        e.preventDefault();
        menu.openAtPoint(e.clientX, e.clientY, row());
      }}
    >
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
        onKeyDown={(e) => {
          passArrowsOn(e);
          if (!isMenuKey(e)) return;
          e.preventDefault();
          e.stopPropagation();
          menu.openAtElement(e.currentTarget);
        }}
      >
        <span className="tree-name" title={props.name}>
          {props.name}
        </span>
      </Button>
      {/* The count-chip slot of a workspace row, empty here: the status below lines up with the workspace status. */}
      <span className="chip tree-count-chip" aria-hidden="true" />
      {/* Same status slot as a workspace row (tree-status__visual): icon, unread dot in the same place. The label is
          visually hidden here; it stays the accessible name of the badge and the row description. */}
      <span className="tree-status__visual">
        {props.unread ? <span className="unread-dot" aria-hidden="true" /> : null}
        <SessionStatusBadge view={props.view} narrow />
      </span>
      {/* Same reserved column as a workspace row's "..." button (043): hidden until hover, focus or selection. */}
      <Button
        type="button"
        className="icon-button compact node-menu"
        excludeFromTabOrder
        aria-label={STRINGS.sessionRows.actions}
        title={STRINGS.sessionRows.actions}
        aria-haspopup="menu"
        aria-expanded={menu.isOpen}
        onPress={(e) => menu.toggleFrom(e.target as HTMLElement)}
      >
        <Icon name="more" />
      </Button>
      <Menu menu={menu} label={`${STRINGS.sessionRows.actions}: ${props.name}`} items={props.menuItems} />
      <span id={props.describedBy} className="visually-hidden">
        {description}
      </span>
    </div>
  );
}
