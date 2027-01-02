import type { StatusAggregateDto } from '../../shared/api';
import { Icon } from '../ui/Icon';
import { isDisplayStatus, statusDisplay } from './display';

// The id of a tree node's status sentence, which the tree item points at with aria-describedby.
export function treeStatusDescId(place: 'project' | 'workspace', id: string): string {
  return `status-desc-${place}-${id}`;
}

// The live counts of a node (025 B6): sessions running and not waiting (R), and sessions needing input (N). The sidebar
// chip shows R + N, the sessions that are running; a row with none shows no chip.
export function liveSummary(agg: StatusAggregateDto | undefined): { total: number; needs: number; text: string } {
  if (!agg) return { total: 0, needs: 0, text: '' };
  const needs = agg.counts.needsInput;
  const running = agg.counts.working + agg.counts.idle + agg.counts.unknown + agg.counts.error;
  const parts = [running > 0 ? `${running} running` : '', needs > 0 ? `${needs} ${needs === 1 ? 'needs' : 'need'} input` : ''].filter((p) => p !== '');
  return { total: running + needs, needs, text: parts.join(', ') };
}

// One sentence for the tooltip and the accessible description of a tree node (011 aggregation, 025 counts). Empty when
// the node has no status.
export function nodeStatusSentence(node: string, agg: StatusAggregateDto | undefined): string {
  if (!agg || !isDisplayStatus(agg.top)) return '';
  const head = [node];
  const live = liveSummary(agg).text;
  if (live !== '') head.push(live);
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
// (hidden at 0). Sessions needing input (025) take the pill: its bell and need colours show that number instead. The slot
// has no room for the status label: the icon shape, not colour, tells the status. The counters are only in the sentence.
export function TreeStatus({
  node,
  agg,
  loading,
  descId,
  costText = '',
  costSummary = '',
  visitText = '',
}: {
  node: string;
  agg: StatusAggregateDto | undefined;
  loading: boolean;
  descId: string;
  // The cost (015) of the node, moved here from the row (020 D5): tooltip and description, not visible text.
  costText?: string;
  // The short cost line of the tooltip (one line); the description keeps costText.
  costSummary?: string;
  // The visit number of a collapsed row (135): the end of the description, not of the tooltip.
  visitText?: string;
}) {
  const status = loading ? '' : nodeStatusSentence(node, agg);
  const cost = loading ? '' : costText;
  // The status pill shows for a status or a cost, never for a visit number alone.
  const hasStatus = status !== '' || cost !== '';
  const sentence = [status, cost, visitText].filter((part) => part !== '').join(' · ');
  // The tooltip is read at a glance: each part of the status sentence and the cost on its own line. The accessible
  // description (below) stays one sentence.
  const tooltip = [...status.split('; '), loading ? '' : costSummary].filter((part) => part !== '').join('\n');
  return (
    <span className="tree-slot tree-slot-status tree-status" aria-busy={loading || undefined} title={tooltip || undefined}>
      {hasStatus && agg && isDisplayStatus(agg.top) ? (
        <span aria-hidden="true" className="tree-status__visual">
          {agg.counts.unread > 0 ? <span className="unread-dot" /> : null}
          {agg.counts.needsInput > 0 ? (
            <span className="status-badge status-badge--needs_input">
              <Icon name="bell" className="status-badge__icon" />
              <span className="tree-status__attention">{agg.counts.needsInput}</span>
            </span>
          ) : (
            <span className={`status-badge status-badge--${agg.top}`}>
              <Icon name={statusDisplay(agg.top).icon} className="status-badge__icon" />
              {agg.attention > 0 ? <span className="tree-status__attention">{agg.attention}</span> : null}
            </span>
          )}
        </span>
      ) : null}
      <span className="visually-hidden" id={descId}>
        {sentence}
      </span>
    </span>
  );
}
