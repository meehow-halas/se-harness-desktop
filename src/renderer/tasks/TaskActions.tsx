import { useId, useState } from 'react';
import type { SehSkill, SehTaskDto, SehTaskSessionDto } from '../../shared/sehTasks';
import { STRINGS } from '../projects/strings';
import { Button } from '../ui/Button';
import { Menu, useMenu } from '../ui/Menu';
import { SplitButton } from '../ui/SplitButton';
import type { SehTaskContextState } from './useSehTasks';
import { isFinished, noPrompt, reasonLines, taskActions, type TaskMode } from './taskRules';

// The action row of a task's document header (100): the seh actions, "Insert prompt" (session view) and "Sessions: N".

export interface TaskRun {
  task: SehTaskDto;
  skill: SehSkill;
  mode: TaskMode;
  // null: into the open session; otherwise a new session in this workspace.
  workspaceId: string | null;
}

interface Props {
  task: SehTaskDto;
  configUnreadable: boolean;
  context: SehTaskContextState;
  // The open session in a session view; null in workspace and project views.
  session: { id: string; ended: boolean } | null;
  starting: boolean;
  onRun(run: TaskRun): void;
  onInsertPrompt(): void;
  // "Show <tracker> item" and "Remove from list" (101); absent where they do not apply.
  onShowItem?: { label: string; run(opener: HTMLElement): void };
  onRemove?(): void;
  onOpenSession(session: SehTaskSessionDto): void;
}

export function TaskActions({ task, configUnreadable, context: { context, failed }, session, starting, onRun, onInsertPrompt, onShowItem, onRemove, onOpenSession }: Props) {
  const id = useId();
  const workspaceMenu = useMenu();
  const sessionMenu = useMenu();
  // What the workspace being picked will run.
  const [choice, setChoice] = useState<{ skill: SehSkill; mode: TaskMode } | null>(null);
  const workspaces = context?.workspaces ?? [];
  const { actions, none } = taskActions(task, configUnreadable, {
    ended: session?.ended === true,
    noWorkspace: session === null && workspaces.length === 0 ? (context !== null ? STRINGS.tasks.noWorkspace : failed ? STRINGS.tasks.workspacesUnread : STRINGS.tasks.readingWorkspaces) : null,
    starting,
  });
  const insert = session === null ? null : { label: STRINGS.tasks.insert, reason: noPrompt(task) };
  const lines = reasonLines(insert === null ? actions : [...actions, insert]);
  const describedBy = (text: string | undefined): string | undefined => {
    const index = lines.findIndex((l) => l.text === text);
    return index < 0 ? undefined : `${id}-${index}`;
  };
  // A task opened by key that got local files keeps the sessions linked to its key.
  const sessions = context?.sessions.filter((s) => s.taskKey === task.key || s.taskKey === task.tracker?.key) ?? [];

  function choose(skill: SehSkill, mode: TaskMode, opener: HTMLElement, group: HTMLElement): void {
    if (session !== null) onRun({ task, skill, mode, workspaceId: null });
    else if (workspaces.length === 1) onRun({ task, skill, mode, workspaceId: workspaces[0].id });
    else if (workspaces.length > 1) {
      setChoice({ skill, mode });
      workspaceMenu.openAtElement(group, opener);
    }
  }

  const unchecked = isFinished(task) ? [] : task.unreadDepends;
  if (actions.length === 0 && none === null && insert === null && sessions.length === 0 && !onShowItem && !onRemove && unchecked.length === 0) return null;
  return (
    <div className="tasks-actions">
      <div className="tasks-actions__row">
        {none === null ? null : <span className="tasks-actions__none">{none}</span>}
        {actions.map(({ skill, label, reason }, index) => (
          <SplitButton
            key={skill}
            label={label}
            moreLabel={STRINGS.tasks.moreOptions(label)}
            primary={index === 0}
            softDisabled={reason !== null}
            describedBy={describedBy(reason?.text)}
            items={[
              { key: 'critical', label: STRINGS.tasks.withCritical(label) },
              { key: 'autonomous', label: STRINGS.tasks.autonomously(label), danger: true, separatorBefore: true },
            ]}
            onChoose={(key, opener, group) => choose(skill, key === 'critical' || key === 'autonomous' ? key : 'interactive', opener, group)}
          />
        ))}
        {insert === null ? null : (
          <Button type="button" compact softDisabled={insert.reason !== null} aria-describedby={describedBy(insert.reason?.text)} onPress={onInsertPrompt}>
            {insert.label}
          </Button>
        )}
        {onShowItem === undefined ? null : (
          <Button type="button" compact data-action="show-item" onPress={(e) => onShowItem.run(e.target as HTMLElement)}>
            {onShowItem.label}
          </Button>
        )}
        {onRemove === undefined ? null : (
          <Button type="button" compact onPress={onRemove}>
            {STRINGS.tasks.removeFromList}
          </Button>
        )}
        {sessions.length === 0 ? null : (
          <Button
            type="button"
            variant="link"
            compact
            {...(sessions.length > 1 ? { 'aria-haspopup': 'menu' as const, 'aria-expanded': sessionMenu.isOpen } : {})}
            onPress={(e) => {
              if (sessions.length === 1) onOpenSession(sessions[0]);
              else sessionMenu.toggleFrom(e.target as HTMLElement);
            }}
          >
            {STRINGS.tasks.sessions(sessions.length)}
          </Button>
        )}
      </div>
      {lines.map(({ line }, index) => (
        <p key={line} id={`${id}-${index}`} className="tasks-actions__reason">
          {line}
        </p>
      ))}
      {unchecked.length === 0 ? null : <p className="tasks-actions__reason">{STRINGS.tasks.couldNotCheck(unchecked)}</p>}
      <Menu
        menu={workspaceMenu}
        label={STRINGS.tasks.newSessionIn}
        header={<p className="menu__hint" aria-hidden="true">{STRINGS.tasks.newSessionIn}</p>}
        items={workspaces.map((w) => ({
          key: w.id,
          label: w.name,
          onSelect: () => {
            if (choice !== null) onRun({ task, ...choice, workspaceId: w.id });
          },
        }))}
      />
      <Menu
        menu={sessionMenu}
        label={STRINGS.tasks.sessions(sessions.length)}
        items={sessions.map((s) => ({
          key: s.id,
          label: s.name,
          detail: s.id === session?.id ? STRINGS.tasks.currentSession(s.workspaceName) : s.workspaceName,
          onSelect: () => onOpenSession(s),
        }))}
      />
    </div>
  );
}
