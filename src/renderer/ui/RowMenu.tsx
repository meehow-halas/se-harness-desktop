import { Button } from './Button';
import { Icon } from './Icon';
import { Menu, useMenu, type MenuItem } from './Menu';

// A "..." button with its menu (017), for rows and pages whose actions are not shown.
export function RowMenu({ label, items }: { label: string; items: readonly MenuItem[] }) {
  const menu = useMenu();
  return (
    <>
      <Button
        iconOnly
        compact
        className="row-menu"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={menu.isOpen}
        onPressStart={(e) => menu.toggleFrom(e.target as HTMLElement)}
      >
        <Icon name="more" />
      </Button>
      <Menu menu={menu} label={label} items={items} />
    </>
  );
}
