import type { CSSProperties, ReactNode } from 'react';
import { STRINGS } from '../projects/strings';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import type { PaneKind } from './sessionLayout';
import { platformOf } from '../../shared/shortcuts';
import { isMacPlatform } from '../terminal/chords';
import { kindLabel, kindTooltip, modeButtonLabel } from './sidePaneHints';

// The generic side pane (029 D15, 031): one slot with a kind (Terminal or Files) and its bar. The bar's title is a
// Terminal | Files switch when `onKindChange` is given (031 D3); the content is chosen by the caller.
export type SidePaneKind = PaneKind;

export function SidePane({
  kind,
  name,
  hideLabel,
  split,
  onKindChange,
  className,
  style,
  onHide,
  children,
}: {
  kind: SidePaneKind;
  name: string;
  hideLabel: string;
  // Present only for a session's pane: the Replace / Split toggle (D12). `split` is the displayed mode; the button names
  // the other one (038 D5). Absent for a full-body pane.
  split?: { isSplit: boolean; onToggle(): void };
  // Present when the pane may switch kind (031 D3): the bar shows the Terminal | Files switch.
  onKindChange?(kind: SidePaneKind): void;
  className?: string;
  // Split width of the pane (D14); absent for a pane that fills the body.
  style?: CSSProperties;
  onHide(): void;
  children: ReactNode;
}) {
  const platform = platformOf(isMacPlatform());
  const kindButton = (value: SidePaneKind) => (
    <Button
      type="button"
      className="ghost compact"
      aria-pressed={kind === value}
      title={kindTooltip(value, platform)}
      onPress={() => onKindChange?.(value)}
    >
      {kindLabel(value)}
    </Button>
  );
  const modeLabel = split ? modeButtonLabel(split.isSplit, platform) : '';
  return (
    <section
      className={['side-pane', className].filter(Boolean).join(' ')}
      style={style}
      aria-label={kind === 'files' ? STRINGS.files.region(name) : STRINGS.shell.region(name)}
      data-kind={kind}
    >
      <div className="side-pane__bar">
        {onKindChange ? (
          <span className="side-pane__kinds" role="group" aria-label={STRINGS.files.switchLabel}>
            {kindButton('shell')}
            {kindButton('files')}
          </span>
        ) : (
          <span className="side-pane__title">{kind === 'files' ? STRINGS.files.title : STRINGS.shell.title}</span>
        )}
        <span className="side-pane__spacer" />
        {split ? (
          <Button
            type="button"
            className="icon-button compact"
            aria-label={modeLabel}
            title={modeLabel}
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
