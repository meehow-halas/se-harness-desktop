import { Icon } from './Icon';

// The X in a dialog's top corner: it does what Cancel and Esc do.
export function DialogClose({ onClick, disabled }: { onClick(): void; disabled?: boolean }) {
  return (
    <button type="button" className="icon-button compact dialog-close" aria-label="Close" onClick={onClick} disabled={disabled}>
      <Icon name="close" />
    </button>
  );
}
