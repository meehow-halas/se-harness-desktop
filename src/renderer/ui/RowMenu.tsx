import { Icon } from './Icon';
import { Menu, useMenu, type MenuItem } from './Menu';

// A "..." button with its menu (017), for rows and pages whose actions are not shown.
export function RowMenu({ label, items }: { label: string; items: readonly MenuItem[] }) {
  const menu = useMenu();
  return (
    <>
      <button
        type="button"
        className="icon-button compact row-menu"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={menu.isOpen}
        onClick={(e) => menu.toggleFrom(e.currentTarget)}
      >
        <Icon name="more" />
      </button>
      <Menu menu={menu} label={label} items={items} />
    </>
  );
}
