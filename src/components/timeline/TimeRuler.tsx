import React, { useRef } from 'react';
import { Flag, X } from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import { formatDurationShort, snapTime } from '../../utils/time';

interface TimeRulerProps {
  duration: number;
  zoom: number;
  onScrub: (time: number) => void;
}

function chooseTickStep(zoom: number): { major: number; minor: number } {
  // Ensure at least ~70px between major labels so 00:00 never overlaps
  const candidates = [1, 2, 5, 10, 15, 30, 60, 120, 300];
  let major = 300;
  for (const c of candidates) {
    if (c * zoom >= 68) {
      major = c;
      break;
    }
  }
  const minor = major >= 60 ? major / 4 : major >= 10 ? major / 5 : major / 2;
  return { major, minor };
}

export const TimeRuler: React.FC<TimeRulerProps> = ({
  duration,
  zoom,
  onScrub,
}) => {
  const rulerRef = useRef<HTMLDivElement>(null);
  const markers = useProjectStore((s) => s.project.markers ?? []);
  const moveMarker = useProjectStore((s) => s.moveMarker);
  const deleteMarker = useProjectStore((s) => s.deleteMarker);
  const renameMarker = useProjectStore((s) => s.renameMarker);
  const pushHistory = useProjectStore((s) => s.pushHistory);
  const { major, minor } = chooseTickStep(zoom);

  const majorTicks: number[] = [];
  for (let t = 0; t <= duration; t += major) {
    majorTicks.push(t);
  }

  const minorTicks: number[] = [];
  if (minor * zoom >= 10) {
    for (let t = 0; t <= duration; t += minor) {
      if (t % major !== 0) minorTicks.push(t);
    }
  }

  const updateFromClientX = (clientX: number, altKey = false) => {
    const el = rulerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, clientX - rect.left);
    let targetTime = x / zoom;
    const st = useProjectStore.getState();
    if (st.snapEnabled && !altKey) {
      const targets: number[] = [
        0,
        ...(st.project.markers ?? []).map((m) => m.time),
      ];
      for (const c of Object.values(st.project.clips)) {
        targets.push(c.startTime, c.startTime + c.duration);
      }
      targetTime = snapTime(targetTime, targets, 10 / zoom);
    }
    onScrub(targetTime);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    updateFromClientX(e.clientX, e.altKey);
    const onMove = (ev: MouseEvent) => updateFromClientX(ev.clientX, ev.altKey);
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div
      ref={rulerRef}
      onMouseDown={handleMouseDown}
      style={{ width: `${duration * zoom}px` }}
      className="h-7 bg-zinc-900 border-b border-zinc-800 relative cursor-ew-resize select-none shrink-0"
    >
      {minorTicks.map((t) => (
        <div
          key={`m_${t}`}
          style={{ left: `${t * zoom}px` }}
          className="absolute bottom-0 h-2 border-l border-zinc-800 pointer-events-none"
        />
      ))}
      {majorTicks.map((t) => (
        <div
          key={`M_${t}`}
          style={{ left: `${t * zoom}px` }}
          className="absolute top-0 bottom-0 border-l border-zinc-700/90 pl-1 text-[10px] font-mono text-zinc-400 flex items-center pointer-events-none whitespace-nowrap"
        >
          {formatDurationShort(t)}
        </div>
      ))}

      {/* Timeline Markers (Beat / Voiceover Sync Flags) */}
      {markers.map((m) => (
        <div
          key={m.id}
          style={{ left: `${m.time * zoom}px` }}
          onMouseDown={(e) => {
            e.stopPropagation();
            onScrub(m.time);
            const startX = e.clientX;
            const initTime = m.time;
            let pushed = false;
            const onMove = (ev: MouseEvent) => {
              const dx = ev.clientX - startX;
              if (!pushed && Math.abs(dx) > 2) {
                pushHistory();
                pushed = true;
              }
              if (!pushed) return;
              const nextT = Math.max(0, initTime + dx / zoom);
              moveMarker(m.id, nextT, false);
              onScrub(nextT);
            };
            const onUp = () => {
              window.removeEventListener('mousemove', onMove);
              window.removeEventListener('mouseup', onUp);
            };
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            const next = window.prompt('Rename marker:', m.label);
            if (next !== null) renameMarker(m.id, next);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            deleteMarker(m.id);
          }}
          title={`${m.label} (${m.time.toFixed(2)}s) — Drag to move, double-click to rename, right-click to delete`}
          className="group absolute top-0.5 -translate-x-1/2 px-1.5 py-0.5 rounded bg-amber-500/90 hover:bg-amber-400 text-zinc-950 text-[9px] font-semibold flex items-center gap-0.5 cursor-grab active:cursor-grabbing z-20 shadow"
        >
          <Flag className="w-2.5 h-2.5 fill-current shrink-0" />
          <span className="max-w-[60px] truncate">{m.label}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              deleteMarker(m.id);
            }}
            className="hidden group-hover:flex w-3 h-3 rounded-full hover:bg-black/25 items-center justify-center"
          >
            <X className="w-2 h-2" />
          </button>
        </div>
      ))}
    </div>
  );
};
