import { contextBridge, ipcRenderer } from 'electron';
import {
  IPC,
  type FrameGeometryDto,
  type HarnessProfileInput,
  type JsonValue,
  type ProjectInputDto,
  type SehApi,
  type WorkspaceInputDto,
} from '../shared/api';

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
  harness: {
    list: () => ipcRenderer.invoke(IPC.harnessList),
    save: (input: HarnessProfileInput) => ipcRenderer.invoke(IPC.harnessSave, input),
    remove: (id: string, replacementId?: string) => ipcRenderer.invoke(IPC.harnessRemove, id, replacementId),
    restoreBuiltIns: () => ipcRenderer.invoke(IPC.harnessRestore),
    tmux: () => ipcRenderer.invoke(IPC.harnessTmux),
  },
  dialog: {
    pickDirectory: () => ipcRenderer.invoke(IPC.dialogPickDirectory),
  },
  projects: {
    list: () => ipcRenderer.invoke(IPC.projectList),
    create: (input: ProjectInputDto) => ipcRenderer.invoke(IPC.projectCreate, input),
    update: (id: string, input: ProjectInputDto) => ipcRenderer.invoke(IPC.projectUpdate, id, input),
    listWorkspaces: (projectId: string) => ipcRenderer.invoke(IPC.workspaceList, projectId),
    createWorkspace: (projectId: string, input: WorkspaceInputDto, place: { x: number; y: number }) =>
      ipcRenderer.invoke(IPC.workspaceCreate, projectId, input, place),
    updateWorkspace: (id: string, input: WorkspaceInputDto) => ipcRenderer.invoke(IPC.workspaceUpdate, id, input),
    setGeometry: (id: string, geometry: FrameGeometryDto) => ipcRenderer.invoke(IPC.workspaceSetGeometry, id, geometry),
  },
};

contextBridge.exposeInMainWorld('seh', api);
