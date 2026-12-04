import type { StatusAggregateDto } from '../../shared/api';
import { isDisplayStatus, statusDisplay, type StatusDisplay } from './display';

// The 64 px slot has no room for the status label, so the pill shows a glyph per icon: shape, not colour, tells the status.
const GLYPHS: Record<StatusDisplay['icon'], string> = {
  hourglass: '⧗',
  activity: '▶',
  bell: '!',
  'bell-outline': '!?',
  'check-circle': '✓',
  'alert-circle': '✕',
  stop: '■',
  question: '?',
};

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
// (hidden at 0). The counters are only in the sentence.
export function TreeStatus({
  node,
  sessionCount,
  agg,
  loading,
  descId,
}: {
  node: string;
  sessionCount: number | null;
  agg: StatusAggregateDto | undefined;
  loading: boolean;
  descId: string;
}) {
  const sentence = loading ? '' : nodeStatusSentence(node, sessionCount, agg);
  return (
    <span className="tree-slot tree-slot-status tree-status" aria-busy={loading || undefined} title={sentence || undefined}>
      {sentence !== '' && agg && isDisplayStatus(agg.top) ? (
        <span aria-hidden="true" className="tree-status__visual">
          {agg.counts.unread > 0 ? <span className="unread-dot" /> : null}
          <span className={`status-badge status-badge--${agg.top}`}>
            <span data-icon={statusDisplay(agg.top).icon}>{GLYPHS[statusDisplay(agg.top).icon]}</span>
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
