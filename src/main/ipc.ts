import { IPC, type JsonValue } from '../shared/api';
import type { KeyValueStore } from './db/keyValueStore';

export interface IpcHandleTarget {
  handle(channel: string, listener: (event: unknown, ...args: unknown[]) => unknown): void;
}

export interface IpcStores {
  uiState: KeyValueStore;
  settings: KeyValueStore;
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
  ipc.handle(IPC.settingsSet, (_e, key, value) => stores.settings.set(key, value));
}
