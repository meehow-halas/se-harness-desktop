import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { Dialog, Menu as AriaMenu, MenuItem as AriaMenuItem, Popover, Separator } from 'react-aria-components';
import { Button } from './Button';
import { SearchField } from './Forms';
import { Icon } from './Icon';
import { UI_STRINGS } from './strings';

// A two-level picker (104): a popover with a short menu whose items can open a searchable list in the same place.

// The popover: a named dialog that holds one level at a time. An outside press closes it and leaves focus where it went.
export function PickerPopover({ label, triggerRef, isOpen, onClose, children }: { label: string; triggerRef: RefObject<HTMLButtonElement | null>; isOpen: boolean; onClose(): void; children: ReactNode }) {
  return (
    <Popover
      triggerRef={triggerRef}
      isOpen={isOpen}
      placement="bottom start"
      className="list-popover picker"
      // A press on the trigger is its own toggle.
      shouldCloseOnInteractOutside={(element) => !(triggerRef.current?.contains(element) ?? false)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog aria-label={label} className="picker__dialog">
        {children}
      </Dialog>
    </Popover>
  );
}

export interface PickerItem {
  key: string;
  label: string;
  detail?: string;
  // A short value at the end of the row (a count).
  end?: string;
  disabled?: boolean;
  // The item opens a list level.
  opens?: boolean;
  separatorBefore?: boolean;
}

export function PickerMenu({ label, items, checkedKey, focusKey, onChoose, onEscape }: { label: string; items: readonly PickerItem[]; checkedKey: string; focusKey: string; onChoose(key: string): void; onEscape(): void }) {
  // Focus starts on the named item, once per opening of the level. The items mount after the menu, so the item's own ref
  // takes it.
  const focused = useRef(false);

  function onKey(e: KeyboardEvent<HTMLDivElement>): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onEscape();
      return;
    }
    if (e.key !== 'ArrowRight') return;
    const key = document.activeElement?.getAttribute('data-key');
    const item = items.find((candidate) => candidate.key === key);
    if (item?.opens !== true || item.disabled) return;
    e.preventDefault();
    e.stopPropagation();
    onChoose(item.key);
  }

  return (
    <div className="menu__capture" onKeyDownCapture={onKey}>
      <AriaMenu
        aria-label={label}
        className="menu__items picker__menu"
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[checkedKey]}
        onAction={(key) => {
          const item = items.find((candidate) => candidate.key === key);
          if (item !== undefined && !item.disabled) onChoose(item.key);
        }}
      >
        {items.flatMap((item) => [
          ...(item.separatorBefore ? [<Separator key={`${item.key}-separator`} className="menu__separator" />] : []),
          <AriaMenuItem
            key={item.key}
            id={item.key}
            textValue={item.label}
            isDisabled={item.disabled}
            className="menu__item picker__item"
            ref={(el: HTMLDivElement | null) => {
              if (el === null || focused.current || item.key !== focusKey) return;
              focused.current = true;
              el.focus();
            }}
          >
            <span className="picker__check">{item.key === checkedKey ? <Icon name="check" /> : null}</span>
            <span className="picker__text">
              <span className="picker__label">{item.label}</span>
              {item.detail !== undefined ? <span className="menu__detail picker__detail">{item.detail}</span> : null}
            </span>
            {item.end !== undefined ? <span className="menu__detail">{item.end}</span> : null}
            {item.opens ? <Icon name="chevron-right" className="picker__chevron" /> : null}
          </AriaMenuItem>,
        ])}
      </AriaMenu>
    </div>
  );
}

export interface PickerRow {
  id: string;
  label: string;
  // The full value: the row's tooltip.
  title: string;
  // Lower-case text the search looks in.
  search: string;
  chip?: string;
  end?: string;
  selected: boolean;
}

export type PickerRows = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; rows: readonly PickerRow[] };

// A list level: a back button with the list's name, a search field and the matching rows. Focus stays in the field; the
// active row is announced through aria-activedescendant.
export function PickerList({
  title,
  searchLabel,
  loadingText,
  noMatch,
  content,
  onPick,
  onBack,
  onRetry,
}: {
  title: string;
  searchLabel: string;
  loadingText: string;
  noMatch: string;
  content: PickerRows;
  onPick(id: string): void;
  onBack(): void;
  onRetry(): void;
}) {
  const id = useId();
  const [query, setQuery] = useState('');
  // null: the row starts on the selected one, or the first.
  const [moved, setMoved] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const wanted = query.trim().toLowerCase();
  const rows = content.state === 'ready' ? content.rows.filter((row) => row.search.includes(wanted)) : [];
  const start = wanted === '' ? Math.max(rows.findIndex((row) => row.selected), 0) : 0;
  const active = Math.min(moved ?? start, rows.length - 1);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  useEffect(() => {
    const input = inputRef.current;
    if (input === null) return;
    input.setAttribute('aria-controls', `${id}-list`);
    if (active >= 0) input.setAttribute('aria-activedescendant', `${id}-${active}`);
    else input.removeAttribute('aria-activedescendant');
    listRef.current?.querySelector('[data-focused]')?.scrollIntoView?.({ block: 'nearest' });
  }, [id, active, content, query]);

  function search(text: string): void {
    setQuery(text);
    setMoved(null);
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>): void {
    const inField = e.target === inputRef.current;
    if (e.key === 'Escape') {
      if (query === '') onBack();
      else {
        search('');
        inputRef.current?.focus();
      }
    } else if (inField && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      if (rows.length > 0) setMoved((active + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length);
    } else if (inField && e.key === 'Enter' && !e.nativeEvent.isComposing) {
      if (active >= 0) onPick(rows[active].id);
    } else {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  }

  return (
    <div className="picker__level" onKeyDownCapture={onKey}>
      <Button className="ghost compact picker__back" aria-label={UI_STRINGS.backFrom(title)} onPress={onBack}>
        <Icon name="back" />
        <span>{title}</span>
      </Button>
      <SearchField id={`${id}-search`} label={searchLabel} hideLabel placeholder={searchLabel} value={query} onChange={search} inputRef={inputRef} className="picker__search" />
      {content.state === 'loading' ? (
        <p className="picker__state" role="status">
          {loadingText}
        </p>
      ) : null}
      {content.state === 'error' ? (
        <div className="picker__state" role="alert">
          <p>{content.message}</p>
          <Button
            compact
            onPress={() => {
              // The button goes away with the error.
              inputRef.current?.focus();
              onRetry();
            }}
          >
            {UI_STRINGS.tryAgain}
          </Button>
        </div>
      ) : null}
      {content.state === 'ready' && rows.length === 0 ? (
        <p className="picker__state" role="status">
          {noMatch}
        </p>
      ) : null}
      <div ref={listRef} id={`${id}-list`} role="listbox" aria-label={title} className="picker__list" hidden={rows.length === 0}>
        {rows.map((row, index) => (
          <div
            key={row.id}
            id={`${id}-${index}`}
            role="option"
            aria-selected={row.selected}
            title={row.title}
            className="list-item picker__row"
            data-focused={index === active ? '' : undefined}
            // Focus stays in the search field.
            onMouseDown={(e) => e.preventDefault()}
            onMouseMove={() => {
              if (index !== active) setMoved(index);
            }}
            onClick={() => onPick(row.id)}
          >
            <span className="picker__check">{row.selected ? <Icon name="check" /> : null}</span>
            <span className="picker__label">{row.label}</span>
            {row.chip !== undefined ? <span className="chip">{row.chip}</span> : null}
            {row.end !== undefined ? <span className="menu__detail picker__end">{row.end}</span> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
