import { Icon } from '../ui/Icon';
import { Menu, useMenu } from '../ui/Menu';
import { platformOf, primaryChord } from '../../shared/shortcuts';
import { isMacPlatform } from '../terminal/chords';
import { Button } from '../ui/Button';

// Zoom as one control (017): it shows the percentage; its menu holds the zoom actions and stays open while stepping.
const platform = platformOf(isMacPlatform());

export function ZoomControl({
  zoom,
  min,
  max,
  onZoomIn,
  onZoomOut,
  onReset,
  onFitAll,
}: {
  zoom: number;
  min: number;
  max: number;
  onZoomIn(): void;
  onZoomOut(): void;
  onReset(): void;
  onFitAll(): void;
}) {
  const menu = useMenu();
  return (
    <div className="zoom-toolbar" role="toolbar" aria-label="Zoom">
      {/* Fit all as a button (025 B3): the same action as the menu item, which stays. Left of the zoom button. */}
      <Button type="button" className="icon-button zoom-toolbar__fit" aria-label="Fit all" title="Fit all" onPress={onFitAll}>
        <Icon name="fit" />
      </Button>
      <Button type="button" aria-label={`Zoom ${zoom}%`} title="Zoom" aria-haspopup="menu" aria-expanded={menu.isOpen} onPress={(e) => menu.toggleFrom((e.target as HTMLElement))}>
        {zoom}%
      </Button>
      <Menu
        menu={menu}
        label="Zoom"
        items={[
          { key: 'in', label: 'Zoom in', shortcut: primaryChord('zoomIn', platform), keepOpen: true, disabled: zoom >= max, onSelect: onZoomIn },
          { key: 'out', label: 'Zoom out', shortcut: primaryChord('zoomOut', platform), keepOpen: true, disabled: zoom <= min, onSelect: onZoomOut },
          { key: 'reset', label: 'Reset zoom to 100%', shortcut: primaryChord('zoomReset', platform), onSelect: onReset },
          { key: 'fit', label: 'Fit all', onSelect: onFitAll },
        ]}
      />
    </div>
  );
}
