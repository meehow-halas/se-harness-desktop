import { isDisplayStatus, statusDisplay } from './display';

// The status Badge (011): icon and text, never colour alone. `narrow` uses the short form (tile header).
export function StatusBadge(props: { status: string | null; narrow?: boolean }) {
  if (!isDisplayStatus(props.status)) return null;
  const display = statusDisplay(props.status);
  return (
    <span className={`status-badge status-badge--${props.status}`} title={display.tooltip}>
      <span aria-hidden="true" data-icon={display.icon} className="status-badge__icon" />
      <span className="status-badge__text">{props.narrow ? display.short : display.label}</span>
    </span>
  );
}

// The unread marker (011): a filled dot with a text alternative. Shape, not colour, carries the meaning.
export function UnreadDot(props: { count: number }) {
  if (props.count <= 0) return null;
  const text = props.count === 1 ? 'unread' : `${props.count} unread`;
  return (
    <span className="unread-dot" aria-hidden="false" title={text}>
      <span className="visually-hidden">{text}</span>
    </span>
  );
}
