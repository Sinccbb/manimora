import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Unlock, Volume2, VolumeX } from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import type {
  ManimParamValue,
  TimelineClip as TimelineClipType,
  TimelineTrack,
} from '../../types/project';
import { triggerManimRenderNow } from '../../utils/manimRenderTrigger';
import { snapTime } from '../../utils/time';
import type { TransitionPreset } from '../../utils/transitions';
import { TimelineClip } from './TimelineClip';
import { TransitionPill } from './TransitionPill';

interface TrackRowProps {
  track: TimelineTrack;
  duration: number;
  zoom: number;
  onContextMenuClip: (e: React.MouseEvent, clipId: string) => void;
  onContextMenuEmpty: (
    e: React.MouseEvent,
    trackId: string,
    clickTime: number
  ) => void;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  duration,
  zoom,
  onContextMenuClip,
  onContextMenuEmpty,
}) => {
  const [dropPreviewX, setDropPreviewX] = useState<number | null>(null);

  const clips = useProjectStore((s) => s.project.clips);
  const transitions = useProjectStore((s) => s.project.transitions ?? {});
  const fps = useProjectStore((s) => s.project.settings.fps);
  const toggleTrackFlag = useProjectStore((s) => s.toggleTrackFlag);
  const addTransition = useProjectStore((s) => s.addTransition);
  const addManimClipFromPreset = useProjectStore((s) => s.addManimClipFromPreset);

  const trackClips: TimelineClipType[] = track.clipIds
    .map((id) => clips[id])
    .filter((c): c is TimelineClipType => Boolean(c))
    .sort((a, b) => a.startTime - b.startTime);

  const trackTransitions = Object.values(transitions).filter(
    (t) => t.trackId === track.id
  );

  const resolveDropTarget = (dropTime: number, transDur: number) => {
    // 1. Check space/seam between any two adjacent clips on this track (acts like magnetic glue!)
    for (let i = 0; i < trackClips.length - 1; i++) {
      const left = trackClips[i];
      const right = trackClips[i + 1];
      const leftEnd = left.startTime + left.duration;
      const rightStart = right.startTime;
      const margin = Math.max(0.8, transDur);
      if (
        dropTime >= leftEnd - margin &&
        dropTime <= rightStart + margin &&
        rightStart - leftEnd <= 30
      ) {
        return {
          placement: 'between' as const,
          leftClipId: left.id,
          rightClipId: right.id,
          startTime: Math.max(0, leftEnd - transDur / 2),
          indicatorTime: leftEnd,
        };
      }
    }

    // 2. Check start or end of any clip on this track
    for (const c of trackClips) {
      const cEnd = c.startTime + c.duration;
      if (dropTime >= c.startTime - 0.5 && dropTime <= cEnd + 0.5) {
        const distStart = Math.abs(dropTime - c.startTime);
        const distEnd = Math.abs(dropTime - cEnd);
        if (distStart <= distEnd) {
          return {
            placement: 'start' as const,
            rightClipId: c.id,
            startTime: c.startTime,
            indicatorTime: c.startTime,
          };
        }
        return {
          placement: 'end' as const,
          leftClipId: c.id,
          startTime: Math.max(c.startTime, cEnd - transDur),
          indicatorTime: cEnd,
        };
      }
    }
    return null;
  };

  const resolveSnappedDropTime = (rawTime: number) => {
    const state = useProjectStore.getState();
    if (!state.snapEnabled) return Math.max(0, rawTime);
    const targets: number[] = [
      0,
      state.playheadTime,
      ...(state.project.markers ?? []).map((m) => m.time),
    ];
    for (const c of trackClips) {
      targets.push(c.startTime, c.startTime + c.duration);
    }
    return Math.max(0, snapTime(rawTime, targets, 10 / zoom));
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (track.locked) return;
    const isTransition = e.dataTransfer.types.includes('application/manimora-transition');
    const isPreset =
      track.kind !== 'audio' && e.dataTransfer.types.includes('application/manimora-preset');
    if (!isTransition && !isPreset) return;

    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const dropTime = Math.max(0, (e.clientX - rect.left) / zoom);

    if (isTransition) {
      const target = resolveDropTarget(dropTime, 1.0);
      setDropPreviewX(target ? target.indicatorTime * zoom : null);
    } else {
      const snapped = resolveSnappedDropTime(dropTime);
      setDropPreviewX(snapped * zoom);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    setDropPreviewX(null);
    if (track.locked) return;

    const presetRaw = e.dataTransfer.getData('application/manimora-preset');
    if (presetRaw && track.kind !== 'audio') {
      e.preventDefault();
      try {
        const payload = JSON.parse(presetRaw) as {
          presetId: string;
          paramsOverride?: Record<string, ManimParamValue>;
          customName?: string;
        };
        const rect = e.currentTarget.getBoundingClientRect();
        const dropTime = resolveSnappedDropTime(
          Math.max(0, (e.clientX - rect.left) / zoom)
        );
        const clipId = addManimClipFromPreset(
          payload.presetId,
          track.id,
          dropTime,
          payload.paramsOverride,
          payload.customName
        );
        const st = useProjectStore.getState();
        if (st.renderMode !== 'manual') {
          triggerManimRenderNow(
            clipId,
            st.playbackQuality === 'full' ? 'high' : 'draft'
          );
        }
      } catch {
        // ignore invalid drag payload
      }
      return;
    }

    const raw = e.dataTransfer.getData('application/manimora-transition');
    if (!raw) return;
    e.preventDefault();

    try {
      const preset = JSON.parse(raw) as TransitionPreset;
      const rect = e.currentTarget.getBoundingClientRect();
      const dropTime = Math.max(0, (e.clientX - rect.left) / zoom);
      const target = resolveDropTarget(dropTime, preset.defaultDuration);
      if (!target) return;

      addTransition({
        trackId: track.id,
        kind: preset.kind,
        name: preset.name,
        placement: target.placement,
        leftClipId: target.leftClipId,
        rightClipId: target.rightClipId,
        startTime: target.startTime,
        duration: preset.defaultDuration,
      });
    } catch {
      // ignore invalid drag payload
    }
  };

  return (
    <div className="flex border-b border-zinc-800/80 h-16 shrink-0">
      {/* Track Header */}
      <div className="w-44 shrink-0 bg-zinc-900 border-r border-zinc-800 px-2.5 flex flex-col justify-center gap-1 select-none sticky left-0 z-20">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-zinc-200 truncate">
            {track.name}
          </span>
          <span className="text-[9px] uppercase px-1 py-0.2 rounded bg-zinc-800 text-zinc-400">
            {track.kind}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {track.kind !== 'audio' && (
            <button
              onClick={() => toggleTrackFlag(track.id, 'hidden')}
              title={track.hidden ? 'Show Track' : 'Hide Track'}
              className={`p-1 rounded hover:bg-zinc-800 ${
                track.hidden ? 'text-rose-400' : 'text-zinc-400'
              }`}
            >
              {track.hidden ? (
                <EyeOff className="w-3 h-3" />
              ) : (
                <Eye className="w-3 h-3" />
              )}
            </button>
          )}
          <button
            onClick={() => toggleTrackFlag(track.id, 'muted')}
            title={track.muted ? 'Unmute Track' : 'Mute Track'}
            className={`p-1 rounded hover:bg-zinc-800 ${
              track.muted ? 'text-amber-400' : 'text-zinc-400'
            }`}
          >
            {track.muted ? (
              <VolumeX className="w-3 h-3" />
            ) : (
              <Volume2 className="w-3 h-3" />
            )}
          </button>
          <button
            onClick={() => toggleTrackFlag(track.id, 'locked')}
            title={track.locked ? 'Unlock Track' : 'Lock Track'}
            className={`p-1 rounded hover:bg-zinc-800 ${
              track.locked ? 'text-teal-400' : 'text-zinc-400'
            }`}
          >
            {track.locked ? (
              <Lock className="w-3 h-3" />
            ) : (
              <Unlock className="w-3 h-3" />
            )}
          </button>
        </div>
      </div>

      {/* Track Lane */}
      <div
        data-track-id={track.id}
        onDragOver={handleDragOver}
        onDragLeave={() => setDropPreviewX(null)}
        onDrop={handleDrop}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const rect = e.currentTarget.getBoundingClientRect();
          const clickTime = Math.max(0, (e.clientX - rect.left) / zoom);
          onContextMenuEmpty(e, track.id, clickTime);
        }}
        style={{ width: `${duration * zoom}px` }}
        className={`relative h-full bg-zinc-950/70 ${
          track.locked ? 'opacity-60' : ''
        }`}
      >
        {trackClips.map((clip) => (
          <TimelineClip
            key={clip.id}
            clip={clip}
            zoom={zoom}
            locked={track.locked}
            onContextMenuClip={onContextMenuClip}
          />
        ))}

        {trackTransitions.map((trans) => (
          <TransitionPill
            key={trans.id}
            transition={trans}
            zoom={zoom}
            fps={fps}
            locked={track.locked}
          />
        ))}

        {dropPreviewX !== null && (
          <div
            style={{ left: `${dropPreviewX}px` }}
            className="absolute top-1 bottom-1 w-1 -ml-0.5 bg-purple-400 rounded-full shadow-[0_0_10px_#c084fc] pointer-events-none z-30"
          />
        )}
      </div>
    </div>
  );
};
