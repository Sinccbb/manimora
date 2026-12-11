import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Crosshair,
  Loader2,
  Maximize2,
  Minimize2,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  SkipBack,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import type { RecentProjectEntry } from '../../types/ipc';
import type {
  ContentBounds,
  EquationStep,
  ManimParamValue,
  TimelineClip,
  TimelineTransition,
} from '../../types/project';
import { validateProjectData } from '../../utils/projectIO';
import { CANVAS_THEMES, getCanvasThemeDef } from '../../utils/canvasThemes';
import {
  evaluateClipTransformAtTime,
  evaluateClipVolumeAtTime,
} from '../../utils/keyframes';
import {
  generateCodeFromPreset,
  getStepTiming,
  MANIM_PRESETS,
} from '../../utils/manimPresets';
import { scheduleManimAutoRender, triggerManimRenderNow } from '../../utils/manimRenderTrigger';
import { formatTimecode } from '../../utils/time';

interface SnapGuide {
  axis: 'x' | 'y';
  /** Offset in px from stage center */
  offsetPx: number;
  color: 'teal' | 'magenta';
}

const SNAP_THRESHOLD_PX = 10;

function prettifyLatexForInstantPreview(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\\left\s*([([{|])/g, '$1')
    .replace(/\\right\s*([)\]}|])/g, '$1')
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\\pi\b/g, 'π')
    .replace(/\\theta\b/g, 'θ')
    .replace(/\\alpha\b/g, 'α')
    .replace(/\\beta\b/g, 'β')
    .replace(/\\Delta\b/g, 'Δ')
    .replace(/\\infty\b/g, '∞')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\neq\b/g, '≠')
    .replace(/\\leq\b/g, '≤')
    .replace(/\\geq\b/g, '≥')
    .replace(/\\pm\b/g, '±')
    .replace(/\\cdot\b/g, '·')
    .replace(/\\times\b/g, '×')
    .replace(/\\Rightarrow\b/g, '⇒')
    .replace(/\\quad\b/g, '  ')
    .replace(/\^2\b/g, '²')
    .replace(/\^3\b/g, '³')
    .replace(/\*\*2\b/g, '²')
    .replace(/\*\*3\b/g, '³')
    .replace(/\*\*/g, '^')
    .replace(/[{}]/g, '')
    .trim();
}

function getInstantManimPreviewText(clip: TimelineClip): {
  title?: string;
  formula: string;
} {
  const m = clip.manim;
  if (!m) return { formula: clip.name };
  const p = m.params ?? {};
  const pid = m.presetId;

  if (pid === 'formula_callout') {
    return {
      title: String(p.title ?? '').trim() || undefined,
      formula: prettifyLatexForInstantPreview(String(p.formula || 'a^2 + b^2 = c^2')),
    };
  }
  if (pid === 'equation_morph') {
    const steps = Array.isArray(p.steps) ? (p.steps as EquationStep[]) : [];
    const first = steps[0]?.latex || String(p.step1 || 'x^2 + 2x = 8');
    return {
      title: steps.length > 1 ? `${steps.length} Equation Steps` : undefined,
      formula: prettifyLatexForInstantPreview(first),
    };
  }
  if (pid === 'dynamic_variable') {
    return {
      formula: prettifyLatexForInstantPreview(
        String(p.headerLatex || p.expression || '(1 + 1/n)^n')
      ),
    };
  }
  if (pid === 'function_plot') {
    return {
      title: 'Curve Plot',
      formula: prettifyLatexForInstantPreview(String(p.label || p.expression || 'y = x^2')),
    };
  }
  if (pid === 'geometry_scene') {
    return {
      title: String(p.title ?? '').trim() || 'Geometry',
      formula: prettifyLatexForInstantPreview(String(p.bottomFormula || 'a^2 + b^2 = c^2')),
    };
  }
  if (pid === 'shape_object') {
    const sk = String(p.shapeKind || 'circle');
    return {
      title: `Shape: ${sk.charAt(0).toUpperCase() + sk.slice(1)}`,
      formula: String(p.label || sk.toUpperCase()),
    };
  }
  if (pid === 'bar_chart') {
    return {
      title: String(p.title || 'Chart'),
      formula: String(p.values || '20, 45, 35, 70'),
    };
  }
  return { formula: clip.name };
}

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
  const previewRenderQuality = useProjectStore((s) => s.previewRenderQuality);
  const renderMode = useProjectStore((s) => s.renderMode);
  const autoRenderIntervalSec = useProjectStore((s) => s.autoRenderIntervalSec);
  const selectedClipId = useProjectStore((s) => s.selectedClipId);

  const setPlayheadTime = useProjectStore((s) => s.setPlayheadTime);
  const setIsPlaying = useProjectStore((s) => s.setIsPlaying);
  const setPlaybackQuality = useProjectStore((s) => s.setPlaybackQuality);
  const setPreviewRenderQuality = useProjectStore((s) => s.setPreviewRenderQuality);
  const setRenderMode = useProjectStore((s) => s.setRenderMode);
  const setAutoRenderIntervalSec = useProjectStore(
    (s) => s.setAutoRenderIntervalSec
  );
  const updateAllScenes = useProjectStore((s) => s.updateAllScenes);
  const selectClip = useProjectStore((s) => s.selectClip);
  const pushHistory = useProjectStore((s) => s.pushHistory);
  const updateClipTransform = useProjectStore((s) => s.updateClipTransform);
  const centerClipOnCanvas = useProjectStore((s) => s.centerClipOnCanvas);
  const duplicateClip = useProjectStore((s) => s.duplicateClip);
  const updateClipTextOverlay = useProjectStore((s) => s.updateClipTextOverlay);
  const updateManimConfig = useProjectStore((s) => s.updateManimConfig);
  const addManimClipFromPreset = useProjectStore((s) => s.addManimClipFromPreset);
  const loadProject = useProjectStore((s) => s.loadProject);
  const setCanvasTheme = useProjectStore((s) => s.setCanvasTheme);

  const stageRef = useRef<HTMLDivElement>(null);
  const stageOuterRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const morphVideoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const audioRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const textElRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [activeGuides, setActiveGuides] = useState<SnapGuide[]>([]);
  const [editingTextClipId, setEditingTextClipId] = useState<string | null>(null);
  const [editingManimClipId, setEditingManimClipId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [quickEqStepIdx, setQuickEqStepIdx] = useState(0);
  const [recentProjects, setRecentProjects] = useState<RecentProjectEntry[]>([]);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [outerSize, setOuterSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  useEffect(() => {
    window.manimora
      ?.getRecentProjects()
      .then(setRecentProjects)
      .catch(() => {});
  }, [project.settings.name]);

  useEffect(() => {
    const outer = stageOuterRef.current;
    if (!outer) return;
    const updateOuter = () => {
      setOuterSize({ width: outer.clientWidth, height: outer.clientHeight });
    };
    updateOuter();
    const ro = new ResizeObserver(updateOuter);
    ro.observe(outer);
    return () => ro.disconnect();
  }, [isFullscreen]);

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
  }, [isFullscreen, project.settings.width, project.settings.height, outerSize.width, outerSize.height]);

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

  // All visible-track clips ordered bottom-to-top (used to pre-mount <video> so there is zero decode blink)
  const stageVisualClips = useMemo(() => {
    const result: TimelineClip[] = [];
    const orderedTracks = [...project.trackOrder].reverse();
    for (const tid of orderedTracks) {
      const track = project.tracks[tid];
      if (!track || track.hidden || track.kind === 'audio') continue;
      for (const cid of track.clipIds) {
        const clip = project.clips[cid];
        if (!clip || clip.disabled) continue;
        result.push(clip);
      }
    }
    return result;
  }, [project]);

  // Active clips at playhead ordered bottom-to-top
  const activeVisualClips = useMemo(() => {
    return stageVisualClips.filter(
      (clip) =>
        playheadTime >= clip.startTime &&
        playheadTime < clip.startTime + clip.duration
    );
  }, [stageVisualClips, playheadTime]);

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
        let vol = evaluateClipVolumeAtTime(clip, localTime);
        const fadeIn = Math.max(0, clip.audio.fadeIn || 0);
        const fadeOut = Math.max(0, clip.audio.fadeOut || 0);
        if (fadeIn > 0.02 && localTime < fadeIn) {
          vol *= localTime / fadeIn;
        }
        const remaining = clip.duration - localTime;
        if (fadeOut > 0.02 && remaining < fadeOut) {
          vol *= Math.max(0, remaining / fadeOut);
        }
        // Auto-ducking: lower non-voiceover audio when Track A1 / Voiceover is active
        if (project.settings.autoDucking) {
          const isVoiceoverClip =
            clip.trackId === 'track_a1' ||
            clip.name.toLowerCase().includes('voiceover');
          if (!isVoiceoverClip) {
            const voiceActive = Object.values(project.clips).some((vc) => {
              if (vc.id === clip.id || vc.disabled || vc.kind !== 'audio') return false;
              const vTrack = project.tracks[vc.trackId];
              if (vTrack?.muted || vc.audio.muted) return false;
              const isVo =
                vc.trackId === 'track_a1' ||
                vc.name.toLowerCase().includes('voiceover');
              return (
                isVo &&
                currentPlayhead >= vc.startTime &&
                currentPlayhead < vc.startTime + vc.duration
              );
            });
            if (voiceActive) {
              vol *= Math.max(0.05, Math.min(1, project.settings.duckingLevel ?? 0.25));
            }
          }
        }
        el.volume = Math.min(1, Math.max(0, vol));
      }
    }

    if (playing && el.paused && el.readyState >= 2) {
      el.play().catch(() => {});
    } else if (!playing && !el.paused) {
      el.pause();
    }
  };

  // Sync & pre-decode all video & Manim <video> elements (prevents frame-0 decode blink)
  useEffect(() => {
    for (const clip of stageVisualClips) {
      if (clip.kind !== 'video' && clip.kind !== 'manim') continue;
      const el = videoRefs.current[clip.id];
      if (!el) continue;
      const isActive =
        playheadTime >= clip.startTime &&
        playheadTime < clip.startTime + clip.duration;
      if (isActive) {
        syncMediaElement(el, clip, playheadTime, isPlaying, false);
      } else {
        if (!el.paused) el.pause();
        const preloadTarget = Math.max(0, clip.sourceIn);
        if (el.readyState >= 1 && !el.seeking && Math.abs(el.currentTime - preloadTarget) > 0.08) {
          el.currentTime = preloadTarget;
        }
      }
    }
  }, [stageVisualClips, playheadTime, isPlaying, project.tracks]);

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

  const syncTransitionVideo = (
    el: HTMLVideoElement,
    tr: TimelineTransition,
    currentPlayhead: number,
    playing: boolean
  ) => {
    let targetTime = Math.max(0, currentPlayhead - tr.startTime);
    if (Number.isFinite(el.duration) && el.duration > 0) {
      targetTime = Math.min(targetTime, Math.max(0, el.duration - 0.03));
    }
    const driftThreshold = playing ? 0.22 : 0.03;
    if (
      el.readyState >= 1 &&
      !el.seeking &&
      Math.abs(el.currentTime - targetTime) > driftThreshold
    ) {
      el.currentTime = targetTime;
    }
    if (playing && el.paused && el.readyState >= 2) {
      el.play().catch(() => {});
    } else if (!playing && !el.paused) {
      el.pause();
    }
  };

  const allMorphTransitions = useMemo(() => {
    return Object.values(project.transitions ?? {}).filter((tr) =>
      Boolean(tr.renderedMorphPath)
    );
  }, [project.transitions]);

  useEffect(() => {
    for (const tr of allMorphTransitions) {
      const el = morphVideoRefs.current[tr.id];
      if (!el) continue;
      const isActive =
        playheadTime >= tr.startTime &&
        playheadTime <= tr.startTime + tr.duration;
      if (isActive) {
        syncTransitionVideo(el, tr, playheadTime, isPlaying);
      } else {
        if (!el.paused) el.pause();
        if (el.readyState >= 1 && !el.seeking && Math.abs(el.currentTime) > 0.08) {
          el.currentTime = 0;
        }
      }
    }
  }, [allMorphTransitions, playheadTime, isPlaying]);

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
      <div className="min-h-9 px-3 py-1.5 border-b border-zinc-800/80 flex flex-wrap items-center justify-between text-xs text-zinc-400 shrink-0 gap-x-3 gap-y-1.5">
        <span className="truncate font-medium text-zinc-300">
          Preview ({project.settings.width}×{project.settings.height} @{' '}
          {project.settings.fps}fps)
        </span>
        <div className="flex flex-wrap items-center gap-2">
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
          ) : (() => {
            const isAnyRendering =
              Object.values(project.clips).some(
                (c) => c.kind === 'manim' && c.manim?.renderStatus === 'rendering'
              ) ||
              Object.values(project.transitions ?? {}).some(
                (tr) => tr.morphStatus === 'rendering'
              );
            return (
              <button
                onClick={() => updateAllScenes()}
                disabled={isAnyRendering}
                title="Render all pending Manim scenes"
                className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-[11px] font-medium flex items-center gap-1 disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3 h-3 ${isAnyRendering ? 'animate-spin' : ''}`}
                />
                {isAnyRendering ? 'Rendering...' : 'Update All'}
              </button>
            );
          })()}

          {/* Manim Preview Render Quality: -ql (Fast) | -qh (High) */}
          <div
            className="flex items-center gap-0.5 bg-zinc-900 p-0.5 rounded border border-zinc-800"
            title="Manim Preview Render Quality (-ql Fast Low vs -qh High)"
          >
            <button
              onClick={() => {
                setPreviewRenderQuality('draft');
                if (renderMode === 'auto') {
                  updateAllScenes();
                }
              }}
              className={`px-1.5 py-0.5 rounded text-[11px] font-mono transition-colors ${
                previewRenderQuality === 'draft'
                  ? 'bg-sky-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              -ql
            </button>
            <button
              onClick={() => {
                setPreviewRenderQuality('high');
                if (renderMode === 'auto') {
                  updateAllScenes();
                }
              }}
              className={`px-1.5 py-0.5 rounded text-[11px] font-mono transition-colors ${
                previewRenderQuality === 'high'
                  ? 'bg-emerald-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              -qh
            </button>
          </div>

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

          <div className="relative">
            <button
              onClick={() => setShowThemePicker((v) => !v)}
              title="Canvas Background Theme"
              className={`px-2 py-0.5 rounded border text-[11px] flex items-center gap-1 transition-colors ${
                project.settings.canvasTheme && project.settings.canvasTheme !== 'black'
                  ? 'bg-teal-500/20 border-teal-500/50 text-teal-200'
                  : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Palette className="w-3 h-3" />
              BG
            </button>
            {showThemePicker && (
              <div className="absolute right-0 top-7 z-50 w-44 p-1.5 rounded-lg bg-zinc-900 border border-zinc-700 shadow-2xl space-y-1">
                <div className="px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Canvas Background
                </div>
                {CANVAS_THEMES.map((theme) => {
                  const active = (project.settings.canvasTheme ?? 'black') === theme.id;
                  return (
                    <button
                      key={theme.id}
                      onClick={() => {
                        setCanvasTheme(theme.id, theme.backgroundColor);
                        setShowThemePicker(false);
                      }}
                      className={`w-full px-2 py-1.5 rounded text-left text-[11px] flex items-center gap-2 transition-colors ${
                        active
                          ? 'bg-teal-600/30 text-teal-200 border border-teal-500/50'
                          : 'hover:bg-zinc-800 text-zinc-200 border border-transparent'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded border border-zinc-600 shrink-0"
                        style={{ backgroundColor: theme.swatchColor }}
                      />
                      <span className="truncate">{theme.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            onClick={() => setShowSafeZone(!showSafeZone)}
            title="Toggle TikTok / Reels / Shorts UI Safe Zone Guide"
            className={`px-2 py-0.5 rounded border text-[11px] flex items-center gap-1 transition-colors ${
              showSafeZone
                ? 'bg-teal-500/20 border-teal-500/50 text-teal-200'
                : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Smartphone className="w-3 h-3" />
            Safe
          </button>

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
      <div
        ref={stageOuterRef}
        className="flex-1 flex items-center justify-center p-3 overflow-y-auto bg-zinc-900/95 relative"
      >
        {!hasAnyClips ? (
          <div className="my-auto max-w-lg w-full p-4 rounded-2xl bg-zinc-950/90 border border-zinc-800 text-center space-y-3 shadow-xl">
            <div className="space-y-0.5">
              <h2 className="text-sm font-semibold text-zinc-100">
                Create a Math Animation in 1 Click
              </h2>
              <p className="text-[11px] text-zinc-400">
                Pick a template below to instantly generate &amp; preview your animation.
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
                  className={`p-2.5 rounded-xl ${p.accentGradient} border transition-colors`}
                >
                  <div className="text-xs font-semibold text-zinc-100">
                    {p.title}
                  </div>
                  <div className="text-[10px] text-zinc-400 mt-0.5 line-clamp-2">
                    {p.subtitle}
                  </div>
                </button>
              ))}
            </div>
            {recentProjects.length > 0 && (
              <div className="pt-2.5 border-t border-zinc-800 text-left space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Recent Projects (.manimora)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recentProjects.slice(0, 4).map((rp) => (
                    <button
                      key={rp.filePath}
                      type="button"
                      onClick={async () => {
                        const res = await window.manimora?.openProjectByPath(rp.filePath);
                        if (res && !res.canceled && res.data && validateProjectData(res.data)) {
                          loadProject(res.data, res.filePath ?? rp.filePath);
                        } else if (res?.error) {
                          alert(`Could not open ${rp.name}: ${res.error}`);
                        }
                      }}
                      title={rp.filePath}
                      className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-teal-500/50 text-[11px] text-zinc-200 truncate max-w-[200px]"
                    >
                      {rp.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (() => {
          const availW = Math.max(120, (outerSize.width || 420) - 24);
          const availH = Math.max(90, (outerSize.height || 320) - 24);
          let fittedW = availW;
          let fittedH = fittedW / aspectRatio;
          if (fittedH > availH) {
            fittedH = availH;
            fittedW = fittedH * aspectRatio;
          }
          const themeDef = getCanvasThemeDef(project.settings.canvasTheme);
          const stageBg = project.settings.backgroundColor || themeDef.backgroundColor || '#000000';
          return (
          <div
            ref={stageRef}
            style={{
              width: `${Math.round(fittedW)}px`,
              height: `${Math.round(fittedH)}px`,
              backgroundColor: stageBg,
            }}
            className="relative border-2 border-zinc-500/85 ring-1 ring-white/15 rounded shadow-[0_10px_35px_rgba(0,0,0,0.95)] overflow-hidden flex items-center justify-center shrink-0"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) selectClip(null);
            }}
          >
            {project.settings.canvasTheme === 'grid' && (
              <div
                className="absolute inset-0 pointer-events-none opacity-30"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)',
                  backgroundSize: '28px 28px',
                }}
              />
            )}
            {playbackQuality === 'draft' && (
              <div className="absolute top-1.5 left-1.5 z-50 px-1.5 py-0.5 rounded bg-zinc-900/85 border border-zinc-700/80 text-[9px] font-mono text-zinc-300 pointer-events-none">
                {project.settings.width}×{project.settings.height}
              </div>
            )}
            {activeVisualClips.length === 0 && (
              <div
                className={`text-xs pointer-events-none ${
                  themeDef.isLight ? 'text-zinc-500' : 'text-zinc-600'
                }`}
              >
                No active clip at playhead
              </div>
            )}
            {stageVisualClips.map((clip) => {
                const isClipActive =
                  playheadTime >= clip.startTime &&
                  playheadTime < clip.startTime + clip.duration;
                const isPreloadableVideo =
                  clip.kind === 'video' ||
                  (clip.kind === 'manim' && Boolean(clip.manim?.outputPath));
                if (!isClipActive && !isPreloadableVideo) {
                  return null;
                }

                const asset = clip.assetId
                  ? project.assets[clip.assetId]
                  : undefined;
                const isSelected = isClipActive && clip.id === selectedClipId;
                const localTime = Math.max(0, playheadTime - clip.startTime);
                const t = evaluateClipTransformAtTime(clip, localTime);

                let trOpacity = 1;
                let trScale = 1;
                let trTx = 0;
                let trTy = 0;
                let trBlur = 0;

                if (isClipActive) {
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

                    if (tr.kind.startsWith('manim_')) {
                      if (tr.renderedMorphPath) {
                        trOpacity = 0;
                      } else {
                        trOpacity *= isIncoming ? p : 1 - p;
                      }
                    } else if (tr.kind === 'fade' || tr.kind === 'dissolve') {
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
                }

                const transformStyle: React.CSSProperties = isClipActive
                  ? {
                      transform: `translate(${t.x * displayScale + trTx}px, ${t.y * displayScale + trTy}px) scale(${t.scaleX * trScale}, ${t.scaleY * trScale}) rotate(${t.rotation}deg)`,
                      transformOrigin: 'center center',
                      opacity: t.opacity * trOpacity,
                      filter:
                        trBlur > 0.2 ? `blur(${trBlur.toFixed(1)}px)` : undefined,
                    }
                  : {
                      visibility: 'hidden',
                      opacity: 0,
                      pointerEvents: 'none',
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
                        <div className="relative w-full h-full flex items-center justify-center pointer-events-none">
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
                          {clip.manim.renderStatus === 'rendering' && (
                            <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-zinc-950/85 border border-teal-500/50 flex items-center gap-1 text-[10px] text-teal-300 shadow">
                              <Loader2 className="w-2.5 h-2.5 animate-spin" />
                              Updating...
                            </div>
                          )}
                        </div>
                      ) : (() => {
                        const previewInfo = getInstantManimPreviewText(clip);
                        return (
                          <div className="px-5 py-3.5 rounded-2xl bg-zinc-950/75 border border-teal-500/35 backdrop-blur-sm flex flex-col items-center gap-1.5 text-center pointer-events-none max-w-[86%] shadow-lg">
                            {previewInfo.title && (
                              <div className="text-xs font-semibold text-zinc-200 tracking-wide">
                                {previewInfo.title}
                              </div>
                            )}
                            <div className="text-lg font-serif italic text-white tracking-wide break-all">
                              {previewInfo.formula}
                            </div>
                            <div className="mt-1 px-2 py-0.5 rounded-full bg-teal-500/15 border border-teal-400/40 flex items-center gap-1.5 text-[10px] text-teal-200">
                              {clip.manim?.renderStatus === 'rendering' ? (
                                <Loader2 className="w-3 h-3 animate-spin text-teal-300" />
                              ) : (
                                <Sparkles className="w-3 h-3 text-teal-300" />
                              )}
                              <span>
                                {clip.manim?.renderStatus === 'rendering'
                                  ? 'Rendering Manim preview...'
                                  : clip.manim?.renderStatus === 'error'
                                    ? 'Manim Error (check Inspector)'
                                    : 'Live Draft Preview'}
                              </span>
                            </div>
                          </div>
                        );
                      })()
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

                    {/* Tight Content-Fitted Hitbox & Draft-Only Interactive Studio HUD */}
                    {isClipActive && editingTextClipId !== clip.id && (() => {
                      const isDraftHud = playbackQuality === 'draft';
                      const pid = clip.kind === 'manim' ? clip.manim?.presetId : undefined;
                      const mParams = clip.manim?.params ?? {};

                      const patchHudPreset = (patch: Record<string, ManimParamValue>) => {
                        if (!pid) return;
                        const nextParams = { ...mParams, ...patch };
                        const nextCode = generateCodeFromPreset(pid, nextParams);
                        updateManimConfig(clip.id, { params: nextParams, code: nextCode }, false);
                        scheduleManimAutoRender(clip.id, 350);
                      };

                      const colorKey =
                        pid === 'shape_object'
                          ? 'strokeColor'
                          : pid === 'formula_callout'
                            ? 'boxColor'
                            : pid === 'function_plot'
                              ? 'lineColor'
                              : pid === 'geometry_scene'
                                ? 'shapeColor'
                                : pid === 'dynamic_variable' || pid === 'bar_chart'
                                  ? 'accentColor'
                                  : null;

                      return (
                    <div
                      onMouseDown={(e) => {
                        if (!isDraftHud) {
                          e.stopPropagation();
                          selectClip(clip.id);
                          return;
                        }
                        startCanvasDrag(e, clip);
                      }}
                      onDoubleClick={(e) => {
                        if (!isDraftHud) return;
                        e.stopPropagation();
                        if (clip.kind === 'text') {
                          setEditingTextClipId(clip.id);
                        } else if (clip.kind === 'manim' && pid && pid !== 'ai_magic' && pid !== 'blank_scene') {
                          setEditingManimClipId(clip.id);
                        }
                      }}
                      style={{
                        left: `${bounds.x * 100}%`,
                        top: `${bounds.y * 100}%`,
                        width: `${bounds.width * 100}%`,
                        height: `${bounds.height * 100}%`,
                      }}
                      className={`absolute pointer-events-auto ${
                        isDraftHud ? 'cursor-move' : 'cursor-default'
                      } ${
                        isSelected && isDraftHud
                          ? 'border border-dashed border-cyan-400 shadow-[0_0_0_1px_rgba(0,0,0,0.5)]'
                          : ''
                      }`}
                    >
                      {/* Double-Click Inline Manim Editor in Draft Mode */}
                      {isDraftHud && editingManimClipId === clip.id && clip.kind === 'manim' && pid && (() => {
                        let inlineVal = '';
                        const commitInlineVal = (val: string) => {
                          if (pid === 'formula_callout') patchHudPreset({ formula: val });
                          else if (pid === 'dynamic_variable') patchHudPreset({ headerLatex: val });
                          else if (pid === 'shape_object') patchHudPreset({ label: val });
                          else if (pid === 'geometry_scene') patchHudPreset({ bottomFormula: val });
                          else if (pid === 'function_plot') patchHudPreset({ expression: val });
                          else if (pid === 'equation_morph') {
                            const steps = Array.isArray(mParams.steps) ? [...(mParams.steps as EquationStep[])] : [];
                            if (steps.length > 0) {
                              const si = Math.min(quickEqStepIdx, steps.length - 1);
                              steps[si] = { ...steps[si], latex: val };
                              patchHudPreset({ steps });
                            }
                          }
                        };
                        if (pid === 'formula_callout') inlineVal = String(mParams.formula ?? '');
                        else if (pid === 'dynamic_variable') inlineVal = String(mParams.headerLatex ?? '');
                        else if (pid === 'shape_object') inlineVal = String(mParams.label ?? '');
                        else if (pid === 'geometry_scene') inlineVal = String(mParams.bottomFormula ?? '');
                        else if (pid === 'function_plot') inlineVal = String(mParams.expression ?? '');
                        else if (pid === 'equation_morph') {
                          const steps = Array.isArray(mParams.steps) ? (mParams.steps as EquationStep[]) : [];
                          const si = Math.min(quickEqStepIdx, Math.max(0, steps.length - 1));
                          inlineVal = String(steps[si]?.latex ?? '');
                        }
                        return (
                          <div
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => e.stopPropagation()}
                            className="absolute inset-0 flex items-center justify-center z-40 p-2"
                          >
                            <input
                              autoFocus
                              type="text"
                              value={inlineVal}
                              onChange={(e) => commitInlineVal(e.target.value)}
                              onBlur={() => setEditingManimClipId(null)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === 'Escape') {
                                  e.preventDefault();
                                  setEditingManimClipId(null);
                                }
                              }}
                              className="w-full max-w-[260px] bg-zinc-950/95 border-2 border-teal-400 rounded-lg px-2.5 py-1 text-xs font-mono text-white text-center shadow-xl outline-none"
                            />
                          </div>
                        );
                      })()}

                      {isSelected && isDraftHud && (
                        <>
                          {/* Mini Floating Action Toolbar (Draft Only) */}
                          <div
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => e.stopPropagation()}
                            className="absolute -top-12 left-1/2 -translate-x-1/2 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-zinc-950/95 border border-zinc-700 shadow-lg text-[10px] text-zinc-200 whitespace-nowrap z-40"
                          >
                            <button
                              type="button"
                              onClick={() => centerClipOnCanvas(clip.id)}
                              title="Center on Canvas"
                              className="p-1 rounded-full hover:bg-zinc-800 text-zinc-300 hover:text-cyan-300"
                            >
                              <Crosshair className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => duplicateClip(clip.id)}
                              title="Duplicate Clip"
                              className="p-1 rounded-full hover:bg-zinc-800 text-zinc-300 hover:text-cyan-300"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <span
                              title="Opacity"
                              className="px-1 text-[9px] font-mono text-zinc-400"
                            >
                              {Math.round(clip.transform.opacity * 100)}%
                            </span>
                            {colorKey && (
                              <input
                                type="color"
                                value={String(mParams[colorKey] || '#2dd4bf')}
                                onChange={(e) => {
                                  if (pid === 'shape_object') {
                                    patchHudPreset({
                                      strokeColor: e.target.value,
                                      fillColor: e.target.value,
                                    });
                                  } else {
                                    patchHudPreset({ [colorKey]: e.target.value });
                                  }
                                }}
                                title="Quick Color"
                                className="w-4 h-4 rounded-full bg-transparent border border-zinc-600 cursor-pointer"
                              />
                            )}
                            {clip.kind === 'manim' && (
                              <button
                                type="button"
                                onClick={() => triggerManimRenderNow(clip.id, 'draft')}
                                title="Re-render Manim Now"
                                className="p-1 rounded-full hover:bg-zinc-800 text-teal-300"
                              >
                                <RefreshCw className="w-3 h-3" />
                              </button>
                            )}
                          </div>

                          {/* Shape Dimension HUD Pills right next to the sides/radius (Draft Only) */}
                          {pid === 'shape_object' && (() => {
                            const sk = String(mParams.shapeKind || 'circle');
                            const rFallback = Number(mParams.size ?? 1.6);
                            const pillCls =
                              'pointer-events-auto flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-zinc-950/90 border border-teal-400/70 text-[10px] font-mono text-teal-200 shadow-md whitespace-nowrap z-30';
                            const inputCls =
                              'w-9 bg-transparent text-white text-right outline-none font-mono';

                            if (sk === 'circle') {
                              const rad = Number(mParams.radius ?? rFallback);
                              return (
                                <>
                                  <div className="absolute top-1/2 left-1/2 w-1/2 h-px border-t border-dashed border-teal-300/75 pointer-events-none" />
                                  <label
                                    onMouseDown={(e) => e.stopPropagation()}
                                    style={{ left: '72%', top: '50%' }}
                                    className={`absolute -translate-y-6 -translate-x-1/2 ${pillCls}`}
                                    title="Circle Radius (r)"
                                  >
                                    <span className="text-teal-400">r=</span>
                                    <input
                                      type="number"
                                      min={0.3}
                                      max={4}
                                      step={0.1}
                                      value={Number(rad.toFixed(2))}
                                      onChange={(e) =>
                                        patchHudPreset({
                                          radius: Math.max(0.3, Number(e.target.value) || 0.3),
                                        })
                                      }
                                      className={inputCls}
                                    />
                                  </label>
                                </>
                              );
                            }

                            if (sk === 'rectangle') {
                              const wVal = Number(mParams.width ?? rFallback * 2.4);
                              const hVal = Number(mParams.height ?? rFallback * 1.45);
                              return (
                                <>
                                  <label
                                    onMouseDown={(e) => e.stopPropagation()}
                                    className={`absolute -bottom-7 left-1/2 -translate-x-1/2 ${pillCls}`}
                                    title="Rectangle Width (w)"
                                  >
                                    <span className="text-teal-400">w=</span>
                                    <input
                                      type="number"
                                      min={0.5}
                                      max={7}
                                      step={0.1}
                                      value={Number(wVal.toFixed(2))}
                                      onChange={(e) =>
                                        patchHudPreset({
                                          width: Math.max(0.5, Number(e.target.value) || 0.5),
                                        })
                                      }
                                      className={inputCls}
                                    />
                                  </label>
                                  <label
                                    onMouseDown={(e) => e.stopPropagation()}
                                    className={`absolute top-1/2 -right-14 -translate-y-1/2 ${pillCls}`}
                                    title="Rectangle Height (h)"
                                  >
                                    <span className="text-teal-400">h=</span>
                                    <input
                                      type="number"
                                      min={0.5}
                                      max={7}
                                      step={0.1}
                                      value={Number(hVal.toFixed(2))}
                                      onChange={(e) =>
                                        patchHudPreset({
                                          height: Math.max(0.5, Number(e.target.value) || 0.5),
                                        })
                                      }
                                      className={inputCls}
                                    />
                                  </label>
                                </>
                              );
                            }

                            if (sk === 'star') {
                              const outR = Number(mParams.outerRadius ?? rFallback);
                              const inR = Number(mParams.innerRadius ?? rFallback * 0.45);
                              return (
                                <div
                                  onMouseDown={(e) => e.stopPropagation()}
                                  className="absolute -bottom-7 left-1/2 -translate-x-1/2 flex items-center gap-1 z-30"
                                >
                                  <label className={pillCls} title="Star Outer Radius (R)">
                                    <span className="text-teal-400">R=</span>
                                    <input
                                      type="number"
                                      min={0.4}
                                      max={4}
                                      step={0.1}
                                      value={Number(outR.toFixed(2))}
                                      onChange={(e) =>
                                        patchHudPreset({
                                          outerRadius: Math.max(0.4, Number(e.target.value) || 0.4),
                                        })
                                      }
                                      className={inputCls}
                                    />
                                  </label>
                                  <label className={pillCls} title="Star Inner Radius (r)">
                                    <span className="text-teal-400">r=</span>
                                    <input
                                      type="number"
                                      min={0.15}
                                      max={3.5}
                                      step={0.05}
                                      value={Number(inR.toFixed(2))}
                                      onChange={(e) =>
                                        patchHudPreset({
                                          innerRadius: Math.max(0.15, Number(e.target.value) || 0.15),
                                        })
                                      }
                                      className={inputCls}
                                    />
                                  </label>
                                </div>
                              );
                            }

                            if (sk === 'arrow') {
                              const lenVal = Number(mParams.length ?? rFallback * 2);
                              return (
                                <label
                                  onMouseDown={(e) => e.stopPropagation()}
                                  className={`absolute -bottom-7 left-1/2 -translate-x-1/2 ${pillCls}`}
                                  title="Arrow Length (L)"
                                >
                                  <span className="text-teal-400">L=</span>
                                  <input
                                    type="number"
                                    min={0.5}
                                    max={7}
                                    step={0.1}
                                    value={Number(lenVal.toFixed(2))}
                                    onChange={(e) =>
                                      patchHudPreset({
                                        length: Math.max(0.5, Number(e.target.value) || 0.5),
                                      })
                                    }
                                    className={inputCls}
                                  />
                                </label>
                              );
                            }

                            const sideVal = Number(mParams.sideLength ?? rFallback * 1.8);
                            return (
                              <label
                                onMouseDown={(e) => e.stopPropagation()}
                                className={`absolute -bottom-7 left-1/2 -translate-x-1/2 ${pillCls}`}
                                title="Side Length (s)"
                              >
                                <span className="text-teal-400">s=</span>
                                <input
                                  type="number"
                                  min={0.4}
                                  max={6}
                                  step={0.1}
                                  value={Number(sideVal.toFixed(2))}
                                  onChange={(e) =>
                                    patchHudPreset({
                                      sideLength: Math.max(0.4, Number(e.target.value) || 0.4),
                                    })
                                  }
                                  className={inputCls}
                                />
                              </label>
                            );
                          })()}

                          {/* Geometry Side Labels HUD (Draft Only) */}
                          {pid === 'geometry_scene' && (
                            <div
                              onMouseDown={(e) => e.stopPropagation()}
                              className="absolute -bottom-7 left-1/2 -translate-x-1/2 flex items-center gap-1 z-30"
                            >
                              {(['labelA', 'labelB', 'labelC'] as const).map((k, idx) => (
                                <label
                                  key={k}
                                  className="pointer-events-auto flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-zinc-950/90 border border-teal-400/70 text-[10px] font-mono text-teal-200 shadow-md"
                                >
                                  <span className="text-teal-400">{['a', 'b', 'c'][idx]}=</span>
                                  <input
                                    type="text"
                                    value={String(mParams[k] ?? '')}
                                    onChange={(e) => patchHudPreset({ [k]: e.target.value })}
                                    className="w-7 bg-transparent text-white outline-none text-center"
                                  />
                                </label>
                              ))}
                            </div>
                          )}

                          {/* Function Plotter Axes / Integral Bounds HUD (Draft Only) */}
                          {pid === 'function_plot' && (
                            <div
                              onMouseDown={(e) => e.stopPropagation()}
                              className="absolute -bottom-7 left-1/2 -translate-x-1/2 flex items-center gap-1 z-30 whitespace-nowrap"
                            >
                              <label className="pointer-events-auto flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-zinc-950/90 border border-sky-400/70 text-[10px] font-mono text-sky-200 shadow-md">
                                <span>x:</span>
                                <input
                                  type="number"
                                  step={1}
                                  value={Number(mParams.xMin ?? -3)}
                                  onChange={(e) => patchHudPreset({ xMin: Number(e.target.value) || 0 })}
                                  className="w-7 bg-transparent text-white text-right outline-none"
                                />
                                <span>..</span>
                                <input
                                  type="number"
                                  step={1}
                                  value={Number(mParams.xMax ?? 3)}
                                  onChange={(e) => patchHudPreset({ xMax: Number(e.target.value) || 1 })}
                                  className="w-7 bg-transparent text-white text-right outline-none"
                                />
                              </label>
                              {String(mParams.areaMode || 'none') !== 'none' && (
                                <label className="pointer-events-auto flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-zinc-950/90 border border-amber-400/70 text-[10px] font-mono text-amber-200 shadow-md">
                                  <span>∫</span>
                                  <input
                                    type="number"
                                    step={0.5}
                                    value={Number(mParams.areaMin ?? 0)}
                                    onChange={(e) => patchHudPreset({ areaMin: Number(e.target.value) || 0 })}
                                    className="w-7 bg-transparent text-white text-right outline-none"
                                  />
                                  <span>..</span>
                                  <input
                                    type="number"
                                    step={0.5}
                                    value={Number(mParams.areaMax ?? 2)}
                                    onChange={(e) => patchHudPreset({ areaMax: Number(e.target.value) || 0 })}
                                    className="w-7 bg-transparent text-white text-right outline-none"
                                  />
                                </label>
                              )}
                            </div>
                          )}

                          {/* Dynamic Variable Quick HUD (Draft Only) */}
                          {pid === 'dynamic_variable' && (
                            <div
                              onMouseDown={(e) => e.stopPropagation()}
                              className="absolute -bottom-7 left-1/2 -translate-x-1/2 flex items-center gap-1 z-30 whitespace-nowrap"
                            >
                              {String(mParams.displayMode || 'formula_values') === 'inline_number' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchHudPreset({
                                      resultLayout:
                                        String(mParams.resultLayout || 'right') === 'down'
                                          ? 'right'
                                          : 'down',
                                    })
                                  }
                                  className="pointer-events-auto px-1.5 py-0.5 rounded bg-zinc-950/90 border border-teal-400/70 text-[10px] text-teal-200 shadow-md"
                                >
                                  {String(mParams.resultLayout || 'right') === 'down' ? 'Below ↓' : 'Side →'}
                                </button>
                              )}
                              <label className="pointer-events-auto flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-zinc-950/90 border border-teal-400/70 text-[10px] font-mono text-teal-200 shadow-md">
                                <span>dec=</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={6}
                                  step={1}
                                  value={Number(mParams.depDecimals ?? 4)}
                                  onChange={(e) =>
                                    patchHudPreset({
                                      depDecimals: Math.min(6, Math.max(0, Number(e.target.value) || 0)),
                                    })
                                  }
                                  className="w-6 bg-transparent text-white text-right outline-none"
                                />
                              </label>
                            </div>
                          )}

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
                      );
                    })()}
                  </div>
                );
              })}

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

            {/* Active Flash Overlays */}
            {activeTransitions.map((tr) => {
              if (tr.kind !== 'flash') return null;
              const p = Math.min(
                1,
                Math.max(
                  0,
                  (playheadTime - tr.startTime) / Math.max(0.05, tr.duration)
                )
              );
              const flashAlpha = Math.sin(p * Math.PI) * 0.9;
              return (
                <div
                  key={tr.id}
                  style={{ opacity: flashAlpha }}
                  className="absolute inset-0 bg-white pointer-events-none z-40"
                />
              );
            })}

            {/* Pre-mounted Rendered Manim Morph Videos (zero-blink playback) */}
            {allMorphTransitions.map((tr) => {
              if (!tr.renderedMorphPath || !window.manimora) return null;
              const isTrActive =
                playheadTime >= tr.startTime &&
                playheadTime <= tr.startTime + tr.duration;
              return (
                <video
                  key={`${tr.id}_${tr.renderedMorphPath}`}
                  ref={(el) => {
                    morphVideoRefs.current[tr.id] = el;
                  }}
                  src={window.manimora.toMediaUrl(tr.renderedMorphPath)}
                  style={
                    isTrActive
                      ? undefined
                      : { visibility: 'hidden', opacity: 0 }
                  }
                  className="absolute inset-0 w-full h-full object-contain pointer-events-none z-40"
                  preload="auto"
                  muted
                  playsInline
                  onLoadedMetadata={(e) => {
                    const st = useProjectStore.getState();
                    const active =
                      st.playheadTime >= tr.startTime &&
                      st.playheadTime <= tr.startTime + tr.duration;
                    if (active) {
                      syncTransitionVideo(
                        e.currentTarget,
                        tr,
                        st.playheadTime,
                        st.isPlaying
                      );
                    }
                  }}
                  onCanPlay={(e) => {
                    const st = useProjectStore.getState();
                    const active =
                      st.playheadTime >= tr.startTime &&
                      st.playheadTime <= tr.startTime + tr.duration;
                    if (active && st.isPlaying && e.currentTarget.paused) {
                      e.currentTarget.play().catch(() => {});
                    }
                  }}
                />
              );
            })}

            {/* Social Media Safe Zone Overlay (TikTok / IG Reels / YouTube Shorts) */}
            {showSafeZone && (
              <div className="absolute inset-0 pointer-events-none z-40">
                <div className="absolute top-0 left-0 right-0 h-[8%] bg-amber-500/10 border-b border-dashed border-amber-400/50 flex items-center justify-center text-[9px] font-mono text-amber-200/80">
                  Top UI Zone
                </div>
                <div className="absolute right-0 top-[35%] bottom-[18%] w-[14%] bg-rose-500/10 border-l border-dashed border-rose-400/50 flex items-center justify-center">
                  <span className="text-[9px] font-mono text-rose-200/80 -rotate-90 whitespace-nowrap">
                    Icons Zone
                  </span>
                </div>
                <div className="absolute bottom-0 left-0 right-0 h-[18%] bg-amber-500/10 border-t border-dashed border-amber-400/50 flex items-center justify-center text-[9px] font-mono text-amber-200/80">
                  Caption &amp; Music Safe Zone
                </div>
              </div>
            )}
          </div>
          );
        })()}
      </div>

      {/* Quick-Edit Bar (Placed cleanly ABOVE Play Controls, never covering the Preview canvas) */}
      {(() => {
        const selClip = selectedClipId ? project.clips[selectedClipId] : undefined;
        if (!selClip) return null;

        if (selClip.kind === 'text') {
          const tx = selClip.textOverlay;
          return (
            <div className="px-3 py-1.5 border-t border-zinc-800 bg-zinc-900/95 flex flex-wrap items-center gap-2 shrink-0 text-[11px]">
              <span className="text-[10px] font-semibold text-violet-300 shrink-0">
                Text:
              </span>
              <input
                type="text"
                value={tx?.text ?? selClip.name}
                onChange={(e) =>
                  updateClipTextOverlay(selClip.id, { text: e.target.value })
                }
                className="flex-1 min-w-[120px] bg-zinc-950 border border-zinc-700 focus:border-violet-400 outline-none rounded px-2 py-0.5 text-xs text-zinc-100"
              />
              <input
                type="color"
                value={tx?.color || '#ffffff'}
                onChange={(e) =>
                  updateClipTextOverlay(selClip.id, { color: e.target.value })
                }
                title="Text Color"
                className="w-6 h-6 bg-transparent border border-zinc-700 rounded cursor-pointer shrink-0"
              />
            </div>
          );
        }

        if (selClip.kind !== 'manim' || !selClip.manim) return null;
        const pid = selClip.manim.presetId;
        const p = selClip.manim.params ?? {};

        const patchPreset = (patch: Record<string, ManimParamValue>) => {
          if (!pid) return;
          const nextParams = { ...p, ...patch };
          const nextCode = generateCodeFromPreset(pid, nextParams);
          updateManimConfig(selClip.id, { params: nextParams, code: nextCode }, false);
          scheduleManimAutoRender(selClip.id, 350);
        };

        if (pid === 'dynamic_variable') {
          const curMode = String(p.displayMode || 'formula_values');
          const curLayout = String(p.resultLayout || 'right');
          return (
            <div className="px-3 py-1.5 border-t border-zinc-800 bg-zinc-900/95 flex flex-wrap items-center gap-1.5 shrink-0 text-[11px]">
              <span className="text-[10px] font-semibold text-teal-300 shrink-0">
                Formula:
              </span>
              <input
                type="text"
                value={String(p.headerLatex ?? '')}
                placeholder="e.g. y = (1 + 1/n)^n"
                onChange={(e) => patchPreset({ headerLatex: e.target.value })}
                className="flex-1 min-w-[110px] bg-zinc-950 border border-zinc-700 focus:border-teal-400 outline-none rounded px-2 py-0.5 text-[11px] font-mono text-zinc-100"
              />
              <select
                value={curMode}
                onChange={(e) => patchPreset({ displayMode: e.target.value })}
                className="bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 text-[10px] text-zinc-200 outline-none"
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
                    patchPreset({ resultLayout: curLayout === 'down' ? 'right' : 'down' })
                  }
                  title="Toggle Result Position (Beside Equation vs Below Equation)"
                  className="px-2 py-0.5 rounded bg-teal-500/20 hover:bg-teal-500/30 border border-teal-500/50 text-teal-200 text-[10px] font-medium shrink-0"
                >
                  {curLayout === 'down' ? 'Below ↓' : 'Side →'}
                </button>
              )}
            </div>
          );
        }

        if (pid === 'formula_callout') {
          return (
            <div className="px-3 py-1.5 border-t border-zinc-800 bg-zinc-900/95 flex flex-wrap items-center gap-1.5 shrink-0 text-[11px]">
              <span className="text-[10px] font-semibold text-teal-300 shrink-0">
                Title:
              </span>
              <input
                type="text"
                value={String(p.title ?? '')}
                placeholder="Optional title"
                onChange={(e) => patchPreset({ title: e.target.value })}
                className="w-28 bg-zinc-950 border border-zinc-700 focus:border-teal-400 outline-none rounded px-1.5 py-0.5 text-[11px] text-zinc-100"
              />
              <span className="text-[10px] font-semibold text-teal-300 shrink-0">
                LaTeX:
              </span>
              <input
                type="text"
                value={String(p.formula ?? '')}
                placeholder="a^2 + b^2 = c^2"
                onChange={(e) => patchPreset({ formula: e.target.value })}
                className="flex-1 min-w-[100px] bg-zinc-950 border border-zinc-700 focus:border-teal-400 outline-none rounded px-1.5 py-0.5 text-[11px] font-mono text-zinc-100"
              />
            </div>
          );
        }

        if (pid === 'equation_morph') {
          const steps: EquationStep[] =
            Array.isArray(p.steps) && p.steps.length > 0
              ? (p.steps as EquationStep[])
              : [{ id: 'step_1', latex: 'x^2 + 2x = 8', highlight: 'none', color: '#2dd4bf' }];
          const safeIdx = Math.min(quickEqStepIdx, steps.length - 1);
          const curStep = steps[safeIdx];
          const commitQuickSteps = (nextSteps: EquationStep[]) => {
            patchPreset({ steps: nextSteps });
            const total = nextSteps.reduce(
              (acc, st, i) => acc + getStepTiming(st, i === nextSteps.length - 1).total,
              0
            );
            useProjectStore
              .getState()
              .setClipDuration(selClip.id, Math.max(0.5, total));
          };
          return (
            <div className="px-3 py-1.5 border-t border-zinc-800 bg-zinc-900/95 flex flex-wrap items-center gap-1.5 shrink-0 text-[11px]">
              <select
                value={safeIdx}
                onChange={(e) => setQuickEqStepIdx(Number(e.target.value))}
                className="bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 text-[10px] text-teal-300 font-mono outline-none"
              >
                {steps.map((st, idx) => (
                  <option key={st.id} value={idx}>
                    Step {idx + 1}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={curStep?.latex ?? ''}
                placeholder="Equation LaTeX..."
                onChange={(e) => {
                  const copy = [...steps];
                  copy[safeIdx] = { ...curStep, latex: e.target.value };
                  commitQuickSteps(copy);
                }}
                className="flex-1 min-w-[110px] bg-zinc-950 border border-zinc-700 focus:border-teal-400 outline-none rounded px-2 py-0.5 text-[11px] font-mono text-zinc-100"
              />
              <button
                type="button"
                onClick={() => {
                  const next = [
                    ...steps,
                    {
                      id: `step_${Date.now().toString(36)}`,
                      latex: steps[steps.length - 1]?.latex || 'x = 2',
                      highlight: 'none' as const,
                      color: '#2dd4bf',
                      inDuration: 0.8,
                      holdDuration: 1.2,
                      outDuration: 0.5,
                      speed: 1,
                    },
                  ];
                  commitQuickSteps(next);
                  setQuickEqStepIdx(next.length - 1);
                }}
                title="Add Next Equation Step"
                className="px-2 py-0.5 rounded bg-teal-500/20 hover:bg-teal-500/30 border border-teal-500/50 text-teal-200 text-[10px] font-medium flex items-center gap-0.5 shrink-0"
              >
                <Plus className="w-3 h-3" />
                Step
              </button>
            </div>
          );
        }

        if (pid === 'function_plot') {
          return (
            <div className="px-3 py-1.5 border-t border-zinc-800 bg-zinc-900/95 flex flex-wrap items-center gap-1.5 shrink-0 text-[11px]">
              <span className="text-[10px] font-semibold text-sky-300 shrink-0">
                f(x):
              </span>
              <input
                type="text"
                value={String(p.expression ?? 'x**2')}
                onChange={(e) => patchPreset({ expression: e.target.value })}
                className="flex-1 min-w-[90px] bg-zinc-950 border border-zinc-700 focus:border-sky-400 outline-none rounded px-1.5 py-0.5 text-[11px] font-mono text-zinc-100"
              />
              <select
                value={String(p.areaMode || 'none')}
                onChange={(e) => patchPreset({ areaMode: e.target.value })}
                className="bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 text-[10px] text-zinc-200 outline-none"
                title="Integral Area"
              >
                <option value="none">No Area</option>
                <option value="shaded">Integral Area</option>
                <option value="riemann">Riemann</option>
              </select>
              <button
                type="button"
                onClick={() => patchPreset({ showTangent: !Boolean(p.showTangent) })}
                className={`px-2 py-0.5 rounded border text-[10px] font-medium shrink-0 ${
                  p.showTangent
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                    : 'bg-zinc-950 border-zinc-700 text-zinc-400'
                }`}
              >
                Tangent
              </button>
            </div>
          );
        }

        if (pid === 'geometry_scene') {
          return (
            <div className="px-3 py-1.5 border-t border-zinc-800 bg-zinc-900/95 flex flex-wrap items-center gap-1.5 shrink-0 text-[11px]">
              <select
                value={String(p.shapeType || 'right_triangle')}
                onChange={(e) => patchPreset({ shapeType: e.target.value })}
                className="bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 text-[10px] text-teal-200 outline-none"
              >
                <option value="right_triangle">Right Triangle</option>
                <option value="circle">Circle</option>
                <option value="rectangle">Rectangle</option>
                <option value="equilateral">Equilateral</option>
              </select>
              <input
                type="text"
                value={String(p.bottomFormula ?? '')}
                placeholder="Formula (e.g. a^2 + b^2 = c^2)"
                onChange={(e) => patchPreset({ bottomFormula: e.target.value })}
                className="flex-1 min-w-[110px] bg-zinc-950 border border-zinc-700 focus:border-teal-400 outline-none rounded px-1.5 py-0.5 text-[11px] font-mono text-zinc-100"
              />
            </div>
          );
        }

        if (pid === 'shape_object') {
          return (
            <div className="px-3 py-1.5 border-t border-zinc-800 bg-zinc-900/95 flex flex-wrap items-center gap-1.5 shrink-0 text-[11px]">
              <span className="text-[10px] font-semibold text-teal-300 shrink-0">
                Shape:
              </span>
              <select
                value={String(p.shapeKind || 'circle')}
                onChange={(e) => patchPreset({ shapeKind: e.target.value })}
                className="bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 text-[10px] text-teal-200 outline-none"
              >
                <option value="circle">Circle</option>
                <option value="square">Square</option>
                <option value="rectangle">Rectangle</option>
                <option value="triangle">Triangle</option>
                <option value="diamond">Diamond</option>
                <option value="pentagon">Pentagon</option>
                <option value="hexagon">Hexagon</option>
                <option value="star">Star</option>
                <option value="arrow">Arrow</option>
              </select>
              <input
                type="text"
                value={String(p.label ?? '')}
                placeholder="Optional label"
                onChange={(e) => patchPreset({ label: e.target.value })}
                className="flex-1 min-w-[90px] bg-zinc-950 border border-zinc-700 focus:border-teal-400 outline-none rounded px-1.5 py-0.5 text-[11px] text-zinc-100"
              />
              <input
                type="color"
                value={String(p.strokeColor || '#2dd4bf')}
                onChange={(e) =>
                  patchPreset({ strokeColor: e.target.value, fillColor: e.target.value })
                }
                title="Shape Color"
                className="w-6 h-6 bg-transparent border border-zinc-700 rounded cursor-pointer shrink-0"
              />
            </div>
          );
        }

        return null;
      })()}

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
