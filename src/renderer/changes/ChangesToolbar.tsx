import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { ChangeEntryDto } from '../../shared/changes';
import { STRINGS } from '../projects/strings';

// About 12 characters of the trigger's caption text: below this the total gives way.
const MIN_TRIGGER_TEXT_PX = 84;

// The line counts of the listed files. A file without one (binary, too large) is not in the sums.
export function sumCounts(entries: readonly ChangeEntryDto[]): { added: number; removed: number; counted: number; uncounted: number } {
  const total = { added: 0, removed: 0, counted: 0, uncounted: 0 };
  for (const { added, removed } of entries) {
    if (added === null || removed === null) {
      total.uncounted += 1;
      continue;
    }
    total.counted += 1;
    total.added += added;
    total.removed += removed;
  }
  return total;
}

// Whether the row, with the total in it, would leave the trigger too short. The total keeps its box while it is hidden,
// so the answer does not depend on the current state.
function isNarrow(row: HTMLElement, hasTotal: boolean): boolean {
  const label = row.querySelector<HTMLElement>('.changes-compare');
  const text = label?.querySelector<HTMLElement>('.select__value');
  if (!label || !text || !hasTotal) return false;
  const style = getComputedStyle(row);
  const gap = parseFloat(style.columnGap) || 0;
  const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
  const others = Array.from(row.children).filter((el): el is HTMLElement => el instanceof HTMLElement && el !== label);
  const used = others.reduce((sum, el) => sum + el.offsetWidth, 0) + gap * others.length;
  const triggerMin = label.offsetWidth - text.clientWidth + Math.min(text.scrollWidth, MIN_TRIGGER_TEXT_PX);
  return used + triggerMin > row.clientWidth - padding;
}

// The second header row of the Changes pane (104): the comparison trigger, the file count, the line total and the
// options button. It never wraps: when the trigger would get too short, the total moves into the count's tooltip.
export function ChangesToolbar({ trigger, entries, options }: { trigger: ReactNode; entries: readonly ChangeEntryDto[] | null; options: ReactNode }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const totalRef = useRef<HTMLSpanElement>(null);
  const [narrow, setNarrow] = useState(false);
  const total = entries === null ? null : sumCounts(entries);
  const showTotal = total !== null && total.counted > 0;

  const fit = useCallback((): void => {
    if (rowRef.current !== null) setNarrow(isNarrow(rowRef.current, totalRef.current !== null));
  }, []);
  // Any new content (a longer trigger, other counts) can change what fits; the pane's own width reports through the observer.
  useLayoutEffect(fit);
  useLayoutEffect(() => {
    if (rowRef.current === null || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit);
    observer.observe(rowRef.current);
    return () => observer.disconnect();
  }, [fit]);

  const lines = total === null || !showTotal ? null : STRINGS.changes.lineTotal(total.added, total.removed);
  const missing = total === null || total.uncounted === 0 ? null : STRINGS.changes.uncounted(total.uncounted);
  const totalText = [lines, missing].filter((t) => t !== null).join('. ');
  const countText = entries === null ? '' : [STRINGS.changes.count(entries.length), narrow && totalText !== '' ? totalText : null].filter((t) => t !== null).join('. ');
  return (
    <div ref={rowRef} className="changes-toolbar">
      <span className="worktree-select__label changes-toolbar__label" aria-hidden="true">
        {STRINGS.changes.compare.label}
      </span>
      {trigger}
      {entries !== null ? (
        <span className="changes-panel__count changes-toolbar__count" title={countText}>
          <span aria-hidden="true">{STRINGS.changes.files(entries.length)}</span>
          <span className="visually-hidden">{countText}</span>
        </span>
      ) : null}
      {total !== null && lines !== null ? (
        <span ref={totalRef} className={`changes-panel__count${narrow ? ' changes-toolbar__total--hidden' : ''}`} title={missing ?? undefined} aria-hidden={narrow || undefined}>
          <span aria-hidden="true">{`+${total.added} −${total.removed}`}</span>
          <span className="visually-hidden">{totalText}</span>
        </span>
      ) : null}
      {options}
    </div>
  );
}
