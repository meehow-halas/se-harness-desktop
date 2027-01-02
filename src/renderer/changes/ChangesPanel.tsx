import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { ChangeDiffDto, ChangeEntryDto, ChangesSnapshotDto, ChangeActionResultDto, DiffLineDto } from '../../shared/changes';
import { changePathAbsolute, EMPTY_SNAPSHOT, sameComparison, UNCOMMITTED, type ComparisonDto } from '../../shared/changes';
import { commitPushReadyState, commitPushState, commitReadyState, commitState, expandAllPaths, pushState, type ActionState } from '../../shared/changes';
import type { ShellScopeDto } from '../../shared/api';
import { highlightCode } from '../files/codeHighlight';
import { STRINGS } from '../projects/strings';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Menu, useMenu, type MenuItem } from '../ui/Menu';
import { TextAreaField } from '../ui/Forms';
import { ChangesToolbar } from './ChangesToolbar';
import { ComparePicker } from './ComparePicker';
import { comparisonText, emptyText, goneText } from './compareText';
import { ListSearch } from '../find/ListSearchRow';
import { FIND_EVENT, FindBar, inFindField, inSearchField } from '../find/FindBar';
import { heldChanges, type HeldChanges } from '../heldContents';
import { filterChanges, normalizeQuery } from '../find/listSearch';
import { useKeptFocus } from '../ui/useKeptFocus';
import { cachedComparison, goneNotice, readComparison, saveComparison, setGoneNotice } from './comparisonStore';
import type { RefreshGate } from './refreshGate';
import { startRefreshPolling } from './refreshPolling';
import { takeListFocus } from './listFocus';

import { matchShortcut, platformOf } from '../../shared/shortcuts';
import { isMacPlatform } from '../terminal/chords';
import { applyStale, asInputStatus, checkStale, fileNoteCount, insertGate, isArtifactRef, isForeignNote, lineMarkers, refComparison, refFromLines, refInComparison, refLabel, type NoteRef, type ReviewNote } from '../../shared/reviewNotes';
import { insertTextFor, ReviewNotesBar } from '../notes/ReviewNotesBar';
import { NoteComposer } from '../notes/NoteComposer';
import { useNoteChipMenu } from '../notes/noteChipMenu';
import { mayOpenComposer } from '../notes/editorGuard';
import type { ComposerState, ReviewNotesApi } from '../notes/useReviewNotes';
import { viewScopeKey } from '../worktrees/viewKey';
import { changesExpanded, setChangesExpanded, listSearchText, setListSearchText } from '../worktrees/viewState';
import { ChosenWorktreeNote, WorktreeSelect, type ViewPlace } from '../worktrees/WorktreeSelect';
import { isProjectOnScreen, ProjectSelect, sayOutcome, SehNamedNotice, SehRegistryState, takeRepoAnnouncement, takeShownAnnouncement, type SehPick } from '../seh/sehPick';
import { moveCommitMessage, useCommitState, type ActionKind } from '../seh/commitState';
import { useProjectCounts } from '../seh/useCounts';
import { shortHead, type WorktreeEntryDto } from '../../shared/worktrees';

// The Changes pane (050): git changed files of the session's repository as an accordion, with a diff per item, in the
// comparison the user chose (104).
// Footer: Commit, Commit + Push and Push open a confirmation form (target branch and path, locked line, submit, cancel); the
// form takes its focus on Cancel (061 D11).
// Options menu: Collapse all / Expand all, also Shift+Left / Shift+Right anywhere in the pane. The list refreshes while
// the pane is shown; nothing runs when it is hidden.

type DiffState = { status: 'loading' } | { status: 'ready'; diff: ChangeDiffDto } | { status: 'error'; message: string };
type FormKind = 'commit' | 'commitPush' | 'push';

const COMPOSER_WIDTH = 320;
const COMPOSER_HEIGHT = 200;

function splitPath(path: string): { dir: string; name: string } {
  const slash = path.lastIndexOf('/');
  return slash < 0 ? { dir: '', name: path } : { dir: path.slice(0, slash + 1), name: path.slice(slash + 1) };
}

function countText(entry: ChangeEntryDto): string {
  if (entry.added === null || entry.removed === null) return '';
  return `+${entry.added} −${entry.removed}`;
}

function sameDiff(a: DiffState | undefined, b: ChangeDiffDto): boolean {
  return a !== undefined && a.status === 'ready' && JSON.stringify(a.diff) === JSON.stringify(b);
}

function markerOf(line: DiffLineDto): string {
  if (line.type === 'add') return '+';
  if (line.type === 'remove') return '-';
  if (line.type === 'hunk') return '@@';
  return ' ';
}

// One marker on a diff line: its position and what it says (058 markers).
export interface MarkerView {
  index: number;
  ids: string[];
  label: string;
  // The notes' numbers in the bar, shown on the marker.
  nums: number[];
}

function DiffBody({
  state,
  path,
  fileName,
  refreshShown,
  onRefresh,
  markers,
  strip,
  hot,
  onMarker,
  onMarkerHover,
  onMarkerEdit,
  onMarkerDelete,
}: {
  state: DiffState | undefined;
  path: string;
  fileName: string;
  refreshShown: boolean;
  onRefresh(): void;
  markers: MarkerView[];
  strip: Set<number>;
  // Lines of the note the pointer is on (a bar row or a marker): highlighted.
  hot: Set<number>;
  onMarker(ids: string[]): void;
  onMarkerHover(ids: string[]): void;
  onMarkerEdit(ids: string[]): void;
  onMarkerDelete(ids: string[]): void;
}) {
  // Leaving the diff (collapse, unmount) ends a marker hover it may have shown.
  useEffect(() => () => onMarkerHover([]), [onMarkerHover]);
  const chipMenu = useNoteChipMenu(onMarkerEdit, onMarkerDelete);
  if (state === undefined || state.status === 'loading') return <p className="changes-diff__state">{STRINGS.changes.loadingDiff}</p>;
  if (state.status === 'error') return <p data-unsearched="" className="changes-diff__state changes-diff__state--error">{STRINGS.changes.diffError(state.message)}</p>;
  const diff = state.diff;
  if (diff.kind === 'binary') return <p data-unsearched="" className="changes-diff__state">{STRINGS.changes.binary}</p>;
  if (diff.kind === 'large') return <p data-unsearched="" className="changes-diff__state">{STRINGS.changes.large(diff.size, diff.limit)}</p>;
  if (diff.lines.length === 0) return <p className="changes-diff__state">{STRINGS.changes.noDiff}</p>;
  const markerAt = new Map(markers.map((m) => [m.index, m]));
  return (
    <>
      {refreshShown ? (
        <Button compact className="changes-diff__refresh" onPress={onRefresh}>
          {STRINGS.review.changedRefresh}
        </Button>
      ) : null}
      <div className="changes-diff" role="group" aria-label={STRINGS.changes.diffOf(path)} tabIndex={0} data-find-diff={path}>
        {diff.lines.map((line: DiffLineDto, i: number) => {
          const marker = markerAt.get(i);
          return (
            <div
              key={i}
              className={`changes-diff__line changes-diff__line--${line.type}${strip.has(i) ? ' changes-diff__line--strip' : ''}${hot.has(i) ? ' changes-diff__line--hot' : ''}`}
              data-path={path}
              data-index={i}
            >
              <span className="changes-diff__gutter" aria-hidden="true">{line.oldLine ?? ''}</span>
              <span className="changes-diff__gutter" aria-hidden="true">{line.newLine ?? ''}</span>
              <span
                className="changes-diff__marker"
                onMouseEnter={marker !== undefined ? () => onMarkerHover(marker.ids) : undefined}
                onMouseLeave={marker !== undefined ? () => onMarkerHover([]) : undefined}
              >
                {marker !== undefined ? (
                  // The note marker takes the sign's cell on its line, so the number columns keep their alignment.
                  <Button
                    data-note-ids={marker.ids.join(' ')}
                    className="changes-diff__marker-button review-chip"
                    aria-label={marker.label}
                    title={marker.label}
                    onPress={() => onMarker(marker.ids)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      chipMenu.openAt(marker.ids, e.clientX, e.clientY, e.currentTarget);
                    }}
                  >
                    {marker.nums.join(',')}
                  </Button>
                ) : (
                  <span aria-hidden="true">{markerOf(line)}</span>
                )}
              </span>
              <span className="changes-diff__code" data-find-root={line.type === 'hunk' ? undefined : ''} dangerouslySetInnerHTML={{ __html: highlightCode(line.text, fileName) }} />
            </div>
          );
        })}
      </div>
      {chipMenu.element}
    </>
  );
}

// Names a diff line's text among all open diffs, so the current match stays current after a refresh.
function diffKey(root: HTMLElement): string {
  const line = root.closest<HTMLElement>('.changes-diff__line');
  return `${line?.dataset.path ?? ''}\0${line?.className.match(/--(add|del|context)/)?.[1] ?? ''}`;
}

const NO_PLAN = { markers: [] as MarkerView[], strip: new Set<number>(), hot: new Set<number>() };

function hasCommandModifier(e: { metaKey: boolean; ctrlKey: boolean; altKey: boolean }): boolean {
  return e.metaKey || e.ctrlKey || e.altKey;
}

function asNote(id: string, text: string, refs: NoteRef[], worktree: string | null): ReviewNote {
  return { id, text, refs, worktree };
}

// React Aria's Button does not forward aria-controls, aria-disabled or aria-describedby: they are set on the element here.
function setAttrs(el: HTMLElement | null, attrs: Record<string, string | undefined>): void {
  if (el === null) return;
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined) el.removeAttribute(name);
    else el.setAttribute(name, value);
  }
}

function reasonText(state: ActionState): string | undefined {
  return state.reason === null ? undefined : STRINGS.changes.reason[state.reason];
}

// `onReveal` (054): the file's absolute path, for the Files pane. The path button calls it; the row toggles only with its chevron.
// The text a reference is checked against (058 stale matching).
type SourceText = { kind: 'text'; lines: string[] } | { kind: 'missing' } | { kind: 'skip' };

export interface ChangesPanelProps {
  scope: ShellScopeDto;
  // The chosen worktree's path (061); null is the scope's root. The pane is remounted when it changes.
  worktree?: string | null;
  // Choosing a worktree in the select (061); the owner keeps it per session.
  onWorktreeChange?(path: string | null): void;
  // The alert of a chosen worktree that disappeared, and the reset it causes (061, D14); owned by the caller.
  vanishedNotice?: boolean;
  onWorktreeVanished?(): void;
  name: string;
  onReveal(absolutePath: string, ref?: NoteRef): void;
  // A note of the shared list is about an artifact (077): the owner opens it in the Artifacts pane.
  onOpenArtifact?(ref: NoteRef): void;
  // The session's review notes (058), shared with Files; the insertion text goes through onInsertText.
  notes: ReviewNotesApi;
  // The session's live status string, for the insertion gate.
  inputStatus: string | undefined;
  onInsertText(text: string): void;
  // A view in a seh directory (113): the scope then names the shown project.
  seh?: SehPick;
}

// One instance per view key (062): a new scope or worktree is a new mount, so no expansion of another view shows here.
export function ChangesPanel(props: ChangesPanelProps) {
  const { seh = null, name } = props;
  // Until the project is known, and without a usable registry, there is no repository to read.
  if (seh?.state === 'loading' || seh?.state === 'registry') {
    return (
      <div className="changes-panel" aria-label={STRINGS.changes.region(name)} data-seh-view={`${props.scope.kind}:${props.scope.id}`}>
        {seh.state === 'loading' ? (
          <p className="changes-panel__state" role="status">{STRINGS.changes.loading}</p>
        ) : (
          <SehRegistryState pick={seh} note={seh.ownRepo ? STRINGS.worktrees.sehDirGit : null} />
        )}
      </div>
    );
  }
  return <ChangesPanelBody key={viewScopeKey(props.scope, props.worktree ?? null)} {...props} />;
}

function ChangesPanelBody({ scope, worktree = null, onWorktreeChange, vanishedNotice = false, onWorktreeVanished, name, onReveal, onOpenArtifact, notes, inputStatus, onInsertText, seh = null }: ChangesPanelProps) {
  const pick = seh?.state === 'ready' ? seh : null;
  const project = scope.project;
  const view = `${scope.kind}:${scope.id}`;
  // The chosen comparison (104); null until the stored one is read. The ref is what a running read is checked against.
  const [comparison, setComparison] = useState<ComparisonDto | null>(() => cachedComparison(scope.id, worktree, project));
  const comparisonRef = useRef<ComparisonDto | null>(comparison);
  // What the view showed last (137), unless that list is for another comparison than the chosen one.
  const [cached] = useState<HeldChanges | null>(() => {
    const last = heldChanges.get(viewScopeKey(scope, worktree));
    return last !== undefined && comparison !== null && sameComparison(last.of, comparison) ? last : null;
  });
  // The last read and the comparison it is for.
  const [held, setHeld] = useState<{ of: ComparisonDto; snap: ChangesSnapshotDto } | null>(() => (cached !== null && comparison !== null ? { of: comparison, snap: cached.snap } : null));
  // A read of this visit has ended. Until then the git actions wait: the shown list may be old.
  const [visitRead, setVisitRead] = useState(false);
  // The last read whatever its list compares: the repository's state, for the header, the menu and the actions.
  const last = held?.snap ?? null;
  // The read of the shown comparison: null while it is loading.
  const snap = held !== null && held.of === comparison ? held.snap : null;
  const [notice, setNotice] = useState(() => goneNotice(viewScopeKey(scope, worktree)));
  // A choice was made and its result is not announced yet.
  const announceChoice = useRef(false);
  // The open composer is held by the notes owner, so it comes back after a switch of pane kind.
  const composing = notes.composer;
  const setComposing = notes.setComposer;
  // The unfinished note text is held by the notes owner, so it survives a pane switch.
  const draft = notes.draft;
  const setDraft = notes.setDraft;
  const [selectionActive, setSelectionActive] = useState(false);
  // The find field of the open diffs (120), with the diff it was asked for in.
  const [find, setFind] = useState<{ signal: number; origin: HTMLElement | null } | null>(null);
  const [changedWhileFrozen, setChangedWhileFrozen] = useState<Set<string>>(() => new Set());
  const [barWarning, setBarWarning] = useState<{ text: string; tone: 'blocked' | 'warning' } | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  useKeptFocus(panelRef);
  const composingRef = useRef<ComposerState | null>(null);
  composingRef.current = composing;
  const openComposerRef = useRef<() => Promise<void>>(async () => undefined);
  openComposerRef.current = openComposer;
  const frozenRef = useRef(false);
  const [focusReq, setFocusReq] = useState<{ ids: string[]; token: number; edit?: boolean } | null>(null);
  const [hoverIds, setHoverIds] = useState<string[]>([]);
  // Stable: DiffBody's cleanup depends on it. A no-op clear keeps the same state, so no re-render.
  const hoverChange = useCallback((ids: string[]) => setHoverIds((prev) => (ids.length === 0 && prev.length === 0 ? prev : ids)), []);
  const focusToken = useRef(0);
  const [jumpRefs, setJumpRefs] = useState<NoteRef[]>([]);
  const jumpMenu = useMenu();
  const notesRef = useRef<ReviewNote[]>(notes.state.notes);
  notesRef.current = notes.state.notes;
  // The files expanded in this view are remembered per view key (062); a path no longer listed is dropped by refresh.
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(changesExpanded(viewScopeKey(scope, worktree))));
  const [diffs, setDiffs] = useState<Record<string, DiffState>>(() => ({ ...cached?.diffs }));
  const [announce, setAnnounce] = useState('');
  const [capNote, setCapNote] = useState<string | null>(null);
  const [focusIndex, setFocusIndex] = useState(0);
  const searchKey = `changes:${viewScopeKey(scope, worktree)}`;
  const [query, setQueryState] = useState(() => listSearchText(searchKey));
  function setQuery(text: string): void {
    setListSearchText(searchKey, text);
    setQueryState(text);
    setFocusIndex(0);
  }
  const baseId = useId();
  const headers = useRef<Array<HTMLButtonElement | null>>([]);
  const optionsTrigger = useRef<HTMLButtonElement | null>(null);
  const compareTrigger = useRef<HTMLButtonElement | null>(null);
  const expandedRef = useRef(expanded);
  const diffsRef = useRef(diffs);
  const countRef = useRef<number | null>(null);
  const gateRef = useRef<RefreshGate | null>(null);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const scopeKey = viewScopeKey(scope, worktree);
  // The worktree entry the select shows (061): the target line of the commit and push form.
  const [viewEntry, setViewEntry] = useState<WorktreeEntryDto | null>(null);
  const [viewPlace, setViewPlace] = useState<ViewPlace | undefined>(undefined);
  const commit = useCommitState(scopeKey, project !== undefined);
  const { message, form, busy, error: actionError } = commit.state;
  const setMessage = (next: string): void => commit.set({ message: next });
  // A repository came or went (124): read now, not at the next poll.
  const signal = pick?.signal;
  const lastSignal = useRef(signal);
  useEffect(() => {
    const before = lastSignal.current;
    lastSignal.current = signal;
    if (before !== undefined && before !== signal) gateRef.current?.request();
  }, [signal]);
  const { counts, reload: recount } = useProjectCounts(scope, pick !== null && pick.names.length > 1);
  const menuState = useMenu();

  useEffect(() => {
    expandedRef.current = expanded;
    setChangesExpanded(scopeKey, [...expanded]);
  }, [expanded, scopeKey]);
  useEffect(() => {
    diffsRef.current = diffs;
  }, [diffs]);
  // What a return shows first (137): the last list that was read without an error, and the diffs of its expanded files.
  useEffect(() => {
    if (held === null || held.of !== comparison || held.snap.state === 'error') return;
    const ready: HeldChanges['diffs'] = {};
    for (const path of expanded) {
      const diff = diffs[path];
      if (diff?.status === 'ready') ready[path] = diff;
    }
    heldChanges.set(scopeKey, { of: held.of, snap: held.snap, diffs: ready });
  }, [held, comparison, diffs, expanded, scopeKey]);

  // Frozen while a note field is open or text is selected in the pane (058): diffs keep their content. When it
  // unfreezes, the diffs refresh by themselves.
  useEffect(() => {
    const onSelection = () => {
      const sel = window.getSelection();
      // Typing in the find field does not release the held diffs (120).
      if (inFindField()) return;
      const inside = sel !== null && !sel.isCollapsed && sel.anchorNode !== null && panelRef.current?.contains(sel.anchorNode) === true;
      setSelectionActive(inside);
    };
    document.addEventListener('selectionchange', onSelection);
    return () => document.removeEventListener('selectionchange', onSelection);
  }, []);
  useEffect(() => {
    const panel = panelRef.current;
    if (panel === null) return;
    const open = (e: Event): void => {
      const origin = e.target instanceof Element ? e.target.closest<HTMLElement>('.changes-diff') : null;
      setFind((f) => ({ signal: (f?.signal ?? 0) + 1, origin: f === null ? origin : f.origin }));
    };
    panel.addEventListener(FIND_EVENT, open);
    return () => panel.removeEventListener(FIND_EVENT, open);
  }, []);
  const wasFrozen = useRef(false);
  useEffect(() => {
    const frozen = composing !== null || selectionActive;
    frozenRef.current = frozen;
    if (wasFrozen.current && !frozen) {
      setChangedWhileFrozen(new Set());
      gateRef.current?.request();
    }
    wasFrozen.current = frozen;
  }, [composing, selectionActive]);

  // The stored comparison is read once per mount; a choice made meanwhile wins.
  const storedRead = useRef<Promise<void> | null>(null);
  function readStored(): Promise<void> {
    storedRead.current ??= readComparison(scope.id, worktree, project).then((stored) => {
      if (comparisonRef.current === null) applyComparison(stored);
    });
    return storedRead.current;
  }
  useEffect(() => {
    void readStored();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Shows another comparison: no list and no diff of the previous one stays. The expanded paths stay for the new list.
  function applyComparison(next: ComparisonDto): void {
    setFind(null);
    comparisonRef.current = next;
    setComparison(next);
    diffsRef.current = {};
    setDiffs({});
    setChangedWhileFrozen(new Set());
    setCapNote(null);
    countRef.current = null;
    // An open note field stays where it is: its line is not in the new list.
    const c = composingRef.current;
    if (c !== null) setComposingRef.current({ ...c, anchor: null, headerIndex: -1 });
  }

  function showNotice(text: string | null): void {
    setGoneNotice(scopeKey, text);
    setNotice(text);
  }

  function choose(next: ComparisonDto): void {
    showNotice(null);
    if (comparisonRef.current !== null && sameComparison(comparisonRef.current, next)) return;
    announceChoice.current = true;
    applyComparison(next);
    void saveComparison(scope.id, worktree, next, project);
    gateRef.current?.now();
  }

  // One refresh: the list, then the expanded diffs that changed. Runs are serialized by the gate.
  const refreshRun = useMemo(
    () => async () => {
      const target = scopeRef.current;
      await readStored();
      let shown = comparisonRef.current ?? UNCOMMITTED;
      let next: ChangesSnapshotDto;
      try {
        next = await window.seh.changes.status(target, worktree, shown);
      } catch (err) {
        next = { ...EMPTY_SNAPSHOT, state: 'error', message: err instanceof Error ? err.message : String(err) };
      }
      // Another comparison was chosen meanwhile (its own run follows), or the pane is gone.
      if (comparisonRef.current !== shown || gateRef.current === null) return;
      if (next.gone !== null) {
        showNotice(goneText(next.gone, shown, next.defaultBase));
        shown = next.gone.next;
        applyComparison(shown);
        void saveComparison(target.id, worktree, shown, target.project);
      }
      setHeld({ of: shown, snap: next });
      setVisitRead(true);
      // A project switch is announced with its data, or with why it could not be read (113).
      const switched = takeShownAnnouncement(`${target.kind}:${target.id}`);
      if (switched !== null) {
        const problem =
          next.state === 'error'
            ? STRINGS.changes.error(next.message ?? '')
            : next.problem !== undefined
              ? STRINGS.tasks.sehDirectoryError(next.problem)
              : next.state === 'project-plain'
                ? `${switched}. ${STRINGS.tasks.sehNoRepoChanges(target.project ?? '', next.message)}`
                : null;
        setAnnounce(problem ?? switched);
      }
      // A repository that came or went (124), said with the list that shows it.
      const change = takeRepoAnnouncement(`${target.kind}:${target.id}`, target.project, worktree, next);
      if (change !== null) setAnnounce(change.has ? STRINGS.worktreeView.repositoryAdded(change.project) : STRINGS.tasks.sehNoRepoChanges(change.project, next.message));
      if (next.state !== 'ok') return;
      const count = next.entries.length;
      if (announceChoice.current) {
        const result = next.issue === null ? STRINGS.changes.count(count) : emptyText(next, shown);
        setAnnounce(STRINGS.changes.compare.showing(comparisonText(shown, next.defaultBase), result));
      } else if (change === null && countRef.current !== null && countRef.current !== count) setAnnounce(STRINGS.changes.count(count));
      announceChoice.current = false;
      countRef.current = count;
      const present = new Set(next.entries.map((e) => e.path));
      const kept = new Set([...expandedRef.current].filter((p) => present.has(p)));
      if (kept.size !== expandedRef.current.size) {
        expandedRef.current = kept;
        setExpanded(kept);
      }
      for (const entry of next.entries) {
        if (!expandedRef.current.has(entry.path)) continue;
        await loadDiff(entry, target, true);
        if (comparisonRef.current !== shown) return;
      }
      await checkOpenNotes(next.top);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const runRef = useRef(refreshRun);
  runRef.current = refreshRun;

  // Refresh while the pane is mounted (it is unmounted when Changes is hidden, which stops every timer below).
  useEffect(() => {
    countRef.current = null;
    const polling = startRefreshPolling(() => runRef.current());
    gateRef.current = polling.gate;
    return () => {
      polling.stop();
      gateRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey]);

  // Loads one file's diff. A refresh only replaces the shown diff when its content changed (no flicker).
  async function loadDiff(entry: ChangeEntryDto, target: ShellScopeDto, quiet: boolean): Promise<void> {
    const wanted = comparisonRef.current;
    if (wanted === null) return;
    if (!quiet) setDiffs((d) => ({ ...d, [entry.path]: { status: 'loading' } }));
    try {
      const diff = await window.seh.changes.diff(target, entry.path, entry.origPath, entry.untracked, worktree, wanted);
      // A diff of the previous comparison never shows under the new one (104).
      if (comparisonRef.current !== wanted) return;
      if (quiet && sameDiff(diffsRef.current[entry.path], diff)) return;
      // While a selection or a note field holds the diffs, a changed file only shows "Changed, refresh" (058).
      if (quiet && frozenRef.current && diffsRef.current[entry.path]?.status === 'ready') {
        setChangedWhileFrozen((s) => new Set(s).add(entry.path));
        return;
      }
      setDiffs((d) => ({ ...d, [entry.path]: { status: 'ready', diff } }));
    } catch (err) {
      if (comparisonRef.current !== wanted) return;
      setDiffs((d) => ({ ...d, [entry.path]: { status: 'error', message: err instanceof Error ? err.message : String(err) } }));
    }
  }

  function entryFor(path: string): ChangeEntryDto | undefined {
    return snap?.entries.find((e) => e.path === path);
  }

  function setOpen(path: string, open: boolean): void {
    const next = new Set(expandedRef.current);
    if (open) next.add(path);
    else next.delete(path);
    expandedRef.current = next;
    setExpanded(next);
    const entry = entryFor(path);
    if (open && entry !== undefined && diffsRef.current[path]?.status !== 'ready') void loadDiff(entry, scopeRef.current, false);
  }

  // Both act on the listed files (120): a diff the search hides stays as it is.
  function collapseAll(): void {
    const hidden = new Set(expandedRef.current);
    for (const entry of listed) hidden.delete(entry.path);
    expandedRef.current = hidden;
    setExpanded(hidden);
    setCapNote(null);
  }

  function expandAll(): void {
    if (snap === null) return;
    const { paths, capped } = expandAllPaths(listed);
    const next = new Set([...expandedRef.current].filter((p) => !listed.some((e) => e.path === p)).concat(paths));
    expandedRef.current = next;
    setExpanded(next);
    for (const path of paths) {
      const entry = entryFor(path);
      if (entry !== undefined && diffsRef.current[path]?.status !== 'ready') void loadDiff(entry, scopeRef.current, false);
    }
    const note = capped ? STRINGS.changes.expandCapped(paths.length, listed.length) : null;
    setCapNote(note);
    if (note !== null) setAnnounce(note);
  }

  // --- Review notes (058) -------------------------------------------------------------------------------------------

  // The file a note is about when nothing is selected: the focused file when open, else the first open file.
  function openFileEntry(): ChangeEntryDto | undefined {
    if (snap === null) return undefined;
    const focused = listed[focusIndex];
    if (focused !== undefined && expandedRef.current.has(focused.path)) return focused;
    return listed.find((e) => expandedRef.current.has(e.path));
  }

  // The references of the selection: per file, the rendered diff lines from the first to the last selected line.
  function captureSelection(): NoteRef[] {
    const sel = window.getSelection();
    if (sel === null || sel.rangeCount === 0 || sel.isCollapsed) return [];
    const range = sel.getRangeAt(0);
    const byPath = new Map<string, number[]>();
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('.changes-diff__line[data-path]'))) {
      if (!range.intersectsNode(el)) continue;
      const path = el.dataset.path ?? '';
      const index = Number(el.dataset.index);
      if (path === '' || !Number.isInteger(index)) continue;
      byPath.set(path, [...(byPath.get(path) ?? []), index]);
    }
    const refs: NoteRef[] = [];
    for (const [path, indexes] of byPath) {
      const shown = diffsRef.current[path];
      if (shown === undefined || shown.status !== 'ready' || shown.diff.kind !== 'text') continue;
      const lo = Math.min(...indexes);
      const hi = Math.max(...indexes);
      const absolute = absoluteOf(path, snap?.top ?? null);
      const ref = refFromLines(path, absolute, shown.diff.lines.slice(lo, hi + 1));
      const compare = comparison === null || ref.startLine === null ? undefined : refComparison(comparison, snap?.defaultBase ?? null, ref.side);
      refs.push(compare === undefined ? ref : { ...ref, compare });
    }
    return refs;
  }

  // The display path: relative to the session's folder when the file is inside it, else absolute (Requirements > Paths).
  async function displayPath(absolute: string): Promise<string> {
    try {
      // In a seh view the agent reads the path from its own directory, whatever this view shows (113).
      const { kind, id } = scopeRef.current;
      const rel = project === undefined ? await window.seh.files.relativeTo(scopeRef.current, absolute, worktree) : await window.seh.files.relativeTo({ kind, id }, absolute, null);
      return rel ?? absolute;
    } catch {
      return absolute;
    }
  }

  // Places the popover below the anchor rectangle inside the pane, or above it when there is no room below.
  function placeOn(rect: { left: number; top: number; bottom: number }, pr: DOMRect): { left: number; top: number } {
    const left = Math.min(Math.max(rect.left - pr.left, 0), Math.max(pr.width - COMPOSER_WIDTH, 0));
    let top = rect.bottom - pr.top + 4;
    if (top + COMPOSER_HEIGHT > pr.height) top = Math.max(rect.top - pr.top - COMPOSER_HEIGHT - 4, 0);
    return { left, top };
  }

  function composerPosition(): { left: number; top: number } {
    const panel = panelRef.current;
    if (panel === null) return { left: 0, top: 0 };
    const pr = panel.getBoundingClientRect();
    const sel = window.getSelection();
    // 060: a selection is anchored at the line where it starts, not at the box of the whole selection (its end).
    const anchor = selectionAnchor();
    const startLine = anchor !== null ? anchorLine(anchor) : undefined;
    const selected = sel !== null && sel.rangeCount > 0 && !sel.isCollapsed ? sel.getRangeAt(0).getBoundingClientRect() : null;
    return placeOn(startLine?.getBoundingClientRect() ?? selected ?? headers.current[focusIndex]?.getBoundingClientRect() ?? pr, pr);
  }

  // The diff line where the selection starts, or null (no selection, or a line that is not rendered).
  function selectionAnchor(): ComposerState['anchor'] {
    const sel = window.getSelection();
    if (sel === null || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);
    const node = range.startContainer;
    // A range that starts before an element (a container offset) hangs on the element at that offset.
    const start: Node = node.nodeType === Node.ELEMENT_NODE ? (node.childNodes[range.startOffset] ?? node) : node;
    const line = (start instanceof Element ? start : start.parentElement)?.closest<HTMLElement>('.changes-diff__line[data-path]');
    if (!line?.dataset.path || line.dataset.index === undefined) return null;
    return { path: line.dataset.path, index: Number(line.dataset.index) };
  }

  function anchorLine(anchor: NonNullable<ComposerState['anchor']>): HTMLElement | undefined {
    return Array.from(panelRef.current?.querySelectorAll<HTMLElement>('.changes-diff__line[data-path]') ?? []).find(
      (el) => el.dataset.path === anchor.path && el.dataset.index === String(anchor.index),
    );
  }

  // Where the open popover sits now: it follows its anchor, and sticks to the nearer pane edge while the anchor is out
  // of view. Null when the anchor is not rendered (a collapsed file): the place is kept.
  function followedPosition(c: ComposerState): { left: number; top: number } | null {
    const panel = panelRef.current;
    if (panel === null) return null;
    const pr = panel.getBoundingClientRect();
    const target = c.anchor !== null ? anchorLine(c.anchor) : c.headerIndex >= 0 ? (headers.current[c.headerIndex] ?? undefined) : undefined;
    if (target === undefined) return null;
    const r = target.getBoundingClientRect();
    const top = Math.min(Math.max(r.top, pr.top), pr.bottom);
    const bottom = Math.min(Math.max(r.bottom, pr.top), pr.bottom);
    return placeOn({ left: r.left, top, bottom }, pr);
  }

  // Follows the anchor while a popover is open: on scroll of the pane (capture, so nested scrollers count) and on resize.
  const composerOpen = composing !== null;
  const setComposingRef = useRef(setComposing);
  setComposingRef.current = setComposing;
  useEffect(() => {
    const panel = panelRef.current;
    if (!composerOpen || panel === null) return;
    const follow = () => {
      const c = composingRef.current;
      if (c === null) return;
      const next = followedPosition(c);
      if (next !== null && (next.left !== c.position.left || next.top !== c.position.top)) {
        setComposingRef.current({ ...c, position: next });
      }
    };
    panel.addEventListener('scroll', follow, { capture: true, passive: true });
    window.addEventListener('resize', follow);
    return () => {
      panel.removeEventListener('scroll', follow, { capture: true });
      window.removeEventListener('resize', follow);
    };
    // followedPosition reads the current refs and DOM only; the listeners follow the open state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [composerOpen]);

  async function openComposer(): Promise<void> {
    if (!mayOpenComposer()) return;
    let refs = captureSelection();
    if (refs.length === 0) {
      const entry = openFileEntry();
      if (entry === undefined) return;
      const absolute = absoluteOf(entry.path, snap?.top ?? null);
      refs = [{ path: entry.path, absolutePath: absolute, startLine: null, endLine: null, side: 'new', quote: [], codeChanged: false }];
    }
    // Read before the await: the selection and focus may change while the paths are resolved.
    const position = composerPosition();
    const anchor = selectionAnchor();
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const displays = await Promise.all(refs.map((r) => displayPath(r.absolutePath)));
    const named = refs.map((r, i) => ({ ...r, path: displays[i] }));
    const headerIndex = listed.findIndex((e) => e.path === refs[0].path);
    setDraft('');
    setComposing({ refs: named, position, returnFocus, headerIndex, anchor });
  }

  // Inserts the given notes (all when ids is null) through the status gate. Returns true when they were inserted.
  async function performInsert(list: ReviewNote[], ids: string[] | null): Promise<boolean> {
    const fresh = await checkNotes(list);
    const { text, ids: chosen } = insertTextFor(fresh, ids);
    if (chosen.length === 0) return false;
    const gate = insertGate(asInputStatus(inputStatus), { ompInputEmpty: false });
    if (!gate.allowed) {
      const msg = gate.reason === 'needs-answer' ? STRINGS.review.needsAnswer : STRINGS.review.notReady;
      setBarWarning({ text: msg, tone: 'blocked' });
      setAnnounce(msg);
      return false;
    }
    setBarWarning(gate.warning === 'maybe-waiting' ? { text: STRINGS.review.maybeWaiting, tone: 'warning' } : null);
    onInsertText(text);
    notes.markInserted(chosen);
    return true;
  }

  // Enter adds, Cmd/Ctrl+Enter adds and inserts the whole list, Esc cancels (the selection stays).
  function finishComposer(mode: 'add' | 'addInsert'): void {
    const c = composing;
    if (c === null) return;
    const note = asNote(crypto.randomUUID(), draft, c.refs, worktree);
    notes.add(note);
    setBarWarning(null);
    setComposing(null);
    setDraft('');
    window.getSelection()?.removeAllRanges();
    if (mode === 'addInsert') {
      void performInsert([...notes.state.notes, note], null);
      return;
    }
    requestAnimationFrame(() => headers.current[c.headerIndex >= 0 ? c.headerIndex : 0]?.focus());
  }

  function cancelComposer(): void {
    const c = composing;
    setComposing(null);
    setDraft('');
    requestAnimationFrame(() => c?.returnFocus?.focus());
  }

  // --- Markers, jump and stale checks (058) -----------------------------------------------------------------------

  function absoluteOf(path: string, top: string | null): string {
    return top ? changePathAbsolute(top, path) : path;
  }

  // Whether a reference's line numbers are those of the shown diffs (104).
  function inView(ref: NoteRef): boolean {
    return comparison !== null && refInComparison(ref, comparison, snap?.defaultBase ?? null);
  }

  // The markers of one file, from its shown diff and the notes (line numbers from the diff).
  function markersFor(entry: ChangeEntryDto, state: DiffState | undefined): { markers: MarkerView[]; strip: Set<number>; hot: Set<number> } {
    const absolute = absoluteOf(entry.path, snap?.top ?? null);
    if (state === undefined || state.status !== 'ready' || state.diff.kind !== 'text') return { markers: [], strip: new Set(), hot: new Set() };
    const all = notes.state.notes;
    const plan = lineMarkers(state.diff.lines, all, absolute, inView);
    const numbers = new Map(all.map((n, i) => [n.id, i + 1]));
    const markers = plan.markers.map(({ index, noteIds }) => {
      const nums = noteIds.map((id) => numbers.get(id) ?? 0);
      const first = all.find((n) => n.id === noteIds[0]);
      // Array.from keeps surrogate pairs whole when the text is cut.
      const text = first === undefined ? '' : Array.from(first.text.split('\n')[0]).slice(0, 60).join('');
      return { index, ids: noteIds, nums, label: STRINGS.review.markerLabel(nums, text) };
    });
    const hot = lineMarkers(state.diff.lines, all.filter((n) => hoverIds.includes(n.id)), absolute, inView).strip;
    return { markers, strip: plan.strip, hot };
  }

  // Pressing a marker: the list expands and the notes it groups are focused (several: selected).
  function onMarkerPress(ids: string[]): void {
    setFocusReq({ ids, token: ++focusToken.current });
  }

  // A chip's Edit: the list expands and the first note opens for editing.
  function onMarkerEdit(ids: string[]): void {
    if (ids.length === 0) return;
    setFocusReq({ ids: [ids[0]], token: ++focusToken.current, edit: true });
  }

  // A chip's Delete: the notes it stands for are removed, as in the footer.
  function onMarkerDelete(ids: string[]): void {
    setBarWarning(null);
    notes.remove(ids);
  }

  // The file's count button: the list expands and the file's first note is focused.
  function focusFirstNoteOfFile(absolute: string): void {
    const first = notes.state.notes.find((n) => n.refs.some((r) => r.absolutePath === absolute));
    if (first === undefined) return;
    setFocusReq({ ids: [first.id], token: ++focusToken.current });
  }

  // The line of a reference in the shown diff, as an index; -1 when the diff has no such line.
  function lineIndexOf(path: string, ref: NoteRef): number {
    const shown = diffsRef.current[path];
    if (shown === undefined || shown.status !== 'ready' || shown.diff.kind !== 'text' || ref.startLine === null) return -1;
    return shown.diff.lines.findIndex((l) => (ref.side === 'new' ? l.newLine === ref.startLine : l.oldLine === ref.startLine));
  }

  // Scrolls the diff to the reference's first line once the diff is shown (it may still be loading).
  function scrollToLine(path: string, ref: NoteRef, attempt: number): void {
    requestAnimationFrame(() => {
      const index = lineIndexOf(path, ref);
      if (index >= 0) {
        const el = Array.from(panelRef.current?.querySelectorAll<HTMLElement>('.changes-diff__line[data-path]') ?? []).find(
          (node) => node.dataset.path === path && node.dataset.index === String(index),
        );
        el?.scrollIntoView({ block: 'center' });
        return;
      }
      if (attempt < 20) setTimeout(() => scrollToLine(path, ref, attempt + 1), 50);
    });
  }

  // Whether a file still exists under the session folder. Outside the folder it cannot be checked: true (reveal decides).
  async function fileExists(absolute: string): Promise<boolean> {
    try {
      const rel = await window.seh.files.relativeTo(scopeRef.current, absolute, worktree);
      if (rel === null) return true;
      await window.seh.files.readPreview(scopeRef.current, rel, worktree);
      return true;
    } catch {
      return false;
    }
  }

  // A note's reference: in Changes (not deleted) it opens the file and scrolls to the line; otherwise the file opens in
  // the session's Files pane, or "File not found" shows when the file is gone.
  async function jumpTo(ref: NoteRef): Promise<void> {
    if (isArtifactRef(ref)) {
      onOpenArtifact?.(ref);
      return;
    }
    const top = snap?.top ?? null;
    const entry = snap?.entries.find((e) => absoluteOf(e.path, top) === ref.absolutePath);
    const here = inView(ref);
    // A commit does not have the working tree's lines: such a reference opens in Files, at its line (104).
    const inFiles = comparison?.view === 'commit' && ref.compare === undefined && ref.side === 'new' && ref.startLine !== null;
    // A deleted file has a diff to go to only for a reference made in this very comparison.
    const hasDiff = entry !== undefined && (entry.letter !== 'D' || (here && ref.compare !== undefined));
    if (entry !== undefined && hasDiff && !inFiles) {
      // A file the search hides is made visible (120).
      if (!listed.includes(entry)) setQuery('');
      if (!expandedRef.current.has(entry.path)) setOpen(entry.path, true);
      // A reference of another comparison opens the file's diff here and goes to no line: the numbers are not this diff's.
      if (ref.startLine !== null && here) scrollToLine(entry.path, ref, 0);
      return;
    }
    if (!(await fileExists(ref.absolutePath))) {
      setBarWarning({ text: STRINGS.review.fileNotFound, tone: 'warning' });
      setAnnounce(STRINGS.review.fileNotFound);
      return;
    }
    // HEAD's removed lines are not the file's: outside their view the file opens without a line (104).
    const hasLine = here || ref.side === 'new';
    onReveal(ref.absolutePath, hasLine ? ref : { ...ref, startLine: null, endLine: null });
  }

  function onJumpNote(note: ReviewNote, anchor: HTMLElement | null): void {
    if (note.refs.length === 1) {
      void jumpTo(note.refs[0]);
      return;
    }
    setJumpRefs(note.refs);
    if (anchor !== null) jumpMenu.toggleFrom(anchor);
  }

  // Stale matching (058): each reference's remembered code is looked up in the current file. Returns the notes with
  // their references updated; a changed note is stored through the hook.
  async function checkNotes(list: ReviewNote[]): Promise<ReviewNote[]> {
    const cache = new Map<string, SourceText>();
    const out: ReviewNote[] = [];
    for (const note of list) {
      // A note made in another worktree is not checked against this one's files (061).
      if (isForeignNote(note)) {
        out.push(note);
        continue;
      }
      let touched = false;
      const refs: NoteRef[] = [];
      for (const ref of note.refs) {
        if (ref.startLine === null || ref.side !== 'new' || ref.compare !== undefined) {
          refs.push(ref);
          continue;
        }
        const source = await sourceOf(ref.absolutePath, cache);
        if (source.kind === 'skip') {
          refs.push(ref);
          continue;
        }
        const result = source.kind === 'missing' ? { kind: 'changed' as const } : checkStale(ref, source.lines);
        const next = result.kind === 'same' ? (ref.codeChanged ? { ...ref, codeChanged: false } : ref) : applyStale(ref, result);
        if (next !== ref) touched = true;
        refs.push(next);
      }
      if (touched) notes.replaceRefs(note.id, refs);
      out.push(touched ? { ...note, refs } : note);
    }
    return out;
  }

  // After a refresh: only notes on files that are open in the pane are checked.
  async function checkOpenNotes(top: string | null): Promise<void> {
    const openAbsolute = new Set([...expandedRef.current].map((p) => absoluteOf(p, top)));
    const list = notesRef.current.filter((n) => n.refs.some((r) => openAbsolute.has(r.absolutePath)));
    if (list.length > 0) await checkNotes(list);
  }

  // The text a reference is checked against: the file's lines, or skipped (outside the folder, binary), or missing.
  async function sourceOf(absolute: string, cache: Map<string, SourceText>): Promise<SourceText> {
    const hit = cache.get(absolute);
    if (hit !== undefined) return hit;
    let value: SourceText;
    const rel = await window.seh.files.relativeTo(scopeRef.current, absolute, worktree).catch(() => null);
    if (rel === null) {
      value = { kind: 'skip' };
    } else {
      try {
        const preview = await window.seh.files.readPreview(scopeRef.current, rel, worktree);
        value = preview.kind === 'text' ? { kind: 'text', lines: preview.text.split('\n') } : { kind: 'skip' };
      } catch {
        value = { kind: 'missing' };
      }
    }
    cache.set(absolute, value);
    return value;
  }

  const ok = snap !== null && snap.state === 'ok';
  // The search above the list (120) changes only what is listed: counts, commit and push still cover every change.
  const searching = normalizeQuery(query) !== '';
  const listed = filterChanges(snap?.entries ?? [], query);
  const total = listed.length;
  const tabStop = Math.min(focusIndex, Math.max(total - 1, 0));
  const hasChanges = ok && snap.entries.length > 0;
  const hasListed = ok && total > 0;
  // No diff open: the find field has nothing to search and goes.
  const anyOpen = listed.some((e) => expanded.has(e.path));
  useEffect(() => {
    if (!anyOpen) setFind(null);
  }, [anyOpen]);

  // Back to the diff with the current match, else the one the field was asked for in.
  function closeFind(current: HTMLElement | null): void {
    const panel = panelRef.current;
    const origin = find?.origin?.isConnected ? find.origin : null;
    (current?.closest<HTMLElement>('.changes-diff') ?? origin ?? panel?.querySelector<HTMLElement>('.changes-diff'))?.focus();
    setFind(null);
  }

  function moveFocus(index: number): void {
    if (total === 0) return;
    const next = (index + total) % total;
    setFocusIndex(next);
    headers.current[next]?.focus();
  }

  // react-aria stops a handled button's keys unless told to go on: every key the row does not use must reach the app.
  function onHeaderKey(e: KeyboardEvent<HTMLElement> & { continuePropagation?(): void }, index: number, path: string): void {
    if (e.shiftKey || hasCommandModifier(e)) {
      e.continuePropagation?.();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      setOpen(path, e.key === 'ArrowRight');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveFocus(index + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveFocus(index - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      moveFocus(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      moveFocus(total - 1);
    } else {
      e.continuePropagation?.();
    }
  }

  // Cmd/Ctrl+L opens the note field from anywhere in the pane or with a diff selection in it: a mouse selection does not
  // move focus, so a handler on the pane alone misses it (058). Window listener, so it runs once per press.
  useEffect(() => {
    const onWindowKey = (e: globalThis.KeyboardEvent) => {
      if (matchShortcut(e, platformOf(isMacPlatform()))?.action !== 'addReviewNote') return;
      const panel = panelRef.current;
      if (panel === null || composingRef.current !== null || inSearchField()) return;
      // Another text field or the terminal has focus: the chord belongs to it, even if a diff selection lingers.
      const active = document.activeElement;
      const elsewhereEditable = active !== null && !panel.contains(active) && (active.matches('input, textarea, [contenteditable="true"]') || active.closest('.xterm') !== null);
      if (elsewhereEditable) return;
      const sel = window.getSelection();
      const selectedHere = sel !== null && sel.rangeCount > 0 && panel.contains(sel.anchorNode);
      if (!panel.contains(active) && !selectedHere) return;
      e.preventDefault();
      void openComposerRef.current();
    };
    window.addEventListener('keydown', onWindowKey);
    return () => window.removeEventListener('keydown', onWindowKey);
  }, []);

  // Shift+Left / Shift+Right collapse and expand all, anywhere in the side pane (092), except a text field and while
  // text is selected (058). The capture phase runs before the tab strip and the select, which would use the arrows.
  // Subscribed on every render, so the handler always sees the list on screen.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    const pane = panel?.closest('.side-pane') ?? panel;
    if (!pane) return;
    const onKey = (event: Event) => {
      const e = event as globalThis.KeyboardEvent;
      if (!e.shiftKey || hasCommandModifier(e) || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      const target = e.target as HTMLElement;
      if (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') return;
      const selected = (window.getSelection()?.toString() ?? '') !== '';
      // On the tab strip the keys never switch tabs, whatever they do to the changes.
      if (selected && target.getAttribute('role') !== 'tab') return;
      e.preventDefault();
      e.stopPropagation();
      if (selected || !hasListed) return;
      if (e.key === 'ArrowRight') expandAll();
      else collapseAll();
    };
    pane.addEventListener('keydown', onKey, true);
    return () => pane.removeEventListener('keydown', onKey, true);
  });

  // The first read is in: a focus that waits for the list moves to its first file (092).
  const loaded = snap !== null;
  useEffect(() => {
    if (loaded) takeListFocus();
  }, [loaded]);

  // Runs one action. The buttons are disabled while it runs; a success clears the message, a failure keeps it.
  async function runAction(kind: ActionKind): Promise<void> {
    if (commit.read().busy !== null || last === null || !visitRead) return;
    const text = commit.read().message;
    commit.set({ busy: kind, error: null });
    const target = scopeRef.current;
    let result: ChangeActionResultDto;
    try {
      if (kind === 'commit') result = await window.seh.changes.commit(target, text, worktree);
      else if (kind === 'push') result = await window.seh.changes.push(target, worktree);
      else result = await window.seh.changes.commitAndPush(target, text, worktree);
    } catch (err) {
      result = { ok: false, code: 'git', message: err instanceof Error ? err.message : String(err) };
    }
    // Ended while its project is not shown: a toast says how (113).
    const away = project !== undefined && !isProjectOnScreen(view, project);
    const done = kind === 'commit' ? STRINGS.changes.committed : kind === 'push' ? STRINGS.changes.pushed : STRINGS.changes.committedAndPushed;
    if (result.ok) commit.set({ busy: null, message: '', form: null, done: away ? null : kind });
    else commit.set({ busy: null, error: result.message });
    if (away) {
      const outcome = result.ok
        ? `${done.replace(/\.$/, '')}.`
        : kind === 'commitPush' && result.committed
          ? STRINGS.tasks.sehCommittedNotPushed(result.message)
          : STRINGS.tasks.sehGitFailed(result.message);
      sayOutcome(STRINGS.tasks.sehCommitDone(project, outcome));
    } else if (!result.ok) setAnnounce(STRINGS.changes.actionFailed(result.message));
    gateRef.current?.request();
    recount();
  }

  // A success is announced by the view on screen, also one that mounted after the action started.
  useEffect(() => {
    const done = commit.state.done;
    if (done === null) return;
    commit.set({ done: null });
    setAnnounce(done === 'commit' ? STRINGS.changes.committed : done === 'push' ? STRINGS.changes.pushed : STRINGS.changes.committedAndPushed);
    requestAnimationFrame(() => optionsTrigger.current?.focus());
    // Only a new success is announced; `commit` is a new object on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commit.state.done]);

  function openForm(kind: FormKind): void {
    commit.set({ error: null, form: kind });
    requestAnimationFrame(() => panelRef.current?.querySelector<HTMLButtonElement>('.changes-panel__form .changes-panel__cancel')?.focus());
  }

  function closeForm(): void {
    commit.set({ form: null, error: null });
    requestAnimationFrame(() => optionsTrigger.current?.focus());
  }

  const running = busy !== null;
  // The actions depend on the repository's state, not on what the list compares (104).
  const commitReady = last !== null ? commitReadyState(last, running) : null;
  const pushReady = last !== null ? pushState(last, running) : null;
  const formState: ActionState | null =
    last === null || form === null
      ? null
      : form === 'commit'
        ? commitState(last, message, running)
        : form === 'push'
          ? pushState(last, running)
          : commitPushState(last, message, running);
  const formLabel = form === 'push' ? STRINGS.changes.push : form === 'commit' ? STRINGS.changes.commit : STRINGS.changes.commitPush;
  const reasonsId = `${baseId}-reasons`;
  // Why the open form cannot be submitted.
  const reasonsLine = formState === null ? '' : (reasonText(formState) ?? '');

  function submitForm(): void {
    if (form === null || formState === null || !formState.enabled || !visitRead) return;
    void runAction(form);
  }

  // Escape closes the form from any of its controls, the push form has no message field (061 review).
  function onFormKey(e: KeyboardEvent<HTMLElement>): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeForm();
    }
  }

  function onMessageKey(e: KeyboardEvent<HTMLTextAreaElement>): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeForm();
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      submitForm();
    }
  }

  // A button that stays focusable when disabled (aria-disabled); pressing it does nothing. Its reason is the tooltip.
  function actionButton(label: string, state: ActionState | null, onPress: () => void, extra: { variant?: 'primary'; busyLabel?: boolean; ref?: (el: HTMLButtonElement | null) => void; id: string; describe?: string }) {
    const disabled = !visitRead || state === null || !state.enabled;
    const reason = !visitRead ? STRINGS.changes.readingChanges : state === null ? undefined : reasonText(state);
    return (
      <Button
        id={extra.id}
        variant={extra.variant}
        compact
        ref={(el) => {
          extra.ref?.(el);
          setAttrs(el, {
            'aria-disabled': String(disabled),
            'aria-describedby': disabled && reason !== undefined ? extra.describe : undefined,
            title: disabled && reason !== undefined ? reason : undefined,
          });
        }}
        onPress={() => {
          if (!disabled) onPress();
        }}
      >
        {label}
      </Button>
    );
  }

  // Options menu: the git actions (disabled with the reason as hint), then the view actions.
  const actionHint = (state: ActionState | null): string | undefined =>
    !visitRead ? STRINGS.changes.readingChanges : state === null || state.enabled ? undefined : reasonText(state);
  const commitPushReady = last !== null ? commitPushReadyState(last, running) : null;
  const menuItems: MenuItem[] = [
    {
      key: 'commit',
      menuKey: 'C',
      label: STRINGS.changes.commit,
      disabled: !visitRead || commitReady?.enabled !== true,
      softDisabled: !visitRead,
      describedBy: visitRead ? undefined : reasonsId,
      hint: actionHint(commitReady),
      onSelect: () => openForm('commit'),
    },
    {
      key: 'push',
      menuKey: 'P',
      label: STRINGS.changes.push,
      disabled: !visitRead || pushReady?.enabled !== true,
      softDisabled: !visitRead,
      describedBy: visitRead ? undefined : reasonsId,
      hint: actionHint(pushReady),
      onSelect: () => openForm('push'),
    },
    {
      key: 'commitPush',
      label: STRINGS.changes.commitPush,
      disabled: !visitRead || commitPushReady?.enabled !== true,
      softDisabled: !visitRead,
      describedBy: visitRead ? undefined : reasonsId,
      hint: actionHint(commitPushReady),
      onSelect: () => openForm('commitPush'),
    },
    {
      key: 'expand',
      label: STRINGS.changes.expandAll,
      shortcut: STRINGS.changes.shiftRight,
      disabled: !hasListed,
      separatorBefore: true,
      onSelect: expandAll,
    },
    { key: 'collapse', label: STRINGS.changes.collapseAll, shortcut: STRINGS.changes.shiftLeft, disabled: !hasListed, onSelect: collapseAll },
  ];

  const shownComparison = comparison ?? UNCOMMITTED;
  const compareValue = comparisonText(shownComparison, last?.defaultBase ?? null);
  // Without a repository or git none of the row's controls works; a seh directory's own repository is not shown (110).
  const projectProblem = last?.problem !== undefined;
  const noRepo = last !== null && last.state === 'project-plain';
  const noGit = last !== null && (last.state === 'no-repo' || last.state === 'no-git' || last.state === 'seh-dir' || projectProblem || noRepo);
  // The shown project's number follows its list.
  const shownCounts = pick !== null && ok && worktree === null ? { ...counts, [pick.project]: snap.uncommitted } : counts;
  const offerAll = ok && snap.issue === null && shownComparison.view === 'uncommitted' && (snap.commitCount ?? 0) > 0;

  const worktreeSelect =
    // Kept mounted for a chosen worktree of a project that lost its repository: it returns the view to the start (123).
    projectProblem || (noRepo && worktree === null && !vanishedNotice) ? null : (
      <WorktreeSelect
        scope={scope}
        value={worktree}
        onChange={(path) => onWorktreeChange?.(path)}
        onResolved={(entry, place) => {
          setViewEntry(entry);
          setViewPlace(place);
        }}
        vanishedNotice={vanishedNotice}
        onVanished={() => {
          moveCommitMessage(scopeKey, viewScopeKey(scope, null));
          onWorktreeVanished?.();
        }}
        signal={signal}
      />
    );

  return (
    <div ref={panelRef} className="changes-panel" aria-label={STRINGS.changes.region(name)} data-seh-view={view}>
      <header className="changes-panel__head">
        {pick === null ? (
          worktreeSelect
        ) : (
          <div className="seh-head">
            <div className="seh-head__selects">
              <ProjectSelect view={view} pick={pick} counts={shownCounts} onOpen={recount} />
              {worktreeSelect}
            </div>
          </div>
        )}
        <SehNamedNotice pick={seh} />
        {noGit ? null : (
          <ChangesToolbar
            entries={ok && snap.issue === null ? snap.entries : null}
            trigger={
              <ComparePicker scope={scope} worktree={worktree} comparison={shownComparison} value={compareValue} snap={last} counted={held?.of.base === shownComparison.base} triggerRef={compareTrigger} onChoose={choose} />
            }
            options={
              <Button
                iconOnly
                aria-label={STRINGS.changes.optionsLabel}
                ref={(el) => {
                  optionsTrigger.current = el;
                  setAttrs(el, { 'aria-haspopup': 'menu', 'aria-expanded': String(menuState.isOpen) });
                }}
                className="ghost compact changes-toolbar__options"
                onPress={() => {
                  if (optionsTrigger.current) menuState.toggleFrom(optionsTrigger.current);
                }}
              >
                <Icon name="more" />
              </Button>
            }
          />
        )}
        {noGit ? null : <ListSearch id={`${baseId}-search`} label={STRINGS.changes.search} value={query} onChange={setQuery} onArrowDown={() => moveFocus(0)} />}
      </header>
      <Menu menu={menuState} label={STRINGS.changes.optionsLabel} items={menuItems} />
      <span id={reasonsId} className="visually-hidden">{visitRead ? reasonsLine : STRINGS.changes.readingChanges}</span>
      {pick !== null && pick.ownRepo && !noRepo && pick.noRepo?.includes(pick.project) !== true ? <p className="seh-git">{STRINGS.tasks.sehGit(ok ? pick.project : null)}</p> : null}
      <ChosenWorktreeNote worktree={worktree} entry={viewEntry} place={viewPlace} onBack={() => onWorktreeChange?.(null)} />
      {notice !== null ? (
        <Banner role="alert" className="changes-panel__notice">
          <p>{notice}</p>
        </Banner>
      ) : null}
      <div role="status" aria-live="polite" className="visually-hidden">
        {announce}
      </div>
      {snap === null ? <p className="changes-panel__state">{STRINGS.changes.loading}</p> : null}
      {snap !== null && snap.state === 'no-repo' ? <p className="changes-panel__state">{STRINGS.changes.noRepo}</p> : null}
      {snap !== null && snap.state === 'no-git' ? <p className="changes-panel__state">{STRINGS.changes.noGit}</p> : null}
      {snap !== null && snap.state === 'seh-dir' ? <p role="status" className="changes-panel__state">{STRINGS.worktrees.sehDirGit}</p> : null}
      {snap !== null && snap.problem !== undefined ? (
        <p role="status" className="changes-panel__state">
          {STRINGS.tasks.sehDirectoryError(snap.problem)}
        </p>
      ) : null}
      {snap !== null && snap.state === 'project-plain' ? <p className="changes-panel__state">{STRINGS.tasks.sehNoRepoChanges(scope.project ?? '', snap.message)}</p> : null}
      {snap !== null && snap.state === 'error' ? (
        <div className="changes-panel__state" role="alert">
          <p>{STRINGS.changes.error(snap.message ?? '')}</p>
          <Button className="compact" onPress={() => gateRef.current?.request()}>
            {STRINGS.changes.tryAgain}
          </Button>
        </div>
      ) : null}
      {ok && !hasChanges ? (
        <div className="changes-panel__state">
          <p>{emptyText(snap, shownComparison)}</p>
          {offerAll ? (
            <Button
              compact
              onPress={() => {
                // The button goes away with the empty list.
                compareTrigger.current?.focus();
                choose({ view: 'all', base: shownComparison.base, commit: null });
              }}
            >
              {STRINGS.changes.compare.showAll}
            </Button>
          ) : null}
        </div>
      ) : null}
      {capNote !== null ? <p className="changes-panel__note">{capNote}</p> : null}
      {last?.state === 'ok' && form !== null ? (
        <div className="changes-panel__formwrap">
        <div className="changes-panel__form" role="group" aria-label={formLabel} onKeyDown={onFormKey}>
          {viewEntry !== null ? (
            <p className="changes-panel__target">
              {pick !== null && pick.names.length > 1
                ? STRINGS.worktreeView.projectTarget(pick.project, viewEntry.branch ?? shortHead(viewEntry.head), viewEntry.path)
                : STRINGS.worktreeView.target(viewEntry.branch ?? shortHead(viewEntry.head), viewEntry.path)}
              {viewEntry.locked ? <span className="changes-panel__locked"> {STRINGS.worktreeView.locked}</span> : null}
            </p>
          ) : null}
          {form !== 'push' && shownComparison.view !== 'uncommitted' ? <p className="changes-panel__target">{STRINGS.changes.willCommit(last.uncommitted)}</p> : null}
          {form === 'push' ? null : (
            <TextAreaField
              id={`${baseId}-message`}
              label={STRINGS.changes.messageLabel}
              value={message}
              onChange={setMessage}
              rows={2}
              onKeyDown={onMessageKey}
              hint={reasonsLine === '' ? undefined : reasonsLine}
            />
          )}
          <div className="changes-panel__actions">
            {actionButton(formLabel, formState, submitForm, {
              id: `${baseId}-submit`,
              variant: 'primary',
              describe: reasonsId,
            })}
            <Button className="ghost compact changes-panel__cancel" aria-disabled={running || undefined} onPress={() => { if (!running) closeForm(); }}>
              {STRINGS.changes.cancel}
            </Button>
          </div>
        </div>
        </div>
      ) : null}
      <p className="list-note" role="status">
        {searching && hasChanges ? (total === 0 ? STRINGS.changes.noMatch : STRINGS.changes.showing(total, snap.entries.length)) : null}
      </p>
      {hasListed ? (
        <ul className="changes-list" aria-label={STRINGS.changes.accordionLabel}>
          {listed.map((entry, index) => {
            const isOpen = expanded.has(entry.path);
            const { dir, name: fileName } = splitPath(entry.path);
            const bodyId = `${baseId}-body-${index}`;
            const headId = `${baseId}-head-${index}`;
            const pathTextId = `${baseId}-path-${index}`;
            const chipId = `${baseId}-chip-${index}`;
            const status = STRINGS.changes.statusLabel[entry.letter];
            const absolute = snap.top === null ? null : changePathAbsolute(snap.top, entry.path);
            const plan = isOpen ? markersFor(entry, diffs[entry.path]) : NO_PLAN;
            const fileNotes = absolute === null ? { count: 0, codeChanged: false } : fileNoteCount(notes.state.notes, absolute);
            return (
              <li key={entry.path} className="changes-item">
                <div className="changes-item__head">
                  <Button
                    id={headId}
                    ref={(el) => {
                      headers.current[index] = el;
                      setAttrs(el, { 'aria-controls': bodyId });
                    }}
                    className="changes-item__toggle"
                    aria-label={isOpen ? STRINGS.changes.hideDiff(entry.path) : STRINGS.changes.showDiff(entry.path)}
                    aria-expanded={isOpen}
                    excludeFromTabOrder={index !== tabStop}
                    onFocus={() => setFocusIndex(index)}
                    onKeyDown={(e) => onHeaderKey(e, index, entry.path)}
                    onPress={() => setOpen(entry.path, !isOpen)}
                  >
                    <span aria-hidden="true" className="changes-item__chevron">
                      <Icon name={isOpen ? 'chevron-down' : 'chevron-right'} />
                    </span>
                  </Button>
                  <span id={chipId} role="img" aria-label={status} title={status} className={`chip chip--square changes-badge changes-badge--${entry.letter}`}>
                    <span aria-hidden="true" className="changes-badge__letter">
                      {entry.letter}
                    </span>
                  </span>
                  <Button
                    ref={(el) => setAttrs(el, { 'aria-describedby': chipId })}
                    className="changes-item__path"
                    aria-label={STRINGS.changes.revealFile(entry.path)}
                    isDisabled={absolute === null}
                    excludeFromTabOrder={index !== tabStop}
                    onFocus={() => setFocusIndex(index)}
                    onKeyDown={(e) => onHeaderKey(e, index, entry.path)}
                    onPress={() => {
                      if (absolute !== null) onReveal(absolute);
                    }}
                  >
                    <span id={pathTextId}>
                      {dir !== '' ? <span className="changes-item__dir">{dir}</span> : null}
                      <span className="changes-item__name">{fileName}</span>
                    </span>
                  </Button>
                  {entry.origPath !== null ? <span className="changes-item__dir">← {entry.origPath}</span> : null}
                  {fileNotes.count > 0 && absolute !== null ? (
                    <Button
                      compact
                      className={`changes-item__notes${fileNotes.codeChanged ? ' changes-item__notes--changed' : ''}`}
                      onPress={() => focusFirstNoteOfFile(absolute)}
                    >
                      {fileNotes.codeChanged ? <Icon name="warning" /> : null}
                      {STRINGS.review.fileNotes(fileNotes.count)}
                    </Button>
                  ) : null}
                  <span className="changes-item__counts">{countText(entry)}</span>
                </div>
                <div id={bodyId} role="region" aria-labelledby={pathTextId} className="changes-item__body" hidden={!isOpen}>
                  {isOpen ? (
                    <>
                      <p className="changes-item__status">{status}</p>
                      <DiffBody
                        state={diffs[entry.path]}
                        path={entry.path}
                        fileName={fileName}
                        refreshShown={changedWhileFrozen.has(entry.path)}
                        markers={plan.markers}
                        strip={plan.strip}
                        hot={plan.hot}
                        onMarker={onMarkerPress}
                        onMarkerHover={hoverChange}
                        onMarkerEdit={onMarkerEdit}
                        onMarkerDelete={onMarkerDelete}
                        onRefresh={() => {
                          setChangedWhileFrozen((s) => {
                            const next = new Set(s);
                            next.delete(entry.path);
                            return next;
                          });
                          void loadDiff(entry, scopeRef.current, false);
                        }}
                      />
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      {find !== null ? (
        <FindBar
          hostRef={panelRef}
          viewport=".changes-list"
          roots={() => Array.from(panelRef.current?.querySelectorAll<HTMLElement>('.changes-list [data-find-root]') ?? [])}
          keyOf={diffKey}
          origin={find.origin}
          notSearched={() => panelRef.current?.querySelectorAll('.changes-list [data-unsearched]').length ?? 0}
          label={STRINGS.find.inDiffs}
          signal={find.signal}
          onClose={closeFind}
        />
      ) : null}
      {last?.state === 'ok' && actionError !== null ? (
        <p className="changes-panel__error" role="alert">
          {STRINGS.changes.actionFailed(actionError)}
        </p>
      ) : null}
      {composing !== null ? (
        <NoteComposer
          references={composing.refs.map(refLabel)}
          position={composing.position}
          value={draft}
          shortcutHint={STRINGS.review.hint}
          onChange={setDraft}
          onAdd={(insert) => finishComposer(insert ? 'addInsert' : 'add')}
          onCancel={cancelComposer}
        />
      ) : null}
      <ReviewNotesBar
        notes={notes.state.notes}
        removed={notes.state.removed === null ? null : { kind: notes.state.removed.kind, count: notes.state.removed.entries.length }}
        warning={barWarning}
        onInsert={(ids) => {
          void performInsert(notes.state.notes, ids);
        }}
        onEdit={notes.edit}
        onDelete={(ids) => {
          setBarWarning(null);
          notes.remove(ids);
        }}
        onClear={() => {
          setBarWarning(null);
          notes.clear();
        }}
        onRestore={notes.restore}
        onEditorOpen={() => notes.setComposer(null)}
        onHoverNote={(id) => setHoverIds(id === null ? [] : [id])}
        focusRequest={focusReq}
        onJump={onJumpNote}
        onExpand={() => {
          void checkNotes(notesRef.current);
        }}
      />
      <Menu menu={jumpMenu} label={STRINGS.review.jumpMenu} items={jumpRefs.map((r, i) => ({ key: String(i), label: refLabel(r), onSelect: () => void jumpTo(r) }))} />
    </div>
  );
}
