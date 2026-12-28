import { useRef, type KeyboardEvent } from 'react';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Menu, useMenu } from './Menu';

// A main action with an attached chevron that opens its variants (100). Built from Button and Menu; no choice is kept.

export interface SplitButtonItem {
  key: string;
  label: string;
  danger?: boolean;
  separatorBefore?: boolean;
}

interface Props {
  label: string;
  // The main button shows this icon instead of the label, which is then its name and tooltip (122).
  icon?: IconName;
  className?: string;
  // The accessible name of the chevron and of its menu.
  moreLabel: string;
  items: readonly SplitButtonItem[];
  primary?: boolean;
  // Both halves look and answer as disabled but stay focusable; `describedBy` names the element that says why.
  softDisabled?: boolean;
  describedBy?: string;
  // `key` is null for the main button. `opener` is the half that was used and `group` the whole control, so a follow-up
  // menu can be anchored to the control and give focus back to the half.
  onChoose(key: string | null, opener: HTMLElement, group: HTMLElement): void;
}

export function SplitButton({ label, icon, className, moreLabel, items, primary = false, softDisabled = false, describedBy, onChoose }: Props) {
  const menu = useMenu();
  const group = useRef<HTMLSpanElement | null>(null);
  const main = useRef<HTMLButtonElement | null>(null);
  const chevron = useRef<HTMLButtonElement | null>(null);
  const variant = primary ? 'primary' : 'default';

  const choose = (key: string | null, opener: HTMLElement | null): void => {
    if (opener !== null && group.current !== null) onChoose(key, opener, group.current);
  };
  const toggle = (): void => {
    if (chevron.current !== null) menu.toggleFrom(chevron.current);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>): void => {
    if (e.key !== 'ArrowDown' || softDisabled || menu.isOpen) return;
    e.preventDefault();
    toggle();
  };

  return (
    <span ref={group} className={['split-button', className].filter(Boolean).join(' ')}>
      <Button ref={main} type="button" compact variant={variant} softDisabled={softDisabled} aria-describedby={describedBy} className="split-button__main" {...(icon === undefined ? {} : { 'aria-label': label, title: label })} onPress={() => choose(null, main.current)}>
        {icon === undefined ? label : <Icon name={icon} />}
      </Button>
      <Button
        ref={chevron}
        type="button"
        compact
        variant={variant}
        softDisabled={softDisabled}
        aria-label={moreLabel}
        aria-describedby={describedBy}
        aria-haspopup="menu"
        aria-expanded={menu.isOpen}
        className="split-button__more"
        onKeyDown={onKeyDown}
        onPress={toggle}
      >
        <Icon name="chevron-down" />
      </Button>
      <Menu menu={menu} label={moreLabel} items={items.map((item) => ({ ...item, onSelect: () => choose(item.key, chevron.current) }))} />
    </span>
  );
}
