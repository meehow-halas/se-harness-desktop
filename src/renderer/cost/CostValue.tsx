import type { CostAggregateDto } from '../../shared/api';
import { formatCost } from './costFormat';

// The id of a cost description (015 D5, WCAG 1.3.1). Each place that shows a cost has its own id, since the tree and a
// frame can show the same workspace; the owner of the cost points at it with aria-describedby.
export function costDescId(place: 'tree-project' | 'tree-workspace' | 'frame' | 'tile' | 'open-view', id: string): string {
  return `cost-desc-${place}-${id}`;
}

// A cost slot (015 D17): the slot keeps its size empty or filled. The visible text is aria-hidden; the description is
// visually hidden text in the same element (D5: marks and tokens are carried in words, not colour). Slots are not tab
// stops; the details table is the keyboard route.
export function CostValue({
  className,
  agg,
  error = false,
  descId,
  blankWhenNone = false,
}: {
  className: string;
  agg: CostAggregateDto | null | undefined;
  error?: boolean;
  descId?: string;
  // Without usage the slot shows nothing instead of the dash; the description stays for assistive technology.
  blankWhenNone?: boolean;
}) {
  const cost = formatCost(agg, { error });
  if (cost.state === 'loading') {
    // The description id still resolves (to empty text) so aria-describedby on the owner never dangles.
    return (
      <span className={className} aria-busy="true">
        <span className="visually-hidden" id={descId} />
      </span>
    );
  }
  return (
    <span className={className} data-cost-state={cost.state}>
      {/* The tooltip sits on the hidden-from-AT text; the description is exposed once, through the visually hidden copy. */}
      <span aria-hidden="true" title={cost.description}>
        {blankWhenNone && cost.state === 'none' ? '' : cost.text}
      </span>
      <span className="visually-hidden" id={descId}>
        {cost.description}
      </span>
    </span>
  );
}
