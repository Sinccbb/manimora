import { contextBridge, ipcRenderer } from 'electron';
import type {
  AIFixRequest,
  AIGenerateRequest,
  ElectronAPI,
  ExportProgressEvent,
  ExportRequest,
  ManimProgressEvent,
  ManimRenderRequest,
} from '../src/types/ipc';
import type { ProjectData } from '../src/types/project';

const api: ElectronAPI = {
  openMediaDialog: () => ipcRenderer.invoke('media:open-dialog'),
  saveProjectDialog: (
    data: ProjectData,
    currentPath: string | null,
    saveAs?: boolean
  ) => ipcRenderer.invoke('project:save', { data, currentPath, saveAs }),
  openProjectDialog: () => ipcRenderer.invoke('project:open'),
  openProjectByPath: (filePath: string) =>
    ipcRenderer.invoke('project:open-path', filePath),
  autosaveProject: (data: ProjectData) =>
    ipcRenderer.invoke('project:autosave', data),
  loadAutosave: () => ipcRenderer.invoke('project:load-autosave'),
  clearAutosave: () => ipcRenderer.invoke('project:clear-autosave'),
  getRecentProjects: () => ipcRenderer.invoke('project:get-recent'),
  chooseExportPathDialog: (defaultName: string, transparentOverlay?: boolean) =>
    ipcRenderer.invoke('export:choose-path', defaultName, transparentOverlay),
  showInFolder: (filePath: string) =>
    ipcRenderer.invoke('shell:show-in-folder', filePath),
  saveVoiceover: (data: Uint8Array, durationSec: number) =>
    ipcRenderer.invoke('voiceover:save', { data, durationSec }),
  probeEnvironment: () => ipcRenderer.invoke('env:probe'),
  toMediaUrl: (filePath: string) =>
    filePath.startsWith('stock/') || filePath.startsWith('audio/')
      ? `./${filePath}`
      : `manimora-media://local/?path=${encodeURIComponent(filePath)}`,

  renderManimClip: (req: ManimRenderRequest) =>
    ipcRenderer.invoke('manim:render', req),
  cancelManimRender: (clipId: string) =>
    ipcRenderer.invoke('manim:cancel', clipId),
  onManimProgress: (cb: (ev: ManimProgressEvent) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, ev: ManimProgressEvent) =>
      cb(ev);
    ipcRenderer.on('manim:progress', handler);
    return () => ipcRenderer.removeListener('manim:progress', handler);
  },

  exportProject: (req: ExportRequest) => ipcRenderer.invoke('export:run', req),
  cancelExport: () => ipcRenderer.invoke('export:cancel'),
  onExportProgress: (cb: (ev: ExportProgressEvent) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, ev: ExportProgressEvent) =>
      cb(ev);
    ipcRenderer.on('export:progress', handler);
    return () => ipcRenderer.removeListener('export:progress', handler);
  },

  aiGenerateManim: (req: AIGenerateRequest) =>
    ipcRenderer.invoke('ai:generate', req),
  aiFixManim: (req: AIFixRequest) => ipcRenderer.invoke('ai:fix', req),
  aiHasEnvKey: () => ipcRenderer.invoke('ai:has-env-key'),
  aiLoadConfig: () => ipcRenderer.invoke('ai:load-config'),
  startCollabHost: () => ipcRenderer.invoke('collab:start-host'),
  stopCollabHost: () => ipcRenderer.invoke('collab:stop-host'),
  getCollabHostInfo: () => ipcRenderer.invoke('collab:get-host-info'),
  aiSaveConfig: (cfg: { apiKey: string; model: string }) =>
    ipcRenderer.invoke('ai:save-config', cfg),
  aiTestKey: (cfg: { apiKey?: string; model?: string }) =>
    ipcRenderer.invoke('ai:test-key', cfg),
};

contextBridge.exposeInMainWorld('manimora', api);
