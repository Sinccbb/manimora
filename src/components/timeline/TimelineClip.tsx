import React from 'react';
import { useProjectStore } from '../../store/projectStore';
import type {
  AnimatableProperty,
  EquationStep,
  Keyframe,
  TimelineClip as TimelineClipType,
} from '../../types/project';
import { getStepTiming } from '../../utils/manimPresets';
import { scheduleManimAutoRender } from '../../utils/manimRenderTrigger';
import { snapTime } from '../../utils/time';

interface TimelineClipProps {
  clip: TimelineClipType;
  zoom: number;
  locked: boolean;
  onContextMenuClip: (e: React.MouseEvent, clipId: string) => void;
}

const KIND_STYLES: Record<TimelineClipType['kind'], string> = {
  video: 'bg-sky-600/30 border-sky-500/70 text-sky-100',
  audio: 'bg-amber-600/30 border-amber-500/70 text-amber-100',
  image: 'bg-indigo-600/30 border-indigo-500/70 text-indigo-100',
  manim: 'bg-teal-600/35 border-teal-400/80 text-teal-100',
  text: 'bg-violet-600/30 border-violet-500/70 text-violet-100',
};

export const TimelineClip: React.FC<TimelineClipProps> = ({
  clip,
  zoom,
  locked,
  onContextMenuClip,
}) => {
  const selectedClipId = useProjectStore((s) => s.selectedClipId);
  const selectedClipIds = useProjectStore((s) => s.selectedClipIds);
  const collabPeers = useProjectStore((s) => s.collabPeers);
  const selectClip = useProjectStore((s) => s.selectClip);
  const selectClips = useProjectStore((s) => s.selectClips);
  const setPlayheadTime = useProjectStore((s) => s.setPlayheadTime);
  const pushHistory = useProjectStore((s) => s.pushHistory);
  const moveClip = useProjectStore((s) => s.moveClip);
  const moveClipsGroup = useProjectStore((s) => s.moveClipsGroup);
  const trimClip = useProjectStore((s) => s.trimClip);
  const moveKeyframe = useProjectStore((s) => s.moveKeyframe);
  const deleteKeyframe = useProjectStore((s) => s.deleteKeyframe);
  const rippleResizeManimPhase = useProjectStore((s) => s.rippleResizeManimPhase);
  const rippleResizeEquationStep = useProjectStore((s) => s.rippleResizeEquationStep);
  const setSnapGuideTime = useProjectStore((s) => s.setSnapGuideTime);

  const [dragHint, setDragHint] = React.useState<{ xPct: number; label: string } | null>(null);

  const isSelected = selectedClipIds.includes(clip.id) || selectedClipId === clip.id;
  const left = clip.startTime * zoom;
  const width = Math.max(12, clip.duration * zoom);

  const getGluedPeerIds = (
    state: ReturnType<typeof useProjectStore.getState>,
    seedId: string
  ): Set<string> => {
    const peers = new Set<string>([seedId]);
    for (;;) {
      let added = false;
      for (const tr of Object.values(state.project.transitions ?? {})) {
        if (tr.placement === 'between' && tr.leftClipId && tr.rightClipId) {
          if (peers.has(tr.leftClipId) && !peers.has(tr.rightClipId)) {
            peers.add(tr.rightClipId);
            added = true;
          } else if (peers.has(tr.rightClipId) && !peers.has(tr.leftClipId)) {
            peers.add(tr.leftClipId);
            added = true;
          }
        }
      }
      if (!added) break;
    }
    return peers;
  };

  const collectSnapTargets = (
    state: ReturnType<typeof useProjectStore.getState>,
    excludeIds: Set<string>
  ): number[] => {
    const targets: number[] = [
      0,
      state.playheadTime,
      ...(state.project.markers ?? []).map((m) => m.time),
    ];
    for (const other of Object.values(state.project.clips)) {
      if (excludeIds.has(other.id)) continue;
      targets.push(other.startTime, other.startTime + other.duration);
    }
    return targets;
  };

  const startDragMove = (e: React.MouseEvent) => {
    e.stopPropagation();
    const initState = useProjectStore.getState();
    const isGroupDrag =
      initState.selectedClipIds.length > 1 &&
      initState.selectedClipIds.includes(clip.id);

    if (e.shiftKey) {
      const next = initState.selectedClipIds.includes(clip.id)
        ? initState.selectedClipIds.filter((id) => id !== clip.id)
        : [...initState.selectedClipIds, clip.id];
      selectClips(next);
      return;
    }

    if (!isGroupDrag) {
      selectClip(clip.id);
    }
    if (locked) return;

    const startX = e.clientX;
    const initialStart = clip.startTime;
    const groupClipIds = isGroupDrag ? [...initState.selectedClipIds] : [];
    const groupInitialStarts: Record<string, number> = {};
    for (const gid of groupClipIds) {
      const gc = initState.project.clips[gid];
      if (gc) groupInitialStarts[gid] = gc.startTime;
    }
    let lastAppliedGroupDelta = 0;

    const gluedPeers = getGluedPeerIds(initState, clip.id);
    let chainMinStart = initialStart;
    let chainMaxEnd = initialStart + clip.duration;
    for (const pid of gluedPeers) {
      const pc = initState.project.clips[pid];
      if (!pc) continue;
      chainMinStart = Math.min(chainMinStart, pc.startTime);
      chainMaxEnd = Math.max(chainMaxEnd, pc.startTime + pc.duration);
    }
    const leftOffset = initialStart - chainMinStart;
    const rightOffset = chainMaxEnd - initialStart;

    let pushed = false;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      if (!pushed && Math.abs(dx) > 2) {
        pushHistory();
        pushed = true;
      }
      if (!pushed) return;

      if (isGroupDrag) {
        const rawDelta = dx / zoom;
        const stepDelta = rawDelta - lastAppliedGroupDelta;
        lastAppliedGroupDelta = rawDelta;
        moveClipsGroup(groupClipIds, stepDelta, false);
        return;
      }

      const state = useProjectStore.getState();
      let candidateStart = Math.max(0, initialStart + dx / zoom);
      let activeSnapTime: number | null = null;

      if (state.snapEnabled && !ev.altKey) {
        const targets = collectSnapTargets(state, gluedPeers);
        const threshold = 12 / zoom;
        const candChainStart = candidateStart - leftOffset;
        const candChainEnd = candidateStart + rightOffset;

        const snappedStart = snapTime(candidateStart, targets, threshold);
        const snappedEnd = snapTime(candidateStart + clip.duration, targets, threshold);
        const snappedChainStart = snapTime(candChainStart, targets, threshold);
        const snappedChainEnd = snapTime(candChainEnd, targets, threshold);

        if (snappedStart !== candidateStart) {
          candidateStart = snappedStart;
          activeSnapTime = snappedStart;
        } else if (snappedEnd !== candidateStart + clip.duration) {
          candidateStart = Math.max(0, snappedEnd - clip.duration);
          activeSnapTime = snappedEnd;
        } else if (snappedChainStart !== candChainStart) {
          candidateStart = Math.max(0, snappedChainStart + leftOffset);
          activeSnapTime = snappedChainStart;
        } else if (snappedChainEnd !== candChainEnd) {
          candidateStart = Math.max(0, snappedChainEnd - rightOffset);
          activeSnapTime = snappedChainEnd;
        }
      }

      setSnapGuideTime(activeSnapTime);

      const elUnder = document.elementFromPoint(ev.clientX, ev.clientY);
      const trackEl = elUnder?.closest('[data-track-id]') as HTMLElement | null;
      const targetTrackId = trackEl?.dataset.trackId || clip.trackId;

      moveClip(clip.id, targetTrackId, candidateStart, false);
    };

    const onUp = () => {
      setSnapGuideTime(null);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startTrim = (e: React.MouseEvent, edge: 'left' | 'right') => {
    e.stopPropagation();
    selectClip(clip.id);
    if (locked) return;

    const startX = e.clientX;
    const initStart = clip.startTime;
    const initDuration = clip.duration;
    let pushed = false;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      if (!pushed && Math.abs(dx) > 2) {
        pushHistory();
        pushed = true;
      }
      if (!pushed) return;

      const state = useProjectStore.getState();
      const liveClip = state.project.clips[clip.id];
      if (!liveClip) return;

      const targets =
        state.snapEnabled && !ev.altKey
          ? collectSnapTargets(state, new Set([clip.id]))
          : [];
      const threshold = 12 / zoom;
      let activeSnapTime: number | null = null;

      if (edge === 'left') {
        let targetStart = Math.max(0, initStart + dx / zoom);
        if (targets.length > 0) {
          const snapped = snapTime(targetStart, targets, threshold);
          if (snapped !== targetStart) {
            targetStart = snapped;
            activeSnapTime = snapped;
          }
        }
        setSnapGuideTime(activeSnapTime);
        trimClip(clip.id, 'left', targetStart - liveClip.startTime, false);
      } else {
        let targetEnd = Math.max(0.2, initStart + initDuration + dx / zoom);
        if (targets.length > 0) {
          const snapped = snapTime(targetEnd, targets, threshold);
          if (snapped !== targetEnd) {
            targetEnd = snapped;
            activeSnapTime = snapped;
          }
        }
        setSnapGuideTime(activeSnapTime);
        trimClip(
          clip.id,
          'right',
          targetEnd - (liveClip.startTime + liveClip.duration),
          false
        );
      }
    };

    const onUp = () => {
      setSnapGuideTime(null);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Collect all keyframes on this clip to display diamonds on timeline
  const keyframeEntries: Array<{ prop: AnimatableProperty; kf: Keyframe }> = [];
  if (isSelected) {
    (Object.keys(clip.keyframes) as AnimatableProperty[]).forEach((prop) => {
      const list = clip.keyframes[prop];
      if (!list) return;
      for (const kf of list) {
        keyframeEntries.push({ prop, kf });
      }
    });
  }

  const startKeyframeDrag = (
    e: React.MouseEvent,
    prop: AnimatableProperty,
    kf: Keyframe
  ) => {
    e.stopPropagation();
    setPlayheadTime(clip.startTime + kf.time);
    if (locked) return;

    const startX = e.clientX;
    const initLocalTime = kf.time;
    let pushed = false;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      if (!pushed && Math.abs(dx) > 2) {
        pushHistory();
        pushed = true;
      }
      if (!pushed) return;
      const nextTime = initLocalTime + dx / zoom;
      moveKeyframe(clip.id, prop, kf.id, nextTime, false);
      setPlayheadTime(clip.startTime + Math.max(0, Math.min(clip.duration, nextTime)));
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startPhaseDividerDrag = (
    e: React.MouseEvent,
    dividerIndex: 0 | 1,
    xPct: number
  ) => {
    e.stopPropagation();
    selectClip(clip.id);
    if (locked) return;

    let lastX = e.clientX;
    let pushed = false;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - lastX;
      if (!pushed && Math.abs(dx) < 2) return;
      if (!pushed) {
        pushHistory();
        pushed = true;
      }
      lastX = ev.clientX;
      const deltaSeconds = dx / zoom;
      rippleResizeManimPhase(clip.id, dividerIndex, deltaSeconds, false);
      const updated = useProjectStore.getState().project.clips[clip.id]?.manim?.params;
      if (updated) {
        const i = Number(updated.inDuration ?? 0.8);
        const h = Number(updated.holdDuration ?? 1.5);
        const o = Number(updated.outDuration ?? 0.6);
        setDragHint({
          xPct,
          label:
            dividerIndex === 0
              ? `In ${i.toFixed(2)}s | Hold ${h.toFixed(2)}s`
              : `Hold ${h.toFixed(2)}s | Out ${o.toFixed(2)}s`,
        });
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setDragHint(null);
      if (pushed) {
        scheduleManimAutoRender(clip.id, 150);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startStepDividerDrag = (
    e: React.MouseEvent,
    dividerIndex: number,
    xPct: number
  ) => {
    e.stopPropagation();
    selectClip(clip.id);
    if (locked) return;

    let lastX = e.clientX;
    let pushed = false;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - lastX;
      if (!pushed && Math.abs(dx) < 2) return;
      if (!pushed) {
        pushHistory();
        pushed = true;
      }
      lastX = ev.clientX;
      const deltaSeconds = dx / zoom;
      rippleResizeEquationStep(clip.id, dividerIndex, deltaSeconds, false);
      const updatedSteps = useProjectStore.getState().project.clips[clip.id]?.manim?.params
        ?.steps as EquationStep[] | undefined;
      if (updatedSteps && updatedSteps[dividerIndex] && updatedSteps[dividerIndex + 1]) {
        const tA = getStepTiming(updatedSteps[dividerIndex], false);
        const tB = getStepTiming(
          updatedSteps[dividerIndex + 1],
          dividerIndex + 1 === updatedSteps.length - 1
        );
        setDragHint({
          xPct,
          label: `S${dividerIndex + 1} ${tA.total.toFixed(2)}s | S${dividerIndex + 2} ${tB.total.toFixed(2)}s`,
        });
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setDragHint(null);
      if (pushed) {
        scheduleManimAutoRender(clip.id, 150);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const manimPresetId = clip.kind === 'manim' ? clip.manim?.presetId : undefined;
  const isEquationMorph =
    manimPresetId === 'equation_morph' && Array.isArray(clip.manim?.params?.steps);
  const equationSteps = isEquationMorph
    ? (clip.manim?.params?.steps as EquationStep[])
    : [];
  const stepTimings = equationSteps.map((st, idx) =>
    getStepTiming(st, idx === equationSteps.length - 1)
  );
  const totalStepsDur = Math.max(
    0.1,
    stepTimings.reduce((acc, t) => acc + t.total, 0)
  );

  const allTransitions = useProjectStore((s) => s.project.transitions ?? {});
  const isInGlued = Object.values(allTransitions).some(
    (tr) => tr.placement === 'between' && tr.rightClipId === clip.id
  );
  const isOutGlued = Object.values(allTransitions).some(
    (tr) => tr.placement === 'between' && tr.leftClipId === clip.id
  );
  const remoteEditor = Object.values(collabPeers).find(
    (p) => p.selectedClipId === clip.id
  );

  const hasThreePhaseTiming =
    clip.kind === 'manim' &&
    !isEquationMorph &&
    manimPresetId !== 'ai_magic' &&
    Boolean(clip.manim?.params);
  const phaseIn = hasThreePhaseTiming
    ? Math.max(0, Number(clip.manim?.params?.inDuration ?? 0.8))
    : 0;
  const phaseHold = hasThreePhaseTiming
    ? Math.max(0.1, Number(clip.manim?.params?.holdDuration ?? 1.5))
    : 0;
  const phaseOut = hasThreePhaseTiming
    ? Math.max(0, Number(clip.manim?.params?.outDuration ?? 0.6))
    : 0;
  const phaseTotal = Math.max(0.1, phaseIn + phaseHold + phaseOut);
  const inPct = (phaseIn / phaseTotal) * 100;
  const holdPct = (phaseHold / phaseTotal) * 100;
  const outPct = (phaseOut / phaseTotal) * 100;

  return (
    <div
      onMouseDown={(e) => {
        if (e.button === 2) {
          e.stopPropagation();
          selectClip(clip.id);
          return;
        }
        startDragMove(e);
      }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        selectClip(clip.id);
        onContextMenuClip(e, clip.id);
      }}
      style={{
        left: `${left}px`,
        width: `${width}px`,
        ...(remoteEditor
          ? { boxShadow: `0 0 0 2px ${remoteEditor.color}` }
          : {}),
      }}
      className={`absolute top-1 bottom-1 rounded border select-none flex items-center overflow-visible cursor-grab active:cursor-grabbing ${
        KIND_STYLES[clip.kind]
      } ${clip.disabled ? 'opacity-40 grayscale' : ''} ${
        isSelected
          ? 'ring-2 ring-white/90 shadow-lg z-10'
          : 'hover:brightness-110'
      }`}
    >
      {remoteEditor && (
        <div
          style={{ backgroundColor: remoteEditor.color }}
          className="absolute -top-3.5 right-1 z-30 px-1.5 py-0 rounded text-[9px] font-bold text-zinc-950 shadow pointer-events-none whitespace-nowrap"
        >
          {remoteEditor.name}
        </div>
      )}
      {/* Left Trim Handle */}
      <div
        onMouseDown={(e) => startTrim(e, 'left')}
        className="w-2 h-full cursor-ew-resize hover:bg-white/30 shrink-0"
        title="Trim Start"
      />

      <div className="flex-1 min-w-0 px-1.5 flex items-center gap-1 pointer-events-none overflow-hidden z-10">
        <span className="text-[11px] font-medium truncate">{clip.name}</span>
      </div>

      {/* Audio Waveform & Fade Envelope Overlay */}
      {clip.kind === 'audio' && (() => {
        const barCount = Math.max(8, Math.min(80, Math.floor(width / 5)));
        let seed = 0;
        for (let i = 0; i < clip.id.length; i++) {
          seed = (seed * 31 + clip.id.charCodeAt(i)) % 10007;
        }
        const fadeInPct = Math.min(50, ((clip.audio.fadeIn || 0) / Math.max(0.1, clip.duration)) * 100);
        const fadeOutPct = Math.min(50, ((clip.audio.fadeOut || 0) / Math.max(0.1, clip.duration)) * 100);
        return (
          <div className="absolute inset-0 pointer-events-none flex items-end gap-[2px] px-2 pb-1 overflow-hidden opacity-55">
            {Array.from({ length: barCount }).map((_, idx) => {
              const pseudo = Math.abs(Math.sin((idx + 1) * 1.73 + seed) * Math.cos(idx * 0.41));
              const hPct = 18 + Math.round(pseudo * 72);
              return (
                <div
                  key={idx}
                  style={{ height: `${hPct}%` }}
                  className="flex-1 bg-amber-300/75 rounded-t-[1px]"
                />
              );
            })}
            {fadeInPct > 1 && (
              <div
                style={{ width: `${fadeInPct}%` }}
                className="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-black/60 to-transparent"
              />
            )}
            {fadeOutPct > 1 && (
              <div
                style={{ width: `${fadeOutPct}%` }}
                className="absolute right-0 top-0 bottom-0 bg-gradient-to-l from-black/60 to-transparent"
              />
            )}
          </div>
        );
      })()}

      {/* 3-Part In | Hold | Out Phase Overlay for Manim Presets */}
      {hasThreePhaseTiming && (
        <div className="absolute inset-0 pointer-events-none flex overflow-hidden rounded">
          <div
            style={{ width: `${inPct}%` }}
            className="h-full bg-emerald-400/10 flex items-end justify-start px-1 pb-0.5 overflow-hidden"
          >
            {width * (inPct / 100) >= 34 && (
              <span className="text-[9px] text-emerald-200/80 font-mono truncate">
                In {phaseIn.toFixed(1)}s
              </span>
            )}
          </div>
          <div
            style={{ width: `${holdPct}%` }}
            className="h-full bg-transparent flex items-end justify-center px-1 pb-0.5 overflow-hidden"
          >
            {width * (holdPct / 100) >= 40 && (
              <span className="text-[9px] text-teal-100/75 font-mono truncate">
                Hold {phaseHold.toFixed(1)}s
              </span>
            )}
          </div>
          <div
            style={{ width: `${outPct}%` }}
            className="h-full bg-amber-400/10 flex items-end justify-end px-1 pb-0.5 overflow-hidden"
          >
            {width * (outPct / 100) >= 36 && (
              <span className="text-[9px] text-amber-200/80 font-mono truncate">
                Out {phaseOut.toFixed(1)}s
              </span>
            )}
          </div>
          {/* Divider 0: In | Hold */}
          {!isInGlued && (
            <div
              onMouseDown={(e) => startPhaseDividerDrag(e, 0, inPct)}
              style={{ left: `${inPct}%` }}
              title={`Drag to adjust In / Hold (${phaseIn.toFixed(2)}s | ${phaseHold.toFixed(2)}s)`}
              className="pointer-events-auto absolute top-0 bottom-0 -translate-x-1/2 w-2.5 cursor-col-resize z-20 flex items-center justify-center group"
            >
              <div className="w-px h-full border-l border-dashed border-white/55 group-hover:border-white group-hover:w-0.5" />
            </div>
          )}
          {/* Divider 1: Hold | Out */}
          {!isOutGlued && (
            <div
              onMouseDown={(e) => startPhaseDividerDrag(e, 1, inPct + holdPct)}
              style={{ left: `${inPct + holdPct}%` }}
              title={`Drag to adjust Hold / Out (${phaseHold.toFixed(2)}s | ${phaseOut.toFixed(2)}s)`}
              className="pointer-events-auto absolute top-0 bottom-0 -translate-x-1/2 w-2.5 cursor-col-resize z-20 flex items-center justify-center group"
            >
              <div className="w-px h-full border-l border-dashed border-white/55 group-hover:border-white group-hover:w-0.5" />
            </div>
          )}
        </div>
      )}

      {/* Per-Step Separate Segments & Dividers for Equation Morph */}
      {isEquationMorph && equationSteps.length > 0 && (
        <div className="absolute inset-0 pointer-events-none flex overflow-hidden rounded">
          {stepTimings.map((t, idx) => {
            const pct = (t.total / totalStepsDur) * 100;
            const prevTotal = stepTimings
              .slice(0, idx)
              .reduce((acc, item) => acc + item.total, 0);
            const leftPct = (prevTotal / totalStepsDur) * 100;
            return (
              <React.Fragment key={equationSteps[idx]?.id ?? idx}>
                <div
                  style={{ width: `${pct}%` }}
                  className={`h-full flex items-end justify-center px-1 pb-0.5 overflow-hidden ${
                    idx % 2 === 0 ? 'bg-teal-400/10' : 'bg-cyan-400/5'
                  }`}
                >
                  {width * (pct / 100) >= 34 && (
                    <span className="text-[9px] text-teal-100/85 font-mono truncate">
                      S{idx + 1} • {t.total.toFixed(1)}s
                    </span>
                  )}
                </div>
                {idx > 0 && (
                  <div
                    onMouseDown={(e) => startStepDividerDrag(e, idx - 1, leftPct)}
                    style={{ left: `${leftPct}%` }}
                    title={`Drag to adjust Step ${idx} / Step ${idx + 1}`}
                    className="pointer-events-auto absolute top-0 bottom-0 -translate-x-1/2 w-2.5 cursor-col-resize z-20 flex items-center justify-center group"
                  >
                    <div className="w-px h-full border-l border-dashed border-teal-200/70 group-hover:border-white group-hover:w-0.5" />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}

      {/* Live Divider Drag Tooltip */}
      {dragHint && (
        <div
          style={{ left: `${dragHint.xPct}%` }}
          className="absolute -top-6 -translate-x-1/2 px-1.5 py-0.5 rounded bg-neutral-950/95 border border-teal-400/60 text-[10px] text-teal-100 font-mono whitespace-nowrap pointer-events-none z-30 shadow"
        >
          {dragHint.label}
        </div>
      )}

      {/* Right Trim Handle */}
      <div
        onMouseDown={(e) => startTrim(e, 'right')}
        className="w-2 h-full cursor-ew-resize hover:bg-white/30 shrink-0"
        title="Trim End"
      />

      {/* On-Timeline Keyframe Diamonds */}
      {keyframeEntries.map(({ prop, kf }) => (
        <div
          key={kf.id}
          onMouseDown={(e) => startKeyframeDrag(e, prop, kf)}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            deleteKeyframe(clip.id, prop, kf.id);
          }}
          style={{ left: `${kf.time * zoom}px` }}
          title={`${prop} = ${kf.value} (${kf.easing}) — Drag to move, Right-click to delete`}
          className="absolute bottom-0.5 -ml-1.5 w-2.5 h-2.5 rotate-45 bg-amber-400 border border-zinc-950 cursor-ew-resize hover:scale-125 transition-transform z-30 shadow"
        />
      ))}
    </div>
  );
};
