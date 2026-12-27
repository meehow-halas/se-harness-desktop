import { useId, useRef, useState } from 'react';
import type { SehItemDto, SehTaskSessionDto, SehViewDto } from '../../shared/sehTasks';
import { STRINGS } from '../projects/strings';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Menu, useMenu } from '../ui/Menu';
import { SplitButton } from '../ui/SplitButton';
import { actionPlace, SessionsLink, useKeptFocus } from './TaskActions';
import { itemReason, type TaskMode } from './taskRules';
import type { SehTaskContextState } from './useSehTasks';

// The action row of a parked item (116): "Plan it" with its modes and "Sessions: N".

export interface ItemRun {
  item: SehItemDto;
  mode: TaskMode;
  // null: into the open session; otherwise a new session in this workspace.
  workspaceId: string | null;
  // The sidebar project of that workspace, when the view does not list it (112).
  projectId?: string;
}

interface Props {
  item: SehItemDto;
  configUnreadable: boolean;
  context: SehTaskContextState;
  session: { id: string; ended: boolean } | null;
  starting: boolean;
  plain: boolean;
  seh?: SehViewDto;
  onRun(run: ItemRun): void;
  onOpenSession(session: SehTaskSessionDto): void;
  focusFallback(): HTMLElement | null | undefined;
}

export function ItemActions({ item, configUnreadable, context: state, session, starting, plain, seh, onRun, onOpenSession, focusFallback }: Props) {
  const id = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const workspaceMenu = useMenu();
  const elsewhereMenu = useMenu();
  // The mode picked before a workspace is.
  const [choice, setChoice] = useState<TaskMode | null>(null);
  useKeptFocus(root, [workspaceMenu, elsewhereMenu], focusFallback);
  const { context, failed } = state;
  const workspaces = context?.workspaces ?? [];
  const reason = itemReason(item, configUnreadable, actionPlace(state, session, starting, plain, seh));
  const sessions = (context?.itemSessions ?? []).filter((s) => s.item === item.realPath).map((s) => ({ ...s, taskKey: item.fileName }));
  const label = STRINGS.tasks.planIt;
  const modes: readonly { mode: TaskMode; text: string; danger?: boolean; separatorBefore?: boolean }[] = [
    { mode: 'critical', text: STRINGS.tasks.withCritical(label) },
    { mode: 'autonomous', text: STRINGS.tasks.autonomously(label), danger: true, separatorBefore: true },
  ];

  const startIn = (mode: TaskMode, workspace: (typeof workspaces)[number]): void =>
    onRun({ item, mode, workspaceId: workspace.id, ...(workspace.projectId === undefined ? {} : { projectId: workspace.projectId }) });

  function choose(mode: TaskMode, opener: HTMLElement, group: HTMLElement, newSession = session === null): void {
    if (!newSession) onRun({ item, mode, workspaceId: null });
    else if (workspaces.length === 1) startIn(mode, workspaces[0]);
    else if (workspaces.length > 1) {
      setChoice(mode);
      workspaceMenu.openAtElement(group, opener);
    }
  }

  return (
    <div ref={root} className="tasks-actions">
      <div className="tasks-actions__row">
        <SplitButton
          label={label}
          moreLabel={STRINGS.tasks.moreOptions(label)}
          primary
          softDisabled={reason !== null}
          describedBy={reason === null ? undefined : `${id}-reason`}
          items={modes.map(({ mode, text, danger, separatorBefore }) => ({ key: mode, label: text, danger, separatorBefore }))}
          onChoose={(key, opener, group) => choose(key === 'critical' || key === 'autonomous' ? key : 'interactive', opener, group)}
        />
        <SessionsLink sessions={sessions} currentId={session?.id} onOpen={onOpenSession} />
      </div>
      {reason === null ? null : (
        <p id={`${id}-reason`} className="tasks-actions__reason">
          {reason.text}
        </p>
      )}
      {reason?.kind !== 'elsewhere' ? null : (
        <>
          <Button
            type="button"
            compact
            className="tasks-elsewhere"
            softDisabled={workspaces.length === 0}
            aria-describedby={workspaces.length === 0 ? `${id}-nowhere` : undefined}
            aria-haspopup="menu"
            aria-expanded={elsewhereMenu.isOpen}
            onPress={(e) => elsewhereMenu.toggleFrom(e.target as HTMLElement)}
          >
            {STRINGS.tasks.runInNewSession}
            <Icon name="chevron-down" />
          </Button>
          {workspaces.length > 0 ? null : (
            <p id={`${id}-nowhere`} className="tasks-actions__reason">
              {context !== null ? STRINGS.tasks.noWorkspaceSeh : failed ? STRINGS.tasks.workspacesUnreadSeh : STRINGS.tasks.readingWorkspaces}
            </p>
          )}
        </>
      )}
      {!item.shared || seh?.project == null ? null : <p className="tasks-actions__reason">{STRINGS.tasks.sharedPlan(seh.project)}</p>}
      <Menu
        menu={workspaceMenu}
        label={STRINGS.tasks.newSessionIn}
        header={<p className="menu__hint" aria-hidden="true">{STRINGS.tasks.newSessionIn}</p>}
        items={workspaces.map((w) => ({
          key: w.id,
          label: w.name,
          onSelect: () => {
            if (choice !== null) startIn(choice, w);
          },
        }))}
      />
      <Menu
        menu={elsewhereMenu}
        label={STRINGS.tasks.runInNewSession}
        items={[{ mode: 'interactive' as const, text: label }, ...modes].map(({ mode, text, ...extra }) => ({
          key: mode,
          label: text,
          ...extra,
          onSelect: () => {
            const opener = root.current?.querySelector<HTMLElement>('.tasks-elsewhere');
            if (opener) choose(mode, opener, opener, true);
          },
        }))}
      />
    </div>
  );
}
