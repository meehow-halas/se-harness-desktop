import { useEffect, useRef, type AriaRole, type FocusEvent, type KeyboardEvent, type Ref } from 'react';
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
  // React Aria drops aria-busy, so it is set on the element after render (see Button below).
  'aria-busy'?: boolean;
  onFocus?(e: FocusEvent<HTMLButtonElement>): void;
  onKeyDown?(e: KeyboardEvent<HTMLButtonElement>): void;
  [dataAttr: `data-${string}`]: string | undefined;
  variant?: Variant;
  compact?: boolean;
  // Looks and answers as disabled (aria-disabled) but stays focusable and does nothing; `aria-describedby` gives the reason.
  softDisabled?: boolean;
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

function assignRef(ref: Ref<HTMLButtonElement> | undefined, element: HTMLButtonElement | null): void {
  if (typeof ref === 'function') ref(element);
  else if (ref) ref.current = element;
}

function reflect(el: HTMLElement, name: string, value: unknown): void {
  if (value === undefined || value === null) el.removeAttribute(name);
  else el.setAttribute(name, String(value));
}

export function Button({ ref, variant = 'default', compact = false, softDisabled = false, iconOnly = false, className, title, 'aria-busy': ariaBusy, ...rest }: ButtonProps) {
  const classes = [iconOnly ? 'icon-button' : null, compact ? 'compact' : null, VARIANT_CLASS[variant] ?? null, softDisabled ? 'is-disabled' : null, className ?? null]
    .filter(Boolean)
    .join(' ');
  // React Aria does not forward aria-busy to the DOM, so the element gets it here after each render.
  const element = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (ariaBusy !== undefined) element.current?.setAttribute('aria-busy', String(ariaBusy));
  }, [ariaBusy]);
  // React Aria drops the tree and menu semantics too (role, aria-level, aria-selected, aria-expanded): the sidebar tree
  // and its session rows need them in the DOM (035 req. 6, 7), so they are set on the element here after each render.
  const { role, 'aria-expanded': ariaExpanded, 'aria-selected': ariaSelected, 'aria-level': ariaLevel, ...forwarded } = rest as Record<string, unknown>;
  useEffect(() => {
    const el = element.current;
    if (!el) return;
    // A value that goes away is removed too, so a stale aria-selected or aria-expanded does not stay on the element.
    reflect(el, 'role', role);
    reflect(el, 'aria-expanded', ariaExpanded);
    reflect(el, 'aria-selected', ariaSelected);
    reflect(el, 'aria-level', ariaLevel);
    reflect(el, 'aria-disabled', softDisabled ? true : undefined);
  }, [role, ariaExpanded, ariaSelected, ariaLevel, softDisabled]);
  // The iconOnly/aria-label pairing is checked by the ButtonProps union above; the rest is the React Aria Button's own props.
  const button = (
    <AriaButton
      {...(forwarded as AriaButtonProps)}
      {...(softDisabled ? { onPress: undefined } : {})}
      ref={(el: HTMLButtonElement | null) => {
        element.current = el;
        assignRef(ref, el);
      }}
      className={classes || undefined}
    />
  );
  // A `title` is the control's tooltip (026 D10, requirement 14): React Aria Tooltip, on hover and keyboard focus.
  if (!title) return button;
  return <Tooltip text={title}>{button}</Tooltip>;
}
