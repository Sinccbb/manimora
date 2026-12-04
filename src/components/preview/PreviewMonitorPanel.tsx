import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  RotateCw,
  SkipBack,
  Sparkles,
} from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import type { ContentBounds, TimelineClip } from '../../types/project';
import {
  evaluateClipTransformAtTime,
  evaluateClipVolumeAtTime,
} from '../../utils/keyframes';
import { generateCodeFromPreset, MANIM_PRESETS } from '../../utils/manimPresets';
import { scheduleManimAutoRender, triggerManimRenderNow } from '../../utils/manimRenderTrigger';
import { formatTimecode } from '../../utils/time';

interface SnapGuide {
  axis: 'x' | 'y';
  /** Offset in px from stage center */
  offsetPx: number;
  color: 'teal' | 'magenta';
}

const SNAP_THRESHOLD_PX = 10;

function getClipTightBounds(clip: TimelineClip): ContentBounds {
  if (clip.kind === 'manim') {
    return clip.manim?.contentBounds ?? { x: 0.12, y: 0.22, width: 0.76, height: 0.56 };
  }
  if (clip.kind === 'text') {
    return { x: 0.15, y: 0.38, width: 0.7, height: 0.24 };
  }
  return { x: 0, y: 0, width: 1, height: 1 };
}

export const PreviewMonitorPanel: React.FC = () => {
  const project = useProjectStore((s) => s.project);
  const playheadTime = useProjectStore((s) => s.playheadTime);
  const isPlaying = useProjectStore((s) => s.isPlaying);
  const playbackQuality = useProjectStore((s) => s.playbackQuality);
  const renderMode = useProjectStore((s) => s.renderMode);
  const autoRenderIntervalSec = useProjectStore((s) => s.autoRenderIntervalSec);
  const selectedClipId = useProjectStore((s) => s.selectedClipId);

  const setPlayheadTime = useProjectStore((s) => s.setPlayheadTime);
  const setIsPlaying = useProjectStore((s) => s.setIsPlaying);
  const setPlaybackQuality = useProjectStore((s) => s.setPlaybackQuality);
  const setRenderMode = useProjectStore((s) => s.setRenderMode);
  const setAutoRenderIntervalSec = useProjectStore(
    (s) => s.setAutoRenderIntervalSec
  );
  const updateAllScenes = useProjectStore((s) => s.updateAllScenes);
  const selectClip = useProjectStore((s) => s.selectClip);
  const pushHistory = useProjectStore((s) => s.pushHistory);
  const updateClipTransform = useProjectStore((s) => s.updateClipTransform);
  const updateClipTextOverlay = useProjectStore((s) => s.updateClipTextOverlay);
  const updateManimConfig = useProjectStore((s) => s.updateManimConfig);
  const addManimClipFromPreset = useProjectStore((s) => s.addManimClipFromPreset);

  const stageRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const audioRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const textElRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [activeGuides, setActiveGuides] = useState<SnapGuide[]>([]);
  const [editingTextClipId, setEditingTextClipId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      setStageSize({ width: el.clientWidth, height: el.clientHeight });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isFullscreen, project.settings.width, project.settings.height]);

  const displayScale =
    stageSize.width > 0 && project.settings.width > 0
      ? stageSize.width / project.settings.width
      : 1;

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);
  const [measuredTextBounds, setMeasuredTextBounds] = useState<
    Record<string, ContentBounds>
  >({});

  // Playback loop
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      const state = useProjectStore.getState();
      const next = state.playheadTime + dt;
      if (next >= state.project.settings.duration) {
        state.setPlayheadTime(0);
        state.setIsPlaying(false);
        return;
      }
      state.setPlayheadTime(next);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  // Visible clips ordered bottom-to-top
  const activeVisualClips = useMemo(() => {
    const result: TimelineClip[] = [];
    const orderedTracks = [...project.trackOrder].reverse();
    for (const tid of orderedTracks) {
      const track = project.tracks[tid];
      if (!track || track.hidden || track.kind === 'audio') continue;
      for (const cid of track.clipIds) {
        const clip = project.clips[cid];
        if (!clip || clip.disabled) continue;
        if (
          playheadTime >= clip.startTime &&
          playheadTime < clip.startTime + clip.duration
        ) {
          result.push(clip);
        }
      }
    }
    return result;
  }, [project, playheadTime]);

  const activeAudioClips = useMemo(() => {
    const result: Array<{ clip: TimelineClip; trackMuted: boolean }> = [];
    for (const tid of project.trackOrder) {
      const track = project.tracks[tid];
      if (!track) continue;
      for (const cid of track.clipIds) {
        const clip = project.clips[cid];
        if (!clip || clip.disabled) continue;
        if (
          (clip.kind === 'audio' || clip.kind === 'video') &&
          playheadTime >= clip.startTime &&
          playheadTime < clip.startTime + clip.duration
        ) {
          result.push({ clip, trackMuted: track.muted });
        }
      }
    }
    return result;
  }, [project, playheadTime]);

  const syncMediaElement = (
    el: HTMLMediaElement,
    clip: TimelineClip,
    currentPlayhead: number,
    playing: boolean,
    isAudioOnly = false
  ) => {
    const localTime = Math.max(0, currentPlayhead - clip.startTime);
    const speed = Math.max(0.25, Math.min(4, clip.speed || 1));
    let targetTime = Math.max(0, clip.sourceIn + localTime * speed);
    if (Number.isFinite(el.duration) && el.duration > 0) {
      targetTime = Math.min(targetTime, Math.max(0, el.duration - 0.03));
    }

    if (Math.abs(el.playbackRate - speed) > 0.01) {
      el.playbackRate = speed;
    }

    const driftThreshold = playing ? 0.25 : 0.03;
    if (el.readyState >= 1 && !el.seeking && Math.abs(el.currentTime - targetTime) > driftThreshold) {
      el.currentTime = targetTime;
    }

    if (clip.kind === 'video' || isAudioOnly) {
      const track = project.tracks[clip.trackId];
      const muted = Boolean(track?.muted || clip.audio.muted);
      el.muted = muted;
      if (!muted) {
        el.volume = Math.min(1, evaluateClipVolumeAtTime(clip, localTime));
      }
    }

    if (playing && el.paused && el.readyState >= 2) {
      el.play().catch(() => {});
    } else if (!playing && !el.paused) {
      el.pause();
    }
  };

  // Sync video & Manim <video> elements
  useEffect(() => {
    for (const clip of activeVisualClips) {
      if (clip.kind !== 'video' && clip.kind !== 'manim') continue;
      const el = videoRefs.current[clip.id];
      if (!el) continue;
      syncMediaElement(el, clip, playheadTime, isPlaying, false);
    }
  }, [activeVisualClips, playheadTime, isPlaying, project.tracks]);

  // Sync standalone <audio> elements
  useEffect(() => {
    for (const { clip } of activeAudioClips) {
      if (clip.kind !== 'audio') continue;
      const el = audioRefs.current[clip.id];
      if (!el) continue;
      syncMediaElement(el, clip, playheadTime, isPlaying, true);
    }
  }, [activeAudioClips, playheadTime, isPlaying, project.tracks]);

  const startCanvasDrag = (e: React.MouseEvent, clip: TimelineClip) => {
    e.stopPropagation();
    selectClip(clip.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const initX = clip.transform.x;
    const initY = clip.transform.y;
    let pushed = false;

    const stageW = stageRef.current?.clientWidth || 400;
    const stageH = stageRef.current?.clientHeight || 400;
    const scaleNow = stageW / (project.settings.width || 1080);

    const bounds =
      clip.kind === 'text' && measuredTextBounds[clip.id]
        ? measuredTextBounds[clip.id]
        : getClipTightBounds(clip);
    const contentOffsetDomX =
      (bounds.x + bounds.width / 2 - 0.5) * stageW * clip.transform.scaleX;
    const contentOffsetDomY =
      (bounds.y + bounds.height / 2 - 0.5) * stageH * clip.transform.scaleY;

    // Collect magnetic snap targets in stage-center DOM coordinates
    const xTargets: Array<{ val: number; color: 'teal' | 'magenta' }> = [
      { val: 0, color: 'teal' },
      { val: -stageW / 6, color: 'magenta' },
      { val: stageW / 6, color: 'magenta' },
      { val: -stageW / 2, color: 'magenta' },
      { val: stageW / 2, color: 'magenta' },
    ];
    const yTargets: Array<{ val: number; color: 'teal' | 'magenta' }> = [
      { val: 0, color: 'teal' },
      { val: -stageH / 6, color: 'magenta' },
      { val: stageH / 6, color: 'magenta' },
      { val: -stageH / 2, color: 'magenta' },
      { val: stageH / 2, color: 'magenta' },
    ];

    for (const other of activeVisualClips) {
      if (other.id === clip.id) continue;
      const ob =
        other.kind === 'text' && measuredTextBounds[other.id]
          ? measuredTextBounds[other.id]
          : getClipTightBounds(other);
      const oDomX =
        other.transform.x * scaleNow +
        (ob.x + ob.width / 2 - 0.5) * stageW * other.transform.scaleX;
      const oDomY =
        other.transform.y * scaleNow +
        (ob.y + ob.height / 2 - 0.5) * stageH * other.transform.scaleY;
      xTargets.push({ val: oDomX, color: 'magenta' });
      yTargets.push({ val: oDomY, color: 'magenta' });
    }

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!pushed && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
        pushHistory();
        pushed = true;
      }
      if (!pushed) return;

      let candidateProjX = initX + dx / scaleNow;
      let candidateProjY = initY + dy / scaleNow;
      let visualDomX = candidateProjX * scaleNow + contentOffsetDomX;
      let visualDomY = candidateProjY * scaleNow + contentOffsetDomY;
      const guides: SnapGuide[] = [];

      if (!ev.altKey) {
        for (const xt of xTargets) {
          if (Math.abs(visualDomX - xt.val) <= SNAP_THRESHOLD_PX) {
            visualDomX = xt.val;
            candidateProjX = (visualDomX - contentOffsetDomX) / scaleNow;
            guides.push({ axis: 'x', offsetPx: xt.val, color: xt.color });
            break;
          }
        }
        for (const yt of yTargets) {
          if (Math.abs(visualDomY - yt.val) <= SNAP_THRESHOLD_PX) {
            visualDomY = yt.val;
            candidateProjY = (visualDomY - contentOffsetDomY) / scaleNow;
            guides.push({ axis: 'y', offsetPx: yt.val, color: yt.color });
            break;
          }
        }
      }

      setActiveGuides(guides);
      updateClipTransform(
        clip.id,
        { x: Math.round(candidateProjX), y: Math.round(candidateProjY) },
        false
      );
    };

    const onUp = () => {
      setActiveGuides([]);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startHandleResize = (
    e: React.MouseEvent,
    clip: TimelineClip,
    dirX: -1 | 0 | 1,
    dirY: -1 | 0 | 1
  ) => {
    e.stopPropagation();
    selectClip(clip.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const initSX = clip.transform.scaleX;
    const initSY = clip.transform.scaleY;
    let pushed = false;

    const onMove = (ev: MouseEvent) => {
      const dx = (ev.clientX - startX) * (dirX || 1);
      const dy = (ev.clientY - startY) * (dirY || 1);
      if (!pushed && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
        pushHistory();
        pushed = true;
      }
      if (!pushed) return;

      if (dirX !== 0 && dirY !== 0) {
        const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
        const factor = Math.max(0.1, 1 + delta / 140);
        updateClipTransform(
          clip.id,
          {
            scaleX: Math.round(initSX * factor * 100) / 100,
            scaleY: Math.round(initSY * factor * 100) / 100,
          },
          false
        );
      } else if (dirX !== 0) {
        const factorX = Math.max(0.1, 1 + dx / 140);
        updateClipTransform(
          clip.id,
          { scaleX: Math.round(initSX * factorX * 100) / 100 },
          false
        );
      } else if (dirY !== 0) {
        const factorY = Math.max(0.1, 1 + dy / 140);
        updateClipTransform(
          clip.id,
          { scaleY: Math.round(initSY * factorY * 100) / 100 },
          false
        );
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startCanvasRotate = (e: React.MouseEvent, clip: TimelineClip) => {
    e.stopPropagation();
    selectClip(clip.id);
    const stageRect = stageRef.current?.getBoundingClientRect();
    if (!stageRect) return;
    const cx =
      stageRect.left + stageRect.width / 2 + clip.transform.x * displayScale;
    const cy =
      stageRect.top + stageRect.height / 2 + clip.transform.y * displayScale;
    let pushed = false;

    const onMove = (ev: MouseEvent) => {
      if (!pushed) {
        pushHistory();
        pushed = true;
      }
      const angleRad = Math.atan2(ev.clientY - cy, ev.clientX - cx);
      let deg = Math.round((angleRad * 180) / Math.PI + 90);
      if (!ev.altKey) {
        for (const snapDeg of [0, 90, -90, 180, -180, 45, -45]) {
          if (Math.abs(deg - snapDeg) <= 5) {
            deg = snapDeg;
            break;
          }
        }
      }
      updateClipTransform(clip.id, { rotation: deg }, false);
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const activeTransitions = useMemo(() => {
    const all = Object.values(project.transitions ?? {});
    return all.filter(
      (tr) =>
        playheadTime >= tr.startTime &&
        playheadTime <= tr.startTime + tr.duration
    );
  }, [project.transitions, playheadTime]);

  const frameStep = 1 / (project.settings.fps || 30);
  const hasAnyClips = Object.keys(project.clips).length > 0;
  const aspectRatio = project.settings.width / project.settings.height;

  // Measure rendered text elements so the tight selection box fits text dynamically
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const sw = stage.clientWidth || 1;
    const sh = stage.clientHeight || 1;
    const next: Record<string, ContentBounds> = {};
    for (const clip of activeVisualClips) {
      if (clip.kind !== 'text') continue;
      const el = textElRefs.current[clip.id];
      if (!el) continue;
      const w = Math.min(1, Math.max(0.08, (el.offsetWidth + 16) / sw));
      const h = Math.min(1, Math.max(0.06, (el.offsetHeight + 12) / sh));
      next[clip.id] = {
        x: Math.max(0, 0.5 - w / 2),
        y: Math.max(0, 0.5 - h / 2),
        width: w,
        height: h,
      };
    }
    setMeasuredTextBounds(next);
  }, [activeVisualClips, project.settings.width, project.settings.height]);

  return (
    <section
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-black flex flex-col select-none'
          : 'h-full bg-zinc-950 flex flex-col min-w-0 select-none'
      }
    >
      <div className="h-8 px-3 border-b border-zinc-800/80 flex items-center justify-between text-xs text-zinc-400 shrink-0 gap-2">
        <span className="truncate">
          Preview ({project.settings.width}×{project.settings.height} @{' '}
          {project.settings.fps}fps)
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Auto | Manual Render Mode */}
          <div className="flex items-center gap-0.5 bg-zinc-900 p-0.5 rounded border border-zinc-800">
            <button
              onClick={() => setRenderMode('auto')}
              className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                renderMode === 'auto'
                  ? 'bg-teal-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Auto
            </button>
            <button
              onClick={() => setRenderMode('manual')}
              className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                renderMode === 'manual'
                  ? 'bg-amber-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Manual
            </button>
          </div>

          {renderMode === 'auto' ? (
            <label
              className="flex items-center gap-1 text-[11px] text-zinc-400 bg-zinc-900 px-1.5 py-0.5 rounded border border-zinc-800"
              title="Auto-render interval (seconds)"
            >
              <input
                type="number"
                min={0.5}
                max={10}
                step={0.5}
                value={autoRenderIntervalSec}
                onChange={(e) =>
                  setAutoRenderIntervalSec(Number(e.target.value) || 2)
                }
                className="w-10 bg-zinc-950 border border-zinc-700 rounded px-1 text-[11px] text-zinc-200 text-center"
              />
              <span>s</span>
            </label>
          ) : (
            <button
              onClick={() => updateAllScenes()}
              title="Render all pending Manim scenes"
              className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-[11px] font-medium flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              Update All Scene
            </button>
          )}

          {/* Draft | Full */}
          <div className="flex items-center gap-0.5 bg-zinc-900 p-0.5 rounded border border-zinc-800">
            <button
              onClick={() => setPlaybackQuality('draft')}
              className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                playbackQuality === 'draft'
                  ? 'bg-zinc-700 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Draft
            </button>
            <button
              onClick={() => setPlaybackQuality('full')}
              className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                playbackQuality === 'full'
                  ? 'bg-teal-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Full
            </button>
          </div>

          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Full Screen Preview'}
            className="p-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Hidden Audio Elements */}
      {activeAudioClips.map(({ clip }) => {
        if (clip.kind !== 'audio' || !clip.assetId || !window.manimora) return null;
        const asset = project.assets[clip.assetId];
        if (!asset) return null;
        return (
          <audio
            key={clip.id}
            ref={(el) => {
              audioRefs.current[clip.id] = el;
            }}
            src={window.manimora.toMediaUrl(asset.filePath)}
            preload="auto"
            onLoadedMetadata={(e) => {
              const st = useProjectStore.getState();
              syncMediaElement(e.currentTarget, clip, st.playheadTime, st.isPlaying, true);
            }}
            onCanPlay={(e) => {
              const st = useProjectStore.getState();
              if (st.isPlaying && e.currentTarget.paused) {
                e.currentTarget.play().catch(() => {});
              }
            }}
          />
        );
      })}

      {/* Stage */}
      <div className="flex-1 flex items-center justify-center p-4 overflow-hidden bg-zinc-950 relative">
        {!hasAnyClips ? (
          <div className="max-w-lg w-full p-5 rounded-2xl bg-zinc-900/90 border border-zinc-800 text-center space-y-4">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-zinc-100">
                Create a Math Animation in 1 Click
              </h2>
              <p className="text-xs text-zinc-400">
                Pick a template below to instantly generate &amp; preview your animation — no coding required.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-left">
              {MANIM_PRESETS.slice(0, 4).map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    const id = addManimClipFromPreset(p.id);
                    triggerManimRenderNow(id, 'draft');
                  }}
                  className={`p-3 rounded-xl ${p.accentGradient} border transition-colors`}
                >
                  <div className="text-xs font-semibold text-zinc-100">
                    {p.title}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5 line-clamp-2">
                    {p.subtitle}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div
            ref={stageRef}
            style={{
              aspectRatio: `${aspectRatio}`,
              maxHeight: '100%',
              maxWidth: '100%',
            }}
            className="relative h-full bg-black border border-zinc-800 rounded shadow-2xl overflow-hidden flex items-center justify-center"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) selectClip(null);
            }}
          >
            {activeVisualClips.length === 0 ? (
              <div className="text-xs text-zinc-600 pointer-events-none">
                No active clip at playhead
              </div>
            ) : (
              activeVisualClips.map((clip) => {
                const asset = clip.assetId
                  ? project.assets[clip.assetId]
                  : undefined;
                const isSelected = clip.id === selectedClipId;
                const localTime = Math.max(0, playheadTime - clip.startTime);
                const t = evaluateClipTransformAtTime(clip, localTime);

                let trOpacity = 1;
                let trScale = 1;
                let trTx = 0;
                let trTy = 0;
                let trBlur = 0;

                for (const tr of activeTransitions) {
                  if (tr.leftClipId !== clip.id && tr.rightClipId !== clip.id) {
                    continue;
                  }
                  const p = Math.min(
                    1,
                    Math.max(
                      0,
                      (playheadTime - tr.startTime) /
                        Math.max(0.05, tr.duration)
                    )
                  );
                  const isIncoming = tr.rightClipId === clip.id;

                  if (tr.kind === 'fade' || tr.kind === 'dissolve') {
                    trOpacity *= isIncoming ? p : 1 - p;
                  } else if (tr.kind === 'blur_dissolve') {
                    trOpacity *= isIncoming ? p : 1 - p;
                    trBlur = Math.sin(p * Math.PI) * 10;
                  } else if (tr.kind === 'zoom_in') {
                    trOpacity *= isIncoming ? p : 1 - p;
                    trScale *= isIncoming ? 0.75 + 0.25 * p : 1 + 0.35 * p;
                  } else if (tr.kind === 'zoom_out') {
                    trOpacity *= isIncoming ? p : 1 - p;
                    trScale *= isIncoming ? 1.3 - 0.3 * p : 1 - 0.25 * p;
                  } else if (tr.kind === 'slide_left') {
                    trTx += isIncoming ? (1 - p) * 260 : -p * 260;
                  } else if (tr.kind === 'slide_right') {
                    trTx += isIncoming ? -(1 - p) * 260 : p * 260;
                  } else if (tr.kind === 'slide_up') {
                    trTy += isIncoming ? (1 - p) * 260 : -p * 260;
                  } else if (tr.kind === 'slide_down') {
                    trTy += isIncoming ? -(1 - p) * 260 : p * 260;
                  }
                }

                const transformStyle: React.CSSProperties = {
                  transform: `translate(${t.x * displayScale + trTx}px, ${t.y * displayScale + trTy}px) scale(${t.scaleX * trScale}, ${t.scaleY * trScale}) rotate(${t.rotation}deg)`,
                  transformOrigin: 'center center',
                  opacity: t.opacity * trOpacity,
                  filter:
                    trBlur > 0.2 ? `blur(${trBlur.toFixed(1)}px)` : undefined,
                };

                const bounds =
                  clip.kind === 'text' && measuredTextBounds[clip.id]
                    ? measuredTextBounds[clip.id]
                    : getClipTightBounds(clip);

                return (
                  <div
                    key={clip.id}
                    style={transformStyle}
                    className="absolute inset-0 flex items-center justify-center pointer-events-none"
                  >
                    {clip.kind === 'video' && asset && window.manimora ? (
                      <video
                        ref={(el) => {
                          videoRefs.current[clip.id] = el;
                        }}
                        src={window.manimora.toMediaUrl(asset.filePath)}
                        className="max-w-full max-h-full object-contain pointer-events-none"
                        preload="auto"
                        playsInline
                        onLoadedMetadata={(e) => {
                          const st = useProjectStore.getState();
                          syncMediaElement(e.currentTarget, clip, st.playheadTime, st.isPlaying, false);
                        }}
                        onCanPlay={(e) => {
                          const st = useProjectStore.getState();
                          if (st.isPlaying && e.currentTarget.paused) {
                            e.currentTarget.play().catch(() => {});
                          }
                        }}
                      />
                    ) : clip.kind === 'image' && asset && window.manimora ? (
                      <img
                        src={window.manimora.toMediaUrl(asset.filePath)}
                        alt={clip.name}
                        className="max-w-full max-h-full object-contain pointer-events-none"
                      />
                    ) : clip.kind === 'manim' ? (
                      clip.manim?.outputPath && window.manimora ? (
                        <video
                          key={clip.manim.outputPath}
                          ref={(el) => {
                            videoRefs.current[clip.id] = el;
                          }}
                          src={window.manimora.toMediaUrl(clip.manim.outputPath)}
                          className="w-full h-full object-contain pointer-events-none"
                          preload="auto"
                          playsInline
                          muted
                          onLoadedMetadata={(e) => {
                            const st = useProjectStore.getState();
                            syncMediaElement(e.currentTarget, clip, st.playheadTime, st.isPlaying, false);
                          }}
                          onCanPlay={(e) => {
                            const st = useProjectStore.getState();
                            if (st.isPlaying && e.currentTarget.paused) {
                              e.currentTarget.play().catch(() => {});
                            }
                          }}
                        />
                      ) : (
                        <div className="px-4 py-2.5 rounded-xl bg-teal-500/15 border border-teal-400/50 backdrop-blur-sm flex items-center gap-2 text-teal-200 pointer-events-none">
                          {clip.manim?.renderStatus === 'rendering' ? (
                            <Loader2 className="w-4 h-4 animate-spin text-teal-300" />
                          ) : (
                            <Sparkles className="w-4 h-4 text-teal-300" />
                          )}
                          <span className="text-xs font-medium">
                            {clip.manim?.renderStatus === 'rendering'
                              ? 'Rendering Manim...'
                              : clip.manim?.renderStatus === 'error'
                                ? 'Manim Error (see Inspector)'
                                : clip.name}
                          </span>
                        </div>
                      )
                    ) : clip.kind === 'text' ? (() => {
                      const tx = clip.textOverlay;
                      const hex = tx?.bgColor || '#000000';
                      const r = parseInt(hex.slice(1, 3), 16) || 0;
                      const g = parseInt(hex.slice(3, 5), 16) || 0;
                      const b = parseInt(hex.slice(5, 7), 16) || 0;
                      const bgRgba = tx?.bgEnabled
                        ? `rgba(${r}, ${g}, ${b}, ${tx.bgOpacity ?? 0.65})`
                        : 'transparent';

                      return editingTextClipId === clip.id ? (
                        <textarea
                          autoFocus
                          value={tx?.text ?? clip.name}
                          onChange={(e) =>
                            updateClipTextOverlay(clip.id, { text: e.target.value })
                          }
                          onBlur={() => setEditingTextClipId(null)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
                              e.preventDefault();
                              setEditingTextClipId(null);
                            }
                          }}
                          style={{
                            fontSize: `${Math.max(14, (tx?.fontSize ?? 56) * 0.45)}px`,
                            color: tx?.color ?? '#ffffff',
                            fontFamily: tx?.fontFamily ?? 'sans-serif',
                            fontWeight: tx?.fontWeight ?? 'bold',
                            textAlign: tx?.textAlign ?? 'center',
                            backgroundColor: bgRgba,
                          }}
                          className="pointer-events-auto bg-zinc-950/70 border border-cyan-400 rounded px-3 py-1.5 outline-none resize-none min-w-[140px]"
                        />
                      ) : (
                        <div
                          ref={(el) => {
                            textElRefs.current[clip.id] = el;
                          }}
                          style={{
                            fontSize: `${Math.max(14, (tx?.fontSize ?? 56) * 0.45)}px`,
                            color: tx?.color ?? '#ffffff',
                            fontFamily: tx?.fontFamily ?? 'sans-serif',
                            fontWeight: tx?.fontWeight ?? 'bold',
                            textAlign: tx?.textAlign ?? 'center',
                            backgroundColor: bgRgba,
                            textShadow:
                              tx?.outlineEnabled ?? true
                                ? '0 2px 6px rgba(0,0,0,0.85), 0 0 2px rgba(0,0,0,0.9)'
                                : undefined,
                            whiteSpace: 'pre-wrap',
                          }}
                          className="px-3 py-1.5 rounded-lg pointer-events-none leading-tight max-w-[90%]"
                        >
                          {tx?.text ?? clip.name}
                        </div>
                      );
                    })() : null}

                    {/* Tight Content-Fitted Hitbox & Filmora Dashed Selection Box */}
                    {editingTextClipId !== clip.id && (
                    <div
                      onMouseDown={(e) => startCanvasDrag(e, clip)}
                      onDoubleClick={(e) => {
                        if (clip.kind === 'text') {
                          e.stopPropagation();
                          setEditingTextClipId(clip.id);
                        }
                      }}
                      style={{
                        left: `${bounds.x * 100}%`,
                        top: `${bounds.y * 100}%`,
                        width: `${bounds.width * 100}%`,
                        height: `${bounds.height * 100}%`,
                      }}
                      className={`absolute pointer-events-auto cursor-move ${
                        isSelected
                          ? 'border border-dashed border-cyan-400 shadow-[0_0_0_1px_rgba(0,0,0,0.5)]'
                          : ''
                      }`}
                    >
                      {isSelected && (
                        <>
                          {/* Top Rotation Handle */}
                          <div
                            onMouseDown={(e) => startCanvasRotate(e, clip)}
                            title="Drag to rotate (Hold Alt for freehand)"
                            className="absolute -top-6 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-cyan-400 border-2 border-zinc-950 flex items-center justify-center cursor-grab shadow"
                          >
                            <RotateCw className="w-2.5 h-2.5 text-zinc-950" />
                          </div>
                          <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-px h-2 bg-cyan-400 pointer-events-none" />

                          {/* 8 Resize Handles */}
                          <div
                            onMouseDown={(e) => startHandleResize(e, clip, -1, -1)}
                            className="absolute -top-1.5 -left-1.5 w-2.5 h-2.5 bg-cyan-400 border border-zinc-950 rounded-xs cursor-nwse-resize"
                          />
                          <div
                            onMouseDown={(e) => startHandleResize(e, clip, 0, -1)}
                            className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 bg-cyan-400 border border-zinc-950 rounded-xs cursor-ns-resize"
                          />
                          <div
                            onMouseDown={(e) => startHandleResize(e, clip, 1, -1)}
                            className="absolute -top-1.5 -right-1.5 w-2.5 h-2.5 bg-cyan-400 border border-zinc-950 rounded-xs cursor-nesw-resize"
                          />
                          <div
                            onMouseDown={(e) => startHandleResize(e, clip, 1, 0)}
                            className="absolute top-1/2 -right-1.5 -translate-y-1/2 w-2.5 h-2.5 bg-cyan-400 border border-zinc-950 rounded-xs cursor-ew-resize"
                          />
                          <div
                            onMouseDown={(e) => startHandleResize(e, clip, 1, 1)}
                            className="absolute -bottom-1.5 -right-1.5 w-2.5 h-2.5 bg-cyan-400 border border-zinc-950 rounded-xs cursor-nwse-resize"
                          />
                          <div
                            onMouseDown={(e) => startHandleResize(e, clip, 0, 1)}
                            className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 bg-cyan-400 border border-zinc-950 rounded-xs cursor-ns-resize"
                          />
                          <div
                            onMouseDown={(e) => startHandleResize(e, clip, -1, 1)}
                            className="absolute -bottom-1.5 -left-1.5 w-2.5 h-2.5 bg-cyan-400 border border-zinc-950 rounded-xs cursor-nesw-resize"
                          />
                          <div
                            onMouseDown={(e) => startHandleResize(e, clip, -1, 0)}
                            className="absolute top-1/2 -left-1.5 -translate-y-1/2 w-2.5 h-2.5 bg-cyan-400 border border-zinc-950 rounded-xs cursor-ew-resize"
                          />
                        </>
                      )}
                    </div>
                    )}
                  </div>
                );
              })
            )}

            {/* Magnetic Alignment Snap Guides */}
            {activeGuides.map((g, idx) =>
              g.axis === 'x' ? (
                <div
                  key={`gx_${idx}`}
                  style={{ left: `calc(50% + ${g.offsetPx}px)` }}
                  className={`absolute top-0 bottom-0 w-px pointer-events-none z-50 ${
                    g.color === 'teal' ? 'bg-cyan-400' : 'bg-fuchsia-400'
                  }`}
                />
              ) : (
                <div
                  key={`gy_${idx}`}
                  style={{ top: `calc(50% + ${g.offsetPx}px)` }}
                  className={`absolute left-0 right-0 h-px pointer-events-none z-50 ${
                    g.color === 'teal' ? 'bg-cyan-400' : 'bg-fuchsia-400'
                  }`}
                />
              )
            )}

            {/* Active Flash or Rendered Manim Morph Transition Overlays */}
            {activeTransitions.map((tr) => {
              const p = Math.min(
                1,
                Math.max(
                  0,
                  (playheadTime - tr.startTime) / Math.max(0.05, tr.duration)
                )
              );
              if (tr.kind === 'flash') {
                const flashAlpha = Math.sin(p * Math.PI) * 0.9;
                return (
                  <div
                    key={tr.id}
                    style={{ opacity: flashAlpha }}
                    className="absolute inset-0 bg-white pointer-events-none z-40"
                  />
                );
              }
              if (tr.renderedMorphPath && window.manimora) {
                return (
                  <video
                    key={tr.id}
                    src={window.manimora.toMediaUrl(tr.renderedMorphPath)}
                    className="absolute inset-0 w-full h-full object-contain pointer-events-none z-40"
                    autoPlay
                    muted
                    playsInline
                  />
                );
              }
              return null;
            })}

            {/* Direct Preview Quick-Edit Bar for selected Dynamic Variable Manim clip */}
            {(() => {
              const selDyn = activeVisualClips.find(
                (c) =>
                  c.id === selectedClipId &&
                  c.kind === 'manim' &&
                  c.manim?.presetId === 'dynamic_variable'
              );
              if (!selDyn || !selDyn.manim) return null;
              const p = selDyn.manim.params ?? {};
              const curMode = String(p.displayMode || 'formula_values');
              const curLayout = String(p.resultLayout || 'right');
              const patchDyn = (patch: Record<string, string>) => {
                const nextParams = { ...p, ...patch };
                const nextCode = generateCodeFromPreset('dynamic_variable', nextParams);
                updateManimConfig(selDyn.id, { params: nextParams, code: nextCode }, false);
                scheduleManimAutoRender(selDyn.id, 300);
              };
              return (
                <div
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-2 left-2 right-2 z-50 flex flex-wrap items-center gap-1.5 px-2 py-1.5 rounded-lg bg-zinc-950/90 border border-zinc-700/80 backdrop-blur-md shadow-lg text-[11px]"
                >
                  <span className="text-[10px] font-medium text-teal-300 shrink-0">
                    Formula:
                  </span>
                  <input
                    type="text"
                    value={String(p.headerLatex ?? '')}
                    placeholder="e.g. y = (1 + 1/n)^n"
                    onChange={(e) => patchDyn({ headerLatex: e.target.value })}
                    className="flex-1 min-w-[110px] bg-zinc-900 border border-zinc-700 focus:border-teal-400 outline-none rounded px-1.5 py-0.5 text-[11px] font-mono text-zinc-100"
                  />
                  <select
                    value={curMode}
                    onChange={(e) => patchDyn({ displayMode: e.target.value })}
                    className="bg-zinc-900 border border-zinc-700 rounded px-1.5 py-0.5 text-[10px] text-zinc-200 outline-none"
                    title="Display Mode"
                  >
                    <option value="formula_values">Formula + Values</option>
                    <option value="live_sub">Live Sub</option>
                    <option value="inline_number">Direct Number</option>
                    <option value="counter_only">Counter Only</option>
                  </select>
                  {curMode === 'inline_number' && (
                    <button
                      type="button"
                      onClick={() =>
                        patchDyn({ resultLayout: curLayout === 'down' ? 'right' : 'down' })
                      }
                      title="Toggle Result Position (Beside vs Below)"
                      className="px-2 py-0.5 rounded bg-teal-500/20 hover:bg-teal-500/30 border border-teal-500/50 text-teal-200 text-[10px] font-medium shrink-0"
                    >
                      {curLayout === 'down' ? 'Below ↓' : 'Side →'}
                    </button>
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* Transport Controls */}
      <div className="h-11 px-4 border-t border-zinc-800/80 bg-zinc-900/60 flex items-center justify-between shrink-0">
        <span className="font-mono text-xs text-teal-400 w-28">
          {formatTimecode(playheadTime, project.settings.fps)}
        </span>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setIsPlaying(false);
              setPlayheadTime(0);
            }}
            title="Jump to Start"
            className="p-1.5 rounded hover:bg-zinc-800 text-zinc-300"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            onClick={() => setPlayheadTime(playheadTime - frameStep)}
            title="Step Back 1 Frame"
            className="p-1.5 rounded hover:bg-zinc-800 text-zinc-300"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            title="Play / Pause (Space)"
            className="w-8 h-8 rounded-full bg-teal-500 hover:bg-teal-400 text-zinc-950 flex items-center justify-center transition-colors shadow"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>
          <button
            onClick={() => setPlayheadTime(playheadTime + frameStep)}
            title="Step Forward 1 Frame"
            className="p-1.5 rounded hover:bg-zinc-800 text-zinc-300"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <span className="font-mono text-xs text-zinc-500 w-28 text-right">
          {formatTimecode(project.settings.duration, project.settings.fps)}
        </span>
      </div>

      {isFullscreen && (
        <div className="px-4 py-2 bg-zinc-900 border-t border-zinc-800 flex items-center gap-3 shrink-0">
          <input
            type="range"
            min={0}
            max={project.settings.duration}
            step={0.02}
            value={playheadTime}
            onChange={(e) => setPlayheadTime(Number(e.target.value))}
            className="flex-1 accent-teal-500"
          />
          <button
            onClick={() => setIsFullscreen(false)}
            className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200"
          >
            Exit Fullscreen (Esc)
          </button>
        </div>
      )}
    </section>
  );
};
