import { IPC, type JsonValue } from '../shared/api';
import type { KeyValueStore } from './db/keyValueStore';
import { isSessionLimitKey, sessionLimitSaveError } from '../shared/sessionLimit';

export interface IpcHandleTarget {
  handle(channel: string, listener: (event: unknown, ...args: unknown[]) => unknown): void;
}

export interface IpcStores {
  uiState: KeyValueStore;
  settings: KeyValueStore;
  // Called after a setting is written (007: the keep-awake assertion follows it at once).
  onSettingSet?: (key: string) => void;
}

export function registerIpc(ipc: IpcHandleTarget, stores: IpcStores): void {
  ipc.handle(IPC.ping, () => 'pong');
  ipc.handle(IPC.uiStateGet, (_e, key, fallback) =>
    stores.uiState.get(key, fallback as JsonValue | undefined),
  );
  ipc.handle(IPC.uiStateSet, (_e, key, value) => stores.uiState.set(key, value));
  ipc.handle(IPC.settingsGet, (_e, key, fallback) =>
    stores.settings.get(key, fallback as JsonValue | undefined),
  );
  ipc.handle(IPC.settingsSet, (_e, key, value) => {
    // 045: the main process refuses an out-of-range or non-integer session limit, whatever the window sent.
    if (typeof key === 'string' && isSessionLimitKey(key)) {
      const refused = sessionLimitSaveError(key, value);
      if (refused !== null) throw new Error(refused);
    }
    stores.settings.set(key, value);
    stores.onSettingSet?.(typeof key === 'string' ? key : '');
  });
}
