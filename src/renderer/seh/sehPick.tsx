import { useEffect, useRef, useState } from 'react';
import type { ShellScopeDto } from '../../shared/api';
import type { SehPlaceDto, SehRepoState } from '../../shared/sehTasks';
import { STRINGS } from '../projects/strings';
import type { SehTaskContextState, SehTasksState } from '../tasks/useSehTasks';
import { Button } from '../ui/Button';
import { Select } from '../ui/Forms';

// What Changes, Files, Worktrees and the Terminal know about the seh project of their view (113). The choice is the one
// of the Tasks tab (111). null: the view is not in a seh directory and behaves as before.

export interface SehProjectPick {
  state: 'ready';
  project: string;
  // The registry's projects, in registry order.
  names: string[];
  // Whether the view's directory belongs to the seh directory's own repository.
  ownRepo: boolean;
  // Whether Files shows the view's own directory, else the project's.
  filesOwn: boolean;
  dirs: Record<string, string>;
  // The projects without git (123).
  noRepo?: string[];
  // The view's own directory and the nearest project that holds it (124).
  own?: string;
  nearest?: string | null;
  // Changes when a repository comes to or goes from a project or the seh directory (124).
  signal?: string;
  choose(name: string): void;
  // The task this session works on, when it is one of another project (112).
  named: { task: string; project: string } | null;
}

export interface SehRegistryPick {
  state: 'registry';
  text: string;
  action: string;
  alert: boolean;
  ownRepo: boolean;
  refresh(): void;
}

export type SehPick = SehProjectPick | SehRegistryPick | { state: 'loading' } | null;

// The last answer per view, so a view seen before knows at once which kind it is.
const places = new Map<string, SehPlaceDto | null>();

export function useSehPick(scope: ShellScopeDto | null, tasks: SehTasksState, context: SehTaskContextState): SehPick {
  const key = scope === null ? null : `${scope.kind}:${scope.id}`;
  const kind = scope?.kind;
  const id = scope?.id;
  const [, setRead] = useState(0);
  const { snapshot } = tasks;
  const reader = typeof window.seh?.tasks?.place === 'function';

  useEffect(() => {
    if (kind === undefined || id === undefined || key === null || !reader) return;
    let cancelled = false;
    const done = (place: SehPlaceDto | null): void => {
      if (cancelled) return;
      places.set(key, place);
      setRead((n) => n + 1);
    };
    window.seh.tasks.place({ kind, id }).then(
      (place) => done(place ?? null),
      () => done(null),
    );
    return () => {
      cancelled = true;
    };
    // A new snapshot may carry a changed registry.
  }, [key, kind, id, snapshot, reader]);

  // A view left takes what it knew about its repository with it: a later change is not told as news.
  useEffect(() => {
    if (key === null) return;
    return () => {
      seen.delete(key);
      changes.delete(key);
    };
  }, [key]);

  if (key === null || !reader) return null;
  const place = places.get(key);
  if (place === null) return null;
  const seh = snapshot?.state === 'ok' ? snapshot.seh : undefined;
  if (place === undefined || seh === undefined) return { state: 'loading' };
  if (seh.registry !== null) {
    const { kind: what, reason, setup } = seh.registry;
    const empty = what === 'empty';
    return {
      state: 'registry',
      text: empty ? STRINGS.tasks.sehEmptyRegistry(setup) : STRINGS.tasks.sehBadRegistry(reason, setup),
      action: empty ? STRINGS.tasks.refreshShort : STRINGS.tasks.retry,
      alert: !empty,
      ownRepo: place.ownRepo,
      refresh: () => void tasks.refresh(),
    };
  }
  const project = seh.project;
  if (project === null || place.filesOwn[project] === undefined) return { state: 'loading' };
  const names = seh.projects.map((p) => p.name);
  const last = context.context?.seh?.named ?? null;
  noteRepository(key, project, place.repos?.[project], place.dirs[project]);
  return {
    state: 'ready',
    project,
    own: place.own,
    nearest: place.nearest,
    signal: place.repos === undefined ? undefined : JSON.stringify([place.repos, place.rootRepo]),
    names,
    ownRepo: place.ownRepo,
    filesOwn: place.filesOwn[project],
    dirs: place.dirs,
    noRepo: seh.projects.filter((p) => p.noRepo).map((p) => p.name),
    choose: tasks.choose,
    named: scope?.kind === 'session' && !tasks.switching && last !== null && last.project !== project && names.includes(last.project) ? { task: `${last.project}/${last.key}`, project: last.project } : null,
  };
}

// The scope a panel asks the main process with: it names the shown project.
export function projectScope(scope: ShellScopeDto, pick: SehPick): ShellScopeDto {
  return pick?.state === 'ready' ? { kind: scope.kind, id: scope.id, project: pick.project } : { kind: scope.kind, id: scope.id };
}

// The project on screen, for the outcome of an action that ends after a switch.
let onScreen: { view: string; project: string } | null = null;
export function setProjectOnScreen(next: { view: string; project: string } | null): void {
  onScreen = next;
}
export function isProjectOnScreen(view: string, project: string): boolean {
  return onScreen !== null && onScreen.view === view && onScreen.project === project;
}

// How the outcome of an action is said when its project is no longer shown; the app's toasts.
let toast: (text: string) => void = () => undefined;
export function setOutcomeToast(next: (text: string) => void): void {
  toast = next;
}
export function sayOutcome(text: string): void {
  toast(text);
}

// The project each view last showed, and a switch whose announcement still waits for the new data.
const lastShown = new Map<string, string>();
const toAnnounce = new Map<string, string>();
export function takeShownAnnouncement(view: string): string | null {
  const name = toAnnounce.get(view);
  if (name === undefined) return null;
  toAnnounce.delete(view);
  return STRINGS.tasks.sehShowingProject(name);
}

// The last control of the side pane that had focus (124).
let focused: HTMLElement | null = null;
// The view whose content last had focus, so a panel replaced by a switch never leaves focus on the document body.
let focusedView: string | null = null;
function followFocus(e: FocusEvent): void {
  const target = e.target instanceof Element ? e.target : null;
  // The open list of a select lies outside its view.
  if (target === null || target.closest('.list-popover') !== null) return;
  focusedView = target.closest('[data-seh-view]')?.getAttribute('data-seh-view') ?? null;
  focused = target instanceof HTMLElement && target.closest('.side-pane, [data-seh-view]') !== null ? target : null;
}
// A control that goes away with a repository hands focus to the view's Worktree or Directory select, else to the
// project select, else to the selected tab (124). Focus that is elsewhere stays.
const FALLBACKS = ['.worktree-select:not(.seh-project) button.select__trigger:not(:disabled)', '.seh-project button.select__trigger', '[role="tab"][aria-selected="true"]'];
// The panels read their lists again after the signal, so a control may go a little later.
const SETTLE_MS = 3000;

export function useRepoFocus(signal: string | undefined): void {
  const last = useRef(signal);
  useEffect(() => {
    const before = last.current;
    last.current = signal;
    if (before === undefined || signal === undefined || before === signal) return;
    const move = (): void => {
      const active = document.activeElement;
      if (focused === null || focused.isConnected || (active !== null && active !== document.body)) return;
      focused = null;
      const pane: ParentNode = document.querySelector('.side-pane') ?? document;
      for (const selector of FALLBACKS) {
        const next = pane.querySelector<HTMLElement>(selector);
        if (next !== null) return next.focus();
      }
    };
    move();
    const observer = new MutationObserver(move);
    observer.observe(document.body, { childList: true, subtree: true });
    const timer = setTimeout(() => observer.disconnect(), SETTLE_MS);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [signal]);
}
if (typeof document !== 'undefined') document.addEventListener('focusin', followFocus);

// The repository of the shown project of each view, and a change of it that no panel has said yet (124).
export interface RepoChange {
  project: string;
  // The project now has a repository.
  has: boolean;
  dir: string;
}
const seen = new Map<string, { project: string; has: boolean }>();
const changes = new Map<string, RepoChange & { at: number }>();
// A change nothing shown has said by then is no news any more.
const NEWS_MS = 5000;

function noteRepository(view: string, project: string, repo: SehRepoState | undefined, dir: string): void {
  // While the directory cannot be used, nothing is known to have changed.
  if (repo === undefined || repo === 'problem') return;
  const has = repo === 'git';
  const before = seen.get(view);
  seen.set(view, { project, has });
  if (before !== undefined && before.project === project && before.has !== has) changes.set(view, { project, has, dir, at: Date.now() });
}

// The change of `project` to announce in this view, once. None when the chosen `worktree` goes with the repository:
// "Worktree not available" is then all that is said. `list`: the state of the list shown; only the change it shows.
export function takeRepoAnnouncement(view: string, project: string | undefined, worktree: string | null, list?: { state: string | undefined }): RepoChange | null {
  const change = changes.get(view);
  if (change === undefined) return null;
  if (list !== undefined && list.state !== (change.has ? 'ok' : 'project-plain')) return null;
  changes.delete(view);
  const old = Date.now() - change.at > NEWS_MS;
  const gone = !change.has && worktree !== null && worktree !== change.dir;
  return old || gone || change.project !== project ? null : change;
}

export function dropRepoAnnouncement(view: string): void {
  changes.delete(view);
}

// What a view says when a panel is remounted by the choice that it announces (124).
const queued = new Map<string, string>();
export function queueAnnouncement(view: string, text: string): void {
  queued.set(view, text);
}
export function takeQueuedAnnouncement(view: string): string | null {
  const text = queued.get(view) ?? null;
  queued.delete(view);
  return text;
}

// Forgets what was remembered about the views, between tests.
export function resetSehViews(): void {
  places.clear();
  lastShown.clear();
  seen.clear();
  changes.clear();
  queued.clear();
  focused = null;
  toAnnounce.clear();
  focusedView = null;
  onScreen = null;
  toast = () => undefined;
}

export function ProjectSelect({
  view,
  pick,
  counts,
  onOpen,
}: {
  // `kind:id` of the view.
  view: string;
  pick: SehProjectPick;
  // Uncommitted files per project (Changes only).
  counts?: Record<string, number | null>;
  onOpen?(): void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const before = lastShown.get(view);
    lastShown.set(view, pick.project);
    if (before === undefined || before === pick.project) return;
    toAnnounce.set(view, pick.project);
    const moved = setTimeout(() => {
      const active = document.activeElement;
      if ((active === null || active === document.body) && focusedView === view) ref.current?.querySelector<HTMLElement>('button.select__trigger')?.focus();
    }, 0);
    return () => clearTimeout(moved);
  }, [view, pick.project]);
  if (pick.names.length < 2) return null;
  const count = counts?.[pick.project];
  const lacking = (name: string): boolean => pick.noRepo?.includes(name) === true;
  const mark = { text: STRINGS.tasks.sehNoRepo, spoken: STRINGS.tasks.sehNoRepo };
  return (
    <div className="worktree-select seh-project" ref={ref}>
      <span className="worktree-select__label" aria-hidden="true">
        {STRINGS.tasks.sehProject}
      </span>
      <Select
        id={`seh-project-${view}`}
        label={STRINGS.tasks.sehProject}
        hideLabel
        className="worktree-select__control"
        selectedKey={pick.project}
        triggerTitle={lacking(pick.project) ? `${pick.project} · ${mark.text}` : count ? `${pick.project} · ${STRINGS.tasks.sehChanged(count).text}` : pick.project}
        wrapOptions
        options={pick.names.map((name) => {
          const n = counts?.[name];
          if (lacking(name)) return { id: name, label: name, detail: mark, detailKept: true };
          return { id: name, label: name, ...(n ? { detail: STRINGS.tasks.sehChanged(n) } : {}) };
        })}
        onSelectionChange={(name) => {
          if (name !== pick.project) pick.choose(name);
        }}
        onOpenChange={(open) => {
          if (open) onOpen?.();
        }}
      />
    </div>
  );
}

// "This session works on <project>/<key>." with "Show <project>" (112).
export function SehNamedNotice({ pick }: { pick: SehPick }) {
  if (pick?.state !== 'ready' || pick.named === null) return null;
  const { task, project } = pick.named;
  return (
    <div className="tasks-named">
      <p>{STRINGS.tasks.sessionWorksOn(task)}</p>
      <Button type="button" compact onPress={() => pick.choose(project)}>
        {STRINGS.tasks.showProject(project)}
      </Button>
    </div>
  );
}

// The registry's problem in place of a panel's content (113), with what follows it in Changes.
export function SehRegistryState({ pick, note = null }: { pick: SehRegistryPick; note?: string | null }) {
  return (
    <div className="changes-panel__state" role={pick.alert ? 'alert' : 'status'}>
      <p>{pick.text}</p>
      <Button type="button" compact onPress={pick.refresh}>
        {pick.action}
      </Button>
      {note === null ? null : <p>{note}</p>}
    </div>
  );
}
