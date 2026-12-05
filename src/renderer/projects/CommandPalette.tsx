import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { filterPalette, paletteOptionLabel, type PaletteItem } from './shortcutTargets';
import { StatusBadge, UnreadDot } from '../status/StatusBadge';
import { Icon } from '../ui/Icon';

// Command palette (018): one field, grouped results, Up / Down wrap, Enter runs, Esc closes and focus goes back to
// where it was (the terminal included).
// `status`: while the sessions load, skeleton rows; on failure a message with Retry. Actions stay usable in every state.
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
  const listId = useId();
  const opener = useRef<HTMLElement | null>(document.activeElement as HTMLElement | null);

  // On close focus goes back to the opener, unless a picked result already moved it to its own target (a frame, 022).
  useEffect(() => {
    const returnTo = opener.current;
    return () => {
      const now = document.activeElement;
      if (now === null || now === document.body || !now.isConnected) returnTo?.focus?.();
    };
  }, []);

  const sections = useMemo(() => filterPalette(items, query), [items, query]);
  const flat = useMemo(() => sections.flatMap((s) => s.items), [sections]);

  // The first row is preselected again whenever the query changes.
  useEffect(() => setActive(0), [query]);

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (flat.length === 0) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => (((a + step) % flat.length) + flat.length) % flat.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const item = flat[active];
      if (item && !item.disabled) onRun(item);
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
        <div id={listId} role="listbox" aria-label="Results" className="palette__list">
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
              {section.items.map((item) => {
                index += 1;
                const i = index;
                return (
                  <div
                    key={item.id}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    aria-disabled={item.disabled === true}
                    aria-label={paletteOptionLabel(item)}
                    className={i === active ? 'palette__row palette__row--active' : 'palette__row'}
                    onMouseMove={() => setActive(i)}
                    onClick={() => !item.disabled && onRun(item)}
                  >
                    {item.group === 'Archived sessions' ? <Icon name="archive" className="palette__icon" /> : null}
                    <span className="palette__name">{item.name}</span>
                    <span className="palette__context">{item.context}</span>
                    {item.status !== undefined ? <StatusBadge status={item.status} /> : null}
                    {item.unread === true ? <UnreadDot count={1} /> : null}
                    {item.finalStatus !== undefined ? <span className="badge">{item.finalStatus}</span> : null}
                    {item.chord ? <kbd className="palette__chord">{item.chord}</kbd> : null}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
