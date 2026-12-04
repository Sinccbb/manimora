import { create } from 'zustand';
import type { EnvironmentCapabilities } from '../types/ipc';
import type {
  AnimatableProperty,
  AudioState,
  ClipKind,
  EasingType,
  EquationStep,
  ManimClipConfig,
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
  layoutMode: WorkspaceLayoutMode;
  renderMode: 'auto' | 'manual';
  autoRenderIntervalSec: number;
  selectedClipId: string | null;
  selectedTransitionId: string | null;
  selectedTrackId: string | null;
  capabilities: EnvironmentCapabilities | null;

  setCapabilities: (caps: EnvironmentCapabilities) => void;
  setPlayheadTime: (time: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setZoom: (zoom: number) => void;
  setSnapEnabled: (enabled: boolean) => void;
  setPlaybackQuality: (quality: 'draft' | 'full') => void;
  setLayoutMode: (mode: WorkspaceLayoutMode) => void;
  setRenderMode: (mode: 'auto' | 'manual') => void;
  setAutoRenderIntervalSec: (seconds: number) => void;
  updateAllScenes: () => Promise<void>;
  selectClip: (clipId: string | null) => void;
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
  addManimClipFromPreset: (presetId: string) => string;
  addTextClip: (text: string) => void;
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

  moveClip: (
    clipId: string,
    targetTrackId: string,
    newStartTime: number,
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
  updateClipAudio: (clipId: string, patch: Partial<AudioState>) => void;
  updateClipTextOverlay: (
    clipId: string,
    patch: Partial<TextOverlayConfig>
  ) => void;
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
    return { project: nextProject, dirty: true };
  }
  const nextPast = [...state.past, state.project].slice(-MAX_HISTORY);
  return {
    project: nextProject,
    dirty: true,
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

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  project: createDefaultProject(),
  filePath: null,
  dirty: false,
  past: [],
  future: [],

  playheadTime: 0,
  isPlaying: false,
  zoom: 40,
  snapEnabled: true,
  playbackQuality: 'draft',
  layoutMode: 'auto',
  renderMode: 'auto',
  autoRenderIntervalSec: 2,
  selectedClipId: null,
  selectedTransitionId: null,
  selectedTrackId: null,
  clipboardClip: null,
  capabilities: null,

  setCapabilities: (capabilities) => set({ capabilities }),
  setPlayheadTime: (time) =>
    set((s) => ({
      playheadTime: clamp(time, 0, s.project.settings.duration),
    })),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setZoom: (zoom) => set({ zoom: clamp(zoom, 5, 200) }),
  setSnapEnabled: (snapEnabled) => set({ snapEnabled }),
  setPlaybackQuality: (playbackQuality) => set({ playbackQuality }),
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
      selectedTransitionId: selectedClipId ? null : s.selectedTransitionId,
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
    }),

  loadProject: (data, filePath) =>
    set({
      project: data,
      filePath,
      dirty: false,
      past: [],
      future: [],
      playheadTime: 0,
      isPlaying: false,
      selectedClipId: null,
    }),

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

  addTextClip: (text) => {
    const clipId = createId('text');
    set((s) => ({
      ...withHistory(s, (proj) => {
        const trackId = findDefaultTrackForKind(proj, 'text');
        const track = proj.tracks[trackId];
        if (!track || track.locked) return proj;

        const newClip: TimelineClip = {
          id: clipId,
          trackId,
          kind: 'text',
          name: text,
          startTime: s.playheadTime,
          duration: 4,
          sourceIn: 0,
          speed: 1,
          transform: createDefaultTransform(),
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

  addManimClipFromPreset: (presetId) => {
    const preset = MANIM_PRESETS.find((p) => p.id === presetId) ?? MANIM_PRESETS[0];
    const clipId = createId('manim');
    const code = generateCodeFromPreset(preset.id, preset.defaultParams);

    set((s) => ({
      ...withHistory(s, (proj) => {
        const trackId = findDefaultTrackForKind(proj, 'manim');
        const track = proj.tracks[trackId];
        if (!track || track.locked) return proj;

        const initialDuration =
          preset.id === 'equation_morph' && Array.isArray(preset.defaultParams.steps)
            ? Math.max(
                0.5,
                (preset.defaultParams.steps as EquationStep[]).reduce(
                  (acc, st, idx, arr) => acc + getStepTiming(st, idx === arr.length - 1).total,
                  0
                )
              )
            : preset.id === 'dynamic_variable'
              ? Math.max(0.8, Number(preset.defaultParams.duration ?? 4.0))
              : Math.max(
                  0.5,
                  Number(preset.defaultParams.inDuration ?? 0.8) +
                    Number(preset.defaultParams.holdDuration ?? 1.5) +
                    Number(preset.defaultParams.outDuration ?? 0.6)
                );

        const newClip: TimelineClip = {
          id: clipId,
          trackId,
          kind: 'manim',
          name: preset.title,
          startTime: s.playheadTime,
          duration: initialDuration,
          sourceIn: 0,
          speed: 1,
          transform: createDefaultTransform(),
          audio: createDefaultAudio(),
          keyframes: {},
          manim: {
            mode: preset.id === 'ai_magic' ? 'ai' : 'preset',
            presetId: preset.id,
            params: structuredClone(preset.defaultParams),
            code,
            prompt:
              preset.id === 'ai_magic'
                ? String(preset.defaultParams.prompt ?? '')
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
      withHistory(s, (proj) => ({
        ...proj,
        settings: { ...proj.settings, width, height },
      }))
    ),

  updateManimConfig: (clipId, patch, recordHistory = false) =>
    set((s) =>
      withHistory(
        s,
        (proj) => {
          const clip = proj.clips[clipId];
          if (!clip || !clip.manim) return proj;
          return {
            ...proj,
            clips: {
              ...proj.clips,
              [clipId]: {
                ...clip,
                manim: { ...clip.manim, ...patch },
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
          const params = clip.manim.params ?? {};
          const inDur = Math.max(0.1, Number(params.inDuration ?? 0.8));
          const holdDur = Math.max(0.1, Number(params.holdDuration ?? 1.5));
          const outDur = Math.max(0.1, Number(params.outDuration ?? 0.6));
          const MIN_PHASE = 0.1;

          let nextIn = inDur;
          let nextHold = holdDur;
          let nextOut = outDur;

          if (dividerIndex === 0) {
            const clamped = clamp(deltaSeconds, -(inDur - MIN_PHASE), holdDur - MIN_PHASE);
            nextIn = Math.round((inDur + clamped) * 100) / 100;
            nextHold = Math.round((holdDur - clamped) * 100) / 100;
          } else {
            const clamped = clamp(deltaSeconds, -(holdDur - MIN_PHASE), outDur - MIN_PHASE);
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
          const nextProj: ProjectData = {
            ...proj,
            clips: {
              ...proj.clips,
              [clipId]: {
                ...clip,
                duration: Math.max(MIN_CLIP_DURATION, Math.round(duration * 100) / 100),
              },
            },
          };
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
    set((s) => ({
      ...withHistory(s, (proj) => {
        const transitions = { ...(proj.transitions ?? {}) };
        transitions[id] = {
          id,
          trackId: input.trackId,
          kind: input.kind,
          name: input.name,
          placement: input.placement,
          leftClipId: input.leftClipId,
          rightClipId: input.rightClipId,
          startTime: Math.max(0, Math.round(input.startTime * 1000) / 1000),
          duration,
          morphStatus: 'idle',
        };
        return { ...proj, transitions };
      }),
      selectedTransitionId: id,
      selectedClipId: null,
    }));
    return id;
  },

  updateTransition: (transitionId, patch, recordHistory = true) =>
    set((s) =>
      withHistory(
        s,
        (proj) => {
          const existing = proj.transitions?.[transitionId];
          if (!existing) return proj;
          return {
            ...proj,
            transitions: {
              ...(proj.transitions ?? {}),
              [transitionId]: {
                ...existing,
                ...patch,
                duration: clamp(patch.duration ?? existing.duration, 0.2, 6.0),
              },
            },
          };
        },
        recordHistory
      )
    ),

  deleteTransition: (explicitId) =>
    set((s) => {
      const targetId = explicitId ?? s.selectedTransitionId;
      if (!targetId) return {};
      const patch = withHistory(s, (proj) => {
        if (!proj.transitions?.[targetId]) return proj;
        const nextTransitions = { ...proj.transitions };
        delete nextTransitions[targetId];
        return { ...proj, transitions: nextTransitions };
      });
      return {
        ...patch,
        selectedTransitionId:
          s.selectedTransitionId === targetId ? null : s.selectedTransitionId,
      };
    }),

  moveClip: (clipId, targetTrackId, newStartTime, recordHistory = true) =>
    set((s) =>
      withHistory(
        s,
        (proj) => {
          const clip = proj.clips[clipId];
          const targetTrack = proj.tracks[targetTrackId];
          if (!clip || !targetTrack || targetTrack.locked) return proj;

          const effectiveTrackId = isClipCompatibleWithTrack(
            clip.kind,
            targetTrack.kind
          )
            ? targetTrackId
            : clip.trackId;
          const resolvedTrack = proj.tracks[effectiveTrackId];
          if (!resolvedTrack || resolvedTrack.locked) return proj;

          const sourceTrack = proj.tracks[clip.trackId];
          if (!sourceTrack || sourceTrack.locked) return proj;

          const clampedStart = Math.max(0, Math.round(newStartTime * 1000) / 1000);
          const updatedClip: TimelineClip = {
            ...clip,
            trackId: effectiveTrackId,
            startTime: clampedStart,
          };

          const nextTracks = { ...proj.tracks };
          if (clip.trackId !== effectiveTrackId) {
            nextTracks[clip.trackId] = {
              ...sourceTrack,
              clipIds: sourceTrack.clipIds.filter((id) => id !== clipId),
            };
            nextTracks[effectiveTrackId] = {
              ...resolvedTrack,
              clipIds: [...resolvedTrack.clipIds, clipId],
            };
          }

          const nextProject: ProjectData = {
            ...proj,
            clips: { ...proj.clips, [clipId]: updatedClip },
            tracks: nextTracks,
          };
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

          if (edge === 'left') {
            const maxDelta = clip.duration - MIN_CLIP_DURATION;
            const minDelta = Math.max(-clip.startTime, -clip.sourceIn);
            const applied = clamp(deltaSeconds, minDelta, maxDelta);
            nextStart = clip.startTime + applied;
            nextDuration = clip.duration - applied;
            nextSourceIn = clip.sourceIn + applied;
          } else {
            const maxExtend = maxSourceDuration - (clip.sourceIn + clip.duration);
            const minDelta = -(clip.duration - MIN_CLIP_DURATION);
            const applied = clamp(deltaSeconds, minDelta, maxExtend);
            nextDuration = clip.duration + applied;
          }

          const nextProject: ProjectData = {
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

  deleteClip: (explicitClipId) =>
    set((s) => {
      const targetId = explicitClipId ?? s.selectedClipId;
      if (!targetId) return {};
      const patch = withHistory(s, (proj) => {
        const clip = proj.clips[targetId];
        if (!clip) return proj;
        const track = proj.tracks[clip.trackId];
        if (track?.locked) return proj;

        const nextClips = { ...proj.clips };
        delete nextClips[targetId];

        const nextTracks = { ...proj.tracks };
        if (track) {
          nextTracks[clip.trackId] = {
            ...track,
            clipIds: track.clipIds.filter((id) => id !== targetId),
          };
        }

        const nextTransitions = { ...(proj.transitions ?? {}) };
        for (const [tid, tr] of Object.entries(nextTransitions)) {
          if (tr.leftClipId === targetId || tr.rightClipId === targetId) {
            delete nextTransitions[tid];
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

  updateClipTransform: (clipId, patch, recordHistory = true) =>
    set((s) =>
      withHistory(
        s,
        (proj) => {
          const clip = proj.clips[clipId];
          if (!clip) return proj;
          return {
            ...proj,
            clips: {
              ...proj.clips,
              [clipId]: {
                ...clip,
                transform: { ...clip.transform, ...patch },
              },
            },
          };
        },
        recordHistory
      )
    ),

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
}));
