import { create } from 'zustand';
import type { EnvironmentCapabilities } from '../types/ipc';
import type {
  AnimatableProperty,
  AudioState,
  CanvasThemeId,
  ClipKind,
  EasingType,
  EquationStep,
  ManimClipConfig,
  ManimParamValue,
  MediaAsset,
  ProjectData,
  TextOverlayConfig,
  TimelineClip,
  TimelineTransition,
  TrackKind,
  TransformState,
  TransitionKind,
  TransitionPlacement,
} from '../types/project';
import type { SavedClipPreset, SrtEntry } from '../utils/savedPresets';
import {
  createDefaultAudio,
  createDefaultProject,
  createDefaultTransform,
  createId,
} from '../utils/projectIO';
import { generateCodeFromPreset, getStepTiming, MANIM_PRESETS } from '../utils/manimPresets';
import { clamp } from '../utils/time';

const MAX_HISTORY = 50;
const MIN_CLIP_DURATION = 0.2;

export type WorkspaceLayoutMode = 'auto' | 'standard' | 'vertical-right';

interface ProjectStoreState {
  project: ProjectData;
  filePath: string | null;
  dirty: boolean;
  past: ProjectData[];
  future: ProjectData[];

  playheadTime: number;
  isPlaying: boolean;
  zoom: number;
  snapEnabled: boolean;
  playbackQuality: 'draft' | 'full';
  previewRenderQuality: 'draft' | 'high';
  layoutMode: WorkspaceLayoutMode;
  renderMode: 'auto' | 'manual';
  autoRenderIntervalSec: number;
  selectedClipId: string | null;
  selectedClipIds: string[];
  selectedTransitionId: string | null;
  selectedTrackId: string | null;
  snapGuideTime: number | null;
  capabilities: EnvironmentCapabilities | null;

  setCapabilities: (caps: EnvironmentCapabilities) => void;
  setPlayheadTime: (time: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setZoom: (zoom: number) => void;
  setSnapEnabled: (enabled: boolean) => void;
  setSnapGuideTime: (time: number | null) => void;
  setPlaybackQuality: (quality: 'draft' | 'full') => void;
  setPreviewRenderQuality: (quality: 'draft' | 'high') => void;
  setLayoutMode: (mode: WorkspaceLayoutMode) => void;
  setRenderMode: (mode: 'auto' | 'manual') => void;
  setAutoRenderIntervalSec: (seconds: number) => void;
  updateAllScenes: () => Promise<void>;
  selectClip: (clipId: string | null) => void;
  selectClips: (clipIds: string[]) => void;
  selectTransition: (transitionId: string | null) => void;
  selectTrack: (trackId: string | null) => void;

  newProject: () => void;
  loadProject: (data: ProjectData, filePath: string | null) => void;
  markSaved: (filePath: string) => void;

  pushHistory: () => void;
  undo: () => void;
  redo: () => void;

  addAssets: (assets: MediaAsset[]) => void;
  addClipFromAsset: (assetId: string, trackId?: string, startTime?: number) => void;
  addManimPlaceholderClip: (title: string, presetId?: string) => string;
  addManimClipFromPreset: (
    presetId: string,
    explicitTrackId?: string,
    explicitStartTime?: number,
    paramsOverride?: Record<string, ManimParamValue>,
    customName?: string
  ) => string;
  addTextClip: (
    text: string,
    options?: {
      name?: string;
      yOffsetRatio?: number;
      textOverlay?: Partial<TextOverlayConfig>;
      startTime?: number;
      duration?: number;
      opacity?: number;
    }
  ) => string;
  importSrtSubtitles: (entries: SrtEntry[]) => number;
  addSavedPresetClip: (preset: SavedClipPreset) => string;
  setCanvasTheme: (theme: CanvasThemeId, backgroundColor: string) => void;
  setAutoDucking: (enabled: boolean, duckingLevel?: number) => void;
  setAspectRatio: (width: number, height: number) => void;
  updateManimConfig: (
    clipId: string,
    patch: Partial<ManimClipConfig>,
    recordHistory?: boolean
  ) => void;
  setClipDuration: (clipId: string, duration: number) => void;
  toggleKeyframe: (
    clipId: string,
    property: AnimatableProperty,
    easing?: EasingType
  ) => void;
  updateKeyframeEasing: (
    clipId: string,
    property: AnimatableProperty,
    keyframeId: string,
    easing: EasingType
  ) => void;
  moveKeyframe: (
    clipId: string,
    property: AnimatableProperty,
    keyframeId: string,
    newLocalTime: number,
    recordHistory?: boolean
  ) => void;
  deleteKeyframe: (
    clipId: string,
    property: AnimatableProperty,
    keyframeId: string
  ) => void;
  addTransition: (input: {
    trackId: string;
    kind: TransitionKind;
    name: string;
    placement: TransitionPlacement;
    leftClipId?: string;
    rightClipId?: string;
    startTime: number;
    duration?: number;
  }) => string;
  updateTransition: (
    transitionId: string,
    patch: Partial<TimelineTransition>,
    recordHistory?: boolean
  ) => void;
  deleteTransition: (transitionId?: string) => void;
  setProjectName: (name: string) => void;
  addOrToggleMarkerAtPlayhead: (label?: string) => void;
  moveMarker: (markerId: string, time: number, recordHistory?: boolean) => void;
  deleteMarker: (markerId: string) => void;
  renameMarker: (markerId: string, label: string) => void;

  moveClip: (
    clipId: string,
    targetTrackId: string,
    newStartTime: number,
    recordHistory?: boolean
  ) => void;
  moveClipsGroup: (
    clipIds: string[],
    deltaSeconds: number,
    recordHistory?: boolean
  ) => void;
  trimClip: (
    clipId: string,
    edge: 'left' | 'right',
    deltaSeconds: number,
    recordHistory?: boolean
  ) => void;
  splitClipAtPlayhead: (clipId?: string) => void;
  deleteClip: (clipId?: string) => void;
  rippleDeleteClip: (clipId?: string) => void;
  copyClip: (clipId?: string) => void;
  cutClip: (clipId?: string) => void;
  pasteClip: (atTime?: number, targetTrackId?: string) => void;
  duplicateClip: (clipId?: string) => void;
  trimClipEdgeToPlayhead: (clipId: string, edge: 'start' | 'end') => void;
  renameClip: (clipId: string, name: string) => void;
  toggleClipDisabled: (clipId?: string) => void;
  clipboardClip: TimelineClip | null;

  addTrack: (kind: TrackKind) => void;
  toggleTrackFlag: (trackId: string, flag: 'muted' | 'hidden' | 'locked') => void;

  updateClipTransform: (
    clipId: string,
    patch: Partial<TransformState>,
    recordHistory?: boolean
  ) => void;
  rippleResizeManimPhase: (
    clipId: string,
    dividerIndex: 0 | 1,
    deltaSeconds: number,
    recordHistory?: boolean
  ) => void;
  rippleResizeEquationStep: (
    clipId: string,
    dividerIndex: number,
    deltaSeconds: number,
    recordHistory?: boolean
  ) => void;
  centerClipOnCanvas: (clipId?: string) => void;
  resetClipTransform: (clipId?: string) => void;
  copiedStyle: { transform: TransformState; textOverlay?: Partial<TextOverlayConfig> } | null;
  copyClipStyle: (clipId?: string) => void;
  pasteClipStyle: (clipId?: string) => void;
  applyClipAnimationPreset: (
    clipId: string,
    preset: 'fade' | 'pop' | 'slide_up' | 'pulse' | 'clear'
  ) => void;
  updateClipAudio: (clipId: string, patch: Partial<AudioState>) => void;
  updateClipTextOverlay: (
    clipId: string,
    patch: Partial<TextOverlayConfig>
  ) => void;

  // Lightweight Mabar / Collab state
  collabStatus: 'offline' | 'hosting' | 'joined';
  collabRoomCode: string | null;
  collabPeers: Record<string, CollabPeerPresence>;
  lastChangeFromRemote: boolean;
  setCollabSession: (patch: {
    collabStatus?: 'offline' | 'hosting' | 'joined';
    collabRoomCode?: string | null;
    collabPeers?: Record<string, CollabPeerPresence>;
  }) => void;
  upsertCollabPeer: (peer: CollabPeerPresence) => void;
  removeCollabPeer: (peerId: string) => void;
  applyRemoteProjectSync: (remoteProject: ProjectData) => string[];
}

export interface CollabPeerPresence {
  peerId: string;
  name: string;
  color: string;
  isHost?: boolean;
  selectedClipId: string | null;
  playheadTime: number;
  lastSeenAt: number;
}

function isClipCompatibleWithTrack(clipKind: ClipKind, trackKind: TrackKind): boolean {
  if (clipKind === 'audio') return trackKind === 'audio';
  return trackKind === 'video' || trackKind === 'overlay';
}

function withHistory(
  state: ProjectStoreState,
  updater: (draft: ProjectData) => ProjectData,
  recordHistory = true
): Partial<ProjectStoreState> {
  const nextProject = updater(state.project);
  if (nextProject === state.project) return {};
  if (!recordHistory) {
    return { project: nextProject, dirty: true, lastChangeFromRemote: false };
  }
  const nextPast = [...state.past, state.project].slice(-MAX_HISTORY);
  return {
    project: nextProject,
    dirty: true,
    lastChangeFromRemote: false,
    past: nextPast,
    future: [],
  };
}

function findDefaultTrackForKind(project: ProjectData, kind: ClipKind): string {
  const preferredTrackKind: TrackKind =
    kind === 'audio' ? 'audio' : kind === 'manim' || kind === 'text' ? 'overlay' : 'video';

  for (const tid of project.trackOrder) {
    const track = project.tracks[tid];
    if (track && track.kind === preferredTrackKind && !track.locked) {
      return tid;
    }
  }
  for (const tid of project.trackOrder) {
    const track = project.tracks[tid];
    if (track && !track.locked) return tid;
  }
  return project.trackOrder[0];
}

function computeTrackEndTime(project: ProjectData, trackId: string): number {
  const track = project.tracks[trackId];
  if (!track) return 0;
  let maxEnd = 0;
  for (const cid of track.clipIds) {
    const clip = project.clips[cid];
    if (clip) {
      maxEnd = Math.max(maxEnd, clip.startTime + clip.duration);
    }
  }
  return maxEnd;
}

function recomputeProjectDuration(project: ProjectData): number {
  let maxEnd = 30;
  for (const clip of Object.values(project.clips)) {
    maxEnd = Math.max(maxEnd, clip.startTime + clip.duration + 5);
  }
  return Math.max(project.settings.duration, Math.ceil(maxEnd));
}

/**
 * Finds all clips connected via `placement === 'between'` transitions ("glue")
 * starting from `seedClipId`, ordered from left to right along the chain.
 */
function getGluedChain(proj: ProjectData, seedClipId: string): string[] {
  const transitions = Object.values(proj.transitions ?? {}).filter(
    (t) =>
      t.placement === 'between' &&
      t.leftClipId &&
      t.rightClipId &&
      proj.clips[t.leftClipId] &&
      proj.clips[t.rightClipId]
  );

  // Walk left to find head of glued chain
  let head = seedClipId;
  const visitedHead = new Set<string>([head]);
  for (;;) {
    const incoming = transitions.find((t) => t.rightClipId === head);
    if (!incoming || !incoming.leftClipId || visitedHead.has(incoming.leftClipId)) {
      break;
    }
    head = incoming.leftClipId;
    visitedHead.add(head);
  }

  // Walk right from head to collect ordered chain
  const chain: string[] = [head];
  const visited = new Set<string>([head]);
  let cur = head;
  for (;;) {
    const outgoing = transitions.find((t) => t.leftClipId === cur);
    if (!outgoing || !outgoing.rightClipId || visited.has(outgoing.rightClipId)) {
      break;
    }
    chain.push(outgoing.rightClipId);
    visited.add(outgoing.rightClipId);
    cur = outgoing.rightClipId;
  }
  return chain;
}

/**
 * Keeps every clip in `anchorClipId`'s glued chain butt-joined (`right.startTime = left.end`)
 * while keeping `anchorClipId` at its current `startTime` (unless shifting left would push
 * the chain head below 0s), and recenters all attached transitions.
 */
function enforceGluedSeams(proj: ProjectData, anchorClipId: string): ProjectData {
  const chain = getGluedChain(proj, anchorClipId);
  const nextClips = { ...proj.clips };
  const nextTransitions = { ...(proj.transitions ?? {}) };

  if (chain.length > 1) {
    const anchorIdx = Math.max(0, chain.indexOf(anchorClipId));
    // Walk left from anchor
    for (let i = anchorIdx - 1; i >= 0; i--) {
      const right = nextClips[chain[i + 1]];
      const left = nextClips[chain[i]];
      if (!left || !right) continue;
      nextClips[left.id] = {
        ...left,
        startTime: Math.round((right.startTime - left.duration) * 1000) / 1000,
      };
    }
    // Prevent head from going < 0
    const headClip = nextClips[chain[0]];
    if (headClip && headClip.startTime < 0) {
      nextClips[headClip.id] = { ...headClip, startTime: 0 };
      for (let i = 1; i < chain.length; i++) {
        const prev = nextClips[chain[i - 1]];
        const cur = nextClips[chain[i]];
        if (!prev || !cur) continue;
        nextClips[cur.id] = {
          ...cur,
          startTime: Math.round((prev.startTime + prev.duration) * 1000) / 1000,
        };
      }
    } else {
      // Walk right from anchor
      for (let i = anchorIdx + 1; i < chain.length; i++) {
        const prev = nextClips[chain[i - 1]];
        const cur = nextClips[chain[i]];
        if (!prev || !cur) continue;
        nextClips[cur.id] = {
          ...cur,
          startTime: Math.round((prev.startTime + prev.duration) * 1000) / 1000,
        };
      }
    }
  }

  // Sync all transitions attached to any clip in `chain`
  const chainSet = new Set(chain);
  for (const [tid, tr] of Object.entries(nextTransitions)) {
    if (
      tr.placement === 'between' &&
      tr.leftClipId &&
      tr.rightClipId &&
      (chainSet.has(tr.leftClipId) || chainSet.has(tr.rightClipId))
    ) {
      const left = nextClips[tr.leftClipId];
      const right = nextClips[tr.rightClipId];
      if (left && right) {
        const seam = left.startTime + left.duration;
        const maxDur = Math.max(0.2, Math.min(left.duration + right.duration - 0.1, tr.duration));
        nextTransitions[tid] = {
          ...tr,
          duration: Math.round(maxDur * 1000) / 1000,
          startTime: Math.max(0, Math.round((seam - maxDur / 2) * 1000) / 1000),
        };
      }
    } else if (tr.placement === 'start' && tr.rightClipId && chainSet.has(tr.rightClipId)) {
      const c = nextClips[tr.rightClipId];
      if (c) {
        nextTransitions[tid] = { ...tr, startTime: c.startTime };
      }
    } else if (tr.placement === 'end' && tr.leftClipId && chainSet.has(tr.leftClipId)) {
      const c = nextClips[tr.leftClipId];
      if (c) {
        nextTransitions[tid] = {
          ...tr,
          startTime: Math.max(c.startTime, Math.round((c.startTime + c.duration - tr.duration) * 1000) / 1000),
        };
      }
    }
  }

  return {
    ...proj,
    clips: nextClips,
    transitions: nextTransitions,
  };
}

function suppressClipEdgeForMorph(
  clip: TimelineClip,
  edge: 'in' | 'out'
): { clip: TimelineClip; changed: boolean } {
  if (clip.kind !== 'manim' || !clip.manim || clip.manim.mode !== 'preset') {
    return { clip, changed: false };
  }
  const presetId = clip.manim.presetId;
  if (
    !presetId ||
    presetId === 'ai_magic' ||
    presetId === 'blank_scene' ||
    (presetId === 'dynamic_variable' && edge === 'in')
  ) {
    return { clip, changed: false };
  }
  const params = { ...(clip.manim.params ?? {}) };

  if (presetId === 'equation_morph' && Array.isArray(params.steps) && params.steps.length > 0) {
    const steps = [...(params.steps as EquationStep[])];
    if (edge === 'out') {
      const lastIdx = steps.length - 1;
      const last = steps[lastIdx];
      const oldOut = Number(last.outDuration ?? 0.5);
      if (oldOut > 0.02) {
        steps[lastIdx] = {
          ...last,
          outDuration: 0,
          holdDuration: Math.round((Number(last.holdDuration ?? 1.2) + oldOut) * 100) / 100,
        };
        params._savedMorphOut = oldOut;
        params.steps = steps;
        return {
          changed: true,
          clip: {
            ...clip,
            manim: {
              ...clip.manim,
              params,
              code: generateCodeFromPreset(presetId, params),
            },
          },
        };
      }
    } else {
      const first = steps[0];
      const oldIn = Number(first.inDuration ?? 0.8);
      if (oldIn > 0.02) {
        steps[0] = {
          ...first,
          inDuration: 0,
          holdDuration: Math.round((Number(first.holdDuration ?? 1.2) + oldIn) * 100) / 100,
        };
        params._savedMorphIn = oldIn;
        params.steps = steps;
        return {
          changed: true,
          clip: {
            ...clip,
            manim: {
              ...clip.manim,
              params,
              code: generateCodeFromPreset(presetId, params),
            },
          },
        };
      }
    }
    return { clip, changed: false };
  }

  if (edge === 'out') {
    const oldOut = Number(params.outDuration ?? 0.6);
    if (oldOut > 0.02) {
      params._savedMorphOut = oldOut;
      params.outDuration = 0;
      params.holdDuration = Math.round((Number(params.holdDuration ?? 1.5) + oldOut) * 100) / 100;
      return {
        changed: true,
        clip: {
          ...clip,
          manim: {
            ...clip.manim,
            params,
            code: generateCodeFromPreset(presetId, params),
          },
        },
      };
    }
  } else {
    const oldIn = Number(params.inDuration ?? 0.8);
    if (oldIn > 0.02) {
      params._savedMorphIn = oldIn;
      params.inDuration = 0;
      params.holdDuration = Math.round((Number(params.holdDuration ?? 1.5) + oldIn) * 100) / 100;
      return {
        changed: true,
        clip: {
          ...clip,
          manim: {
            ...clip.manim,
            params,
            code: generateCodeFromPreset(presetId, params),
          },
        },
      };
    }
  }
  return { clip, changed: false };
}

function restoreClipEdgeAfterMorph(
  clip: TimelineClip,
  edge: 'in' | 'out'
): { clip: TimelineClip; changed: boolean } {
  if (clip.kind !== 'manim' || !clip.manim || clip.manim.mode !== 'preset') {
    return { clip, changed: false };
  }
  const presetId = clip.manim.presetId;
  if (!presetId) return { clip, changed: false };
  const params = { ...(clip.manim.params ?? {}) };

  if (presetId === 'equation_morph' && Array.isArray(params.steps) && params.steps.length > 0) {
    const steps = [...(params.steps as EquationStep[])];
    if (edge === 'out' && typeof params._savedMorphOut === 'number') {
      const saved = params._savedMorphOut;
      delete params._savedMorphOut;
      const lastIdx = steps.length - 1;
      const last = steps[lastIdx];
      if (Number(last.outDuration ?? 0) <= 0.02) {
        steps[lastIdx] = {
          ...last,
          outDuration: saved,
          holdDuration: Math.max(0.2, Math.round((Number(last.holdDuration ?? 1.2) - saved) * 100) / 100),
        };
        params.steps = steps;
        return {
          changed: true,
          clip: {
            ...clip,
            manim: { ...clip.manim, params, code: generateCodeFromPreset(presetId, params) },
          },
        };
      }
    } else if (edge === 'in' && typeof params._savedMorphIn === 'number') {
      const saved = params._savedMorphIn;
      delete params._savedMorphIn;
      const first = steps[0];
      if (Number(first.inDuration ?? 0) <= 0.02) {
        steps[0] = {
          ...first,
          inDuration: saved,
          holdDuration: Math.max(0.2, Math.round((Number(first.holdDuration ?? 1.2) - saved) * 100) / 100),
        };
        params.steps = steps;
        return {
          changed: true,
          clip: {
            ...clip,
            manim: { ...clip.manim, params, code: generateCodeFromPreset(presetId, params) },
          },
        };
      }
    }
    return { clip, changed: false };
  }

  if (edge === 'out' && typeof params._savedMorphOut === 'number') {
    const saved = params._savedMorphOut;
    delete params._savedMorphOut;
    if (Number(params.outDuration ?? 0) <= 0.02) {
      params.outDuration = saved;
      params.holdDuration = Math.max(0.2, Math.round((Number(params.holdDuration ?? 1.5) - saved) * 100) / 100);
      return {
        changed: true,
        clip: {
          ...clip,
          manim: { ...clip.manim, params, code: generateCodeFromPreset(presetId, params) },
        },
      };
    }
  } else if (edge === 'in' && typeof params._savedMorphIn === 'number') {
    const saved = params._savedMorphIn;
    delete params._savedMorphIn;
    if (Number(params.inDuration ?? 0) <= 0.02) {
      params.inDuration = saved;
      params.holdDuration = Math.max(0.2, Math.round((Number(params.holdDuration ?? 1.5) - saved) * 100) / 100);
      return {
        changed: true,
        clip: {
          ...clip,
          manim: { ...clip.manim, params, code: generateCodeFromPreset(presetId, params) },
        },
      };
    }
  }
  return { clip, changed: false };
}

function resolveNonOverlappingStart(
  otherClips: TimelineClip[],
  desiredStart: number,
  blockDuration: number
): number {
  const EPS = 0.002;
  const start = Math.max(0, desiredStart);
  const sorted = [...otherClips].sort((a, b) => a.startTime - b.startTime);

  const hasOverlap = (candStart: number): boolean => {
    const candEnd = candStart + blockDuration;
    return sorted.some(
      (o) => candStart < o.startTime + o.duration - EPS && candEnd > o.startTime + EPS
    );
  };

  if (!hasOverlap(start)) return start;

  const candidates: number[] = [0];
  for (const o of sorted) {
    if (o.startTime - blockDuration >= 0) {
      candidates.push(Math.round((o.startTime - blockDuration) * 1000) / 1000);
    }
    candidates.push(Math.round((o.startTime + o.duration) * 1000) / 1000);
  }

  let best = start;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const cand of candidates) {
    if (cand < 0 || hasOverlap(cand)) continue;
    const dist = Math.abs(cand - start);
    if (dist < bestDist) {
      bestDist = dist;
      best = cand;
    }
  }
  return bestDist < Number.POSITIVE_INFINITY ? best : start;
}

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  project: createDefaultProject(),
  filePath: null,
  dirty: false,
  past: [],
  future: [],
  collabStatus: 'offline',
  collabRoomCode: null,
  collabPeers: {},
  lastChangeFromRemote: false,

  playheadTime: 0,
  isPlaying: false,
  zoom: 40,
  snapEnabled: true,
  playbackQuality: 'draft',
  previewRenderQuality: 'draft',
  layoutMode: 'auto',
  renderMode: 'auto',
  autoRenderIntervalSec: 2,
  selectedClipId: null,
  selectedClipIds: [],
  selectedTransitionId: null,
  selectedTrackId: null,
  snapGuideTime: null,
  clipboardClip: null,
  copiedStyle: null,
  capabilities: null,

  setCapabilities: (capabilities) => set({ capabilities }),
  setPlayheadTime: (time) =>
    set((s) => ({
      playheadTime: clamp(time, 0, s.project.settings.duration),
    })),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setZoom: (zoom) => set({ zoom: clamp(zoom, 5, 200) }),
  setSnapEnabled: (snapEnabled) => set({ snapEnabled }),
  setSnapGuideTime: (snapGuideTime) => set({ snapGuideTime }),
  setPlaybackQuality: (playbackQuality) => set({ playbackQuality }),
  setPreviewRenderQuality: (previewRenderQuality) => set({ previewRenderQuality }),
  setLayoutMode: (layoutMode) => set({ layoutMode }),
  setRenderMode: (renderMode) => set({ renderMode }),
  setAutoRenderIntervalSec: (seconds) =>
    set({
      autoRenderIntervalSec: clamp(Math.round(seconds * 10) / 10, 0.5, 10),
    }),
  updateAllScenes: async () => {
    const { renderAllDirtyManimClips } = await import(
      '../utils/manimRenderTrigger'
    );
    await renderAllDirtyManimClips();
  },
  selectClip: (selectedClipId) =>
    set((s) => ({
      selectedClipId,
      selectedClipIds: selectedClipId ? [selectedClipId] : [],
      selectedTransitionId: selectedClipId ? null : s.selectedTransitionId,
    })),
  selectClips: (clipIds) =>
    set((s) => ({
      selectedClipIds: clipIds,
      selectedClipId: clipIds[0] ?? null,
      selectedTransitionId: clipIds.length > 0 ? null : s.selectedTransitionId,
    })),
  selectTransition: (selectedTransitionId) =>
    set((s) => ({
      selectedTransitionId,
      selectedClipId: selectedTransitionId ? null : s.selectedClipId,
    })),
  selectTrack: (selectedTrackId) => set({ selectedTrackId }),

  newProject: () =>
    set({
      project: createDefaultProject(),
      filePath: null,
      dirty: false,
      past: [],
      future: [],
      playheadTime: 0,
      isPlaying: false,
      selectedClipId: null,
      selectedTransitionId: null,
    }),

  loadProject: (data, filePath) => {
    const normalized: ProjectData = {
      ...data,
      transitions: data.transitions ?? {},
      markers: data.markers ?? [],
    };
    set({
      project: normalized,
      filePath,
      dirty: false,
      past: [],
      future: [],
      playheadTime: 0,
      isPlaying: false,
      selectedClipId: null,
      selectedTransitionId: null,
    });
    // Auto-render any Manim clips or morph transitions whose cache files are missing
    import('../utils/manimRenderTrigger')
      .then(({ renderAllDirtyManimClips }) => renderAllDirtyManimClips())
      .catch(() => {});
  },

  markSaved: (filePath) => set({ filePath, dirty: false }),

  pushHistory: () =>
    set((s) => ({
      past: [...s.past, s.project].slice(-MAX_HISTORY),
      future: [],
    })),

  undo: () =>
    set((s) => {
      if (s.past.length === 0) return {};
      const previous = s.past[s.past.length - 1];
      const nextPast = s.past.slice(0, -1);
      const selectedExists = s.selectedClipId ? Boolean(previous.clips[s.selectedClipId]) : false;
      return {
        project: previous,
        past: nextPast,
        future: [s.project, ...s.future].slice(0, MAX_HISTORY),
        dirty: true,
        selectedClipId: selectedExists ? s.selectedClipId : null,
      };
    }),

  redo: () =>
    set((s) => {
      if (s.future.length === 0) return {};
      const next = s.future[0];
      const nextFuture = s.future.slice(1);
      const selectedExists = s.selectedClipId ? Boolean(next.clips[s.selectedClipId]) : false;
      return {
        project: next,
        past: [...s.past, s.project].slice(-MAX_HISTORY),
        future: nextFuture,
        dirty: true,
        selectedClipId: selectedExists ? s.selectedClipId : null,
      };
    }),

  addAssets: (assets) =>
    set((s) =>
      withHistory(s, (proj) => {
        const nextAssets = { ...proj.assets };
        for (const a of assets) {
          nextAssets[a.id] = a;
        }
        return { ...proj, assets: nextAssets };
      })
    ),

  addClipFromAsset: (assetId, explicitTrackId, explicitStartTime) => {
    const asset = get().project.assets[assetId];
    if (!asset) return;
    const clipId = createId('clip');

    set((s) => ({
      ...withHistory(s, (proj) => {
        const trackId = explicitTrackId ?? findDefaultTrackForKind(proj, asset.kind);
        const track = proj.tracks[trackId];
        if (!track || track.locked) return proj;

        const startTime =
          explicitStartTime ?? computeTrackEndTime(proj, trackId);

        const newClip: TimelineClip = {
          id: clipId,
          trackId,
          kind: asset.kind,
          name: asset.name,
          assetId: asset.id,
          startTime: Math.max(0, startTime),
          duration: Math.max(MIN_CLIP_DURATION, asset.duration),
          sourceIn: 0,
          speed: 1,
          transform: createDefaultTransform(),
          audio: createDefaultAudio(),
          keyframes: {},
        };

        const nextProject: ProjectData = {
          ...proj,
          clips: { ...proj.clips, [clipId]: newClip },
          tracks: {
            ...proj.tracks,
            [trackId]: {
              ...track,
              clipIds: [...track.clipIds, clipId],
            },
          },
        };
        nextProject.settings = {
          ...proj.settings,
          duration: recomputeProjectDuration(nextProject),
        };
        return nextProject;
      }),
      selectedClipId: clipId,
    }));
  },

  addManimPlaceholderClip: (title, presetId) => {
    const clipId = createId('manim');
    set((s) => ({
      ...withHistory(s, (proj) => {
        const trackId = findDefaultTrackForKind(proj, 'manim');
        const track = proj.tracks[trackId];
        if (!track || track.locked) return proj;

        const startTime = s.playheadTime;
        const newClip: TimelineClip = {
          id: clipId,
          trackId,
          kind: 'manim',
          name: title,
          startTime,
          duration: 5,
          sourceIn: 0,
          speed: 1,
          transform: createDefaultTransform(),
          audio: createDefaultAudio(),
          keyframes: {},
          manim: {
            mode: presetId ? 'preset' : 'code',
            presetId,
            code: `from manim import *\n\nclass ManiMoraScene(Scene):\n    def construct(self):\n        title = Text("${title}", font_size=48)\n        self.play(Write(title))\n        self.wait(1)\n`,
            renderStatus: 'idle',
          },
        };

        const nextProject: ProjectData = {
          ...proj,
          clips: { ...proj.clips, [clipId]: newClip },
          tracks: {
            ...proj.tracks,
            [trackId]: {
              ...track,
              clipIds: [...track.clipIds, clipId],
            },
          },
        };
        nextProject.settings = {
          ...proj.settings,
          duration: recomputeProjectDuration(nextProject),
        };
        return nextProject;
      }),
      selectedClipId: clipId,
    }));
    return clipId;
  },

  addTextClip: (text, options) => {
    const clipId = createId('text');
    set((s) => ({
      ...withHistory(s, (proj) => {
        const trackId = findDefaultTrackForKind(proj, 'text');
        const track = proj.tracks[trackId];
        if (!track || track.locked) return proj;

        const transform = createDefaultTransform();
        if (options?.yOffsetRatio !== undefined) {
          transform.y = Math.round((proj.settings.height || 1080) * options.yOffsetRatio);
        }
        if (options?.opacity !== undefined) {
          transform.opacity = options.opacity;
        }

        const newClip: TimelineClip = {
          id: clipId,
          trackId,
          kind: 'text',
          name: options?.name ?? text,
          startTime: options?.startTime ?? s.playheadTime,
          duration: options?.duration ?? 4,
          sourceIn: 0,
          speed: 1,
          transform,
          audio: createDefaultAudio(),
          keyframes: {},
          textOverlay: {
            text,
            fontSize: 56,
            color: '#ffffff',
            fontFamily: 'sans-serif',
            fontWeight: 'bold',
            textAlign: 'center',
            bgEnabled: false,
            bgColor: '#000000',
            bgOpacity: 0.65,
            outlineEnabled: true,
            ...(options?.textOverlay ?? {}),
          },
        };

        const nextProject: ProjectData = {
          ...proj,
          clips: { ...proj.clips, [clipId]: newClip },
          tracks: {
            ...proj.tracks,
            [trackId]: {
              ...track,
              clipIds: [...track.clipIds, clipId],
            },
          },
        };
        nextProject.settings = {
          ...proj.settings,
          duration: recomputeProjectDuration(nextProject),
        };
        return nextProject;
      }),
      selectedClipId: clipId,
    }));
    return clipId;
  },

  importSrtSubtitles: (entries) => {
    if (!entries.length) return 0;
    let addedCount = 0;
    set((s) => ({
      ...withHistory(s, (proj) => {
        const trackId = findDefaultTrackForKind(proj, 'text');
        const track = proj.tracks[trackId];
        if (!track || track.locked) return proj;

        const nextClips = { ...proj.clips };
        const nextClipIds = [...track.clipIds];
        const yOffset = Math.round((proj.settings.height || 1080) * 0.34);

        for (const entry of entries) {
          const clipId = createId('sub');
          const transform = createDefaultTransform();
          transform.y = yOffset;
          nextClips[clipId] = {
            id: clipId,
            trackId,
            kind: 'text',
            name: `Sub: ${entry.text.slice(0, 24)}`,
            startTime: entry.startTime,
            duration: entry.duration,
            sourceIn: 0,
            speed: 1,
            transform,
            audio: createDefaultAudio(),
            keyframes: {},
            textOverlay: {
              text: entry.text,
              fontSize: 40,
              color: '#ffffff',
              fontFamily: 'sans-serif',
              fontWeight: 'bold',
              textAlign: 'center',
              bgEnabled: true,
              bgColor: '#000000',
              bgOpacity: 0.72,
              outlineEnabled: false,
            },
          };
          nextClipIds.push(clipId);
          addedCount++;
        }

        const nextProject: ProjectData = {
          ...proj,
          clips: nextClips,
          tracks: {
            ...proj.tracks,
            [trackId]: { ...track, clipIds: nextClipIds },
          },
        };
        nextProject.settings = {
          ...proj.settings,
          duration: recomputeProjectDuration(nextProject),
        };
        return nextProject;
      }),
    }));
    return addedCount;
  },

  addSavedPresetClip: (preset) => {
    const clipId = createId('preset');
    set((s) => ({
      ...withHistory(s, (proj) => {
        const trackId = findDefaultTrackForKind(proj, preset.kind);
        const track = proj.tracks[trackId];
        if (!track || track.locked) return proj;

        const newClip: TimelineClip = {
          id: clipId,
          trackId,
          kind: preset.kind,
          name: preset.name,
          startTime: s.playheadTime,
          duration: Math.max(0.5, preset.duration || 4),
          sourceIn: 0,
          speed: preset.speed || 1,
          transform: { ...preset.transform },
          audio: { ...preset.audio },
          keyframes: JSON.parse(JSON.stringify(preset.keyframes ?? {})),
          ...(preset.textOverlay ? { textOverlay: { ...preset.textOverlay } } : {}),
          ...(preset.manim
            ? {
                manim: {
                  ...JSON.parse(JSON.stringify(preset.manim)),
                  renderStatus: 'idle',
                },
              }
            : {}),
        };

        const nextProject: ProjectData = {
          ...proj,
          clips: { ...proj.clips, [clipId]: newClip },
          tracks: {
            ...proj.tracks,
            [trackId]: { ...track, clipIds: [...track.clipIds, clipId] },
          },
        };
        nextProject.settings = {
          ...proj.settings,
          duration: recomputeProjectDuration(nextProject),
        };
        return nextProject;
      }),
      selectedClipId: clipId,
    }));
    return clipId;
  },

  setCanvasTheme: (theme, backgroundColor) => {
    set((s) => ({
      ...withHistory(s, (proj) => ({
        ...proj,
        settings: {
          ...proj.settings,
          canvasTheme: theme,
          backgroundColor,
        },
      })),
    }));
  },

  setAutoDucking: (enabled, duckingLevel) => {
    set((s) => ({
      ...withHistory(s, (proj) => ({
        ...proj,
        settings: {
          ...proj.settings,
          autoDucking: enabled,
          duckingLevel: duckingLevel ?? proj.settings.duckingLevel ?? 0.25,
        },
      })),
    }));
  },

  addManimClipFromPreset: (
    presetId,
    explicitTrackId,
    explicitStartTime,
    paramsOverride,
    customName
  ) => {
    const preset = MANIM_PRESETS.find((p) => p.id === presetId) ?? MANIM_PRESETS[0];
    const clipId = createId('manim');
    const mergedParams = {
      ...structuredClone(preset.defaultParams),
      ...(paramsOverride ?? {}),
    };
    const code = generateCodeFromPreset(preset.id, mergedParams);

    set((s) => ({
      ...withHistory(s, (proj) => {
        const requestedTrack = explicitTrackId ? proj.tracks[explicitTrackId] : undefined;
        const trackId =
          requestedTrack && !requestedTrack.locked && requestedTrack.kind !== 'audio'
            ? requestedTrack.id
            : findDefaultTrackForKind(proj, 'manim');
        const track = proj.tracks[trackId];
        if (!track || track.locked) return proj;

        const initialDuration =
          preset.id === 'equation_morph' && Array.isArray(mergedParams.steps)
            ? Math.max(
                0.5,
                (mergedParams.steps as EquationStep[]).reduce(
                  (acc, st, idx, arr) => acc + getStepTiming(st, idx === arr.length - 1).total,
                  0
                )
              )
            : preset.id === 'dynamic_variable'
              ? Math.max(0.8, Number(mergedParams.duration ?? 4.0))
              : Math.max(
                  0.5,
                  Number(mergedParams.inDuration ?? 0.8) +
                    Number(mergedParams.holdDuration ?? 1.5) +
                    Number(mergedParams.outDuration ?? 0.6)
                );

        const newClip: TimelineClip = {
          id: clipId,
          trackId,
          kind: 'manim',
          name: customName || preset.title,
          startTime:
            explicitStartTime !== undefined
              ? Math.max(0, Math.round(explicitStartTime * 1000) / 1000)
              : s.playheadTime,
          duration: initialDuration,
          sourceIn: 0,
          speed: 1,
          transform: createDefaultTransform(),
          audio: createDefaultAudio(),
          keyframes: {},
          manim: {
            mode: preset.id === 'ai_magic' ? 'ai' : 'preset',
            presetId: preset.id,
            params: mergedParams,
            code,
            prompt:
              preset.id === 'ai_magic'
                ? String(mergedParams.prompt ?? '')
                : undefined,
            renderStatus: 'idle',
          },
        };

        const nextProject: ProjectData = {
          ...proj,
          clips: { ...proj.clips, [clipId]: newClip },
          tracks: {
            ...proj.tracks,
            [trackId]: {
              ...track,
              clipIds: [...track.clipIds, clipId],
            },
          },
        };
        nextProject.settings = {
          ...proj.settings,
          duration: recomputeProjectDuration(nextProject),
        };
        return nextProject;
      }),
      selectedClipId: clipId,
    }));
    return clipId;
  },

  setAspectRatio: (width, height) =>
    set((s) =>
      withHistory(s, (proj) => {
        if (proj.settings.width === width && proj.settings.height === height) {
          return proj;
        }
        const nextClips = { ...proj.clips };
        for (const [cid, c] of Object.entries(nextClips)) {
          if (c.kind === 'manim' && c.manim) {
            nextClips[cid] = {
              ...c,
              manim: { ...c.manim, renderStatus: 'idle' },
            };
          }
        }
        const nextTransitions = { ...(proj.transitions ?? {}) };
        for (const [tid, tr] of Object.entries(nextTransitions)) {
          if (tr.kind.startsWith('manim_')) {
            nextTransitions[tid] = { ...tr, morphStatus: 'idle' };
          }
        }
        return {
          ...proj,
          settings: { ...proj.settings, width, height },
          clips: nextClips,
          transitions: nextTransitions,
        };
      })
    ),

  updateManimConfig: (clipId, patch, recordHistory = false) =>
    set((s) =>
      withHistory(
        s,
        (proj) => {
          const clip = proj.clips[clipId];
          if (!clip || !clip.manim) return proj;
          const codeChanged =
            patch.code !== undefined && patch.code !== clip.manim.code;
          const nextManim: ManimClipConfig = {
            ...clip.manim,
            ...patch,
            ...(codeChanged && patch.renderStatus === undefined
              ? { renderStatus: 'idle' as const }
              : {}),
          };
          return {
            ...proj,
            clips: {
              ...proj.clips,
              [clipId]: {
                ...clip,
                manim: nextManim,
              },
            },
          };
        },
        recordHistory
      )
    ),

  rippleResizeManimPhase: (clipId, dividerIndex, deltaSeconds, recordHistory = false) =>
    set((s) =>
      withHistory(
        s,
        (proj) => {
          const clip = proj.clips[clipId];
          if (!clip || !clip.manim || clip.manim.presetId === 'equation_morph') return proj;
          const transitions = Object.values(proj.transitions ?? {});
          const inGlued = transitions.some(
            (tr) => tr.placement === 'between' && tr.rightClipId === clipId
          );
          const outGlued = transitions.some(
            (tr) => tr.placement === 'between' && tr.leftClipId === clipId
          );
          if ((dividerIndex === 0 && inGlued) || (dividerIndex === 1 && outGlued)) {
            return proj;
          }

          const params = clip.manim.params ?? {};
          const inDur = Math.max(0, Number(params.inDuration ?? 0.8));
          const holdDur = Math.max(0.1, Number(params.holdDuration ?? 1.5));
          const outDur = Math.max(0, Number(params.outDuration ?? 0.6));
          const MIN_EDGE = 0;
          const MIN_HOLD = 0.1;

          let nextIn = inDur;
          let nextHold = holdDur;
          let nextOut = outDur;

          if (dividerIndex === 0) {
            const clamped = clamp(deltaSeconds, -(inDur - MIN_EDGE), holdDur - MIN_HOLD);
            nextIn = Math.round((inDur + clamped) * 100) / 100;
            nextHold = Math.round((holdDur - clamped) * 100) / 100;
          } else {
            const clamped = clamp(deltaSeconds, -(holdDur - MIN_HOLD), outDur - MIN_EDGE);
            nextHold = Math.round((holdDur + clamped) * 100) / 100;
            nextOut = Math.round((outDur - clamped) * 100) / 100;
          }

          const nextParams = {
            ...params,
            inDuration: nextIn,
            holdDuration: nextHold,
            outDuration: nextOut,
          };
          const nextCode = clip.manim.presetId
            ? generateCodeFromPreset(clip.manim.presetId, nextParams)
            : clip.manim.code;

          return {
            ...proj,
            clips: {
              ...proj.clips,
              [clipId]: {
                ...clip,
                manim: {
                  ...clip.manim,
                  params: nextParams,
                  code: nextCode,
                  renderStatus: nextCode !== clip.manim.code ? 'idle' : clip.manim.renderStatus,
                },
              },
            },
          };
        },
        recordHistory
      )
    ),

  rippleResizeEquationStep: (clipId, dividerIndex, deltaSeconds, recordHistory = false) =>
    set((s) =>
      withHistory(
        s,
        (proj) => {
          const clip = proj.clips[clipId];
          if (!clip || !clip.manim || clip.manim.presetId !== 'equation_morph') return proj;
          const rawSteps = clip.manim.params?.steps;
          if (!Array.isArray(rawSteps)) return proj;
          const steps = rawSteps as EquationStep[];
          if (dividerIndex < 0 || dividerIndex >= steps.length - 1) return proj;

          const stepA = steps[dividerIndex];
          const stepB = steps[dividerIndex + 1];
          const tA = getStepTiming(stepA, false);
          const tB = getStepTiming(stepB, dividerIndex + 1 === steps.length - 1);
          const MIN_HOLD = 0.2;
          const clamped = clamp(deltaSeconds, -(tA.holdDur - MIN_HOLD), tB.holdDur - MIN_HOLD);
          const nextHoldA = Math.round((tA.holdDur + clamped) * 100) / 100;
          const nextHoldB = Math.round((tB.holdDur - clamped) * 100) / 100;

          const nextSteps = steps.map((st, idx) => {
            if (idx === dividerIndex) {
              return {
                ...st,
                inDuration: tA.inDur,
                holdDuration: nextHoldA,
                outDuration: tA.outDur,
                speed: tA.speed,
              };
            }
            if (idx === dividerIndex + 1) {
              return {
                ...st,
                inDuration: tB.inDur,
                holdDuration: nextHoldB,
                outDuration: tB.outDur,
                speed: tB.speed,
              };
            }
            return st;
          });

          const nextParams = { ...clip.manim.params, steps: nextSteps };
          const nextCode = generateCodeFromPreset('equation_morph', nextParams);

          return {
            ...proj,
            clips: {
              ...proj.clips,
              [clipId]: {
                ...clip,
                manim: {
                  ...clip.manim,
                  params: nextParams,
                  code: nextCode,
                  renderStatus: nextCode !== clip.manim.code ? 'idle' : clip.manim.renderStatus,
                },
              },
            },
          };
        },
        recordHistory
      )
    ),

  setClipDuration: (clipId, duration) =>
    set((s) =>
      withHistory(
        s,
        (proj) => {
          const clip = proj.clips[clipId];
          if (!clip) return proj;
          let nextProj: ProjectData = {
            ...proj,
            clips: {
              ...proj.clips,
              [clipId]: {
                ...clip,
                duration: Math.max(MIN_CLIP_DURATION, Math.round(duration * 100) / 100),
              },
            },
          };
          nextProj = enforceGluedSeams(nextProj, clipId);
          nextProj.settings = {
            ...proj.settings,
            duration: recomputeProjectDuration(nextProj),
          };
          return nextProj;
        },
        false
      )
    ),

  toggleKeyframe: (clipId, property, easing = 'ease-in-out') =>
    set((s) =>
      withHistory(s, (proj) => {
        const clip = proj.clips[clipId];
        if (!clip) return proj;
        const localTime = clamp(s.playheadTime - clip.startTime, 0, clip.duration);
        const existing = clip.keyframes[property] ?? [];
        const nearIdx = existing.findIndex((k) => Math.abs(k.time - localTime) <= 0.08);

        let nextList;
        if (nearIdx >= 0) {
          nextList = existing.filter((_, idx) => idx !== nearIdx);
        } else {
          const val =
            property === 'volume' ? clip.audio.volume : clip.transform[property];
          nextList = [
            ...existing,
            {
              id: createId('kf'),
              time: Math.round(localTime * 1000) / 1000,
              value: val,
              easing,
            },
          ].sort((a, b) => a.time - b.time);
        }

        return {
          ...proj,
          clips: {
            ...proj.clips,
            [clipId]: {
              ...clip,
              keyframes: {
                ...clip.keyframes,
                [property]: nextList,
              },
            },
          },
        };
      })
    ),

  updateKeyframeEasing: (clipId, property, keyframeId, easing) =>
    set((s) =>
      withHistory(s, (proj) => {
        const clip = proj.clips[clipId];
        if (!clip) return proj;
        const existing = clip.keyframes[property] ?? [];
        return {
          ...proj,
          clips: {
            ...proj.clips,
            [clipId]: {
              ...clip,
              keyframes: {
                ...clip.keyframes,
                [property]: existing.map((k) =>
                  k.id === keyframeId ? { ...k, easing } : k
                ),
              },
            },
          },
        };
      })
    ),

  moveKeyframe: (clipId, property, keyframeId, newLocalTime, recordHistory = true) =>
    set((s) =>
      withHistory(
        s,
        (proj) => {
          const clip = proj.clips[clipId];
          if (!clip) return proj;
          const existing = clip.keyframes[property] ?? [];
          const clampedTime = clamp(
            Math.round(newLocalTime * 1000) / 1000,
            0,
            clip.duration
          );
          return {
            ...proj,
            clips: {
              ...proj.clips,
              [clipId]: {
                ...clip,
                keyframes: {
                  ...clip.keyframes,
                  [property]: existing
                    .map((k) =>
                      k.id === keyframeId ? { ...k, time: clampedTime } : k
                    )
                    .sort((a, b) => a.time - b.time),
                },
              },
            },
          };
        },
        recordHistory
      )
    ),

  deleteKeyframe: (clipId, property, keyframeId) =>
    set((s) =>
      withHistory(s, (proj) => {
        const clip = proj.clips[clipId];
        if (!clip) return proj;
        const existing = clip.keyframes[property] ?? [];
        return {
          ...proj,
          clips: {
            ...proj.clips,
            [clipId]: {
              ...clip,
              keyframes: {
                ...clip.keyframes,
                [property]: existing.filter((k) => k.id !== keyframeId),
              },
            },
          },
        };
      })
    ),

  addTransition: (input) => {
    const id = createId('trans');
    const duration = clamp(input.duration ?? 1.0, 0.2, 5.0);
    const clipsToReRender: string[] = [];

    set((s) => ({
      ...withHistory(s, (proj) => {
        const nextTransitions = { ...(proj.transitions ?? {}) };
        const nextClips = { ...proj.clips };

        // Remove duplicate transition on the exact same seam/edge
        for (const [tid, existing] of Object.entries(nextTransitions)) {
          if (
            input.placement === 'between' &&
            existing.placement === 'between' &&
            existing.leftClipId === input.leftClipId &&
            existing.rightClipId === input.rightClipId
          ) {
            delete nextTransitions[tid];
          } else if (
            input.placement === 'start' &&
            existing.placement === 'start' &&
            existing.rightClipId === input.rightClipId
          ) {
            delete nextTransitions[tid];
          } else if (
            input.placement === 'end' &&
            existing.placement === 'end' &&
            existing.leftClipId === input.leftClipId
          ) {
            delete nextTransitions[tid];
          }
        }

        let startTime = Math.max(0, Math.round(input.startTime * 1000) / 1000);
        let finalDuration = duration;

        if (
          input.placement === 'between' &&
          input.leftClipId &&
          input.rightClipId &&
          nextClips[input.leftClipId] &&
          nextClips[input.rightClipId]
        ) {
          let leftClip = nextClips[input.leftClipId];
          let rightClip = nextClips[input.rightClipId];

          const supL = suppressClipEdgeForMorph(leftClip, 'out');
          if (supL.changed) {
            leftClip = supL.clip;
            nextClips[leftClip.id] = leftClip;
            clipsToReRender.push(leftClip.id);
          }
          const supR = suppressClipEdgeForMorph(rightClip, 'in');
          if (supR.changed) {
            rightClip = supR.clip;
            nextClips[rightClip.id] = rightClip;
            clipsToReRender.push(rightClip.id);
          }

          const seam = Math.round((leftClip.startTime + leftClip.duration) * 1000) / 1000;
          finalDuration = Math.max(
            0.2,
            Math.min(duration, leftClip.duration + rightClip.duration - 0.1)
          );
          startTime = Math.max(0, Math.round((seam - finalDuration / 2) * 1000) / 1000);
        }

        nextTransitions[id] = {
          id,
          trackId: input.trackId,
          kind: input.kind,
          name: input.name,
          placement: input.placement,
          leftClipId: input.leftClipId,
          rightClipId: input.rightClipId,
          startTime,
          duration: finalDuration,
          morphStatus: 'idle',
        };

        let nextProj: ProjectData = {
          ...proj,
          clips: nextClips,
          transitions: nextTransitions,
        };

        if (input.placement === 'between' && input.leftClipId) {
          nextProj = enforceGluedSeams(nextProj, input.leftClipId);
        }
        nextProj.settings = {
          ...proj.settings,
          duration: recomputeProjectDuration(nextProj),
        };
        return nextProj;
      }),
      selectedTransitionId: id,
      selectedClipId: null,
    }));

    // Auto-render modified clips and Manim morph transition
    import('../utils/manimRenderTrigger')
      .then(({ scheduleManimAutoRender, scheduleTransitionMorphAutoRender }) => {
        for (const cid of clipsToReRender) {
          scheduleManimAutoRender(cid, 150);
        }
        if (input.kind.startsWith('manim_')) {
          scheduleTransitionMorphAutoRender(id, 100);
        }
      })
      .catch(() => {});

    return id;
  },

  updateTransition: (transitionId, patch, recordHistory = true) => {
    const durationChanged = patch.duration !== undefined;
    set((s) =>
      withHistory(
        s,
        (proj) => {
          const existing = proj.transitions?.[transitionId];
          if (!existing) return proj;
          const nextDur = clamp(patch.duration ?? existing.duration, 0.2, 6.0);
          let nextStart = patch.startTime ?? existing.startTime;
          if (
            existing.placement === 'between' &&
            existing.leftClipId &&
            proj.clips[existing.leftClipId]
          ) {
            const left = proj.clips[existing.leftClipId];
            const seam = left.startTime + left.duration;
            nextStart = Math.max(0, Math.round((seam - nextDur / 2) * 1000) / 1000);
          }
          return {
            ...proj,
            transitions: {
              ...(proj.transitions ?? {}),
              [transitionId]: {
                ...existing,
                ...patch,
                startTime: nextStart,
                duration: nextDur,
              },
            },
          };
        },
        recordHistory
      )
    );
    if (durationChanged) {
      const tr = get().project.transitions?.[transitionId];
      if (tr?.kind.startsWith('manim_')) {
        import('../utils/manimRenderTrigger')
          .then(({ scheduleTransitionMorphAutoRender }) =>
            scheduleTransitionMorphAutoRender(transitionId, 350)
          )
          .catch(() => {});
      }
    }
  },

  deleteTransition: (explicitId) => {
    const restoredClips: string[] = [];
    set((s) => {
      const targetId = explicitId ?? s.selectedTransitionId;
      if (!targetId) return {};
      const patch = withHistory(s, (proj) => {
        const target = proj.transitions?.[targetId];
        if (!target) return proj;
        const nextTransitions = { ...proj.transitions };
        delete nextTransitions[targetId];
        const nextClips = { ...proj.clips };

        if (target.placement === 'between') {
          if (target.leftClipId && nextClips[target.leftClipId]) {
            const resL = restoreClipEdgeAfterMorph(nextClips[target.leftClipId], 'out');
            if (resL.changed) {
              nextClips[target.leftClipId] = resL.clip;
              restoredClips.push(target.leftClipId);
            }
          }
          if (target.rightClipId && nextClips[target.rightClipId]) {
            const resR = restoreClipEdgeAfterMorph(nextClips[target.rightClipId], 'in');
            if (resR.changed) {
              nextClips[target.rightClipId] = resR.clip;
              restoredClips.push(target.rightClipId);
            }
          }
        }

        return { ...proj, clips: nextClips, transitions: nextTransitions };
      });
      return {
        ...patch,
        selectedTransitionId:
          s.selectedTransitionId === targetId ? null : s.selectedTransitionId,
      };
    });
    if (restoredClips.length > 0) {
      import('../utils/manimRenderTrigger')
        .then(({ scheduleManimAutoRender }) => {
          for (const cid of restoredClips) scheduleManimAutoRender(cid, 150);
        })
        .catch(() => {});
    }
  },

  setProjectName: (name) =>
    set((s) =>
      withHistory(s, (proj) => ({
        ...proj,
        settings: { ...proj.settings, name: name.trim() || 'Untitled Project' },
      }))
    ),

  addOrToggleMarkerAtPlayhead: (label) =>
    set((s) =>
      withHistory(s, (proj) => {
        const t = Math.round(s.playheadTime * 100) / 100;
        const markers = [...(proj.markers ?? [])];
        const nearIdx = markers.findIndex((m) => Math.abs(m.time - t) <= 0.12);
        if (nearIdx >= 0 && !label) {
          markers.splice(nearIdx, 1);
          return { ...proj, markers };
        }
        const nextNum = markers.length + 1;
        markers.push({
          id: createId('mkr'),
          time: t,
          label: label?.trim() || `M${nextNum}`,
          color: '#fbbf24',
        });
        markers.sort((a, b) => a.time - b.time);
        return { ...proj, markers };
      })
    ),

  moveMarker: (markerId, time, recordHistory = true) =>
    set((s) =>
      withHistory(
        s,
        (proj) => {
          const clampedTime = clamp(
            Math.round(time * 100) / 100,
            0,
            proj.settings.duration
          );
          const markers = (proj.markers ?? [])
            .map((m) => (m.id === markerId ? { ...m, time: clampedTime } : m))
            .sort((a, b) => a.time - b.time);
          return { ...proj, markers };
        },
        recordHistory
      )
    ),

  deleteMarker: (markerId) =>
    set((s) =>
      withHistory(s, (proj) => ({
        ...proj,
        markers: (proj.markers ?? []).filter((m) => m.id !== markerId),
      }))
    ),

  renameMarker: (markerId, label) =>
    set((s) =>
      withHistory(s, (proj) => ({
        ...proj,
        markers: (proj.markers ?? []).map((m) =>
          m.id === markerId ? { ...m, label: label.trim() || m.label } : m
        ),
      }))
    ),

  moveClip: (clipId, targetTrackId, newStartTime, recordHistory = true) =>
    set((s) =>
      withHistory(
        s,
        (proj) => {
          const clip = proj.clips[clipId];
          const targetTrack = proj.tracks[targetTrackId];
          if (!clip || !targetTrack || targetTrack.locked) return proj;

          const chain = getGluedChain(proj, clipId);
          const isGluedGroup = chain.length > 1;

          // Keep glued chains on their current track unless all clips in the chain fit the target track
          const allCompatible = chain.every((id) => {
            const c = proj.clips[id];
            return c ? isClipCompatibleWithTrack(c.kind, targetTrack.kind) : false;
          });
          const effectiveTrackId = allCompatible ? targetTrackId : clip.trackId;
          const resolvedTrack = proj.tracks[effectiveTrackId];
          if (!resolvedTrack || resolvedTrack.locked) return proj;

          const sourceTrack = proj.tracks[clip.trackId];
          if (!sourceTrack || sourceTrack.locked) return proj;

          const headClip = proj.clips[chain[0]] ?? clip;
          const tailClip = proj.clips[chain[chain.length - 1]] ?? clip;
          const chainSpan = Math.max(
            0.1,
            tailClip.startTime + tailClip.duration - headClip.startTime
          );
          const rawDelta = newStartTime - clip.startTime;
          const clampedDelta = Math.max(-headClip.startTime, rawDelta);
          const desiredHeadStart = Math.max(0, headClip.startTime + clampedDelta);
          const chainSet = new Set(chain);

          const otherTrackClips = resolvedTrack.clipIds
            .filter((id) => !chainSet.has(id))
            .map((id) => proj.clips[id])
            .filter((c): c is TimelineClip => Boolean(c));

          const resolvedHeadStart = resolveNonOverlappingStart(
            otherTrackClips,
            desiredHeadStart,
            chainSpan
          );
          const finalDelta = resolvedHeadStart - headClip.startTime;

          const nextClips = { ...proj.clips };

          for (const cid of chain) {
            const c = nextClips[cid];
            if (!c) continue;
            nextClips[cid] = {
              ...c,
              trackId: effectiveTrackId,
              startTime: Math.max(0, Math.round((c.startTime + finalDelta) * 1000) / 1000),
            };
          }

          const nextTracks = { ...proj.tracks };
          if (clip.trackId !== effectiveTrackId) {
            nextTracks[clip.trackId] = {
              ...sourceTrack,
              clipIds: sourceTrack.clipIds.filter((id) => !chainSet.has(id)),
            };
            nextTracks[effectiveTrackId] = {
              ...resolvedTrack,
              clipIds: [...resolvedTrack.clipIds, ...chain],
            };
          }

          const nextTransitions = { ...(proj.transitions ?? {}) };
          for (const [tid, tr] of Object.entries(nextTransitions)) {
            const touchesChain =
              (tr.leftClipId && chainSet.has(tr.leftClipId)) ||
              (tr.rightClipId && chainSet.has(tr.rightClipId));
            if (touchesChain) {
              nextTransitions[tid] = {
                ...tr,
                trackId: effectiveTrackId,
                startTime: Math.max(0, Math.round((tr.startTime + finalDelta) * 1000) / 1000),
              };
            }
          }

          let nextProject: ProjectData = {
            ...proj,
            clips: nextClips,
            tracks: nextTracks,
            transitions: nextTransitions,
          };
          if (isGluedGroup) {
            nextProject = enforceGluedSeams(nextProject, clipId);
          }
          nextProject.settings = {
            ...proj.settings,
            duration: recomputeProjectDuration(nextProject),
          };
          return nextProject;
        },
        recordHistory
      )
    ),

  trimClip: (clipId, edge, deltaSeconds, recordHistory = true) =>
    set((s) =>
      withHistory(
        s,
        (proj) => {
          const clip = proj.clips[clipId];
          if (!clip) return proj;
          const track = proj.tracks[clip.trackId];
          if (!track || track.locked) return proj;

          const asset = clip.assetId ? proj.assets[clip.assetId] : undefined;
          const maxSourceDuration =
            asset && asset.kind !== 'image' ? asset.duration : Number.POSITIVE_INFINITY;

          let nextStart = clip.startTime;
          let nextDuration = clip.duration;
          let nextSourceIn = clip.sourceIn;

          const chain = getGluedChain(proj, clipId);
          const chainSet = new Set(chain);
          const otherTrackClips = track.clipIds
            .filter((id) => !chainSet.has(id))
            .map((id) => proj.clips[id])
            .filter((c): c is TimelineClip => Boolean(c));
          const prevEnd = otherTrackClips
            .filter((o) => o.startTime + o.duration <= clip.startTime + 0.002)
            .reduce((max, o) => Math.max(max, o.startTime + o.duration), 0);
          const nextClipStart = otherTrackClips
            .filter((o) => o.startTime >= clip.startTime + clip.duration - 0.002)
            .reduce(
              (min, o) => Math.min(min, o.startTime),
              Number.POSITIVE_INFINITY
            );

          if (edge === 'left') {
            const maxDelta = clip.duration - MIN_CLIP_DURATION;
            const minDelta = Math.max(-(clip.startTime - prevEnd), -clip.sourceIn);
            const applied = clamp(deltaSeconds, minDelta, maxDelta);
            nextStart = clip.startTime + applied;
            nextDuration = clip.duration - applied;
            nextSourceIn = clip.sourceIn + applied;
          } else {
            const maxExtend = Math.min(
              maxSourceDuration - (clip.sourceIn + clip.duration),
              nextClipStart - (clip.startTime + clip.duration)
            );
            const minDelta = -(clip.duration - MIN_CLIP_DURATION);
            const applied = clamp(deltaSeconds, minDelta, Math.max(minDelta, maxExtend));
            nextDuration = clip.duration + applied;
          }

          let nextProject: ProjectData = {
            ...proj,
            clips: {
              ...proj.clips,
              [clipId]: {
                ...clip,
                startTime: Math.round(nextStart * 1000) / 1000,
                duration: Math.round(nextDuration * 1000) / 1000,
                sourceIn: Math.round(nextSourceIn * 1000) / 1000,
              },
            },
          };
          nextProject = enforceGluedSeams(nextProject, clipId);
          nextProject.settings = {
            ...proj.settings,
            duration: recomputeProjectDuration(nextProject),
          };
          return nextProject;
        },
        recordHistory
      )
    ),

  splitClipAtPlayhead: (explicitClipId) =>
    set((s) => {
      const t = s.playheadTime;
      const targetId = explicitClipId ?? s.selectedClipId;
      const candidateIds = targetId
        ? [targetId]
        : Object.values(s.project.clips)
            .filter((c) => t > c.startTime + 0.05 && t < c.startTime + c.duration - 0.05)
            .map((c) => c.id);

      if (candidateIds.length === 0) return {};

      let newestClipId: string | null = s.selectedClipId;

      const patch = withHistory(s, (proj) => {
        let nextClips = { ...proj.clips };
        let nextTracks = { ...proj.tracks };
        let changed = false;

        for (const cid of candidateIds) {
          const clip = nextClips[cid];
          if (!clip) continue;
          const track = nextTracks[clip.trackId];
          if (!track || track.locked) continue;

          const splitOffset = t - clip.startTime;
          if (
            splitOffset < MIN_CLIP_DURATION ||
            clip.duration - splitOffset < MIN_CLIP_DURATION
          ) {
            continue;
          }

          const rightId = createId('clip');
          const leftClip: TimelineClip = {
            ...clip,
            duration: Math.round(splitOffset * 1000) / 1000,
          };
          const rightClip: TimelineClip = {
            ...clip,
            id: rightId,
            startTime: Math.round(t * 1000) / 1000,
            duration: Math.round((clip.duration - splitOffset) * 1000) / 1000,
            sourceIn: Math.round((clip.sourceIn + splitOffset) * 1000) / 1000,
          };

          nextClips[cid] = leftClip;
          nextClips[rightId] = rightClip;
          nextTracks[clip.trackId] = {
            ...track,
            clipIds: [...track.clipIds, rightId],
          };
          newestClipId = rightId;
          changed = true;
        }

        if (!changed) return proj;
        return { ...proj, clips: nextClips, tracks: nextTracks };
      });

      return { ...patch, selectedClipId: newestClipId };
    }),

  moveClipsGroup: (clipIds, deltaSeconds, recordHistory = true) =>
    set((s) =>
      withHistory(
        s,
        (proj) => {
          if (clipIds.length === 0 || Math.abs(deltaSeconds) < 0.0001) return proj;
          const validIds = clipIds.filter((id) => {
            const c = proj.clips[id];
            return c && !proj.tracks[c.trackId]?.locked;
          });
          if (validIds.length === 0) return proj;

          const minStart = Math.min(
            ...validIds.map((id) => proj.clips[id].startTime)
          );
          const clampedDelta = Math.max(-minStart, deltaSeconds);
          if (Math.abs(clampedDelta) < 0.0001) return proj;

          const nextClips = { ...proj.clips };
          for (const id of validIds) {
            const c = nextClips[id];
            nextClips[id] = {
              ...c,
              startTime: Math.max(0, Math.round((c.startTime + clampedDelta) * 1000) / 1000),
            };
          }
          const nextProj: ProjectData = { ...proj, clips: nextClips };
          nextProj.settings = {
            ...proj.settings,
            duration: recomputeProjectDuration(nextProj),
          };
          return nextProj;
        },
        recordHistory
      )
    ),

  deleteClip: (explicitClipId) =>
    set((s) => {
      const targetIds = explicitClipId
        ? [explicitClipId]
        : s.selectedClipIds.length > 0
          ? s.selectedClipIds
          : s.selectedClipId
            ? [s.selectedClipId]
            : [];
      if (targetIds.length === 0) return {};
      const targetSet = new Set(targetIds);
      const patch = withHistory(s, (proj) => {
        const nextClips = { ...proj.clips };
        const nextTracks = { ...proj.tracks };
        let changed = false;

        for (const tid of targetIds) {
          const clip = nextClips[tid];
          if (!clip) continue;
          const track = nextTracks[clip.trackId];
          if (track?.locked) continue;
          delete nextClips[tid];
          if (track) {
            nextTracks[clip.trackId] = {
              ...track,
              clipIds: track.clipIds.filter((id) => id !== tid),
            };
          }
          changed = true;
        }
        if (!changed) return proj;

        const nextTransitions = { ...(proj.transitions ?? {}) };
        for (const [trId, tr] of Object.entries(nextTransitions)) {
          if (
            (tr.leftClipId && targetSet.has(tr.leftClipId)) ||
            (tr.rightClipId && targetSet.has(tr.rightClipId))
          ) {
            delete nextTransitions[trId];
          }
        }

        return {
          ...proj,
          clips: nextClips,
          tracks: nextTracks,
          transitions: nextTransitions,
        };
      });
      const remaining = s.selectedClipIds.filter((id) => !targetSet.has(id));
      return {
        ...patch,
        selectedClipIds: remaining,
        selectedClipId: remaining[0] ?? null,
      };
    }),

  rippleDeleteClip: (explicitClipId) =>
    set((s) => {
      const targetId = explicitClipId ?? s.selectedClipId;
      if (!targetId) return {};
      const patch = withHistory(s, (proj) => {
        const clip = proj.clips[targetId];
        if (!clip) return proj;
        const track = proj.tracks[clip.trackId];
        if (!track || track.locked) return proj;

        const removedEnd = clip.startTime + clip.duration;
        const delta = clip.duration;

        const nextClips = { ...proj.clips };
        delete nextClips[targetId];
        for (const cid of track.clipIds) {
          if (cid === targetId) continue;
          const other = nextClips[cid];
          if (other && other.startTime >= removedEnd - 0.01) {
            nextClips[cid] = {
              ...other,
              startTime: Math.max(0, Math.round((other.startTime - delta) * 1000) / 1000),
            };
          }
        }

        const nextTracks = {
          ...proj.tracks,
          [clip.trackId]: {
            ...track,
            clipIds: track.clipIds.filter((id) => id !== targetId),
          },
        };

        const nextTransitions = { ...(proj.transitions ?? {}) };
        for (const [tid, tr] of Object.entries(nextTransitions)) {
          if (tr.leftClipId === targetId || tr.rightClipId === targetId) {
            delete nextTransitions[tid];
          } else if (tr.trackId === clip.trackId && tr.startTime >= removedEnd - 0.01) {
            nextTransitions[tid] = {
              ...tr,
              startTime: Math.max(0, Math.round((tr.startTime - delta) * 1000) / 1000),
            };
          }
        }

        return {
          ...proj,
          clips: nextClips,
          tracks: nextTracks,
          transitions: nextTransitions,
        };
      });
      return {
        ...patch,
        selectedClipId: s.selectedClipId === targetId ? null : s.selectedClipId,
      };
    }),

  copyClip: (explicitClipId) => {
    const state = get();
    const targetId = explicitClipId ?? state.selectedClipId;
    if (!targetId) return;
    const clip = state.project.clips[targetId];
    if (!clip) return;
    set({ clipboardClip: structuredClone(clip) });
  },

  cutClip: (explicitClipId) => {
    const state = get();
    const targetId = explicitClipId ?? state.selectedClipId;
    if (!targetId) return;
    state.copyClip(targetId);
    state.deleteClip(targetId);
  },

  pasteClip: (atTime, explicitTrackId) => {
    const state = get();
    const src = state.clipboardClip;
    if (!src) return;
    const newId = createId(src.kind === 'manim' ? 'manim' : 'clip');

    set((s) => ({
      ...withHistory(s, (proj) => {
        let targetTrackId = explicitTrackId ?? src.trackId;
        let track = proj.tracks[targetTrackId];
        if (!track || track.locked || !isClipCompatibleWithTrack(src.kind, track.kind)) {
          targetTrackId = findDefaultTrackForKind(proj, src.kind);
          track = proj.tracks[targetTrackId];
        }
        if (!track || track.locked) return proj;

        const pasted: TimelineClip = {
          ...structuredClone(src),
          id: newId,
          trackId: targetTrackId,
          startTime: Math.max(0, Math.round((atTime ?? s.playheadTime) * 1000) / 1000),
        };

        const nextProj: ProjectData = {
          ...proj,
          clips: { ...proj.clips, [newId]: pasted },
          tracks: {
            ...proj.tracks,
            [targetTrackId]: {
              ...track,
              clipIds: [...track.clipIds, newId],
            },
          },
        };
        nextProj.settings = {
          ...proj.settings,
          duration: recomputeProjectDuration(nextProj),
        };
        return nextProj;
      }),
      selectedClipId: newId,
      selectedTransitionId: null,
    }));
  },

  duplicateClip: (explicitClipId) => {
    const state = get();
    const targetId = explicitClipId ?? state.selectedClipId;
    if (!targetId) return;
    const clip = state.project.clips[targetId];
    if (!clip) return;
    const newId = createId(clip.kind === 'manim' ? 'manim' : 'clip');

    set((s) => ({
      ...withHistory(s, (proj) => {
        const track = proj.tracks[clip.trackId];
        if (!track || track.locked) return proj;
        const dup: TimelineClip = {
          ...structuredClone(clip),
          id: newId,
          name: `${clip.name} (Copy)`,
          startTime: Math.round((clip.startTime + clip.duration) * 1000) / 1000,
        };
        const nextProj: ProjectData = {
          ...proj,
          clips: { ...proj.clips, [newId]: dup },
          tracks: {
            ...proj.tracks,
            [clip.trackId]: {
              ...track,
              clipIds: [...track.clipIds, newId],
            },
          },
        };
        nextProj.settings = {
          ...proj.settings,
          duration: recomputeProjectDuration(nextProj),
        };
        return nextProj;
      }),
      selectedClipId: newId,
      selectedTransitionId: null,
    }));
  },

  trimClipEdgeToPlayhead: (clipId, edge) =>
    set((s) =>
      withHistory(s, (proj) => {
        const clip = proj.clips[clipId];
        if (!clip) return proj;
        const track = proj.tracks[clip.trackId];
        if (!track || track.locked) return proj;
        const t = s.playheadTime;

        if (edge === 'start') {
          if (t <= clip.startTime || t >= clip.startTime + clip.duration - MIN_CLIP_DURATION) {
            return proj;
          }
          const delta = t - clip.startTime;
          return {
            ...proj,
            clips: {
              ...proj.clips,
              [clipId]: {
                ...clip,
                startTime: Math.round(t * 1000) / 1000,
                duration: Math.round((clip.duration - delta) * 1000) / 1000,
                sourceIn: Math.round((clip.sourceIn + delta) * 1000) / 1000,
              },
            },
          };
        }

        // edge === 'end'
        if (t <= clip.startTime + MIN_CLIP_DURATION || t >= clip.startTime + clip.duration) {
          return proj;
        }
        return {
          ...proj,
          clips: {
            ...proj.clips,
            [clipId]: {
              ...clip,
              duration: Math.round((t - clip.startTime) * 1000) / 1000,
            },
          },
        };
      })
    ),

  renameClip: (clipId, name) =>
    set((s) =>
      withHistory(s, (proj) => {
        const clip = proj.clips[clipId];
        const trimmed = name.trim();
        if (!clip || !trimmed) return proj;
        return {
          ...proj,
          clips: {
            ...proj.clips,
            [clipId]: { ...clip, name: trimmed },
          },
        };
      })
    ),

  toggleClipDisabled: (explicitClipId) =>
    set((s) =>
      withHistory(s, (proj) => {
        const targetId = explicitClipId ?? s.selectedClipId;
        if (!targetId) return proj;
        const clip = proj.clips[targetId];
        if (!clip) return proj;
        return {
          ...proj,
          clips: {
            ...proj.clips,
            [targetId]: { ...clip, disabled: !clip.disabled },
          },
        };
      })
    ),

  addTrack: (kind) =>
    set((s) =>
      withHistory(s, (proj) => {
        const count =
          Object.values(proj.tracks).filter((t) => t.kind === kind).length + 1;
        const prefix = kind === 'audio' ? 'A' : kind === 'overlay' ? 'V' : 'V';
        const label =
          kind === 'audio'
            ? `A${count} / Audio`
            : kind === 'overlay'
              ? `V${count + 1} / Overlay`
              : `V${count} / Video`;
        const id = createId(`track_${prefix.toLowerCase()}`);

        const newTrack = {
          id,
          name: label,
          kind,
          order: proj.trackOrder.length,
          muted: false,
          hidden: false,
          locked: false,
          clipIds: [],
        };

        const nextOrder =
          kind === 'audio'
            ? [...proj.trackOrder, id]
            : [id, ...proj.trackOrder];

        return {
          ...proj,
          tracks: { ...proj.tracks, [id]: newTrack },
          trackOrder: nextOrder,
        };
      })
    ),

  toggleTrackFlag: (trackId, flag) =>
    set((s) =>
      withHistory(s, (proj) => {
        const track = proj.tracks[trackId];
        if (!track) return proj;
        return {
          ...proj,
          tracks: {
            ...proj.tracks,
            [trackId]: {
              ...track,
              [flag]: !track[flag],
            },
          },
        };
      })
    ),

  updateClipTransform: (clipId, patch, recordHistory = true) => {
    const geometryChanged =
      patch.x !== undefined ||
      patch.y !== undefined ||
      patch.scaleX !== undefined ||
      patch.scaleY !== undefined ||
      patch.rotation !== undefined;

    set((s) =>
      withHistory(
        s,
        (proj) => {
          const clip = proj.clips[clipId];
          if (!clip) return proj;
          const nextTransitions = { ...(proj.transitions ?? {}) };
          if (geometryChanged) {
            for (const [tid, tr] of Object.entries(nextTransitions)) {
              if (
                tr.kind.startsWith('manim_') &&
                (tr.leftClipId === clipId || tr.rightClipId === clipId)
              ) {
                nextTransitions[tid] = { ...tr, morphStatus: 'idle' };
              }
            }
          }
          return {
            ...proj,
            clips: {
              ...proj.clips,
              [clipId]: {
                ...clip,
                transform: { ...clip.transform, ...patch },
              },
            },
            transitions: nextTransitions,
          };
        },
        recordHistory
      )
    );

    if (geometryChanged) {
      const st = get();
      if (st.renderMode !== 'manual') {
        const attached = Object.values(st.project.transitions ?? {}).filter(
          (tr) =>
            tr.kind.startsWith('manim_') &&
            (tr.leftClipId === clipId || tr.rightClipId === clipId)
        );
        if (attached.length > 0) {
          import('../utils/manimRenderTrigger')
            .then(({ scheduleTransitionMorphAutoRender }) => {
              for (const tr of attached) {
                scheduleTransitionMorphAutoRender(tr.id, 350);
              }
            })
            .catch(() => {});
        }
      }
    }
  },

  centerClipOnCanvas: (explicitId) =>
    set((s) => {
      const targetId = explicitId ?? s.selectedClipId;
      if (!targetId) return {};
      return withHistory(s, (proj) => {
        const clip = proj.clips[targetId];
        if (!clip) return proj;
        const b =
          clip.kind === 'manim' && clip.manim?.contentBounds
            ? clip.manim.contentBounds
            : { x: 0, y: 0, width: 1, height: 1 };
        const cx = b.x + b.width / 2;
        const cy = b.y + b.height / 2;
        const nextX = Math.round(
          -(cx - 0.5) * proj.settings.width * clip.transform.scaleX
        );
        const nextY = Math.round(
          -(cy - 0.5) * proj.settings.height * clip.transform.scaleY
        );
        return {
          ...proj,
          clips: {
            ...proj.clips,
            [targetId]: {
              ...clip,
              transform: { ...clip.transform, x: nextX, y: nextY },
            },
          },
        };
      });
    }),

  resetClipTransform: (explicitId) =>
    set((s) => {
      const targetId = explicitId ?? s.selectedClipId;
      if (!targetId) return {};
      return withHistory(s, (proj) => {
        const clip = proj.clips[targetId];
        if (!clip) return proj;
        return {
          ...proj,
          clips: {
            ...proj.clips,
            [targetId]: {
              ...clip,
              transform: createDefaultTransform(),
            },
          },
        };
      });
    }),

  copyClipStyle: (explicitId) =>
    set((s) => {
      const targetId = explicitId ?? s.selectedClipId;
      if (!targetId) return {};
      const clip = s.project.clips[targetId];
      if (!clip) return {};
      return {
        copiedStyle: {
          transform: structuredClone(clip.transform),
          textOverlay: clip.textOverlay ? structuredClone(clip.textOverlay) : undefined,
        },
      };
    }),

  pasteClipStyle: (explicitId) =>
    set((s) => {
      const targetId = explicitId ?? s.selectedClipId;
      const style = s.copiedStyle;
      if (!targetId || !style) return {};
      return withHistory(s, (proj) => {
        const clip = proj.clips[targetId];
        if (!clip) return proj;
        return {
          ...proj,
          clips: {
            ...proj.clips,
            [targetId]: {
              ...clip,
              transform: structuredClone(style.transform),
              textOverlay:
                clip.kind === 'text' && clip.textOverlay && style.textOverlay
                  ? {
                      ...clip.textOverlay,
                      color: style.textOverlay.color ?? clip.textOverlay.color,
                      fontSize: style.textOverlay.fontSize ?? clip.textOverlay.fontSize,
                      fontWeight: style.textOverlay.fontWeight ?? clip.textOverlay.fontWeight,
                      bgEnabled: style.textOverlay.bgEnabled ?? clip.textOverlay.bgEnabled,
                      bgColor: style.textOverlay.bgColor ?? clip.textOverlay.bgColor,
                      bgOpacity: style.textOverlay.bgOpacity ?? clip.textOverlay.bgOpacity,
                      outlineEnabled:
                        style.textOverlay.outlineEnabled ?? clip.textOverlay.outlineEnabled,
                    }
                  : clip.textOverlay,
            },
          },
        };
      });
    }),

  applyClipAnimationPreset: (clipId, preset) =>
    set((s) =>
      withHistory(s, (proj) => {
        const clip = proj.clips[clipId];
        if (!clip) return proj;
        const dur = Math.max(0.6, clip.duration);
        let nextKeyframes = { ...clip.keyframes };

        if (preset === 'clear') {
          nextKeyframes = {};
        } else if (preset === 'fade') {
          const fadeSpan = Math.min(0.5, dur * 0.25);
          nextKeyframes = {
            ...nextKeyframes,
            opacity: [
              { id: createId('kf'), time: 0, value: 0, easing: 'ease-out' },
              { id: createId('kf'), time: fadeSpan, value: 1, easing: 'linear' },
              { id: createId('kf'), time: Math.max(fadeSpan + 0.05, dur - fadeSpan), value: 1, easing: 'ease-in' },
              { id: createId('kf'), time: dur, value: 0, easing: 'ease-in' },
            ],
          };
        } else if (preset === 'pop') {
          const t1 = Math.min(0.25, dur * 0.3);
          const t2 = Math.min(0.42, dur * 0.5);
          const sx = clip.transform.scaleX || 1;
          const sy = clip.transform.scaleY || 1;
          nextKeyframes = {
            ...nextKeyframes,
            scaleX: [
              { id: createId('kf'), time: 0, value: sx * 0.4, easing: 'ease-out' },
              { id: createId('kf'), time: t1, value: sx * 1.1, easing: 'ease-in-out' },
              { id: createId('kf'), time: t2, value: sx, easing: 'ease-out' },
            ],
            scaleY: [
              { id: createId('kf'), time: 0, value: sy * 0.4, easing: 'ease-out' },
              { id: createId('kf'), time: t1, value: sy * 1.1, easing: 'ease-in-out' },
              { id: createId('kf'), time: t2, value: sy, easing: 'ease-out' },
            ],
            opacity: [
              { id: createId('kf'), time: 0, value: 0, easing: 'ease-out' },
              { id: createId('kf'), time: t1, value: 1, easing: 'linear' },
            ],
          };
        } else if (preset === 'slide_up') {
          const t1 = Math.min(0.5, dur * 0.4);
          const baseY = clip.transform.y;
          nextKeyframes = {
            ...nextKeyframes,
            y: [
              { id: createId('kf'), time: 0, value: baseY + 140, easing: 'ease-out' },
              { id: createId('kf'), time: t1, value: baseY, easing: 'ease-out' },
            ],
            opacity: [
              { id: createId('kf'), time: 0, value: 0, easing: 'ease-out' },
              { id: createId('kf'), time: t1 * 0.7, value: 1, easing: 'linear' },
            ],
          };
        } else if (preset === 'pulse') {
          const sx = clip.transform.scaleX || 1;
          const sy = clip.transform.scaleY || 1;
          nextKeyframes = {
            ...nextKeyframes,
            scaleX: [
              { id: createId('kf'), time: 0, value: sx, easing: 'ease-in-out' },
              { id: createId('kf'), time: dur * 0.5, value: sx * 1.12, easing: 'ease-in-out' },
              { id: createId('kf'), time: dur, value: sx, easing: 'ease-in-out' },
            ],
            scaleY: [
              { id: createId('kf'), time: 0, value: sy, easing: 'ease-in-out' },
              { id: createId('kf'), time: dur * 0.5, value: sy * 1.12, easing: 'ease-in-out' },
              { id: createId('kf'), time: dur, value: sy, easing: 'ease-in-out' },
            ],
          };
        }

        return {
          ...proj,
          clips: {
            ...proj.clips,
            [clipId]: { ...clip, keyframes: nextKeyframes },
          },
        };
      })
    ),

  updateClipAudio: (clipId, patch) =>
    set((s) =>
      withHistory(s, (proj) => {
        const clip = proj.clips[clipId];
        if (!clip) return proj;
        return {
          ...proj,
          clips: {
            ...proj.clips,
            [clipId]: {
              ...clip,
              audio: { ...clip.audio, ...patch },
            },
          },
        };
      })
    ),

  updateClipTextOverlay: (clipId, patch) =>
    set((s) =>
      withHistory(s, (proj) => {
        const clip = proj.clips[clipId];
        if (!clip) return proj;
        const current = clip.textOverlay ?? {
          text: clip.name,
          fontSize: 56,
          color: '#ffffff',
          fontFamily: 'sans-serif',
          fontWeight: 'bold' as const,
          textAlign: 'center' as const,
          bgEnabled: false,
          bgColor: '#000000',
          bgOpacity: 0.65,
          outlineEnabled: true,
        };
        const nextText = patch.text ?? current.text;
        return {
          ...proj,
          clips: {
            ...proj.clips,
            [clipId]: {
              ...clip,
              name: nextText.split('\n')[0]?.slice(0, 32) || 'Text',
              textOverlay: { ...current, ...patch },
            },
          },
        };
      })
    ),

  setCollabSession: (patch) => set((s) => ({ ...s, ...patch })),

  upsertCollabPeer: (peer) =>
    set((s) => ({
      collabPeers: { ...s.collabPeers, [peer.peerId]: peer },
    })),

  removeCollabPeer: (peerId) =>
    set((s) => {
      if (!s.collabPeers[peerId]) return s;
      const next = { ...s.collabPeers };
      delete next[peerId];
      return { collabPeers: next };
    }),

  applyRemoteProjectSync: (remoteProject) => {
    const manimClipsToRender: string[] = [];
    set((s) => {
      const localClips = s.project.clips;
      const localTransitions = s.project.transitions ?? {};
      const mergedClips: Record<string, TimelineClip> = {};

      for (const [cid, rClip] of Object.entries(remoteProject.clips)) {
        if (rClip.kind === 'manim' && rClip.manim) {
          const lClip = localClips[cid];
          const sameCode =
            lClip?.manim &&
            lClip.manim.code === rClip.manim.code &&
            lClip.manim.cacheKey === rClip.manim.cacheKey;
          if (sameCode && lClip.manim?.outputPath) {
            mergedClips[cid] = {
              ...rClip,
              manim: {
                ...rClip.manim,
                outputPath: lClip.manim.outputPath,
                contentBounds: lClip.manim.contentBounds,
                renderStatus: lClip.manim.renderStatus,
                lastError: lClip.manim.lastError,
              },
            };
          } else {
            mergedClips[cid] = {
              ...rClip,
              manim: {
                ...rClip.manim,
                outputPath: undefined,
                renderStatus: 'idle',
              },
            };
            manimClipsToRender.push(cid);
          }
        } else {
          mergedClips[cid] = rClip;
        }
      }

      const mergedTransitions: Record<string, TimelineTransition> = {};
      for (const [tid, rTr] of Object.entries(remoteProject.transitions ?? {})) {
        const lTr = localTransitions[tid];
        if (
          lTr &&
          lTr.kind === rTr.kind &&
          lTr.leftClipId === rTr.leftClipId &&
          lTr.rightClipId === rTr.rightClipId &&
          lTr.duration === rTr.duration &&
          lTr.renderedMorphPath
        ) {
          mergedTransitions[tid] = {
            ...rTr,
            renderedMorphPath: lTr.renderedMorphPath,
            morphStatus: lTr.morphStatus,
          };
        } else {
          mergedTransitions[tid] = {
            ...rTr,
            renderedMorphPath: undefined,
            morphStatus: rTr.kind.startsWith('manim_') ? 'idle' : undefined,
          };
        }
      }

      return {
        project: {
          ...remoteProject,
          clips: mergedClips,
          transitions: mergedTransitions,
        },
        dirty: true,
        lastChangeFromRemote: true,
      };
    });
    return manimClipsToRender;
  },
}));
