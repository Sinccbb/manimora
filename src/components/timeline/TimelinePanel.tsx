import React, { useRef, useState } from 'react';
import {
  Flag,
  Magnet,
  Maximize2,
  Mic,
  Plus,
  Scissors,
  Square,
  Trash2,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import { createId } from '../../utils/projectIO';
import { clamp } from '../../utils/time';
import { TimeRuler } from './TimeRuler';
import {
  TimelineContextMenu,
  type ContextMenuState,
} from './TimelineContextMenu';
import { TrackRow } from './TrackRow';

export const TimelinePanel: React.FC = () => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const timelineBodyRef = useRef<HTMLDivElement>(null);
  const [marqueeBox, setMarqueeBox] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);
  const [renameTarget, setRenameTarget] = useState<{
    clipId: string;
    value: string;
  } | null>(null);
  const [durationTarget, setDurationTarget] = useState<{
    clipId: string;
    value: string;
  } | null>(null);
  const [recordingVO, setRecordingVO] = useState(false);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const voChunksRef = useRef<Blob[]>([]);
  const voStartTimeRef = useRef(0);
  const voStartedAtMsRef = useRef(0);

  const project = useProjectStore((s) => s.project);
  const playheadTime = useProjectStore((s) => s.playheadTime);
  const zoom = useProjectStore((s) => s.zoom);
  const snapEnabled = useProjectStore((s) => s.snapEnabled);
  const snapGuideTime = useProjectStore((s) => s.snapGuideTime);
  const collabPeers = useProjectStore((s) => s.collabPeers);
  const setAutoDucking = useProjectStore((s) => s.setAutoDucking);
  const selectClips = useProjectStore((s) => s.selectClips);
  const selectedClipId = useProjectStore((s) => s.selectedClipId);
  const selectedTransitionId = useProjectStore((s) => s.selectedTransitionId);

  const setPlayheadTime = useProjectStore((s) => s.setPlayheadTime);
  const setZoom = useProjectStore((s) => s.setZoom);
  const setSnapEnabled = useProjectStore((s) => s.setSnapEnabled);
  const splitClipAtPlayhead = useProjectStore((s) => s.splitClipAtPlayhead);
  const deleteClip = useProjectStore((s) => s.deleteClip);
  const deleteTransition = useProjectStore((s) => s.deleteTransition);
  const addTrack = useProjectStore((s) => s.addTrack);
  const selectClip = useProjectStore((s) => s.selectClip);
  const selectTransition = useProjectStore((s) => s.selectTransition);
  const renameClip = useProjectStore((s) => s.renameClip);
  const setClipDuration = useProjectStore((s) => s.setClipDuration);
  const addOrToggleMarkerAtPlayhead = useProjectStore(
    (s) => s.addOrToggleMarkerAtPlayhead
  );
  const addAssets = useProjectStore((s) => s.addAssets);
  const addClipFromAsset = useProjectStore((s) => s.addClipFromAsset);
  const setIsPlaying = useProjectStore((s) => s.setIsPlaying);

  const handleToggleVoiceover = async () => {
    if (recordingVO) {
      mediaRecRef.current?.stop();
      setIsPlaying(false);
      setRecordingVO(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.manimora) {
      alert('Microphone recording is not available on this device.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      voChunksRef.current = [];
      voStartTimeRef.current = playheadTime;
      voStartedAtMsRef.current = Date.now();
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) voChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(voChunksRef.current, { type: 'audio/webm' });
        const buf = new Uint8Array(await blob.arrayBuffer());
        const durSec = Math.max(0.5, (Date.now() - voStartedAtMsRef.current) / 1000);
        const saved = await window.manimora.saveVoiceover(buf, durSec);
        const assetId = createId('vo');
        addAssets([
          {
            id: assetId,
            name: `Voiceover ${new Date().toLocaleTimeString()}`,
            filePath: saved.filePath,
            kind: 'audio',
            duration: saved.duration,
            hasAudio: true,
          },
        ]);
        addClipFromAsset(assetId, 'track_a1', voStartTimeRef.current);
      };
      mediaRecRef.current = rec;
      rec.start();
      setRecordingVO(true);
      setIsPlaying(true);
    } catch (err) {
      alert(
        `Could not start microphone: ${
          err instanceof Error ? err.message : 'Permission denied'
        }`
      );
    }
  };

  const handleZoomToFit = () => {
    const el = scrollRef.current;
    if (!el) return;
    const laneWidth = Math.max(200, el.clientWidth - 190);
    let contentEnd = 10;
    for (const c of Object.values(project.clips)) {
      contentEnd = Math.max(contentEnd, c.startTime + c.duration + 2);
    }
    const fitZoom = clamp(laneWidth / contentEnd, 5, 200);
    setZoom(Math.round(fitZoom));
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      setZoom(clamp(Math.round(zoom * factor), 5, 200));
    }
  };

  const handleDeleteSelected = () => {
    if (selectedTransitionId) {
      deleteTransition();
    } else if (selectedClipId) {
      deleteClip();
    }
  };

  return (
    <section className="h-full bg-zinc-900 border-t border-zinc-800 flex flex-col select-none relative">
      {/* Timeline Toolbar */}
      <div className="h-9 px-3 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/95 shrink-0 gap-2">
        <div className="flex items-center gap-1 min-w-0 overflow-x-auto">
          <button
            onClick={() => splitClipAtPlayhead()}
            title="Split at Playhead (Ctrl+B)"
            className="px-2 py-1 rounded text-xs text-zinc-200 hover:bg-zinc-800 flex items-center gap-1.5 shrink-0"
          >
            <Scissors className="w-3.5 h-3.5 text-teal-400" />
            Split
          </button>
          <button
            onClick={handleDeleteSelected}
            disabled={!selectedClipId && !selectedTransitionId}
            title="Delete Selected Clip or Transition (Del)"
            className="px-2 py-1 rounded text-xs text-zinc-200 hover:bg-zinc-800 disabled:opacity-35 disabled:pointer-events-none flex items-center gap-1.5 shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-400" />
            Delete
          </button>

          <div className="h-4 w-px bg-zinc-800 mx-1 shrink-0" />

          <button
            onClick={() => setSnapEnabled(!snapEnabled)}
            title="Toggle Snapping (N)"
            className={`px-2 py-1 rounded text-xs flex items-center gap-1.5 border shrink-0 ${
              snapEnabled
                ? 'bg-teal-500/15 border-teal-500/40 text-teal-300'
                : 'border-transparent text-zinc-400 hover:bg-zinc-800'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
            Snap
          </button>

          <button
            onClick={() => addOrToggleMarkerAtPlayhead()}
            title="Add / Remove Beat Marker at Playhead (M)"
            className="px-2 py-1 rounded text-xs text-amber-300 hover:bg-zinc-800 flex items-center gap-1.5 shrink-0"
          >
            <Flag className="w-3.5 h-3.5" />
            Marker
          </button>

          <button
            onClick={handleToggleVoiceover}
            title={
              recordingVO
                ? 'Stop Recording Voiceover'
                : 'Record Voiceover directly onto A1 Audio Track'
            }
            className={`px-2 py-1 rounded text-xs flex items-center gap-1.5 border shrink-0 transition-colors ${
              recordingVO
                ? 'bg-rose-500/20 border-rose-500/60 text-rose-300 animate-pulse'
                : 'border-transparent text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            {recordingVO ? (
              <Square className="w-3 h-3 fill-current" />
            ) : (
              <Mic className="w-3.5 h-3.5 text-rose-400" />
            )}
            {recordingVO ? 'Stop VO' : 'Record VO'}
          </button>

          <button
            onClick={() => setAutoDucking(!project.settings.autoDucking)}
            title="Auto-Ducking: automatically lower BGM volume when Voiceover (A1) plays"
            className={`px-2 py-1 rounded text-xs flex items-center gap-1.5 border shrink-0 transition-colors ${
              project.settings.autoDucking
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                : 'border-transparent text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            Duck BGM
          </button>

          <div className="h-4 w-px bg-zinc-800 mx-1 shrink-0" />

          <button
            onClick={() => addTrack('overlay')}
            className="px-2 py-1 rounded text-[11px] text-zinc-300 hover:bg-zinc-800 flex items-center gap-1 shrink-0"
          >
            <Plus className="w-3 h-3 text-teal-400" />
            Overlay
          </button>
          <button
            onClick={() => addTrack('video')}
            className="px-2 py-1 rounded text-[11px] text-zinc-300 hover:bg-zinc-800 flex items-center gap-1 shrink-0"
          >
            <Plus className="w-3 h-3 text-sky-400" />
            Video
          </button>
          <button
            onClick={() => addTrack('audio')}
            className="px-2 py-1 rounded text-[11px] text-zinc-300 hover:bg-zinc-800 flex items-center gap-1 shrink-0"
          >
            <Plus className="w-3 h-3 text-amber-400" />
            Audio
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={handleZoomToFit}
            title="Zoom to Fit Project"
            className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200 flex items-center gap-1"
          >
            <Maximize2 className="w-3 h-3" />
            Fit
          </button>
          <button
            onClick={() => setZoom(Math.round(zoom * 0.8))}
            title="Zoom Out"
            className="p-1 text-zinc-400 hover:text-zinc-200"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={5}
            max={200}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-24 accent-teal-500"
            title={`Timeline Zoom: ${zoom}px/sec (Ctrl+Wheel)`}
          />
          <button
            onClick={() => setZoom(Math.round(zoom * 1.25))}
            title="Zoom In"
            className="p-1 text-zinc-400 hover:text-zinc-200"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10px] font-mono text-zinc-500 w-12 text-right">
            {zoom}px/s
          </span>
        </div>
      </div>

      {/* Scrollable Ruler + Tracks */}
      <div
        ref={scrollRef}
        onWheel={handleWheel}
        onMouseDown={(e) => {
          if (e.button === 0 && e.target === e.currentTarget) {
            selectClip(null);
            selectTransition(null);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          setCtxMenu({
            x: e.clientX,
            y: e.clientY,
            clipId: null,
            trackId: null,
            clickTime: playheadTime,
          });
        }}
        className="flex-1 overflow-auto relative bg-zinc-950"
      >
        <div
          ref={timelineBodyRef}
          onMouseDown={(e) => {
            if (e.button !== 0 || !timelineBodyRef.current) return;
            const bodyRect = timelineBodyRef.current.getBoundingClientRect();
            const relX = e.clientX - bodyRect.left;
            const relY = e.clientY - bodyRect.top;
            // Only start marquee inside track lanes (past 176px header & below 28px ruler)
            if (relX <= 176 || relY <= 28) return;

            const startClientX = e.clientX;
            const startClientY = e.clientY;
            let moved = false;

            const onMove = (ev: MouseEvent) => {
              const dx = ev.clientX - startClientX;
              const dy = ev.clientY - startClientY;
              if (!moved && Math.hypot(dx, dy) < 5) return;
              moved = true;

              const curBodyRect = timelineBodyRef.current?.getBoundingClientRect();
              if (!curBodyRect) return;

              const minClientX = Math.min(startClientX, ev.clientX);
              const maxClientX = Math.max(startClientX, ev.clientX);
              const minClientY = Math.min(startClientY, ev.clientY);
              const maxClientY = Math.max(startClientY, ev.clientY);

              setMarqueeBox({
                left: minClientX - curBodyRect.left,
                top: minClientY - curBodyRect.top,
                width: maxClientX - minClientX,
                height: maxClientY - minClientY,
              });

              const state = useProjectStore.getState();
              const trackEls = timelineBodyRef.current?.querySelectorAll('[data-track-id]') ?? [];
              const hitClipIds: string[] = [];
              trackEls.forEach((el) => {
                const trRect = el.getBoundingClientRect();
                if (trRect.bottom < minClientY || trRect.top > maxClientY) return;
                const tid = (el as HTMLElement).dataset.trackId;
                if (!tid) return;
                const track = state.project.tracks[tid];
                if (!track) return;
                const tStart = Math.max(0, (minClientX - trRect.left) / state.zoom);
                const tEnd = Math.max(0, (maxClientX - trRect.left) / state.zoom);
                for (const cid of track.clipIds) {
                  const c = state.project.clips[cid];
                  if (!c) continue;
                  if (c.startTime + c.duration >= tStart && c.startTime <= tEnd) {
                    hitClipIds.push(cid);
                  }
                }
              });
              selectClips(hitClipIds);
            };

            const onUp = () => {
              window.removeEventListener('mousemove', onMove);
              window.removeEventListener('mouseup', onUp);
              setMarqueeBox(null);
              if (!moved) {
                selectClip(null);
                selectTransition(null);
              }
            };

            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
          }}
          className="min-w-max relative"
        >
          {/* Ruler Row */}
          <div className="flex sticky top-0 z-30 bg-zinc-900">
            <div className="w-44 shrink-0 h-7 bg-zinc-900 border-r border-b border-zinc-800 px-2.5 flex items-center text-[11px] text-zinc-500 sticky left-0 z-30">
              Tracks
            </div>
            <TimeRuler
              duration={project.settings.duration}
              zoom={zoom}
              onScrub={setPlayheadTime}
            />
          </div>

          {/* Tracks */}
          <div>
            {project.trackOrder.map((tid) => {
              const track = project.tracks[tid];
              if (!track) return null;
              return (
                <TrackRow
                  key={tid}
                  track={track}
                  duration={project.settings.duration}
                  zoom={zoom}
                  onContextMenuClip={(e, clipId) => {
                    const clip = project.clips[clipId];
                    setCtxMenu({
                      x: e.clientX,
                      y: e.clientY,
                      clipId,
                      trackId: clip?.trackId ?? tid,
                      clickTime: playheadTime,
                    });
                  }}
                  onContextMenuEmpty={(e, trackId, clickTime) => {
                    setCtxMenu({
                      x: e.clientX,
                      y: e.clientY,
                      clipId: null,
                      trackId,
                      clickTime,
                    });
                  }}
                />
              );
            })}
          </div>

          {/* Marker Vertical Guide Lines */}
          {(project.markers ?? []).map((m) => (
            <div
              key={`mguide_${m.id}`}
              style={{ left: `${176 + m.time * zoom}px` }}
              className="absolute top-7 bottom-0 w-px border-l border-dashed border-amber-400/35 pointer-events-none z-25"
            />
          ))}

          {/* Filmora-style Magnetic Snap Guide Line across all tracks */}
          {snapGuideTime !== null && (
            <div
              style={{ left: `${176 + snapGuideTime * zoom}px` }}
              className="absolute top-0 bottom-0 w-px bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.9)] pointer-events-none z-40"
            />
          )}

          {/* Remote Peer Playheads */}
          {Object.values(collabPeers).map((peer) => (
            <div
              key={`rplay_${peer.peerId}`}
              style={{
                left: `${176 + peer.playheadTime * zoom}px`,
                borderColor: peer.color,
              }}
              className="absolute top-0 bottom-0 w-px border-l-2 border-dashed pointer-events-none z-35"
            >
              <div
                style={{ backgroundColor: peer.color }}
                className="px-1 py-0 text-[9px] font-bold text-zinc-950 rounded-b-sm whitespace-nowrap -ml-1"
              >
                {peer.name}
              </div>
            </div>
          ))}

          {/* Playhead Line */}
          <div
            style={{ left: `${176 + playheadTime * zoom}px` }}
            className="absolute top-0 bottom-0 w-px bg-rose-500 pointer-events-none z-40"
          >
            <div className="w-2.5 h-3 -ml-[4.5px] bg-rose-500 rounded-b-sm" />
          </div>

          {/* Marquee Multi-Clip Selection Box */}
          {marqueeBox && (
            <div
              style={{
                left: `${marqueeBox.left}px`,
                top: `${marqueeBox.top}px`,
                width: `${marqueeBox.width}px`,
                height: `${marqueeBox.height}px`,
              }}
              className="absolute border border-teal-400 bg-teal-500/15 rounded-sm pointer-events-none z-50"
            />
          )}
        </div>
      </div>

      {ctxMenu && (
        <TimelineContextMenu
          menu={ctxMenu}
          onClose={() => setCtxMenu(null)}
          onRequestRename={(clipId) => {
            const c = project.clips[clipId];
            if (c) setRenameTarget({ clipId, value: c.name });
          }}
          onRequestDuration={(clipId) => {
            const c = project.clips[clipId];
            if (c) setDurationTarget({ clipId, value: c.duration.toFixed(2) });
          }}
        />
      )}

      {/* Inline Rename Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              renameClip(renameTarget.clipId, renameTarget.value);
              setRenameTarget(null);
            }}
            className="w-72 bg-zinc-900 border border-zinc-700 rounded-xl p-3 space-y-3 shadow-2xl"
          >
            <div className="text-xs font-semibold text-zinc-100">Rename Clip</div>
            <input
              autoFocus
              type="text"
              value={renameTarget.value}
              onChange={(e) =>
                setRenameTarget({ ...renameTarget, value: e.target.value })
              }
              className="w-full bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-teal-500"
            />
            <div className="flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-2.5 py-1 rounded bg-zinc-800 text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-2.5 py-1 rounded bg-teal-500 text-zinc-950 font-semibold"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inline Duration Modal */}
      {durationTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const val = Number(durationTarget.value);
              if (Number.isFinite(val) && val >= 0.2) {
                setClipDuration(durationTarget.clipId, val);
              }
              setDurationTarget(null);
            }}
            className="w-72 bg-zinc-900 border border-zinc-700 rounded-xl p-3 space-y-3 shadow-2xl"
          >
            <div className="text-xs font-semibold text-zinc-100">
              Clip Duration (seconds)
            </div>
            <input
              autoFocus
              type="number"
              min={0.2}
              step={0.1}
              value={durationTarget.value}
              onChange={(e) =>
                setDurationTarget({ ...durationTarget, value: e.target.value })
              }
              className="w-full bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-teal-500"
            />
            <div className="flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setDurationTarget(null)}
                className="px-2.5 py-1 rounded bg-zinc-800 text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-2.5 py-1 rounded bg-teal-500 text-zinc-950 font-semibold"
              >
                Apply
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
