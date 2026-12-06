import type { ReactNode } from 'react';
import { Icon } from '../ui/Icon';
import { Menu, useMenu, type MenuItem } from '../ui/Menu';
import { isMenuKey } from '../ui/menuKeys';

export interface TreeRowProps {
  // "p:<id>" or "w:<id>".
  nodeKey: string;
  name: string;
  title: string;
  selected: boolean;
  // Projects only: whether the node is open.
  expanded?: boolean;
  tabbable: boolean;
  describedBy: string;
  // Live sessions of the node (025 B6): running plus needing input. Zero hides the chip; countText names what it counts.
  count?: number;
  countText?: string;
  menuItems: readonly MenuItem[];
  // Directory warning, status slot and cost slot, between the name and the "..." button.
  children: ReactNode;
  onFocus(): void;
  onActivate(): void;
}

// One row of the project tree (004, 017). Its menu opens from the "..." button (shown on hover, focus and selection; its
// space is always there), by right-click, and by the ContextMenu key or Shift+F10 on the row.
export function TreeRow(props: TreeRowProps) {
  const { nodeKey, name, expanded, selected, menuItems } = props;
  const menu = useMenu();
  const itemId = `tree-${nodeKey}`;
  const row = (): HTMLElement | null => document.getElementById(itemId);
  const label = `Actions for ${name}`;

  return (
    <div
      className={['tree-node', nodeKey.startsWith('w:') ? 'workspace-node' : null, selected ? 'selected' : null, menu.isOpen ? 'menu-open' : null]
        .filter(Boolean)
        .join(' ')}
      onContextMenu={(e) => {
        e.preventDefault();
        menu.openAtPoint(e.clientX, e.clientY, row());
      }}
    >
      <button
        id={itemId}
        type="button"
        role="treeitem"
        aria-expanded={expanded}
        aria-selected={selected}
        tabIndex={props.tabbable ? 0 : -1}
        className="tree-item"
        data-tree-id={nodeKey}
        aria-describedby={props.describedBy}
        onFocus={props.onFocus}
        onClick={props.onActivate}
        onKeyDown={(e) => {
          if (!isMenuKey(e)) return;
          e.preventDefault();
          e.stopPropagation();
          menu.openAtElement(e.currentTarget);
        }}
      >
        <span className="tree-item__chevron">{expanded === undefined ? null : <Icon name={expanded ? 'chevron-down' : 'chevron-right'} />}</span>
        <span className="tree-name" title={props.title}>
          {name}
        </span>
      </button>
      {/* The session count is a chip before the status icon. Every row reserves the slot, so the icons of workspace and
          project rows line up; the row description already names the count. */}
      <span className="tree-count-chip" aria-hidden="true" title={props.count ? props.countText : undefined}>
        {props.count ? props.count : null}
      </span>
      {props.children}
      <button
        type="button"
        className="icon-button compact node-menu"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={menu.isOpen}
        onClick={(e) => menu.toggleFrom(e.currentTarget)}
      >
        <Icon name="more" />
      </button>
      <Menu menu={menu} label={label} items={menuItems} />
    </div>
  );
}
