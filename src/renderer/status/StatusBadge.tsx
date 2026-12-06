import { Icon } from '../ui/Icon';
import type { SessionStatusView } from './sessionStatus';
import { isDisplayStatus, statusDisplay } from './display';

// The tooltip text of a status (011): the status tooltip, plus the note (for example "May be out of date"). Null for no badge.
export function badgeTooltip(status: string | null, note?: string): string | null {
  if (!isDisplayStatus(status)) return null;
  const display = statusDisplay(status);
  return note ? `${display.tooltip} ${note}.` : display.tooltip;
}

// The status Badge (011): icon and text, never colour alone. `narrow` uses the short form (tile header).
export function StatusBadge(props: { status: string | null; narrow?: boolean; note?: string }) {
  const tooltip = badgeTooltip(props.status, props.note);
  if (tooltip === null || !isDisplayStatus(props.status)) return null;
  const display = statusDisplay(props.status);
  return (
    <span className={`status-badge status-badge--${props.status}`} title={tooltip}>
      <Icon name={display.icon} className="status-badge__icon" />
      <span className="status-badge__text">{props.narrow ? display.short : display.label}</span>
    </span>
  );
}

// The one status of a session (025): the badge of sessionStatusView. `note` is named after a live status (011 D4).
export function SessionStatusBadge(props: { view: SessionStatusView; narrow?: boolean; note?: string }) {
  const { view } = props;
  const tooltip = props.note && !view.ended ? `${view.tooltip} ${props.note}.` : view.tooltip;
  return (
    <span className={`status-badge status-badge--${view.tone}`} title={tooltip}>
      <Icon name={view.icon} className="status-badge__icon" />
      <span className="status-badge__text">{props.narrow ? view.short : view.label}</span>
    </span>
  );
}

// The unread marker (011): a filled dot with a text alternative. Shape, not colour, carries the meaning.
export function UnreadDot(props: { count: number }) {
  if (props.count <= 0) return null;
  const text = props.count === 1 ? 'unread' : `${props.count} unread`;
  return (
    <span className="unread-dot">
      <span className="visually-hidden">{text}</span>
    </span>
  );
}
