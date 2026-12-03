import React from 'react';
import { Sparkles } from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import type {
  AnimatableProperty,
  Keyframe,
  TimelineClip as TimelineClipType,
} from '../../types/project';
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
  const selectClip = useProjectStore((s) => s.selectClip);
  const setPlayheadTime = useProjectStore((s) => s.setPlayheadTime);
  const pushHistory = useProjectStore((s) => s.pushHistory);
  const moveClip = useProjectStore((s) => s.moveClip);
  const trimClip = useProjectStore((s) => s.trimClip);
  const moveKeyframe = useProjectStore((s) => s.moveKeyframe);
  const deleteKeyframe = useProjectStore((s) => s.deleteKeyframe);

  const isSelected = selectedClipId === clip.id;
  const left = clip.startTime * zoom;
  const width = Math.max(12, clip.duration * zoom);

  const startDragMove = (e: React.MouseEvent) => {
    e.stopPropagation();
    selectClip(clip.id);
    if (locked) return;

    const startX = e.clientX;
    const initialStart = clip.startTime;
    let pushed = false;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      if (!pushed && Math.abs(dx) > 2) {
        pushHistory();
        pushed = true;
      }
      if (!pushed) return;

      const state = useProjectStore.getState();
      let candidateStart = Math.max(0, initialStart + dx / zoom);

      if (state.snapEnabled) {
        const targets: number[] = [0, state.playheadTime];
        for (const other of Object.values(state.project.clips)) {
          if (other.id === clip.id) continue;
          targets.push(other.startTime, other.startTime + other.duration);
        }
        const threshold = 10 / zoom;
        const snappedStart = snapTime(candidateStart, targets, threshold);
        if (snappedStart !== candidateStart) {
          candidateStart = snappedStart;
        } else {
          const snappedEnd = snapTime(
            candidateStart + clip.duration,
            targets,
            threshold
          );
          if (snappedEnd !== candidateStart + clip.duration) {
            candidateStart = Math.max(0, snappedEnd - clip.duration);
          }
        }
      }

      const elUnder = document.elementFromPoint(ev.clientX, ev.clientY);
      const trackEl = elUnder?.closest('[data-track-id]') as HTMLElement | null;
      const targetTrackId = trackEl?.dataset.trackId || clip.trackId;

      moveClip(clip.id, targetTrackId, candidateStart, false);
    };

    const onUp = () => {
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

    let lastX = e.clientX;
    let pushed = false;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - lastX;
      lastX = ev.clientX;
      if (dx === 0) return;
      if (!pushed) {
        pushHistory();
        pushed = true;
      }
      trimClip(clip.id, edge, dx / zoom, false);
    };

    const onUp = () => {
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
      style={{ left: `${left}px`, width: `${width}px` }}
      className={`absolute top-1 bottom-1 rounded border select-none flex items-center overflow-visible cursor-grab active:cursor-grabbing ${
        KIND_STYLES[clip.kind]
      } ${clip.disabled ? 'opacity-40 grayscale' : ''} ${
        isSelected
          ? 'ring-2 ring-white/90 shadow-lg z-10'
          : 'hover:brightness-110'
      }`}
    >
      {/* Left Trim Handle */}
      <div
        onMouseDown={(e) => startTrim(e, 'left')}
        className="w-2 h-full cursor-ew-resize hover:bg-white/30 shrink-0"
        title="Trim Start"
      />

      <div className="flex-1 min-w-0 px-1.5 flex items-center gap-1 pointer-events-none overflow-hidden">
        {clip.kind === 'manim' && (
          <Sparkles className="w-3 h-3 text-teal-300 shrink-0" />
        )}
        <span className="text-[11px] font-medium truncate">{clip.name}</span>
      </div>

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
