import type {
  AudioState,
  EquationStep,
  ProjectData,
  TimelineTrack,
  TransformState,
} from '../types/project';
import { generateCodeFromPreset } from './manimPresets';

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

export function createStarterTemplateProject(
  templateId: 'tiktok_math' | 'calculus_plot'
): ProjectData {
  if (templateId === 'calculus_plot') {
    const base = createDefaultProject('Calculus Curve & Integral');
    base.settings.width = 1440;
    base.settings.height = 1920;
    base.settings.duration = 20;

    const bgAssetId = 'stock_dark_math_grid';
    base.assets[bgAssetId] = {
      id: bgAssetId,
      name: 'Dark Math Grid',
      filePath: 'stock/dark-math-grid.jpg',
      kind: 'image',
      duration: 6,
      thumbnailDataUrl: './stock/dark-math-grid.jpg',
    };

    const bgClipId = createId('clip');
    const plotClipId = createId('manim');
    const titleClipId = createId('text');

    const plotParams = {
      expression: 'x**2',
      label: 'y = x^2',
      xMin: -3,
      xMax: 3,
      lineColor: '#38bdf8',
      areaMode: 'shaded',
      areaMin: 0,
      areaMax: 2,
      showTangent: true,
      inDuration: 1.4,
      holdDuration: 2.0,
      outDuration: 0.6,
    };

    base.clips[bgClipId] = {
      id: bgClipId,
      trackId: 'track_v1',
      kind: 'image',
      name: 'Dark Math Grid',
      assetId: bgAssetId,
      startTime: 0,
      duration: 4.5,
      sourceIn: 0,
      speed: 1,
      transform: createDefaultTransform(),
      audio: createDefaultAudio(),
      keyframes: {},
    };

    base.clips[plotClipId] = {
      id: plotClipId,
      trackId: 'track_v2',
      kind: 'manim',
      name: 'Function & Curve Plotter',
      startTime: 0,
      duration: 4.0,
      sourceIn: 0,
      speed: 1,
      transform: createDefaultTransform(),
      audio: createDefaultAudio(),
      keyframes: {},
      manim: {
        mode: 'preset',
        presetId: 'function_plot',
        params: plotParams,
        code: generateCodeFromPreset('function_plot', plotParams),
        renderStatus: 'idle',
      },
    };

    base.clips[titleClipId] = {
      id: titleClipId,
      trackId: 'track_v2',
      kind: 'text',
      name: 'Integral & Tangent',
      startTime: 0,
      duration: 4.0,
      sourceIn: 0,
      speed: 1,
      transform: { ...createDefaultTransform(), y: -560 },
      audio: createDefaultAudio(),
      keyframes: {},
      textOverlay: {
        text: 'Integral & Tangent Line',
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

    base.tracks.track_v1.clipIds = [bgClipId];
    base.tracks.track_v2.clipIds = [plotClipId, titleClipId];
    return base;
  }

  // Default: tiktok_math (9:16)
  const base = createDefaultProject('TikTok Math Hook');
  base.settings.width = 1080;
  base.settings.height = 1920;
  base.settings.duration = 20;

  const bgAssetId = 'stock_dark_math_grid';
  const whooshId = 'audio_whoosh';
  base.assets[bgAssetId] = {
    id: bgAssetId,
    name: 'Dark Math Grid',
    filePath: 'stock/dark-math-grid.jpg',
    kind: 'image',
    duration: 6,
    thumbnailDataUrl: './stock/dark-math-grid.jpg',
  };
  base.assets[whooshId] = {
    id: whooshId,
    name: 'Whoosh',
    filePath: 'audio/whoosh.wav',
    kind: 'audio',
    duration: 0.6,
    hasAudio: true,
  };

  const bgClipId = createId('clip');
  const eqClipId = createId('manim');
  const sfxClipId = createId('clip');

  const steps: EquationStep[] = [
    {
      id: 'step_1',
      latex: 'x^2 + 2x = 8',
      highlight: 'none',
      color: '#2dd4bf',
      inDuration: 0.8,
      holdDuration: 1.2,
      outDuration: 0,
      speed: 1,
    },
    {
      id: 'step_2',
      latex: '(x + 1)^2 = 9',
      highlight: 'pulse',
      color: '#2dd4bf',
      inDuration: 0.9,
      holdDuration: 1.2,
      outDuration: 0.5,
      speed: 1,
    },
  ];
  const eqParams = {
    steps,
    baseColor: '#ffffff',
    accentColor: '#2dd4bf',
  };

  base.clips[bgClipId] = {
    id: bgClipId,
    trackId: 'track_v1',
    kind: 'image',
    name: 'Dark Math Grid',
    assetId: bgAssetId,
    startTime: 0,
    duration: 4.6,
    sourceIn: 0,
    speed: 1,
    transform: createDefaultTransform(),
    audio: createDefaultAudio(),
    keyframes: {},
  };

  base.clips[eqClipId] = {
    id: eqClipId,
    trackId: 'track_v2',
    kind: 'manim',
    name: 'Step-by-Step Equation Morph',
    startTime: 0,
    duration: 4.6,
    sourceIn: 0,
    speed: 1,
    transform: createDefaultTransform(),
    audio: createDefaultAudio(),
    keyframes: {},
    manim: {
      mode: 'preset',
      presetId: 'equation_morph',
      params: eqParams,
      code: generateCodeFromPreset('equation_morph', eqParams),
      renderStatus: 'idle',
    },
  };

  base.clips[sfxClipId] = {
    id: sfxClipId,
    trackId: 'track_a1',
    kind: 'audio',
    name: 'Whoosh',
    assetId: whooshId,
    startTime: 2.0,
    duration: 0.6,
    sourceIn: 0,
    speed: 1,
    transform: createDefaultTransform(),
    audio: createDefaultAudio(),
    keyframes: {},
  };

  base.tracks.track_v1.clipIds = [bgClipId];
  base.tracks.track_v2.clipIds = [eqClipId];
  base.tracks.track_a1.clipIds = [sfxClipId];
  return base;
}
