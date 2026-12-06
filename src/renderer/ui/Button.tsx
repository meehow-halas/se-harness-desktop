import type { AriaRole, FocusEvent, KeyboardEvent, Ref } from 'react';
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components';
import { Tooltip } from './Tooltip';

// The one button of the app (026 D4). Variants keep the 023 looks through the existing classes; state styling
// comes from React Aria's data-* attributes (data-hovered, data-pressed, data-focus-visible, data-disabled).
// An icon-only button must carry an accessible name (`aria-label`); the type makes it impossible to omit.
type Variant = 'default' | 'primary' | 'danger' | 'link';

interface BaseProps extends Omit<AriaButtonProps, 'className' | 'children' | 'onFocus' | 'onKeyDown' | 'role' | 'aria-expanded' | 'aria-selected'> {
  ref?: Ref<HTMLButtonElement>;
  // The control's tooltip text (shown on hover and keyboard focus).
  title?: string;
  // Tree and menu semantics that a button carries (the sidebar tree items are treeitems).
  role?: AriaRole;
  'aria-expanded'?: boolean;
  'aria-selected'?: boolean;
  onFocus?(e: FocusEvent<HTMLButtonElement>): void;
  onKeyDown?(e: KeyboardEvent<HTMLButtonElement>): void;
  [dataAttr: `data-${string}`]: string | undefined;
  variant?: Variant;
  compact?: boolean;
  className?: string;
  children?: AriaButtonProps['children'];
}

export type ButtonProps = BaseProps & ({ iconOnly?: false } | { iconOnly: true; 'aria-label': string; 'aria-labelledby'?: never });

const VARIANT_CLASS: Record<Variant, string | undefined> = {
  default: undefined,
  primary: 'primary',
  danger: 'danger',
  link: 'link-button',
};

export function Button({ ref, variant = 'default', compact = false, iconOnly = false, className, title, ...rest }: ButtonProps) {
  const classes = [iconOnly ? 'icon-button' : null, compact ? 'compact' : null, VARIANT_CLASS[variant] ?? null, className ?? null]
    .filter(Boolean)
    .join(' ');
  // The iconOnly/aria-label pairing is checked by the ButtonProps union above; the rest is the React Aria Button's own props.
  const button = <AriaButton {...(rest as AriaButtonProps)} ref={ref} className={classes || undefined} />;
  // A `title` is the control's tooltip (026 D10, requirement 14): React Aria Tooltip, on hover and keyboard focus.
  if (!title) return button;
  return <Tooltip text={title}>{button}</Tooltip>;
}
