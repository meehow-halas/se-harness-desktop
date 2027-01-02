import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type UIEvent } from 'react';
import { STRINGS } from './strings';
import { VisitMark } from './VisitMark';
import { filterPalette, paletteOptionLabel, preselectedId, type PaletteItem } from './shortcutTargets';
import { SessionStatusBadge, StatusBadge, UnreadDot } from '../status/StatusBadge';
import { Icon } from '../ui/Icon';
import { Button } from '../ui/Button';
import { PaletteInput } from '../ui/Forms';

// Command palette (018): one field, grouped results, Up / Down wrap, Enter runs, Esc closes and focus goes back to
// where it was (the terminal included).
// `status`: while the sessions load, skeleton rows; on failure a message with Retry. Actions stay usable in every state.
// 095: the highlight follows a row (by id), so rows that arrive late never move it. An empty query highlights nothing
// until the sessions are read, so Enter cannot create a session by accident.
// 025: the empty query leads with Needs input and recent sessions, "Show all sessions" lists the rest in place, a run of
// rows with one context shows it once as a sub-heading, and a shadow at the bottom shows that more rows follow.
export function CommandPalette(props: {
  items: readonly PaletteItem[];
  status: 'loading' | 'ready' | 'error';
  // The open session, skipped by the empty query's preselection (095).
  openSessionId?: string | null;
  // The worktree read (095). It shows only for a query: the Worktrees group is never listed without one.
  worktreesStatus?: 'loading' | 'ready' | 'error';
  // The task read (102), shown like the worktree read.
  tasksStatus?: 'loading' | 'ready' | 'error';
  // The name of the Tasks group where it says which seh project it lists (111).
  tasksHeading?: string;
  // In a seh directory with several projects (113): whose worktrees these are.
  worktreesHeading?: string;
  onRetry(): void;
  onRun(item: PaletteItem): void;
  onClose(): void;
}) {
  const { items, status, openSessionId = null, worktreesStatus = 'ready', tasksStatus = 'ready', tasksHeading, worktreesHeading, onRetry, onRun, onClose } = props;
  const [query, setQuery] = useState('');
  const [pinned, setPinned] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [moreBelow, setMoreBelow] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();
  const opener = useRef<HTMLElement | null>(document.activeElement as HTMLElement | null);

  // Esc closes the palette wherever the focus is (not only in the field): capture on the window runs first.
  useEffect(() => {
    const onEscape = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onEscape, true);
    return () => window.removeEventListener('keydown', onEscape, true);
  }, [onClose]);

  // On close focus goes back to the opener, unless a picked result already moved it to its own target (a frame, 022).
  useEffect(() => {
    const returnTo = opener.current;
    return () => {
      const now = document.activeElement;
      if (now === null || now === document.body || !now.isConnected) returnTo?.focus?.();
    };
  }, []);

  const fullHeading = (group: string): string | undefined => (group === 'Tasks' ? tasksHeading : group === 'Worktrees' ? worktreesHeading : undefined);
  const headingOf = (group: string): string => fullHeading(group) ?? group;

  const sections = useMemo(() => filterPalette(items, query, expanded), [items, query, expanded]);
  const flat = useMemo(() => sections.flatMap((s) => s.items), [sections]);

  // The highlighted row: the one pinned while it is listed, else the default of the query. The default is pinned once
  // shown, so later rows do not move it.
  const searching = query.trim() !== '';
  const fallback = searching ? (flat[0]?.id ?? null) : status === 'ready' ? preselectedId(sections, openSessionId) : null;
  const activeId = pinned !== null && flat.some((i) => i.id === pinned) ? pinned : fallback;
  const active = flat.findIndex((i) => i.id === activeId);
  useEffect(() => {
    if (activeId !== null && activeId !== pinned) setPinned(activeId);
  }, [activeId, pinned]);

  // The highlighted row is in view on open and whenever it, or the rows above it, change.
  const activeTrail = flat
    .slice(0, active + 1)
    .map((i) => i.id)
    .join('\n');
  useLayoutEffect(() => {
    if (active >= 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeTrail]);

  // Typing preselects again and collapses "Show all sessions" (025).
  function onQueryChange(value: string): void {
    setQuery(value);
    setPinned(null);
    setExpanded(false);
    setAnnouncement('');
  }

  const lateLoading = searching && (worktreesStatus === 'loading' || tasksStatus === 'loading') && flat.length === 0;
  const loading = status === 'loading' || lateLoading;
  const failed = status === 'error' || (searching && (worktreesStatus === 'error' || tasksStatus === 'error'));

  // The bottom shadow is shown only while rows are below the visible part of the list (025).
  function updateMoreBelow(el: HTMLElement | null): void {
    if (el === null) return setMoreBelow(false);
    setMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 1);
  }
  useEffect(() => updateMoreBelow(listRef.current), [sections, status, worktreesStatus, tasksStatus]);

  function onScroll(e: UIEvent<HTMLDivElement>) {
    updateMoreBelow(e.currentTarget);
  }

  // "Show all sessions" keeps the palette open: the rest of the sessions replace the row, focus stays in the field, and
  // the first added row (the one that took the row's place) becomes active.
  function showAll(count: number) {
    const at = flat.findIndex((i) => i.moreCount !== undefined);
    setPinned(filterPalette(items, query, true).flatMap((s) => s.items)[at]?.id ?? null);
    setExpanded(true);
    setAnnouncement(`${count} more sessions shown`);
  }

  function activate(item: PaletteItem) {
    if (item.moreCount !== undefined) return showAll(item.moreCount);
    onRun(item);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (flat.length === 0) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      // With nothing highlighted, Down starts from the first row and Up from the last.
      const from = active >= 0 ? active : step === 1 ? -1 : 0;
      setPinned(flat[(from + step + flat.length) % flat.length]?.id ?? null);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const item = flat[active];
      if (item) activate(item);
    }
  }

  let index = -1;
  return (
    <div className="palette-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="presentation">
        <PaletteInput
          label="Command palette"
          listId={listId}
          activeId={flat[active] ? `${listId}-${active}` : undefined}
          placeholder="Search or run..."
          autoFocus
          value={query}
          onChange={onQueryChange}
          onKeyDown={onKeyDown}
        />
        <span className="visually-hidden" role="status" aria-live="polite">
          {announcement}
        </span>
        <div ref={listRef} id={listId} role="listbox" aria-label="Results" className="palette__list" onScroll={onScroll}>
          {loading ? (
            <div className="palette__skeleton" role="status" aria-label="Loading results">
              <span className="palette__skeleton-row" aria-hidden="true" />
              <span className="palette__skeleton-row" aria-hidden="true" />
              <span className="palette__skeleton-row" aria-hidden="true" />
            </div>
          ) : null}
          {failed ? (
            <p className="palette__empty" role="alert">
              Some results could not be loaded.{' '}
              <Button type="button" className="palette__retry" onPress={onRetry}>
                Retry
              </Button>
            </p>
          ) : null}
          {flat.length === 0 && !loading ? <p className="palette__empty">{`No results for "${query}".`}</p> : null}
          {sections.map((section) => (
            <div key={section.group} role="group" aria-label={headingOf(section.group)}>
              <div className="palette__group" aria-hidden="true" title={fullHeading(section.group)}>
                {headingOf(section.group)}
              </div>
              {section.items.map((item, at) => {
                index += 1;
                const i = index;
                // A run of two or more rows with one context shows it once, as a sub-heading (025).
                const prev = section.items[at - 1];
                const next = section.items[at + 1];
                const shared = section.group !== 'Worktrees' && section.group !== 'Tasks' && item.context !== '' && (prev?.context === item.context || next?.context === item.context);
                const runStart = shared && prev?.context !== item.context;
                const inRun = shared && item.moreCount === undefined;
                const task = item.group === 'Tasks';
                const worktree = !task && item.chips !== undefined;
                const session = item.sessionId !== undefined;
                return (
                  <div key={item.id}>
                    {runStart ? (
                      <div className="palette__subgroup" aria-hidden="true">
                        {item.context}
                      </div>
                    ) : null}
                    <div
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={i === active}
                      aria-label={optionName(item)}
                      className={[
                        'palette__row',
                        i === active ? 'palette__row--active' : null,
                        worktree ? 'palette__row--worktree' : null,
                        task ? 'palette__row--task' : null,
                        session ? 'palette__row--session' : null,
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      title={task ? taskTooltip(item) : worktree || session ? `${item.name} — ${item.context}` : undefined}
                      onMouseMove={() => setPinned(item.id)}
                      onClick={() => activate(item)}
                    >
                      {task ? <TaskRowContent item={item} /> : null}
                      {task ? null : (
                        <>
                          {item.group === 'Archived sessions' ? <Icon name="archive" className="palette__icon" /> : null}
                          {item.moreCount !== undefined ? <Icon name="chevron-down" className="palette__icon" /> : null}
                          <span className="palette__name">{item.name}</span>
                          {inRun || item.context === '' || item.moreCount !== undefined ? null : (
                            <span className={session && item.context.length > 6 ? 'palette__context palette__context--long' : 'palette__context'}>{item.context}</span>
                          )}
                          {item.moreCount !== undefined ? <span className="palette__count">{item.moreCount}</span> : null}
                          {item.visit === undefined ? null : <VisitMark number={item.visit} />}
                          {item.endedView !== undefined ? <SessionStatusBadge view={item.endedView} /> : null}
                          {item.endedView === undefined && item.status !== undefined ? <StatusBadge status={item.status} /> : null}
                          {item.unread === true ? <UnreadDot count={1} /> : null}
                          {item.finalStatus !== undefined ? <span className="badge">{item.finalStatus}</span> : null}
                          {item.chips?.map((chip) => (
                            <span key={chip} className="chip">
                              {chip}
                            </span>
                          ))}
                          {item.chord ? <kbd className="palette__chord">{item.chord}</kbd> : null}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div className="palette__shadow" aria-hidden="true" hidden={!moreBelow} />
      </div>
    </div>
  );
}

// The accessible name of a row (022, 025): name, context and status where it has one. Every row keeps its context in
// the name even when the visible row omits it.
function optionName(item: PaletteItem): string | undefined {
  if (item.moreCount !== undefined) return `${item.name}, ${item.moreCount} more`;
  if (item.chips !== undefined) return [item.name, item.context, ...item.chips].filter((part) => part !== '').join(', ');
  const named = paletteOptionLabel(item);
  if (named !== undefined) return named;
  return item.context !== '' ? `${item.name}, ${item.context}` : undefined;
}

// A task row (102): title, muted key, chips. When space runs out the key truncates first, then the status chip, then the
// title, which keeps at least 35% of the row. A short key or status never truncates, so none is padded to the minimum.
// The thresholds (30, 6, 8) pick the `--long` rules in app.css.
function TaskRowContent({ item }: { item: PaletteItem }) {
  const [status = '', ...others] = item.chips ?? [];
  return (
    <>
      <span className={item.name.length > 30 ? 'palette__name palette__name--long' : 'palette__name'}>
        {item.name}
      </span>
      {item.context === '' ? null : <span className={item.context.length > 6 ? 'palette__context palette__context--long' : 'palette__context'}>{item.context}</span>}
      <span className={status.length > 8 ? 'chip palette__status palette__status--long' : 'chip palette__status'}>
        <span className="palette__status-text">{status}</span>
      </span>
      {others.map((chip, at) => (
        <span key={at} className="chip">
          {chip}
        </span>
      ))}
    </>
  );
}

// Key, title and status, since all three can be truncated (102).
function taskTooltip(item: PaletteItem): string {
  const parts = item.context === '' ? [item.name] : [item.context, item.name];
  const changed = item.changed === true ? [STRINGS.tasks.changedChip] : [];
  return [...parts, item.chips?.[0] ?? '', ...changed].join(' — ');
}
