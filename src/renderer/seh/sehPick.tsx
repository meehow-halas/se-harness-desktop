import { useEffect, useRef, useState } from 'react';
import type { ShellScopeDto } from '../../shared/api';
import type { SehPlaceDto } from '../../shared/sehTasks';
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
  return {
    state: 'ready',
    project,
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

// The view whose content last had focus, so a panel replaced by a switch never leaves focus on the document body.
let focusedView: string | null = null;
function followFocus(e: FocusEvent): void {
  const target = e.target instanceof Element ? e.target : null;
  // The open list of a select lies outside its view.
  if (target === null || target.closest('.list-popover') !== null) return;
  focusedView = target.closest('[data-seh-view]')?.getAttribute('data-seh-view') ?? null;
}
if (typeof document !== 'undefined') document.addEventListener('focusin', followFocus);

// Forgets what was remembered about the views, between tests.
export function resetSehViews(): void {
  places.clear();
  lastShown.clear();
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
