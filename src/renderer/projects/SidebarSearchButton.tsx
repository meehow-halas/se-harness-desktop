import { Icon } from '../ui/Icon';
import { withChord } from '../ui/shortcutHint';
import { STRINGS } from './strings';
import { Button } from '../ui/Button';

// The sidebar Search button (022): icon only, before "+", same size and focus ring. It opens the command palette; the
// palette returns focus to it on close. The tooltip carries the palette chord of this platform (018 shortcut map): the
// native tooltip on hover, the same text below the button while it has keyboard focus.
export function SidebarSearchButton(props: { chord: string | undefined; onOpen(): void }) {
  const tip = withChord(STRINGS.search, props.chord);
  return (
    <span className="tree-search">
      <Button
        type="button"
        className="icon-button compact"
        aria-label={STRINGS.search}
        title={tip}
        onPress={(e) => {
          // The palette remembers the focused element as the place to return to.
          (e.target as HTMLElement).focus();
          props.onOpen();
        }}
      >
        <Icon name="search" />
      </Button>
      <span className="tree-search__tip" aria-hidden="true">
        {tip}
      </span>
    </span>
  );
}
