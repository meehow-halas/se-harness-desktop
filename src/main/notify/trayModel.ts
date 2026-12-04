// What the badge and the tray show (012), built from the 011 aggregation.

import { APP_DISPLAY_NAME } from '../../shared/notifications';
import type { Aggregate } from '../status/aggregate';
import type { AttentionEntry, AttentionState } from '../status/summary';

export const MENU_NAME_MAX = 60;

export type TrayVariant = 'default' | 'working' | 'idleUnread' | 'needsInput' | 'error';

export interface TrayModel {
  count: number;
  variant: TrayVariant;
  tooltip: string;
  header: string;
  items: { sessionId: string; label: string }[];
}

// The 011 labels (renderer/status/display.ts); a test keeps the two in step.
export const STATE_LABEL: Record<AttentionState, string> = {
  needs_input: 'Needs input',
  maybe_needs_input: 'Maybe needs input',
  error: 'Error',
  idle_unread: 'Idle, unread',
};

export function trayVariant(overall: Aggregate): TrayVariant {
  if (overall.top === 'needs_input' || overall.top === 'maybe_needs_input') return 'needsInput';
  if (overall.top === 'error') return 'error';
  // With no needs input or error on top, the only thing that can need attention is an unread idle.
  if (overall.top === 'idle' && overall.attention > 0) return 'idleUnread';
  if (overall.top === 'working' || overall.top === 'starting') return 'working';
  return 'default';
}

export function attentionHeader(count: number): string {
  if (count === 0) return 'No sessions need attention';
  return count === 1 ? '1 session needs attention' : `${count} sessions need attention`;
}

export function trayModel(
  overall: Aggregate,
  entries: readonly AttentionEntry[],
  describe: (sessionId: string) => { name: string; workspace: string } | null,
): TrayModel {
  const items = entries.flatMap((entry) => {
    const place = describe(entry.sessionId);
    if (!place) return [];
    const name = place.name.length > MENU_NAME_MAX ? `${place.name.slice(0, MENU_NAME_MAX - 1)}…` : place.name;
    return [{ sessionId: entry.sessionId, label: `${name} (${place.workspace}) — ${STATE_LABEL[entry.state]}` }];
  });
  return {
    count: overall.attention,
    variant: trayVariant(overall),
    tooltip: overall.summary === '' ? APP_DISPLAY_NAME : `${APP_DISPLAY_NAME}: ${overall.summary}`,
    header: attentionHeader(overall.attention),
    items,
  };
}

export type TrayMenuItem = { type: 'separator' } | { label: string; enabled?: boolean; click?: () => void };

export interface TrayActions {
  openSession(sessionId: string): void;
  showWindow(): void;
  quit(): void;
}

export function trayMenu(model: TrayModel, actions: TrayActions): TrayMenuItem[] {
  const sessions: TrayMenuItem[] = model.items.map((item) => ({ label: item.label, click: () => actions.openSession(item.sessionId) }));
  return [
    { label: model.header, enabled: false },
    ...(sessions.length > 0 ? [{ type: 'separator' } as const, ...sessions] : []),
    { type: 'separator' },
    { label: 'Show window', click: () => actions.showWindow() },
    { label: 'Quit', click: () => actions.quit() },
  ];
}

// Applies a model only when it differs from the last one, so the menu is rebuilt on change and not on every tick.
export function onModelChange(read: () => TrayModel, apply: (model: TrayModel) => void): () => void {
  let last: string | null = null;
  return () => {
    const model = read();
    const key = JSON.stringify(model);
    if (key === last) return;
    apply(model);
    last = key;
  };
}
