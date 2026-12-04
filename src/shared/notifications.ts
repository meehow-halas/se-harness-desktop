// Notifications, badge and tray (012). Shared by main, preload and renderer.

export const APP_DISPLAY_NAME = 'SE Harness';

export type NotifiedStatus = 'needs_input' | 'idle' | 'error';

// Settings table keys. Each is on unless `false` is stored.
export const NOTIFY_KEYS: Record<NotifiedStatus, string> = {
  needs_input: 'notifications.needsInput',
  idle: 'notifications.idle',
  error: 'notifications.error',
};

// What a clicked notification or tray item asks the window to show, resolved when the window asks for it.
export type OpenRequestDto =
  | { kind: 'session'; sessionId: string; workspaceId: string; projectId: string }
  | { kind: 'missing' }
  | { kind: 'canvas' };

// `failed`: the last notification was refused by the system.
export interface NotificationStateDto {
  failed: boolean;
}

export type TestNotificationResultDto = { ok: true } | { ok: false; message: string };
