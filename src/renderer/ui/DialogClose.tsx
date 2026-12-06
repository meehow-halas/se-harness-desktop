import { UI_STRINGS } from './strings';
import { Button } from './Button';
import { Icon } from './Icon';

// The X in a dialog's top corner: it does what Cancel and Esc do.
export function DialogClose({ onClick, disabled }: { onClick(): void; disabled?: boolean }) {
  return (
    <Button iconOnly compact aria-label={UI_STRINGS.close} className="dialog-close" onPress={onClick} isDisabled={disabled}>
      <Icon name="close" />
    </Button>
  );
}
