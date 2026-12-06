import { primaryChord, platformOf } from '../../shared/shortcuts';
import { isMacPlatform } from '../terminal/chords';
import { requestOverlay } from '../projects/overlayRequest';
import { Button } from '../ui/Button';

// Settings > General "Keyboard" card (018): the command palette and the shortcut list, each with its chord.
export function KeyboardSetting() {
  const platform = platformOf(isMacPlatform());
  const rows = [
    { label: 'Command palette', action: 'palette' as const, overlay: 'palette' as const },
    { label: 'Keyboard shortcuts', action: 'shortcutList' as const, overlay: 'shortcutList' as const },
  ];
  return (
    <section aria-labelledby="keyboard-heading" className="card">
      <h3 id="keyboard-heading">Keyboard</h3>
      {rows.map((row) => (
        <div className="kbd-setting" key={row.action}>
          <span>{row.label}</span>
          <kbd>{primaryChord(row.action, platform) ?? ''}</kbd>
          <Button type="button" aria-label={`Show ${row.label.toLowerCase()}`} onPress={() => requestOverlay(row.overlay)}>
            Show
          </Button>
        </div>
      ))}
    </section>
  );
}
