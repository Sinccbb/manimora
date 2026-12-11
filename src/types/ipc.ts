import type { ContentBounds, MediaAsset, ProjectData } from './project';

export interface OpenMediaResult {
  canceled: boolean;
  assets: MediaAsset[];
  errors: Array<{ filePath: string; message: string }>;
}

export interface SaveProjectResult {
  canceled: boolean;
  filePath?: string;
  error?: string;
}

export interface LoadProjectResult {
  canceled: boolean;
  filePath?: string;
  data?: ProjectData;
  error?: string;
}

export interface EnvironmentCapabilities {
  ffmpegAvailable: boolean;
  ffprobeAvailable: boolean;
  pythonAvailable: boolean;
  manimAvailable: boolean;
  latexAvailable: boolean;
  manimVersion?: string;
  ffmpegVersion?: string;
}

export type ManimQuality = 'draft' | 'high';

export interface ManimRenderRequest {
  clipId: string;
  code: string;
  quality: ManimQuality;
  width: number;
  height: number;
  fps: number;
}

export interface ManimFriendlyError {
  lineNumber?: number;
  friendlyMessage: string;
  rawLog: string;
}

export interface ManimRenderResult {
  success: boolean;
  canceled?: boolean;
  cacheKey: string;
  outputPath?: string;
  duration?: number;
  contentBounds?: ContentBounds;
  cacheHit?: boolean;
  error?: ManimFriendlyError;
}

export interface AIGenerateRequest {
  prompt: string;
  apiKey?: string;
  model?: string;
}

export interface AIFixRequest {
  code: string;
  errorMessage: string;
  apiKey?: string;
  model?: string;
}

export interface AIResult {
  code: string;
  usedOfflineFallback: boolean;
  error?: string;
}

export interface AISavedConfig {
  apiKey: string;
  model: string;
  hasEnvKey: boolean;
  maskedKey?: string;
}

export interface AITestResult {
  ok: boolean;
  message: string;
  maskedKey?: string;
}

export interface ManimProgressEvent {
  clipId: string;
  percent: number;
  message: string;
}

export type ExportPreset = 'draft_720p' | 'hq_1080p';

export interface ExportRequest {
  project: ProjectData;
  outputPath: string;
  preset: ExportPreset;
  transparentOverlay?: boolean;
}

export interface ExportProgressEvent {
  percent: number;
  message: string;
}

export interface ExportResult {
  success: boolean;
  canceled?: boolean;
  outputPath?: string;
  error?: string;
}

export interface RecentProjectEntry {
  filePath: string;
  name: string;
  updatedAt: number;
}

export interface AutosaveLoadResult {
  exists: boolean;
  data?: ProjectData;
  updatedAt?: number;
}

export interface CollabHostInfo {
  running: boolean;
  roomCode: string;
  wsUrl: string;
  localWsUrl: string;
  port: number;
  pin: string;
  peerCount: number;
}

export interface ElectronAPI {
  openMediaDialog: () => Promise<OpenMediaResult>;
  saveProjectDialog: (
    data: ProjectData,
    currentPath: string | null,
    saveAs?: boolean
  ) => Promise<SaveProjectResult>;
  openProjectDialog: () => Promise<LoadProjectResult>;
  openProjectByPath: (filePath: string) => Promise<LoadProjectResult>;
  autosaveProject: (data: ProjectData) => Promise<void>;
  loadAutosave: () => Promise<AutosaveLoadResult>;
  clearAutosave: () => Promise<void>;
  getRecentProjects: () => Promise<RecentProjectEntry[]>;
  chooseExportPathDialog: (
    defaultName: string,
    transparentOverlay?: boolean
  ) => Promise<{
    canceled: boolean;
    filePath?: string;
  }>;
  showInFolder: (filePath: string) => Promise<void>;
  saveVoiceover: (
    data: Uint8Array,
    durationSec: number
  ) => Promise<{ filePath: string; duration: number }>;
  probeEnvironment: () => Promise<EnvironmentCapabilities>;
  toMediaUrl: (filePath: string) => string;

  renderManimClip: (req: ManimRenderRequest) => Promise<ManimRenderResult>;
  cancelManimRender: (clipId: string) => Promise<void>;
  onManimProgress: (cb: (ev: ManimProgressEvent) => void) => () => void;

  exportProject: (req: ExportRequest) => Promise<ExportResult>;
  cancelExport: () => Promise<void>;
  onExportProgress: (cb: (ev: ExportProgressEvent) => void) => () => void;

  aiGenerateManim: (req: AIGenerateRequest) => Promise<AIResult>;
  aiFixManim: (req: AIFixRequest) => Promise<AIResult>;
  aiHasEnvKey: () => Promise<boolean>;
  aiLoadConfig: () => Promise<AISavedConfig>;
  aiSaveConfig: (cfg: { apiKey: string; model: string }) => Promise<AISavedConfig>;
  aiTestKey: (cfg: { apiKey?: string; model?: string }) => Promise<AITestResult>;

  startCollabHost: () => Promise<CollabHostInfo>;
  stopCollabHost: () => Promise<void>;
  getCollabHostInfo: () => Promise<CollabHostInfo | null>;
}

declare global {
  interface Window {
    manimora: ElectronAPI;
  }
}
