import type { StatusAggregateDto } from '../../shared/api';
import { Icon } from '../ui/Icon';
import { isDisplayStatus, statusDisplay } from './display';

// The id of a tree node's status sentence, which the tree item points at with aria-describedby.
export function treeStatusDescId(place: 'project' | 'workspace', id: string): string {
  return `status-desc-${place}-${id}`;
}

// One sentence for the tooltip and the accessible description of a tree node (011 aggregation). A project node has no
// session count. Empty when the node has no sessions.
export function nodeStatusSentence(node: string, sessionCount: number | null, agg: StatusAggregateDto | undefined): string {
  if (!agg || !isDisplayStatus(agg.top)) return '';
  const head = [node];
  if (sessionCount !== null) head.push(sessionCount === 1 ? '1 session' : `${sessionCount} sessions`);
  head.push(statusDisplay(agg.top).label);
  if (agg.attention > 0) head.push(agg.attention === 1 ? '1 needs attention' : `${agg.attention} need attention`);
  const c = agg.counts;
  const segments: Array<[number, string]> = [
    [c.needsInput, 'needs input'],
    [c.error, 'error'],
    [c.working, 'working'],
    [c.idle, 'idle'],
    [c.unknown, 'unknown'],
    [c.exited, 'exited'],
  ];
  const counted = segments
    .filter(([n]) => n > 0)
    .map(([n, label]) => `${n} ${label}`)
    .join(', ');
  return [head.join(', '), counted, c.unread > 0 ? `${c.unread} unread` : ''].filter((part) => part !== '').join('; ');
}

// The status slot of a tree node (011): the unread dot, then one pill with the top status icon and the attention number
// (hidden at 0). The slot has no room for the status label: the icon shape, not colour, tells the status. The counters are only in the sentence.
export function TreeStatus({
  node,
  sessionCount,
  agg,
  loading,
  descId,
  costText = '',
  costSummary = '',
}: {
  node: string;
  sessionCount: number | null;
  agg: StatusAggregateDto | undefined;
  loading: boolean;
  descId: string;
  // The cost (015) of the node, moved here from the row (020 D5): tooltip and description, not visible text.
  costText?: string;
  // The short cost line of the tooltip (one line); the description keeps costText.
  costSummary?: string;
}) {
  const status = loading ? '' : nodeStatusSentence(node, sessionCount, agg);
  const cost = loading ? '' : costText;
  const sentence = [status, cost].filter((part) => part !== '').join(' · ');
  // The tooltip is read at a glance: each part of the status sentence and the cost on its own line. The accessible
  // description (below) stays one sentence.
  const tooltip = [...status.split('; '), loading ? '' : costSummary].filter((part) => part !== '').join('\n');
  return (
    <span className="tree-slot tree-slot-status tree-status" aria-busy={loading || undefined} title={tooltip || undefined}>
      {sentence !== '' && agg && isDisplayStatus(agg.top) ? (
        <span aria-hidden="true" className="tree-status__visual">
          {agg.counts.unread > 0 ? <span className="unread-dot" /> : null}
          <span className={`status-badge status-badge--${agg.top}`}>
            <Icon name={statusDisplay(agg.top).icon} className="status-badge__icon" />
            {agg.attention > 0 ? <span className="tree-status__attention">{agg.attention}</span> : null}
          </span>
        </span>
      ) : null}
      <span className="visually-hidden" id={descId}>
        {sentence}
      </span>
    </span>
  );
}
