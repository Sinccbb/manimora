import { useProjectStore } from '../store/projectStore';
import type { ManimQuality } from '../types/ipc';

const debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
const renderGeneration = new Map<string, number>();

export async function triggerManimRenderNow(
  clipId: string,
  quality: ManimQuality = 'draft'
): Promise<void> {
  if (!window.manimora) return;
  const existing = debounceTimers.get(clipId);
  if (existing) {
    clearTimeout(existing);
    debounceTimers.delete(clipId);
  }

  const gen = (renderGeneration.get(clipId) ?? 0) + 1;
  renderGeneration.set(clipId, gen);

  const state = useProjectStore.getState();
  const clip = state.project.clips[clipId];
  if (!clip || !clip.manim) return;

  state.updateManimConfig(clipId, {
    renderStatus: 'rendering',
    lastError: undefined,
    errorLine: undefined,
    rawLog: undefined,
  });

  const res = await window.manimora.renderManimClip({
    clipId,
    code: clip.manim.code,
    quality,
    width: state.project.settings.width,
    height: state.project.settings.height,
    fps: state.project.settings.fps,
  });

  if (res.canceled || renderGeneration.get(clipId) !== gen) return;

  const latest = useProjectStore.getState();
  if (!latest.project.clips[clipId]) return;

  if (res.success && res.outputPath) {
    latest.updateManimConfig(clipId, {
      renderStatus: 'ready',
      outputPath: res.outputPath,
      cacheKey: res.cacheKey,
      contentBounds: res.contentBounds,
      lastError: undefined,
      errorLine: undefined,
      rawLog: undefined,
    });
    if (res.duration && res.duration > 0.2) {
      latest.setClipDuration(clipId, res.duration);
    }
  } else if (res.error) {
    latest.updateManimConfig(clipId, {
      renderStatus: 'error',
      lastError: res.error.friendlyMessage,
      errorLine: res.error.lineNumber,
      rawLog: res.error.rawLog,
    });
  }
}

export function scheduleManimAutoRender(
  clipId: string,
  explicitDelayMs?: number
): void {
  const existing = debounceTimers.get(clipId);
  if (existing) clearTimeout(existing);

  const state = useProjectStore.getState();
  if (state.renderMode === 'manual') return;

  const delayMs =
    explicitDelayMs ?? Math.round((state.autoRenderIntervalSec || 2) * 1000);

  const timer = setTimeout(() => {
    debounceTimers.delete(clipId);
    triggerManimRenderNow(clipId, 'draft');
  }, delayMs);

  debounceTimers.set(clipId, timer);
}

let batchRunning = false;

export async function renderAllDirtyManimClips(): Promise<void> {
  if (batchRunning) return;
  batchRunning = true;
  try {
    const state = useProjectStore.getState();
    const dirtyIds = Object.values(state.project.clips)
      .filter(
        (c) =>
          c.kind === 'manim' &&
          c.manim &&
          (!c.manim.outputPath ||
            c.manim.renderStatus === 'idle' ||
            c.manim.renderStatus === 'error')
      )
      .sort((a, b) => a.startTime - b.startTime)
      .map((c) => c.id);

    for (const id of dirtyIds) {
      await triggerManimRenderNow(id, 'draft');
    }
  } finally {
    batchRunning = false;
  }
}
