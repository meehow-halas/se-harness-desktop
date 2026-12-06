import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type UIEvent } from 'react';
import { filterPalette, paletteOptionLabel, type PaletteItem } from './shortcutTargets';
import { SessionStatusBadge, StatusBadge, UnreadDot } from '../status/StatusBadge';
import { Icon } from '../ui/Icon';

// Command palette (018): one field, grouped results, Up / Down wrap, Enter runs, Esc closes and focus goes back to
// where it was (the terminal included).
// `status`: while the sessions load, skeleton rows; on failure a message with Retry. Actions stay usable in every state.
// 025: the empty query leads with Needs input and recent sessions, "Show all sessions" lists the rest in place, a run of
// rows with one context shows it once as a sub-heading, and a shadow at the bottom shows that more rows follow.
export function CommandPalette(props: {
  items: readonly PaletteItem[];
  status: 'loading' | 'ready' | 'error';
  onRetry(): void;
  onRun(item: PaletteItem): void;
  onClose(): void;
}) {
  const { items, status, onRetry, onRun, onClose } = props;
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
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

  const sections = useMemo(() => filterPalette(items, query, expanded), [items, query, expanded]);
  const flat = useMemo(() => sections.flatMap((s) => s.items), [sections]);

  // The first row is preselected again whenever the query changes; typing collapses "Show all sessions" (025).
  useEffect(() => {
    setActive(0);
    setExpanded(false);
    setAnnouncement('');
  }, [query]);

  // The bottom shadow is shown only while rows are below the visible part of the list (025).
  function updateMoreBelow(el: HTMLElement | null): void {
    if (el === null) return setMoreBelow(false);
    setMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 1);
  }
  useEffect(() => updateMoreBelow(listRef.current), [sections, status]);

  function onScroll(e: UIEvent<HTMLDivElement>) {
    updateMoreBelow(e.currentTarget);
  }

  // "Show all sessions" keeps the palette open: the rest of the sessions replace the row, focus stays in the field, and
  // the first added row (the one that took the row's place) becomes active.
  function showAll(count: number) {
    setExpanded(true);
    setAnnouncement(`${count} more sessions shown`);
  }

  function activate(item: PaletteItem) {
    if (item.disabled) return;
    if (item.moreCount !== undefined) return showAll(item.moreCount);
    onRun(item);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (flat.length === 0) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => (((a + step) % flat.length) + flat.length) % flat.length);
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
        <input
          className="palette__field"
          type="text"
          role="combobox"
          aria-label="Command palette"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={flat[active] ? `${listId}-${active}` : undefined}
          placeholder="Search or run..."
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <span className="visually-hidden" role="status" aria-live="polite">
          {announcement}
        </span>
        <div ref={listRef} id={listId} role="listbox" aria-label="Results" className="palette__list" onScroll={onScroll}>
          {status === 'loading' ? (
            <div className="palette__skeleton" role="status" aria-label="Loading results">
              <span className="palette__skeleton-row" aria-hidden="true" />
              <span className="palette__skeleton-row" aria-hidden="true" />
              <span className="palette__skeleton-row" aria-hidden="true" />
            </div>
          ) : null}
          {status === 'error' ? (
            <p className="palette__empty" role="alert">
              Some results could not be loaded.{' '}
              <button type="button" className="palette__retry" onClick={onRetry}>
                Retry
              </button>
            </p>
          ) : null}
          {flat.length === 0 && status !== 'loading' ? <p className="palette__empty">{`No results for "${query}".`}</p> : null}
          {sections.map((section) => (
            <div key={section.group} role="group" aria-label={section.group}>
              <div className="palette__group" aria-hidden="true">
                {section.group}
              </div>
              {section.items.map((item, at) => {
                index += 1;
                const i = index;
                // A run of two or more rows with one context shows it once, as a sub-heading (025).
                const prev = section.items[at - 1];
                const next = section.items[at + 1];
                const shared = item.context !== '' && (prev?.context === item.context || next?.context === item.context);
                const runStart = shared && prev?.context !== item.context;
                const inRun = shared && item.moreCount === undefined;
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
                      aria-disabled={item.disabled === true}
                      aria-label={optionName(item)}
                      className={i === active ? 'palette__row palette__row--active' : 'palette__row'}
                      onMouseMove={() => setActive(i)}
                      onClick={() => activate(item)}
                    >
                      {item.group === 'Archived sessions' ? <Icon name="archive" className="palette__icon" /> : null}
                      {item.moreCount !== undefined ? <Icon name="chevron-down" className="palette__icon" /> : null}
                      <span className="palette__name">{item.name}</span>
                      {inRun || item.context === '' || item.moreCount !== undefined ? null : <span className="palette__context">{item.context}</span>}
                      {item.moreCount !== undefined ? <span className="palette__count">{item.moreCount}</span> : null}
                      {item.endedView !== undefined ? <SessionStatusBadge view={item.endedView} /> : null}
                      {item.endedView === undefined && item.status !== undefined ? <StatusBadge status={item.status} /> : null}
                      {item.unread === true ? <UnreadDot count={1} /> : null}
                      {item.finalStatus !== undefined ? <span className="badge">{item.finalStatus}</span> : null}
                      {item.chord ? <kbd className="palette__chord">{item.chord}</kbd> : null}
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
  const named = paletteOptionLabel(item);
  if (named !== undefined) return named;
  return item.context !== '' ? `${item.name}, ${item.context}` : undefined;
}
