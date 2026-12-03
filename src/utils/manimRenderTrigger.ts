import { useProjectStore } from '../store/projectStore';
import type { ManimQuality } from '../types/ipc';

const debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();

export async function triggerManimRenderNow(
  clipId: string,
  quality: ManimQuality = 'draft'
): Promise<void> {
  if (!window.manimora) return;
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

  if (res.canceled) return;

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
  delayMs = 1200
): void {
  const existing = debounceTimers.get(clipId);
  if (existing) clearTimeout(existing);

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
