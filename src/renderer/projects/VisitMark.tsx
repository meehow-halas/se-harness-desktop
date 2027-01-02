import { STRINGS } from './strings';

// The visit number of a session (135), in the tree and the palette. Decorative for assistive technology: the row's
// description or accessible name says it.
export function VisitMark({ number }: { number: number }) {
  return (
    <span className={number === 1 ? 'visit-mark visit-mark--first' : 'visit-mark'} aria-hidden="true" title={STRINGS.visits.tooltip(number)}>
      {number}
    </span>
  );
}
