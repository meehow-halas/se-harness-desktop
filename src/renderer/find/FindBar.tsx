import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { STRINGS } from '../projects/strings';
import { Button } from '../ui/Button';
import { TextField } from '../ui/Forms';
import { Icon } from '../ui/Icon';
import { findMatches, type TextMatch } from './findText';

// Sent to the element that holds a document or a list of diffs: open its find field, or focus it again (120).
export const FIND_EVENT = 'seh-find';

const GAP = 8;

interface Place {
  top: number;
  right: number;
  maxWidth: number;
}

function paint(matches: readonly TextMatch[], current: number): void {
  // Painted over the text (CSS Custom Highlight API): the document and the selection are not changed.
  const registry = typeof CSS === 'undefined' ? undefined : (CSS as { highlights?: HighlightRegistry }).highlights;
  if (registry === undefined || typeof Highlight === 'undefined') return;
  registry.delete('seh-find');
  registry.delete('seh-find-current');
  if (matches.length === 0) return;
  registry.set('seh-find', new Highlight(...matches.map((m) => m.range)));
  const now = matches[current];
  if (now === undefined) return;
  const highlight = new Highlight(now.range);
  highlight.priority = 1;
  registry.set('seh-find-current', highlight);
}

// Scrolls every scrolling box around the match so that the match is in view, also sideways.
function reveal(range: Range, host: HTMLElement): void {
  if (typeof range.getBoundingClientRect !== 'function') return;
  for (let el = range.startContainer.parentElement; el !== null && el !== host && host.contains(el); el = el.parentElement) {
    const style = getComputedStyle(el);
    const scrolls = (value: string): boolean => value === 'auto' || value === 'scroll';
    const rect = range.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    if (scrolls(style.overflowY) && (rect.top < box.top + GAP || rect.bottom > box.top + el.clientHeight - GAP)) {
      el.scrollTop += rect.top - box.top - el.clientHeight / 3;
    }
    if (scrolls(style.overflowX) && (rect.left < box.left + GAP || rect.right > box.left + el.clientWidth - GAP)) {
      el.scrollLeft += rect.left - box.left - el.clientWidth / 3;
    }
  }
}

export function FindBar({
  hostRef,
  viewport,
  roots,
  keyOf,
  origin,
  notSearched,
  label,
  signal,
  onClose,
}: {
  // The positioned element that holds the card and the searched text.
  hostRef: RefObject<HTMLElement | null>;
  // The scrolling box, within the host, whose top right corner the card stands in.
  viewport: string;
  // The elements whose text is searched, in order.
  roots(): HTMLElement[];
  keyOf?(root: HTMLElement): string;
  // Where the search starts, when it is not the start of the text.
  origin?: HTMLElement | null;
  // Open files that have no text to search.
  notSearched?(): number;
  // Accessible name of the field.
  label: string;
  // Grows each time the field is asked for: it takes the focus and selects its text.
  signal: number;
  // With the root of the current match.
  onClose(current: HTMLElement | null): void;
}) {
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState<{ count: number; current: number; unsearched: number }>({ count: 0, current: 0, unsearched: 0 });
  const [place, setPlace] = useState<Place>({ top: GAP, right: GAP, maxWidth: 320 });
  const [bottom, setBottom] = useState<number | null>(null);
  const card = useRef<HTMLDivElement | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const matches = useRef<TextMatch[]>([]);
  const current = useRef(0);
  const queryRef = useRef(query);
  queryRef.current = query;
  // The text selection from before the field took the focus.
  const selection = useRef<Range | null>(null);

  const box = (): HTMLElement | null => hostRef.current?.querySelector<HTMLElement>(viewport) ?? null;

  function measure(): void {
    const host = hostRef.current;
    const view = box();
    if (host === null || view === null) return;
    const h = host.getBoundingClientRect();
    const v = view.getBoundingClientRect();
    const bar = view.offsetWidth - view.clientWidth;
    const next = { top: v.top - h.top + GAP, right: h.right - v.right + bar + GAP, maxWidth: Math.max(0, Math.min(320, v.width - bar - 2 * GAP)) };
    setPlace((p) => (p.top === next.top && p.right === next.right && p.maxWidth === next.maxWidth ? p : next));
  }

  // The card gives way when it would cover `rect` at the top: it moves to the bottom right corner.
  function avoid(rect: DOMRect): void {
    const view = box();
    const host = hostRef.current;
    const el = card.current;
    if (view === null || host === null || el === null) return;
    const v = view.getBoundingClientRect();
    const own = el.getBoundingClientRect();
    const covered = own.height > 0 && rect.right > own.left && rect.left < own.right && rect.top < v.top + GAP + own.height && rect.bottom > v.top + GAP;
    setBottom(covered ? host.getBoundingClientRect().bottom - v.bottom + GAP : null);
  }

  function goTo(index: number): void {
    current.current = index;
    paint(matches.current, index);
    setShown((s) => ({ ...s, count: matches.current.length, current: index }));
    const match = matches.current[index];
    const host = hostRef.current;
    if (match === undefined || host === null) return setBottom(null);
    reveal(match.range, host);
    const view = box();
    if (view === null || typeof match.range.getBoundingClientRect !== 'function') return;
    // First scroll the match below the card; where the text cannot scroll, the card moves.
    const height = card.current?.getBoundingClientRect().height ?? 0;
    const below = view.getBoundingClientRect().top + GAP + height;
    const rect = match.range.getBoundingClientRect();
    const left = card.current?.getBoundingClientRect().left ?? 0;
    if (rect.top < below && rect.right > left) view.scrollTop -= below - rect.top;
    avoid(match.range.getBoundingClientRect());
  }

  // The first match from the origin on, at or below the top of the view.
  function firstMatch(): number {
    const list = matches.current;
    const all = roots();
    const from = origin ? Math.max(0, all.indexOf(origin.querySelector<HTMLElement>('[data-find-root]') ?? all[0])) : 0;
    const top = box()?.getBoundingClientRect().top ?? 0;
    const eligible = list.map((m, i) => ({ m, i })).filter(({ m }) => all.indexOf(m.root) >= from);
    const visible = eligible.find(({ m }) => typeof m.range.getBoundingClientRect !== 'function' || m.range.getBoundingClientRect().bottom > top);
    return visible?.i ?? eligible[0]?.i ?? 0;
  }

  // `moved`: the query changed, so the search starts over and goes to its match. Else the text changed: stay.
  function search(moved: boolean): void {
    const before = matches.current[current.current]?.key;
    matches.current = findMatches(roots(), queryRef.current, keyOf);
    setShown((s) => ({ ...s, unsearched: notSearched?.() ?? 0 }));
    measure();
    if (moved) return goTo(firstMatch());
    const same = matches.current.findIndex((m) => m.key === before);
    const next = same !== -1 ? same : Math.min(current.current, Math.max(0, matches.current.length - 1));
    current.current = next;
    paint(matches.current, next);
    setShown((s) => ({ ...s, count: matches.current.length, current: next }));
  }
  const searchRef = useRef(search);
  searchRef.current = search;

  useLayoutEffect(() => {
    searchRef.current(true);
  }, [query]);

  useEffect(() => {
    const sel = window.getSelection();
    selection.current = sel !== null && sel.rangeCount > 0 && !sel.isCollapsed && !card.current?.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
  }, []);

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, [signal]);

  // A changed view, a reload, an opened or closed diff: search again.
  useEffect(() => {
    const host = hostRef.current;
    if (host === null) return;
    const observer = new MutationObserver((records) => {
      if (records.some((r) => !card.current?.contains(r.target) && r.target !== card.current)) searchRef.current(false);
    });
    observer.observe(host, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => searchRef.current(false));
    resize?.observe(host);
    // A focused control of the host is never left wholly under the card.
    const onFocus = (e: FocusEvent): void => {
      const target = e.target;
      if (!(target instanceof HTMLElement) || card.current?.contains(target) || target.matches('.changes-diff, .files-preview__content, .changes-list')) return;
      avoid(target.getBoundingClientRect());
    };
    host.addEventListener('focusin', onFocus);
    return () => {
      observer.disconnect();
      resize?.disconnect();
      host.removeEventListener('focusin', onFocus);
      paint([], 0);
    };
    // The host is the same element while the card is shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function step(by: number): void {
    const count = matches.current.length;
    if (count > 0) goTo((current.current + by + count) % count);
  }

  function close(): void {
    const root = matches.current[current.current]?.root ?? null;
    const saved = selection.current;
    onClose(root);
    if (saved !== null && saved.startContainer.isConnected) {
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(saved);
    }
    // A change held while the field had the focus is looked at again.
    document.dispatchEvent(new Event('selectionchange'));
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'Enter' && e.target === input.current) {
      e.preventDefault();
      step(e.shiftKey ? -1 : 1);
    }
  }

  const none = shown.count === 0;
  const arrow = (name: string, icon: 'chevron-up' | 'chevron-down', by: number) => (
    <Button type="button" iconOnly compact softDisabled={none} aria-label={name} title={name} onPress={() => step(by)}>
      <Icon name={icon} />
    </Button>
  );

  return (
    <div
      ref={card}
      className="find-bar"
      data-find-field=""
      style={{ ...(bottom === null ? { top: place.top } : { bottom }), right: place.right, maxWidth: place.maxWidth }}
      onKeyDownCapture={onKey}
    >
      <TextField id="find-query" label={label} hideLabel placeholder={STRINGS.find.placeholder} value={query} inputRef={input} onChange={setQuery} />
      <div className="find-bar__controls">
        <span className="find-bar__count" role="status">
          {query === '' ? '' : none ? STRINGS.find.none : STRINGS.find.count(shown.current + 1, shown.count)}
        </span>
        {arrow(STRINGS.find.previous, 'chevron-up', -1)}
        {arrow(STRINGS.find.next, 'chevron-down', 1)}
        <Button type="button" iconOnly compact aria-label={STRINGS.find.close} title={STRINGS.find.close} onPress={close}>
          <Icon name="close" />
        </Button>
      </div>
      <span className="find-bar__note" role="status">
        {shown.unsearched > 0 ? STRINGS.find.notSearched(shown.unsearched) : ''}
      </span>
    </div>
  );
}

// True while the focus is in a find field: a held refresh is left as it is.
export function inFindField(): boolean {
  return document.activeElement?.closest('[data-find-field]') != null;
}

// True in a find field or a search field above a list: the review note chord does nothing there.
export function inSearchField(): boolean {
  return document.activeElement?.closest('[data-find-field], [data-list-search]') != null;
}
