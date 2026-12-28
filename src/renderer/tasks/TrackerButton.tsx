import { STRINGS } from '../projects/strings';
import { Button } from '../ui/Button';
import { Icon, type IconName } from '../ui/Icon';
import { SplitButton } from '../ui/SplitButton';

// The tracker actions of a task as the last control of its action row (122): open the item in the browser and read it
// into the app. Not a run action: the rules that keep focus on those do not choose it.

export interface TrackerActions {
  tracker: string;
  itemKey: string;
  // Absent where the action is not available.
  open?(): void;
  update?(opener: HTMLElement): void;
}

export function TrackerButton({ tracker, itemKey, open, update }: TrackerActions) {
  const openName = STRINGS.tasks.openItem(itemKey);
  const updateName = STRINGS.tasks.updateFrom(tracker);
  if (open !== undefined && update !== undefined) {
    return (
      <SplitButton
        className="tasks-tracker-button"
        icon="external-link"
        label={openName}
        moreLabel={STRINGS.tasks.moreActions(tracker)}
        items={[{ key: 'update', label: updateName }]}
        onChoose={(key, opener) => {
          if (key === null) open();
          else update(opener);
        }}
      />
    );
  }
  const single = (name: string, icon: IconName, run: (opener: HTMLElement) => void) => (
    <Button type="button" compact className="tasks-tracker-button" aria-label={name} title={name} onPress={(e) => run(e.target as HTMLElement)}>
      <Icon name={icon} />
    </Button>
  );
  if (open !== undefined) return single(openName, 'external-link', open);
  return update === undefined ? null : single(updateName, 'cloud-download', update);
}
