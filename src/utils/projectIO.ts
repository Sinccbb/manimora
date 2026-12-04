import type {
  AudioState,
  ProjectData,
  TimelineTrack,
  TransformState,
} from '../types/project';

export function createId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

export function createDefaultTransform(): TransformState {
  return {
    x: 0,
    y: 0,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    opacity: 1,
  };
}

export function createDefaultAudio(): AudioState {
  return {
    volume: 1,
    muted: false,
    fadeIn: 0,
    fadeOut: 0,
  };
}

export function createDefaultProject(name = 'Untitled Project'): ProjectData {
  const v2Id = 'track_v2';
  const v1Id = 'track_v1';
  const a1Id = 'track_a1';

  const tracks: Record<string, TimelineTrack> = {
    [v2Id]: {
      id: v2Id,
      name: 'V2 / Manim & Overlay',
      kind: 'overlay',
      order: 0,
      muted: false,
      hidden: false,
      locked: false,
      clipIds: [],
    },
    [v1Id]: {
      id: v1Id,
      name: 'V1 / Video',
      kind: 'video',
      order: 1,
      muted: false,
      hidden: false,
      locked: false,
      clipIds: [],
    },
    [a1Id]: {
      id: a1Id,
      name: 'A1 / Audio',
      kind: 'audio',
      order: 2,
      muted: false,
      hidden: false,
      locked: false,
      clipIds: [],
    },
  };

  return {
    schemaVersion: 1,
    settings: {
      name,
      width: 1920,
      height: 1080,
      fps: 30,
      duration: 60,
      backgroundColor: '#000000',
    },
    assets: {},
    tracks,
    trackOrder: [v2Id, v1Id, a1Id],
    clips: {},
    transitions: {},
    markers: [],
  };
}

export function validateProjectData(raw: unknown): raw is ProjectData {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<ProjectData>;
  return (
    candidate.schemaVersion === 1 &&
    typeof candidate.settings === 'object' &&
    candidate.settings !== null &&
    typeof candidate.assets === 'object' &&
    typeof candidate.tracks === 'object' &&
    Array.isArray(candidate.trackOrder) &&
    typeof candidate.clips === 'object'
  );
}
