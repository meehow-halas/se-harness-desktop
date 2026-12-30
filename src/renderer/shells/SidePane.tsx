import type { CSSProperties, ReactNode } from 'react';
import { STRINGS } from '../projects/strings';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { useToasts } from '../ui/Toasts';
import { reasonOf } from '../projects/reasonOf';
import { viewKinds } from './paneOrder';
import { movePaneTab, usePaneOrder } from './paneOrderStore';
import type { PaneKind } from './sessionLayout';
import { platformOf } from '../../shared/shortcuts';
import { isMacPlatform } from '../terminal/chords';
import { kindLabel, kindTooltip, modeButtonLabel } from './sidePaneHints';
import { Tabs, TabPanelBox } from '../ui/Tabs';

// The generic side pane (029 D15, 031, 050): one slot with a kind (Terminal, Files or Changes) and its bar. The bar's title
// is a kind switch when `onKindChange` is given (031 D3); `kinds` lists the switch's segments (default Terminal | Files).
// The content is chosen by the caller.
export type SidePaneKind = PaneKind;
const DEFAULT_KINDS: readonly SidePaneKind[] = ['shell', 'files'];

function regionName(kind: SidePaneKind, name: string): string {
  if (kind === 'artifacts') return STRINGS.artifacts.region(name);
  if (kind === 'tasks') return STRINGS.tasks.region(name);
  if (kind === 'worktrees') return STRINGS.worktrees.region(name);
  if (kind === 'changes') return STRINGS.changes.region(name);
  return kind === 'files' ? STRINGS.files.region(name) : STRINGS.shell.region(name);
}

export function SidePane({
  kind,
  kinds = DEFAULT_KINDS,
  name,
  hideLabel,
  split,
  onKindChange,
  onKindPress,
  className,
  style,
  onHide,
  children,
}: {
  kind: SidePaneKind;
  // The segments of the kind switch (050: a session offers Changes too).
  kinds?: readonly SidePaneKind[];
  name: string;
  hideLabel: string;
  // Present only for a session's pane: the Replace / Split toggle (D12). `split` is the displayed mode; the button names
  // the other one (038 D5). Absent for a full-body pane.
  split?: { isSplit: boolean; onToggle(): void };
  // Present when the pane may switch kind (031 D3): the bar shows the Terminal | Files switch.
  onKindChange?(kind: SidePaneKind): void;
  // A click on a segment, the shown one too (092); arrowing the strip does not call it.
  onKindPress?(kind: SidePaneKind): void;
  className?: string;
  // Split width of the pane (D14); absent for a pane that fills the body.
  style?: CSSProperties;
  onHide(): void;
  children: ReactNode;
}) {
  const platform = platformOf(isMacPlatform());
  const modeLabel = split ? modeButtonLabel(split.isSplit, platform) : '';
  // The tabs of this view in the app's one order (118). The shown kind is a tab even when `kinds` lacks it.
  const { ready, order } = usePaneOrder();
  const shownKinds = viewKinds(order, [...kinds, kind]);
  const toasts = useToasts();
  const moveTab = (id: string, gap: number): void => {
    movePaneTab(shownKinds, id as SidePaneKind, gap).catch((err: unknown) => {
      toasts.show({ text: STRINGS.paneTabs.saveFailed(reasonOf(err)), retry: null });
    });
  };
  // The extras after the tabs: not tabs, aligned to the strip (055 D8). Two icon buttons at the right end (126); a pane
  // without the view button is a full-body one, whose button goes back.
  const extras = (
    <span className="side-pane__actions">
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
      <Button type="button" iconOnly compact aria-label={hideLabel} title={hideLabel} onPress={onHide}>
        <Icon name={split ? 'pane-hide' : 'back'} />
      </Button>
    </span>
  );
  return (
    <section
      className={['side-pane', className].filter(Boolean).join(' ')}
      style={style}
      aria-label={regionName(kind, name)}
      data-kind={kind}
    >
      {onKindChange ? (
        <Tabs
          label={STRINGS.files.switchLabel}
          items={shownKinds.map((value) => ({ id: value, label: kindLabel(value), title: kindTooltip(value, platform) }))}
          selectedId={kind}
          onSelectionChange={(id) => onKindChange(id as SidePaneKind)}
          onTabClick={(id) => onKindPress?.(id as SidePaneKind)}
          barClassName="side-pane__bar side-pane__bar--tabs"
          bar={extras}
          reorder={{
            pending: !ready,
            onMove: moveTab,
            menuLabel: STRINGS.paneTabs.menuLabel,
            moveLeft: STRINGS.paneTabs.moveLeft,
            moveRight: STRINGS.paneTabs.moveRight,
            movedText: STRINGS.paneTabs.moved,
          }}
        >
          <TabPanelBox id={kind} className="side-pane__body">
            {children}
          </TabPanelBox>
        </Tabs>
      ) : (
        <>
          <div className="side-pane__bar">
            <span className="side-pane__title">{kind === 'tasks' ? STRINGS.tasks.title : kind === 'artifacts' ? STRINGS.artifacts.title : kind === 'worktrees' ? STRINGS.worktrees.title : kind === 'changes' ? STRINGS.changes.title : kind === 'files' ? STRINGS.files.title : STRINGS.shell.title}</span>
            {extras}
          </div>
          <div className="side-pane__body">{children}</div>
        </>
      )}
    </section>
  );
}
