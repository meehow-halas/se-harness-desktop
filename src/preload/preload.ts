import { contextBridge, ipcRenderer } from 'electron';
import { IPC, type JsonValue, type SehApi } from '../shared/api';

// Named functions only. The renderer never gets ipcRenderer itself.
const api: SehApi = {
  ping: () => ipcRenderer.invoke(IPC.ping),
  uiState: {
    get: (key: string, fallback?: JsonValue) => ipcRenderer.invoke(IPC.uiStateGet, key, fallback),
    set: (key: string, value: JsonValue) => ipcRenderer.invoke(IPC.uiStateSet, key, value),
  },
  settings: {
    get: (key: string, fallback?: JsonValue) => ipcRenderer.invoke(IPC.settingsGet, key, fallback),
    set: (key: string, value: JsonValue) => ipcRenderer.invoke(IPC.settingsSet, key, value),
  },
};

contextBridge.exposeInMainWorld('seh', api);
