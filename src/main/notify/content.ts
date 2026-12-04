// Notification texts (012): a title in the 011 live-region wording and a one-line body without terminal text.

import type { NotifiedStatus } from '../../shared/notifications';

export const BODY_MAX = 120;

export interface SessionPlace {
  name: string;
  project: string;
  workspace: string;
}

export interface NotificationText {
  title: string;
  body: string;
}

export function oneLine(text: string, max: number = BODY_MAX): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

// `reason` is the adapter's own explanation of the status, when it gave one.
export function notificationFor(status: NotifiedStatus, place: SessionPlace, reason: string | null): NotificationText {
  const where = `${place.project} › ${place.workspace}`;
  if (status === 'needs_input') return { title: `${place.name} needs input`, body: oneLine(reason ?? where) };
  if (status === 'error') return { title: `${place.name} has an error`, body: oneLine(reason ?? 'Open the session to see details.') };
  return { title: `${place.name} is idle`, body: oneLine(`Ready for your next prompt. ${where}`) };
}

export function burstNotification(sessions: number): NotificationText {
  return { title: `${sessions} sessions need you`, body: 'Open the app to see them.' };
}
