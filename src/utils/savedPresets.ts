import type {
  AudioState,
  ClipKind,
  KeyframeMap,
  ManimClipConfig,
  TextOverlayConfig,
  TimelineClip,
  TransformState,
} from '../types/project';

export interface SavedClipPreset {
  id: string;
  name: string;
  kind: ClipKind;
  duration: number;
  speed: number;
  transform: TransformState;
  audio: AudioState;
  keyframes: KeyframeMap;
  textOverlay?: TextOverlayConfig;
  manim?: Omit<ManimClipConfig, 'outputPath' | 'renderStatus' | 'lastError' | 'rawLog'>;
  createdAt: number;
}

const STORAGE_KEY = 'manimora_saved_presets_v1';

export function loadSavedPresets(): SavedClipPreset[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveClipAsPreset(clip: TimelineClip, customName?: string): SavedClipPreset[] {
  const existing = loadSavedPresets();
  const preset: SavedClipPreset = {
    id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: (customName || clip.name || 'Custom Preset').trim(),
    kind: clip.kind,
    duration: clip.duration,
    speed: clip.speed,
    transform: { ...clip.transform },
    audio: { ...clip.audio },
    keyframes: JSON.parse(JSON.stringify(clip.keyframes ?? {})),
    ...(clip.textOverlay ? { textOverlay: { ...clip.textOverlay } } : {}),
    ...(clip.manim
      ? {
          manim: {
            mode: clip.manim.mode,
            presetId: clip.manim.presetId,
            params: clip.manim.params ? JSON.parse(JSON.stringify(clip.manim.params)) : undefined,
            code: clip.manim.code,
            prompt: clip.manim.prompt,
            cacheKey: clip.manim.cacheKey,
            contentBounds: clip.manim.contentBounds,
          },
        }
      : {}),
    createdAt: Date.now(),
  };
  const next = [preset, ...existing].slice(0, 30);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deleteSavedPreset(id: string): SavedClipPreset[] {
  const next = loadSavedPresets().filter((p) => p.id !== id);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export interface SrtEntry {
  startTime: number;
  duration: number;
  text: string;
}

function parseSrtTimestamp(ts: string): number {
  const cleaned = ts.trim().replace(',', '.');
  const parts = cleaned.split(':');
  if (parts.length !== 3) return 0;
  const h = parseFloat(parts[0]) || 0;
  const m = parseFloat(parts[1]) || 0;
  const s = parseFloat(parts[2]) || 0;
  return h * 3600 + m * 60 + s;
}

export function parseSrtContent(raw: string): SrtEntry[] {
  const blocks = raw.replace(/\r\n/g, '\n').trim().split(/\n\s*\n/);
  const entries: SrtEntry[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;
    const timeLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIdx === -1) continue;
    const [startStr, endStr] = lines[timeLineIdx].split('-->');
    if (!startStr || !endStr) continue;
    const startTime = Math.max(0, parseSrtTimestamp(startStr));
    const endTime = Math.max(startTime + 0.2, parseSrtTimestamp(endStr));
    const text = lines.slice(timeLineIdx + 1).join('\n').trim();
    if (!text) continue;
    entries.push({
      startTime,
      duration: Math.max(0.2, Number((endTime - startTime).toFixed(3))),
      text,
    });
  }
  return entries;
}
