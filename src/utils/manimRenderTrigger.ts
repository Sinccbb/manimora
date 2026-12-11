import { useProjectStore } from '../store/projectStore';
import type { ManimQuality } from '../types/ipc';
import { generateManimMorphCode } from './manimMorph';

const debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
const renderGeneration = new Map<string, number>();

export async function triggerManimRenderNow(
  clipId: string,
  quality?: ManimQuality
): Promise<void> {
  if (!window.manimora) return;
  const effectiveQuality = quality ?? useProjectStore.getState().previewRenderQuality;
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
    quality: effectiveQuality,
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

    // Re-render any Manim morph transition glued to this clip so equations stay in sync
    const attachedMorphs = Object.values(latest.project.transitions ?? {}).filter(
      (tr) =>
        tr.kind.startsWith('manim_') &&
        (tr.leftClipId === clipId || tr.rightClipId === clipId)
    );
    for (const tr of attachedMorphs) {
      scheduleTransitionMorphAutoRender(tr.id, 150);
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
    triggerManimRenderNow(clipId);
  }, delayMs);

  debounceTimers.set(clipId, timer);
}

export async function triggerTransitionMorphRender(
  transitionId: string,
  quality?: ManimQuality
): Promise<void> {
  if (!window.manimora) return;
  const effectiveQuality = quality ?? useProjectStore.getState().previewRenderQuality;
  const timerKey = `trans:${transitionId}`;
  const existing = debounceTimers.get(timerKey);
  if (existing) {
    clearTimeout(existing);
    debounceTimers.delete(timerKey);
  }

  const gen = (renderGeneration.get(timerKey) ?? 0) + 1;
  renderGeneration.set(timerKey, gen);

  const state = useProjectStore.getState();
  const tr = state.project.transitions?.[transitionId];
  if (!tr || !tr.kind.startsWith('manim_')) return;

  const leftClip = tr.leftClipId ? state.project.clips[tr.leftClipId] : undefined;
  const rightClip = tr.rightClipId ? state.project.clips[tr.rightClipId] : undefined;
  const code = generateManimMorphCode(
    tr.kind,
    leftClip,
    rightClip,
    tr.duration,
    state.project.settings.width,
    state.project.settings.height
  );

  state.updateTransition(transitionId, { morphStatus: 'rendering' }, false);

  const res = await window.manimora.renderManimClip({
    clipId: transitionId,
    code,
    quality: effectiveQuality,
    width: state.project.settings.width,
    height: state.project.settings.height,
    fps: state.project.settings.fps,
  });

  if (res.canceled || renderGeneration.get(timerKey) !== gen) return;

  const latest = useProjectStore.getState();
  if (!latest.project.transitions?.[transitionId]) return;

  if (res.success && res.outputPath) {
    latest.updateTransition(
      transitionId,
      { morphStatus: 'ready', renderedMorphPath: res.outputPath },
      false
    );
  } else {
    latest.updateTransition(transitionId, { morphStatus: 'error' }, false);
  }
}

export function scheduleTransitionMorphAutoRender(
  transitionId: string,
  explicitDelayMs = 250
): void {
  const timerKey = `trans:${transitionId}`;
  const existing = debounceTimers.get(timerKey);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    debounceTimers.delete(timerKey);
    triggerTransitionMorphRender(transitionId);
  }, explicitDelayMs);

  debounceTimers.set(timerKey, timer);
}

let batchRunning = false;

export async function renderAllDirtyManimClips(): Promise<void> {
  if (batchRunning) return;
  batchRunning = true;
  try {
    const state = useProjectStore.getState();
    const quality: ManimQuality = state.previewRenderQuality;
    const allManimClips = Object.values(state.project.clips)
      .filter((c) => c.kind === 'manim' && c.manim)
      .sort((a, b) => a.startTime - b.startTime);

    let targetClipIds = allManimClips
      .filter(
        (c) =>
          !c.manim!.outputPath ||
          c.manim!.renderStatus === 'idle' ||
          c.manim!.renderStatus === 'error'
      )
      .map((c) => c.id);

    const allMorphTransitions = Object.values(state.project.transitions ?? {})
      .filter((tr) => tr.kind.startsWith('manim_'))
      .sort((a, b) => a.startTime - b.startTime);

    let targetTransIds = allMorphTransitions
      .filter(
        (tr) =>
          !tr.renderedMorphPath ||
          tr.morphStatus === 'idle' ||
          tr.morphStatus === 'error'
      )
      .map((tr) => tr.id);

    // If user clicked Update All Scene manually and nothing is flagged dirty
    // (e.g., after switching Draft <-> Full), re-run all scenes at current quality (cache hits are instant).
    if (targetClipIds.length === 0 && targetTransIds.length === 0) {
      targetClipIds = allManimClips.map((c) => c.id);
      targetTransIds = allMorphTransitions.map((tr) => tr.id);
    }

    for (const id of targetClipIds) {
      await triggerManimRenderNow(id, quality);
    }

    const latest = useProjectStore.getState();
    const refreshedTransIds = Object.values(latest.project.transitions ?? {})
      .filter(
        (tr) =>
          tr.kind.startsWith('manim_') &&
          (targetTransIds.includes(tr.id) ||
            !tr.renderedMorphPath ||
            tr.morphStatus === 'idle' ||
            tr.morphStatus === 'error')
      )
      .sort((a, b) => a.startTime - b.startTime)
      .map((tr) => tr.id);

    for (const tid of refreshedTransIds) {
      await triggerTransitionMorphRender(tid, quality);
    }
  } finally {
    batchRunning = false;
  }
}
