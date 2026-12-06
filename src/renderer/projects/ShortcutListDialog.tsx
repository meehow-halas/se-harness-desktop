import { Modal } from '../ui/Dialog';
import { shortcutGroups, type ShortcutPlatform } from '../../shared/shortcuts';

// Keyboard shortcuts (018): the current platform's notation only; alternatives separated by "or".
export function ShortcutListDialog(props: { platform: ShortcutPlatform; hasWorkspace: boolean; onClose(): void }) {
  const { platform, hasWorkspace, onClose } = props;
  return (
    <Modal title="Keyboard shortcuts" onClose={onClose} wide>
      <div className="shortcut-list">
        {shortcutGroups(platform).map((group) => (
          <section key={group.title} aria-labelledby={`shortcut-group-${group.title}`}>
            <h3 id={`shortcut-group-${group.title}`}>{group.title}</h3>
            <dl>
              {group.rows.map((row) => (
                <div className="shortcut-list__row" key={row.label}>
                  <dt>
                    {row.label}
                    {group.title === 'Sessions' && row.label === 'New session' && !hasWorkspace ? (
                      <span className="shortcut-list__note"> Select a workspace first</span>
                    ) : null}
                  </dt>
                  <dd>
                    {row.chords.map((chord, i) => (
                      <span key={chord}>
                        {i > 0 ? ' or ' : null}
                        <kbd>{chord}</kbd>
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <p className="shortcut-list__footer">{`In a terminal, Esc and ${platform === 'mac' ? '⌃C' : 'Ctrl+C'} always go to the harness.`}</p>
    </Modal>
  );
}
