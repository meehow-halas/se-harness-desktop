import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { SehSkill, SehTaskDto, SehTaskSessionDto } from '../../shared/sehTasks';
import { STRINGS } from '../projects/strings';
import { Button } from '../ui/Button';
import { Menu, useMenu } from '../ui/Menu';
import { SplitButton } from '../ui/SplitButton';
import type { SehTaskContextState } from './useSehTasks';
import { Icon } from '../ui/Icon';
import { collision, type Collision } from './sharedCheckout';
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
  // seh is not present (109); `tasks` are the project's, for the warning about a shared checkout.
  plain: boolean;
  // A seh directory (111): only the prompt and the changes; the seh actions come later.
  promptOnly?: boolean;
  tasks: readonly SehTaskDto[];
  onRun(run: TaskRun): void;
  onInsertPrompt(): void;
  // "Show <tracker> item" and "Remove from list" (101); absent where they do not apply.
  onShowItem?: { label: string; run(opener: HTMLElement): void };
  onRemove?(): void;
  onOpenSession(session: SehTaskSessionDto): void;
  // "Show log" under the changes (107).
  onShowLog(): void;
  // Where focus goes when the control that had it is gone and no action is left.
  focusFallback(): HTMLElement | null | undefined;
}

// The controls that a change of the log can take away (107).
const PASSING = '.split-button, .tasks-changes, .tasks-changes__log';

// Keeps focus on the actions (107): when the focused one, or the one whose menu is open, goes away, the menu closes and
// focus moves to the first action shown now. A control that stays keeps it.
function useKeptFocus(root: { current: HTMLDivElement | null }, menu: ReturnType<typeof useMenu>, fallback: () => HTMLElement | null | undefined): void {
  const held = useRef<Element | null>(null);
  useEffect(() => {
    const track = (e: Event): void => {
      const target = e.target as Element;
      const control = target.closest?.(PASSING);
      if (control && root.current?.parentElement?.contains(control)) held.current = control;
      // A menu opened from a held control keeps it.
      else if (!target.closest?.('.menu')) held.current = null;
    };
    document.addEventListener('focusin', track);
    document.addEventListener('pointerdown', track);
    return () => {
      document.removeEventListener('focusin', track);
      document.removeEventListener('pointerdown', track);
    };
  }, [root]);
  // A passive effect: a removed menu has by then given the rest of the page back to focus.
  useEffect(() => {
    if (held.current === null || held.current.isConnected) return;
    // Closed first: an open menu holds the focus inside it.
    if (menu.isOpen) {
      menu.close(false);
      return;
    }
    held.current = null;
    const active = document.activeElement;
    if (active !== null && active !== document.body && !active.closest('.menu')) return;
    (root.current?.querySelector<HTMLElement>('.split-button__main') ?? fallback())?.focus();
  });
}

// The open changes (107). A tab stop only while it overflows, and then until focus leaves; arrows scroll it natively.
function ChangeList({ changes, labelledBy }: { changes: readonly string[]; labelledBy: string }) {
  const list = useRef<HTMLUListElement | null>(null);
  const [overflows, setOverflows] = useState(false);
  const [focused, setFocused] = useState(false);
  useLayoutEffect(() => {
    const el = list.current;
    if (el === null) return;
    const measure = (): void => {
      // A short pane takes from the list first, down to three lines; a shorter list keeps its own height. Measured on
      // the items, which the minimum does not stretch, and written only when it differs.
      const content = [...el.children].reduce((sum, item) => sum + (item as HTMLElement).offsetHeight, 0);
      const min = `min(3lh, ${content}px)`;
      if (el.style.minHeight !== min) el.style.minHeight = min;
      setOverflows(el.scrollHeight > el.clientHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [changes]);
  return (
    <ul
      ref={list}
      className="tasks-changes"
      aria-labelledby={labelledBy}
      tabIndex={overflows || focused ? 0 : undefined}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      {changes.map((change, index) => (
        <li key={index}>{change}</li>
      ))}
    </ul>
  );
}

export function TaskActions({ task, configUnreadable, context: { context, failed }, session, starting, plain, promptOnly = false, tasks, onRun, onInsertPrompt, onShowItem, onRemove, onOpenSession, onShowLog, focusFallback }: Props) {
  const id = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const workspaceMenu = useMenu();
  const sessionMenu = useMenu();
  // What the workspace being picked will run.
  const [choice, setChoice] = useState<{ skill: SehSkill; mode: TaskMode } | null>(null);
  const workspaces = context?.workspaces ?? [];
  const offered = taskActions(task, configUnreadable, {
    ended: session?.ended === true,
    noWorkspace:
      session === null && workspaces.length === 0
        ? context !== null
          ? STRINGS.tasks[plain ? 'noWorkspaceProject' : 'noWorkspace']
          : failed
            ? STRINGS.tasks[plain ? 'workspacesUnreadProject' : 'workspacesUnread']
            : STRINGS.tasks.readingWorkspaces
        : null,
    starting,
    plain,
  });
  const { actions, none } = promptOnly ? { actions: [], none: null } : offered;
  const insert = session === null ? null : { label: STRINGS.tasks.insert, reason: noPrompt(task, plain || promptOnly) };
  const lines = reasonLines(insert === null ? actions : [...actions, insert]);
  useKeptFocus(root, workspaceMenu, focusFallback);
  const changed = task.changes.length > 0;
  // Said beside "Check it", which is all a task offers while its log is not read (107).
  const unread =
    task.logUnread === null || !actions.some((a) => a.skill === 'checkit')
      ? null
      : task.logUnread === 'tracker'
        ? STRINGS.tasks.logNotReadTracker(task.tracker?.name ?? '')
        : STRINGS.tasks.logNotReadFile;
  const logLine = promptOnly ? null : changed ? STRINGS.tasks.changedLine : unread;
  // Two tasks in one checkout (109): only before "Run it" and "Do it", and only without seh.
  const warns = plain && actions.some((a) => a.skill !== 'checkit');
  const collisionIn = (checkout: string | undefined): Collision | null => (warns ? collision(tasks, context?.sessions ?? [], task.worktree?.checkout ?? checkout, session?.id ?? null) : null);
  const places = workspaces.map((w) => ({ id: w.id, found: collisionIn(w.checkout) }));
  // One line when every place a prompt can go to collides; with only some, their menu items say it.
  const shared =
    session !== null
      ? collisionIn(context?.own)
      : places.length > 0 && places.every((p) => p.found !== null)
        ? places.map((p) => p.found as Collision).sort((a, b) => (a.first.rank ?? 0) - (b.first.rank ?? 0))[0]
        : null;
  const sharedText =
    shared === null
      ? null
      : shared.more === 0
        ? STRINGS.tasks.sharedCheckout(shared.first.name, shared.first.taskKey)
        : STRINGS.tasks.sharedCheckoutMore(shared.first.name, shared.first.taskKey, shared.more);
  const sharedDetail = (workspaceId: string): { detail?: string } => {
    const found = shared === null && choice !== null && choice.skill !== 'checkit' ? places.find((p) => p.id === workspaceId)?.found : null;
    return found ? { detail: STRINGS.tasks.sharedCheckoutItem(found.first.name, found.first.taskKey) } : {};
  };
  // The ids in the order the lines are shown.
  const describedBy = (text: string | undefined, skill?: SehSkill): string | undefined => {
    const index = lines.findIndex((l) => l.text === text);
    const described = skill !== undefined && logLine !== null && (changed || skill === 'checkit');
    const sharing = skill !== undefined && skill !== 'checkit' && sharedText !== null;
    return [described ? `${id}-log` : null, index < 0 ? null : `${id}-${index}`, sharing ? `${id}-shared` : null].filter(Boolean).join(' ') || undefined;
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

  const unchecked = promptOnly || isFinished(task) ? [] : task.unreadDepends;
  if (actions.length === 0 && none === null && insert === null && sessions.length === 0 && !onShowItem && !onRemove && unchecked.length === 0 && !changed) return null;
  return (
    <>
      <div ref={root} className="tasks-actions">
        <div className="tasks-actions__row">
          {none === null ? null : <span className="tasks-actions__none">{none}</span>}
          {actions.map(({ skill, label, reason }, index) => (
            <SplitButton
              key={skill}
              label={label}
              moreLabel={STRINGS.tasks.moreOptions(label)}
              primary={index === 0}
              softDisabled={reason !== null}
              describedBy={describedBy(reason?.text, skill)}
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
        {logLine === null ? null : (
          <p id={`${id}-log`} className="tasks-actions__reason">
            {logLine}
          </p>
        )}
        {lines.map(({ line }, index) => (
          <p key={line} id={`${id}-${index}`} className="tasks-actions__reason">
            {line}
          </p>
        ))}
        {sharedText === null ? null : (
          <p id={`${id}-shared`} className="tasks-actions__warning">
            <Icon name="warning" />
            <span>{sharedText}</span>
          </p>
        )}
        {unchecked.length === 0 ? null : <p className="tasks-actions__reason">{STRINGS.tasks.couldNotCheck(unchecked)}</p>}
        <Menu
          menu={workspaceMenu}
          label={STRINGS.tasks.newSessionIn}
          header={<p className="menu__hint" aria-hidden="true">{STRINGS.tasks.newSessionIn}</p>}
          items={workspaces.map((w) => ({
            key: w.id,
            label: w.name,
            ...sharedDetail(w.id),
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
      {changed ? (
        <>
          <h3 id={`${id}-changes`} className="tasks-changes__heading">
            {STRINGS.tasks.changesHeading}
          </h3>
          <ChangeList changes={task.changes} labelledBy={`${id}-changes`} />
          <div className="tasks-changes__log">
            <Button type="button" variant="link" compact onPress={onShowLog}>
              {STRINGS.tasks.showLog}
            </Button>
          </div>
        </>
      ) : null}
    </>
  );
}
