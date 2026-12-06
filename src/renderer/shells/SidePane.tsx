import type { CSSProperties, ReactNode } from 'react';
import type { ShellScopeDto } from '../../shared/api';
import { STRINGS } from '../projects/strings';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';

// The generic side pane (029 D15): one slot with a kind and its bar (title, context, layout toggle, hide). The content
// is chosen by kind; the shell (terminal) is the only kind now. A read-only file tree can take the same slot later.
export type SidePaneKind = 'shell';

export function SidePane({
  kind,
  name,
  hideLabel,
  split,
  className,
  style,
  onHide,
  children,
}: {
  kind: SidePaneKind;
  name: string;
  hideLabel: string;
  // Present only for a session's pane: the Replace / Split toggle (D12). Absent for a full-body pane.
  split?: { pressed: boolean; onToggle(): void };
  className?: string;
  // Split width of the pane (D14); absent for a pane that fills the body.
  style?: CSSProperties;
  onHide(): void;
  children: ReactNode;
}) {
  return (
    <section
      className={['side-pane', className].filter(Boolean).join(' ')}
      style={style}
      aria-label={STRINGS.shell.region(name)}
      data-kind={kind}
    >
      <div className="side-pane__bar">
        <span className="side-pane__title">{STRINGS.shell.title}</span>
        <span className="side-pane__name">{name}</span>
        <span className="side-pane__spacer" />
        {split ? (
          <Button
            type="button"
            className="icon-button compact"
            aria-label={STRINGS.shell.splitView}
            aria-pressed={split.pressed}
            title={STRINGS.shell.splitView}
            onPress={split.onToggle}
          >
            <Icon name="terminal" />
          </Button>
        ) : null}
        <Button type="button" className="ghost compact" onPress={onHide}>
          {hideLabel}
        </Button>
      </div>
      <div className="side-pane__body">{children}</div>
    </section>
  );
}
