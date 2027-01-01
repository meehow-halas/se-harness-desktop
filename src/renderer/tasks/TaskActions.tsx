import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { SehSkill, SehTaskDto, SehTaskSessionDto, SehViewDto } from '../../shared/sehTasks';
import { STRINGS } from '../projects/strings';
import { Button } from '../ui/Button';
import { Menu, useMenu } from '../ui/Menu';
import { SplitButton } from '../ui/SplitButton';
import type { SehTaskContextState } from './useSehTasks';
import { Icon } from '../ui/Icon';
import { TrackerButton, type TrackerActions } from './TrackerButton';
import { collision, type Collision } from './sharedCheckout';
import { isFinished, noPrompt, reasonLines, taskActions, type ActionPlace, type TaskMode } from './taskRules';

// The action row of a task's document header (100): the seh actions, "Insert prompt" (session view) and "Sessions: N".

export interface TaskRun {
  task: SehTaskDto;
  skill: SehSkill;
  mode: TaskMode;
  // null: into the open session; otherwise a new session in this workspace.
  workspaceId: string | null;
  // The sidebar project of that workspace, when the view does not list it (112).
  projectId?: string;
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
  // A seh directory (112).
  seh?: SehViewDto;
  tasks: readonly SehTaskDto[];
  // The project whose tracker-kept prompt this session cannot read (114).
  refusedFor?: string | null;
  onRun(run: TaskRun): void;
  onInsertPrompt(): void;
  // The tracker button (122) and "Remove from list" (101); absent where they do not apply.
  tracker?: TrackerActions;
  onRemove?(): void;
  onOpenSession(session: SehTaskSessionDto): void;
  // "Show log" under the changes (107).
  onShowLog(): void;
  // Where focus goes when the control that had it is gone and no action is left.
  focusFallback(): HTMLElement | null | undefined;
}

// Where the actions of a task or a parked item can run (100, 112, 116).
export function actionPlace(
  { context, failed }: SehTaskContextState,
  session: { id: string; ended: boolean } | null,
  starting: boolean,
  plain: boolean,
  seh: SehViewDto | undefined,
): ActionPlace {
  // Any registered directory that cannot be used stops seh in every project; a plain prompt needs only its own (112).
  const problems = seh === undefined ? [] : plain ? seh.directoryErrors.filter((e) => e.path === `${seh.projectPath}/` && e.why === 'missing') : seh.directoryErrors;
  const directory =
    !plain && seh?.gitMissing === true
      ? STRINGS.tasks.sehGitMissing
      : problems.length === 0
        ? null
        : plain
          ? STRINGS.tasks.sehDirectoryError(problems[0])
          : STRINGS.tasks.sehDirectoryProblem(problems[0].path, problems.length - 1);
  const noRepo = plain ? undefined : seh?.noRepo;
  return {
    ended: session?.ended === true,
    noWorkspace:
      session === null && (context?.workspaces.length ?? 0) === 0
        ? context !== null
          ? STRINGS.tasks[seh !== undefined ? 'noWorkspaceSeh' : plain ? 'noWorkspaceProject' : 'noWorkspace']
          : failed
            ? STRINGS.tasks[seh !== undefined ? 'workspacesUnreadSeh' : plain ? 'workspacesUnreadProject' : 'workspacesUnread']
            : STRINGS.tasks.readingWorkspaces
        : null,
    starting,
    plain,
    directoryProblem: directory,
    baseBranch:
      noRepo?.baseBranchSet === true ? STRINGS.tasks.sehBaseBranchSet(seh?.project ?? '', noRepo.setup, noRepo.rootRepo ? null : noRepo.path) : null,
    startedElsewhere: seh !== undefined && session !== null && context?.seh?.elsewhere === true ? seh.dir.slice(seh.dir.lastIndexOf('/') + 1) : null,
  };
}

// "Sessions: N": the only one opens, several are listed (100).
export function SessionsLink({ sessions, currentId, onOpen }: { sessions: readonly SehTaskSessionDto[]; currentId: string | undefined; onOpen(session: SehTaskSessionDto): void }) {
  const menu = useMenu();
  return (
    <>
      {sessions.length === 0 ? null : (
        <Button
          type="button"
          variant="link"
          compact
          {...(sessions.length > 1 ? { 'aria-haspopup': 'menu' as const, 'aria-expanded': menu.isOpen } : {})}
          onPress={(e) => {
            if (sessions.length === 1) onOpen(sessions[0]);
            else menu.toggleFrom(e.target as HTMLElement);
          }}
        >
          {STRINGS.tasks.sessions(sessions.length)}
        </Button>
      )}
      <Menu
        menu={menu}
        label={STRINGS.tasks.sessions(sessions.length)}
        items={sessions.map((s) => ({
          key: s.id,
          label: s.name,
          detail: s.id === currentId ? STRINGS.tasks.currentSession(s.workspaceName) : s.workspaceName,
          onSelect: () => onOpen(s),
        }))}
      />
    </>
  );
}

// The controls that a change of the log, or of where actions can run, can take away (107, 112).
const PASSING = '.split-button, .tasks-insert, .tasks-tracker-button, .tasks-changes, .tasks-changes__log, .tasks-elsewhere';

// Keeps focus on the actions (107): when the focused one, or the one whose menu is open, goes away, the menu closes and
// focus moves to the first action shown now. A control that stays keeps it.
export function useKeptFocus(root: { current: HTMLDivElement | null }, menus: readonly ReturnType<typeof useMenu>[], fallback: () => HTMLElement | null | undefined): void {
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
    const open = menus.find((m) => m.isOpen);
    if (open !== undefined) {
      open.close(false);
      return;
    }
    // "Run in new session" gives way to the first action, else the task's row or the search field, not to the tabs (112).
    const elsewhere = held.current.classList.contains('tasks-elsewhere');
    // The tracker button that changed its form keeps the focus (122); no other control gives it to that button.
    const tracked = held.current.classList.contains('tasks-tracker-button');
    held.current = null;
    const active = document.activeElement;
    if (active !== null && active !== document.body && !active.closest('.menu')) return;
    const own = tracked ? root.current?.querySelector<HTMLElement>('button.tasks-tracker-button, .tasks-tracker-button .split-button__main') : null;
    const main = root.current?.querySelector<HTMLElement>('.split-button:not(.tasks-tracker-button) .split-button__main');
    const panel = root.current?.closest('.tasks-panel');
    const listed = elsewhere
      ? (panel?.querySelector<HTMLElement>('.tasks-list [aria-selected="true"]') ?? panel?.querySelector<HTMLElement>('.list-toolbar input'))
      : null;
    (own ?? main ?? listed ?? fallback())?.focus();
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

export function TaskActions({ task, configUnreadable, context: state, session, starting, plain, seh, tasks, refusedFor = null, onRun, onInsertPrompt, tracker, onRemove, onOpenSession, onShowLog, focusFallback }: Props) {
  const id = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const { context, failed } = state;
  const workspaceMenu = useMenu();
  const elsewhereMenu = useMenu();
  // What the workspace being picked will run.
  const [choice, setChoice] = useState<{ skill: SehSkill; mode: TaskMode } | null>(null);
  const workspaces = context?.workspaces ?? [];
  const { actions, none } = taskActions(task, configUnreadable, actionPlace(state, session, starting, plain, seh));
  // An unready task (127) offers "Plan it" alone: nothing about building or checking is said.
  const unready = actions.some((a) => a.skill === 'planit');
  const insert = session === null || unready ? null : { label: STRINGS.tasks.insert, reason: noPrompt(task, plain, refusedFor) };
  const lines = reasonLines(insert === null ? actions : [...actions, insert]);
  useKeptFocus(root, [workspaceMenu, elsewhereMenu], focusFallback);
  // A task that gets into progress under an open menu (130): what was opened for "Do it" closes, with focus on "Resume".
  const resume = actions.some((a) => a.resume);
  const resumed = useRef(resume);
  const toResume = useRef(false);
  useEffect(() => {
    const became = resume && !resumed.current;
    resumed.current = resume;
    if (became && (elsewhereMenu.isOpen || (workspaceMenu.isOpen && choice?.skill === 'doit'))) {
      toResume.current = true;
      elsewhereMenu.close(false);
      workspaceMenu.close(false);
    } else if (toResume.current && !elsewhereMenu.isOpen && !workspaceMenu.isOpen) {
      toResume.current = false;
      root.current?.querySelector<HTMLElement>('.tasks-resume .split-button__main')?.focus();
    }
  });
  // The actions that only the session's start directory disables (112).
  const elsewhere = actions.filter((a) => a.reason?.kind === 'elsewhere');
  const changed = task.changes.length > 0;
  // Said beside "Check it", which is all a task offers while its log is not read (107).
  const unread =
    task.logUnread === null || !actions.some((a) => a.skill === 'checkit')
      ? null
      : task.logUnread === 'tracker'
        ? STRINGS.tasks.logNotReadTracker(task.tracker?.name ?? '')
        : STRINGS.tasks.logNotReadFile;
  const logLine = unready ? null : changed ? STRINGS.tasks.changedLine : unread;
  // A project without git (123): the agent edits its directory, which no worktree separates.
  const noRepo = seh?.noRepo;
  const builds = (skill: SehSkill): boolean => skill === 'runit' || skill === 'doit';
  const noRepoLine =
    noRepo !== undefined && actions.some((a) => builds(a.skill) && a.reason === null) ? STRINGS.tasks.sehNoRepoLine(noRepo.path) : null;
  // Two tasks in one checkout (109): only before "Run it" and "Do it", and only without seh or without git.
  const warns = (plain || noRepo !== undefined) && actions.some((a) => builds(a.skill));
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
      : noRepo !== undefined
        ? shared.more === 0
          ? STRINGS.tasks.sharedDirectory(shared.first.name, shared.first.taskKey, noRepo.path)
          : STRINGS.tasks.sharedDirectoryMore(shared.first.name, shared.first.taskKey, shared.more, noRepo.path)
        : shared.more === 0
        ? STRINGS.tasks.sharedCheckout(shared.first.name, shared.first.taskKey)
        : STRINGS.tasks.sharedCheckoutMore(shared.first.name, shared.first.taskKey, shared.more);
  const sharedDetail = (workspaceId: string): { detail?: string } => {
    const found = shared === null && choice !== null && builds(choice.skill) ? places.find((p) => p.id === workspaceId)?.found : null;
    return found ? { detail: STRINGS.tasks.sharedCheckoutItem(found.first.name, found.first.taskKey) } : {};
  };
  // The ids in the order the lines are shown.
  const describedBy = (text: string | undefined, skill?: SehSkill, resuming = false): string | undefined => {
    const index = lines.findIndex((l) => l.text === text);
    const described = skill !== undefined && logLine !== null && (changed || skill === 'checkit');
    const sharing = skill !== undefined && builds(skill) && sharedText !== null;
    const edits = skill !== undefined && builds(skill) && noRepoLine !== null;
    return [resuming ? `${id}-resume` : null, described ? `${id}-log` : null, edits ? `${id}-norepo` : null, index < 0 ? null : `${id}-${index}`, sharing ? `${id}-shared` : null].filter(Boolean).join(' ') || undefined;
  };
  // A task opened by key that got local files keeps the sessions linked to its key.
  const sessions = context?.sessions.filter((s) => s.taskKey === task.key || s.taskKey === task.tracker?.key) ?? [];

  const startIn = (skill: SehSkill, mode: TaskMode, workspace: (typeof workspaces)[number]): void =>
    onRun({ task, skill, mode, workspaceId: workspace.id, ...(workspace.projectId === undefined ? {} : { projectId: workspace.projectId }) });

  function choose(skill: SehSkill, mode: TaskMode, opener: HTMLElement, group: HTMLElement, newSession = session === null): void {
    if (!newSession) onRun({ task, skill, mode, workspaceId: null });
    else if (workspaces.length === 1) startIn(skill, mode, workspaces[0]);
    else if (workspaces.length > 1) {
      setChoice({ skill, mode });
      workspaceMenu.openAtElement(group, opener);
    }
  }

  // Those not checked for want of consent are said apart, with the projects to choose, in registry order (114).
  const blocked = isFinished(task) || unready ? [] : (task.blockedDepends ?? []);
  const unchecked = isFinished(task) || unready ? [] : task.unreadDepends.filter((name) => !blocked.some((b) => b.name === name));
  // Said, not a reason: it disables nothing (112).
  const unmerged = !plain && actions.some((a) => builds(a.skill)) ? (task.unmergedDepends ?? []) : [];
  const trackers = [...new Set(blocked.map((b) => b.tracker))];
  const sentences = [
    unchecked.length === 0 ? null : STRINGS.tasks.couldNotCheck(unchecked),
    blocked.length === 0
      ? null
      : STRINGS.tasks.blockedDepends(
          blocked.map((b) => b.name),
          trackers.length === 1 ? trackers[0] : STRINGS.tasks.theirTrackers,
          (seh?.projects ?? []).map((p) => p.name).filter((name) => blocked.some((b) => b.project === name)),
        ),
    unmerged.length === 0 ? null : STRINGS.tasks.mergeNotChecked(unmerged),
  ].filter((s): s is string => s !== null);
  // One plain sentence has no period; the blocked one holds two.
  const dependencyLine = sentences.length > 1 || blocked.length > 0 ? sentences.map((s) => `${s}.`).join(' ') : (sentences[0] ?? '');
  if (actions.length === 0 && none === null && insert === null && sessions.length === 0 && !tracker && !onRemove && dependencyLine === '' && !changed) return null;
  return (
    <>
      <div ref={root} className="tasks-actions">
        <div className="tasks-actions__row">
          {none === null ? null : <span className="tasks-actions__none">{none}</span>}
          {actions.map(({ skill, label, reason, resume: resumes }, index) => (
            <SplitButton
              key={skill}
              label={label}
              moreLabel={STRINGS.tasks.moreOptions(label)}
              primary={index === 0 && !resumes}
              className={resumes ? 'tasks-resume' : undefined}
              softDisabled={reason !== null}
              describedBy={describedBy(reason?.text, skill, resumes)}
              items={[
                { key: 'critical', label: STRINGS.tasks.withCritical(label) },
                { key: 'autonomous', label: STRINGS.tasks.autonomously(label), danger: true, separatorBefore: true },
              ]}
              onChoose={(key, opener, group) => choose(skill, key === 'critical' || key === 'autonomous' ? key : 'interactive', opener, group)}
            />
          ))}
          {insert === null ? null : (
            <Button type="button" compact className="tasks-insert" softDisabled={insert.reason !== null} aria-describedby={describedBy(insert.reason?.text)} onPress={onInsertPrompt}>
              {insert.label}
            </Button>
          )}
          {onRemove === undefined ? null : (
            <Button type="button" compact onPress={onRemove}>
              {STRINGS.tasks.removeFromList}
            </Button>
          )}
          <SessionsLink sessions={sessions} currentId={session?.id} onOpen={onOpenSession} />
          {tracker === undefined ? null : <TrackerButton {...tracker} />}
        </div>
        {!resume ? null : (
          <p id={`${id}-resume`} className="tasks-actions__reason">
            {STRINGS.tasks.resumeLine}
          </p>
        )}
        {logLine === null ? null : (
          <p id={`${id}-log`} className="tasks-actions__reason">
            {logLine}
          </p>
        )}
        {noRepoLine === null ? null : (
          <p id={`${id}-norepo`} className="tasks-actions__reason">
            {noRepoLine}
          </p>
        )}
        {lines.map(({ line }, index) => (
          <p key={line} id={`${id}-${index}`} className="tasks-actions__reason">
            {line}
          </p>
        ))}
        {elsewhere.length === 0 ? null : (
          <>
            <Button
              type="button"
              compact
              className="tasks-elsewhere"
              softDisabled={workspaces.length === 0}
              aria-describedby={[resume ? `${id}-resume` : null, workspaces.length === 0 ? `${id}-nowhere` : null].filter(Boolean).join(' ') || undefined}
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
        {sharedText === null ? null : (
          <p id={`${id}-shared`} className="tasks-actions__warning">
            <Icon name="warning" />
            <span>{sharedText}</span>
          </p>
        )}
        {dependencyLine === '' ? null : <p className="tasks-actions__reason">{dependencyLine}</p>}
        <Menu
          menu={workspaceMenu}
          label={STRINGS.tasks.newSessionIn}
          header={<p className="menu__hint" aria-hidden="true">{STRINGS.tasks.newSessionIn}</p>}
          items={workspaces.map((w) => ({
            key: w.id,
            label: w.name,
            ...sharedDetail(w.id),
            onSelect: () => {
              if (choice !== null) startIn(choice.skill, choice.mode, w);
            },
          }))}
        />
        <Menu
          menu={elsewhereMenu}
          label={STRINGS.tasks.runInNewSession}
          items={elsewhere.flatMap(({ skill, label }, index) => {
            const item = (mode: TaskMode, text: string, extra: { danger?: boolean; separatorBefore?: boolean } = {}) => ({
              key: `${skill}:${mode}`,
              label: text,
              ...extra,
              onSelect: () => {
                const opener = root.current?.querySelector<HTMLElement>('.tasks-elsewhere');
                if (opener) choose(skill, mode, opener, opener, true);
              },
            });
            return [
              item('interactive', label, { separatorBefore: index > 0 }),
              item('critical', STRINGS.tasks.withCritical(label)),
              item('autonomous', STRINGS.tasks.autonomously(label), { danger: true, separatorBefore: true }),
            ];
          })}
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
