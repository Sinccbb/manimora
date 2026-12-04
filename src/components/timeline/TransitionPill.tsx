import React, { useState } from 'react';
import { Link2, Loader2, X } from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import type { TimelineTransition } from '../../types/project';
import { formatTimecode } from '../../utils/time';

interface TransitionPillProps {
  transition: TimelineTransition;
  zoom: number;
  fps: number;
  locked: boolean;
}

export const TransitionPill: React.FC<TransitionPillProps> = ({
  transition,
  zoom,
  fps,
  locked,
}) => {
  const [resizingTooltip, setResizingTooltip] = useState<string | null>(null);
  const selectedTransitionId = useProjectStore((s) => s.selectedTransitionId);
  const selectTransition = useProjectStore((s) => s.selectTransition);
  const pushHistory = useProjectStore((s) => s.pushHistory);
  const updateTransition = useProjectStore((s) => s.updateTransition);
  const deleteTransition = useProjectStore((s) => s.deleteTransition);

  const isSelected = selectedTransitionId === transition.id;
  const isManim = transition.kind.startsWith('manim_');
  const left = transition.startTime * zoom;
  const width = Math.max(24, transition.duration * zoom);

  const startResize = (e: React.MouseEvent, edge: 'left' | 'right') => {
    e.stopPropagation();
    selectTransition(transition.id);
    if (locked) return;

    const startX = e.clientX;
    const initStart = transition.startTime;
    const initDur = transition.duration;
    let pushed = false;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      if (!pushed && Math.abs(dx) > 2) {
        pushHistory();
        pushed = true;
      }
      if (!pushed) return;

      const deltaSec = dx / zoom;
      let nextDur = initDur;
      let nextStart = initStart;

      if (edge === 'right') {
        nextDur = Math.min(6.0, Math.max(0.2, initDur + deltaSec));
      } else {
        const applied = Math.min(initDur - 0.2, Math.max(-initStart, deltaSec));
        nextStart = initStart + applied;
        nextDur = Math.min(6.0, Math.max(0.2, initDur - applied));
      }

      if (transition.placement === 'between') {
        const center = initStart + initDur / 2;
        nextStart = Math.max(0, center - nextDur / 2);
      }

      updateTransition(
        transition.id,
        {
          startTime: Math.round(nextStart * 1000) / 1000,
          duration: Math.round(nextDur * 1000) / 1000,
        },
        false
      );
      setResizingTooltip(`Duration: ${formatTimecode(nextDur, fps)}`);
    };

    const onUp = () => {
      setResizingTooltip(null);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div
      onMouseDown={(e) => {
        e.stopPropagation();
        selectTransition(transition.id);
      }}
      onClick={(e) => e.stopPropagation()}
      style={{ left: `${left}px`, width: `${width}px` }}
      title={`${transition.name} (${transition.duration.toFixed(2)}s)${
        transition.placement === 'between'
          ? ' — Gluing 2 clips together (Delete transition to separate)'
          : ''
      }`}
      className={`group absolute top-3.5 bottom-3.5 rounded-full border flex items-center justify-between overflow-visible cursor-pointer z-30 transition-shadow ${
        isManim
          ? transition.morphStatus === 'error'
            ? 'bg-rose-500/85 border-rose-200 text-white'
            : 'bg-emerald-500/90 border-emerald-200 text-zinc-950'
          : 'bg-purple-500/85 border-purple-200 text-white'
      } ${isSelected ? 'ring-2 ring-white shadow-lg' : 'opacity-95 hover:opacity-100'}`}
    >
      {resizingTooltip && (
        <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-zinc-950 border border-zinc-700 text-[10px] font-mono text-teal-300 whitespace-nowrap shadow-lg pointer-events-none z-50">
          {resizingTooltip}
        </div>
      )}

      <div
        onMouseDown={(e) => startResize(e, 'left')}
        className="w-1.5 h-full cursor-ew-resize hover:bg-white/40 rounded-l-full shrink-0"
      />
      <div className="flex-1 min-w-0 px-1 flex items-center justify-center gap-1 pointer-events-none">
        {transition.morphStatus === 'rendering' ? (
          <Loader2 className="w-2.5 h-2.5 animate-spin shrink-0" />
        ) : transition.placement === 'between' ? (
          <Link2 className="w-2.5 h-2.5 shrink-0" />
        ) : null}
        <span className="text-[9px] font-semibold truncate">
          {transition.name.split(' ')[0]}
        </span>
      </div>
      {!locked && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            deleteTransition(transition.id);
          }}
          title="Remove Transition & Unglue Clips"
          className={`w-3.5 h-3.5 rounded-full bg-black/50 hover:bg-rose-500 text-white items-center justify-center shrink-0 mr-0.5 ${
            isSelected ? 'flex' : 'hidden group-hover:flex'
          }`}
        >
          <X className="w-2.5 h-2.5" />
        </button>
      )}
      <div
        onMouseDown={(e) => startResize(e, 'right')}
        className="w-1.5 h-full cursor-ew-resize hover:bg-white/40 rounded-r-full shrink-0"
      />
    </div>
  );
};
