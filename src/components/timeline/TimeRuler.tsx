import React, { useRef } from 'react';
import { formatDurationShort } from '../../utils/time';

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

  const updateFromClientX = (clientX: number) => {
    const el = rulerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, clientX - rect.left);
    onScrub(x / zoom);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    updateFromClientX(e.clientX);
    const onMove = (ev: MouseEvent) => updateFromClientX(ev.clientX);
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
    </div>
  );
};
