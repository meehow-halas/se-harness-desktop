import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

// The one empty-state pattern (025): a decorative 24 px icon, one sentence saying what will appear here, and the one
// action that leads there when one exists. Left-aligned on the content edge (024 A7).
export function EmptyState(props: { icon: IconName; text: string; action?: ReactNode }) {
  return (
    <div className="empty-state empty-state--start">
      <Icon name={props.icon} className="empty-state__icon" />
      <p>{props.text}</p>
      {props.action ? <div className="empty-state__actions">{props.action}</div> : null}
    </div>
  );
}
